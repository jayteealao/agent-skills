import { CHECK_RUN_MINUTES } from '../../../../lib/enums.mjs'

// CONTROL-FILE OWNERSHIP. While a driver is live, that slug's
// 00-index.md and the global INDEX.md are DRIVER-OWNED. Two writers mutating them
// blind produced repeated "File has been modified since read" clusters — and once,
// a DEAD driver's last write ambushed a foreground read two hours later. The rule
// is the same in both directions: change an index field with `record set`, which merges in
// one step, and re-read INDEX.md immediately before an edit of it.
const CONTROL_FILE_RULE =
  `\n\nCONTROL-FILE DISCIPLINE. The index of this workflow (00-index.md) and ` +
  `${RECORDS_ROOT}/INDEX.md are shared control files that another session may also be editing. ` +
  `Change an index field with ${wf(`${REC('set')} index key=value ...`)} (a dotted key names one field of a map): it ` +
  `merges the change in one step, so it loses no field of another writer. Write a draft of the whole index only ` +
  `for a list change with text entries: get the index with ${wf(`${REC('get')} index`)} IMMEDIATELY before you write ` +
  `the draft ${DRAFT_DIR}/00-index.md, and run ${wf(`${REC('put')} 00-index.md`)} at once. ` +
  `Never edit ${RECORDS_ROOT}/INDEX.md: the scripts rebuild it. If a write of the index is rejected as ` +
  `modified-since-read, the other writer moved: get the index again, re-derive your change against the NEW ` +
  `content, and retry ONCE. Never force a stale write through.`



// CONTEXT AND COMMAND OUTPUT. A stage agent cannot see its own token count. Implement agents
// stopped with steps left because they guessed that the rest would not fit, and test and build
// logs filled most of their context. The host compacts a full conversation, and each step is
// already committed, so the agent never stops for context; logs go to files.
const LOG_DIR = `${projectRoot}/.ai/run/logs`
const CONTEXT_RULE =
  `\n\nCONTEXT. Never stop or hard-stop because you think your context is filling up. ` +
  `The host compacts your conversation when it is full, and you continue after it; each step you commit is ` +
  `kept. Stop only for the reasons that the stage reference gives. The one way to pass work on for a fresh ` +
  `context is the FRESH CONTEXT hand-over, when your prompt gives it.`
const OUTPUT_RULE =
  `\n\nCOMMAND OUTPUT. Keep build and test logs out of your context. Run a suite of the test profile with ` +
  `${wf(`${WF_CMD} profile run "${projectRoot}" <suite>`)} or ${wf(`${WF_CMD} receipt`)}: each writes the output to a log ` +
  `file and prints the result, the log path and, when the suite fails, the end of the log. Run any other ` +
  `build, test or check command with its output in a file of ${LOG_DIR} (\`<command> > <file> 2>&1\`), read ` +
  `its exit status, and search the file for the failures. Never print a whole log, and never let a long ` +
  `command write to your terminal. Read the stage files (the brief, the records, the plan) and the source ` +
  `files you change in full whenever you need them.`
const LONG_RULE =
  `\n\nLONG COMMANDS. Never start a command in the background with \`&\` or a background tool, and never end your ` +
  `turn to wait for one: the host takes your result when your turn ends, and the work that still runs is lost. ` +
  `A command that can take longer than ${CHECK_RUN_MINUTES} minutes, and a server or an emulator that you need while you work, ` +
  `is a job: start it with ${wf(`${WF_CMD} talk job "${projectRoot}" ${slug} --as <your name> --name <short-name> -- "<the command line>"`)}, then run ${wf(`${WF_CMD} talk wait "${projectRoot}" ${slug} --as <your name> --job <id>`)} ` +
  `again each time it prints "still waiting". The wait also returns for a message: act on it, then wait again. ` +
  `Start independent jobs at once, not one after another: a screen at any time, and a run whose result nothing open ` +
  `(a held question, an unmerged fix) can change. Keep working while they run, and wait for each when you need its result.`
const RESOURCE_RULE =
  `\n\nSHARED RESOURCES. Run ${wf(`${WF_CMD} talk resources "${projectRoot}" ${slug}`)} once before your first build or ` +
  `test command. When it names a resource that your command uses, hold it first with \`talk wait --claim ` +
  `<key>\`, and start the command as a job with \`--claim <key>\`. The hosts of the project are among its resources; ` +
  `wf knows none of its own. Never use a resource that another agent holds.`
const JOBS_RULE =
  `\n\nYour name is <stage>:<slice>; with no slice, <stage>:slug-wide. The forms of each command are in ` +
  `${referenceRoot}/_talk.md. Before you return, stop your own jobs (${wf(`${WF_CMD} talk jobs "${projectRoot}" ${slug} --stop --as <your name>`)}) and remove each scratch worktree that you made.`
const WORK_RULES = CONTEXT_RULE + OUTPUT_RULE + LONG_RULE + RESOURCE_RULE + JOBS_RULE

const STEER_CMD = `${WF_CMD} decide list "${projectRoot}" ${slug} --kind steer`
// The command of one slice gives the rules of the project, the steers in the scope of the slice
// and the notes that earlier stages left for it. The whole list of a long packet is too long to read.
const steerCmdOf = (slice) => (slice && slice !== 'slug-wide'
  ? `${WF_CMD} decide list "${projectRoot}" ${slug} --kind steer,note --slice ${slice} --rules`
  : `${STEER_CMD} --rules`)
// The campaign walk runs yolo on one packet slug at a time; yolo reads no campaign file.
const steer = steeringClause






// `class` IS REQUIRED ON EVERY RECORDED DECISION. The driver's headline
// guarantee to the user is "intent-bearing escapes: 0". That number is only worth
// the classification behind it, and in every run measured ~25% of recorded
// decisions came back with no class at all (11/43, 4/15, 5/10, 40/173) — silently
// defaulted to 'unclassified' and then folded into the reassuring zero. An
// unclassified decision is a GAP in the guarantee, not a third class.
//
// RECOVERED ERRORS ARE REPORTED, NOT SWALLOWED. One run's outcome said
// "0 errors" while 6 of 15 subagents had hit rejected writes and schema retries
// they recovered from. The script cannot see a subagent's tool history, so the
// subagent reports its own: honest self-accounting beats a confident zero.
const DECISION_CONTRACT =
  `\n\nDECISION RECORDING CONTRACT.\n` +
  `- EVERY decision you record carries a \`class\` stamp per ${referenceRoot}/_decision-classes.md. There are ` +
  `exactly two values: \`implementation-detail\` (yours to settle autonomously) and \`intent-bearing\` (never ` +
  `yours — it is a question, per the question contract). Omitting the stamp is not a neutral act: it silently ` +
  `weakens the run's "intent-bearing escapes: 0" report into a number nobody can trust. When a decision is ` +
  `hard to classify and it can be undone inside this packet (no push, no deleted data, no change to a contract ` +
  `line that a later packet reads), settle it by your recommended option, stamp it \`implementation-detail\` with ` +
  `contested: true, and continue: the hand-back lists it. Only a doubtful decision that cannot be undone inside ` +
  `the packet is \`intent-bearing\` and a question.\n` +
  `- Return each decision as an object carrying at least { class, decision } and, where it resolves a specific ` +
  `acceptance criterion, { ac, classification } naming what you concluded that AC is (e.g. ` +
  `classification: 'build-capability' vs 'runtime-evidence'). The run report treats YOUR recorded ` +
  `classification as canonical — it will not re-derive a different one behind your back.\n` +
  `- Report \`errors\`: [{ what, recovered }] for every tool error, rejected write, or schema retry you hit ` +
  `and recovered from this stage (empty list if none). A recovered error is not a failure and will not stop ` +
  `the run. The run report counts them.`
// The context of the stage contract (lib/stage-contract.mjs): the commands, the paths and the mode of this run.
const CONTRACT = { wfCmd: WF_CMD, projectRoot, slug, referenceRoot, delegate: DELEGATE, wf }
