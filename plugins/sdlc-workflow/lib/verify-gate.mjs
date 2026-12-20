// The rules of a clean verify and of its deferrals, in one place: `record stage-done verify`
// (lib/stage-gates.mjs) runs them for a hand-run verify, and the yolo driver runs the same
// functions for a driven one: the build of the driver (scripts/build-drivers.mjs) inlines this
// module. So it stays pure: no import, and nothing but declarations.

/** A deferral entry is open while its cleared-by names nothing (absent, null or blank). */
export const isOpenDeferral = (d) => Boolean(d && typeof d === 'object' && String(d['cleared-by'] ?? '').trim() === '');

/** True when a classification says runtime evidence (runtime-evidence, environment-negotiable, external), or says nothing. */
export function isRuntimeEvidenceClass(cls) {
  const s = String(cls || '').trim().toLowerCase()
  if (!s) return true
  return s === 'runtime-evidence' || s === 'environment-negotiable' || s === 'external'
}

/** The canonical identity of an acceptance criterion: the leading AC token (AC2, AC-7a, AC 3.1) without case or separators, else the trimmed label. A labeled and a bare copy of one AC count once. */
export function acKey(ac) {
  const s = String(ac ?? '').trim()
  const m = s.match(/^AC[-\s]?[\w.]+/i)
  return (m ? m[0] : s).replace(/[-\s]/g, '').toUpperCase()
}

/**
 * The identity of an accepted or failing item: the AC token of acKey when the item starts with one;
 * else the text before its first ':' without case, punctuation or spaces. "strength-gap" and
 * "Strength gap: 3 of 5 pass" are one item.
 */
export function itemKey(item) {
  const s = String(item ?? '').trim()
  if (/^AC[-\s]?[\w.]+/i.test(s)) return acKey(s)
  const head = s.includes(':') ? s.slice(0, s.indexOf(':')) : s
  return head.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

const AC_TOKEN = /\bAC[-\s]?\d\w*(?:\.\d+)?/gi

/**
 * The failing items that no accepted item names. An accepted item names each criterion whose token
 * (AC-4) stands in its text, or the item with its own itemKey. An accepted item with no token is a
 * description in free words: each one stands in for one failing item, so an accept in words is not
 * read as an accept that forgot something.
 */
export function notAccepted(failing, accepted) {
  const items = (accepted || []).map((i) => String(i ?? '').trim()).filter(Boolean)
  const named = new Set(items.flatMap((i) => [itemKey(i), ...(i.match(AC_TOKEN) || []).map(acKey)]))
  const keys = new Set((failing || []).map(itemKey))
  const left = (failing || []).filter((i) => !named.has(itemKey(i)))
  const free = items.filter((i) => !(i.match(AC_TOKEN) || []).length && !keys.has(itemKey(i))).length
  return left.length > free ? left : []
}

/** The stage results of a driver outcome: each chain of a slug run, or the one chain of a slice run, and the slug-wide review once. */
export function stageResults(o) {
  if (!o) return []
  const chains = Array.isArray(o.results) ? o.results : (o.ran ? [{ ran: o.ran }] : [])
  const out = chains.flatMap(c => (c && c.ran) || [])
  if (o.slugWide && !out.includes(o.slugWide)) out.push(o.slugWide)
  return out
}

/** acKey → { classification, source } of the run: a classification that a stage decision recorded outranks the one of the index ledger. */
export function classificationIndex(o, priorDeferrals) {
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

/** Move each deferral that a recorded classification names other than runtime evidence out of the ship-block list, into `reconciled`, with a note. */
export function reconcileDeferrals(o, deferrals, priorDeferrals) {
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

/** The acKeys that a recorded classification (the index ledger, then the decisions of the result) names other than runtime evidence: they owe no probe receipt. */
export function notRuntimeAcs(res, priorDeferrals) {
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

/** The runtime-evidence deferrals of one verify result, each AC once, receipted or not. */
export function runtimeDeferralCount(t, residual, notRuntime = null) {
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

/** The runtime-evidence deferrals (across `t.deferrals` and `residual`, each AC once) that carry no probe receipt: a non-empty `probe` on any copy of the AC credits it. */
export function probeGaps(t, residual, notRuntime = null) {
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

/**
 * Is a verify clean enough to go on? A pass, or a partial whose only residue is ac-bearing
 * deferrals, on a converged (or not-needed) loop with no substantive residual; or an accept
 * that names every failing item. Unknown residual is not clean.
 */
export function verifyClean(t, residual) {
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
    const accepted = new Set(t.acceptedItems.map(a => itemKey(a && a.item)))
    if (t.failingItems.every(i => accepted.has(itemKey(i)))) return true
  }
  const converged = t.convergence === 'converged' || t.convergence === 'not-needed'
  if (!converged || t.substantiveResidual === true) return false
  if (t.result === 'pass') return true
  if (!residualKnown) return false
  const hasAc = (arr) => Array.isArray(arr) && arr.some((d) => d && d.ac)
  return t.result === 'partial' && (hasAc(t.deferrals) || hasAc(residual))
}

// ---------------------------------------------------------------- the verify record

/** The open deferral entries of the index that a slice recorded or absorbed, each with its position in the list. */
export function sliceDeferrals(index, slice) {
  const list = Array.isArray(index?.['runtime-evidence-deferrals']) ? index['runtime-evidence-deferrals'] : [];
  return list.map((d, at) => ({ d, at }))
    .filter(({ d }) => isOpenDeferral(d))
    .filter(({ d }) => d.slice === slice || (Array.isArray(d['absorbed-by']) && d['absorbed-by'].includes(slice)));
}

/**
 * The verify record of a slice in the shape of a driver's verify terminal, for verifyClean and
 * probeGaps: `result` and `convergence` of the record, its open deferrals (an index entry with no
 * `ac` is keyed by its reason), and `substantiveResidual`. The residue is known from the
 * acceptance counts (an AC that is neither met nor a runtime-evidence deferral is residue), or,
 * with no counts, from `interactive-verification: deferred`; else it is unknown.
 */
export function recordTerminal(verify, index, slice) {
  const deferrals = sliceDeferrals(index, slice).map(({ d, at }) => ({
    ac: String(d.ac ?? d.reason ?? `${d.slice}#${at}`),
    reason: d.reason ?? null,
    at,
    ...(typeof d.probe === 'string' ? { probe: d.probe } : {}),
    ...(d.classification || d['wall-ownership'] ? { classification: String(d.classification ?? d['wall-ownership']) } : {}),
    own: d.slice === slice,
    clearingProbe: typeof d['clearing-probe'] === 'string' ? d['clearing-probe'] : null,
  }));
  const t = { result: String(verify?.result ?? ''), convergence: String(verify?.convergence ?? ''), deferrals };
  const met = verify?.['metric-acceptance-met'];
  const total = verify?.['metric-acceptance-total'];
  if (typeof met === 'number' && typeof total === 'number') t.substantiveResidual = total - met > runtimeDeferralCount(t, []);
  else if (verify?.['interactive-verification'] === 'deferred') t.substantiveResidual = false;
  return t;
}

/**
 * The contradictions of a verify record that says pass: a mock rung counted as evidence, an AC
 * that is not met, or a deferred interactive check. [] when the record does not say pass.
 */
export function verifyResultProblems(fm) {
  if (!fm || fm.result !== 'pass') return [];
  const out = [];
  const mock = fm['metric-acceptance-mock-rung'];
  if (typeof mock === 'number' && mock > 0) out.push(`result: pass but metric-acceptance-mock-rung is ${mock}: a mock, static or asserted rung does not evidence a user-observable AC. Climb to a live rung (for a task AC: re-read the system of record, live, or record a cited attestation, attested), or defer the AC (interactive-verification: deferred and a runtime-evidence-deferrals entry) and write result: partial`);
  const met = fm['metric-acceptance-met'];
  const total = fm['metric-acceptance-total'];
  if (typeof met === 'number' && typeof total === 'number' && total > 0 && met < total) out.push(`result: pass but metric-acceptance-met (${met}) < metric-acceptance-total (${total}): evidence each unmet AC, or write result: partial or fail`);
  if (fm['interactive-verification'] === 'deferred') out.push('result: pass but interactive-verification: deferred: a deferred AC has no runtime evidence, so write result: partial');
  return out;
}

/**
 * What an accept of a verify record leaves open: each criterion that its `ac-evidence` calls not-met
 * or failed, that is no open runtime-evidence deferral of the slice, and that no item of
 * `accepted-items` names. [] for a record with no accept, or with no list of items (an older record).
 */
export function acceptLeavesOpen(verify, index, slice) {
  const items = Array.isArray(verify?.['accepted-items']) ? verify['accepted-items'].filter((i) => String(i ?? '').trim()) : [];
  if (!String(verify?.['accepted-by'] ?? '').trim() || !items.length) return [];
  const deferred = new Set(sliceDeferrals(index, slice).map(({ d }) => acKey(d.ac ?? '')).filter(Boolean));
  const failing = (Array.isArray(verify['ac-evidence']) ? verify['ac-evidence'] : [])
    .filter((e) => e && /^(not[- ]met|fail(ed)?)$/i.test(String(e.result ?? '')) && /^AC/i.test(String(e.ac ?? '').trim()))
    .map((e) => String(e.ac).trim())
    .filter((ac) => !deferred.has(acKey(ac)));
  return notAccepted(failing, items);
}

/**
 * Does the accept of a verify record close the verify? True when it names every failing item and the
 * record waits for nothing. A missing runtime evidence is never accepted this way.
 */
export function acceptCloses(verify, index, slice) {
  const items = Array.isArray(verify?.['accepted-items']) ? verify['accepted-items'].filter((i) => String(i ?? '').trim()) : [];
  return !!String(verify?.['accepted-by'] ?? '').trim() && items.length > 0 && String(verify.result ?? '') !== 'blocked-runtime-evidence-missing' &&
    String(verify.status ?? '') !== 'awaiting-input' && !acceptLeavesOpen(verify, index, slice).length;
}

/**
 * Where a verify leaves its slice in the roster: `complete` for a pass, `deferred` for a clean
 * partial whose only residue is open runtime-evidence deferrals, and `in-progress` for each other
 * outcome. A partial or fail whose failing items a decision accepted (`accepted-by` and
 * `accepted-items`; `record stage-done verify` checks the accept against the decision store first)
 * settles the slice like a pass: `complete`, or `deferred` while an open runtime-evidence deferral
 * of the slice stands. With a failing item that the accept leaves out, the slice stays `in-progress`. A missing runtime evidence is never accepted this way.
 */
export function verifyRosterStatus(verify, index, slice) {
  const t = recordTerminal(verify, index, slice);
  if (t.result === 'pass') return 'complete';
  if (acceptCloses(verify, index, slice)) {
    return runtimeDeferralCount(t, []) > 0 ? 'deferred' : 'complete';
  }
  if (t.result === 'partial' && runtimeDeferralCount(t, []) > 0 && verifyClean(t, [])) return 'deferred';
  return 'in-progress';
}
