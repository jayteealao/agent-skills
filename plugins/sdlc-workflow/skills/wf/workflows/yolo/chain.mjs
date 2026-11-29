// Implement commits each plan step and records it with `wf.mjs step` in the slug's
// steps.jsonl; a re-run resumes after the last committed step. One implement agent runs
// the whole slice. A slice whose implement hard-stopped SPLIT_AFTER_STOPS times stops with
// a split question.
const SPLIT_AFTER_STOPS = 2
// An answered stage can send the slice back to its plan or its implement at most this often in one run.
const MAX_ROUTE_BACKS = 2

// The stages of a slice, in walk order. A route back runs its target and every later stage again.
const CHAIN_ORDER = ['plan', 'implement', 'verify', 'review']

async function planFreshness(sliceArg, since = null) {
  const r = await spawnAgent(
    `PLAN FRESHNESS CHECK for slice '${sliceArg}' of slug '${slug}'. READ-ONLY — write, edit and commit nothing. ` +
    `The project root ${projectRoot} is ABSOLUTE; run git as \`${GIT} …\`.\n\n${EOB}\n\n` +
    (since ? `0. Run ${wf(`${WF_CMD} slice-files "${projectRoot}" ${slug} ${sliceArg} ${since} --json`)}. Slice '${since}' was built after ` +
      `this plan was written. When the output has "known": true and an empty "shared" list, the two slices change no ` +
      `common file: return stale: [] at once, and skip the steps below.\n` : '') +
    `1. Read the plan IN FULL with \`${REC('get', `04-plan-${sliceArg}.md`)}\`. Its frontmatter carries ` +
    `\`files:\` and \`edges:\`.\n` +
    `2. Find the commits since the plan was last written: \`${GIT} log --oneline <the last commit ` +
    `that changed ${WF_DIR}/slice-${sliceArg}.yaml>..HEAD\`, or the last 20 commits ` +
    `when that file is not committed.\n` +
    `3. Read the files and interfaces that the plan names, as they are at HEAD.\n` +
    `4. The plan is stale only when the code at HEAD contradicts it, so an implement would follow wrong steps: ` +
    `a file it edits moved or changed shape, an interface it calls changed, or work it plans already exists. ` +
    `New code that the plan does not touch does not make it stale. Return stale: [{ slice: '${sliceArg}', ` +
    `reason }] when it is stale, and stale: [] when it still fits.` + steer('context') +
    heartbeatClause(`plan-check:${sliceArg}`, 'Drive', 'plan-check', sliceArg),
    { schema: PLAN_CHECK_RESULT, label: `plan-check:${sliceArg}`, phase: 'Drive', ...SONNET }
  )
  const s = ((r && r.stale) || []).find(x => x && x.slice === sliceArg)
  return s ? { fresh: false, reason: s.reason || 'the code changed under the plan' } : { fresh: true }
}

// rosterNow() — the roster as it is now, between two slices. A person or a campaign can
// change the order (campaign slice-order), retire a slice, or add one while a slice runs, and
// orient read the roster only once, at the start. This script reads no file itself, so a
// small agent runs the status command, and rewalk() takes the order from its answer. The same
// agent reads the open issues of the talk, for the placement of issues (issueBoundary).
async function rosterNow(afterSlice) {
  return await spawnAgent(
    `ROSTER RE-READ for slug '${slug}', after slice '${afterSlice}'. READ-ONLY — write, edit and commit nothing.\n\n` +
    `1. Run ${wf(`${WF_CMD} status "${projectRoot}" ${slug} --full --json`)} once. Return its slices[] in the order of the ` +
    `output, each as { slice, roster, dependsOn, fresh, uxImpact, complexity, estimatedSteps, carriedAt, planAt } with the values ` +
    `copied as they are. Do not reorder, add or leave out an entry. When the command fails, return { slices: [] }.\n` +
    `2. Run ${wf(`${WF_CMD} talk read "${projectRoot}" ${slug} --as driver --issues --open --json`)} once. Return its ` +
    `issues[] as issues, each as { id, by, text, refs, placed, refused } copied as they are ([] when it fails).\n` +
    `Read no other file.` +
    heartbeatClause(`roster:${afterSlice}`, 'Drive', 'roster', afterSlice),
    { schema: ROSTER_NOW, label: `roster:${afterSlice}`, phase: 'Drive', ...SONNET }
  )
}

async function driveChain(stages, sliceArg, idx, opts = {}) {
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
  // rounds goes back to implement once. The last commit of the implement goes to the caller.
  let usedAhead = false
  let sentBack = null
  let implHead = null
  const shaOf = (h) => (typeof h === 'string' && /^[0-9a-f]{7,40}$/.test(h.trim()) ? h.trim() : null)
  // Issues carried into the slice record after its plan was written: the plan is written again first.
  if (opts.carriedIssues === true && done.implement !== 'done') {
    if (done.plan === 'done' || opts.planAhead || !stages.includes('plan')) {
      refresh = { reason: 'issues were carried into the slice record after its plan was written (its section "Carried Issues")' }
      if (!queue.includes('plan')) queue.unshift('plan')
      log(`the plan of '${sliceArg}' is written again: issues were carried into the slice after its plan`)
    }
  }
  // A verify that ran behind and failed for a code reason sends the slice back to implement here:
  // the send-back is used, and the verify after the fix starts from that verify.
  if (opts.sentBack && typeof opts.sentBack === 'object') {
    sentBack = { ...opts.sentBack, live: true }
    forced.add('implement')
    forced.add('verify')
    routedTo = 'implement'
  }
  if (opts.forceFrom && CHAIN_ORDER.includes(opts.forceFrom)) {
    CHAIN_ORDER.slice(CHAIN_ORDER.indexOf(opts.forceFrom)).filter(s => stages.includes(s)).forEach(s => forced.add(s))
    carried = opts.carried ? { ...opts.carried, routedBack: opts.forceFrom } : null
    routedTo = opts.forceFrom
  }
  while (queue.length) {
    const stage = queue.shift()
    if (done[stage] === 'done' && !forced.has(stage) && !(stage === 'plan' && refresh)) { log(`skip ${stage}:${sliceArg} (already terminal-clean)`); continue }
    // A verify that a route back to plan or implement forced, when that implement made no
    // commit and the slice verified clean before: nothing changed, so the clean result stands.
    // A route back to verify itself always runs it: the answer asks verify to check something new.
    if (stage === 'verify' && forced.has('verify') && routedTo !== 'verify' && noCodeChange && done.verify === 'done' && !sentBack) {
      log(`skip verify:${sliceArg} (no code change since the clean verify at ${headAt})`)
      ran.push({
        stage: 'verify', slice: sliceArg, status: 'complete', accepted: true, skipped: true, artifactPath: '', terminal: {},
        decisions: [{ class: 'implementation-detail', decision: `verify of '${sliceArg}' kept its clean result: the implement after the route back made no commit (HEAD ${headAt})${carried && carried.key ? `; the answer ${carried.key} is carried as accepted` : ''}` }],
      })
      continue
    }
    // A verify after a send-back that made no commit would only fail again.
    if (stage === 'verify' && sentBack && noCodeChange) {
      return stopOut('verify', `${sentBack.reason} — sent back to implement, which made no commit`, { slice: sliceArg, ran })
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
      const openHere = (idx.priorDeferrals || []).filter(d => d && d.slice === sliceArg && !d.clearedBy && d.authorized !== true)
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

    // An implement that hard-stopped SPLIT_AFTER_STOPS times on this slice runs no third time.
    if (stage === 'implement' && ((entry && entry.implementStops) || 0) >= SPLIT_AFTER_STOPS) {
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
      : stage === 'implement' ? await implementSlice(sliceArg, idx, entry, answered, selfVerify, { ...(sentBack && sentBack.live ? { sentBack } : {}), ...(opts.side ? { side: opts.side } : {}), ...(opts.beside ? { beside: opts.beside } : {}) })
      : stage === 'verify' ? await driveVerify(sliceArg, idx, { answered, ...(firstVerify ? { first: firstVerify } : {}), ...(opts.carry ? { carry: opts.carry } : sentBack && sentBack.carry && headAt ? { carry: { ...sentBack.carry, sha: headAt } } : {}) })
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
      const again = CHAIN_ORDER.slice(CHAIN_ORDER.indexOf(back)).filter(s => s === back || stages.includes(s))
      log(`${stage}:${sliceArg} routes back to ${back} on the answer ${answered.key || ''} — running ${again.join(' → ')} again`)
      again.forEach(s => forced.add(s))
      routedTo = back
      noCodeChange = false
      carried = { ...answered, routedBack: back }
      queue.length = 0
      queue.push(...again)
      continue
    }
    // A verify that still fails for a code reason after its fix rounds goes back to implement
    // once: a new agent fixes the failing items, and verify runs again. The run stops only when
    // that also fails. The verify in an implement agent (xs or s) already had its builder.
    if (stage === 'verify' && res && !sentBack && !firstVerify && opts.bounded !== true && fixRoundLeft(res)) {
      // The verify after the fix starts from this one: what did not pass here, and the code the
      // implement changed (from its headStart), not the whole suite from scratch.
      sentBack = { reason: res.hardStopReason || 'verify did not converge', live: true,
        carry: { artifact: res.artifactPath || null, result: (res.terminal && res.terminal.result) || res.status || null, failed: failedItems(res) } }
      log(`verify:${sliceArg} still fails after its fix rounds — sent back to implement once: ${sentBack.reason}`)
      forced.add('implement')
      forced.add('verify')
      routedTo = 'implement'
      noCodeChange = false
      queue.unshift('implement', 'verify')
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
    if (stage === 'implement') codeMoved++
    if (stage === 'implement' && selfVerify) {
      selfVerified = res.verify && typeof res.verify === 'object' ? res.verify : null
      if (!selfVerified) log(`implement:${sliceArg} returned no verify — a verify agent runs`)
    }
    if (stage === 'implement') {
      CARRIED_BRANCHES.delete(sliceArg)
      implHead = shaOf(res.headEnd)
      if (sentBack) sentBack.live = false
    }
    if (stage === 'implement' && forced.has('implement')) {
      headAt = shaOf(res.headStart)
      noCodeChange = !!headAt && headAt === shaOf(res.headEnd)
    }
  }
  // An implement that an earlier run finished ran no agent here: its last step commit stands in.
  if (!implHead && done.implement === 'done' && entry) implHead = shaOf(entry.lastStepSha)
  // A caller that drives the slice in parts writes the status back itself, after the last part.
  if (opts.noWriteBack) return { stopped: false, slice: sliceArg, ran, headEnd: implHead }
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
  return { stopped: false, slice: sliceArg, ran, headEnd: implHead }
}
