import { SPLIT_AFTER_STOPS } from '../../../../lib/enums.mjs'

// Implement commits each plan step and records it with `wf.mjs step` in the slug's
// steps.jsonl; a re-run resumes after the last committed step. One implement agent runs
// the whole slice. A slice whose implement hard-stopped SPLIT_AFTER_STOPS times stops with
// a split question.
// An answered stage can send the slice back to its plan or its implement at most this often in one run.
export const MAX_ROUTE_BACKS = 2

// The stages of a slice, in walk order. A route back runs its target and every later stage again.
export const CHAIN_ORDER = ['plan', 'implement', 'verify', 'review']

// The verify agents of one slice in one run, at the tip or behind: two rounds, then one more verify
// that fixes its reds, and no fourth. Every verify behind that ran counts as one round, passed or not.
export const VERIFY_ROUND_CAP = 3
// The verify rounds that one call of driveVerify runs at most (verify.mjs): a verify and its second fix round.
export const VERIFY_CALL_ROUNDS = 2
export function verifyRoundsLeft(used) {
  return Math.max(0, VERIFY_ROUND_CAP - (Number(used) || 0))
}

// The stages that a route back runs: from its target to the stage that routed back, all of them, then
// the later stages of the chain.
export function stagesAfterBack(back, stage, stages) {
  const at = CHAIN_ORDER.indexOf(stage)
  return CHAIN_ORDER.slice(CHAIN_ORDER.indexOf(back)).filter((s) => CHAIN_ORDER.indexOf(s) <= at || stages.includes(s))
}

// What a plan that is written again reads first, when the slice routed back to it.
function replanReason(why) {
  return `the slice routed back to plan: ${why}. Read the implement and the verify record of the slice (their bodies, the checks that are not met, and the notes they name) and revise the plan so that it fixes what they showed; keep the steps that are built`
}

export async function driveChain(stages, sliceArg, idx, opts = {}) {
  const entry = idx.slices.find(s => s.slice === sliceArg)
  const done = (entry && entry.stages) || {}
  const ran = []
  const ranStages = []
  // A plan written before an earlier implement of this run gets one check; a stale one is
  // refreshed before the implement runs.
  const queue = [...stages]
  let refresh = null
  let freshChecked = false
  // A route back forces stages that are done on disk, and carries the answer to each of them.
  // A caller that routes back (the slug-wide review) gives the first forced stage and the answer.
  const forced = new Set()
  let carried = null
  let routeBacks = 0
  // An implement or a verify that stops and asks for a new plan on its own word gets one in a run.
  let replanned = opts.replanned === true
  // The stage that the last route back went to, and whether the forced implement after it
  // moved HEAD: the implement agent returns the HEAD it started at and the HEAD it ended at.
  // A forced verify at an unchanged HEAD, after a clean verify, runs no checks again.
  let routedTo = null
  let headAt = null
  let noCodeChange = false
  // An xs or s slice verifies in its implement agent; that verify result stands in for verify round 1.
  const selfVerify = !!entry && SELF_VERIFY_SIZES.includes(entry.complexity) && stages.includes('verify')
  let selfVerified = null
  // A plan that the walk wrote ahead is used once. A verify that still fails after its fix
  // rounds runs once more, as a new verify that fixes its own reds: the stage that finds a red
  // fixes it, and nothing goes back to implement. The last commit of the implement goes to the caller.
  let usedAhead = false
  let again = null
  let verifyRoundsUsed = Number(opts.verifyRoundsBefore) || 0
  let implHead = null
  // The commit that the last verify of this chain ended at: a verify at the tip may add fix commits.
  let verifyHead = null
  // The fidelity look of the slice, started when its implement ends: it runs beside the verify.
  let look = null
  const shaOf = (h) => (typeof h === 'string' && /^[0-9a-f]{7,40}$/.test(h.trim()) ? h.trim() : null)
  // Issues carried into the slice record after its plan was written: the plan is written again first.
  if (opts.carriedIssues === true && done.implement !== 'done') {
    const back = ROUTED_BACK.get(sliceArg)
    if (back || done.plan === 'done' || opts.planAhead || !stages.includes('plan')) {
      refresh = back
        ? { reason: replanReason(back) }
        : { reason: 'issues were carried into the slice record after its plan was written (its section "Carried Issues")' }
      if (!queue.includes('plan')) queue.unshift('plan')
      log(`the plan of '${sliceArg}' is written again: ${back ? `the slice routed back to plan (${back})` : 'issues were carried into the slice after its plan'}`)
      ROUTED_BACK.delete(sliceArg)
    }
  }
  // A verify that ran behind and failed for a code reason already was the first verify: the one
  // here is its second, and no further verify runs after it.
  if (opts.verifyAgain === true) again = { reason: 'the verify that ran behind did not converge' }
  if (opts.forceFrom && CHAIN_ORDER.includes(opts.forceFrom)) {
    CHAIN_ORDER.slice(CHAIN_ORDER.indexOf(opts.forceFrom)).filter(s => stages.includes(s)).forEach(s => forced.add(s))
    carried = opts.carried ? { ...opts.carried, routedBack: opts.forceFrom } : null
    routedTo = opts.forceFrom
  }
  // startReplan() — the plan of the slice is written again, then every stage up to `stage` runs on it.
  const startReplan = (stage, why) => {
    replanned = true
    freshChecked = true
    refresh = { reason: replanReason(why) }
    const run = stagesAfterBack('plan', stage, stages)
    run.forEach(s => forced.add(s))
    carried = null
    selfVerified = null
    again = null
    verifyRoundsUsed = 0
    routedTo = 'plan'
    noCodeChange = false
    queue.length = 0
    queue.push(...run)
    log(`${stage}:${sliceArg} routes back to plan (${why}) — the plan is written again once, then ${run.slice(1).join(' → ')}`)
  }
  const replanStop = (stage, why) => stopOut(stage, `${stage} of '${sliceArg}' routed back to plan again, after its plan was written again in this run: ${why}`, { slice: sliceArg, ran })
  // A verify that ran behind asked for the new plan: the caller passes its stage and its reason.
  if (opts.replan) {
    if (replanned) return replanStop(opts.replan.stage, opts.replan.why)
    startReplan(opts.replan.stage, opts.replan.why)
  }
  while (queue.length) {
    const stage = queue.shift()
    if (done[stage] === 'done' && !forced.has(stage) && !(stage === 'plan' && refresh)) { log(`skip ${stage}:${sliceArg} (already terminal-clean)`); continue }
    // A verify that a route back to plan or implement forced, when that implement made no
    // commit and the slice verified clean before: nothing changed, so the clean result stands.
    // A route back to verify itself always runs it: the answer asks verify to check something new.
    if (stage === 'verify' && forced.has('verify') && routedTo !== 'verify' && noCodeChange && done.verify === 'done' && !again) {
      log(`skip verify:${sliceArg} (no code change since the clean verify at ${headAt})`)
      ran.push({
        stage: 'verify', slice: sliceArg, status: 'complete', accepted: true, skipped: true, artifactPath: '', terminal: {},
        decisions: [{ class: 'implementation-detail', decision: `verify of '${sliceArg}' kept its clean result: the implement after the route back made no commit (HEAD ${headAt})${carried && carried.key ? `; the answer ${carried.key} is carried as accepted` : ''}` }],
      })
      continue
    }
    // An agent of this run found a stop request: no further stage starts.
    if (STOP_SEEN.reason) {
      log(`yolo: ${stage}:${sliceArg} does not start — ${STOP_SEEN.reason}`)
      return stopOut('stop-request', `${STOP_SEEN.reason} — stopped before ${stage}:${sliceArg}`, { slice: sliceArg, ran, stopRequest: true })
    }
    const aheadStale = usedAhead && !!opts.planAhead && codeMoved > opts.planAhead.codeMoved
    // Code of this run moved, or a slice an earlier run built is newer than this plan.
    const priorStale = codeMoved === 0 && planOlderThanBuild(entry, PRIOR_BUILD)
    if (stage === 'implement' && !freshChecked && (codeMoved > 0 || priorStale) && ((!ranStages.includes('plan') && done.plan === 'done') || aheadStale)) {
      freshChecked = true
      const since = aheadStale ? opts.planAhead.during : priorStale && PRIOR_BUILD.slice ? PRIOR_BUILD.slice : null
      const f = await planFreshness(sliceArg, since)
      if (!f.fresh) {
        log(`the plan of '${sliceArg}' is out of date: ${f.reason} — refreshing it before implement`)
        refresh = { reason: f.reason }
        queue.unshift('plan', 'implement')
        continue
      }
    }

    // ---- bounded re-verify ------------------------------------------------
    // Only for a slice whose sole residue is an open deferral (reverifyReason
    // 'deferral-rechallenge'). Everything else drives normally.
    if (opts.bounded === true && stage === 'verify' && !forced.has('verify')) {
      // Orient ran the clearing probe of every open deferral in code: when none of them cleared, no
      // wall can have fallen, and the probe agent would only say so again.
      const openHere = (idx.priorDeferrals || []).filter(d => d && d.slice === sliceArg && !d.clearedBy)
      if (openHere.length && openHere.every(d => d.clearingProbeHit === false)) {
        log(`wall-probe:${sliceArg} skipped — the clearing probe of each of its ${openHere.length} open deferral(s) found no change`)
        ran.push({ stage: 'wall-probe', slice: sliceArg, status: 'complete', artifactPath: '', terminal: {}, walls: [],
          decisions: [{ class: 'implementation-detail', decision: `bounded re-challenge skipped: no clearing probe of '${sliceArg}' found a change` }] })
        ranStages.push('wall-probe')
        continue
      }
      log(`yolo → wall-probe ${slug} ${sliceArg} (bounded re-challenge: slice is terminal-clean except its open deferral(s))`)
      const wp = await driveWallProbe(sliceArg, idx)
      if (wp) {
        const fell = (wp.walls || []).filter(w => w && w.stands === false)
        const stands = (wp.walls || []).filter(w => w && w.stands === true)
        // A named reason — or a wall that fell, so the evidence is producible now —
        // earns the full stage. Recorded as a decision so a later audit can see WHY
        // the driver chose to spend a verify here instead of moving on.
        const reason = wp.escalateReason && String(wp.escalateReason).trim()
          ? String(wp.escalateReason).trim()
          : (fell.length ? `${fell.length} wall(s) fell (${fell.map(w => w.ac).join(', ')}) — the evidence those AC need is producible now` : '')
        if (!reason) {
          log(`wall-probe:${sliceArg} — all ${stands.length} wall(s) still stand (fresh receipts attached); no full re-verify this run`)
          ran.push({
            stage: 'wall-probe', slice: sliceArg, status: 'complete', artifactPath: '', terminal: {},
            walls: wp.walls || [],
            decisions: [{
              class: 'implementation-detail',
              decision: `bounded re-challenge only: every recorded wall on '${sliceArg}' still stands under a fresh probe, so the slice was not re-verified this run`,
            }],
          })
          ranStages.push('wall-probe')
          continue
        }
        log(`wall-probe:${sliceArg} → escalating to a full verify: ${reason}`)
        ran.push({
          stage: 'wall-probe', slice: sliceArg, status: 'complete', artifactPath: '', terminal: {},
          walls: wp.walls || [],
          decisions: [{ class: 'implementation-detail', decision: `escalated '${sliceArg}' from bounded re-challenge to a full verify — ${reason}` }],
        })
        ranStages.push('wall-probe')
      }
      // fall through to the full verify dispatch below
    }

    // An implement that hard-stopped SPLIT_AFTER_STOPS times on this slice runs no third time. A plan
    // that this chain wrote again is a new plan: the stops of the old one do not count against it.
    if (stage === 'implement' && !ranStages.includes('plan') && ((entry && entry.implementStops) || 0) >= SPLIT_AFTER_STOPS) {
      return stopOut('implement',
        `implement of '${sliceArg}' hard-stopped ${entry.implementStops} times: split the slice (slice split: the part named after it keeps what is built, the new parts take the criteria not built yet), ` +
          `or record a retry (${wf(`${WF_CMD} step retry "${projectRoot}" ${slug} ${sliceArg}`)}) and run /wf yolo ${slug} again. The stops that were counted: ${wf(`${WF_CMD} step where "${projectRoot}" ${slug} ${sliceArg}`)}`,
        { slice: sliceArg, ran, split: true })
    }
    // The answer that reaches this stage: one a route back carries, or one from args.answered.
    const answered = carried || answeredFor(ANSWERED, stage, sliceArg)
    log(`yolo → ${stage} ${slug} ${sliceArg}${answered ? ` (answered: ${answered.key || 'answer'})` : ''}`)
    // A verify answer that the implement agent did not see needs its own verify agent.
    const firstVerify = stage === 'verify' && selfVerified && (carried || !answered) ? selfVerified : null
    // The plan that the walk wrote ahead, during the implement of the slice before this one.
    let pre = null
    if (stage === 'plan' && opts.planAhead && !usedAhead && !refresh && !answered) {
      usedAhead = true
      pre = await opts.planAhead.promise
      if (pre) log(`plan:${sliceArg} was written ahead, during the implement of '${opts.planAhead.during}'`)
      else log(`the plan of '${sliceArg}' that was written ahead did not return — planning it now`)
    }
    // The walk starts its overlapping work when the code of this slice starts to change.
    if (stage === 'implement' && typeof opts.beforeImplement === 'function') opts.beforeImplement()
    if (firstVerify) log(`verify:${sliceArg} ran in the implement agent (complexity ${entry.complexity}) — no separate verify agent`)
    if (stage === 'implement') selfVerified = null
    const dispatched = pre ? pre
      : stage === 'implement' ? await implementSlice(sliceArg, idx, entry, answered, selfVerify, { ...(opts.side ? { side: opts.side } : {}), ...(opts.beside ? { beside: opts.beside } : {}) })
      : stage === 'verify' ? await driveVerify(sliceArg, idx, { answered, maxRounds: Math.max(1, Math.min(VERIFY_CALL_ROUNDS, verifyRoundsLeft(verifyRoundsUsed))), roundsBefore: firstVerify ? 0 : verifyRoundsUsed, ...(firstVerify ? { first: firstVerify } : {}), ...(again && again.carry ? { carry: again.carry } : opts.carry ? { carry: opts.carry } : {}) })
      : stage === 'review' ? await driveReview(sliceArg, idx, { answered })
      : stage === 'plan' && refresh ? await runStage(stage, sliceArg, idx, { stopCheck: true, refresh, answered })
      : await runStage(stage, sliceArg, idx, { stopCheck: true, answered })
    // A stage agent that found a stop or pause request did no work: the stage joins neither
    // ran nor the write-back, and the resume runs it again.
    const { res, stop } = await settle(dispatched, idx, ran)
    if (stop === 'stop-request') {
      return stopOut('stop-request', `${res.stopReason || 'stop request'} — stopped before ${stage}:${sliceArg}`, { slice: sliceArg, ran, stopRequest: true })
    }
    ranStages.push(stage)
    if (stage === 'verify' && res && !firstVerify) verifyRoundsUsed += Number(res.verifyRounds) || 0
    // An intent-bearing decision waits for the person: the chain stops, and the run with it.
    if (stop === 'questions') {
      const q = questionStop({ ...res, stage, slice: sliceArg })
      return stopOut(stage, q.reason, { slice: sliceArg, ran, questions: q.questions, route: `answer the questions, then re-run /wf yolo ${slug}${idx.mode === 'slice' ? ' ' + sliceArg : ''}` })
    }
    // An answered stage routes back: its target and every later stage of the slice run again.
    const back = res && answered && CHAIN_ORDER.includes(res.routeBack) && CHAIN_ORDER.indexOf(res.routeBack) <= CHAIN_ORDER.indexOf(stage)
      ? res.routeBack : null
    if (back) {
      if (routeBacks >= MAX_ROUTE_BACKS) {
        return stopOut(stage, `${stage} of '${sliceArg}' routed back to ${back} ${routeBacks + 1} times on one answer — the answer does not settle; ask the person again`, { slice: sliceArg, ran })
      }
      routeBacks++
      verifyRoundsUsed = 0
      const run = stagesAfterBack(back, stage, stages)
      log(`${stage}:${sliceArg} routes back to ${back} on the answer ${answered.key || ''} — running ${run.join(' → ')} again`)
      run.forEach(s => forced.add(s))
      routedTo = back
      noCodeChange = false
      carried = { ...answered, routedBack: back }
      queue.length = 0
      queue.push(...run)
      continue
    }
    // With no answer, the stage itself says that its plan does not hold: the same plan would stop it
    // again, so the plan is written again once. A second time stops the run.
    if (!answered && ownRouteBack(stage, res)) {
      const why = res.hardStopReason || `the ${stage} found that the plan does not hold`
      if (replanned) return replanStop(stage, why)
      startReplan(stage, why)
      continue
    }
    // A verify that still fails for a code reason after its fix rounds runs once more: a new
    // verify agent, with its own fix round and its own whole runs, fixes the failing items itself
    // (the stage that finds a red fixes it). It starts from this verify. The run stops only when
    // that also fails. A red is never sent back to implement. The verify in an implement agent
    // (xs or s) is not a verify stage: no verify agent follows it, and a failing one stops the
    // run (verify.mjs). The verify that runs once more counts in VERIFY_ROUND_CAP: it gets the
    // rounds that are left, and a slice that used them all stops here, as one verified behind does.
    if (stage === 'verify' && res && !again && !firstVerify && opts.bounded !== true && verifyRoundsLeft(verifyRoundsUsed) > 0 && fixRoundLeft(res)) {
      const at = shaOf(res.headEnd) || implHead || shaOf(entry && entry.lastStepSha) || 'HEAD'
      again = { reason: res.hardStopReason || 'verify did not converge',
        carry: { sha: at, artifact: res.artifactPath || null, result: (res.terminal && res.terminal.result) || res.status || null, failed: failedItems(res), fixHere: true } }
      log(`verify:${sliceArg} still fails after its fix rounds — a new verify fixes its reds, once: ${again.reason}`)
      forced.add('verify')
      routedTo = 'verify'
      queue.unshift('verify')
      continue
    }
    if (!res || res.status === 'hard-stop') {
      if (res && res.wfBug && String(res.wfBug.title || '').trim()) WF_BUGS.push({ stage, slice: sliceArg, title: String(res.wfBug.title), body: String(res.wfBug.body || res.hardStopReason || '') })
      return stopOut(stage, (res && res.hardStopReason) || `${stage} stopped`, { slice: sliceArg, ran })
    }
    // A verify that the person accepted on an answer passes with its residual items.
    if (!(stage === 'verify' && res.accepted === true) && evaluateGate(stage, res) === 'hard-stop') {
      return stopOut(stage, `${stage} terminal state did not clear the gate: ${JSON.stringify(res.terminal || {})}`, { slice: sliceArg, ran })
    }
    if (stage === 'plan') refresh = null
    if (stage === 'verify') verifyHead = shaOf(res.headEnd) || verifyHead
    if (stage === 'implement') codeMoved++
    if (stage === 'implement' && selfVerify) {
      selfVerified = res.verify && typeof res.verify === 'object' ? res.verify : null
      if (!selfVerified) log(`implement:${sliceArg} returned no verify — a verify agent runs`)
    }
    if (stage === 'implement') {
      CARRIED_BRANCHES.delete(sliceArg)
      implHead = shaOf(res.headEnd)
      // The driver starts the fidelity look itself, so no watching session has to: one at a time.
      if (!look && opts.fidelity !== false) look = fidelityLook(sliceArg).catch(() => null)
    }
    if (stage === 'implement' && forced.has('implement')) {
      headAt = shaOf(res.headStart)
      noCodeChange = !!headAt && headAt === shaOf(res.headEnd)
    }
  }
  // An implement that an earlier run finished ran no agent here: its last step commit stands in.
  if (!implHead && done.implement === 'done' && entry) implHead = shaOf(entry.lastStepSha)
  if (look) {
    const v = await look
    if (v && v.onTrack === false) log(`fidelity:${sliceArg} found drift (${(v.items || []).length} item(s))${v.posted ? `, told the slice in ${v.posted}` : ''}: ${(v.items || []).slice(0, 3).map(i => i.item).join('; ')}`)
    else if (v && v.onTrack) log(`fidelity:${sliceArg} on track`)
  }
  // A caller that drives the slice in parts writes the status back itself, after the last part.
  const out = { stopped: false, slice: sliceArg, ran, headEnd: implHead, verifyHead, ...(replanned ? { replanned: true } : {}) }
  if (opts.noWriteBack) return out
  // The chain cleared every gate: record the slice as complete at DRIVE
  // time. Only when this run actually drove something (a chain that skipped every
  // stage as already-done has nothing new to write back).
  // The verify agent of this chain did the mirror as its last step; the agent below is the fallback.
  // A write-back that reports ok but names no record wrote nothing: that is a failure, not a success.
  const wroteSome = (w) => w && w.ok === true && Array.isArray(w.wrote) && w.wrote.length > 0
  const mirrored = ran.find(r => r && wroteSome(r.sliceWriteBack))
  // A wall probe is read-only: a chain that ran only the probe has no status to write back.
  const drove = ranStages.some((st) => st !== 'wall-probe')
  if (drove && mirrored) {
    log(`slice '${sliceArg}' complete → the verify agent wrote status back to ${mirrored.sliceWriteBack.wrote.join(', ')}`)
  } else if (drove) {
    const wb = await writeBackSliceStatus(sliceArg, idx, ranStages)
    if (wroteSome(wb)) log(`slice '${sliceArg}' complete → wrote status back to ${wb.wrote.join(', ')}`)
    else if (wb && wb.ok) log(`slice '${sliceArg}' complete but the write-back wrote nothing${wb.note ? `: ${wb.note}` : ''} — /wf ship will self-repair the index`)
    else log(`slice '${sliceArg}' complete but the status write-back did not confirm${wb && wb.note ? `: ${wb.note}` : ''} — /wf ship will self-repair the index`)
  }
  return out
}

// The keys of the carried decisions that have no row of ## Decision Fidelity, as the walk passes
// them (args.fidelityMissing): each one is a row that the review writes.
export function fidelityMissingOf(opt) {
  const list = opt && Array.isArray(opt.fidelityMissing) ? opt.fidelityMissing : []
  return [...new Set(list.map(k => String(k || '').trim()).filter(Boolean))]
}

// The slug-wide review, the run's target after every slice verified. The review runs once: it
// fixes every finding itself, one step and one commit at a time, then runs one narrow second
// pass over its own fix commits, and stops. It asks nothing and sends nothing back; the person
// runs /wf review again to review further. Returns the slug outcome.
export async function slugWideReview(idx, results) {
  if (STOP_SEEN.reason) {
    return stopOut('stop-request', `${STOP_SEEN.reason} — stopped before the slug-wide review`, { mode: 'slug', reviewScope: 'slug-wide', results, route: `/wf yolo ${slug}` })
  }
  // The walk asks for review work: findings in the ledger, or rows of ## Decision Fidelity that
  // carried decisions still lack. Either is work on this HEAD, so the review runs.
  const missing = fidelityMissingOf(OPT)
  const cleared = idx.slugReview === 'done' && codeMoved === 0
  // A review of an earlier run cleared this code, this run built nothing on it, and the walk asks for nothing.
  if (cleared && OPT.reviewFindings !== true && !missing.length) {
    log(`review ${slug} (slug-wide) skipped — 07-review.md cleared this HEAD in an earlier run, and this run built nothing`)
    return { ok: true, mode: 'slug', reviewScope: 'slug-wide', stopped: false, results, slugWide: { skipped: true }, route: `/wf ship ${slug}` }
  }
  log(`yolo → review ${slug} (slug-wide)`)
  // The walk put the defects of a fidelity row or a try-out in the ledger, or asks for the missing
  // rows of a cleared review: the review fixes and writes them, and does not scan the work packet
  // again. Code that moved since the review gets a whole review, which writes every row.
  const dispatched = await driveReview(null, idx, OPT.reviewFindings === true || (cleared && missing.length)
    ? { ledgerOnly: true, fidelityMissing: missing }
    : { answered: answeredFor(ANSWERED, 'review', null) })
  const out = (at, reason, extra = {}) => stopOut(at, reason, { mode: 'slug', reviewScope: 'slug-wide', results, ...extra })
  // A null return = the review subagent was skipped or died on a transient error: a re-run retries it.
  if (!dispatched) {
    return out('review', 'the slug-wide review did not return (subagent skipped or hit a transient API error) — re-run to retry it; resume skips completed stages', { transient: true, route: `/wf yolo ${slug}` })
  }
  const { res: rev, stop } = await settle(dispatched, idx, null)
  if (stop === 'stop-request') return out('stop-request', `${rev.stopReason || 'stop request'} — stopped before the slug-wide review`, { route: `/wf yolo ${slug}` })
  if (stop === 'questions') return { mode: 'slug', reviewScope: 'slug-wide', ...questionStop(rev), results, slugWide: rev }
  if (rev.status === 'hard-stop' || evaluateGate('review', rev) === 'hard-stop') {
    return out('review', rev.hardStopReason || ((rev.terminal || {}).couldNotFixBlockers ? `the review could not fix ${rev.terminal.couldNotFixBlockers} BLOCKER finding(s)` : 'slug-wide review did not clear the gate'), { slugWide: rev, route: `address the review blockers, then re-run /wf yolo ${slug}` })
  }
  return { ok: true, mode: 'slug', reviewScope: 'slug-wide', stopped: false, results, slugWide: rev, route: `/wf ship ${slug}` }
}
