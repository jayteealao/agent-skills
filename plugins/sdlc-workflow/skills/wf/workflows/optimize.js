export const meta = {
  name: 'wf-optimize',
  description: 'The driver of /wf loop optimize. It runs the metric loop of one optimize slug: each trial is a fresh proposer that reads only the digest of its trunk or branch, a fresh editor, and a bookkeeping agent that runs optimize.mjs trial. optimize.mjs owns every git write, measurement and keep or revert; this script only sequences agents. Branch rounds open on the fixed schedule and on a plateau; in a round, every branch proposes and edits in its own worktree at the same time, and the trials measure one at a time. Never pushes, never opens a PR.',
  phases: [
    { title: 'Orient', detail: 'the status of the loop and the agent ceiling' },
    { title: 'Loop', detail: 'trials on the trunk and on the branches of each round; round-open, round-close, the merge step and checkpoints when optimize.mjs names them' },
    { title: 'Finish', detail: 'one commit for each kept change on the slug branch, when the kept value reached the target' },
  ],
}

// ===========================================================================
// /wf loop optimize — the Workflow driver.
//
// The script has no file access, no clock and no Node API. Every command is an agent.
// `optimize.mjs status` decides the next action: a trial on the trunk or on the
// branch whose turn it is, round-open, round-close, checkpoint, or a stop. The control
// file (.control.json) is read by `status`, so a stop request or a usage pause ends the
// loop at the next boundary. The branch rounds follow arXiv 2610.07447 (fork-and-flush):
// a branch proposer is a fresh agent that reads the flushed digest of its own branch.
// ===========================================================================

let OPT = args
if (typeof OPT === 'string') { try { OPT = JSON.parse(OPT) } catch { OPT = null } }
if (!OPT || typeof OPT !== 'object') {
  return { ok: false, stopped: true, reason: 'optimize requires { projectRoot, referenceRoot, slug } as a JSON object.' }
}
const { projectRoot, referenceRoot, slug } = OPT
for (const [k, v] of Object.entries({ projectRoot, referenceRoot, slug })) {
  if (!v || typeof v !== 'string' || !v.trim()) return { ok: false, stopped: true, reason: `optimize: required arg '${k}' is missing.` }
}
// The reference root is the absolute path of <skill-dir>/reference: every prompt and script path is built from it.
if (!/^([A-Za-z]:)?[\\/]/.test(referenceRoot) || !/[\\/]reference[\\/]*$/.test(referenceRoot)) {
  return { ok: false, stopped: true, reason: `optimize: referenceRoot '${referenceRoot}' is not the absolute path of <skill-dir>/reference. Pass the reference folder of the skill, as the skill-dir line names it.` }
}

// The proposer runs on Opus; the editor and the bookkeeping on Sonnet (the A/B result of 2026-10-16). No haiku.
// The `opus` and `sonnet` keys of the `models` block of .ai/sdlc-config.json (args.models, from the
// stager) name another model for a tier; a key that names a tier alias keeps that tier's default.
const MODELS = OPT.models && typeof OPT.models === 'object' && !Array.isArray(OPT.models) ? OPT.models : {}
const TIER_IDS = { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5', haiku: 'claude-haiku-5-5' }
const tierModel = (name) => {
  const m = typeof MODELS[name] === 'string' ? MODELS[name].trim() : ''
  return !m ? TIER_IDS[name] : (TIER_IDS[m] || m)
}
const SONNET = { model: tierModel('sonnet'), effort: 'high' }
const OPUS = { model: tierModel('opus'), effort: 'medium' }

// The folder of the skill, the `<skill-dir>` of every reference. An agent of this run did not
// load the skill, so every prompt names the folder (call() puts SKILL_DIR_LINE first). The text is
// skillDirLine of lib/skill-dir.mjs; tests/unit/skill-dir.test.mjs holds them together.
const SKILL_DIR = String(referenceRoot).replace(/\\/g, '/').replace(/\/+$/, '').replace(/\/reference$/, '')
// The rules of the environment: ENV_RULES of lib/skill-dir.mjs (lint:drift compares the copies).
const ENV_RULES = 'ENV: search with `fd` and `rg`, never `find` or `grep` (a hook blocks them). Never `sleep`: wait with `wf_wait`, or run a long command as a job (`talk job`). Make each wf call with the wf tools; the shell form is the fallback. `update_plan` and `TodoWrite` belong to the main session. Start no more sub-agents at a time than your brief allows (6 when it names no number).'
const SKILL_DIR_LINE = `skill-dir: ${SKILL_DIR}\n` +
  `Each \`<skill-dir>\` in a file you read is this folder, and each \`wf.mjs\` command runs as \`node "${SKILL_DIR}/scripts/wf.mjs" …\`. ` +
  'Never search the disk for wf.mjs, a script or the plugin folder.' + `\n${ENV_RULES}`
const SCRIPT = `${SKILL_DIR}/scripts/optimize.mjs`
const DECIDE = `node "${SKILL_DIR}/scripts/wf.mjs" decide`
const TALK = `node "${SKILL_DIR}/scripts/wf.mjs" talk`
// The host of the run: optimize runs on Claude unless the caller names another.
const HOST = ['claude', 'pi', 'codex'].includes(OPT.host) ? OPT.host : 'claude'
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
// The default budget of lib/optimize.mjs DEFAULT_SPEC (trials; rounds = the branch rounds plus
// max-extra; branches): lint:drift compares the copies.
const DEFAULT_TRIALS = 60
const DEFAULT_ROUNDS = 5
const DEFAULT_BRANCHES = 4
const HYP_DIR = `${projectRoot}/.scratch/optimize/${slug}`
const RUN = OPT.runId || `${slug}-optimize`
const cmd = (sub, rest = '') => `node "${SCRIPT}" ${sub} "${projectRoot}" ${slug}${rest ? ` ${rest}` : ''}`

const EOB =
  `EXTERNAL OUTPUT BOUNDARY (MANDATORY): workflow artifact paths (.ai/workflows/…), stage names, slash-command ` +
  `names, sub-agent names, and the optimize bookkeeping are PRIVATE implementation context. They must NEVER appear ` +
  `in code, code comments, commit messages, or docs. Write product language only.`

let SEQ = 0
// Every journal line goes out through the `line` command of
// yolo-watch, which writes it with JSON.stringify and stamps `at`.
const WATCH = `${SKILL_DIR}/scripts/yolo-watch.mjs`
// The fields go as flags, not as one JSON argument: Windows PowerShell 5.1 strips the inner
// double quotes of an argument.
const lineFlags = (o) => Object.entries(o).map(([k, v]) => `--${k} "${String(v).replace(/"/g, '')}"`).join(' ')
// The command names the workflow, not a file, so the line reaches the journal wherever the records live.
const lineCmd = (o) => `node "${WATCH}" line "${projectRoot}" ${slug} ${lineFlags(o)}`
function heartbeat(label, phaseName) {
  const seq = ++SEQ
  const start = { run: RUN, seq, event: 'agent-start', agent: label, phase: phaseName, stage: 'optimize', driver: 'optimize' }
  return `\n\nDRIVER HEARTBEAT (do this FIRST and LAST). Append each line to the journal of the workflow with the command below, never ` +
    `by hand: before any other work, run \`${lineCmd(start)}\`; immediately before you return, run ` +
    `\`${lineCmd({ ...start, event: 'agent-end' })} --status <your status> --errors <the errors you ` +
    `recovered from>\`, adding --reason "<one line: why you stopped>" when your status is not complete. A failed ` +
    `append never changes what you do.`
}

const steering = `\n\nSTANDING STEERING. The person keeps standing instructions for this workflow in its decision store. Run ` +
  `${wf(`${DECIDE} list "${projectRoot}" ${slug} --kind steer --rules`)} NOW, and keep your work inside the entries it prints: the rules of the project and the steers of this workflow. An entry never widens ` +
  `allowed-paths and never permits an edit of an off-limits path.`

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------
const BOOK_SCHEMA = {
  type: 'object', required: ['ok', 'result'],
  properties: { ok: { type: 'boolean' }, result: { type: 'object' }, error: { type: 'string' } },
}
const PROPOSE_SCHEMA = {
  type: 'object', required: ['hypotheses'],
  properties: {
    hypotheses: {
      type: 'array',
      items: { type: 'object', required: ['text', 'expected', 'plan'], properties: { text: { type: 'string' }, expected: { type: 'string' }, plan: { type: 'string' }, idea: { type: 'string' }, target: { type: 'string' }, family: { type: 'string' }, again: { type: 'string' } } },
    },
    prepared: { type: 'boolean' },
    lane: { type: 'string' },
    worktree: { type: 'string' },
  },
}
const EDIT_SCHEMA = {
  type: 'object', required: ['ok', 'changed'],
  properties: { ok: { type: 'boolean' }, changed: { type: 'array', items: { type: 'string' } }, note: { type: 'string' } },
}

// ---------------------------------------------------------------------------
// The agent count and the ceiling: 3 agents per trial × budget.trials,
// plus 2 per branch round, plus 10.
// ---------------------------------------------------------------------------
let AGENTS = 0
const CEILING_ARG = Number(OPT.agentCeiling) || 0
let CEILING = CEILING_ARG
const events = []
async function call(prompt, opts) {
  AGENTS++
  return await agent(`${SKILL_DIR_LINE}${HOST === 'claude' && WF_OPS ? `\n${WF_TOOLS_LINE}` : ''}\n\n${prompt}`, opts)
}

/** The result of an agent that returns { ok, result }; without one, a failure that names the label. */
const unwrap = (res, label) => res && res.result ? res.result : { ok: false, error: (res && res.error) || `${label}: no result` }

/** A bookkeeping agent: runs one optimize.mjs command and changes nothing else. */
async function book(sub, rest, label, phaseName, pre = '', line = null) {
  const res = await call(
    `BOOKKEEPING for the optimize loop of '${slug}'. ${pre}Run exactly this command and nothing else:\n` +
    `  ${line || cmd(sub, rest)}\n` +
    `Return { ok, result } where result is the JSON object that the command printed on stdout, parsed, every field ` +
    `as printed. When the command exits non-zero it still prints JSON: return it as result with ok false. Do not ` +
    `edit any other file, do not run git, and do not try to repair a failure. The command can run longer than ` +
    `one shell call allows. When your shell tool cannot wait for it, do not run it in the background: start it ` +
    `with ${wf(`${TALK} job "${projectRoot}" ${slug} --as optimize:${slug} --name ${label.replace(/[^A-Za-z0-9_.-]+/g, '-')} -- "<the command>"`)}, ` +
    `wait with ${wf(`${TALK} wait "${projectRoot}" ${slug} --as optimize:${slug} --job <id>`)} (run it again at ` +
    `"still waiting"), and read the JSON from the output file that the job names.` + heartbeat(label, phaseName),
    { schema: BOOK_SCHEMA, label, phase: phaseName, ...SONNET, effort: 'low' }
  )
  return unwrap(res, label)
}

// The hypothesis of the trial in flight on each lane: the editor writes it before its edit, so a
// resume can measure an edit that waited through a stop; the bookkeeping writes it again.
const laneTag = (lane) => { const m = /--(r\d+b\d+)$/.exec(String(lane || '')); return m ? m[1] : 'trunk' }
const laneFile = (lane) => `${HYP_DIR}/${laneTag(lane)}.txt`
const isBranchLane = (lane) => /--r\d+b\d+$/.test(String(lane || ''))

function proposePrompt(n, width, on = null) {
  return `PROPOSER for trial ${n} of the optimize loop of '${slug}'. You write ${width === 1 ? 'one hypothesis' : `${width} different hypotheses`}; ` +
    `you edit nothing.\n` +
    `1. Run \`${cmd('propose-context', on ? `--on ${on}` : '')}\`. Its "digest" is everything you may know about the run: the objective, the ` +
    `spec prose, the metric and its direction, the best value and the number to beat (threshold), allowed-paths, ` +
    `off-limits, the trials of your own trunk or branch, and the hypotheses that failed there. It also names ` +
    `the worktree of your lane and its branch ("worktree" and "branch"). When "prepared" is not null, the worktree ` +
    `already holds an edit from before a stop: read nothing more and return { hypotheses: [], prepared: true, lane, worktree }.\n` +
    `2. Read the code in the worktree that the metric exercises. Read only inside the worktree.\n` +
    `   TIME: you have digest.proposeMinutes minutes. Run \`date\` when you start. When the time is up, stop the research ` +
    `and return your best hypothesis. At twice that time, probe-open and probe refuse with "overtime": true: then ` +
    `return your best hypothesis at once.\n` +
    `   MEASURE ONLY WITH A PROBE. Another trial can be measuring on this machine, and a build, a test or a benchmark ` +
    `corrupts its numbers. So never build, test, format or run the project in the lane worktree, and never copy the ` +
    `worktree to another folder. To build, profile or time something:\n` +
    `   a. Run \`${cmd('probe-open', `--on ${on || 'trunk'}`)}\`. It prints the path of a probe worktree at the best ` +
    `code of your lane. You may edit that worktree freely, for example to add timer counters.\n` +
    `   b. Run each build or benchmark as \`${cmd('probe', `--on ${on || 'trunk'} --label "<what>" --cmd "<command>"`)}\`. The ` +
    `probe waits for the measure lock, runs the command in the probe worktree, and prints its output.\n` +
    `3. Do NOT read the optimize folder of the workflow, the results ledger, or the git history of other branches. ` +
    `When digest.flushed is true, you are a branch of a branch round: work out the intent of the code from the ` +
    `code itself. That fresh start is the purpose of the round.\n` +
    `   SEED: when digest.seed is not null, it names the part of the profile where your branch starts. Start there.\n` +
    `   PROFILE: when digest.profile is not null, start from it. Each entry gives the share of the work, and maxGain, ` +
    `the gain if that cost went to zero. An entry with alone: false cannot pass the threshold by itself: do not ` +
    `propose a change to it alone.\n` +
    `   IDEAS: digest.ideas lists the idea of every trial of every lane: its target, status and pooled gain. Do not ` +
    `repeat a target that failed, or that another lane claims now.\n` +
    `   RESULTS: when digest.results is may-change, a hypothesis may change how the system behaves, as long as the ` +
    `guard still holds; say in its text whether it means to change results. A change that alters results needs the ` +
    `full threshold, and the person accepts it at finish. When digest.results is unchanged, every result stays unchanged: the guard proves it.\n` +
    `4. Write each hypothesis: text (what to change and why, in one or two sentences), expected (the expected gain, ` +
    `in the metric's unit), and plan (the exact files and the change, for the editor). Every file must be inside ` +
    `allowed-paths and outside off-limits. Never propose a change to the metric command, the guard, the holdout, ` +
    `or their fixtures, and never special-case the inputs that the metric measures: a gain that only the metric ` +
    `sees is worthless. Prefer a simpler change at equal gain.\n` +
    `5. Give each hypothesis its target (the function or profile entry that the change targets) and its family (a few ` +
    `words, for example memoize); when the target was tried and you have a new reason to try it again, give the reason as again. ` +
    `A lane holds one claim, so CLAIM only your first hypothesis, the one that runs now: run \`${cmd('idea-claim', `--on ${on || 'trunk'} --target "<target>" --family "<family>"`)}\`, ` +
    `with --again "<the reason>" when you have one. When it refuses, choose another target. Put the id that it prints ` +
    `(idea.id) in that hypothesis as idea. Do not claim the others: the loop claims each one just before its trial.\n` +
    `Return { hypotheses, lane, worktree } with lane and worktree copied from the digest.` + steering + heartbeat(`propose:${n}`, 'Loop')
}

function editPrompt(n, h, lane) {
  return `EDITOR for trial ${n} of the optimize loop of '${slug}', on ${lane}. The optimize worktree is ` +
    `${h.worktree || 'the "worktree" that propose-context prints'}; it has ${lane} checked out. Make this change ` +
    `there, and only this change:\n  hypothesis: ${JSON.stringify(h.text)}\n  plan: ${JSON.stringify(h.plan)}\n` +
    `First write the hypothesis text above to the file ${laneFile(lane)} with the file-write tool (create the folder ` +
    `when absent). That file is the one file outside the worktree that you write.\n` +
    `Rules: edit files only inside the worktree; never edit an off-limits path or the metric, guard or holdout ` +
    `files; do not commit, do not reset. Do not build, compile, test, format, or run the metric or any other command ` +
    `of the project: another trial can be measuring on this machine, and a build corrupts its numbers. optimize.mjs ` +
    `formats, commits, checks, measures, and keeps or reverts the change. When the plan cannot be done inside ` +
    `allowed-paths, change nothing and return ok false with the reason in note.\n` + EOB +
    `\nReturn { ok, changed, note } with changed listing the paths you edited, relative to the worktree.` + steering + heartbeat(`edit:${n}`, 'Loop')
}

const trialPre = (lane, h) => `First write the text ${JSON.stringify(h.text)} to the file ${laneFile(lane)} with the file-write tool (create the folder when absent). Then `

// The proposer's text goes into a shell command in single quotes, where `$` and backticks do not
// expand in bash or PowerShell. A `'` in the text becomes a typographic apostrophe.
const shellText = (s) => `'${String(s).replace(/'/g, '’')}'`

/**
 * The next queued trunk hypothesis, with its claim taken now. A lane holds one claim, and it takes
 * the claim just before each queued trial, after the trial before it settled its own idea. A refused
 * claim drops that hypothesis, and the next one is tried; a hypothesis with no target runs with no idea.
 */
async function claimQueued(n, lane, queue) {
  while (queue.length) {
    const q = queue.shift()
    if (!q.target) return q
    const rest = `--on ${lane} --target ${shellText(q.target)}${q.family ? ` --family ${shellText(q.family)}` : ''}${q.again ? ` --again ${shellText(q.again)}` : ''}`
    const c = await book('idea-claim', rest, `claim:${n}`, 'Loop')
    if (c && c.ok !== false && c.idea && c.idea.id) return { ...q, idea: c.idea.id }
    log(`trial ${n}: the claim of the queued hypothesis on ${q.target} was refused (${(c && c.error) || 'no answer'}); the next one is tried`)
  }
  return null
}

/** One trial: the bookkeeping agent writes the hypothesis file and runs `trial`. `on` names the lane in a round with branch worktrees. */
async function runTrial(n, h, lane, on) {
  const rest = `h${n}${on ? ` --on ${on}` : ''} --hypothesis-file "${laneFile(lane)}"${h.expected ? ` --expected ${shellText(h.expected)}` : ''}${h.idea ? ` --idea ${h.idea}` : ''}${h.apply ? ' --apply' : ''}`
  return await book('trial', rest, `trial:${n}`, 'Loop', h.prepared ? '' : trialPre(lane, h))
}

/** The consider step after a round: one agent decides which other kept branches to merge into the trunk. */
function considerPrompt(mg) {
  const open = (mg.candidates || []).filter(c => !c.conflict)
  const shown = open.filter(c => c.kind !== 'port').map(c => ({ name: c.name, short: `b${c.k}`, commit: c.commit, gain: c.gain, hypotheses: c.hypotheses, paths: c.paths, sharedWithWinner: c.shared }))
  const ports = open.filter(c => c.kind === 'port').map(c => ({ name: c.name, branch: c.branch, gain: c.gain, hypothesis: c.hypothesis, paths: c.paths, diff: c.patchFile, targets: c.targets || [], ledger: c.ledger || [] }))
  const bundles = open.filter(c => c.kind === 'bundle').map(c => ({ name: c.name, branch: c.branch, trials: c.trials, gains: c.gains, hypotheses: c.hypotheses, paths: c.paths, diffs: c.patchFiles, targets: c.targets || [], ledger: c.ledger || [] }))
  return `MERGE CONSIDER for round ${mg.round} of the optimize loop of '${slug}'. The round chose its winner, and the trunk ` +
    `now holds the winner's code. These other branches kept a gain over the round base, and each one merges cleanly onto the trunk:\n` +
    `${JSON.stringify(shown, null, 2)}\n` +
    (ports.length ? `These kept trials of the other branches are ports: their saved diff is applied again on the trunk code. ` +
      `Use a port when its branch as a whole is not worth a merge, but this one change is:\n${JSON.stringify(ports, null, 2)}\n` : '') +
    (bundles.length ? `This bundle holds near misses of the winner: trials of the winning branch that gained, but less than the keep ` +
      `threshold. They were measured on the code that the trunk now holds, their diffs touch different files, and they apply together. ` +
      `Near the noise floor one result says little, and together they can pass. Try it first, unless two of its changes remove the same cost:\n` +
      `${JSON.stringify(bundles, null, 2)}\n` : '') +
    `Each port and bundle names its targets and the ideas of the shared ledger on those targets, with the lane of each trial and its ` +
    `status. Skip a port whose target already has a kept or marginal idea on the winner or the trunk, unless its mechanism differs: ` +
    `it repeats a change that the trunk holds or tried.\n` +
    `For each candidate, decide try or skip:\n` +
    `1. Read its diff against the round base: \`git -C "${mg.worktree || '<the trunk worktree>'}" diff ${mg.from || '<round base>'} <commit>\`. Read the winner's ` +
    `change in the trunk worktree too. For a port or a bundle, read the files that its diffs name. Read nothing else: not the rest of the optimize folder, not the ledger.\n` +
    `2. Skip a candidate whose change removes the same cost as the winner's change: the gains do not add, and the ` +
    `measurement only confirms that. Try a candidate whose change is independent of the winner's. Do not try a branch and a port of the same branch.\n` +
    `3. Put the tries in order, the largest expected added gain first. Each try is measured as one trial against the budget.\n` +
    `Then run exactly one command, with every candidate in --try or in one --skip:\n` +
    `  ${cmd('merge-consider', '--try <n1,b2,t7> --skip "<b3>:<one-line reason>"')}\n` +
    `(leave out --try when you skip all; repeat --skip for each skipped branch). Return { ok, result } where result is the ` +
    `JSON object that the command printed, parsed. When the command exits non-zero it still prints JSON: return it as ` +
    `result with ok false. Do not edit any file and do not run any other git command than the diffs.` + heartbeat(`merge-consider:${mg.round}`, 'Loop')
}

/** The hypothesis of a port or a bundle: the kept diffs, made again on the current trunk code. */
function reuseHypothesis(next, worktree) {
  const po = next.portOf || null
  const items = next.port
    ? (po && po.kind === 'bundle'
      ? po.trials.map((t, k) => ({ text: (po.hypotheses || [])[k] || `trial ${t}`, patches: [(po.patches || [])[k]].filter(Boolean) }))
      : [{ text: (po && po.hypothesis) || `trial ${next.port}`, patches: po ? [po.patch] : [] }])
    : (next.bundleOf || []).map(b => ({ text: (b.hypotheses || []).filter(Boolean).slice(-1)[0] || `${b.target}: ${b.family}`, patches: (b.patches || []).slice(-1) }))
  const text = next.port
    ? (po && po.kind === 'bundle'
      ? `Near misses ${po.trials.map(t => `t${t}`).join(', ')} of ${po.branch}, together: ${items.map(i => i.text).join(' | ')}`
      : `Port of trial ${po ? po.trial : next.port} of ${po ? po.branch : 'a branch'}: ${items[0].text}`)
    : `Bundle of ${(next.bundle || []).join(', ')}: ${items.map(i => i.text).join(' | ')}`
  const plan = `Make the change of each diff below again in the current code. The code may have moved since the diff was made: ` +
    `where a diff does not apply as it is, make the same change by hand. Read each diff file; do not edit it.\n` +
    items.map((i, k) => `${k + 1}. ${i.text}\n   diff: ${i.patches.join(', ') || 'none'}`).join('\n')
  return { text, expected: String(next.port ? (next.portOf && next.portOf.gain) || '' : ''), plan, worktree: worktree || '' }
}

/** The profiler: it measures where the work of the metric goes on the trunk best, with probes only. */
function profilerPrompt(st) {
  const metric = (st.metric && st.metric.command) || 'the metric command of the spec'
  const patch = st.profile && st.profile.patch
  return `PROFILER for the optimize loop of '${slug}'. You measure where the work of the metric goes, on the best code ` +
    `of the trunk. Every proposer reads your profile, so it must be measured, not guessed. You change no file of a lane.\n` +
    `1. Run \`${cmd('probe-open', '--on trunk')}\`. It prints the path of the probe worktree of the trunk. Work only there.\n` +
    (patch ? `2. Apply the counters of the last profile: \`git -C "<the probe worktree>" apply "${patch}"\`. When the patch does not ` +
      `apply, add the counters again by hand.\n` : `2. Read the code that the metric command runs: ${metric}\n`) +
    `3. Add timer counters, and call counters where they help, around the main parts of that code: the top-level ` +
    `steps and the largest functions under them. Print, at the end of the run, one JSON line for each part: ` +
    `{"name": "<function or part>", "share": <its part of the total time, 0 to 1>, "calls": <calls for each unit of the metric>, "where": "<file:first-last line>"}.\n` +
    `4. Build and run only with probes: \`${cmd('probe', '--on trunk --label "profile" --cmd "<command>"')}\`. Never build or ` +
    `run anything outside a probe: another command can be measuring on this machine.\n` +
    `5. Write the entries, at least the 10 largest, as one JSON array to ${HYP_DIR}/profile.json with the file-write tool. ` +
    `The shares need not add up to 1.\n` +
    `6. Run \`${cmd('profile-record', `--file "${HYP_DIR}/profile.json"`)}\`. When you cannot make a profile in 30 minutes, run ` +
    `\`${cmd('profile-record', '--skip "<the reason>"')}\` instead.\n` +
    `Return { ok, result } where result is the JSON object that profile-record printed, parsed. When it exits non-zero it ` +
    `still prints JSON: return it as result with ok false.` + EOB + heartbeat('profile', 'Loop')
}

/**
 * The proposer of trial n. It returns { prepared: true } when the worktree already holds an edit
 * from before a stop, { error } when it wrote no hypothesis, or { hs }, each hypothesis with the worktree.
 */
async function propose(n, w, on) {
  const p = await call(proposePrompt(n, w, on), { schema: PROPOSE_SCHEMA, label: `propose:${n}`, phase: 'Loop', ...OPUS })
  if (p && p.prepared) return { prepared: true }
  const hs = (p && Array.isArray(p.hypotheses) ? p.hypotheses : []).filter(x => x && x.text)
  if (!hs.length) return { error: `the proposer of trial ${n} returned no hypothesis` }
  for (const x of hs) x.worktree = (p && p.worktree) || ''
  return { hs }
}

/** The editor of trial n. An edit that changed nothing is logged; the trial records it as rejected. */
async function edit(n, h, lane) {
  const e = await call(editPrompt(n, h, lane), { schema: EDIT_SCHEMA, label: `edit:${n}`, phase: 'Loop', ...SONNET })
  if (!e || e.ok !== true) log(`edit:${n} changed nothing (${(e && e.note) || 'no answer'}); the trial records it as rejected`)
  return e
}

/** The proposer and the editor of one branch trial. They change no file that a measurement reads. */
async function prepare(lane, n) {
  const p = await propose(n, 1, lane)
  if (p.prepared) return { lane, n, h: { text: '', prepared: true } }
  if (p.error) return { lane, n, error: p.error }
  const h = p.hs[0]
  await edit(n, h, lane)
  return { lane, n, h }
}

// ---------------------------------------------------------------------------
// The loop
// ---------------------------------------------------------------------------
phase('Orient')
let st = await book('status', '', 'status', 'Orient')
if (!st || st.ok === false) return { ok: false, stopped: true, slug, reason: `status failed: ${(st && st.error) || 'no result'}`, agentsUsed: AGENTS }
if (!CEILING_ARG) {
  // One launch covers at most 60 trials. A run with more trials, or with no trial count, stops at the
  // ceiling with stoppedAt 'agent-ceiling', and the session launches the driver again.
  const trials = Math.min(DEFAULT_TRIALS, Number(st.budget && st.budget.trials) || DEFAULT_TRIALS)
  const rounds = Number(st.budget && st.budget.roundsMax) || DEFAULT_ROUNDS
  // The merge step adds one consider agent and at most branches - 1 merge trials for each round.
  const branches = Number(st.budget && st.budget.branches) || DEFAULT_BRANCHES
  // A profile before the first trial and before each round adds one profiler agent and one status agent each.
  // A prune adds one bookkeeping agent and one status agent; at most 2 for each round are counted.
  CEILING = 3 * trials + 2 * rounds + 10 + branches * rounds + 2 * (rounds + 1) + 4 * rounds
}
const width = Math.max(1, Number(st.budget && st.budget.width) || 1)
log(`optimize '${slug}': ${st.state}, next ${(st.next && st.next.action) || 'none'}; agent ceiling ${CEILING}`)

phase('Loop')
let stoppedAt = null
let reason = null
const queue = []
// The trial ids continue from the ledger, so a resumed run does not reuse them.
let SEQ_T = Number(st.counters && st.counters.trials) || 0
// A round whose branches have their own worktrees overlaps the work that is not a measurement:
// every ready branch proposes and edits at the same time, and the trials measure one at a time.
const inflight = new Map()
const prepared = []
const drain = async () => { if (inflight.size) await Promise.all([...inflight.values()]) }
while (st && st.state === 'running') {
  const next = st.next || {}
  if (AGENTS + 3 > CEILING) { stoppedAt = 'agent-ceiling'; reason = `${AGENTS} of the ceiling of ${CEILING} agents are used: start the driver again, and the loop continues from state.json`; break }
  const overlap = next.action === 'trial' && Array.isArray(next.ready) && next.ready.length > 0 && isBranchLane(next.on)
  if (!overlap) {
    // A boundary waits for the editors in flight. round-close discards an edit that was not measured.
    await drain()
    prepared.length = 0
  }
  if (['round-open', 'round-close', 'checkpoint', 'merge-trial', 'merge-close', 'prune'].includes(next.action)) {
    queue.length = 0
    const isMerge = next.action === 'merge-trial'
    // status prints the exact command of a boundary action in next.command; the line built here is the fallback.
    const r = await book(next.action, isMerge ? `--branch ${next.branch}` : '', isMerge ? `merge:${laneTag(next.branch)}` : next.action, 'Loop', '', typeof next.command === 'string' ? next.command : null)
    events.push({ event: next.action, ok: r.ok !== false, why: next.why || '', winner: r.winner || null, ...(isMerge ? { branch: next.branch, verdict: r.verdict, median: r.median ?? null } : {}) })
    if (r.ok === false) { stoppedAt = 'bookkeeping'; reason = `${next.action}: ${r.error || 'failed'}`; break }
    log(isMerge
      ? `merge of ${next.branch}: ${r.verdict}${r.median !== null && r.median !== undefined ? ` (${r.median})` : ''}${r.reason ? ` — ${r.reason}` : ''}`
      : `${next.action}: ${next.why || ''}${r.winner ? ` → winner ${typeof r.winner === 'string' ? r.winner : r.winner.name}` : ''}`)
    st = r.state ? r : await book('status', '', 'status', 'Loop')
    continue
  }
  if (next.action === 'profile') {
    queue.length = 0
    if (!st.profile) st = await book('status', '', 'status', 'Loop')
    const agentMode = st.profile && st.profile.mode === 'agent'
    let r
    if (agentMode) {
      r = unwrap(await call(profilerPrompt(st), { schema: BOOK_SCHEMA, label: 'profile', phase: 'Loop', ...OPUS }), 'profile')
    } else r = await book('profile', '', 'profile', 'Loop')
    events.push({ event: 'profile', ok: r.ok !== false, entries: r.entries ?? 0, skipped: !!r.skipped })
    if (r.ok === false) { stoppedAt = 'bookkeeping'; reason = `profile: ${r.error || 'failed'}`; break }
    log(r.skipped ? 'profile: skipped' : `profile: ${r.entries ?? '?'} entries`)
    st = r.state ? r : await book('status', '', 'status', 'Loop')
    continue
  }
  if (next.action === 'merge-consider') {
    queue.length = 0
    if (!st.merge) st = await book('status', '', 'status', 'Loop')
    const mg = st.merge || { round: '?', candidates: [] }
    const res = unwrap(await call(considerPrompt(mg), { schema: BOOK_SCHEMA, label: `merge-consider:${mg.round}`, phase: 'Loop', ...OPUS }), 'merge-consider')
    events.push({ event: 'merge-consider', ok: res.ok !== false, try: res.try || [] })
    if (res.ok === false) { stoppedAt = 'bookkeeping'; reason = `merge-consider: ${res.error || 'failed'}`; break }
    log(`merge-consider: round ${mg.round}, try ${(res.try || []).join(', ') || 'none'}`)
    st = res.state ? res : await book('status', '', 'status', 'Loop')
    continue
  }
  if (next.action !== 'trial') { stoppedAt = 'unknown-action'; reason = `status names the action '${next.action}'`; break }
  let n, h, lane, on = null
  if (overlap) {
    for (const l of next.ready) {
      if (inflight.has(l) || prepared.some(x => x.lane === l)) continue
      const k = ++SEQ_T
      inflight.set(l, prepare(l, k).then(r => {
        inflight.delete(l)
        prepared.push(r || { lane: l, n: k, error: `the agents of trial ${k} returned nothing` })
      }))
    }
    if (!prepared.length) {
      if (!inflight.size) { stoppedAt = 'proposer'; reason = 'no branch of the round can take a trial'; break }
      await Promise.race([...inflight.values()])
      continue
    }
    const item = prepared.shift()
    if (item.error) { stoppedAt = 'proposer'; reason = item.error; break }
    n = item.n; h = item.h; lane = item.lane; on = item.lane
  } else if (next.port || next.bundle) {
    // A port or a bundle has no proposer. The trial applies the kept diffs itself (--apply);
    // only when they do not apply does the editor make the change by hand.
    queue.length = 0
    n = ++SEQ_T
    lane = next.on
    h = { ...reuseHypothesis(next, st.worktree), apply: true }
  } else {
    n = ++SEQ_T
    lane = next.on
    const onTrunk = !isBranchLane(lane)
    // A queued trunk hypothesis is used only while the next trial stays on the trunk, and it is
    // claimed just before its trial.
    h = onTrunk && queue.length ? await claimQueued(n, 'trunk', queue) : null
    if (!h) {
      queue.length = 0
      const p = await propose(n, onTrunk ? width : 1, onTrunk ? null : lane)
      if (p.prepared) h = { text: '', prepared: true }
      else {
        if (p.error) { stoppedAt = 'proposer'; reason = p.error; break }
        h = p.hs.shift()
        if (onTrunk) queue.push(...p.hs)
      }
    }
    if (!h.prepared) await edit(n, h, lane)
  }
  let t = await runTrial(n, h, lane, on)
  if (t.ok === false && t.apply === 'failed') {
    log(`trial ${n}: the saved diffs do not apply; the editor makes the change by hand`)
    h = { ...h, apply: false }
    await edit(n, h, lane)
    t = await runTrial(n, h, lane, on)
  }
  if (t.ok === false) { stoppedAt = 'bookkeeping'; reason = `trial ${n}: ${t.error || 'failed'}`; break }
  events.push({ event: 'trial', trial: t.trial ?? n, lane: t.lane, verdict: t.verdict, median: t.median ?? null })
  log(`trial ${t.trial ?? n} on ${t.lane}: ${t.verdict}${t.median !== null && t.median !== undefined ? ` (${t.median})` : ''}${t.reason ? ` — ${t.reason}` : ''}`)
  const done = Number(t.trial) || ((Number(st.counters && st.counters.trials) || 0) + 1)
  st = t.next && t.next.action ? { ...st, state: 'running', next: t.next, counters: { ...(st.counters || {}), trials: done } } : await book('status', '', 'status', 'Loop')
  // The next action of a trial is computed without a stop; read the full status at a round boundary or a stop.
  if (st.next && st.next.action !== 'trial') st = await book('status', '', 'status', 'Loop')
}
// An editor in flight finishes its edit; a stop leaves that edit in its worktree for the resume to measure.
await drain()
if (!stoppedAt && st && st.state !== 'running') { stoppedAt = st.state === 'complete' ? null : st.reason; reason = st.detail || st.reason }

let finish = null
if (st && st.state === 'complete') {
  phase('Finish')
  if (st.next && st.next.action === 'ablate') {
    // Each kept change is reverted alone and measured against the final code, before the commits of finish.
    const a = await book('ablate', '', 'ablate', 'Finish')
    const weak = ((a && a.ablation && a.ablation.changes) || []).filter(c => c.verdict === 'weak').length
    log(a.ok === false ? `ablate failed: ${a.error}; finish runs it again` : `ablation: ${weak} weak change(s) of ${((a.ablation && a.ablation.changes) || []).length}`)
  }
  // --stash puts the person's uncommitted files aside for the commits of finish and restores them byte for byte.
  finish = await book('finish', '--stash', 'finish', 'Finish')
  const made = !finish.commit ? 'no commit'
    : finish.history === 'one-commit' ? `one commit ${finish.commit} (${finish.reason})`
      : `${(finish.commits || []).length} commit(s), one for each kept change, ending at ${finish.commit}`
  log(finish.ok === false ? `finish failed: ${finish.error}` : `finished: ${made}; next /wf verify ${slug} optimize`)
}
const last = finish && finish.ok !== false ? null : await book('status', '', 'status', 'Finish')
return {
  ok: !!finish && finish.ok !== false,
  slug,
  state: finish && finish.ok !== false ? 'finished' : (last && last.state) || (st && st.state) || 'unknown',
  stoppedAt,
  reason,
  next: finish && finish.ok !== false ? `/wf verify ${slug} optimize` : ((last && last.next) || null),
  best: (last && last.best) || (st && st.best) || null,
  baseline: (last && last.baseline) || (st && st.baseline) || null,
  finish,
  events,
  agentsUsed: AGENTS,
}
