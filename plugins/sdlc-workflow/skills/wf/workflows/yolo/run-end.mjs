import { clip } from '../../../../lib/output-budget.mjs'
export const CHECKPOINT_EVERY = 3   // the default K

// charterCheckpoint() — every K slices, a cheap read-only subagent reads the charter
// and the last K implement artifacts and asks "is the build still advancing each commitment?".
// A `broken` verdict is a stop; at-risk is surfaced. Read-only — it never writes.
export async function charterCheckpoint(idx, throughSlice, { charterTouched = true } = {}) {
  // The charter commitments are checked when a decision of the window touched them; otherwise the
  // check is the acceptance criteria of the slices that were built.
  const charterList = charterTouched ? (idx.charter || []).map(c => `${c.id}: ${c.commitment}`).join('\n    ') : ''
  const noCharter = (idx.charter || []).length ? 'No decision since the last check touched the charter.' : 'This workflow has no charter.'
  // A workflow with no charter is checked against the goal and the acceptance criteria of the
  // slices that were built since the last check: each one is a commitment, with the slice name as its id.
  const against = charterList
    ? `The intake committed to these charter commitments:\n    ${charterList}\n\n`
    : `${noCharter} The commitments are the goal and the acceptance criteria of the last ` +
      `${CHECKPOINT_EVERY} slices that were built, through '${throughSlice}': read each slice record ` +
      `(03-slice-<slice>.md) and use the slice name as the id of its commitment.\n\n`
  return await spawnAgent(
    `FIDELITY CHECKPOINT for slug '${slug}', after slice '${throughSlice}'. READ-ONLY — do not ` +
    `write, edit, or commit. Project root ${projectRoot} is ABSOLUTE; run git as \`${GIT} …\`.\n\n` +
    against +
    `List the records with ${wf(`${REC('list')}`)}, read the last few implement records with ` +
    `${wf(`${REC('get')} <name>`)}, and inspect the built ` +
    `code they touched. For EACH commitment, judge whether the build so far is still ADVANCING it: 'honored' ` +
    `(the code visibly serves it), 'at-risk' (drifting — a decision has weakened it), or 'broken' (the code ` +
    `now contradicts it — e.g. the intake said the model owns a decision and the code hard-codes it). Return ` +
    `{ commitments: [{id, status, note}], summary }. Judge against the CODE, not the artifacts' claims.` +
    steer('checkpoint') +
    heartbeatClause(`checkpoint:${throughSlice}`, 'Drive', 'charter-checkpoint', throughSlice),
    { schema: CHECKPOINT_RESULT, label: `checkpoint:${throughSlice}`, phase: 'Drive', ...SONNET }
  )
}

// The last agent of every run that has a run id. It writes
// the run-end line with the stop and its reason. The `end` command appends nothing when the run has a run-end line
// after its last agent, so the main session's own `end` after the Workflow returns is harmless, and it writes the
// line when this agent could not.
// shellText is one double-quoted shell word of at most 300 characters; with `where`, a cut ends in
// the marker that names where the whole text is.
export function shellText(s, where = null) {
  const t = String(s ?? '').replace(/\s+/g, ' ').replace(/[`$"\\]/g, "'")
  return '"' + (where ? clip(t, 300, where) : t.slice(0, 300)) + '"'
}
export async function runEnd(stoppedAt = null, reason = null, progress = null, bugs = []) {
  const endCmd = `node "${WATCH}" end "${projectRoot}" ${slug} --run ${shellText(RUN_ID)} --agent run-end` +
    `${stoppedAt ? ` --stopped-at ${shellText(stoppedAt)}` : ''}${reason ? ` --reason ${shellText(reason)}` : ''}`
  const p = progress || { status: stoppedAt ? 'stopped' : 'done' }
  const progressCmd = `${WF_CMD} progress set "${projectRoot}" ${slug} --run ${shellText(RUN_ID)} --driver yolo ` +
    `--status ${p.status}${p.reason ? ` --reason ${shellText(p.reason)}` : ''}${p.resume ? ` --resume ${shellText(p.resume)}` : ''}`
  const worktreeCmd = `${WF_CMD} worktree remove "${projectRoot}" ${slug}`
  return await spawnAgent(
    `RUN END for slug '${slug}'. Bookkeeping only. Never write, edit, or truncate any ` +
    `file other than ${JOURNAL_PATH}, and write that file only with the command below. ` +
    `The command of step 3 removes the scratch worktrees of the slug; delete nothing else.\n` +
    `1. Run \`${endCmd}\`. It appends the run-end line.\n` +
    `2. Run ${wf(`${progressCmd}`)}. It writes where the run stands.\n` +
    `3. Run ${wf(`${worktreeCmd}`)}. It removes the copies of the repo that the stages left in .scratch/worktrees/${slug}/. ` +
    `When it exits 1, put each \`kept\` line of its output in worktreesKept. Then run ${wf(`${WF_CMD} talk jobs "${projectRoot}" ${slug} --stop`)}: it ends the long commands that the stages left running.\n` +
    (bugs.length ? `4. The run stopped on a fault of wf. File each as a report of wf: ${bugs.map(b => wf(`${WF_CMD} report add "${projectRoot}" ${slug} --kind bug --stage ${b.stage} --title ${shellText(b.title)} --body ${shellText(`${b.stage}${b.slice ? ':' + b.slice : ''}: ${b.body}`, 'the wfBugs of the outcome of the run hold the whole text')}`)).join('; ')}. A failed report does not change ended.\n` : '') +
    `Return { ended: true } when the commands of steps 1 and 2 exit 0, else { ended: false }. Step 3 does not change ended.` +
    heartbeatClause('run-end', 'Drive', 'run-end', null),
    { schema: RUN_END_RESULT, label: 'run-end', phase: 'Drive', ...HAIKU } // mechanical bookkeeping; pinned per _subagents.md
  )
}
