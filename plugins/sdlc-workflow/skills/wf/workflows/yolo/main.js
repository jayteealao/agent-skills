import { reconcileDeferrals } from '../../../../lib/verify-gate.mjs'
import { SLICE_DONE } from '../../../../lib/enums.mjs'
import { issueKeyOf, issueRecordOf } from '../../../../lib/issue-keys.mjs'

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
settleAccepted(idx.slices)
// A plan that an earlier run wrote can be older than the code of a slice that was built after it.
// The counter of this run starts at 0, so the built slices of the roster say that code has moved:
// such a plan is checked against the code before its implement, as a plan written ahead in this run is.
PRIOR_BUILD = newestBuild(idx.slices)
// An issue carried into a slice after its plan was written: the plan is written again before its
// implement, on the first slice of this run as on every later one.
for (const s of idx.slices || []) {
  if (!s) continue
  // An implement or a verify that routed back to plan: the plan is written again from its notes,
  // then the implement and the verify run on the revised plan, also when they were done on the old one.
  if (s.routeBack === 'plan') {
    const st = s.stages || (s.stages = {})
    for (const k of ['implement', 'verify', 'review']) if (st[k] !== 'n-a') st[k] = 'todo'
    s.reverifyReason = 'new-work'
    CARRIED_ISSUES.add(s.slice)
    ROUTED_BACK.set(s.slice, s.routeBackWhy || 'a stage found that the plan does not hold')
    continue
  }
  if (s.stages && s.stages.implement === 'done') continue
  if (!s.carriedAt) continue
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
  if (b.kind === 'verify' || b.kind === 'fix') {
    log(`${what} — the merge stage takes them in first`)
    // A fixer's branch fix/<slug>/<slice>/<group> has the copy fix-<slice>-<group> (fanout.mjs fixBranch).
    const own = b.kind === 'fix' ? String(b.slice).split('/')[0] : b.slice
    const m = await mergeSide(own, { name: b.kind === 'fix' ? `fix-${String(b.slice).replace('/', '-')}` : `verify-${b.slice}`, branch: b.branch }, null)
    if (m && m.ok === true) { log(`merge:${own} — the fix commits of the earlier run are in${(m.resolved || []).length ? ` (a conflict was resolved in ${m.resolved.join(', ')})` : ''}`); continue }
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
    : await driveChain(stages, idx.targetSlice, idx, CARRIED_ISSUES.delete(idx.targetSlice) ? { carriedIssues: true } : {})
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
  // lanes: the work behind, each the verify of a slice (and its per-slice review) running in a
  // scratch worktree while the next slice is built; each is settled at the next slice boundary. A
  // verify that did not pass behind runs behind the next implement again, so two lanes can run at once.
  const stagesOf = (name) => ((idx.slices.find(x => x.slice === name) || {}).stages) || {}
  const plansAhead = new Map()
  let lanes = []
  // The commit that holds the fixes of the slice before: the merge of its verify behind that stood,
  // or the head that its verify at the tip ended at. The next verify behind starts there.
  let settledHead = null
  const REVIEW_OWED = '@review'
  const plannedEarly = new Set()
  // What the review at the end waits for (buildLeftOver): the slices that a roster read no longer
  // listed, the ones added and not driven (with why), and the ones whose verify is still open.
  const vanished = new Set()
  const waitingSlices = new Map()
  const verifyOwed = new Set()
  const planDone = (name) => stagesOf(name).plan === 'done' || plannedEarly.has(name)
  const retiredNow = (x) => x.status === 'skipped' || x.status === 'dropped'
  const wroteAny = (w) => w && w.ok === true && Array.isArray(w.wrote) && w.wrote.length > 0

  // startBehind() — the verify of slice `name`, behind: in a scratch worktree at `at`, on its own
  // branch, while `next` is built. With a per-slice review, the review of the slice follows it in the
  // same copy, on the same branch. `rounds` counts the verifies of the slice that ran behind before
  // this one; `carry` is the evidence of the last of them.
  function startBehind(name, at, next, chain, { rounds = 0, carry = null } = {}) {
    const side = { name: `verify-${name}`, branch: `verify/${slug}/${name}` }
    const answered = answeredFor(ANSWERED, 'verify', name)
    const round = rounds + 1
    log(`yolo → verify ${slug} ${name} (behind, at ${at}, during the next implement${round > 1 ? `, verify round ${round} of ${VERIFY_ROUND_CAP}` : ''}${answered ? `, answered: ${answered.key || 'answer'}` : ''})`)
    const behind = { sha: at, ...side, next }
    const lane = async () => {
      const verify = await runStage('verify', name, idx, { stopCheck: true, behind, ...(answered ? { answered } : {}), ...(carry ? { carry } : {}), ...(round > 1 ? { sliceRound: round, roundsOf: VERIFY_ROUND_CAP, lastRound: round >= VERIFY_ROUND_CAP } : {}) }).catch(() => null)
      if (!reviewPer || !behindPassed(verify, idx.priorDeferrals, answered)) return { verify, review: null }
      log(`yolo → review ${slug} ${name} (behind, after its verify, during the next implement)`)
      const review = await driveReview(name, idx, { answered: answeredFor(ANSWERED, 'review', name), behind: { ...behind, sha: (verify && verify.headEnd) || at } }).catch(() => null)
      return { verify, review }
    }
    lanes.push({ slice: name, sha: at, chain, side, next, rounds: round, answered, promise: lane() })
  }

  // settleBehind() — take the result of each lane behind, oldest first. Its fix commits join the tip
  // first: the implement beside it merged the ones that were handed over, and the merge stage takes
  // the rest. A merge that cannot be made is carried, with the branch kept, into the implement of
  // `carryTo` (the next slice that has not been built), and the run goes on; with no such slice
  // the run stops. A clean result stands: when a merge joined its fix commits with other work, the
  // merge stage records its slice checks as owed passes of `oweTo` (the slice whose verify runs
  // next, or the packet review), and that stage runs them on the merged code. Generated files to
  // make again, or any other result, run the verify again: behind the implement of `carryTo` while
  // that slice is open and the slice has verify rounds left (VERIFY_ROUND_CAP), else in the main
  // checkout, at the tip, which is the only place where a verify runs alone. After a failure for a
  // code reason, that verify fixes the reds itself (the stage that finds a red fixes it). Returns a
  // stop, or null. `settledHead` is the last merge commit, or the head of the verify at the tip.
  async function settleBehind(carryTo = null, oweTo = null) {
    settledHead = null
    const todo = lanes
    lanes = []
    let stop = null
    for (const p of todo) {
      const late = await settleLane(p, carryTo, oweTo)
      stop = bothStops(stop, late)
    }
    return stop
  }
  async function settleLane(p, carryTo, oweTo) {
    const out = await p.promise
    const raw = out && out.verify
    const stopOf = (why) => stopOut('stop-request', `${STOP_SEEN.reason} — ${why}`, { mode: 'slug', reviewScope: idx.reviewScope, results, stoppedSlice: p.slice, route: `/wf yolo ${slug}` })
    // The verify behind found the stop request first and did no work: it made no copy and no
    // branch, so nothing is merged, and the next run verifies the slice.
    if (raw && raw.status === 'stopped') {
      seeStop(raw.stopReason)
      return stopOf(`the verify of '${p.slice}' did not run; the next run verifies it`)
    }
    // A partial whose failing items a decision accepted settles like a pass: the next slice moving
    // the branch does not verify it again.
    const passed = behindPassed(raw, idx.priorDeferrals, p.answered)
    const verifiedAt = (raw && raw.headEnd) || p.sha
    const m = await mergeSide(p.slice, p.side, p.next || null, passed ? { to: oweTo || REVIEW_OWED, sha: verifiedAt, fixCommits: verifiedAt !== p.sha } : null)
    const merged = !!m && m.ok === true
    if (!merged) {
      const why = m && (m.conflicts || []).length ? `a conflict in ${m.conflicts.join(', ')}${m.note ? ` (${m.note})` : ''}` : (m && m.note) || 'the merge agent did not return'
      if (carryTo && carryTo !== p.slice) {
        CARRIED_BRANCHES.set(carryTo, { branch: p.side.branch, from: p.slice, conflicts: (m && m.conflicts) || [] })
        verifyOwed.add(p.slice)
        log(`merge:${p.slice} — the fix branch ${p.side.branch} is not merged (${why}): it is carried into the implement of '${carryTo}', and the run goes on. The verify of '${p.slice}' runs again after the last slice`)
        return null
      }
      return stopOut('merge', `the fix branch ${p.side.branch} of the verify of '${p.slice}' is not merged: ${why}. Its fixes are on that branch. Merge it with a merge commit so that both changes hold, then re-run /wf yolo ${slug}`, { mode: 'slug', reviewScope: idx.reviewScope, results, stoppedSlice: p.slice, route: `git merge --no-ff ${p.side.branch}, then /wf yolo ${slug}` })
    }
    if (m.note) log(`merge:${p.slice} — ${m.note}`)
    if ((m.resolved || []).length) log(`merge:${p.slice} — a conflict was resolved in ${m.resolved.join(', ')}`)
    if (m.head) settledHead = m.head
    const t = (raw && raw.terminal) || {}
    const acceptedItems = passed ? (recordAccepted(t.record) ? t.record.acceptedItems : (Array.isArray(t.acceptedItems) ? t.acceptedItems.map(a => a && a.item).filter(Boolean) : [])) : []
    const accepted = acceptedItems.length > 0
    let clean = passed
    // The verify passed on the code of its own branch, at its verified head. When that branch made
    // fix commits, or the merge was resolved by hand, the merge stage owes its checks on the code
    // that holds both: the stage that verifies next runs them, only the gap. No re-check runs here.
    // The merge agent made a merge commit only when the branch held commits: the word of the verify alone does not decide.
    const fixed = (!!raw && !!raw.headEnd && raw.headEnd !== p.sha) || m.merged === true
    const joined = (m.resolved || []).length > 0
    const regenerate = (m.regenerate || []).length > 0
    // A stop request holds: the fix commits are merged, and no verify at the tip starts. A verify
    // that passed still settles, with its owed passes recorded for the next run.
    if (STOP_SEEN.reason && (!passed || regenerate)) return stopOf(`the fix branch of the verify of '${p.slice}' is merged; its verify at the tip runs in the next run`)
    if (passed && regenerate) {
      clean = false
      log(`merge:${p.slice} — generated files to make again: ${m.regenerate.join(', ')} — the verify runs again, at the tip`)
    } else if (passed && (fixed || joined)) {
      // The owe is proved by what the merge agent returns: the names that step check --owe printed,
      // or owedNone when the slice has no check. With neither, the slice is verified again at the tip.
      const owedNames = Array.isArray(m.owed) ? m.owed.filter(n => typeof n === 'string' && n.trim()) : []
      if (owedNames.length || m.owedNone === true) log(`owed: ${owedNames.length ? `${owedNames.length} check(s) of '${p.slice}' (verified at ${String(verifiedAt).slice(0, 8)}) are owed passes of ${oweTo || 'the packet review'}, on the merged code${m.head ? ` at ${String(m.head).slice(0, 8)}` : ''}` : `'${p.slice}' has no slice checks, so nothing is owed`}`)
      else {
        clean = false
        log(`merge:${p.slice} — the merge returned no owed passes of its checks (step check --owe) — the verify runs again, at the tip`)
      }
    }
    if (!clean && passed && STOP_SEEN.reason) return stopOf(`the fix branch of the verify of '${p.slice}' is merged; its verify at the tip runs in the next run`)
    const stopAt = (v) => stopOut(v.stoppedAt, v.reason, { mode: 'slug', reviewScope: idx.reviewScope, results, stoppedSlice: p.slice, route: v.route || `address the gate at '${v.stoppedAt}' on slice '${p.slice}', then re-run /wf yolo ${slug}`, ...(v.questions ? { questions: v.questions } : {}) })
    if (clean) {
      const { res } = await settle({ ...raw, stage: 'verify', slice: p.slice, ...(accepted ? { status: 'complete', accepted: true } : {}) }, idx, p.chain.ran)
      log(accepted
        ? `verify:${p.slice} settled behind, from ${p.sha}: result=${t.result || 'partial'} with its failing items accepted (${acceptedItems.join(', ')})`
        : `verify:${p.slice} passed behind, from ${p.sha}, during the next implement`)
      if (reviewPer) {
        // The review of the slice ran behind after its verify, in the same copy: its fix commits are
        // in the merge. A review that did not clear runs again at the tip, where its gates stop the run.
        const rv = out && out.review
        if (rv && rv.status === 'complete' && evaluateGate('review', rv) !== 'hard-stop') {
          await settle({ ...rv, stage: 'review', slice: p.slice }, idx, p.chain.ran)
          log(`review:${p.slice} passed behind, after its verify`)
        } else {
          log(`the review of '${p.slice}' that ran behind did not clear (${rv ? rv.hardStopReason || rv.status : 'no result'}) — it runs again at the tip`)
          const r = await driveChain(['review'], p.slice, idx, { noWriteBack: true })
          p.chain.ran.push(...(r.ran || []))
          if (r.stopped) return stopAt(r)
        }
      }
      if (reviewPer || !wroteAny(res && res.sliceWriteBack)) await writeBackSliceStatus(p.slice, idx, perSliceStages)
      return null
    }
    // An answer that sends the slice back to its plan or its implement changes code: that work, and
    // the stages after it, run in the main checkout, at the tip.
    const back = raw && p.answered && (raw.routeBack === 'plan' || raw.routeBack === 'implement') ? raw.routeBack : null
    if (back) {
      log(`verify:${p.slice} routes back to ${back} on the answer ${p.answered.key || ''} — running ${back} and the stages after it at the tip`)
      const v = await driveChain(perSliceStages.slice(perSliceStages.indexOf(back)), p.slice, idx, { forceFrom: back, carried: p.answered })
      settledHead = (v && !v.stopped && v.verifyHead) || settledHead
      p.chain.ran.push(...(v.ran || []))
      return v.stopped ? stopAt(v) : null
    }
    // The verify behind asks for a new plan on its own word: the plan is written again once, and the
    // slice is built and verified on it, at the tip.
    if (!passed && !p.answered && ownRouteBack('verify', raw)) {
      const v = await driveChain(perSliceStages, p.slice, idx, { replan: { stage: 'verify', why: raw.hardStopReason || 'the verify found that the plan does not hold' }, replanned: p.chain.replanned === true })
      settledHead = (v && !v.stopped && v.verifyHead) || settledHead
      p.chain.ran.push(...(v.ran || []))
      return v.stopped ? stopAt(v) : null
    }
    // The next verify starts from the evidence of the one that ran behind: it reruns what did not
    // pass there and the tests of what changed since, not the whole suite from scratch.
    const carry = raw ? { sha: p.sha, artifact: raw.artifactPath || null, result: t.result || raw.status || null, failed: failedItems(raw) } : null
    // A verify behind that failed for a code reason after its fix rounds: the next verify fixes
    // those reds itself.
    const fixHere = !passed && fixRoundLeft(raw)
    const carried = carry ? (fixHere ? { ...carry, fixHere: true } : carry) : null
    // Every verify behind that ran is one of the slice's verify rounds (VERIFY_ROUND_CAP), passed or not.
    const used = raw ? p.rounds : p.rounds - 1
    // While a slice is still open, the verify runs behind its implement again: it never runs alone at the tip.
    const at = settledHead || verifiedAt
    if (carryTo && carryTo !== p.slice && verifyRoundsLeft(used) > 0) {
      log(`the verify of '${p.slice}' that ran behind did not pass (${raw ? raw.hardStopReason || (t.result || raw.status) : 'no result'}) — it runs behind the implement of '${carryTo}' again${fixHere ? ', and fixes its reds' : ''}`)
      startBehind(p.slice, at, carryTo, p.chain, { rounds: used, carry: carried })
      return null
    }
    if (carryTo && carryTo !== p.slice) {
      return stopOut('verify', `the verify of '${p.slice}' did not pass after ${used} verify rounds (${raw ? raw.hardStopReason || (t.result || raw.status) : 'no result'}): the rounds of the slice are used`, { mode: 'slug', reviewScope: idx.reviewScope, results, stoppedSlice: p.slice, route: `read the verify record of '${p.slice}', then re-run /wf yolo ${slug}` })
    }
    if (fixHere) log(`the verify of '${p.slice}' that ran behind failed for a code reason (${raw.hardStopReason || (t.result || raw.status)}) — no slice is open, so a verify at the tip fixes its reds`)
    else if (!passed) log(`the verify of '${p.slice}' that ran behind did not pass (${raw ? raw.hardStopReason || raw.status : 'no result'}) — no slice is open, so it runs again in the main checkout, at the tip`)
    const v = await driveChain(['verify'], p.slice, idx, { ...(carried ? { carry: carried } : {}), ...(fixHere ? { verifyAgain: true } : {}), ...(used > 0 ? { verifyRoundsBefore: used } : {}) })
    settledHead = (v && !v.stopped && v.verifyHead) || null
    p.chain.ran.push(...(v.ran || []))
    if (!v.stopped) return null
    return stopAt(v)
  }

  // driveRoster() — walk one partition, then settle the work that still overlaps. Returns a
  // stop-outcome, or null when the whole list cleared. `bounded` marks the re-challenge sweep.
  async function driveRoster(list, bounded) {
    const stop = await walkRoster(list, bounded)
    // No slice verifies after the last one: what it owes goes to the packet review.
    const late = await settleBehind(null, REVIEW_OWED)
    // A plan written ahead for a slice that this run did not reach is on disk: the next run uses it.
    for (const [name, p] of plansAhead) { const r = await p.promise; if (r && r.status === 'complete') stagesOf(name).plan = 'done'; log(`the plan of '${name}' was written ahead and not used in this run — the next run starts from it`) }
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
  const issueWork = issueInvestigations({
    maxParallel: ISSUE_MAX_PARALLEL, maxPerRun: ISSUE_MAX_PER_RUN, investigate: investigateIssue, log,
    earlier: idx.issueRecords || [], answered: ANSWERED,
  })
  const { runs: issueRuns, finished, report: issueReport } = issueWork

  // issueBoundary() — between two slices: place what is ready, then start new investigations.
  // Returns the roster read to walk on (read again when a placement changed it).
  async function issueBoundary(after, fresh, { drain = false } = {}) {
    if (drain) {
      const waiting = [...issueRuns.values()].filter(r => !r.done)
      if (waiting.length) log(`the walk waits for ${waiting.length} issue investigation(s) before the end of the run`)
      await Promise.all(waiting.map(r => r.promise))
    }
    const open = (fresh && fresh.issues) || []
    const ids = issueWork.toPlace(open)
    let changed = false
    if (ids.length) {
      const finals = ids.filter(id => (issueRuns.get(id) || {}).final)
      const running = lanes.map(l => `verify:${l.slice}`)
      const placed = await placeIssues(ids, { after, running, reviewOpen: !reviewPer, final: finals })
      for (const r of (placed && placed.results) || []) {
        const run = issueRuns.get(r.id)
        if (run) run.placedOnce = true
        if (r.error) { log(`issue ${r.id} is not placed: ${r.error}`); continue }
        if (r.already && !r.waiting) continue
        if (r.status === 'incomplete') {
          if (run && !run.final && issueWork.canStart()) { issueWork.startOne(run.issue, true); continue }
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
    if (!drain) issueWork.start(((fresh && fresh.issues) || []))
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
      log(`slice '${n}' was added to the roster during this run${e && e.addedBy ? ` by ${e.addedBy}` : ''} — driven in this run`)
    }
    const added = next.added.filter(a => !announced.has(a.slice))
    added.forEach(a => announced.add(a.slice))
    next.added.forEach(a => waitingSlices.set(a.slice, a.why))
    ;(next.vanished || []).forEach(n => vanished.add(n))
    if (added.length) log(`slice(s) added to the roster after this run started: ${added.map(a => `${a.slice} (${a.why})`).join(', ')} — not driven now; the end of the walk looks at them again`)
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
          const lateP = await settleBehind(carryTarget(), carryTarget())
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
      // The verify of every slice runs behind while a next slice is open: with an answer for it, and
      // with its per-slice review, which follows it in the same copy. Not for an xs or s slice (its
      // implement agent verifies), not for the last slice (no slice is open), not on a branch that
      // takes no commit, and not in the bounded sweep. Not when the next slice's implement is already
      // done (a run that resumes): nothing would build beside the verify, so it runs at the tip.
      const behind = VERIFY_BEHIND && !bounded && idx.branch.commits === true && !SELF_VERIFY_SIZES.includes(s.complexity) && mine.verify !== 'done' && !!nextUp() && stagesOf(nextUp().slice).implement !== 'done'
      const ahead = plansAhead.get(s.slice)
      plansAhead.delete(s.slice)
      // While a verify runs behind, this slice stops after its implement: the fix commits of that
      // verify join the tip before this slice is verified.
      const split = behind || lanes.length > 0
      const stagesNow = (split ? ['plan', 'implement'] : perSliceStages).filter(x => !(x === 'plan' && plannedEarly.has(s.slice)))
      const beside = lanes.map(l => ({ slice: l.slice, branch: l.side.branch, review: reviewPer }))
      const chain = await driveChain(stagesNow, s.slice, idx, { bounded, beforeImplement, ...(CARRIED_ISSUES.delete(s.slice) ? { carriedIssues: true } : {}), ...(ahead ? { planAhead: ahead } : {}), ...(split ? { noWriteBack: true } : {}), ...(beside.length ? { beside } : {}) })
      results.push(chain)
      if ((chain.ran || []).length > 0) workSinceCheckpoint = true
      if (touchesCharter(chain.ran, idx.charter)) charterTouched = true
      // The verify of the slice before this one ran during this implement: its result is due now.
      const late = await settleBehind(carryTarget(), s.slice)
      if (chain.stopped) {
        return bothStops(stopOut(chain.stoppedAt, chain.reason, { ...walk, stoppedSlice: s.slice, route: chain.route || `address the gate at '${chain.stoppedAt}' on slice '${s.slice}', then re-run /wf yolo ${slug}`, ...(chain.questions ? { questions: chain.questions } : {}) }), late)
      }
      if (late) return late
      if (split) {
        // An agent of this run found a stop request: the verify of this slice does not start.
        if (STOP_SEEN.reason) return stopOut('stop-request', `${STOP_SEEN.reason} — stopped before verify:${s.slice}`, { ...walk, stoppedSlice: s.slice, route: `/wf yolo ${slug}` })
        // The verify behind starts at the commit that holds the fixes of the slice before, when
        // there is one (its merge, or its verify at the tip): it also holds this slice.
        const at = settledHead || chain.headEnd
        if (behind && at && nextUp()) {
          startBehind(s.slice, at, (nextUp() || {}).slice || null, chain)
        } else {
          // No commit id to verify at, or no slice left to build: the rest of the slice runs here.
          const v = await driveChain(perSliceStages.filter(x => x !== 'plan' && x !== 'implement'), s.slice, idx, chain.replanned ? { replanned: true } : {})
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

  // buildLeftOver() — after the walk, before the review: every slice of the roster is done, deferred,
  // skipped or dropped. A slice that is still open is built now; one that cannot be stops the run,
  // named, so a review never reads a packet that lacks a slice. Returns a stop, or null.
  async function buildLeftOver() {
    const base = { mode: 'slug', reviewScope: idx.reviewScope, results }
    const stopLeft = (open) => stopOut('open-slice', `${open.length === 1 ? 'a slice is' : `${open.length} slices are`} still open, so the review does not start: ${open.map(([n, why]) => `'${n}' (${why})`).join(', ')}`, { ...base, stoppedSlice: open[0][0], route: `settle what each open slice waits for, then re-run /wf yolo ${slug}` })
    for (const name of verifyOwed) {
      const c = [...CARRIED_BRANCHES.values()].find(b => b.from === name)
      if (c) return stopLeft([[name, `the fix branch ${c.branch} of its verify is not merged`]])
      log(`the verify of '${name}' is still open — it runs now, with its fix branch merged`)
      const v = await driveChain(perSliceStages.filter(x => x !== 'plan' && x !== 'implement'), name, idx, {})
      const chain = results.find(r => r && r.slice === name)
      if (chain) chain.ran.push(...(v.ran || []))
      if (v.stopped) return stopOut(v.stoppedAt, v.reason, { ...base, stoppedSlice: name, route: v.route || `address the gate at '${v.stoppedAt}' on slice '${name}', then re-run /wf yolo ${slug}`, ...(v.questions ? { questions: v.questions } : {}) })
    }
    verifyOwed.clear()
    for (let round = 0; round < 2; round++) {
      const names = [...new Set([...vanished, ...waitingSlices.keys()])].filter(n => !finished.has(n))
      vanished.clear()
      if (!names.length) return null
      const fresh = await rosterNow([...finished].pop() || names[0])
      if (STOP_SEEN.reason) return stopOut('stop-request', `${STOP_SEEN.reason} — stopped before the review`, { ...base, route: `/wf yolo ${slug}` })
      const short = shortRead(fresh)
      const rows = new Map(((fresh && fresh.slices) || []).filter(r => r && r.slice).map(r => [r.slice, r]))
      const next = rewalk([], fresh, new Set(idx.slices.map(x => x.slice)), { designSettled: idx.designSettled === true })
      const open = []
      const build = []
      for (const n of names) {
        const r = rows.get(n)
        if (!r && !short) continue // two whole reads agree: it left the roster
        if (r && SLICE_DONE.has(String(r.roster))) continue
        const known = idx.slices.find(x => x.slice === n)
        const taken = next.taken.includes(n) ? next.list.find(x => x.slice === n) : null
        if (r && known) build.push({ ...known, status: r.roster || known.status, dependsOn: Array.isArray(r.dependsOn) ? r.dependsOn.map(String) : known.dependsOn || [] })
        else if (taken) { idx.slices.push(taken); build.push(taken) }
        else open.push([n, !r ? 'the roster could not be read whole' : (next.added.find(a => a.slice === n) || {}).why || waitingSlices.get(n) || 'it is not built'])
      }
      waitingSlices.clear()
      if (build.length && round === 0) {
        log(`the walk ended with ${build.map(b => `'${b.slice}'`).join(', ')} not built — building before the review`)
        const stop = await driveRoster(walkOrder(build), false)
        if (stop) return stop
      }
      for (const b of build) if (!finished.has(b.slice)) open.push([b.slice, 'it is not built'])
      if (open.length) return stopLeft(open)
    }
    return null
  }

  // The walk follows depends-on, then roster order.
  outcome = await driveRoster(walkOrder(primary), false)
  if (!outcome) outcome = await buildLeftOver()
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
  if (issueReport.investigated.length || issueReport.placed.length || issueReport.held.length || issueReport.notStarted.length || (issueReport.waits || []).length) outcome.issues = issueReport
  // The digest names each issue that still waits for an investigation, and why.
  if ((issueReport.waits || []).length) log(`issues waiting for an investigation: ${issueReport.waits.map(w => `${w.id}${w.blocks ? ` (blocks ${w.blocks})` : ''}: ${w.why}`).join('; ')}`)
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
// The person's ship-unattended yes of this run: a slug run that reached its endpoint clean ships
// on its own. An open deferral or a verify failure is a hard stop of ship: the agent does not start.
if (SHIP && !outcome.stopped && idx.mode !== 'slice' && outcome.route === `/wf ship ${slug}`) {
  const held = deferrals.length ? `${deferrals.length} open runtime-evidence deferral(s)` : failures.length ? `${failures.length} verify failure(s)` : null
  if (held) {
    outcome.ship = { shipped: false, stoppedAt: 'before-ship', reason: `${held}: a hard stop of ship` }
    log(`unattended ship not started: ${held}; /wf ship ${slug} once it is cleared`)
  } else {
    phase('Ship')
    log(`yolo → ship ${slug} (the person said yes at the start of this run)`)
    const sh = (await shipRun()) || { shipped: false, stoppedAt: 'ship', reason: 'the ship agent returned nothing' }
    outcome.ship = sh
    if (sh.shipped) outcome.route = `/wf retro ${slug}`
    else log(`unattended ship stopped at ${sh.stoppedAt || 'ship'}: ${sh.reason || 'no reason given'}; /wf ship ${slug} goes on from there`)
  }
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
// The run-end agent could not confirm the end line: the main session's own end (yolo/_commentary.md,
// "When the Workflow returns") writes it.
if (!ended?.ended) {
  outcome.runEndUnconfirmed = true
  log('the run-end agent did not confirm the end line: the end command of the main session writes it')
}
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
  log(`settled by standing rule, not asked: ${standingSettled.map(x => `${x.key} (${x.stage || 'stage'}${x.slice ? ':' + x.slice : ''})`).join('; ')}; to be asked again: /wf project standing`)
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
