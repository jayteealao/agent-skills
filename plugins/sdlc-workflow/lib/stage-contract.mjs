// The stage contract of a driven stage agent: how it settles a decision or asks the person, what
// it returns, and the clauses of its runs (the test receipts, the evidence of an earlier verify, the
// re-challenge of the open deferrals). The yolo driver puts them in each stage prompt. The build of
// the driver (scripts/build-drivers.mjs) inlines this module, so it stays pure: it imports only pure
// modules, and holds nothing but declarations.
//
// `c`, the context: { wfCmd, projectRoot, slug, referenceRoot, delegate, wf }. `wf(cli)` shows one
// call of wf in a prompt (the driver renders the tool call first on Claude); by default the line.
import { isRuntimeEvidenceClass } from './verify-gate.mjs'

/** The context of a contract, with the plain renderer when none is given. */
export function contractContext({ wfCmd, projectRoot, slug, referenceRoot, delegate = false, wf = (cli) => `\`${cli}\`` }) {
  return { wfCmd, projectRoot, slug, referenceRoot, delegate: delegate === true, wf }
}

// A decided question: the Decisions of the brief list each live answer with its key, and say
// when a question is answered.
export function sameQuestionClause(c) {
  return `Before you ask, run ${c.wf(`${c.wfCmd} decide answered "${c.projectRoot}" ${c.slug} --key <key>`)}: a live answer settles it. `
}

// HOLD AND WAIT. How a stage asks the person and stays alive: it holds the question (the watch
// sends it to the person at once), names the work that the answer blocks, does the rest, and
// blocks in `decide wait` until the answer comes. Both modes use
// it. In delegate mode it is for the questions that the person kept: a steer, a rule or a note
// that says "ask me first" outranks the delegation, and a return of 'questions' would end the run.
export function holdAndWaitClause(stage, c) {
  return `Hold the question: run ${c.wf(`${c.wfCmd} decide hold "${c.projectRoot}" ${c.slug} --key <key> --question "<the question>" --stage ${stage} --options "<a>|<b>" --recommended "<a>" --class intent --blocks <cause ids>`)}, with --slice <your slice> when you run on a slice. ` +
    `--blocks names what the answer blocks: the ids of the causes (a red, a finding, a check) whose work waits for it; leave it out when the answer blocks all of your work. ` +
    `Give --class intent to a question of intent, and --class default:<key> to a question that a key of ` +
    `\`standing list\` covers. When the hold prints "settled ... by standing rule", the person chose that answer before: ` +
    `settle the question by it, list it in decisions with standingKey <key>, and go on with no wait. Otherwise the command puts the question in the index, and ` +
    `the person is told when you hold it, so they can answer it while you work. Keep doing the work that the answer does not block. ` +
    `The work it blocks waits: do not start a long or whole run whose result the answer could change (wf refuses one without --reason). When no work that the answer does not block is left, wait for the answer: run ${c.wf(`${c.wfCmd} decide wait "${c.projectRoot}" ${c.slug} --key <each key that you hold, with commas between the keys> --stage ${stage}`)}, ` +
    `with --slice <your slice> when you run on a slice. One wf_wait tool call blocks for 9 minutes at most. ` +
    `A shell call blocks for 4 minutes at most: give it a timeout of 5 minutes (300000 ms). The hold sent the question to the person already. The wait ` +
    `prints one of two results. "answered": the line gives the answer. "still waiting": run the same ` +
    `command again at once, and do nothing else between the calls. The wait has no limit: run the command ` +
    `again each time it prints "still waiting", for as long as it takes. A long wait is not a failure, and it ` +
    `is never a reason to return, to hard-stop or to settle the decision yourself. Never wait in another way, ` +
    `and never end your turn while a question that you hold has no answer. When the command prints ` +
    `"answered", settle the question by that answer in this run, record it as a decision with class ` +
    `'intent-bearing' and the id that the line gives, and go on with the stage. When the answer changes the ` +
    `plan, use the route-back rules of this stage. Return status 'questions' only ` +
    `when the command itself fails twice in a row. In that case, look again for each ` +
    `question that still has no answer: (1) run \`decide answered\` with its key again. (2) When that prints no answer, ` +
    `run ${c.wf(`${c.wfCmd} decide list "${c.projectRoot}" ${c.slug} --kind answer --json`)}, with --slice <your slice> ` +
    `when you run on a slice, and find an entry made after the held-at time of the question that answers the ` +
    `same question under another key. Settle the question by that entry, and cite its id in the decision ` +
    `that you record. (3) Settle each answered question in this run when its work fits this stage. When the ` +
    `answer changes the plan, use the route-back rules of this stage. Then finish the artifact honestly ` +
    `(status: awaiting-input, each open question recorded), and return status 'questions' with only the ` +
    `questions that are still open, in questions: { key (a short stable name), question (one sentence the ` +
    `person can answer without the artifact), options (2 to 4), recommended (one of the options), why (one ` +
    `line) }. Batch every open question of this stage in that one return. Questions are not a failure: the ` +
    `main session asks them, and the next run carries the answers.`
}

export function questionContract(stage, c) {
  return `\n\nQUESTION CONTRACT. Wherever the reference asks the user (AskUserQuestion) or pauses for a human, ` +
    `DO NOT ask. Settle an implementation-detail decision yourself by the card of your brief, and record it. ` +
    `An intent-bearing decision (per ${c.referenceRoot}/_decision-classes.md) is a question. ` +
    sameQuestionClause(c) +
    (c.delegate
      ? `Otherwise follow DELEGATE MODE below.`
      : `Otherwise do not settle it yet. ` + holdAndWaitClause(stage, c)) +
    (stage === 'verify'
      ? ` FIX ROUND (verify): when you have no tool that starts a sub-agent, return the fixes whose files do not overlap ` +
        `as a fan-out when your prompt says how (FAN-OUT OF FIXES), and make the others yourself, one after another, per ` +
        `"No sub-agent tool" in ${c.referenceRoot}/verify/_fix-round.md. Never return ` +
        `'hard-stop' or routeBack because no fix sub-agent exists.` +
        ` RETURN CONTRACT (verify): set the terminal state honestly — convergence: not-needed | converged | ` +
        `escalated; result: pass | fail | partial | blocked-runtime-evidence-missing. Record each deferral ` +
        `EXACTLY ONCE, in terminal.deferrals [{ac, reason, probe}] with the literal probe command and a one-line ` +
        `output tail of THIS run; residual carries only what is not a deferral. Set substantiveResidual: true ` +
        `iff an acceptance criterion still fails for a CODE reason after the fix round. Return status ` +
        `'complete' when convergence is not-needed or converged, substantiveResidual is false, and result is ` +
        `pass or a partial with at least one recorded deferral. Return status 'complete' also when every item ` +
        `that still fails is in terminal.acceptedItems. Otherwise return status 'hard-stop' with the terminal state ` +
        `as it is: after a first round that fails for a code reason, the driver runs a second fix round.`
      : '') +
    (stage === 'review'
      ? ` RETURN CONTRACT (review): the review asks the person nothing and routes nothing back. It fixes or ` +
        `dismisses every finding at Steps 4b and 4c of review/_stage.md, one fix step and one commit for each group, in ` +
        `your own session or through the fixers of a fan-out, whose branches you merge and check. Return status 'complete' with ` +
        `terminal.couldNotFixBlockers (the BLOCKER findings set could-not-fix). Return status 'hard-stop' only ` +
        `when a BLOCKER is could-not-fix. Never return status 'questions' or routeBack.`
      : '') +
    (stage === 'plan' || stage === 'implement'
      ? ` RETURN CONTRACT (${stage}): status 'complete' when the artifact is status: complete; 'hard-stop' on a ` +
        `blocking ambiguity that is not a decision for the person.`
      : '')
}

// The receipts cover code: a whole run never repeats on code that a green run covered.
export function testRunsClause(c) {
  return ` TEST RUNS: the ## Tests section of your brief says what the suite receipts cover. Run no whole suite ` +
    `that \`${c.wfCmd} profile covered "${c.projectRoot}" <suite>\` reports covered; rerun only what failed and ` +
    `what changed, with the command that \`${c.wfCmd} profile affected "${c.projectRoot}"\` prints. ` +
    `SETTLE, THEN PROVE: while a question that you hold waits for its answer, or a fix branch of your slice is not merged, ` +
    `screen only (profile affected, the fast suite, the checks of the touched code). wf refuses a whole full, heavy or golden ` +
    `run, and a job of the command of a measure, until then, unless you give --reason "<why it runs now>". Run them once, ` +
    `when nothing is open. Name a red test that is known (flaky, or not your slice's) once, with step check --known "<test>" ` +
    `--reason "<why>": a run whose only red tests are known reds meets its check, so it does not run again for them.`
}

// A verify at the tip after an earlier verify of the slice failed: it starts from that verify's
// evidence. `carry` is { sha, artifact, result, failed }.
export function carriedEvidenceClause(carry, c) {
  return ` CARRIED EVIDENCE: an earlier verify of this slice ran at commit ${carry.sha}` +
    `${carry.artifact ? ` and wrote ${carry.artifact}` : ''}${carry.result ? ` (result ${carry.result})` : ''}` +
    `${(carry.failed || []).length ? `; what did not pass there: ${carry.failed.join('; ')}` : ''}. Read that record first. ` +
    `Its passing checks stand for the code that did not change since ${carry.sha}. Run the checks that failed there, ` +
    `and the tests of the files that changed since (\`${c.wfCmd} profile affected "${c.projectRoot}"\`), not the whole ` +
    `suite from scratch.` +
    (carry.fixHere
      ? ' THE STAGE THAT FINDS A RED FIXES IT: that verify did not converge, and this verify fixes each item that did not pass ' +
        'there itself, in its fix round (verify.md Step 8): the fix, the rerun of what failed, and the end run (_long-runs.md) when ' +
        'a fix changes behaviour. Nothing goes back to implement. When an item cannot be fixed here, hold a question for the person.'
      : '')
}

// reChallengeClause() — fold the run's OPEN prior deferrals (from orient's
// priorDeferrals) into a RE-CHALLENGE block for the verify prompt. A deferral recorded
// by an earlier run is a CLAIM to re-test, never a fact to inherit — the Crumb
// stale-creds incident (a carried-forward "Firebase creds unavailable" paired with a
// mocked 0-issues verify) is exactly what this stops. Empty list → '' (no clause).
// The check is code: `wf.mjs defer check` runs each recorded clearing-probe, and an entry it
// reports `unchanged` is not probed again (verify/_deferrals.md).
export function reChallengeClause(priorDeferrals, deferCmd) {
  if (!Array.isArray(priorDeferrals) || !priorDeferrals.length) return ''
  // A wall that the code owns is no runtime-evidence deferral: no probe of the environment clears it.
  priorDeferrals = priorDeferrals.filter(d => !d || isRuntimeEvidenceClass(d.classification || d.wallOwnership))
  if (!priorDeferrals.length) return ''
  const lines = priorDeferrals.map(d => {
    const parts = [`slice '${(d && d.slice) || '?'}'`, `reason: ${(d && d.reason) || '(none recorded)'}`]
    if (d && d.deferredAt) parts.push(`deferred-at: ${d.deferredAt}`)
    if (d && d.repeatOf) parts.push(`repeat-of: ${d.repeatOf}`)
    return `    • ${parts.join(' — ')}`
  }).join('\n')
  return ` PRIOR DEFERRALS — RE-CHALLENGE. Earlier runs recorded these OPEN runtime-evidence deferrals ` +
    `(00-index.md, cleared-by: null):\n${lines}\n` +
    `These are CLAIMS recorded by earlier runs, NOT facts. Do NOT inherit any of them. First run ` +
    `\`${deferCmd || 'wf.mjs defer check <root> <slug> --next <slice>'}\`: it runs each recorded clearing-probe. ` +
    `An entry that it reports 'unchanged' still stands: keep it, with that probe and its output as this run's ` +
    `receipt, and do not probe it again. For an entry that it reports 'changed' or 'no-probe', and whose ` +
    `constraint could touch what you are verifying now, run its capability probe FRESH in THIS run: a wall that ` +
    `no longer stands must be verified now (produce the evidence and clear the deferral); a wall that still ` +
    `stands gets a FRESH probe receipt on this run's deferral — never the old reason copied forward.`
}
