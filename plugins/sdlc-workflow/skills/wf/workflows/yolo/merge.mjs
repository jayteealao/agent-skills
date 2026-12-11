export async function pairCheck(a, b) {
  return await spawnAgent(
    `PAIR CHECK for slices '${a}' and '${b}' of slug '${slug}'. READ-ONLY — write, edit and commit nothing.\n\n` +
    `Run ${wf(`${WF_CMD} slice-files "${projectRoot}" ${slug} ${a} ${b} --json`)} once. Return the "known" and "shared" ` +
    `values of its output, copied as they are. Read no other file. When the command fails, return ` +
    `{ known: false, shared: [] }.` +
    heartbeatClause(`pair:${a}+${b}`, 'Drive', 'pair-check', a),
    { schema: PAIR_CHECK, label: `pair:${a}+${b}`, phase: 'Drive', ...HAIKU }, // copies command output; Haiku approved 2026-12-09
  )
}
// Steps 2 and 3 of a merge: the uncommitted files that do not block, and a conflict resolved so that
// the change of each side holds. The merge stage and the join of a fan-out (fanout.mjs) say the same.
// forStage: the words of a stage agent, which returns a stage result, not a merge result.
export function mergeConflictSteps(git, plans, ours, forStage = false, marks = ['2.', '3.']) {
  return `${marks[0]} A file with an uncommitted change that the merge does not touch is not yours and does not block: leave ` +
    `it as it is. When git refuses because the merge would overwrite an uncommitted change, change nothing and ` +
    (forStage ? `return status 'hard-stop' with the files in hardStopReason.\n` : `return { ok: false, note: 'uncommitted changes in <the files> block the merge' }.\n`) +
    `${marks[1]} When the merge stops on a conflict, resolve it. List the files with \`${git} diff --name-only ` +
    `--diff-filter=U\`. Read both sides of each file, and the plan record of ${plans}. Write each file so that ` +
    `the change of each side holds. Never take one whole side to make it merge, and never delete or weaken a ` +
    `test to make it merge. A generated file (a snapshot, stored results, a lock file) is not merged by hand: ` +
    `take the side of ${ours} (\`${git} checkout --ours -- <file>\`) and ${forStage ? 'generate it again after the merge' : 'name it in regenerate[]'}. Then run ` +
    `the static check that the steps of the plan use (the build or the type check). When it passes, \`${git} ` +
    `add -- <each file that you resolved>\` and run \`${git} commit --no-edit\`.${forStage ? '' : ' Name the files in resolved[].'}\n`
}
// owe: { to, sha, fixCommits } when the verify of the slice passed at sha. After a merge commit or a
// resolved conflict (or nothing to merge because the implement beside it merged its fix commits),
// its slice checks are owed passes of `to`: the stage that verifies next runs them on the merged
// code. The result proves the owe: `owed`, the names that --owe printed, or `owedNone`.
export async function mergeSide(sliceArg, side, withSlice = null, owe = null) {
  const plans = withSlice
    ? `each slice (\`${REC('get', `04-plan-${sliceArg}.md`)}\`, \`${REC('get', `04-plan-${withSlice}.md`)}\`)`
    : `the slice (\`${REC('get', `04-plan-${sliceArg}.md`)}\`)`
  const oweStep = owe
    ? `6. The verify of slice '${sliceArg}' passed at ${owe.sha}. When you made a merge commit or resolved a conflict${owe.fixCommits ? ', or there was nothing to merge because its fix commits are in HEAD already' : ''}, ` +
      `its checks are owed on the merged code: run ${wf(`${WF_CMD} step check "${projectRoot}" ${slug} ${sliceArg} --owe ${owe.to} --sha ${owe.sha} --json`)} once, ` +
      `and return its names as owed, or owedNone: true when its none is true. ` +
      `Run no check yourself: ${owe.to === '@review' ? 'the packet review' : `the verify of slice '${owe.to}'`} runs them.\n`
    : ''
  return await spawnAgent(
    `MERGE STAGE: the side branch ${side.branch} of slice '${sliceArg}' of slug '${slug}' joins the work in ` +
    `${projectRoot}. The project root is ABSOLUTE; run git as \`${GIT} …\`.\n\n` +
    `1. Run \`${GIT} merge --no-ff -m "merge: <what the merged work does, in product words>" ${side.branch}\`. The ` +
    `message names no slug, slice or branch. When git answers that the branch is already up to date, there is ` +
    `nothing to merge: go to step 5 and return merged: false.\n` +
    mergeConflictSteps(GIT, plans, projectRoot) +
    `4. When you cannot write a file so that both changes hold, or the static check still fails after your ` +
    `resolution, run \`${GIT} merge --abort\` and return { ok: false, conflicts: [<the files>], note: '<why>' }.\n` +
    `5. When the merge commit is made, or there was nothing to merge, run ${wf(`${WF_CMD} worktree remove "${projectRoot}" ${slug} ${side.name}`)}, then \`${GIT} branch -d ${side.branch}\`.\n` +
    oweStep +
    `${owe ? '7' : '6'}. Return { ok: true, merged: <true when you made a merge commit>, head: <the output of \`${GIT} rev-parse HEAD\`> }. ` +
    `A copy or a branch that stays goes in note. In your agent-end ` +
    `line, add --merged <true|false> --conflicts <the files of step 4, with commas, or none>: the watch tells the person what the merge did.` +
    WORK_RULES + talkClause('merge', sliceArg) + heartbeatClause(`merge:${sliceArg}`, 'Drive', 'merge', sliceArg),
    { schema: MERGE_RESULT, label: `merge:${sliceArg}`, phase: 'Drive', ...OPUS }
  )
}
