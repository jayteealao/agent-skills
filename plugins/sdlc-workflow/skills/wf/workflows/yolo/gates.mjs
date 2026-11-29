// stageResults() — every stage result of an outcome, in one list, for each hand-back roll-up.
// Slug mode keeps them in results[].ran, slice mode and update-deps in ran; the slug-wide
// review rides in slugWide and is added once (update-deps also has it in ran). A null entry
// (an agent that returned nothing) stays in the list: the error count reads it as fatal.
function stageResults(o) {
  if (!o) return []
  const chains = Array.isArray(o.results) ? o.results : (o.ran ? [{ ran: o.ran }] : [])
  const out = chains.flatMap(c => (c && c.ran) || [])
  if (o.slugWide && !out.includes(o.slugWide)) out.push(o.slugWide)
  return out
}

// verifyClean() — the SINGLE source of truth for "verify cleared the gate so the
// chain may proceed". Two ways to be clean:
//   1. result: pass — every AC met (code-only via tests, user-observable via evidence).
//   2. result: partial whose ONLY residual is user-observable AC the environment
//      genuinely could not evidence and that were therefore DEFERRED (recorded in
//      00-index runtime-evidence-deferrals; /wf ship will block on them later).
// Both require a converged/not-needed loop and NO substantive residual. A bare
// blocked-runtime-evidence-missing (un-evidenced AND un-deferred), a substantive
// fail/partial, or an escalated loop is NOT clean. driveVerify and evaluateGate
// share this so the in-loop decision and the defensive gate can never drift.
//
// The deferral is CONTRACT-authored into terminal.deferrals[], but verify subagents
// routinely park a plan-authorized deferral in the sibling residual[] instead (with
// substantiveResidual:false) — the driver, which can't see residual[] via terminal
// alone, then false-stopped a converged, defect-free slice as "did not converge"
// (~500k tokens per recurrence on any secret/live-service-gated AC). The guard that
// matters is NOT which array holds it — a substantive residual already returned false
// above, so by here any recorded entry is a non-substantive deferral/note. So accept
// the deferral from EITHER terminal.deferrals[] OR the residual[] the caller passes in.
//
// But "something was recorded" is NOT enough on its own: residual[] is the broader
// "deferred / could-not-fix" bucket, and a could-not-fix note need carry no `ac`. The
// collectDeferrals (the ship-block hand-back) surfaces a deferral only when it carries an
// `ac` — its push() guard drops any ac-less entry from BOTH arrays. So "something was
// recorded" is not enough on its own: residual[] is the broader "deferred / could-not-fix"
// bucket and a could-not-fix note need carry no `ac`. If this gate proceeded on a bare
// `.length > 0`, a partial whose only residual is an ac-less note would pass here yet
// record NOTHING for /wf ship to block on — the exact silently-dropped AC this function
// exists to stop. So the clean signal must MATCH the collector: a partial is clean only
// when at least one ac-bearing deferral exists in EITHER array.
function verifyClean(t, residual) {
  if (!t) return false
  // An item that a live decision accepts is cleared, whatever its kind: a decision of the person, a
  // standing answer, or a delegate accept. The verify agent lists it in acceptedItems with the id of
  // that decision, and keeps it out of substantiveResidual. Missing evidence that is not deferred is
  // never accepted this way. The accept clears the slice only when the agent named its failing
  // items (failingItems) and each of them is accepted: an accept of one item never clears another.
  // A substantiveResidual the agent left out is read as true: unknown is not clean.
  const residualKnown = t.substantiveResidual === false
  if (Array.isArray(t.acceptedItems) && t.acceptedItems.length > 0 && residualKnown &&
    t.result !== 'blocked-runtime-evidence-missing' && Array.isArray(t.failingItems)) {
    const accepted = new Set(t.acceptedItems.map(a => acKey(a && a.item)))
    if (t.failingItems.every(i => accepted.has(acKey(i)))) return true
  }
  const converged = t.convergence === 'converged' || t.convergence === 'not-needed'
  if (!converged || t.substantiveResidual === true) return false
  if (t.result === 'pass') return true
  if (!residualKnown) return false
  const hasAc = (arr) => Array.isArray(arr) && arr.some((d) => d && d.ac)
  return t.result === 'partial' && (hasAc(t.deferrals) || hasAc(residual))
}

// The answer of the person accepted the slice with its failing items: verify lists each of them
// in terminal.acceptedItems with by 'person'.
function personAccepted(t) {
  return !!t && Array.isArray(t.acceptedItems) && t.acceptedItems.some(a => a && a.by === 'person')
}

// acKey() — canonical AC identity for deferral dedupe/matching. Verify subagents
// routinely emit the SAME deferral in two shapes: fully-labeled in
// terminal.deferrals[] ("AC2 — three consecutive turns …", with a probe receipt)
// and bare in the sibling residual[] ("AC2", no receipt). Exact-string keying
// treats those as two different ACs — the bare copy then looks un-probed and
// probeGaps false-HARD-STOPs a compliant slice (Playster 2026-07-15: one 79-min
// resume plus a second run lost to exactly this). Extract the leading AC token
// when one exists (AC2, AC-7a, AC 3.1 …) and normalize case/separators; fall
// back to the trimmed string for free-form labels so unrelated labels never
// collide into one key.
function acKey(ac) {
  const s = String(ac ?? '').trim()
  const m = s.match(/^AC[-\s]?[\w.]+/i)
  return (m ? m[0] : s).replace(/[-\s]/g, '').toUpperCase()
}

// probeGaps() — the deferral-LAW compliance check that verifyClean deliberately does
// NOT enforce. verifyClean's accept condition is untouched (the v9.114 lesson: never
// hard-gate a converged, defect-free slice on a formatting technicality — that cost
// ~500k tokens per recurrence). But section "Attempt before declare" of verify/_deferrals.md requires a
// PROBE RECEIPT on every deferral — the literal capability-probe command + output tail
// executed THIS run. probeGaps returns the ac-bearing deferral entries (deduped by ac,
// across BOTH terminal.deferrals[] and the sibling residual[]) that carry no non-empty
// `probe`. Dedupe credits EITHER array: if any copy of an ac records a probe, that ac is
// compliant. driveVerify turns a non-empty result into ONE corrective re-run (soft),
// then a hard-stop (the law is not optional) — never a first-round hard gate.
// `res` is the verify result (its `decisions`) and `priorDeferrals` the index ledger: an AC that
// a recorded classification names other than runtime-evidence (build-capability, scope, …) is
// no deferral, so it needs no capability-probe receipt — the same precedence as reconcileDeferrals.
function notRuntimeAcs(res, priorDeferrals) {
  const out = new Set()
  for (const p of (priorDeferrals || [])) {
    const cls = p && p.ac && (p.classification || p.wallOwnership)
    if (cls && !isRuntimeEvidenceClass(cls)) out.add(acKey(p.ac))
  }
  for (const d of ((res && res.decisions) || [])) {
    if (!d || !d.ac || !d.classification) continue
    if (isRuntimeEvidenceClass(d.classification)) out.delete(acKey(d.ac))
    else out.add(acKey(d.ac))
  }
  return out
}

// The runtime-evidence deferrals of one verify result, each AC once: the entries that probeGaps
// would ask a receipt of, receipted or not.
function runtimeDeferralCount(t, residual, notRuntime = null) {
  const keys = new Set()
  for (const arr of [t && t.deferrals, residual]) {
    if (!Array.isArray(arr)) continue
    for (const d of arr) {
      if (!d || !d.ac) continue
      if (d.classification && !isRuntimeEvidenceClass(d.classification)) continue
      if (notRuntime && notRuntime.has(acKey(d.ac))) continue
      keys.add(acKey(d.ac))
    }
  }
  return keys.size
}

// What did not pass in a verify result, for the verify that runs after it: its residual items and
// its stop reason, at most 20.
function failedItems(raw) {
  if (!raw) return []
  return [
    ...(Array.isArray(raw.residual) ? raw.residual.map(d => d && (d.ac ? `${d.ac}${d.reason ? `: ${d.reason}` : ''}` : d.item || d.reason)).filter(Boolean) : []),
    ...(raw.hardStopReason ? [raw.hardStopReason] : []),
  ].slice(0, 20)
}

function probeGaps(t, residual, notRuntime = null) {
  const probed = new Set()       // acKey → some copy carries a non-empty probe
  const gapEntry = new Map()     // acKey → first probe-less entry seen (dedupe by acKey)
  const scan = (arr) => {
    if (!Array.isArray(arr)) return
    for (const d of arr) {
      if (!d || !d.ac) continue   // ac-less notes are not deferrals — ignored (matches collectDeferrals)
      // A recorded classification other than runtime-evidence is canonical: no receipt is owed.
      if (d.classification && !isRuntimeEvidenceClass(d.classification)) continue
      if (notRuntime && notRuntime.has(acKey(d.ac))) continue
      if (typeof d.probe === 'string' && d.probe.trim() !== '') probed.add(acKey(d.ac))
      else if (!gapEntry.has(acKey(d.ac))) gapEntry.set(acKey(d.ac), d)
    }
  }
  scan(t && t.deferrals)
  scan(residual)
  const gaps = []
  for (const [ac, entry] of gapEntry) if (!probed.has(ac)) gaps.push(entry)
  return gaps
}

// evaluateGate() — defensive double-check that a 'complete' status is backed by
// terminal fields that actually clear the gate (catches a subagent mis-report).
function evaluateGate(stage, res) {
  const t = (res && res.terminal) || {}
  if (stage === 'verify') {
    return verifyClean(t, res && res.residual) ? 'proceed' : 'hard-stop'   // same rule as driveVerify — deferral-only partial proceeds
  }
  if (stage === 'review') {
    // The review fixes every finding itself: only a BLOCKER that it could not fix stops the run.
    if (typeof t.couldNotFixBlockers === 'number') return t.couldNotFixBlockers === 0 ? 'proceed' : 'hard-stop'
    // REVIEW_CLEAN_VERDICTS of lib/lifecycle-done.mjs, spelled out: lint:drift compares the list.
    return ['ship', 'ship-with-caveats'].includes(t.verdict) && (t.blockerCount || 0) === 0 ? 'proceed' : 'hard-stop'
  }
  return res && res.status === 'complete' ? 'proceed' : 'hard-stop'   // plan / implement / shape
}

// collectDeferrals() — gather the runtime-evidence deferrals every verify stage
// recorded, across whichever shape this outcome took (slice mode → outcome.ran;
// slug mode → outcome.results[].ran). They are the run's ship-blocking residue:
// the hand-back names them so the user knows what /wf ship will refuse until a
// /wf probe (or a re-verify in a capable environment) clears each one.
function collectDeferrals(o) {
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
// THE AGGREGATE MAY NOT CONTRADICT ITS INPUTS.
//
// The run report is a re-derivation: collectDeferrals walks the stage returns and
// decides what counts as a runtime-evidence deferral. When that re-derivation
// disagreed with what was actually RECORDED, the re-derivation won silently — and
// once told the user that an AC was a runtime-evidence deferral while the run's own
// recorded decision said the opposite ("stays a build-capability deferral, NOT
// runtime-evidence"). The user was steered into a `/wf probe` that could not
// possibly help.
//
// The rule is precedence, not cleverness: a classification RECORDED by a stage
// decision, or carried by the index's deferral ledger, is canonical over anything
// the driver re-derives. Where they disagree the ledger's answer is reported,
// annotated `reconciled` — never a silent re-label. Where they agree, nothing
// happens and nothing is reported.
//
// `runtimeEvidence` is the only classification that belongs in
// outcome.runtimeEvidenceDeferrals (that list is what /wf ship blocks on). Anything
// a decision classified otherwise — build-capability, scope, external-dependency —
// moves out of it and into `reconciled`, where it is still visible but no longer
// pointing the user at the wrong command.
// ---------------------------------------------------------------------------
function classificationIndex(o, priorDeferrals) {
  const map = new Map()   // acKey → { classification, source }
  // Lower precedence: the index ledger read at orientation.
  for (const d of (priorDeferrals || [])) {
    if (!d || !d.ac) continue
    const cls = d.classification || d.wallOwnership
    if (cls) map.set(acKey(d.ac), { classification: String(cls), source: 'index-ledger' })
  }
  // Higher precedence: a classification this run's own stage decisions recorded.
  for (const r of stageResults(o)) {
    for (const d of (r && r.decisions) || []) {
      if (!d || !d.ac || !d.classification) continue
      map.set(acKey(d.ac), { classification: String(d.classification), source: 'recorded-decision' })
    }
  }
  return map
}

// A classification counts as "this is a runtime-evidence deferral" only when it
// says so. Absent classification = no disagreement = leave the entry alone.
function isRuntimeEvidenceClass(cls) {
  const s = String(cls || '').trim().toLowerCase()
  if (!s) return true
  return s === 'runtime-evidence' || s === 'environment-negotiable' || s === 'external'
}

function reconcileDeferrals(o, deferrals, priorDeferrals) {
  const map = classificationIndex(o, priorDeferrals)
  if (!map.size) return { deferrals, reconciled: [] }
  const kept = []
  const reconciled = []
  for (const d of deferrals) {
    const rec = map.get(acKey(d && d.ac))
    if (!rec || isRuntimeEvidenceClass(rec.classification)) { kept.push(d); continue }
    reconciled.push({
      ...d,
      driverDerived: 'runtime-evidence',
      recordedClassification: rec.classification,
      source: rec.source,
      note: `the run's ${rec.source === 'recorded-decision' ? 'own recorded decision' : 'index deferral ledger'} classifies this as '${rec.classification}', not a runtime-evidence deferral — the recorded classification is canonical and this entry is NOT in the /wf ship block list`,
    })
  }
  return { deferrals: kept, reconciled }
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
function collectSubstantiveFailures(o) {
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
function collectSubagentErrors(o) {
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
function deferralPressure(priorDeferrals, runDeferrals) {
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
function clearingTripwire(priorDeferrals) {
  const hits = (priorDeferrals || []).filter(d => d && d.clearingProbeHit === true && d.authorized !== true)
  if (!hits.length) return null
  return hits.map(d => ({
    slice: d.slice || null,
    ac: d.ac || null,
    clearingEvent: d.clearingEvent || null,
    clearingProbe: d.clearingProbe || null,
  }))
}




// fixRoundLeft() — whether a verify that returned 'hard-stop' stopped for a code reason only: an
// acceptance criterion still fails after its fix round. A steering conflict, a question for the
// person, a route back, or missing evidence that was not deferred is not fixed by another round.
function fixRoundLeft(res) {
  if (!res || res.status !== 'hard-stop' || res.routeBack || res.transient) return false
  if (res.steeringConflict && String(res.steeringConflict).trim()) return false
  if (/^\s*steering\b/i.test(String(res.hardStopReason || ''))) return false
  if (Array.isArray(res.questions) && res.questions.length) return false
  const t = res.terminal
  if (!t || typeof t !== 'object' || t.result === 'blocked-runtime-evidence-missing') return false
  if (verifyClean(t, res.residual)) return false
  return t.substantiveResidual === true || t.convergence === 'escalated' || t.result === 'fail' || t.result === 'partial'
}
