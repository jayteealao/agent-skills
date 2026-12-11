import { skillDirLineOf } from '../../../../lib/env-rules.mjs'
import { AGENT_SLOTS } from '../../../../lib/enums.mjs'

// The wf-dir: the one folder of this workflow, its drafts included. A linked project keeps it in
// the records clone: the staging step prints the folder of all workflows as recordsRoot.
const RECORDS_ROOT = typeof OPT.recordsRoot === 'string' && OPT.recordsRoot.trim()
  ? OPT.recordsRoot.trim().replace(/\\/g, '/').replace(/\/+$/, '')
  : `${projectRoot}/.ai/workflows`
const WF_DIR = `${RECORDS_ROOT}/${slug}`

// ---------------------------------------------------------------------------
// External Output Boundary — re-asserted to every fresh-context subagent.
// They do NOT inherit it from the dispatcher, so each stage prompt embeds it.
// The prompt also carries the wf-dir line: each `<wf-dir>/` path of a reference is in it.
// ---------------------------------------------------------------------------
const EOB =
  `wf-dir: ${WF_DIR}\n\n` +
  `EXTERNAL OUTPUT BOUNDARY: workflow artifact paths (<wf-dir>/…), stage names/numbers, ` +
  `slash-command names, sub-agent names, and control-file metadata are PRIVATE implementation context. They ` +
  `must NEVER appear in any external-facing output — commit messages, branch names, PR text, release notes, ` +
  `code comments, or docs. Translate to product language (user-visible change, rationale, affected areas, ` +
  `verification, risk) and leak-check before any commit or push.`

// ---------------------------------------------------------------------------
// DRIVER LIVENESS. The single hardest failure in the field was not a wrong
// decision, it was SILENCE: a slug-mode driver died ~17 min into a run, the
// harness task registry lost the task entirely ("Task not found"), and the user
// came back two hours later to nothing. A resuming session then asserted the dead
// driver was "still running" from the mere EXISTENCE of its trail — and the user
// made a stop/continue call on that fiction.
//
// The fix is a heartbeat with a real clock. This SCRIPT has neither filesystem
// access nor Date.now() (the Workflow runtime withholds both so runs stay
// resumable) — but its subagents have both. So the heartbeat rides the subagents:
// every dispatched agent appends one line when it starts and one when it ends, to
// a per-slug append-only journal. That gives any later reader two things nothing
// else provides: a real timestamp, and an observable CADENCE (the gaps between
// entries) to judge silence against. A driver between agents is a driver making
// progress. Silent for longer than its own longest gap, a driver whose newest entry
// is an agent-start is presumed dead; one whose newest entry is an agent-end stopped.
//
// Diagnostic, never a gate: a failed append never fails a stage.
// ---------------------------------------------------------------------------
const JOURNAL_PATH = `${WF_DIR}/.driver-journal.jsonl`
// The folder of the skill, the `<skill-dir>` of every reference. A stage agent did not load the
// skill, so a reference that says `node "<skill-dir>/scripts/wf.mjs"` gives it no folder, and an
// agent with no folder searched the whole disk for wf.mjs. Every agent() call of this script goes
// through spawnAgent, which puts SKILL_DIR_LINE first in the prompt: the line of lib/env-rules.mjs,
// with the rules of the environment.
const SKILL_DIR = String(referenceRoot).replace(/\\/g, '/').replace(/\/+$/, '').replace(/\/reference$/, '')
const SKILL_DIR_LINE = skillDirLineOf(SKILL_DIR)
// The deterministic workflow commands: brief, decide, step, progress, defer, findings.
const WF_CMD = `node "${SKILL_DIR}/scripts/wf.mjs"`
// --- wf calls: the same text in yolo.js and optimize.js (tests/unit/driver-wf-calls.test.mjs) ---
// The operations of wf (lib/ops/render.mjs opsTable), written into the staged copy of this script
// by scripts/stage-yolo-driver.mjs. On Claude a prompt shows each call of wf as the call of a tool
// of the wf MCP server, then its command line; with no table, or on Codex and pi, the command line.
const WF_OPS = null
const WF_TOOLS_LINE = 'The wf tools (wf_read, wf_run, wf_step, wf_decide, wf_wait, …) are loaded: make each call of wf as the tool call that is shown first. Run the CLI form only when a tool call fails because the server is down.'
/** The call of wf of a command line, as the tool call of the server, or null. Mirrors callOf of lib/ops/forms.mjs. */
function wfCall(cli) {
  if (HOST !== 'claude' || !WF_OPS) return null
  const m = /^node\s+"[^"]*[\\/](wf|campaign|orchestrate|optimize|goal|prototype|ideate-sources|design-boards)\.mjs"\s+([\s\S]*)$/.exec(String(cli).trim())
  if (!m) return null
  const argv = [...m[2].matchAll(/"((?:[^"\\]|\\.)*)"|(<[^<>\n]*>\S*|\S+)/g)].map((x) => (x[1] !== undefined ? x[1] : x[2]))
  const words = m[1] === 'wf' ? argv : [m[1], ...argv]
  let name = null
  for (let n = Math.min(4, words.length); n >= 1 && !name; n -= 1) if (WF_OPS[words.slice(0, n).join(' ')]) name = words.slice(0, n).join(' ')
  if (!name) return null
  const o = WF_OPS[name]
  const rest = words.slice(name.split(' ').length)
  const fields = {}
  const pos = []
  const dash = []
  for (let i = 0; i < rest.length; i += 1) {
    const a = rest[i]
    if (a === '--') { dash.push(...rest.slice(i + 1)); break }
    if (a.startsWith('--')) {
      const f = a.slice(2)
      if (o.b.includes(f)) fields[f] = true
      else { fields[f] = rest[i + 1]; i += 1 }
    } else pos.push(a)
  }
  const fill = (list, values) => {
    let spare = values.length - list.filter((p) => !p[1]).length
    for (let k = 0; k < list.length && values.length; k += 1) {
      const [pn, optional, variadic] = list[k]
      if (optional && spare <= 0) continue
      if (optional) spare -= 1
      const v = variadic ? values.splice(0, Math.max(1, values.length - list.slice(k + 1).filter((q) => !q[1]).length)) : [values.shift()]
      if (pn) fields[pn] = v.length === 1 ? v[0] : v
    }
  }
  fill(o.p.filter((p) => !p[3]), pos)
  fill(o.p.filter((p) => p[3]), dash)
  delete fields.root
  delete fields.json
  for (const [file, inline] of Object.entries(o.i || {})) if (fields[file] !== undefined) { delete fields[file]; fields[inline] = '<the content of that file, inline>' }
  const order = { slug: 0, slice: 1, stage: 2 }
  const sorted = Object.entries(fields).sort(([a], [b]) => (order[a] ?? 9) - (order[b] ?? 9))
  const body = (pairs) => `{ ${pairs.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(', ')} }`
  if (o.t === 'wf_read') {
    const slugPair = sorted.find(([k]) => k === 'slug')
    return `wf_read { ${slugPair ? `"slug": ${JSON.stringify(slugPair[1])}, ` : ''}"items": [${body([['op', name], ...sorted.filter(([k]) => k !== 'slug')])}] }`
  }
  return `${o.t} ${body([['op', name], ...sorted])}`
}
/** A call of wf in a prompt: `<tool call>` (CLI: `<line>`) on Claude, else `<line>`. */
const wf = (cli) => { const c = wfCall(cli); return c ? `\`${c}\` (CLI: \`${cli}\`)` : `\`${cli}\`` }
// --- end of wf calls ---
// The agents that run at once: the plan ahead, the verify behind, the review scouts and refuters
// and the issue investigations overlap, and the host refuses agents past its limit. Each agent
// takes a slot; a call with no free slot waits for one. The limit is AGENT_SLOTS (lib/enums.mjs), the
// wave size of every host, unless a caller passes args.agentSlots.
const RUN_SLOTS = Number.isInteger(OPT.agentSlots) && OPT.agentSlots > 0 ? OPT.agentSlots : AGENT_SLOTS
let agentsRunning = 0
const slotWaiters = []
const takeSlot = () => (agentsRunning < RUN_SLOTS ? (agentsRunning++, Promise.resolve()) : new Promise(r => slotWaiters.push(r)))
// A freed slot goes to the next call that waits, so the count stays the same.
const freeSlot = () => { const next = slotWaiters.shift(); if (next) next(); else agentsRunning-- }
// The driver writes the end of each agent that returned through the next agent it starts
// (AGENT_ENDS of prompts.mjs): the journal does not depend on the agent's own end line.
// Every agent is the default agent of the Workflow runtime: the driver passes no agentType and no
// tools, and that agent has no tool that starts a sub-agent. A stage agent therefore runs each
// sub-agent prompt of its reference itself (_subagents.md, "No sub-agent tool"), and the prompts
// that depend on it say so (SECOND_PASS_INLINE of stages.mjs).
const spawnAgent = async (prompt, opts) => {
  const label = opts && opts.label
  const start = label ? AGENT_ENDS.starts.get(label) : null
  if (start) AGENT_ENDS.starts.delete(label)
  await takeSlot()
  const catchUp = endsDueClause(AGENT_ENDS.due.splice(0))
  let res = null
  try {
    res = await agent(`${SKILL_DIR_LINE}${HOST === 'claude' && WF_OPS ? `\n${WF_TOOLS_LINE}` : ''}${catchUp}\n\n${prompt}`, opts)
    return res
  } finally {
    freeSlot()
    if (start) AGENT_ENDS.due.push(driverEndCmd(start, res))
  }
}
// Every git command of a prompt names the project root in quotes: a root may hold a space.
const GIT = `git -C "${projectRoot}"`
// The records of the workflow (_records.md): an agent reads them with `record get`, changes a field with
// `record set`, and writes a whole record as a draft that `record put` checks and writes.
const REC = (verb, rest) => `${WF_CMD} record ${verb} "${projectRoot}" ${slug}${rest ? ` ${rest}` : ''}`
const DRAFT_DIR = `${WF_DIR}/.draft`
