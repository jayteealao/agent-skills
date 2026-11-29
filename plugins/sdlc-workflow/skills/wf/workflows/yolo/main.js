// ===========================================================================
// Control flow
// ===========================================================================
phase('Orient')
log(`yolo: orienting slug '${slug}'${slice ? ` slice '${slice}'` : ' (slug mode)'}`)
let idx = await orient()
if (!idx) {
  // A null return means the orient subagent was skipped or died on a terminal
  // API error after retries — NOT a workflow-readiness problem. Resume is free,
  // so the route is simply to re-run.
  return { ok: false, stopped: true, transient: true, reason: 'orient did not return (subagent skipped or hit a transient API error) — re-run to retry; resume skips completed stages', route: `/wf yolo ${slug}${slice ? ' ' + slice : ''}` }
}
// Adopt the runId orient minted (this script has no clock of its own) so every
// later heartbeat is attributable to THIS run.
RUN_ID = GIVEN_RUN_ID || (idx.runId && String(idx.runId).trim()) || `run-${slug}`
// A value orient left out is unknown, never the value that lets the run go on. A not-ready orient
// stops below with its own reason.
if (idx.ok !== false) {
  const gaps = orientGaps(idx)
  for (const n of gaps.notes) log(`orient: ${n}`)
  if (gaps.stop) {
    await runEnd('orient', gaps.stop)
    return { ok: false, stopped: true, reason: gaps.stop, route: `${gaps.route}, then re-run /wf yolo ${slug}${slice ? ' ' + slice : ''}` }
  }
}
// A plan that an earlier run wrote can be older than the code of a slice that was built after it.
// The counter of this run starts at 0, so the built slices of the roster say that code has moved:
// such a plan is checked against the code before its implement, as a plan written ahead in this run is.
PRIOR_BUILD = newestBuild(idx.slices)
// An issue carried into a slice after its plan was written: the plan is written again before its
// implement, on the first slice of this run as on every later one.
for (const s of idx.slices || []) {
  if (!s || !s.carriedAt || (s.stages && s.stages.implement === 'done')) continue
  const plan = Date.parse(s.planAt || '')
  if (Number.isNaN(plan) || Date.parse(s.carriedAt) > plan) CARRIED_ISSUES.add(s.slice)
}
// Say what the PREVIOUS driver's journal shows, before anything else.
// Silence is the finding: a driver that died leaves a journal that simply stops, and
// the whole point is that this is now stated rather than inferred away.
const priorDriver = idx.priorRun && idx.priorRun.present === true ? idx.priorRun : null
if (priorDriver && priorDriver.presumedDead === true) {
  log(`prior driver PRESUMED DEAD — journal silent since ${priorDriver.lastEntryAt} (${Math.round(priorDriver.minutesSinceLastEntry || 0)} min; its own longest gap was ${Math.round(priorDriver.longestGapMinutes || 0)} min), last seen at ${priorDriver.lastStage || 'an unknown stage'}${priorDriver.lastSlice ? ` on '${priorDriver.lastSlice}'` : ''}. Its partial writes are treated as suspect: every stage re-reads control files fresh before editing.`)
} else if (priorDriver && priorDriver.stoppedCleanly === true) {
  log(`prior driver stopped cleanly at ${priorDriver.lastStage || 'an unknown stage'}${priorDriver.lastSlice ? ` on '${priorDriver.lastSlice}'` : ''} (${priorDriver.lastStatus || 'no status'}, ${priorDriver.lastEntryAt}) — resuming from its recorded state`)
}
if (!idx.ok) {
  const notReady = idx.blockReason || 'workflow not ready (intake/shape/design/slice/plan incomplete, or a terminal-analysis type with no decided build)'
  await runEnd('orient', notReady)
  return { ok: false, stopped: true, mode: idx.mode, reason: notReady, route: idx.route, ...(priorDriver ? { priorDriver } : {}) }
}

// A run that stopped can leave a side branch with commits that HEAD lacks: the fix commits of a
// verify that ran beside the next slice, or the steps of a slice built in a scratch copy. This run
// takes the fixes in before any other work. With them left behind, the slice would be verified
// and built on without them.
for (const b of (idx.leftoverBranches || [])) {
  if (!b || !b.branch || !(b.ahead > 0)) continue
  const what = `the branch ${b.branch} holds ${b.ahead} commit${b.ahead === 1 ? '' : 's'} of an earlier run that HEAD does not have`
  let why = null
  if (b.kind === 'verify') {
    log(`${what} — the merge stage takes them in first`)
    const m = await mergeSide(b.slice, { name: `verify-${b.slice}`, branch: b.branch }, null)
    if (m && m.ok === true) { log(`merge:${b.slice} — the fix commits of the earlier run are in${(m.resolved || []).length ? ` (a conflict was resolved in ${m.resolved.join(', ')})` : ''}`); continue }
    why = `${what}, and they could not be merged: ${m && (m.conflicts || []).length ? `a conflict in ${m.conflicts.join(', ')}` : (m && m.note) || 'the merge agent did not return'}`
  } else {
    why = `${what}: the work of slice '${b.slice}' that was built in a scratch copy`
  }
  const route = `merge ${b.branch} with a merge commit so that both changes hold, or delete the branch when its work is not wanted, then re-run /wf yolo ${slug}`
  await runEnd('merge', why)
  return stopOut('merge', why, { mode: idx.mode, route, ...(priorDriver ? { priorDriver } : {}) })
}
// Branch posture — DEDICATED only. Land the tree on the slug branch (create it from
// base-branch if it does not exist yet) BEFORE driving any stage, so the whole run —
// plan included — happens on the dedicated branch rather than leaving implement to
// mint it mid-chain. shared/none never switch: the drive runs on the checked-out tree.
let branchAction = null
if (idx.branch.strategy === 'dedicated' && !idx.branch.match) {
  const b = await ensureBranch(idx)
  if (!b || !b.ok) {
    await runEnd('branch', (b && b.reason) || 'dedicated branch posture could not be resolved')
    return { ok: false, stopped: true, reason: (b && b.reason) || 'dedicated branch posture could not be resolved', route: `resolve the dedicated branch '${idx.branch.target}' (currently on '${idx.branch.current}'), then re-run /wf yolo ${slug}${slice ? ' ' + slice : ''}` }
  }
  if (b.switched) {
    const from = b.from || idx.branch.base || idx.branch.current
    branchAction = { action: b.action || 'switched', target: idx.branch.target, base: from }
    log(`branch: ${b.action === 'created' ? `created '${idx.branch.target}' from '${from}'` : `switched to '${idx.branch.target}'`} before drive`)
  }
}

phase('Drive')
let outcome

if (idx.workflowType === 'update-deps') {
  // ---- Self-managed class — update-deps drives its own tier-ordered exec. --
  // Not a per-slice chain: one exec (self-authors 05/06) then slug-wide review.
  outcome = await driveUpdateDeps(idx)
} else if (idx.mode === 'slice') {
  // ---- Slice mode — drive one slice, then route to the next. -------------
  const stages = idx.reviewScope === 'per-slice'
    ? ['plan', 'implement', 'verify', 'review']
    : ['plan', 'implement', 'verify']           // slug-wide: stop before review (it runs once, later)
  // A skipped or dropped slice left the roster: it is not driven, and the route skips such slices.
  const retired = (s) => s && (s.status === 'skipped' || s.status === 'dropped')
  const target = idx.slices.find(s => s.slice === idx.targetSlice)
  const i = idx.slices.findIndex(s => s.slice === idx.targetSlice)
  const later = i >= 0 ? idx.slices.slice(i + 1).find(s => !retired(s) && s.status !== 'complete') : null
  const next = later ? later.slice : null
  const chain = retired(target)
    ? stopOut('orient', `slice '${idx.targetSlice}' is status: ${target.status} in the roster: there is nothing to drive`, { ran: [], route: next ? `/wf yolo ${slug} ${next}` : `/wf yolo ${slug}` })
    : await driveChain(stages, idx.targetSlice, idx)
  let route
  if (chain.stopped) {
    route = chain.route || `address the gate at '${chain.stoppedAt}', then re-run /wf yolo ${slug} ${idx.targetSlice}`
  } else if (next) {
    route = `/wf yolo ${slug} ${next}`
  } else {
    route = idx.reviewScope === 'slug-wide' ? `/wf yolo ${slug}` : `/wf ship ${slug}`   // last slice → finalizer
  }
  outcome = { ok: !chain.stopped, mode: 'slice', slice: idx.targetSlice, reviewScope: idx.reviewScope, stopped: chain.stopped, stoppedAt: chain.stoppedAt, reason: chain.reason, ran: chain.ran, route, ...(chain.questions ? { questions: chain.questions } : {}) }
} else {
  // ---- Slug mode — sequential over the roster. ---------------------------
  // Each slice runs plan → implement → verify, in roster order. Implement writes code on the
  // shared tree, so one slice is built at a time. Three things may overlap that build: the plan
  // of the next slice (planAhead), the verify of the slice before (verifyBehind, in a scratch
  // worktree on a side branch), and a second slice whose plan shares no file (pairSlices, in a side checkout).
  const reviewPer = idx.reviewScope === 'per-slice'
  const perSliceStages = reviewPer ? ['plan', 'implement', 'verify', 'review'] : ['plan', 'implement', 'verify']
  const results = []
  const charterCheckpoints = []

  // ---- THE WORK THIS RUN EXISTS FOR GOES FIRST. -------------------------
  // The re-challenge law (a stale wall must be re-probed) is correct, but it was
  // running as a PREFIX of the roster walk. So a driver launched for a slug-wide
  // review spent its whole life re-verifying already terminal-clean slices — its
  // own orientation had even predicted "the substantive work this run is the
  // slug-wide review" — and then died before starting it. Nothing was wrong with
  // the re-challenge; it was scheduled ahead of the target.
  //
  // Partition, then order: real work → the run's target (the slug-wide review) →
  // the bookkeeping sweep, all in the SAME run. Re-challenging a wall changes what
  // is proven about a slice, never what the slice's diff contains, so the review
  // reads the same code whichever side of it the sweep runs on.
  const isSweep = (s) => s && s.reverifyReason === 'deferral-rechallenge'
  const primary = idx.slices.filter(s => !isSweep(s))
  const sweep = idx.slices.filter(isSweep)
  if (sweep.length) {
    log(`work ordering: ${primary.filter(s => s.status !== 'skipped' && s.status !== 'dropped').length} slice(s) with real work run first; ${sweep.length} terminal-clean slice(s) whose only residue is an open deferral are re-challenged AFTER the target, as a bounded wall probe rather than a full re-verify`)
  }

  // OVERLAPPING WORK. The slices still run in roster order, and every gate stays where it is.
  // plansAhead: the plan of the next slice, started when the implement of this one starts.
  // pendingVerify: the verify of a slice, running in a scratch worktree at its last commit
  // while the next slice is built; it is settled at the next slice boundary.
  const stagesOf = (name) => ((idx.slices.find(x => x.slice === name) || {}).stages) || {}
  const plansAhead = new Map()
  let pendingVerify = null
  const plannedEarly = new Set()
  const planDone = (name) => stagesOf(name).plan === 'done' || plannedEarly.has(name)
  const retiredNow = (x) => x.status === 'skipped' || x.status === 'dropped'
  const wroteAny = (w) => w && w.ok === true && Array.isArray(w.wrote) && w.wrote.length > 0

  // settleBehind() — take the result of the verify that ran behind. Its fix commits join the tip
  // first: the implement beside it merged the ones that were handed over, and the merge stage takes
  // the rest. A merge that cannot be made is carried, with the branch kept, into the implement of
  // `carryTo` (the next slice that has not been built), and the run goes on; with no such slice
  // the run stops. A clean result then stands when its checks also pass on the merged code. A
  // result that failed for a code reason sends the slice back to implement, then verify. Any
  // other result runs the verify again in the main checkout, at the tip. Returns a stop, or null.
  async function settleBehind(carryTo = null) {
    if (!pendingVerify) return null
    const p = pendingVerify
    pendingVerify = null
    const raw = await p.promise
    const m = await mergeSide(p.slice, p.side, p.next || null)
    const merged = !!m && m.ok === true
    if (!merged) {
      const why = m && (m.conflicts || []).length ? `a conflict in ${m.conflicts.join(', ')}${m.note ? ` (${m.note})` : ''}` : (m && m.note) || 'the merge agent did not return'
      if (carryTo && carryTo !== p.slice) {
        CARRIED_BRANCHES.set(carryTo, { branch: p.side.branch, from: p.slice, conflicts: (m && m.conflicts) || [] })
        log(`merge:${p.slice} — the fix branch ${p.side.branch} is not merged (${why}): it is carried into the implement of '${carryTo}', and the run goes on. The verify of '${p.slice}' stays open until a later run`)
        return null
      }
      return stopOut('merge', `the fix branch ${p.side.branch} of the verify of '${p.slice}' is not merged: ${why}. Its fixes are on that branch. Merge it with a merge commit so that both changes hold, then re-run /wf yolo ${slug}`, { mode: 'slug', reviewScope: idx.reviewScope, results, stoppedSlice: p.slice, route: `git merge --no-ff ${p.side.branch}, then /wf yolo ${slug}` })
    }
    if (m.note) log(`merge:${p.slice} — ${m.note}`)
    if ((m.resolved || []).length) log(`merge:${p.slice} — a conflict was resolved in ${m.resolved.join(', ')}`)
    const t = (raw && raw.terminal) || {}
    const passed = !!raw && raw.status === 'complete' && verifyClean(t, raw.residual) && probeGaps(t, raw.residual, notRuntimeAcs(raw, idx.priorDeferrals)).length === 0
    let clean = passed
    // The verify passed on the code of its own branch. When that branch made fix commits, or the
    // merge was resolved by hand, the checks of the slice run once more on the code that holds both.
    // The merge agent made a merge commit only when the branch held commits: the word of the verify alone does not decide.
    const fixed = (!!raw && !!raw.headEnd && raw.headEnd !== p.sha) || m.merged === true
    const joined = (m.resolved || []).length > 0 || (m.regenerate || []).length > 0
    if (passed && (fixed || joined)) {
      const rc = (m.regenerate || []).length
        ? { ok: false, reds: [`generated files to make again: ${m.regenerate.join(', ')}`] }
        : await recheckSlice(p.slice, joined ? 'The merge of its fix commits had a conflict that was resolved.' : 'Its fix commits were merged into the work of the next slice.')
      if (rc && rc.ok === true) log(`the checks of '${p.slice}' pass on the merged code`)
      else {
        clean = false
        log(`the checks of '${p.slice}' do not pass on the merged code (${rc ? (rc.reds || []).join('; ') || rc.note || 'no detail' : 'the re-check did not return'}) — the verify runs again, at the tip`)
      }
    }
    if (clean) {
      const { res } = await settle({ ...raw, stage: 'verify', slice: p.slice }, idx, p.chain.ran)
      log(`verify:${p.slice} passed behind, from ${p.sha}, during the next implement`)
      if (!wroteAny(res && res.sliceWriteBack)) await writeBackSliceStatus(p.slice, idx, ['plan', 'implement', 'verify'])
      return null
    }
    // The verify at the tip starts from the evidence of the one that ran behind: it reruns what did
    // not pass there and the tests of what changed since, not the whole suite from scratch.
    const carry = raw ? { sha: p.sha, artifact: raw.artifactPath || null, result: t.result || raw.status || null, failed: failedItems(raw) } : null
    // A verify behind that failed for a code reason after its fix rounds needs a builder, not
    // another verify: the slice goes back to implement, and the verify after it starts from this one.
    const sendBack = !passed && fixRoundLeft(raw)
    if (sendBack) log(`the verify of '${p.slice}' that ran behind failed for a code reason (${raw.hardStopReason || (t.result || raw.status)}) — sent back to implement, then verify`)
    else if (!passed) log(`the verify of '${p.slice}' that ran behind did not pass (${raw ? raw.hardStopReason || raw.status : 'no result'}) — it runs again in the main checkout, at the tip`)
    const v = sendBack
      ? await driveChain(['implement', 'verify'], p.slice, idx, { sentBack: { reason: raw.hardStopReason || 'the verify that ran behind did not converge', carry: { artifact: carry.artifact, result: carry.result, failed: carry.failed } } })
      : await driveChain(['verify'], p.slice, idx, carry ? { carry } : {})
    p.chain.ran.push(...(v.ran || []))
    if (!v.stopped) return null
    return stopOut(v.stoppedAt, v.reason, { mode: 'slug', reviewScope: idx.reviewScope, results, stoppedSlice: p.slice, route: v.route || `address the gate at '${v.stoppedAt}' on slice '${p.slice}', then re-run /wf yolo ${slug}`, ...(v.questions ? { questions: v.questions } : {}) })
  }

  // driveRoster() — walk one partition, then settle the work that still overlaps. Returns a
  // stop-outcome, or null when the whole list cleared. `bounded` marks the re-challenge sweep.
  async function driveRoster(list, bounded) {
    const stop = await walkRoster(list, bounded)
    const late = await settleBehind()
    // A plan written ahead for a slice that this run did not reach is on disk: the next run uses it.
    for (const [name, p] of plansAhead) { await p.promise; log(`the plan of '${name}' was written ahead and not used in this run — the next run starts from it`) }
    plansAhead.clear()
    return bothStops(stop, late)
  }

  // drivePair() — two slices whose plans share no file, built at the same time: `a` in the main
  // checkout, `b` in a scratch worktree on a side branch. Both plans are written first, and code
  // compares their file lists. The side branch is merged with a merge commit before `b` verifies.
  // Returns { stop, paired }: paired is false when the pair cannot be built together, and then
  // only the plans ran.
  async function drivePair(a, b, walk) {
    const tail = perSliceStages.filter(x => x !== 'plan')
    const stopOf = (chain, name) => stopOut(chain.stoppedAt, chain.reason, { ...walk, stoppedSlice: name, route: chain.route || `address the gate at '${chain.stoppedAt}' on slice '${name}', then re-run /wf yolo ${slug}`, ...(chain.questions ? { questions: chain.questions } : {}) })
    const ra = { slice: a.slice, ran: [], stopped: false }
    const rb = { slice: b.slice, ran: [], stopped: false }
    results.push(ra, rb)
    const take = (into, chain) => { into.ran.push(...(chain.ran || [])); if (chain.stopped) Object.assign(into, { stoppedAt: chain.stoppedAt, reason: chain.reason, stopped: true }) }
    for (const [x, into] of [[a, ra], [b, rb]]) {
      if (planDone(x.slice) && !CARRIED_ISSUES.has(x.slice)) continue
      const pa = plansAhead.get(x.slice)
      plansAhead.delete(x.slice)
      const c = await driveChain(['plan'], x.slice, idx, { noWriteBack: true, ...(pa ? { planAhead: pa } : {}), ...(CARRIED_ISSUES.delete(x.slice) ? { carriedIssues: true } : {}) })
      take(into, c)
      if (c.stopped) return { stop: stopOf(c, x.slice), paired: true }
      plannedEarly.add(x.slice)
    }
    const pc = await pairCheck(a.slice, b.slice)
    if (!pc || pc.known !== true || (pc.shared || []).length) {
      log(`slices '${a.slice}' and '${b.slice}' are not built together: ${pc && pc.known === true ? `their plans share ${pc.shared.slice(0, 3).join(', ')}` : 'one of the plans names no files'}`)
      return { stop: null, paired: false, ra, rb }
    }
    const side = { name: `pair-${b.slice}`, branch: `side/${slug}/${b.slice}`, with: a.slice }
    log(`slices '${a.slice}' and '${b.slice}' share no planned file — building both: '${b.slice}' in a side checkout on ${side.branch}`)
    const [ca, cb] = await Promise.all([
      driveChain(tail, a.slice, idx, {}),
      driveChain(['implement'], b.slice, idx, { side, noWriteBack: true }),
    ])
    take(ra, ca)
    take(rb, cb)
    // The side branch is merged whenever its implement finished, so the records and the branch agree.
    if (!cb.stopped) {
      const m = await mergeSide(b.slice, side, a.slice)
      if (!m || m.ok !== true) {
        const why = m && (m.conflicts || []).length ? `a conflict in ${m.conflicts.join(', ')}` : (m && m.note) || 'the merge agent did not return'
        return { stop: stopOut('merge', `the side branch ${side.branch} of slice '${b.slice}' is not merged: ${why}. Its implement is complete on that branch. Merge it with a merge commit, then re-run /wf yolo ${slug}`, { ...walk, stoppedSlice: b.slice, route: `git merge --no-ff ${side.branch}, then /wf yolo ${slug}` }), paired: true }
      }
      if (m.note) log(`merge:${b.slice} — ${m.note}`)
    }
    if (ca.stopped) return { stop: stopOf(ca, a.slice), paired: true }
    if (cb.stopped) return { stop: stopOut(cb.stoppedAt, `${cb.reason} (the work of '${b.slice}' is on the branch ${side.branch}, in .scratch/worktrees/${slug}/${side.name})`, { ...walk, stoppedSlice: b.slice, route: cb.route || `address the gate on slice '${b.slice}', then re-run /wf yolo ${slug}`, ...(cb.questions ? { questions: cb.questions } : {}) }), paired: true }
    const rest = tail.filter(x => x !== 'implement')
    if (rest.length) {
      const vb = await driveChain(rest, b.slice, idx, {})
      take(rb, vb)
      if (vb.stopped) return { stop: stopOf(vb, b.slice), paired: true }
    }
    return { stop: null, paired: true }
  }

  // ---- the issues of the talk, at each slice boundary ---------------------
  // issueRuns: the investigations of this run (id → { done, final, result }). They run alongside
  // the next slice; their placement is applied at the boundary after it. `finished` holds the
  // slices that ended in this run: an issue delivered to one of their stages and not closed is
  // placed again, one rung higher.
  const issueRuns = new Map()
  const finished = new Set()
  const issueReport = { investigated: [], placed: [], held: [], notStarted: [] }
  let issuesStarted = 0
  const activeInvestigations = () => [...issueRuns.values()].filter(r => !r.done).length

  function startInvestigations(open) {
    for (const i of open) {
      if (issueRuns.has(i.id) || i.placed) continue
      // An earlier run investigated it: its record is placed, not written again.
      if ((idx.issueRecords || []).includes(issueKeyOf(i.id))) {
        issueRuns.set(i.id, { done: true, final: false, issue: i, reused: true, result: { record: issueRecordOf(issueKeyOf(i.id)) } })
        log(`issue ${i.id} has an investigation from an earlier run (${issueRecordOf(issueKeyOf(i.id))}) — placing it, not investigating it again`)
        continue
      }
      if (issuesStarted >= ISSUE_MAX_PER_RUN) {
        if (!issueReport.notStarted.includes(i.id)) { issueReport.notStarted.push(i.id); log(`issue ${i.id} is not investigated in this run: ${ISSUE_MAX_PER_RUN} were (issues.maxPerRun); the next run takes it`) }
        continue
      }
      if (activeInvestigations() >= ISSUE_MAX_PARALLEL) break
      startOne(i, false)
    }
  }
  // Each run counts against issues.maxPerRun, the second run for the facts left out too.
  function startOne(issue, final) {
    issuesStarted++
    const run = { done: false, final, issue }
    run.promise = investigateIssue(issue, final).catch(() => null).then(r => { run.done = true; run.result = r; return r })
    issueRuns.set(issue.id, run)
    log(`yolo → investigate issue ${issue.id} (from ${issue.by})${final ? ' again, for the facts that were left out' : ''}, alongside the next slice`)
  }

  // The issues to place now: each finished investigation, each refused delivery, each delivery
  // to a stage that ended without it, and each issue held for the person (an answer may be in).
  function issuesToPlace(open) {
    const ids = []
    for (const i of open) {
      const run = issueRuns.get(i.id)
      if (run && !run.done) continue
      if (run && run.done && !run.placedOnce) { ids.push(i.id); continue }
      if (!i.placed) continue
      const text = String(i.placed.text || '')
      const target = (text.match(/→ (\S+:\S+)/) || [])[1]
      const ended = target && target !== 'review:slug-wide' && finished.has(target.split(':')[1])
      // A held issue waits for its answer: it is placed again only when the person answered it.
      const held = /held for the person/.test(text)
      const answered = held && ANSWERED.some(a => a && a.key === `issue-${issueKeyOf(i.id)}`)
      if ((i.refused || []).length || ended || answered) ids.push(i.id)
    }
    return ids
  }

  // issueBoundary() — between two slices: place what is ready, then start new investigations.
  // Returns the roster read to walk on (read again when a placement changed it).
  async function issueBoundary(after, fresh, { drain = false } = {}) {
    if (drain) {
      const waiting = [...issueRuns.values()].filter(r => !r.done)
      if (waiting.length) log(`the walk waits for ${waiting.length} issue investigation(s) before the end of the run`)
      await Promise.all(waiting.map(r => r.promise))
    }
    const open = (fresh && fresh.issues) || []
    const ids = issuesToPlace(open)
    let changed = false
    if (ids.length) {
      const finals = ids.filter(id => (issueRuns.get(id) || {}).final)
      const running = pendingVerify ? [`verify:${pendingVerify.slice}`] : []
      const placed = await placeIssues(ids, { after, running, reviewOpen: !reviewPer, final: finals })
      for (const r of (placed && placed.results) || []) {
        const run = issueRuns.get(r.id)
        if (run) run.placedOnce = true
        if (r.error) { log(`issue ${r.id} is not placed: ${r.error}`); continue }
        if (r.already && !r.waiting) continue
        if (r.status === 'incomplete') {
          if (run && !run.final && issuesStarted < ISSUE_MAX_PER_RUN && activeInvestigations() < ISSUE_MAX_PARALLEL) { startOne(run.issue, true); continue }
          log(`issue ${r.id}: the investigation left facts out — ${r.why || 'no detail'}`)
          continue
        }
        if (r.waiting || r.status === 'ask') {
          if (!issueReport.held.includes(r.id)) { issueReport.held.push(r.id); log(`issue ${r.id} is held for the person: ${r.why || 'see the held question'} — the run builds the other slices`) }
          continue
        }
        issueReport.placed.push({ id: r.id, rung: r.rung, target: r.target, action: r.action })
        log(`issue ${r.id} placed: rung ${r.rung} → ${r.target || 'none'} (${r.action}) — ${r.why || ''}`)
        if (r.action === 'add' || r.action === 'carry') changed = true
      }
      if (changed) fresh = await rosterNow(after)
    }
    if (!drain) startInvestigations(((fresh && fresh.issues) || []))
    for (const [id, run] of issueRuns) if (run.done && run.result && run.result.ok && !issueReport.investigated.includes(id)) issueReport.investigated.push(id)
    return fresh
  }

  // walkOn() — the walk after a boundary: the fresh roster, the slices added to it, and the
  // plans written again for issues that were carried in.
  async function walkOn(after, left, known, announced) {
    let fresh = await rosterNow(after)
    fresh = await issueBoundary(after, fresh)
    const next = rewalk(left, fresh, known, { designSettled: idx.designSettled === true })
    return takeWalk(after, next, known, announced)
  }
  async function takeWalk(after, next, known, announced) {
    if (next.changes.length) log(`roster changed during '${after}': ${next.changes.join('; ')}`)
    for (const n of next.taken) {
      const e = next.list.find(x => x.slice === n)
      known.add(n)
      if (e && !idx.slices.some(x => x.slice === n)) idx.slices.push(e)
      log(`slice '${n}' was added to the roster during this run — driven in this run`)
    }
    const added = next.added.filter(a => !announced.has(a.slice))
    added.forEach(a => announced.add(a.slice))
    if (added.length) log(`slice(s) added to the roster after this run started: ${added.map(a => `${a.slice} (${a.why})`).join(', ')} — not driven in this run; the next /wf yolo ${slug} drives them`)
    for (const n of next.carried) {
      if (!next.list.some(x => x.slice === n) || CARRIED_ISSUES.has(n)) continue
      const pa = plansAhead.get(n)
      if (pa) { await pa.promise; plansAhead.delete(n) }
      plannedEarly.delete(n)
      CARRIED_ISSUES.add(n)
    }
    return next.list
  }

  async function walkRoster(list, bounded) {
    // The fields of every stop of the roster walk.
    const walk = { mode: 'slug', reviewScope: idx.reviewScope, results }
    // A checkpoint window in which no stage ran built nothing, so it is not checked: a resumed
    // run otherwise re-checks every finished slice first. A window whose decisions touched the
    // charter adds the charter commitments to the check.
    let workSinceCheckpoint = false
    let charterTouched = false
    // The slices still to drive. The primary pass reads the roster again after each slice
    // that ran a stage, so an order or a retirement made during the run takes effect at
    // the next slice. A slice that ran nothing took no time, so nothing is read after it.
    let left = [...list]
    const known = new Set((idx.slices || []).map(x => x.slice))
    const announced = new Set()
    for (let si = 0; left.length; si++) {
      const s = left.shift()
      // An already-skipped roster entry (00-index slices[].status: skipped, with its
      // skip record) has nothing to drive — walking it into verify HARD-STOPs the
      // whole run at a slice a human already retired. Skip it, keep it countable.
      if (s.status === 'skipped' || s.status === 'dropped') {
        log(`slice '${s.slice}' is status: ${s.status} in the roster — skipping (it left the roster; nothing to drive)`)
        results.push({ slice: s.slice, skipped: true, ran: [], stopped: false })
        continue
      }
      const mine = stagesOf(s.slice)
      const nextUp = () => left.find(x => !retiredNow(x)) || null
      // The slice that takes a fix branch that could not be merged: the next one whose implement has not run.
      const carryTarget = () => { const n = nextUp(); return n && stagesOf(n.slice).implement !== 'done' ? n.slice : null }
      const unrelated = (x, y) => !(x.dependsOn || []).includes(y.slice) && !(y.dependsOn || []).includes(x.slice)
      // ---- two slices at once (pairSlices) ---------------------------------
      // Only for two slices that both still need their implement, that do not depend on each
      // other, and that carry no answer; the branch must take commits.
      const mate = PAIR_SLICES && !bounded && idx.branch.commits === true ? nextUp() : null
      const pairable = (x) => stagesOf(x.slice).implement !== 'done' && !answeredFor(ANSWERED, 'plan', x.slice) && !answeredFor(ANSWERED, 'implement', x.slice) && !answeredFor(ANSWERED, 'verify', x.slice)
      if (mate && pairable(s) && pairable(mate) && unrelated(s, mate)) {
        const pair = await drivePair(s, mate, walk)
        if (pair.paired) {
          left = left.filter(x => x !== mate)
          workSinceCheckpoint = true
          charterTouched = true
          const lateP = await settleBehind(carryTarget())
          if (pair.stop || lateP) return bothStops(pair.stop, lateP)
          finished.add(s.slice); finished.add(mate.slice)
          left = await walkOn(mate.slice, left, known, announced)
          continue
        }
        // Not a pair: both plans are written, and the two slices run one after the other.
      }
      // ---- the plan of the next slice, ahead (planAhead) ---------------------
      const beforeImplement = () => {
        if (!PLAN_AHEAD || bounded) return
        const n = nextUp()
        if (!n || plansAhead.has(n.slice) || planDone(n.slice)) return
        // A slice that needs the code of this one is planned after that code exists.
        if ((n.dependsOn || []).includes(s.slice) || answeredFor(ANSWERED, 'plan', n.slice)) return
        log(`yolo → plan ${slug} ${n.slice} (ahead, during the implement of '${s.slice}')`)
        plansAhead.set(n.slice, { during: s.slice, codeMoved, promise: runStage('plan', n.slice, idx, { ahead: s.slice }).catch(() => null) })
      }
      // ---- the verify of this slice, behind (verifyBehind) -------------------
      // Not for an xs or s slice (its implement agent verifies), not for the last slice, not for a
      // slice that carries an answer for its verify, and not on a branch that takes no commit. Not
      // when the next slice's implement is already done (a run that resumes): nothing would build
      // beside the verify, and its code is on the tip already, so the verify runs at the tip.
      const behind = VERIFY_BEHIND && !bounded && !reviewPer && idx.branch.commits === true && !SELF_VERIFY_SIZES.includes(s.complexity) && mine.verify !== 'done' && !answeredFor(ANSWERED, 'verify', s.slice) && !!nextUp() && stagesOf(nextUp().slice).implement !== 'done'
      const ahead = plansAhead.get(s.slice)
      plansAhead.delete(s.slice)
      // While a verify runs behind, this slice stops after its implement: the fix commits of that
      // verify join the tip before this slice is verified.
      const split = behind || !!pendingVerify
      const stagesNow = (split ? ['plan', 'implement'] : perSliceStages).filter(x => !(x === 'plan' && plannedEarly.has(s.slice)))
      const chain = await driveChain(stagesNow, s.slice, idx, { bounded, beforeImplement, ...(CARRIED_ISSUES.delete(s.slice) ? { carriedIssues: true } : {}), ...(ahead ? { planAhead: ahead } : {}), ...(split ? { noWriteBack: true } : {}), ...(pendingVerify ? { beside: { slice: pendingVerify.slice, branch: pendingVerify.side.branch } } : {}) })
      results.push(chain)
      if ((chain.ran || []).length > 0) workSinceCheckpoint = true
      if (touchesCharter(chain.ran, idx.charter)) charterTouched = true
      // The verify of the slice before this one ran during this implement: its result is due now.
      const late = await settleBehind(carryTarget())
      if (chain.stopped) {
        return bothStops(stopOut(chain.stoppedAt, chain.reason, { ...walk, stoppedSlice: s.slice, route: chain.route || `address the gate at '${chain.stoppedAt}' on slice '${s.slice}', then re-run /wf yolo ${slug}`, ...(chain.questions ? { questions: chain.questions } : {}) }), late)
      }
      if (late) return late
      if (split) {
        if (behind && chain.headEnd && nextUp()) {
          log(`yolo → verify ${slug} ${s.slice} (behind, at ${chain.headEnd}, during the next implement)`)
          const side = { name: `verify-${s.slice}`, branch: `verify/${slug}/${s.slice}` }
          const nextSlice = (nextUp() || {}).slice || null
          pendingVerify = { slice: s.slice, sha: chain.headEnd, chain, side, next: nextSlice, promise: runStage('verify', s.slice, idx, { behind: { sha: chain.headEnd, ...side, next: nextSlice } }).catch(() => null) }
        } else {
          // No commit id to verify at, or no slice left to build: the rest of the slice runs here.
          const v = await driveChain(perSliceStages.filter(x => x !== 'plan' && x !== 'implement'), s.slice, idx, {})
          chain.ran.push(...(v.ran || []))
          if (v.stopped) return stopOut(v.stoppedAt, v.reason, { ...walk, stoppedSlice: s.slice, route: v.route || `address the gate at '${v.stoppedAt}' on slice '${s.slice}', then re-run /wf yolo ${slug}`, ...(v.questions ? { questions: v.questions } : {}) })
        }
      }
      // Charter fidelity checkpoint every K slices (not after the last, which the
      // slug-wide review + final scenario cover). A `broken` commitment stops the run.
      // Only on the primary pass: the sweep builds nothing, so it cannot drift a charter.
      const isLast = left.length === 0
      const checkpointDue = !bounded && !isLast && (si + 1) % CHECKPOINT_EVERY === 0
      // A check is due only after a window in which a stage ran.
      if (checkpointDue && !workSinceCheckpoint) {
        log(`charter checkpoint after '${s.slice}' skipped — no stage ran since the last checkpoint`)
      } else if (checkpointDue) {
        const touched = charterTouched
        workSinceCheckpoint = false
        charterTouched = false
        const cp = await charterCheckpoint(idx, s.slice, { charterTouched: touched })
        if (cp) {
          charterCheckpoints.push({ throughSlice: s.slice, ...cp })
          const broken = (cp.commitments || []).filter(c => c && c.status === 'broken')
          const atRisk = (cp.commitments || []).filter(c => c && c.status === 'at-risk')
          if (atRisk.length) log(`charter checkpoint after '${s.slice}': ${atRisk.length} commitment(s) at-risk — ${atRisk.map(c => c.id).join(', ')}`)
          if (broken.length) {
            return stopOut('charter-checkpoint', `charter commitment(s) BROKEN after '${s.slice}': ${broken.map(c => `${c.id} (${c.note || 'no note'})`).join('; ')} — the build has departed from what the intake committed to; a human must re-decide before continuing`, { ...walk, stoppedSlice: s.slice, charterCheckpoints, route: `read the broken commitment(s), decide whether to re-shape or accept, then re-run /wf yolo ${slug}` })
          }
          // Standing steering — a crossed veto outranks every auto-resolve, so it stops the run.
          const crossed = (cp.steeringViolations || []).filter(v => v && v.kind === 'veto')
          const vetoes = crossed.filter(v => !SHOWN_STEERING.has(String(v.entry)))
          if (crossed.length > vetoes.length) log(`steering check after '${s.slice}': ${crossed.length - vetoes.length} veto(es) the person saw at an earlier stop — not a stop again`)
          for (const v of vetoes) SHOWN_STEERING.add(String(v.entry))
          const prefs = (cp.steeringViolations || []).filter(v => v && v.kind === 'preference')
          if (prefs.length) log(`steering check after '${s.slice}': ${prefs.length} preference(s) not followed — ${prefs.map(v => v.entry).join('; ')}`)
          if (vetoes.length) {
            return stopOut('steering-checkpoint', `steering veto(es) CROSSED after '${s.slice}': ${vetoes.map(v => `"${v.entry}"${v.note ? ` (${v.note})` : ''}`).join('; ')} — the built code contradicts the user's standing instructions in the decision store`, { ...walk, stoppedSlice: s.slice, charterCheckpoints, route: `read the crossed veto(es) with wf.mjs decide list --kind steer, fix the code or supersede the entry, then re-run /wf yolo ${slug}` })
          }
        }
      }
      finished.add(s.slice)
      if (!bounded && (chain.ran || []).length) left = await walkOn(s.slice, left, known, announced)
      // The end of the walk: the investigations still running finish, and their placements are
      // applied, so that a slice added for an issue is still driven in this run.
      if (!bounded && !left.length && issueRuns.size) {
        for (let round = 0; round < 3 && !left.length && [...issueRuns.values()].some(r => !r.done || !r.placedOnce); round++) {
          const fresh = await issueBoundary(s.slice, await rosterNow(s.slice), { drain: true })
          left = await takeWalk(s.slice, rewalk([], fresh, known, { designSettled: idx.designSettled === true }), known, announced)
        }
      }
    }
    return null
  }

  // The walk follows depends-on, then roster order.
  outcome = await driveRoster(walkOrder(primary), false)
  if (!outcome) {
    if (reviewPer) {
      // Endpoint: every per-slice review clean. Stop before ship.
      outcome = { ok: true, mode: 'slug', reviewScope: 'per-slice', stopped: false, results, route: `/wf ship ${slug}` }
    } else {
      // slug-wide: every slice verified → ONE slug-wide review over the branch diff.
      // This is the run's TARGET, so it runs before the re-challenge sweep.
      outcome = await slugWideReview(idx, results)
    }
  }
  // The bounded re-challenge sweep, last — after the target, in the same run. A
  // stop here is real (a wall that fell now needs evidence the slice cannot yet
  // produce), but it can no longer starve the work the run was launched for.
  if (!outcome.stopped && sweep.length) {
    const swept = await driveRoster(sweep, true)
    // The slug-wide review already ran: the hand-back keeps it, and the route resumes at the swept slice.
    if (swept) {
      const resume = swept.stoppedSlice && typeof swept.route === 'string' && swept.route.endsWith(`/wf yolo ${slug}`)
        ? `${swept.route} ${swept.stoppedSlice}` : swept.route
      outcome = { ...swept, slugWide: outcome.slugWide, sweptAfterTarget: true, route: resume }
    }
  }
  // Surface the charter checkpoints on the slug hand-back (both the stop and the endpoint).
  if (charterCheckpoints.length && !outcome.charterCheckpoints) outcome.charterCheckpoints = charterCheckpoints
  // The issues of the talk that this run investigated, placed, or held for the person.
  if (issueReport.investigated.length || issueReport.placed.length || issueReport.held.length || issueReport.notStarted.length) outcome.issues = issueReport
}

// Collect, then RECONCILE against what was actually recorded. The driver's
// re-derivation never overrides a classification a stage decision or the index
// ledger already made; where they disagree the recorded answer is reported and the
// disagreement is named, so the aggregate can no longer contradict its own inputs.
const collected = collectDeferrals(outcome)
const { deferrals, reconciled } = reconcileDeferrals(outcome, collected, idx.priorDeferrals)
if (deferrals.length) {
  outcome.runtimeEvidenceDeferrals = deferrals
  log(`runtime-evidence deferrals on this run: ${deferrals.length} — review proceeds; /wf ship blocks until each is cleared by /wf probe or a re-verify in a capable environment`)
}
if (reconciled.length) {
  outcome.reconciled = reconciled
  log(`reconciled ${reconciled.length} deferral classification(s) against the recorded ledger: ${reconciled.map(r => `${r.ac} is '${r.recordedClassification}' per the ${r.source}, not a runtime-evidence deferral`).join('; ')} — reported, never silently re-labeled`)
}
// Verify's recorded FAIL semantics survive into the outcome, beside the
// deferrals and never merged into them. A fail says the behavior is wrong; a
// deferral says evidence is missing. Reporting the first as the second sends the
// user to collect evidence for a defect.
const failures = collectSubstantiveFailures(outcome)
if (failures.length) {
  outcome.substantiveFailures = failures
  log(`substantive verify failures this run: ${failures.length} (${failures.map(f => f.slice || 'slug').join(', ')}) — these are DEFECTS, not deferrals, and no /wf probe will clear them`)
}
// Honest error accounting. "0 errors" may no longer coexist with subagents
// that hit rejected writes or schema retries and recovered.
const subagentErrors = collectSubagentErrors(outcome)
if (subagentErrors) {
  outcome.subagentErrors = subagentErrors
  log(`subagent errors this run: ${subagentErrors.recovered} recovered, ${subagentErrors.fatal} fatal across ${subagentErrors.agents.length} agent(s) — recovered errors did not change any verdict, but the run does not claim zero`)
}
// Clearing-event tripwire: an event that already came true gets NOTICED.
const tripwire = clearingTripwire(idx.priorDeferrals)
if (tripwire) {
  outcome.clearingEventsSatisfied = tripwire
  log(`clearing-event tripwire: ${tripwire.length} open deferral(s) appear ALREADY CLEARED by their recorded clearing-probe (${tripwire.map(t => `${t.slice || '?'}/${t.ac || '?'}`).join(', ')}) — run /wf probe ${slug} to capture the evidence; nothing was cleared automatically`)
}
// The previous driver's fate rides on the hand-back, so a resuming session
// never has to guess (and never gets to guess wrong).
if (priorDriver) outcome.priorDriver = priorDriver
if (RUN_ID) outcome.runId = RUN_ID
outcome.journal = JOURNAL_PATH
// Standing deferral pressure across prior (index) + this run, made visible here.
const pressure = deferralPressure(idx.priorDeferrals, deferrals)
if (pressure && pressure.open > 0) {
  outcome.deferralPressure = pressure
  const bits = [`${pressure.open} open`]
  if (pressure.oldestDeferredAt) bits.push(`oldest since ${pressure.oldestDeferredAt}`)
  if (pressure.repeatWalls) bits.push(`${pressure.repeatWalls} repeat-of wall(s)`)
  log(`deferral pressure: ${bits.join(', ')} — surfaced so the pile does not hide inside artifacts; plan's repeat-deferral tripwire governs retirement`)
}
if (branchAction) outcome.branch = branchAction   // surface the up-front create/switch in the hand-back
// The last agent writes the run-end line, with the stop and its reason.
const cleanStop = outcome.stoppedAt === 'stop-request'
const waiting = Array.isArray(outcome.questions) && outcome.questions.length > 0
const resumeCmd = `/wf yolo ${slug}${slice ? ' ' + slice : ''}`
if (outcome.stopped) outcome.stopClass = stopClassOf(outcome, WF_BUGS)
if (SHOWN_STEERING.size) outcome.steeringShown = [...SHOWN_STEERING]
if (outcome.stopClass === 'wf-bug') {
  outcome.wfBugs = WF_BUGS
  // One question: the fault is filed, and the person says whether the run goes on.
  outcome.resumeQuestion = { question: `The run stopped on a fault of wf (${WF_BUGS.map(b => b.title).join('; ')}). It is filed as a report. Resume the run?`, options: ['Resume the run', 'Stop here'], recommended: 'Resume the run' }
}
const ended = await runEnd(outcome.stopped ? (outcome.stoppedAt || 'stopped') : null, outcome.stopped && !cleanStop ? outcome.reason : null,
  waiting ? { status: 'waiting', reason: `${outcome.questions.length} question(s) wait for the person`, resume: resumeCmd }
  : outcome.stopped ? { status: 'stopped', reason: outcome.reason || outcome.stoppedAt || 'stopped', resume: resumeCmd }
  : { status: 'done', resume: outcome.route }, outcome.stopClass === 'wf-bug' ? WF_BUGS : [])
// A scratch worktree that the run end could not remove is the person's to look at.
if (ended?.worktreesKept?.length) {
  outcome.worktreesKept = ended.worktreesKept
  log(`scratch worktrees kept: ${ended.worktreesKept.join('; ')}`)
}
// The questions of a stopped run: the main session asks them, records each answer, and relaunches.
if (waiting) {
  outcome.route = `answer the questions, record each answer with decide add, then re-run ${resumeCmd} with args.answered`
  log(`yolo waits for the person: ${outcome.questions.length} question(s) — ${questionsText(outcome.questions)}`)
}
// The questions that a standing answer settled with no ask: the person sees each one, and the
// command that makes its key asked again.
const standingSettled = standingSettledOf(outcome)
if (standingSettled.length) {
  outcome.standingSettled = standingSettled
  log(`settled by standing rule, not asked: ${standingSettled.map(x => `${x.key} (${x.stage || 'stage'}${x.slice ? ':' + x.slice : ''})`).join('; ')}; ask again with standing decline <key>`)
}
// Delegate mode: the person gets every delegate decision of this run in one list at the end.
if (DELEGATE) outcome.delegate = { digest: `${WF_CMD} decide list "${projectRoot}" ${slug} --by delegate` }
// Each verify item that a decision accepted: the hand-back names the slice, the item and who accepted it.
const accepted = acceptedResiduals(outcome)
if (accepted.length) {
  outcome.acceptedResiduals = accepted
  log(`accepted verify items: ${accepted.map(a => `${a.slice || slug} ${a.item} (by ${a.by})`).join('; ')} — each delegate accept is a residual finding of the review`)
}
// Decision digest: every autonomous decision this run recorded, grouped by class,
// so the human's post-run inspection is structured, not archaeological.
const digest = decisionDigest(outcome)
if (digest) {
  outcome.decisionDigest = digest
  const parts = Object.entries(digest.byClass).map(([k, n]) => `${n} ${k}`).join(', ') || 'none classified'
  // The guarantee is stated with its qualifier attached. "0 intent-bearing
  // escapes" out of 173 decisions means nothing if 40 of them were never checked.
  const guarantee = digest.unclassified.length
    ? `intent-bearing escapes: ${digest.intentBearing.length} — SUSPECT: ${digest.unclassified.length} decision(s) could not be classified and are NOT covered by that number; review them`
    : `intent-bearing escapes: ${digest.intentBearing.length} (every decision classified)`
  log(`autonomous decisions this run: ${digest.total} (${parts}) — ${guarantee}`)
}
// The run-end digest: one row per slice, each stage with its status and a link to its record.
const table = sliceTable(outcome)
if (table) outcome.sliceTable = table
// Standing steering — what the stages honored, and where steering stopped or was crossed.
const steering = steeringDigest(outcome)
if (steering) {
  outcome.steering = steering
  log(`steering: ${steering.honored.length} honored, ${steering.conflicts.length} stage stop(s) on a conflict, ${steering.violations.length} checkpoint violation(s)${steering.conflicts.length ? ` — ${steering.conflicts.map(c => `${c.stage}${c.slice ? ':' + c.slice : ''} "${c.entry}"`).join('; ')}` : ''}`)
}
// A stop request is a clean end, not a HARD-STOP. The resume command
// is the route; the main session deletes the control file and reports the stop.
if (outcome.stoppedAt === 'stop-request') {
  outcome.stopRequest = { kind: outcome.stoppedAt, controlFile: CONTROL_PATH, slice: outcome.stoppedSlice || outcome.slice || null }
  outcome.route = `/wf yolo ${slug}${slice ? ' ' + slice : ''}`
  log(`yolo stopped on a stop request: ${outcome.reason} — resume with ${outcome.route}`)
} else if (!waiting) log(outcome.stopped ? `yolo HARD-STOP at ${outcome.stoppedAt || 'orient'}: ${outcome.reason}` : `yolo reached the endpoint — next: ${outcome.route}`)
return outcome
