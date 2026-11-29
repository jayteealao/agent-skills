// runId is minted by orient (the first subagent — it has the clock this script
// lacks) and threaded into every later heartbeat so one run's entries are
// separable from a previous run's in the same file.
let RUN_ID = ''
let AGENT_SEQ = 0

// An agent appends a journal line with the `line` command of
// yolo-watch, never as text it builds by hand. The command writes the line through
// JSON.stringify and stamps `at`, so a Windows path always parses. The fields go as flags, not
// as one JSON argument: Windows PowerShell 5.1 strips the inner double quotes of an argument.
const WATCH = `${SKILL_DIR}/scripts/yolo-watch.mjs`
const lineFlags = (o) => Object.entries(o).map(([k, v]) => `--${k} "${String(v).replace(/"/g, '')}"`).join(' ')
// The command names the workflow, not a file, so the line reaches the journal wherever the records live.
const lineCmd = (o) => `node "${WATCH}" line "${projectRoot}" ${slug} ${lineFlags(o)}`
// The agent-end line says why the agent stopped.
const END_FLAGS = `--status <the status you return> --errors <the number of tool errors, rejected writes and schema ` +
  `retries you RECOVERED from, 0 if none>. When your status is not complete, add --reason "<one line: why you ` +
  `stopped>". When you hard-stop, add --hard-stop-reason "<the same line>". When you route back, add ` +
  `--route-back <the stage you route back to>`

// ---------------------------------------------------------------------------
// STOP AT THE NEXT BOUNDARY. The person says "stop
// after the current verify" in chat; the main session writes
// .ai/run/<slug>/.control.json through scripts/yolo-watch.mjs control. This
// script cannot read the file, so the agent that starts each stage reads it, fresh,
// by path, before it writes its start heartbeat. When the request holds, the agent does no work,
// the check command writes a 'stop-honoured' journal line, and the agent returns status 'stopped', and the driver ends cleanly with stoppedAt
// 'stop-request'. Only stage-boundary agents check:
// a stop never lands inside a verify fix round or between the review scouts.
// A stop request is a control signal, not steering: it says WHEN the driver ends,
// never HOW a stage works.
// ---------------------------------------------------------------------------
// The stop request is a run file of this machine, in the project, never in the records folder.
const CONTROL_PATH = `${projectRoot}/.ai/run/${slug}/.control.json`
const stopCheck = () => stopCheckClause(`node "${WATCH}" stop-check "${projectRoot}" ${slug}`)
