import { stageResults } from '../../../../lib/verify-gate.mjs'

export function touchesCharter(results, charter) {
  const ids = (charter || []).map(c => c && c.id).filter(Boolean)
  return (results || []).some(r => ((r && r.decisions) || []).some(d => d && (d.class === 'intent-bearing' ||
    ids.some(id => String(d.decision || '').split(/[^A-Za-z0-9]+/).includes(id)))))
}

// sliceTable() — the run-end digest of the hand-back: a markdown table with one row per slice and
// one cell per stage, the status of the stage and a link to its record. The slug-wide review is a
// row of its own. Null when no stage ran.
export function sliceTable(o) {
  const order = ['plan', 'implement', 'verify', 'review']
  const rows = new Map()
  for (const r of stageResults(o)) {
    if (!r || !order.includes(r.stage)) continue
    const key = r.slice || 'slug-wide'
    if (!rows.has(key)) rows.set(key, {})
    const status = r.skipped ? 'skipped' : (r.status || '?')
    rows.get(key)[r.stage] = r.artifactPath ? `${status} ([record](${r.artifactPath}))` : status
  }
  if (!rows.size) return null
  return [`| slice | ${order.join(' | ')} |`, `|${'---|'.repeat(order.length + 1)}`,
    ...[...rows].map(([s, cells]) => `| ${s} | ${order.map(st => cells[st] || '-').join(' | ')} |`)].join('\n')
}

// steeringDigest() — the hand-back's steering line: what each stage said it honored,
// the stages that stopped on a steering conflict, and the checkpoint violations.
// Null when nothing in the run reported steering (no steer entry, or no entry applied).
export function steeringDigest(o) {
  const stages = stageResults(o)
  const honored = []
  const conflicts = []
  for (const r of stages) {
    if (!r) continue
    for (const h of r.steeringHonored || []) {
      if (h && String(h).trim()) honored.push({ slice: r.slice || null, stage: r.stage, honored: String(h).trim() })
    }
    if (r.steeringConflict && String(r.steeringConflict).trim()) {
      conflicts.push({ slice: r.slice || null, stage: r.stage, entry: String(r.steeringConflict).trim() })
    }
  }
  const violations = ((o && o.charterCheckpoints) || [])
    .flatMap(cp => ((cp && cp.steeringViolations) || []).map(v => ({ throughSlice: cp.throughSlice, ...v })))
  if (!honored.length && !conflicts.length && !violations.length) return null
  return { honored, conflicts, violations }
}

// decisionDigest() — the end-of-run rollup. Groups EVERY autonomous decision the run
// recorded (across all chains) by its class stamp (`class: implementation-detail`), so the
// human's post-run inspection is one structured section, not twelve artifacts. An
// intent-bearing stamp on an autonomous record is the tell that the policy overstepped —
// surfaced under `intentBearing` so it can't hide. Pure, like the other rollups.
// `unclassified` IS A GAP, NOT A CLASS. The old shape defaulted a missing
// stamp to 'unclassified', counted it as just another bucket, and let the headline
// "intent-bearing: 0" absorb it. But an unclassified decision is precisely a
// decision nobody has checked for intent — folding it into the zero inverts what
// the number means. So it is counted separately, it never lands in `byClass`, and
// the guarantee it qualifies is stated: 'exact' when everything is classified,
// 'suspect' when anything is not.
export function decisionDigest(o) {
  const stages = stageResults(o)
  const groups = {}
  let total = 0
  const intentBearing = []
  const unclassified = []
  for (const r of stages) {
    for (const d of (r && r.decisions) || []) {
      if (!d) continue
      total++
      const cls = d.class && String(d.class).trim()
      if (!cls) {
        unclassified.push({ slice: r.slice, stage: r.stage, decision: d.decision || d.what || d.summary || '' })
        continue
      }
      groups[cls] = (groups[cls] || 0) + 1
      if (cls === 'intent-bearing') intentBearing.push({ slice: r.slice, stage: r.stage, decision: d.decision || d.what || d.summary || '' })
    }
  }
  if (!total) return null
  return {
    total,
    byClass: groups,
    intentBearing,
    unclassified,
    // The doubtful decisions that a stage settled because they can be undone inside the packet.
    contested: stages.flatMap(r => ((r && r.decisions) || [])
      .filter(d => d && d.contested === true).map(d => ({ slice: r.slice, stage: r.stage, decision: d.decision || '' }))),
    // The load-bearing qualifier. 'suspect' means the run cannot honestly claim
    // zero intent-bearing escapes — some decisions were never checked.
    intentBearingGuarantee: unclassified.length ? 'suspect' : 'exact',
  }
}

// The held questions that a standing answer settled with no ask, each with the command that makes
// its key asked again.
export function standingSettledOf(o) {
  const out = []
  for (const r of stageResults(o)) {
    for (const d of (r && r.decisions) || []) {
      const key = d && typeof d.standingKey === 'string' ? d.standingKey.trim() : ''
      if (!key) continue
      out.push({ slice: r.slice || null, stage: r.stage || null, key, decision: d.decision || '', revoke: `${WF_CMD} standing decline "${projectRoot}" ${key}` })
    }
  }
  return out
}

// The verify items that a decision accepted this run, from every verify result: the person's
// answer (by 'person'), a live decision (by its id), or a delegate accept (by 'delegate').
export function acceptedResiduals(o) {
  const out = []
  for (const r of stageResults(o)) {
    const t = (r && r.terminal) || {}
    for (const a of Array.isArray(t.acceptedItems) ? t.acceptedItems : []) {
      if (a && a.item) out.push({ slice: r.slice || null, item: String(a.item), by: String(a.by || '?') })
    }
  }
  return out
}
