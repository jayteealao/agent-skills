export async function pairCheck(a, b) {
  return await spawnAgent(
    `PAIR CHECK for slices '${a}' and '${b}' of slug '${slug}'. READ-ONLY — write, edit and commit nothing.\n\n` +
    `Run ${wf(`${WF_CMD} slice-files "${projectRoot}" ${slug} ${a} ${b} --json`)} once. Return the "known" and "shared" ` +
    `values of its output, copied as they are. Read no other file. When the command fails, return ` +
    `{ known: false, shared: [] }.` +
    heartbeatClause(`pair:${a}+${b}`, 'Drive', 'pair-check', a),
    { schema: PAIR_CHECK, label: `pair:${a}+${b}`, phase: 'Drive', ...SONNET }
  )
}
export async function mergeSide(sliceArg, side, withSlice = null) {
  const plans = withSlice
    ? `each slice (\`${REC('get', `04-plan-${sliceArg}.md`)}\`, \`${REC('get', `04-plan-${withSlice}.md`)}\`)`
    : `the slice (\`${REC('get', `04-plan-${sliceArg}.md`)}\`)`
  return await spawnAgent(
    `MERGE STAGE: the side branch ${side.branch} of slice '${sliceArg}' of slug '${slug}' joins the work in ` +
    `${projectRoot}. The project root is ABSOLUTE; run git as \`${GIT} …\`.\n\n` +
    `1. Run \`${GIT} merge --no-ff -m "merge: <what the merged work does, in product words>" ${side.branch}\`. The ` +
    `message names no slug, slice or branch. When git answers that the branch is already up to date, there is ` +
    `nothing to merge: go to step 5 and return merged: false.\n` +
    `2. A file with an uncommitted change that the merge does not touch is not yours and does not block: leave ` +
    `it as it is. When git refuses because the merge would overwrite an uncommitted change, change nothing and ` +
    `return { ok: false, note: 'uncommitted changes in <the files> block the merge' }.\n` +
    `3. When the merge stops on a conflict, resolve it. List the files with \`${GIT} diff --name-only ` +
    `--diff-filter=U\`. Read both sides of each file, and the plan record of ${plans}. Write each file so that ` +
    `the change of each side holds. Never take one whole side to make it merge, and never delete or weaken a ` +
    `test to make it merge. A generated file (a snapshot, stored results, a lock file) is not merged by hand: ` +
    `take the side of ${projectRoot} (\`${GIT} checkout --ours -- <file>\`) and name it in regenerate[]. Then run ` +
    `the static check that the steps of the plan use (the build or the type check). When it passes, \`${GIT} ` +
    `add -- <each file that you resolved>\` and run \`${GIT} commit --no-edit\`. Name the files in resolved[].\n` +
    `4. When you cannot write a file so that both changes hold, or the static check still fails after your ` +
    `resolution, run \`${GIT} merge --abort\` and return { ok: false, conflicts: [<the files>], note: '<why>' }.\n` +
    `5. When the merge commit is made, or there was nothing to merge, run ${wf(`${WF_CMD} worktree remove "${projectRoot}" ${slug} ${side.name}`)}, then \`${GIT} branch -d ${side.branch}\`, and return { ok: true, ` +
    `merged: <true when you made a merge commit> }. A copy or a branch that stays goes in note. In your agent-end ` +
    `line, add --merged <true|false> --conflicts <the files of step 4, with commas, or none>: the watch tells the person what the merge did.` +
    WORK_RULES + talkClause('merge', sliceArg) + heartbeatClause(`merge:${sliceArg}`, 'Drive', 'merge', sliceArg),
    { schema: MERGE_RESULT, label: `merge:${sliceArg}`, phase: 'Drive', ...OPUS }
  )
}
export async function recheckSlice(sliceArg, why) {
  return await spawnAgent(
    `SLICE RE-CHECK for slice '${sliceArg}' of slug '${slug}'. Change, fix and commit nothing.\n\n` +
    `The verify of this slice passed on a side branch. ${why} So its checks run once more, on the code at HEAD ` +
    `of ${projectRoot}.\n` +
    `1. Read the plan record (\`${REC('get', `04-plan-${sliceArg}.md`)}\`) and find its \`## Slice Checks\` section. ` +
    `A plan with no such section has nothing to run: return { ok: true, note: 'no slice checks' }.\n` +
    `2. Run each check of that section once through wf, so that wf sees its exit code: ${wf(`${WF_CMD} step check "${projectRoot}" ${slug} ${sliceArg} --name "<the check>" --run "<its command>"`)}, or \`talk job\` and ` +
    `\`--job <the id>\` for a check over 8 minutes.\n` +
    `3. Run ${wf(`${WF_CMD} step check "${projectRoot}" ${slug} ${sliceArg}`)}. Return { ok: true } only when it exits ` +
    `0 and prints no check that is not met. Else return { ok: false, reds: [<each line that it prints as ` +
    `blocking or not met, with the test or the figure that fails>] }.` +
    WORK_RULES + heartbeatClause(`recheck:${sliceArg}`, 'Drive', 'recheck', sliceArg),
    { schema: RECHECK_RESULT, label: `recheck:${sliceArg}`, phase: 'Drive', ...SONNET }
  )
}
