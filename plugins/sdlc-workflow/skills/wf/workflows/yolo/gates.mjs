import { REVIEW_CLEAN_VERDICTS } from '../../../../lib/enums.mjs'
import { acKey, isRuntimeEvidenceClass, notAccepted, notRuntimeAcs, probeGaps, stageResults, verifyClean } from '../../../../lib/verify-gate.mjs'

// The answer of the person accepted the slice with its failing items: verify lists each of them
// in terminal.acceptedItems with by 'person', or with by the id of the decision that accepts them.
// A decision id counts when it is an answer that reached this stage (`answered`, with each of its
// `all`), or when the verify record names it in accepted-by and the decision store holds it
// (terminal.record, see recordAccepted): an answer the person gave while the verify agent waited on
// its held question reaches the store, not the answers that the chain started with.
export function personAccepted(t, { answered = null, record = null } = {}) {
  if (!t || !Array.isArray(t.acceptedItems)) return false
  // An accept of some items never clears the ones that the verify still calls failing.
  if (Array.isArray(t.failingItems) && notAccepted(t.failingItems, t.acceptedItems.map(a => a && a.item)).length) return false
  const ids = new Set([answered && answered.id, ...((answered && Array.isArray(answered.all)) ? answered.all.map(x => x && x.id) : [])].filter(Boolean).map(String))
  const rec = record || t.record || null
  const held = (by) => recordAccepted(rec) && String(rec.acceptedBy).trim() === by
  return t.acceptedItems.some(a => {
    const by = String((a && a.by) || '').trim()
    if (!by) return false
    if (by === 'person') return !!answered || held('person')
    return /^D-\d+$/.test(by) && (ids.has(by) || held(by))
  })
}

// recordAccepted() — the verify record, as the verify agent read it when it returned
// (terminal.record), says a held decision accepted the slice: status complete, accepted-by set,
// accepted-items not empty, no bare blocked-runtime-evidence-missing, and `record stage-done verify`
// ran with no refusal (acceptHeld: its gate checks the accept against the decision store) and named no
// failing item that the accept leaves open. The same
// record clears the slice for orient and for record stage-done, so the driver never sends it back.
export function recordAccepted(rec) {
  if (!rec || typeof rec !== 'object') return false
  const items = Array.isArray(rec.acceptedItems) ? rec.acceptedItems.filter(i => String(i ?? '').trim()) : []
  return String(rec.status || '') === 'complete' && !!String(rec.acceptedBy || '').trim() && items.length > 0 &&
    rec.acceptHeld === true && String(rec.result || '') !== 'blocked-runtime-evidence-missing'
}

// behindPassed() — the verify that ran behind, at the last commit of its slice, settles the slice:
// a clean result whose deferrals carry their probe receipts, or a partial whose failing items a
// decision accepted (in its terminal, or in the verify record on a held accept, or on the answer
// that reached it), as driveVerify accepts it. Such a slice is not verified again because the next
// slice moved the branch: when fix commits join the tip, its checks are owed passes of the stage that verifies next.
export function behindPassed(raw, priorDeferrals, answered = null) {
  if (!raw || raw.status === 'stopped' || raw.status === 'questions' || (answered && raw.routeBack)) return false
  const t = raw.terminal || {}
  if (recordAccepted(t.record)) return true
  if (answered && personAccepted(t, { answered })) return true
  return raw.status === 'complete' && verifyClean(t, raw.residual) && probeGaps(t, raw.residual, notRuntimeAcs(raw, priorDeferrals)).length === 0
}

// What did not pass in a verify result, for the verify that runs after it: its residual items and
// its stop reason, at most 20.
export function failedItems(raw) {
  if (!raw) return []
  return [
    ...(Array.isArray(raw.residual) ? raw.residual.map(d => d && (d.ac ? `${d.ac}${d.reason ? `: ${d.reason}` : ''}` : d.item || d.reason)).filter(Boolean) : []),
    ...(raw.hardStopReason ? [raw.hardStopReason] : []),
  ].slice(0, 20)
}

// evaluateGate() — defensive double-check that a 'complete' status is backed by
// terminal fields that actually clear the gate (catches a subagent mis-report).
export function evaluateGate(stage, res) {
  const t = (res && res.terminal) || {}
  if (stage === 'verify') {
    return verifyClean(t, res && res.residual) || recordAccepted(t.record) ? 'proceed' : 'hard-stop'   // same rule as driveVerify — deferral-only partial or held accept proceeds
  }
  if (stage === 'review') {
    // The review fixes every finding itself: only a BLOCKER that it could not fix stops the run.
    if (typeof t.couldNotFixBlockers === 'number') return t.couldNotFixBlockers === 0 ? 'proceed' : 'hard-stop'
    return REVIEW_CLEAN_VERDICTS.includes(t.verdict) && (t.blockerCount || 0) === 0 ? 'proceed' : 'hard-stop'
  }
  return res && res.status === 'complete' ? 'proceed' : 'hard-stop'   // plan / implement / shape
}

// collectDeferrals() — gather the runtime-evidence deferrals every verify stage
// recorded, across whichever shape this outcome took (slice mode → outcome.ran;
// slug mode → outcome.results[].ran). They are the run's ship-blocking residue:
// the hand-back names them so the user knows what /wf ship will refuse until a
// /wf probe (or a re-verify in a capable environment) clears each one.
export function collectDeferrals(o) {
  const out = []
  const seen = new Set()
  const push = (slice, ac, reason, probe) => {
    if (!ac) return
    // acKey-normalized so a labeled terminal copy and a bare residual copy of the
    // same AC count once (same normalization probeGaps uses).
    const key = `${slice || ''}::${acKey(ac)}`
    if (seen.has(key)) return
    seen.add(key)
    // `probe` (the capability-probe receipt) rides through to the ship-block hand-back so
    // /wf ship's block list and the run summary show RECEIPTED deferrals — omitted when absent.
    out.push(probe ? { slice, ac, reason, probe } : { slice, ac, reason })
  }
  for (const r of stageResults(o)) {
    if (!r || r.stage !== 'verify') continue
    const t = r.terminal || {}
    if (Array.isArray(t.deferrals)) for (const d of t.deferrals) push(r.slice || (d && d.slice), d && d.ac, d && d.reason, d && d.probe)
    // Verify subagents sometimes park the deferral in the sibling residual[] instead of
    // terminal.deferrals[] (the same mis-placement verifyClean now tolerates). Surface
    // those too — entries carrying an `ac` — so the run's ship-block hand-back isn't
    // blind to a mis-placed deferral. Enforcement is the 00-index registry the subagent
    // writes regardless of array; this only keeps the run summary honest. Dedup by
    // (slice, ac) so a deferral recorded in BOTH arrays counts once.
    if (Array.isArray(r.residual)) for (const d of r.residual) if (d && d.ac) push(r.slice || d.slice, d.ac, d.reason, d.probe)
  }
  return out
}

// ---------------------------------------------------------------------------
// A FAIL SURVIVES INTO THE OUTCOME.
// The v9.134-era conflation ran the other way: verify recorded two ACs as
// substantive FAILS with zero deferrals, and the driver's outcome listed them as
// deferrals. A deferral is a promise that evidence is missing; a fail is a
// statement that the behavior is wrong. Reporting the second as the first tells the
// user to go collect evidence for a defect. So the run report carries verify's
// recorded fail semantics explicitly, beside the deferrals, never merged into them.
// ---------------------------------------------------------------------------
export function collectSubstantiveFailures(o) {
  const out = []
  for (const r of stageResults(o)) {
    if (!r || r.stage !== 'verify') continue
    const t = r.terminal || {}
    if (t.result === 'fail' || t.substantiveResidual === true) {
      out.push({ slice: r.slice || null, result: t.result || null, substantiveResidual: t.substantiveResidual === true, artifactPath: r.artifactPath || null })
    }
  }
  return out
}

// ---------------------------------------------------------------------------
// HONEST ERROR ACCOUNTING. One run reported "0 errors" while 6 of 15
// subagents had hit recovered tool errors, including schema rejections refilled
// with ""/"n-a" junk. Two sources, both available to this script:
//   • self-reported: each subagent returns the errors it recovered from (the
//     script cannot see a subagent's tool history, so it asks).
//   • driver-observed: an agent() that returns null died or was skipped — that is
//     a FATAL error for that step, and the run already knows it.
// The count alone is this plan's scope. The junk-value schema refills are the
// EVIDENCE-SCHEMA-CONTRACT's surface (stage-conditional required fields) and are
// cited there, not redefined here.
// ---------------------------------------------------------------------------
export function collectSubagentErrors(o) {
  const agents = []
  let recovered = 0
  let fatal = 0
  const consider = (r) => {
    if (!r) { fatal++; agents.push({ agent: '(a subagent returned nothing — skipped or died after retries)', fatal: true }); return }
    const errs = Array.isArray(r.errors) ? r.errors : []
    if (!errs.length) return
    recovered += errs.length
    agents.push({ agent: `${r.stage || '?'}${r.slice ? ':' + r.slice : ''}`, recovered: errs.length, what: errs.map(e => (e && e.what) || '').filter(Boolean) })
  }
  for (const r of stageResults(o)) consider(r)
  if (!recovered && !fatal) return null
  return { recovered, fatal, agents }
}

// deferralPressure() — the hand-back rollup of deferrals. Combines the OPEN prior deferrals orient read
// from 00-index (recorded by earlier runs) with THIS run's new deferrals into one pressure
// headline: { open, oldestDeferredAt, repeatWalls }. It makes the standing pile visible in
// every yolo hand-back instead of only inside artifacts — the bot-backend pattern (the same
// 22–24 live-voice ACs deferred run after run with no escalating visibility). Visibility
// only: NO new gate (plan.md's repeat-deferral tripwire already governs retirement).
// oldestDeferredAt is lexicographic-min over ISO-8601 strings (= chronological); yolo scripts
// have no clock, so only prior entries (read from disk) carry a date. Returns null when empty.
export function deferralPressure(priorDeferrals, runDeferrals) {
  const prior = Array.isArray(priorDeferrals) ? priorDeferrals : []
  const run = Array.isArray(runDeferrals) ? runDeferrals : []
  if (!prior.length && !run.length) return null
  const seen = new Set()
  let open = 0, repeatWalls = 0, oldestDeferredAt = null
  const consider = (slice, key, deferredAt, repeatOf) => {
    const k = `${slice || ''}::${key || ''}`
    if (seen.has(k)) return
    seen.add(k)
    open++
    if (repeatOf) repeatWalls++
    if (deferredAt && (!oldestDeferredAt || String(deferredAt) < String(oldestDeferredAt))) oldestDeferredAt = deferredAt
  }
  // One key for both sides: the AC when the entry names one, else its reason. A ledger entry and
  // this run's copy of the same deferral count once. A ledger entry whose wall the code owns is no
  // runtime-evidence deferral (the same rule as reconcileDeferrals), so it adds no pressure.
  const keyOf = (d) => (d && d.ac) ? acKey(d.ac) : (d && d.reason)
  for (const d of prior) {
    if (d && !isRuntimeEvidenceClass(d.classification || d.wallOwnership)) continue
    consider(d && d.slice, keyOf(d), d && d.deferredAt, d && d.repeatOf)
  }
  for (const d of run) consider(d && d.slice, keyOf(d), null, null)
  return { open, oldestDeferredAt, repeatWalls }
}

// clearingTripwire() — the tripwire rollup. orient ran each open deferral's recorded
// `clearing-probe` (one bounded command apiece) and reported whether the event
// looks satisfied. This turns the hits into a hand-back line. It is a TRIPWIRE and
// nothing more: no deferral is cleared, no index is edited, no gate moves. The
// probe stage still owns evidence — this only ensures that an event which has
// quietly come true gets NOTICED, instead of an AC shipping uncleared while its
// emulator sat booted on the same screen.
export function clearingTripwire(priorDeferrals) {
  const hits = (priorDeferrals || []).filter(d => d && d.clearingProbeHit === true)
  if (!hits.length) return null
  return hits.map(d => ({
    slice: d.slice || null,
    ac: d.ac || null,
    clearingEvent: d.clearingEvent || null,
    clearingProbe: d.clearingProbe || null,
  }))
}




// ownRouteBack() — an implement or a verify that stopped and asks for a new plan on its own word, with
// no answer that the driver passed to it: the slice gets one new plan in this run (chain.mjs).
export function ownRouteBack(stage, res) {
  return !!res && (stage === 'implement' || stage === 'verify') && res.status === 'hard-stop' && res.routeBack === 'plan'
}

// fixRoundLeft() — whether a verify that returned 'hard-stop' stopped for a code reason only: an
// acceptance criterion still fails after its fix round. A steering conflict, a question for the
// person, a route back, missing evidence that was not deferred, or an accepted verify is not fixed
// by another round.
export function fixRoundLeft(res) {
  if (!res || res.status !== 'hard-stop' || res.routeBack || res.transient || res.accepted === true) return false
  // A record that a held decision accepted is never sent back to implement.
  if (res.terminal && recordAccepted(res.terminal.record)) return false
  if (res.steeringConflict && String(res.steeringConflict).trim()) return false
  if (/^\s*steering\b/i.test(String(res.hardStopReason || ''))) return false
  if (Array.isArray(res.questions) && res.questions.length) return false
  const t = res.terminal
  if (!t || typeof t !== 'object' || t.result === 'blocked-runtime-evidence-missing') return false
  if (verifyClean(t, res.residual)) return false
  return t.substantiveResidual === true || t.convergence === 'escalated' || t.result === 'fail' || t.result === 'partial'
}
