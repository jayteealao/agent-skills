import { isRuntimeEvidenceClass } from '../../../../lib/verify-gate.mjs'

// The step record of implement, through `wf.mjs step` (implement/_steps.md). The agent also
// returns HEAD before and after its work, so the driver sees a route back that made no commit.
export function implementStepsClause(slice, retry) {
  const step = (rest) => `${wf(`${WF_CMD} step ${rest}`)}`
  return `\n\nHEAD. Before any other work, run \`${GIT} rev-parse HEAD\` and return the commit id ` +
    `that it prints as headStart. Immediately before you return, run it again and return that commit id as headEnd.` +
    `\n\nSTEP COMMITS. Before any step, run ${step(`where "${projectRoot}" ${slug} ${slice}`)}: continue at ` +
    `the next open step it names, and never redo a done step. Before each plan step, run ` +
    `${step(`start "${projectRoot}" ${slug} ${slice} <n> --title "<the step title>"`)}. Commit each step with a ` +
    `conventional commit about the product, \`<type>: <what the step does>\` (feat, fix, test, refactor or docs), ` +
    `that names no slug, slice, step number or finding id. After you commit it, run ` +
    `${step(`done "${projectRoot}" ${slug} ${slice} <n> --sha HEAD`)}. When you hard-stop, run ` +
    `${step(`stop "${projectRoot}" ${slug} ${slice} --reason "<one line>"`)}. After the final commit of the slice, ` +
    `run ${step(`complete "${projectRoot}" ${slug} ${slice} --sha HEAD`)}.` +
    `\n\nSLICE CHECKS. Run each slice check of the plan through wf, on committed code, so that wf sees its exit ` +
    `code. A check under 8 minutes: ${step(`check "${projectRoot}" ${slug} ${slice} --name "<the check, as the plan names it>" --run "<its command>"`)}. ` +
    `A longer check: start it with \`talk job\`, wait for its end, then give \`--job <the id>\` in place of --run. ` +
    `wf records met or not-met from the exit code, with the commit: you cannot record met by your word. ` +
    `The stage cannot end while a check did not run on the last code of the slice: a check that ran before a ` +
    `later code commit is stale, so run it again after your last fix. A check that is still red after ` +
    `the fix rounds stays not-met, and verify rules on it. A red that an earlier slice caused needs its proof: a ` +
    `job that ran the same check at the base commit of the slice and failed there (--carried-from <the base commit> ` +
    `--base-job <the id>); with no proof it is yours. ${step(`check "${projectRoot}" ${slug} ${slice}`)} prints what ` +
    `still blocks the end. When the work differs from the plan in more than 5 places, post the list to the ` +
    `verify of this slice in the talk before you return.` +
    (retry ? ` The person answered the split question with a retry: before any other work, run ${step(`retry "${projectRoot}" ${slug} ${slice}`)}.` : '')
}


// ---------------------------------------------------------------------------
// STANDING STEERING — every agent that judges or writes reads the steer entries FRESH.
// Stage agents read them through their stage reference, but the driver's own
// agents (rubric selection, scouts, refuters, wall probe, classifier, charter
// checkpoint) are prompted by this script and never ran the command. A
// steering veto the scouts cannot see is a veto the review cannot enforce.
// The clause names the COMMAND, never a copy of the entries: the person may add
// an entry while the run drives, and each agent that starts after it must see it.
// A snapshot taken at orient would freeze the entries for the whole run.
// Bookkeeping agents (branch, write-back, index write-back, run end) get no
// clause: they change no code and judge nothing a steering entry governs.
// ---------------------------------------------------------------------------
export function steeringClause(role, slice = null) {
  const head = `\n\nSTANDING STEERING. The user keeps standing instructions for this workflow in its decision ` +
    `store, and standing rules for the project. Run \`${steerCmdOf(slice)}\` NOW and read every line it prints: ` +
    `do not send it to a file and search the file. Never use a copy in a prompt or from an earlier run: the user can add an ` +
    `entry while this run drives. If it prints no entries, there is no steering: skip the rest of this block ` +
    `and return no steering fields. The contract is ${referenceRoot}/_decisions.md. No ` +
    `human gate in this run repeats these entries, so the store is the user's voice here. A steering VETO ` +
    `outranks every autonomous-policy default in this prompt. Steering never overrides a mandatory gate (the ` +
    `External Output Boundary, AC verifiability, the constraint-resolution rule), ` +
    `never authorizes a deferral, and never waives a dont-ship verdict.`
  if (role === 'writer') {
    return head +
      `\n- Honor each entry. A preference tilts an autonomous choice; a satisfiable constraint is obeyed. Never ` +
      `take an action a veto forbids, even when the policy above allows it.\n` +
      `- An entry may pre-answer a NAMED intent-bearing question: settle that one decision by the entry and ` +
      `record the entry as its answer. An entry never gives standing leave to settle intent-bearing decisions in ` +
      `general.\n` +
      `- Record what you honored in the stage artifact's \`steering-honored:\` frontmatter list, and return the ` +
      `same list as steeringHonored.\n` +
      `- When an entry conflicts with the stage contract, is impossible for this stage, or is ambiguous, or when ` +
      `the only way to finish crosses a veto: do not obey it into a broken state and do not ignore it. Finish ` +
      `the artifact honestly (status: awaiting-input, the conflict recorded), return status:'hard-stop' with ` +
      `hardStopReason 'steering: <what conflicts>', and return steeringConflict quoting the entry.\n` +
      `- When you dispatch a sub-agent, copy the entries that bear on its task into its prompt.`
  }
  if (role === 'scout') {
    return head +
      ` Your rubric is STEERING COMPLIANCE. For each entry, check the diff against it. A change that crosses a ` +
      `veto (touches what the entry forbids, adds what it rejects) is a finding with severity HIGH. A change that ` +
      `goes against a preference is a finding with severity MED. Quote the entry in the issue. Report nothing ` +
      `for an entry the diff does not touch; with no entries, return findings: [].`
  }
  if (role === 'refute') {
    return head +
      ` A finding that quotes a steering entry is refuted ONLY when the diff does not contradict that entry as ` +
      `the store states it now. "The code works" or "the change is reasonable" does not refute it: the entry is ` +
      `the user's rule. A finding whose fix would cross a veto is still real; say so in reason.`
  }
  if (role === 'classify') {
    return head +
      ` A decision that contradicts an entry is 'intent-bearing'. A decision an entry pre-answers by name keeps ` +
      `the class the six tests give it; say in why which entry answered it.`
  }
  if (role === 'checkpoint') {
    return head +
      ` Also judge the built code against each entry. Return steeringViolations: one { entry (quoted), kind ` +
      `('veto' when the entry forbids something, 'preference' otherwise), note } for each entry the code ` +
      `contradicts; [] when none does or there are no entries.`
  }
  // 'context' — read-only agents whose choices must stay inside the entries.
  return head +
    ` Keep your work inside these entries: never run a command, recommend an action, or select an option an ` +
    `entry forbids. When an entry names a concern your task covers, weigh it.`
}

// ---------------------------------------------------------------------------
// HAND-OFFS AND SETTLED DECISIONS. A stage agent has two things to leave behind that are not a
// steer. A hand-off to another slice is a note: only that slice reads it, and it ends when it is
// handled. A decision that the agent settled itself is a settled entry: no later stage reads it,
// and the person can count and audit what the run chose. Agents that run at the same time (the
// verify of the last slice, the implement of this one) read the notes again before each step,
// so a note is also how one tells the other what it changed.
// ---------------------------------------------------------------------------
export function handoffClause(stage, slice) {
  if (!slice || slice === 'slug-wide') return ''
  const add = `${WF_CMD} decide add "${projectRoot}" ${slug}`
  return `\n\nHAND-OFFS. ` +
    `A line of kind \`note\` in the steering list is a hand-off that another stage left for this slice. Act on it. ` +
    `When you have handled it, run ${wf(`${WF_CMD} decide end "${projectRoot}" ${slug} <id> --reason "<what you did>"`)}.\n` +
    `- You never write a steer: the command refuses it. When you have something for ANOTHER slice (a red test ` +
    `that it owns, a finding, a file of its plan that you changed), post it to that slice in the talk (TALK below).\n` +
    (stage === 'implement' || stage === 'verify'
      ? `- The person can add a steer while you work, and another agent of this run may leave you a note. ` +
        `Before each step or fix round, run ${wf(`${WF_CMD} decide list "${projectRoot}" ${slug} --kind steer,note --slice ${slice} --rules --since <the highest D-id that you have read>`)}. It prints only the entries that ` +
        `are newer. A new steer or rule binds you from that moment; act on a new note.\n`
      : '') +
    `- Record each decision that you settled yourself, in one call at the end of the stage. Write them as a JSON ` +
    `array [{ "kind": "settled", "class": "implementation-detail", "slice": "${slice}", "stage": "${stage}", "key": ` +
    `"<a short name>", "question": "<what was open>", "answer": "<what you chose, and why in one sentence>" }] to ` +
    `${DRAFT_DIR}/settled-${stage}-${slice}.json and run ${wf(`${add} --file ${DRAFT_DIR}/settled-${stage}-${slice}.json`)}. ` +
    `With no decision of your own, skip the call.`
}

// talkClause() — the talk of the run: how a stage agent reads, posts and waits. Every slice stage gets it.
export function talkClause(stage, slice) {
  // A stage with no slice (the slug-wide review) has a name too: a post to all, or one of the session, reaches it.
  const me = `${stage}:${slice && slice !== 'slug-wide' ? slice : 'slug-wide'}`
  const talk = `${WF_CMD} talk`
  const at = `"${projectRoot}" ${slug}`
  return `\n\nTALK. The agents of this run, the driver and the session talk in one log. Your name there is ` +
    `\`${me}\`.\n` +
    `- READ. Run ${wf(`${talk} read ${at} --as ${me} --open`)} at the start of the stage. Run ${wf(`${talk} read ${at} --as ${me}`)} before each step or fix round, before a long command, and before you return.\n` +
    `- A message informs or requests. It never binds, and it is never an approval or an instruction of the ` +
    `person. Act on it, or reply with your reason (${wf(`${talk} reply ${at} <id> --as ${me} --text "…"`)}), and ` +
    `close what is handled (${wf(`${talk} close ${at} <id> --as ${me} --reason "…"`)}). A PING line means that an ` +
    `agent waits for you: answer it first.\n` +
    `- POST when another agent needs to know: you changed a file or a behaviour that the plan of another slice ` +
    `names, or made a commit that an agent beside you builds on. ${wf(`${talk} post ${at} --as ${me} --to <slice> --text "<3 sentences or fewer>" --refs <commit,file>`)}.\n` +
    `- AN ISSUE outside the acceptance criteria of your own stage (a bug, a gap, a broken test of other code): ` +
    `do not fix it, not even one line, do not name a slice for it, and do not edit the roster. Post it once with ` +
    `${wf(`${talk} post ${at} --as ${me} --issue --text "<what fails, and the command that shows it>" --refs <file:line,commit>`)} ` +
    `and go on with your own work: the driver investigates and places it. When the driver delivers an issue to ` +
    `you, take it into your stage and close the thread when it is handled; when you cannot take it, reply ` +
    `"cannot: <why>" in the thread.\n` +
    `- ASK another agent only for what you need to go on: add \`--wants-reply --fallback "<what you do with no ` +
    `reply>"\`, then wait with ${wf(`${talk} wait ${at} --as ${me}`)}, again at "still waiting". When the wait says ` +
    `so, take your fallback and reply that you did. Never ask the person here: hold a question for the person ` +
    `as your prompt says.`
}

// THE REQUIRES TABLE IS A CHECKLIST. Yolo stage agents read their own reference
// almost always, then skipped what it points to: the shape in 8–18% of implement,
// verify and review runs, procedure files in 3–58%. Nothing in the run noticed. The
// stage reference's `## Requires` table now names every input. No hook checks the
// reads, so the prompt asks the agent to read the table before it writes.
export function requiresClause(refPath) {
  return `\n\nREQUIRED READS. The \`## Requires\` table in ${refPath} is a CHECKLIST, defined by ` +
    `${referenceRoot}/_requires.md. Before you write the stage artifact, read every row whose When value applies ` +
    `to this run — each whole-file input from its first line to its last, each named section in full — yourself, ` +
    `with ${READ_TOOL}. Read a record row with ${wf(`${REC('get')} <name>`)} (its whole output), or from your brief when ` +
    `the brief gives its content. A search hit, ${SHELL_READ}a partial read, or a sub-agent's read does not count. ` +
    `A \`mode:<name>\` row applies when its mode applies to this run: list every mode you ran under in the stage ` +
    `artifact's \`modes:\` frontmatter (for example \`modes: [deferral]\`). A mode also applies when its disk fact ` +
    `holds (section "Modes" of ${referenceRoot}/_requires.md lists them), even when \`modes:\` leaves it out. ` +
    `Keep reading ${refPath} in full as well.`
}

// A dispatch prompt that carries the full text of a Requires input names it, so the
// writer of the named output path counts it as read.
export function promptFedLine(inputs, outputPath) {
  const list = (inputs || []).filter(Boolean)
  if (!list.length) return ''
  return `\n\nPrompt-fed inputs: ${list.join(', ')}\nOutput artifact: ${outputPath}`
}

export function deadDriverClause(priorRun) {
  if (priorRun && priorRun.present === true && priorRun.clockUnknown === true && priorRun.presumedDead !== true) {
    return `\n\nLIVENESS UNKNOWN. A previous driver for this slug left a journal (last entry ${priorRun.lastEntryAt || 'at an unknown time'}), ` +
      `but orient returned no clock, so no one knows whether it is still running. Re-read each record you touch with ` +
      `${wf(`${REC('get')} <name>`)} just before you change it, and change nothing another run may be writing.`
  }
  if (!priorRun || priorRun.presumedDead !== true) return ''
  return `\n\nDEAD-DRIVER RECONCILIATION. A previous driver for this slug is PRESUMED DEAD (its journal went ` +
    `silent at ${priorRun.lastEntryAt || 'an unknown time'}, mid-${priorRun.lastStage || 'stage'}` +
    `${priorRun.lastSlice ? ` on slice '${priorRun.lastSlice}'` : ''}). Treat every artifact and control-file ` +
    `write it may have made as SUSPECT and possibly half-finished: re-read each record you touch with ` +
    `${wf(`${REC('get')} <name>`)} before you change it, and if what you find contradicts what the index claims, trust ` +
    `the stage record and correct the index with ${wf(`${REC('set')} index key=value ...`)}. Do not assume the previous run left a consistent state. ` +
    `Run \`${GIT} status --short\` before your own work: a file that the dead run left uncommitted is work to ` +
    `judge, not to throw away. Read it, keep what is right, and continue from it. Do not start the stage over, ` +
    `and do not restore or delete a file that you did not judge.`
}

// The stage prompt states the shared rules once. A stage agent does not read again the files
// that hold them; the stage reference still points to them for a person. requiresClause
// restates _requires.md (all but its Modes table), steeringClause restates _decisions.md,
// and the question contract below replaces every gate question (_gate-question.md).
export function preambleClause() {
  return `- PREAMBLE GIVEN HERE: this prompt states the grounded-progress rule, the early-stop guard, the ` +
    `required-reads checklist, the steering contract and the question contract; you ask the person nothing ` +
    `yourself; and your return is the schema below, not a chat message. When the ` +
    `stage reference points to ${referenceRoot}/_chat-return.md, ${referenceRoot}/_autonomy-guards.md, ` +
    `${referenceRoot}/_grounded-progress.md, ${referenceRoot}/_gate-question.md, or ` +
    `${referenceRoot}/_question-craft.md, do not read those files: apply the rules of this prompt. When it points ` +
    `to ${referenceRoot}/_requires.md, read only its section "Modes": this prompt states the rest.\n`
}

// An answered stage runs again with the answer. A verify can accept the slice on the answer;
// a verify, review or implement whose answer needs a new plan or new code routes back.
export function answeredClause(a, stage, sliceArg = null) {
  if (!a) return ''
  const by = a.by || 'person'
  const quote = (s) => JSON.stringify(String(s || '').slice(0, 600))
  const head = a.all
    ? `\n\nANSWERED QUESTIONS (MANDATORY). The last run of this stage stopped on ${a.all.length} questions. The ` +
      `answers are in the decision store: ` +
      a.all.map((x, i) => `(${i + 1}) ${quote(x.question)} (key ${x.key || '?'}${x.id ? `, ${x.id}` : ''}, by ` +
        `${x.by || 'person'}): ${quote(x.answer)}`).join('; ') +
      `. Settle each stopped decision by its answer, and record each as a decision with class 'intent-bearing', ` +
      `the answer quoted, and the person or delegate that answered it as by. Do not ask them again.`
    : `\n\nANSWERED QUESTION (MANDATORY). The last run of this stage stopped on a question: ${quote(a.question)} ` +
      `(key ${a.key || '?'}). The answer, by ${by}, is in the decision store${a.id ? ` as ${a.id}` : ''}: ` +
      `${quote(a.answer)}. Settle the stopped decision by this answer, and record it as a decision with class ` +
      `'intent-bearing', the answer quoted, and by: '${by}'. Do not ask it again.`
  return head +
    (stage === 'verify'
      ? ` When the answer ACCEPTS this slice with its failing or residual items (for example "accept it", "record ` +
        `the miss", "continue to the next slice"), run no fix and no check round to make it pass: keep the result ` +
        `as it is, write accepted-by: '${by}', accepted-at (UTC now) and accepted-items (each failing acceptance ` +
        `criterion or residual, one line each) in the verify frontmatter, set its status: complete, and return ` +
        `each of those items in terminal.acceptedItems as { item, by: '${by}' }. When the answer asks for a ` +
        `small fix inside this slice's plan, make it, verify again, and list no item with by: 'person'.`
      : '') +
    (stage === 'verify'
      ? smallChangeClause(stage) +
        ` When the change is NOT small and the answer changes the slice's design, adds plan steps or adds files, ` +
        `change no code: write route-back: plan in the ${stage} frontmatter, and return routeBack: 'plan'. When ` +
        `the change is NOT small and the current plan already describes the work, change no code: write ` +
        `route-back: implement and return routeBack: 'implement'. The driver then runs that stage and every later ` +
        `stage of the slice again, with this answer.`
      : '') +
    (stage === 'implement'
      ? ` When the answer changes the slice's design, its acceptance criteria or its plan, do not revise or undo ` +
        `the work: write route-back: plan in the implement frontmatter, and return routeBack: 'plan'. The driver ` +
        `then runs the plan of the slice again with this answer, and the implement after it revises the work.`
      : '') +
    (a.routedBack
      ? ` The walk already routed back to ${a.routedBack} on this answer, so the plan and the code carry it now. ` +
        `Do not route back again: settle the stage on the work as it is.`
      : '')
}

// An answered verify fixes a small change itself. Only a change that is not small routes back,
// so a label or one screen row does not run plan, implement and verify again.
export function smallChangeClause(stage) {
  return ` First decide the size of the change that the answer asks for. The change is SMALL when all five ` +
    `criteria hold: (1) it changes only files that the slug's diff already changes, plus their tests; (2) it adds ` +
    `no schema change, no migration, no new dependency and no new module; (3) it changes no public contract: no ` +
    `API, no rules file, no stored format and no event that another slice reads; (4) it changes the acceptance ` +
    `checks of one slice only; (5) one fix round can make it and check it. Record the size as a decision with ` +
    `class 'implementation-detail', and name the criterion that fails when the change is not small. For a SMALL ` +
    `change: (a) rewrite the acceptance check and the plan step that the answer changes, per rule 5 of ` +
    `${referenceRoot}/_decisions.md, and name the rewritten records with --rewrote when you record the decision; ` +
    `(b) make the change in your fix round; (c) run the checks of the rewritten acceptance check. When a check ` +
    `fails, the change is not small: continue with the route-back rules below. ` +
    `Return no routeBack for a small change that passes its checks.`
}

// A decided question: the Decisions of the brief list each live answer with its key, and say
// when a question is answered.
export function sameQuestionClause() {
  return `Before you ask, run ${wf(`${WF_CMD} decide answered "${projectRoot}" ${slug} --key <key>`)}: a live answer settles it. `
}

// A failing item that a live decision already settles is accepted, in every mode.
export function settledItemsClause(sliceArg) {
  const scope = sliceArg ? ` --slice ${sliceArg}` : ''
  return `\n\nSETTLED ITEMS. Before you fix or report a failing acceptance criterion or residual item, run ` +
    `${wf(`${WF_CMD} decide list "${projectRoot}" ${slug}${scope} --json`)}. When a live decision of the person, a ` +
    `standing answer or a delegate decision already settles the item in substance (for example "record the miss, ` +
    `the speed work moves to a later packet"), accept the item: do not fix it, do not stop on it, and do not ask ` +
    `about it. Write accepted-by: <that decision's id>, accepted-at (UTC now) and accepted-items (the item, one ` +
    `line each) in the verify frontmatter. Return it in terminal.acceptedItems as { item, by: <that decision's id> }, ` +
    `and do not count it in substantiveResidual.`
}

// Delegate mode, last verify round: a failing item is accepted and goes to the review as a finding.
// `when` names that round: a verify agent's second round, or the self verify of an implement agent.
export function delegateAcceptClause(sliceArg, when = 'this is the last verify round of a delegate run', reviewScope = null) {
  const s = sliceArg || slug
  const sliceOpt = sliceArg ? ` --slice ${sliceArg}` : ''
  // A slug-wide review reads the findings of the whole workflow: the residual goes there with no slice.
  const findingsSliceOpt = reviewScope === 'slug-wide' ? '' : sliceOpt
  return `\n\nDELEGATE ACCEPT (${when}). When an item still fails after ` +
    `your fix round, do not stop the run. First, when your own slice moved a measured product behaviour outside ` +
    `its pinned range and the cause is not known, spend one bounded round on finding the cause, then fix it or ` +
    `accept it. For each item that still fails: (1) run ${wf(`${WF_CMD} decide add "${projectRoot}" ${slug} --kind answer --by delegate --key verify-accept:${s}:<item> --question "<the item>" --answer "accept, carried to the review" --stage verify${sliceOpt}`)}; (2) write accepted-by: delegate, accepted-at (UTC now) and ` +
    `accepted-items (the item, one line each) in the verify frontmatter; (3) write { "findings": [{ "dimension": ` +
    `"residual", "severity": "HIGH", "file": <the main file of the item, or null>, "line": null, "key": "<item>", ` +
    `"issue": "<the item and its measured gap>" }] } to ${DRAFT_DIR}/residual-${s}.json and run ${wf(`${WF_CMD} findings add "${projectRoot}" ${slug} ${DRAFT_DIR}/residual-${s}.json --source review${findingsSliceOpt} --dimensions residual`)}, so the review tries to fix it. Return each item in terminal.acceptedItems as { item, by: ` +
    `'delegate' }, set substantiveResidual: false, and return status 'complete'. Missing runtime evidence with ` +
    `no deferral is not accepted this way.`
}

// Delegate mode: the person delegated the intent-bearing decisions of this run.
export function delegateClause(stage) {
  return `\n\nDELEGATE MODE. The person delegated the intent-bearing decisions of this run. ` +
    sameQuestionClause() +
    `Otherwise settle it by the option you would recommend, record it with ${wf(`${WF_CMD} decide add "${projectRoot}" ${slug} --kind answer --by delegate --key <key> --question "<the question>" --answer "<your choice>" --stage <stage>`)}, and continue. When your own slice moves a measured product behaviour ` +
    `outside its pinned range and the cause is not known, do not carry it to later work: spend one bounded round ` +
    `on finding the cause, then decide. The person gets every delegate decision in one list at the end of the run, ` +
    `and reverses any of them in one answer.\n` +
    `NOT DELEGATED. Two things are never a delegate decision. ` +
    `(1) A question that the person kept. When a steer, a project rule or a note says that the person decides, ` +
    `or that the person is asked first, that entry outranks the delegation: do not settle the question, and do ` +
    `not return it. ` + holdAndWaitClause(stage) + ` ` +
    `(2) A red test, a failing gate or a refused check. Fix it. A delegate decision never waives it, never ` +
    `marks it as passed and never hands it to a slice that is complete. The one way to go on with an item ` +
    `that still fails is DELEGATE ACCEPT, when this prompt has that block: it is for the last verify round ` +
    `only, and it records the item as a HIGH finding that the review must fix. A test that your slice turned ` +
    `red is yours to make green; hand it to another slice with a note only when the plan of that slice already ` +
    `owns the behaviour. When you cannot fix it and no such slice exists, it is a question that the person ` +
    `kept: hold it and wait as (1) says.`
}

// The journal line of an agent, as the `line` command of yolo-watch with the fields as flags.
export const lineFlags = (o) => Object.entries(o).map(([k, v]) => `--${k} "${String(v).replace(/"/g, '')}"`).join(' ')
export const lineCmd = (o) => `node "${WATCH}" line "${projectRoot}" ${slug} ${lineFlags(o)}`

export function heartbeatClause(label, phaseName, stageName, sliceArg) {
  const seq = ++AGENT_SEQ
  const start = { run: RUN_ID, seq, event: 'agent-start', agent: label, phase: phaseName, ...(stageName ? { stage: stageName } : {}), ...(sliceArg ? { slice: sliceArg } : {}) }
  return `\n\nDRIVER HEARTBEAT (do this FIRST and LAST). A background driver that dies leaves no ` +
    `signal; this journal is the only way a human or a later session can tell a live driver from a dead one. ` +
    `Append each line with the command below, never by hand (it appends to ${JOURNAL_PATH} and stamps the time):\n` +
    `  • BEFORE any other work, run: \`${lineCmd(start)}\` (only a stop-request check of this prompt comes ` +
    `earlier; when that check stops you, write no heartbeat line)\n` +
    `  • IMMEDIATELY BEFORE you return, run: \`${lineCmd({ ...start, event: 'agent-end' })} ${END_FLAGS}\`.\n` +
    `Never read the journal back into your answer, and never let an append failure change what you do — the ` +
    `heartbeat is diagnostic, never a gate.`
}

// THE STAGES OF EACH CLAUSE. A stage prompt carries only the clauses of its stage: a clause that
// is not gated by a name of this table goes to every stage. The plan runs no build or test (no suite of the test
// profile is a plan suite) and writes no outside text, so it gets neither the output, the
// resource nor the boundary rules.
export function clauseStages() {
  return {
    boundary: ['implement', 'verify', 'review'],
    output: ['implement', 'verify', 'review'],
    resources: ['implement', 'verify', 'review'],
    round: ['verify'], probe: ['verify'], runs: ['verify'], carry: ['verify'], reChallenge: ['verify'],
    settledItems: ['verify'], delegateAccept: ['verify'], behind: ['verify'], sliceStatus: ['verify'],
    refresh: ['plan'], ahead: ['plan'],
    steps: ['implement'], sentBack: ['implement'], side: ['implement'], beside: ['implement'], selfVerify: ['implement'],
    scope: ['review'], scan: ['review'],
  }
}
export function clauseIn(name, stage) {
  const stages = clauseStages()[name]
  if (!stages) throw new Error(`clauseIn: no clause named '${name}'`)
  return stages.includes(stage)
}

// The rules of work of one stage, in the order of WORK_RULES.
export function workRulesFor(stage) {
  return CONTEXT_RULE + (clauseIn('output', stage) ? OUTPUT_RULE : '') + LONG_RULE +
    (clauseIn('resources', stage) ? RESOURCE_RULE : '') + JOBS_RULE
}

// The terminal fields that one stage returns.
export function terminalFieldsOf(stage) {
  if (stage === 'verify') return `convergence + result + deferrals ([{ac, reason, probe}]; [] if none) + substantiveResidual + ` +
    `acceptedItems + failingItems (every item that still fails after the fix rounds, accepted or not; [] when none)`
  if (stage === 'review') return 'verdict + blockerCount (= metric-findings-blocker, OPEN) + couldNotFixBlockers'
  return 'statusField'
}

// The command reads the stop request and the journal, so the rule lives in code (yolo-watch stopCheck),
// and the check finds the request wherever the records live.
export function stopCheckClause(cmd) {
  return `\n\nSTOP-REQUEST CHECK (the FIRST thing you do, before the start heartbeat of this prompt). Run ` +
    `\`${cmd}\` now. It prints one JSON line. When it prints "stop": false, continue normally: write the start ` +
    `heartbeat next, and do not mention the check. When it prints "stop": true, stop: do no stage work, write no ` +
    `artifact, edit no file and write NO heartbeat line. The command has written the journal line of the stop, ` +
    `so the watch shows a stop and no stage start. Return status 'stopped', stopReason quoting the "reason" of the line, ` +
    `the stage and slice you were asked to run, artifactPath '' and terminal {}. Never edit or delete the ` +
    `control file: the main session owns it. A stop after a step can also come later: when \`step done\` returns a ` +
    `"next" that starts with "stop requested", do not start the next step. Write the stage record as it stands ` +
    `(status in-progress, the steps done so far), run no other check, and return status 'stopped' with stopReason ` +
    `quoting that "next". The next run resumes at the next step.`
}

// ---------------------------------------------------------------------------
// THE QUESTION CONTRACT. The stage card holds the rules of each stage; this contract says
// what a driver run does where the reference would ask the person. A stage settles an
// implementation-detail decision itself. An intent-bearing decision is a question: the
// stage finishes its artifact honestly and returns the question, and the run stops.
// ---------------------------------------------------------------------------
// HOLD AND WAIT. How a stage asks the person and stays alive: it holds the question, does the work
// that does not depend on it, and blocks in `decide wait` until the answer comes. Both modes use
// it. In delegate mode it is for the questions that the person kept: a steer, a rule or a note
// that says "ask me first" outranks the delegation, and a return of 'questions' would end the run.
export function holdAndWaitClause(stage) {
  return `Hold the question: run ${wf(`${WF_CMD} decide hold "${projectRoot}" ${slug} --key <key> --question "<the question>" --stage ${stage} --options "<a>|<b>" --recommended "<a>" --class intent`)}, with --slice <your slice> when you run on a slice. ` +
    `Give --class intent to a question of intent, and --class default:<key> to a question that a key of ` +
    `\`standing list\` covers. When the hold prints "settled ... by standing rule", the person chose that answer before: ` +
    `settle the question by it, list it in decisions with standingKey <key>, and go on with no wait. Otherwise the command puts the question in the index, so ` +
    `the person can answer it while you work. When other work of this stage does not depend on the decision, ` +
    `continue with that work. When no such work is left, wait for the answer: run ${wf(`${WF_CMD} decide wait "${projectRoot}" ${slug} --key <each key that you hold, with commas between the keys> --stage ${stage}`)}, ` +
    `with --slice <your slice> when you run on a slice. Give that shell call a timeout of 5 minutes ` +
    `(300000 ms): the command blocks for 4 minutes at most, and it sends the question to the person. It ` +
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
    `run ${wf(`${WF_CMD} decide list "${projectRoot}" ${slug} --kind answer --json`)}, with --slice <your slice> ` +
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

export function questionContract(stage) {
  return `\n\nQUESTION CONTRACT. Wherever the reference asks the user (AskUserQuestion) or pauses for a human, ` +
    `DO NOT ask. Settle an implementation-detail decision yourself by the card of your brief, and record it. ` +
    `An intent-bearing decision (per ${referenceRoot}/_decision-classes.md) is a question. ` +
    sameQuestionClause() +
    (DELEGATE
      ? `Otherwise follow DELEGATE MODE below.`
      : `Otherwise do not settle it yet. ` + holdAndWaitClause(stage)) +
    (stage === 'verify'
      ? ` FIX ROUND (verify): when you have no tool that starts a sub-agent, make each fix of the fix round yourself, ` +
        `one after another, per "No sub-agent tool" in ${referenceRoot}/verify.md Step 7.6. Never return ` +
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
        `dismisses every finding at Steps 4b and 4c of review/_stage.md, one fix step and one commit at a time, in ` +
        `your own session. Return status 'complete' with ` +
        `terminal.couldNotFixBlockers (the BLOCKER findings set could-not-fix). Return status 'hard-stop' only ` +
        `when a BLOCKER is could-not-fix. Never return status 'questions' or routeBack.`
      : '') +
    (stage === 'plan' || stage === 'implement'
      ? ` RETURN CONTRACT (${stage}): status 'complete' when the artifact is status: complete; 'hard-stop' on a ` +
        `blocking ambiguity that is not a decision for the person.`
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

// An xs or s slice pays for no separate verify agent: its implement agent runs the verify
// procedure in the same session. The slug-wide review, with its refuters, stays the independent check.
export const SELF_VERIFY_SIZES = ['xs', 's']

// The self verify ends with an agent-end line of stage verify, as a verify agent does: a stop
// request "after verify" waits for that line.
export function selfVerifyEndClause(sliceArg) {
  return `\nWhen the self verify is done, before your own agent-end line, run: \`${lineCmd({ run: RUN_ID, event: 'agent-end', agent: `verify:${sliceArg}`, phase: 'Drive', stage: 'verify', slice: sliceArg })} ` +
    `--status <the status of the verify>\`.`
}

export function selfVerifyClause(sliceArg, idx, deferCmd) {
  return `\n\nSELF VERIFY (slice '${sliceArg}' is complexity xs or s, so no separate verify agent runs). After the ` +
    `test receipt, run the verify stage for slice '${sliceArg}' in this session: run ${wf(`${WF_CMD} brief "${projectRoot}" ${slug} verify ${sliceArg}`)}, then read ${referenceRoot}/verify.md IN FULL and follow it ` +
    `VERBATIM: the AC gate, the runtime checks with the evidence reuse of verify/_runtime-evidence.md, the deferral ` +
    `rules, and the verify record 06-verify-${sliceArg}.md. When the verify fails, fix the code as a new step, ` +
    `commit it, and verify again: at most 2 verify rounds.` + settledItemsClause(sliceArg) +
    (DELEGATE ? delegateAcceptClause(sliceArg, 'on your second verify round, in a delegate run', idx.reviewScope) : '') +
    reChallengeClause(idx.priorDeferrals, deferCmd) +
    sliceStatusClause(sliceArg) +
    `\nReturn the verify as \`verify\`: { status, artifactPath, terminal: { convergence, result, deferrals ` +
    `([{ac, reason, probe}]; [] if none), substantiveResidual, acceptedItems, failingItems (every item that still ` +
    `fails after the fix rounds, accepted or not; [] when none) }, residual, sliceWriteBack, hardStopReason, ` +
    `questions (status 'questions' only, in the shape of the question contract) }. The top-level fields stay the ` +
    `implement result.` + selfVerifyEndClause(sliceArg)
}

// SLICE-COMPLETE WRITE-BACK. Completed slices routinely left `03-slice.md`
// at `status: defined` and the index `progress` block stale, so the next run's
// orientation had to cross-check artifacts instead of trusting the index — and a
// later ship had to self-repair what the drive should have recorded. The
// mechanism belongs to the streamline plan's write-back work; what belongs HERE is
// that yolo's slice-complete step is a WRITER: the fix lands at drive time, when
// the fact is fresh, not two stages later when someone notices the drift.
//
// The verify agent does the mirror as its last step. Verify is the
// one writer of a roster `complete`, so the mirror is its own state, not another slice's.
// This agent runs only as the fallback, when no verify agent of the chain confirmed it.
export function sliceStatusClause(sliceArg) {
  return `\n\nLAST STEP — SLICE STATUS MIRROR (only for slice '${sliceArg}'). After you write the verify artifact, ` +
    `take <status>: complete when it records \`result: pass\`; deferred when it records \`result: partial\` and its ` +
    `only residue is open runtime-evidence deferrals. Then, when the roster does not hold it already, set it with ` +
    `${wf(`${REC('set')} 03-slice "slices[${sliceArg}].status=<status>"`)}. The roster is the one stored copy: that ` +
    `write brings the index, the slice record and the slice counts in step, so write none of them. Never change an entry that close set to \`skipped\`, another ` +
    `slice's entry, or \`current-stage\`, and never mark the WORKFLOW complete. For any other result, write nothing ` +
    `here. Return sliceWriteBack: { ok, wrote: [<the records you changed>], note } (ok: false with a note when you ` +
    `wrote nothing).`
}
