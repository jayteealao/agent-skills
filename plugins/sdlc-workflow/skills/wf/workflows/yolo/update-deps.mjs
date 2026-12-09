import { questionContract, reChallengeClause } from '../../../../lib/stage-contract.mjs'
import { notRuntimeAcs, probeGaps } from '../../../../lib/verify-gate.mjs'

// runUpdateDepsExec() — the self-managed execution stage for workflow-type
// update-deps. update-deps does NOT decompose into /wf implement + /wf verify (those
// references redirect back to intake); its intake reference SELF-AUTHORS 05/06 in tier
// order. So yolo wraps intake/update-deps.md Steps 6–9 in ONE subagent — same "wrap,
// not fork" contract as runStage — with the Step 6 scope gate resolved by the card of
// intake/update-deps.md (full plan, defer failures), self-authoring 05-implement.md +
// 06-verify.md, then STOPPING before review. Its terminal gate IS the verify gate, so
// it returns stage:'verify' — evaluateGate('verify') and collectDeferrals then treat it
// identically to a standard verify stage. An agent that fills its context hands over, and a
// fresh agent goes on from its place, as in every stage (execUpdateDeps, withHandovers).
export async function runUpdateDepsExec(idx, handover = null) {
  return await spawnAgent(
    `Execute the SELF-MANAGED update-deps execution for slug '${slug}', FULLY AUTONOMOUSLY (no human in the loop).\n\n` +
    `${EOB}${WORK_RULES}\n\n` +
    `Read ${referenceRoot}/intake/update-deps.md IN FULL and follow Steps 6–9 VERBATIM. Its scan/research/` +
    `prioritize/slice/plan (Steps 1–5) are ALREADY DONE on disk — 01-update-deps.md, 02-shape.md, 03-slice.md and ` +
    `04-plan.md are complete; you START at Step 6. Wherever the reference asks the user or pauses for a human, ` +
    `resolve it by the "## Card" section of intake/update-deps.md (a driver run): the full plan, a failed ` +
    `package blocked and the run continuing, and the stop after 06-verify.md.` +
    questionContract('update-deps', CONTRACT) + (DELEGATE ? delegateClause('update-deps') : '') +
    answeredClause(answeredFor(ANSWERED, 'update-deps', null), 'update-deps') +
    reChallengeClause(idx.priorDeferrals, `${WF_CMD} defer check "${projectRoot}" ${slug}`) +
    steer('writer') + `\n\n` +
    `Operating rules:\n` +
    `- Your mandate is ONLY the self-managed update-deps exec (05-implement.md + 06-verify.md) for slug '${slug}'. ` +
    `Do NOT run /wf review or /wf ship, do NOT claim completion of the whole workflow, and do NOT recommend ` +
    `routes beyond what update-deps.md Steps 6–9 themselves return.\n` +
    `- Project root ${projectRoot} is ABSOLUTE. Resolve every artifact path under it and run git as ` +
    `\`${GIT} …\`. Do not rely on your working directory — it is not this repo.\n` +
    `- Write SCHEMA-COMPLETE frontmatter for 05-implement.md and 06-verify.md: a strict validator enforces the full ` +
    `sdlc/v1 contract and rejects an incomplete write. Match update-deps.md Step 7/8 field-for-field.\n` +
    `- Record EVERY autonomous decision into the artifacts (## Updated / ## Blocked / ## Held in 05-implement.md; ` +
    `## Test Result / ## Build / ## Blocked packages in 06-verify.md) so this run is exactly as auditable as a ` +
    `human-gated one. Nothing dies silently inside an artifact.\n` +
    `- STOP after writing 06-verify.md — do NOT route to /wf review or /wf ship and do NOT run the review. yolo ` +
    `runs the slug-wide review as its own next stage.\n\n` +
    `Return the terminal state as a STAGE_RESULT with stage:'verify' (its gate IS the verify gate): status ` +
    `('complete' when 06 is convergence ∈ {not-needed, converged} with result pass or a deferral-only partial; ` +
    `'hard-stop' when the policy stopped you), artifactPath = the 06-verify.md path, and terminal ` +
    `{ convergence, result, deferrals ([] if none), substantiveResidual } — plus the decisions you recorded and ` +
    `any residual (blocked / held packages). Return status 'stopped' when the stop-request check stopped you, ` +
    `and status 'questions' with the questions when an intent-bearing decision waits for the person.\n` +
    handoverRule('update-deps:exec') + resumeAfterHandover(handover, 'update-deps:exec', null) +
    stopCheck() +
    requiresClause(`${referenceRoot}/intake/update-deps.md`) +
    CONTROL_FILE_RULE + deadDriverClause(idx.priorRun) + DECISION_CONTRACT +
    heartbeatClause('update-deps:exec', 'Drive', 'update-deps-exec', null),
    { schema: STAGE_RESULT, label: 'update-deps:exec', phase: 'Drive', ...stageModel('update-deps') }
  )
}

// The update-deps exec with its hand-overs: a fresh agent follows each agent that handed over.
export async function execUpdateDeps(idx) {
  return await withHandovers((handover) => runUpdateDepsExec(idx, handover), 'update-deps:exec', log)
}

// driveUpdateDeps() — control flow for the self-managed update-deps class. One
// exec stage (self-authors 05 + 06) then the standard slug-wide review. Resume is
// free: a terminal-clean 05 AND 06 on disk skip the exec. The outcome mirrors the
// slug-wide endpoint shape so the shared collectDeferrals / hand-back path applies.
export async function driveUpdateDeps(idx) {
  const entry = idx.slices[0] || {}
  const done = entry.stages || {}
  const ran = []
  const out = (at, reason, extra = {}) => stopOut(at, reason, { mode: 'update-deps', ran, ...extra })
  let execProbeGaps = []   // ACs the exec deferred without a probe receipt — surfaced, not re-run (no round loop here)
  // 05 and 06 are authored together in one intake pass, so from yolo's view the exec
  // is one stage: skip it only when implement AND verify are both terminal-clean.
  if (done.implement === 'done' && done.verify === 'done') {
    log(`skip update-deps exec (05/06 already terminal-clean)`)
  } else {
    log(`yolo → update-deps self-managed exec ${slug} (self-authors 05/06)`)
    const { res: exec, stop: execStop } = await settle(await execUpdateDeps(idx), idx, ran)
    if (execStop === 'stop-request') return out('stop-request', exec.stopReason || 'stop request', { route: `/wf yolo ${slug}` })
    // The exec returns as a verify; its questions are of update-deps, the stage its answers go to.
    if (execStop === 'questions') return { mode: 'update-deps', ...questionStop({ ...exec, questions: questionsOf(exec).map(q => ({ ...q, stage: 'update-deps' })) }), ran }
    if (!exec || exec.status === 'hard-stop') {
      return out('exec', (exec && exec.hardStopReason) || 'update-deps self-managed exec stopped', { route: `address the exec blocker, then re-run /wf yolo ${slug}` })
    }
    if (evaluateGate('verify', exec) === 'hard-stop') {
      return out('exec', `update-deps verify did not clear the gate: ${JSON.stringify(exec.terminal || {})}`, { route: `address the verify residual, then re-run /wf yolo ${slug}` })
    }
    // No round loop on this path (the plan/exec is one pass), so a probe-less deferral is
    // surfaced in the hand-back rather than triggering a corrective re-run — the standard
    // verify path is where the corrective-round volume is. Revisit if the pattern recurs here.
    const g = probeGaps(exec.terminal || {}, exec.residual, notRuntimeAcs(exec, idx && idx.priorDeferrals))
    if (g.length) {
      execProbeGaps = g.map(x => x.ac)
      log(`update-deps exec: ${g.length} deferral(s) carry no capability-probe receipt (${execProbeGaps.join(', ')}) — surfaced in the hand-back; re-run /wf verify (to attach receipts) or /wf probe in a capable environment`)
    }
  }
  // slug-wide review over the branch diff — same endpoint as the standard slug-wide path.
  log(`yolo → review ${slug} (slug-wide, update-deps)`)
  const { res: rev, stop: revStop } = await settle(await driveReview(null, idx, { answered: answeredFor(ANSWERED, 'review', null) }), idx, ran)
  if (revStop === 'stop-request') return out('stop-request', rev.stopReason || 'stop request', { route: `/wf yolo ${slug}` })
  if (revStop === 'questions') return { mode: 'update-deps', ...questionStop(rev), ran, slugWide: rev }
  const stopped = !rev || rev.status === 'hard-stop' || evaluateGate('review', rev) === 'hard-stop'
  const probeGapsField = execProbeGaps.length ? { probeGaps: execProbeGaps } : {}
  return stopped
    ? out('review', (rev && rev.hardStopReason) || 'slug-wide review did not clear the gate', { slugWide: rev, ...probeGapsField, route: `address the review blockers, then re-run /wf yolo ${slug}` })
    : { ok: true, mode: 'update-deps', stopped: false, ran, slugWide: rev, ...probeGapsField, route: `/wf ship ${slug}` }
}
