import { SLICE_DONE } from '../../../../lib/enums.mjs'

// Liveness of the PREVIOUS driver, judged in code from the journal entries orient reports.
// The yardstick is the run's own cadence: past its longest inter-entry gap (and a 20-minute
// floor, so a run with one slow first agent is not called dead), a newest entry that is an
// agent-start means that agent never returned and its writes may be half-finished
// (presumedDead); a newest agent-end means every agent returned (stoppedCleanly). Entries
// of THIS run (ownRunId) are excluded: orient writes its own heartbeat before it reads.
// An unparseable clock yields neither verdict — a journal that exists proves nothing.
export function judgeLiveness(journal, ownRunId) {
  if (!journal || journal.present !== true || !Array.isArray(journal.entries)) return { present: false }
  const all = journal.entries
    .filter(e => e && typeof e.at === 'string' && !Number.isNaN(Date.parse(e.at)) && (!ownRunId || e.run !== ownRunId))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  if (!all.length) return { present: false }
  const newest = all[all.length - 1]
  const entries = newest.run ? all.filter(e => e.run === newest.run) : all
  let longestGapMinutes = 0
  for (let i = 1; i < entries.length; i++) {
    longestGapMinutes = Math.max(longestGapMinutes, (Date.parse(entries[i].at) - Date.parse(entries[i - 1].at)) / 60000)
  }
  const now = Date.parse(journal.nowAt || '')
  // No clock from orient: the age of the newest entry is unknown, so no verdict is made from it.
  const clockUnknown = Number.isNaN(now)
  const minutesSinceLastEntry = Number.isNaN(now) ? 0 : Math.max(0, (now - Date.parse(newest.at)) / 60000)
  const quiet = !Number.isNaN(now) && minutesSinceLastEntry > Math.max(longestGapMinutes, 20)
  const out = {
    present: true,
    runId: newest.run || journal.runId || '',
    lastEntryAt: newest.at,
    lastEvent: newest.event || '',
    lastStage: newest.stage || '',
    lastSlice: newest.slice || '',
    minutesSinceLastEntry,
    longestGapMinutes,
    clockUnknown,
    presumedDead: quiet && newest.event === 'agent-start',
    stoppedCleanly: quiet && newest.event === 'agent-end',
  }
  if (newest.event === 'agent-end' && newest.status) out.lastStatus = newest.status
  return out
}

// orientGaps() — the checks of orient's result that the run cannot go on without. A strategy that
// is not one of the three is read as one that takes no commits: no work runs beside other work. A
// design gate that orient did not report is not settled. Returns { stop, route, notes }; it also
// sets idx.branch.commits and idx.designSettled to the values the run uses.
export function orientGaps(idx) {
  const notes = []
  const b = idx.branch || (idx.branch = {})
  const strategy = String(b.strategy || '')
  if (!['dedicated', 'shared', 'none'].includes(strategy)) notes.push(`branch-strategy '${strategy || '(none)'}' is not dedicated, shared or none: no work runs beside other work in this run`)
  b.commits = strategy === 'dedicated' || strategy === 'shared'
  if (typeof idx.designSettled !== 'boolean') { notes.push('orient did not report the design gate: a slice added with a ux-impact other than none waits for the next run'); idx.designSettled = false }
  if (idx.priorRun && idx.priorRun.present === true && idx.priorRun.clockUnknown === true) notes.push('no clock from orient; the liveness of the previous driver is unknown')
  if (strategy === 'dedicated' && !String(b.target || '').trim()) {
    return { stop: 'strategy dedicated has no target branch', route: 'set the branch of the workflow in 00-index.md (or set branch-strategy to shared)', notes }
  }
  if (!String(b.base || '').trim()) {
    return { stop: 'no base branch: the index records no base-branch and the repository has no default branch', route: 'set base-branch in 00-index.md', notes }
  }
  return { stop: null, route: '', notes }
}

// settleAccepted() — the status judged in code whether the accept of a verify closed it
// (verifyAccepted); it outranks the stage marks that orient wrote. A slice that routes back is left.
export function settleAccepted(slices) {
  for (const s of slices || []) {
    if (!s || !s.stages || typeof s.verifyAccepted !== 'boolean' || s.routeBack === 'plan') continue
    s.stages.verify = s.verifyAccepted ? 'done' : 'todo'
    const open = Object.values(s.stages).includes('todo')
    if (!open) s.reverifyReason = 'none'
    else if (!s.verifyAccepted || s.reverifyReason === 'none') s.reverifyReason = 'new-work'
  }
}

// walkOrder() — the walk order of a roster: topological
// order of dependsOn, with roster order as the tie-break. A cycle, or a name outside the
// roster, keeps roster order for the slices that are left.
export function walkOrder(slices) {
  const list = (slices || []).filter(s => s && s.slice)
  const names = new Set(list.map(s => s.slice))
  const placed = new Set()
  const out = []
  let left = list
  while (left.length) {
    const next = left.find(s => (s.dependsOn || []).every(d => d === s.slice || !names.has(d) || placed.has(d)))
    if (!next) return out.concat(left)
    out.push(next)
    placed.add(next.slice)
    left = left.filter(s => s !== next)
  }
  return out
}

// shortRead() — a roster read that cannot be used: it is empty, or it holds fewer rows than the roster has
// slices. A row that the copying agent left out would look like a slice that left the roster.
export function shortRead(fresh) {
  const rows = ((fresh && fresh.slices) || []).filter(r => r && r.slice)
  return !rows.length || (Number.isInteger(fresh.total) && rows.length < fresh.total)
}

// rewalk() — the walk of the slices still to drive, from a fresh read of the roster.
// `left` are the slices not yet driven, in walk order; `fresh` is a rosterNow() result;
// `known` holds every slice that orient saw. The fresh depends-on and roster order win.
// A slice the roster now marks skipped or dropped, or no longer lists, is retired, so the
// walk skips it; one that a change set removed names the set (`changedBy`). A slice added after
// orient is driven in this run when nothing of it exists yet (fresh: no stage record, so orient's
// done rules have nothing to judge) or a change set or the person added it not yet started
// (`changedBy`, roster defined), its design gate holds (ux-impact none, or `designSettled`), and
// every slice it depends on is on the roster; else it is reported and the next run drives it.
// A slice whose issues were carried in after its plan is listed in `carried`: its plan is
// written again before its implement. `vanished` names the slices with no row: the end of the walk
// looks for each of them again. An empty or a short read (shortRead) keeps `left`.
export function rewalk(left, fresh, known, { designSettled = false } = {}) {
  const rows = ((fresh && fresh.slices) || []).filter(r => r && r.slice)
  if (shortRead(fresh)) return { list: left, changes: rows.length ? [`the read gave ${rows.length} of ${fresh.total} slices and is not used`] : [], added: [], taken: [], carried: [], vanished: [] }
  const at = new Map(rows.map(r => [r.slice, r]))
  const pos = new Map(rows.map((r, i) => [r.slice, i]))
  const changes = []
  const vanished = []
  const kept = left.map(s => {
    const r = at.get(s.slice)
    if (!r) {
      if (s.status !== 'dropped') { changes.push(`'${s.slice}' left the roster`); vanished.push(s.slice) }
      return { ...s, status: 'dropped' }
    }
    const status = r.roster === 'skipped' || r.roster === 'dropped' ? r.roster : s.status
    if (status !== s.status) changes.push(`'${s.slice}' is now ${status}${r.changedBy ? ` by ${r.changedBy}` : ''}`)
    const was = s.dependsOn || []
    const dependsOn = Array.isArray(r.dependsOn) ? r.dependsOn.map(String) : was
    if (dependsOn.join('\n') !== was.join('\n')) changes.push(`'${s.slice}' now runs after ${dependsOn.join(', ') || 'nothing'}`)
    // The size and the design gate of a slice follow the roster too: a split or a carry changes them.
    const fresher = {}
    for (const k of ['complexity', 'uxImpact', 'estimatedSteps']) {
      if (r[k] != null && r[k] !== s[k]) { fresher[k] = r[k]; if (s[k] != null) changes.push(`'${s.slice}' ${k} is now ${r[k]}`) }
    }
    return { ...s, ...fresher, status, dependsOn }
  })
  const added = []
  const taken = []
  for (const r of rows) {
    if (known.has(r.slice)) continue
    const deps = Array.isArray(r.dependsOn) ? r.dependsOn.map(String) : []
    const closed = SLICE_DONE.has(String(r.roster))
    const designOk = r.uxImpact === 'none' || designSettled === true
    const depsOk = deps.every(d => at.has(d))
    // A slice that a change set (or the person) added and that has not started counts as fresh:
    // the records it carries from its old workflow are not work of this one yet.
    const by = r.changedBy && (r.roster || 'defined') === 'defined' ? String(r.changedBy) : null
    if ((r.fresh === true || by) && !closed && designOk && depsOk) {
      taken.push(r.slice)
      kept.push({ slice: r.slice, status: r.roster || 'defined', dependsOn: deps, complexity: r.complexity || null, uxImpact: r.uxImpact || null, estimatedSteps: r.estimatedSteps ?? null, reverifyReason: 'new-work', added: true, ...(by ? { addedBy: by } : {}), stages: { plan: 'todo', implement: 'todo', verify: 'todo', review: 'todo' } })
    } else {
      added.push({ slice: r.slice, why: closed ? `it is ${r.roster}` : r.fresh !== true && !by ? 'it has stage records that orient did not judge' :!designOk ? (r.uxImpact ? 'its ux-impact is not none and the design is not settled' : 'its ux-impact is not set and the design is not settled') : `it depends on ${deps.filter(d => !at.has(d)).join(', ')}, which the roster does not list` })
    }
  }
  if (taken.length) changes.push(`added: ${taken.join(', ')}`)
  const rank = (s) => (pos.has(s.slice) ? pos.get(s.slice) : rows.length)
  const ordered = kept.map((s, i) => ({ s, i })).sort((a, b) => rank(a.s) - rank(b.s) || a.i - b.i).map(x => x.s)
  const list = walkOrder(ordered)
  if (list.map(s => s.slice).join('\n') !== left.map(s => s.slice).join('\n')) {
    changes.push(`the walk is now ${list.map(s => s.slice).join(' → ')}`)
  }
  const carried = rows.filter(r => r.carriedAt && (!r.planAt || String(r.carriedAt) > String(r.planAt))).map(r => r.slice)
  return { list, changes, added, taken, carried, vanished }
}

// sliceRange() — the commits of one slice for its review: from the parent of its first step commit
// to HEAD, or to `tip` (the branch of a review that runs behind). With no step commit on record, the review reads the commits that the step records name.
export function sliceRange(sliceArg, idx, tip = 'HEAD') {
  const e = ((idx && idx.slices) || []).find(s => s && s.slice === sliceArg)
  const first = e && typeof e.firstStepSha === 'string' && /^[0-9a-f]{7,40}$/.test(e.firstStepSha.trim()) ? e.firstStepSha.trim() : null
  return first ? `${first}^..${tip}` : `<the parent of the first step commit that ${WF_CMD} step where names for '${sliceArg}'>..${tip}`
}

// newestBuild() — the slice whose implement was written last, from the status rows that orient copied.
export function newestBuild(slices) {
  const built = (slices || []).filter(s => s && s.stages && s.stages.implement === 'done')
  if (!built.length) return null
  const dated = built.filter(s => s.implementAt && !Number.isNaN(Date.parse(s.implementAt)))
  if (!dated.length) return { slice: null, at: null, unknown: true }
  const last = dated.reduce((a, b) => (Date.parse(b.implementAt) > Date.parse(a.implementAt) ? b : a))
  return { slice: last.slice, at: last.implementAt, unknown: false }
}

// planOlderThanBuild() — true when the plan of the slice may not know the code of the newest build.
export function planOlderThanBuild(entry, build) {
  if (!build || !entry) return false
  if (build.unknown) return true
  if (build.slice === entry.slice) return false
  const plan = Date.parse(entry.planAt || '')
  return Number.isNaN(plan) || Date.parse(build.at) > plan
}
