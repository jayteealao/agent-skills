// The ten tools of the wf MCP server: their schemas, and the call of each. A call names an
// operation of wf.mjs (`op`) and gives its arguments by name, as the form in `wf.mjs help` names
// them: `{ "op": "step done", "slug": "demo", "slice": "api", "n": 3, "sha": "HEAD" }`. Within
// a tool, the first word of the operation may be left out (`"op": "done"` in wf_step).
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';

import { allOps, callOf } from '../lib/ops/forms.mjs';
import { runDir, workflowDir } from '../lib/records-root.mjs';
import { TEXT_LIMIT, commandOf, invoke, invokeCode } from '../lib/ops/invoke.mjs';
import { jobFile, jobState, listJobs, startJob, stopJob, tailOf, writeJob } from '../lib/jobs.mjs';
import { SOURCES, cursorNow, readRunEvents, waitRunEvents } from '../lib/run-events.mjs';
import { keepWatchJob } from '../lib/watch-job.mjs';
import { readWatchAck, readWatchWait, startWatchWait, writeWatchAck } from '../lib/watch-events.mjs';
import { existsSync } from 'node:fs';
import { writeFileAtomic } from '../lib/atomic-write.mjs';
import { READS, WRITES, libraryHelp } from '../lib/ops/code-host.mjs';
import { READ_TOOLS, TOOLS, opsOfTool, readFlagsOf, refusal, registry } from '../lib/ops/registry.mjs';
import { entriesOf } from '../lib/answer-witness.mjs';
import { SESSION_ENV, mintHostProof } from '../lib/person-proof.mjs';
import { boundActor } from '../lib/mcp-callers.mjs';
import { clip } from '../lib/output-budget.mjs';
import { fileURLToPath } from 'node:url';

// The folder of the plugin that this server runs from.
const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const ABOUT = {
  wf_context: 'Where a workflow stands and what to do next. Call it first. Give the /wf words as `argv` (["implement", "demo", "api"]) to route them, or `slug` (and `stage`, `slice`) for the brief of a stage.',
  wf_read: 'Read records, decisions, findings and messages of one workflow in one call. `items` is a list of reads, each `{ op, ...fields }` or a short form: `{ record, section?, field? }`, `{ decisions: { slice?, kind? } }`, `{ comments: { key } }`, `{ findings: { open? } }`, `{ issues: true }` (the open issues of the run). An item may be any read of wf_query too. Each item succeeds or fails alone.',
  wf_query: 'Every other read of wf, read-only: help and describe, status reads, profiles, rules, design reads, git facts. An operation that writes but has a read flag is called in its own tool with that flag.',
  wf_run: 'Write the records of this computer: records, findings, the board, slices, progress, talk and messages, design content, settings. One operation per call. Content goes inline, with no file: `record put` takes `records: { "04-plan-api.md": "<the whole record>" }`, `record edit` takes `text` in place of `from`, `findings add` takes `found: [...]`, `board add` takes `entries`, `board apply` takes `change`, and `slice add` takes `ac: [...]`.',
  wf_step: 'The steps of a slice: start, done, check, stop, retry, complete. `done_next` records step n and starts step n + 1 in one call. `steps: [{ op, n, title?, sha?, "no-change"? }, ...]` (with `slug` and `slice`, no `op`) runs several in order in one call, and stops at the first that fails.',
  wf_decide: 'Record an answer or a decision of a stage, hold a question for the person, drop, end or tidy decisions. `add_many` with `entries: [{ kind, key, question, answer, by }]` records several in one change. An answer or a steer that the person picked in the question tool (AskUserQuestion) records here with `by: "person"` and the question as asked: the answer log proves it, so the person is not asked again. An answer or a steer typed in the chat, and an approval, go to wf_person.',
  wf_wait: 'Wait for an answer (decide wait), a message (talk wait), the end of a job (`{ "for": "job", "job": "<id>" }`; a list of ids waits for the next of them to end), or the next event of a run: `{ "for": "run", "slug", "cursor" }` ends at the next journal line, message or job end after the cursor; `"source": "watch"` waits for the events of the yolo watch instead. It returns within its time; `next` is the call to make again, with the cursor, so no event is missed. progress watch reads where a run stands, once.',
  wf_job: 'A long run: a suite (profile run, receipt), a design capture or check, a drive, the long steps of optimize, orchestrate and goal. It starts a job in its own process and returns its id at once; the same call while it runs returns that job. Wait for its end with wf_wait { for: "job", job }. `op: "status" | "logs" | "stop" | "list"` with `job` reads or stops a job. `wait: true` runs the operation in the call (up to 10 minutes). A check of a step is step check in wf_step.',
  wf_act: 'Effects outside the records of this computer: the records repo, GitHub, worktrees, the design server, setup, close and ship. Each call may need the permission of the person.',
  wf_person: 'What only the person does: consent, approvals, rules of the project, standing answers, an answer or a steer typed in the chat (one picked in the question tool goes to wf_decide). The main session calls it only for the person\'s own choice, never a sub-agent: the person is asked.',
};

export const INLINE = {
  'record edit': [['text', 'from', 'md']],
  'findings add': [['found', 'found-json', 'json']],
  'slice add': [['ac', 'ac-file', 'json']],
  'decide add': [['entries', 'file', 'json']],
  'board add': [['entries', 'file', 'json']],
  'board apply': [['change', 'file', 'json']],
  'board prose': [['content', 'file', 'md']],
  // The orchestrate files that the lead writes: never a result, which only its agent writes.
  'orchestrate unit': [['unit', 'file', 'json']],
  'orchestrate contract put': [['contract', 'file', 'json']],
  'orchestrate milestones': [['milestones', 'file', 'json']],
  'orchestrate change propose': [['changes', 'file', 'json']],
};
const RECORD_NAME = /^[0-9][0-9a-z]*-[a-z0-9][a-z0-9.-]*$/i;

/**
 * Turn inline content into the files that the form reads: `records` of `record put` become drafts
 * of the workflow, the other inline fields become files under `<wf-dir>/.draft/.inline/`, and
 * the fields of the form name them. Returns `{ fields, files, error }`; the caller removes `files`.
 */
export function inlineFields(root, op, fields) {
  const out = { ...fields };
  const files = [];
  const pairs = INLINE[op] ?? [];
  const has = (k) => out[k] !== undefined && out[k] !== null;
  if (!(op === 'record put' && has('records')) && !pairs.some(([k]) => has(k))) return { fields: out, files };
  if (!out.slug) return { error: `${op} with inline content needs slug` };
  const dir = join(workflowDir(root, String(out.slug)), '.draft');
  if (op === 'record put' && has('records')) {
    // A client can send the map as its JSON text: the text of a map is the map.
    if (typeof out.records === 'string' && /^\s*\{/.test(out.records)) { try { out.records = JSON.parse(out.records); } catch { /* refused below */ } }
    if (typeof out.records !== 'object' || Array.isArray(out.records)) return { error: 'records is a map: { "<record name>": "<the whole record, frontmatter and body>" }' };
    const names = [];
    for (const [raw, text] of Object.entries(out.records)) {
      const name = raw.endsWith('.md') ? raw : `${raw}.md`;
      if (!RECORD_NAME.test(name.slice(0, -3)) || name.includes('..')) return { error: `${raw} is no record name: give a name such as 04-plan-api.md` };
      if (typeof text !== 'string' || !text.trim()) return { error: `the text of ${name} is empty` };
      names.push([name, text]);
    }
    mkdirSync(dir, { recursive: true });
    for (const [name, text] of names) writeFileSync(join(dir, name), text.endsWith('\n') ? text : `${text}\n`);
    out.draft = names.map(([n]) => n);
    delete out.records;
  }
  for (const [k, target, ext] of pairs) {
    if (!has(k)) continue;
    if (has(target)) return { error: `${op}: give ${k} or ${target}, not both` };
    const text = typeof out[k] === 'string' ? out[k] : JSON.stringify(out[k], null, 2);
    mkdirSync(join(dir, '.inline'), { recursive: true });
    const file = join(dir, '.inline', `${process.pid}-${Date.now().toString(36)}-${files.length}.${ext}`);
    writeFileSync(file, text);
    files.push(file);
    out[target] = file;
    delete out[k];
  }
  return { fields: out, files };
}

/** A short item of wf_read as the operation and its fields. */
function readItem(item) {
  if (item.op) return item;
  const { record, decisions, comments, findings, issues, ...rest } = item;
  if (record) return { op: 'record get', name: record, ...rest };
  if (issues) return { op: 'talk read', as: 'session', issues: true, ...(issues === true ? {} : issues), ...rest };
  if (decisions) return { op: 'decide list', ...(decisions === true ? {} : decisions), ...rest };
  if (comments) {
    const { keys, ...more } = comments === true ? {} : comments;
    return { op: 'design comments', ...(keys ? { key: keys } : {}), ...more, ...rest };
  }
  if (findings) return { op: 'findings list', ...(findings === true ? {} : findings), ...rest };
  return item;
}

// wf_person records an entry of the person that the answer log cannot prove (an answer typed in
// the chat, a steer, an approval), and ends or replaces one: decide add and decide end, by the person.
// decide import moves the old answer logs of the person into the store: the person's too.
export const PERSON_DECIDE = ['decide add', 'decide end', 'decide import'];
export const opsOf = (tool) => opsOfTool(tool).concat(tool === 'wf_person' ? PERSON_DECIDE : [], tool === 'wf_job' ? ['status', 'logs', 'stop', 'list'] : []);

/**
 * The code mode text of wf_query and wf_run: what the code is, the functions it may call, and
 * examples. Inside 4,096 characters with the rest of the description.
 */
function codeAbout(tool) {
  const run = tool === 'wf_run';
  // The functions by their group, `records get|fields|section`: wf.help(name) gives the form of each.
  const groups = new Map();
  for (const c of libraryHelp(null, run ? [...READS, ...WRITES] : READS).filter((x) => x !== 'open(slug)')) {
    const m = /^wf\.(\w+)\.(\w+)\(/.exec(c);
    if (!m) continue;
    if (!groups.has(m[1])) groups.set(m[1], []);
    groups.get(m[1]).push(m[2]);
  }
  const calls = [...groups].map(([g, fns]) => `${g}.${fns.join('|')}`);
  const example = run
    ? "wf.records.set('03-slice', 'slices[api].status', 'complete'); return wf.steps.where('api')"
    : "return wf.findings.list({ open: true }).map((f) => [f.id, f.severity, f.file])";
  return ` Or give \`code\` in place of \`op\`: the body of an async function of \`wf\` (the workflow of \`slug\`) and \`open(slug)\` (another workflow), whose \`return\` is the result. Many reads${run ? ' and writes' : ''} in one call. ${run ? 'All or nothing: a throw, a timeout (60 s) or `dryRun: true` keeps no change; a kept change makes one commit for each workflow.' : 'It writes nothing.'} No file, process or require. Functions of wf (\`wf.help(name)\` gives the form): ${calls.join('; ')}. Example: \`${example}\`.`;
}

/**
 * The tools whose operations are too many to list in the schema: `op` takes any operation of the
 * tool, the description names them by family, and a family that a driver or a rare command owns
 * is named alone; `help` gives its operations. The server refuses an operation of another tool.
 */
export const LISTED_BY_FAMILY = new Set(['wf_query', 'wf_run', 'wf_act', 'wf_job']);
/** The families of operations that the description names without their operations. */
export const RARE_FAMILIES = new Set(['orchestrate', 'optimize', 'goal', 'prototype', 'ideate-sources', 'design-boards', 'artifact', 'campaign', 'obligation', 'flaky', 'records', 'design', 'board', 'gh', 'msg', 'solutions', 'docs-drift', 'packet', 'carried', 'consent', 'standing', 'rule', 'page', 'stamp', 'cost']);

/** The operations of a tool, by family: `record put|draft|set; findings add|set; index`, and the rare families by name only. */
export function opsByFamily(tool) {
  const groups = new Map();
  for (const op of opsOf(tool)) {
    const [head, ...rest] = op.split(' ');
    if (!groups.has(head)) groups.set(head, []);
    if (rest.length) groups.get(head).push(rest.join(' '));
  }
  const listed = [];
  const rare = [];
  for (const [head, verbs] of groups) {
    if (RARE_FAMILIES.has(head)) rare.push(head);
    else listed.push(verbs.length ? `${head} ${verbs.join('|')}` : head);
  }
  return { listed, rare };
}

/** The operations of a tool for its description: the listed ones, the rare families, and the call that gives them all. */
function opsAbout(tool) {
  if (!LISTED_BY_FAMILY.has(tool)) return '';
  const { listed, rare } = opsByFamily(tool);
  return ` Ops: ${listed.join('; ')}.${rare.length ? ` Also the ops of ${rare.join(', ')}.` : ''} wf_query { "op": "help", "command": "${tool}" } lists every op; "command": "<family>" or "<op>" gives the ops and fields.`;
}

/** The input schema of a tool: `op` and the common fields; the other fields are the arguments of the form. */
function schemaOf(tool) {
  const common = {
    slug: { type: 'string', description: 'the workflow' },
    slice: { type: 'string' },
    checkout: { type: 'string', description: 'the git checkout of the work, when not the project folder' },
    pageFrom: { type: 'integer', description: 'the page that next names' },
  };
  if (tool === 'wf_context') return { type: 'object', properties: { argv: { type: 'array', items: { type: 'string' }, description: 'the words after /wf' }, slug: common.slug, stage: { type: 'string' }, slice: common.slice, op: { type: 'string', enum: opsOf(tool) }, full: { type: 'boolean', description: 'the whole output, not its summary' }, view: { type: 'string', enum: ['metrics', 'trace'], description: 'status: a read-only view (metrics of the project; trace of a slug)' }, period: { type: 'string', description: 'status view metrics: the period in words ("since November"); the last 30 days by default' }, pageFrom: common.pageFrom } };
  if (tool === 'wf_read') return { type: 'object', required: ['items'], properties: { slug: common.slug, checkout: common.checkout, items: { type: 'array', items: { type: 'object', required: ['op'], properties: { op: { type: 'string', enum: opsOf(tool) } } } }, pageFrom: common.pageFrom } };
  const ops = opsOf(tool);
  const code = tool === 'wf_query' || tool === 'wf_run';
  return {
    type: 'object',
    ...(code || tool === 'wf_wait' || tool === 'wf_step' ? {} : { required: ['op'] }),
    additionalProperties: true,
    properties: {
      op: { type: 'string', ...(LISTED_BY_FAMILY.has(tool) ? {} : { enum: ops }), description: 'the operation; the other fields are its arguments, named as help names them' },
      ...(code ? { code: { type: 'string', description: 'in place of op: the body of an async function of wf and open; with op, the --code field of the op' } } : {}),
      ...(tool === 'wf_run' ? { dryRun: { type: 'boolean', description: 'with code: run it and keep no change' } } : {}),
      ...common,
      ...(tool === 'wf_wait' ? { for: { type: 'string', enum: ['run', 'job'], description: 'in place of op: the next event of a run, or the end of the job `job`' }, job: { type: ['string', 'array'], items: { type: 'string' }, description: 'for job: the id, or the ids of several jobs, in one call' }, cursor: { type: 'string', description: 'for run: the cursor of the last call' }, source: { type: 'string', enum: ['run', 'watch', 'all'], description: 'for run: run (journal lines, messages, job ends; the default), watch (the events of the yolo watch, from the last one acknowledged) or all' }, as: { type: 'string', description: 'your name in the run (verify:api): only the messages for you' }, seconds: { type: 'integer' } } : {}),
      ...(tool === 'wf_job' ? { job: { type: 'string', description: 'status, logs, stop: the id of the job' }, wait: { type: 'boolean', description: 'run the operation in the call, not as a job' }, lines: { type: 'integer', description: 'logs: the lines from the end' } } : {}),
      ...(tool === 'wf_step' ? { n: { type: ['integer', 'string'] }, title: { type: 'string' }, next_title: { type: 'string', description: 'done_next: the title of step n + 1' }, steps: { type: 'array', items: { type: 'object', required: ['op'], properties: { op: { type: 'string' }, n: { type: ['integer', 'string'] } } }, description: 'in place of op: several steps of the slice, in order' } } : {}),
    },
  };
}

/**
 * The tools that load only when an agent searches for them. wf_person alone: an agent never calls
 * it, and the agents of a Workflow may have no tool search, so every tool that they call loads at
 * the start.
 */
export const DEFERRED = new Set(['wf_person']);

/** The operations of a writing tool that only read with their flag, for its description. */
function readFlagsAbout(tool) {
  const rows = readFlagsOf(tool);
  if (!rows.length) return '';
  return ` These only read, and write nothing, with their read flag: ${rows.map(({ flag, ops }) => `${ops.join(', ')} with \`${JSON.stringify(flag)}: true\``).join('; ')}.`;
}

export function toolList() {
  return TOOLS.map((name) => ({
    name,
    // The op enum of the schema lists the operations of a loaded tool; a deferred tool names them
    // in its description too, because the tool search matches the description.
    description: `${ABOUT[name]}${opsAbout(name)}${readFlagsAbout(name)}${DEFERRED.has(name) ? ` Operations: ${opsOf(name).join(', ')}.` : ''}${LISTED_BY_FAMILY.has(name) ? '' : ' Fields of an op: wf_query help.'}${name === 'wf_query' || name === 'wf_run' ? codeAbout(name) : ''}`,
    inputSchema: schemaOf(name),
    annotations: {
      readOnlyHint: READ_TOOLS.has(name),
      destructiveHint: name === 'wf_act',
      openWorldHint: name === 'wf_act',
      idempotentHint: READ_TOOLS.has(name),
    },
    _meta: { ...(name === 'wf_person' ? { 'anthropic/requiresUserInteraction': true } : {}), 'anthropic/alwaysLoad': !DEFERRED.has(name) },
  }));
}

/** The full name of an operation within a tool: `done` in wf_step is `step done`. */
export function fullOp(tool, op) {
  const hits = opCandidates(tool, op);
  return hits.length === 1 ? hits[0] : op;
}

/** Every operation of a tool that a short name can mean: the one it names in full, else each whose last words it is. */
export function opCandidates(tool, op) {
  const ops = opsOf(tool);
  if (ops.includes(op)) return [op];
  return ops.filter((o) => o.split(' ').slice(1).join(' ') === op || o.endsWith(` ${op}`));
}

/** A fix command of wf.mjs as the tool call that does the same. */
export function callOfCommand(command) {
  const m = /\bwf\.mjs\s+(.*)$/.exec(String(command ?? ''));
  if (!m) return null;
  const words = [...m[1].matchAll(/"([^"]*)"|(\S+)/g)].map((x) => x[1] ?? x[2]);
  const c = callOf(words);
  if (!c) return null;
  // design approve proves itself from the person's picked Approve: its retry is the command line
  // in the main session, not wf_person, so the person is not asked a second time.
  if (c.op === 'design approve') return null;
  const row = registry().get(c.op);
  const { root, ...fields } = c.fields;
  return row ? { tool: row.tool, arguments: { op: c.op, ...fields } } : null;
}

/** The tool call of an operation with its fields: `{ tool, arguments }`, ready to copy. */
function toolCallOf(op, fields = {}) {
  const row = registry().get(op);
  if (!row) return null;
  const { root, json, ...rest } = fields;
  return { tool: row.tool, arguments: { op, ...rest } };
}

const result = (r) => {
  // A form may name its own next calls in its JSON (`next: [{ tool, arguments, why }]`).
  const ownNext = Array.isArray(r.data?.next) && r.data.next.length && r.data.next.every((c) => c?.tool) ? r.data.next : [];
  if (r.ok) return { ok: true, ...(r.exit ? { exit: r.exit } : {}), data: r.data, warnings: r.warnings ?? [], next: r.next ?? ownNext };
  // The corrected call of a field error, as the tool call; else the fix command of wf.mjs as one.
  const own = r.error?.call?.op ? toolCallOf(r.error.call.op, r.error.call.fields) : null;
  const call = own ?? callOfCommand(r.error?.command);
  const fix = r.error?.do ?? (typeof r.error?.fix === 'string' ? r.error.fix : null);
  return { ok: false, error: { message: r.error?.message ?? 'failed', who: r.error?.who ?? 'agent', ...(fix ? { fix } : {}), ...(r.error?.command ? { command: r.error.command } : {}), ...(call ? { call } : {}) } };
};

const fail = (message, more = {}) => ({ ok: false, error: { message, who: 'agent', ...more } });

/**
 * Run one tool call. `ctx` gives `{ root, caller, env }`: the project, who calls (`person` only
 * for wf_person), and extra env of the worker.
 */
export async function callTool(name, args = {}, ctx = {}) {
  if (!TOOLS.includes(name)) return fail(`no tool ${name}`);
  const { root } = ctx;
  // The server serves one project: a call does not name another root, in itself or in an item.
  const same = (r) => r === undefined || r === null || r === '' || (root && resolve(String(r)).toLowerCase() === resolve(root).toLowerCase());
  const items = Array.isArray(args.items) ? args.items : [];
  if (!same(args.root) || items.some((i) => i && !same(i.root))) {
    return fail(`this server runs the project ${root}: a call does not name another root`, { fix: 'Leave root out. Work of another project runs in a session of that project.' });
  }
  // The host said that an agent calls (a row of the hook): the arguments do not make it the session or the person.
  if (ctx.identity?.agent_id) {
    if (name === 'wf_person') return fail('an agent does not call wf_person: it acts in the name of the person', { fix: 'Hold the question with wf_decide { "op": "hold" } and wait with wf_wait { "op": "decide wait" }.' });
    if (args.as === 'person' || args.as === 'session') return fail(`an agent does not call as "${args.as}"`, { fix: 'Give its own name: <stage>:<slice> (verify:api), or driver.' });
    // The hook bound the agent to the first actor that it named (lib/mcp-callers.mjs): the shell and the tools agree.
    const bound = typeof args.as === 'string' && args.as ? boundActor(ctx.identity.agent_id, { ...process.env, ...(ctx.env ?? {}) }) : null;
    if (bound && bound !== args.as) return fail(`this agent is ${bound} in the talk of this run, and this call names ${args.as}`, { fix: `Run the call again with "as": "${bound}".` });
  }
  // Only wf_person runs as the person: the host asked the person to confirm the call, and the
  // worker gets the token of that call (lib/person-proof.mjs). A caller that names itself the
  // person in any other tool runs as an agent, so the person-only guards of the handlers refuse it.
  // A wf_decide add of the main session runs with no actor and the session of the host: the
  // handler proves each entry by the person against the answer log of that session
  // (lib/answer-witness.mjs), and refuses the rest.
  const decideAdd = name === 'wf_decide' && (args.op === 'add_many' || ['decide add', 'add'].includes(String(args.op ?? '')));
  const mainDecide = decideAdd && ctx.caller === 'session' && !ctx.identity?.agent_id;
  // A call with a file: its entries are in the file, and each names its own by.
  const personEntries = () => {
    if (!args.file) return entriesOf(args) ?? [];
    try {
      const raw = JSON.parse(readFileSync(isAbsolute(String(args.file)) ? String(args.file) : join(root, String(args.file)), 'utf8'));
      const list = Array.isArray(raw) ? raw : raw?.answers ?? raw?.decisions ?? [];
      return Array.isArray(list) ? list : [];
    } catch { return []; } // decide add refuses a file it cannot read, with its own message
  };
  if (name === 'wf_person' && ['decide add', 'add', 'add_many'].includes(String(args.op ?? '')) && personEntries().some((e) => e?.by !== 'person')) {
    return fail('wf_person records only entries by the person', { fix: 'Give each entry by: "person". A choice of your own goes to wf_decide.' });
  }
  const caller = name === 'wf_person' || mainDecide ? 'person' : (ctx.caller && ctx.caller !== 'person' ? ctx.caller : 'agent');
  const session = ctx.identity?.session_id ? { [SESSION_ENV]: String(ctx.identity.session_id) } : {};
  // The actor of the caller in the talk of a run, for the unread notice of a write: the name that
  // the call gives, else the one that the hook bound its agent to.
  const actor = (typeof args.as === 'string' && args.as) || (ctx.identity?.agent_id ? boundActor(ctx.identity.agent_id, { ...process.env, ...(ctx.env ?? {}) }) : null);
  const run = async (op, fields, extra = {}) => {
    const inl = inlineFields(root, op, fields);
    if (inl.error) return fail(inl.error);
    const proof = name === 'wf_person' ? mintHostProof({ op }) : null;
    try {
      return result(await invoke({ op, fields: inl.fields, root, checkout: args.checkout ?? root, caller, actor, env: { ...(ctx.env ?? {}), ...session, ...extra, ...(proof?.env ?? {}) } }));
    } finally {
      proof?.release();
      for (const file of inl.files) rmSync(file, { force: true });
    }
  };

  if (name === 'wf_context') {
    const read = { SDLC_MCP_READ: '1' };
    if (args.op) return run(fullOp(name, args.op), strip(args), read);
    if (args.argv) return run('dispatch', { token: args.argv.map(String), host: 'claude' }, read);
    if (args.slug && args.stage) {
      // The brief, with its calls ready to send: the slug, the slice and the stage filled in.
      const r = await run('brief', { slug: args.slug, stage: args.stage, slice: args.slice, ...(args.full ? { full: true } : {}) }, read);
      // The brief is its text (the JSON form also carries what is missing).
      const brief = typeof r.data === 'string' ? r.data : typeof r.data?.text === 'string' ? r.data.text : null;
      if (!r.ok || brief === null) return r;
      // render.mjs reads INLINE of this module, so it loads here and not at the top.
      const { readyCalls } = await import('../lib/ops/render.mjs');
      const { text, calls } = readyCalls(brief, { slug: args.slug, slice: args.slice, stage: args.stage });
      const missing = Array.isArray(r.data?.missing) && r.data.missing.length ? { missing: r.data.missing } : {};
      return { ...r, data: text, calls, ...missing };
    }
    // A view (metrics, trace) is its own read of status; else the brief of the slug, or every workflow.
    if (args.view) return run('status', { slug: args.slug, view: args.view, ...(args.period ? { period: args.period } : {}) }, read);
    return run('status', { slug: args.slug, brief: Boolean(args.slug) }, read);
  }
  if (name === 'wf_read') {
    const items = Array.isArray(args.items) ? args.items : [];
    if (!items.length) return fail('wf_read needs items: [{ op, ...fields }]');
    // The reads run together, four at a time: each is its own worker, and a read changes nothing.
    const out = new Array(items.length);
    let next = 0;
    const one = async () => {
      while (next < items.length) {
        const i = next++;
        const item = readItem(items[i] ?? {});
        if (!item.op) { out[i] = fail('an item of wf_read needs op, or record, decisions, comments or findings'); continue; }
        const op = fullOp(name, item.op);
        const why = refusal(name, op, item);
        const takesSlug = allOps().get(op)?.positionals.some((p) => p.name === 'slug');
        out[i] = why ? fail(why) : await run(op, { ...(args.slug && !item.slug && takesSlug ? { slug: args.slug } : {}), ...strip(item) }, { SDLC_MCP_READ: '1' });
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, items.length) }, one));
    return { ok: out.every((x) => x.ok), data: out };
  }
  if ((name === 'wf_decide' || name === 'wf_person') && args.op === 'add_many') {
    if (!Array.isArray(args.entries) || !args.entries.length) return fail('add_many needs entries: [{ kind, key, question, answer, by }]');
    return run('decide add', { slug: args.slug, entries: args.entries });
  }
  if (name === 'wf_step' && !args.op && Array.isArray(args.steps)) {
    if (!args.steps.length) return fail('steps is empty: give [{ op, n, ... }, ...]');
    const done = [];
    const warnings = [];
    for (const [i, item] of args.steps.entries()) {
      const op = fullOp(name, String(item?.op ?? ''));
      const why = item?.op ? refusal(name, op, item) : 'each step needs op (start, done, check, stop, retry, complete)';
      if (why) return { ...fail(`step ${i + 1} of steps: ${why}`), done };
      const r = await run(op, strip({ slug: args.slug, slice: args.slice, ...item, op: undefined }));
      if (!r.ok) return { ...r, error: { ...r.error, message: `step ${i + 1} of steps (${op} ${item.n ?? ''}): ${r.error?.message}` }, done };
      done.push(r.data);
      warnings.push(...(r.warnings ?? []));
    }
    return { ok: true, data: done, after: await afterOf('step', { slug: args.slug, slice: args.slice }, run), warnings, next: [] };
  }
  if (name === 'wf_step' && args.op === 'done_next') {
    const { n, next_title: nextTitle, ...rest } = strip(args);
    const done = await run('step done', { ...rest, n });
    if (!done.ok) return done;
    const start = await run('step start', { slug: rest.slug, slice: rest.slice, n: Number(n) + 1, ...(nextTitle ? { title: nextTitle } : {}) });
    return start.ok ? { ok: true, data: { done: done.data, start: start.data }, after: await afterOf('step', rest, run), warnings: [...done.warnings, ...start.warnings] } : { ...start, done: done.data };
  }
  // Code mode only with no op: with an op, `code` is a field of the op (design component link --code).
  if ((name === 'wf_query' || name === 'wf_run') && typeof args.code === 'string' && !args.op) {
    const r = await invokeCode({ root, checkout: args.checkout ?? root, caller, slug: args.slug ?? null, code: args.code, mode: name === 'wf_run' ? 'run' : 'query', dryRun: Boolean(args.dryRun), env: ctx.env ?? {} });
    if (r.ok) return { ok: true, data: r.value, ops: r.ops, ...(name === 'wf_run' ? { changed: r.changed, applied: r.applied } : {}), ...(r.kept ? { kept: r.kept } : {}), warnings: r.kept ? [`another writer changed ${r.kept.join(', ')} while the code ran: the file keeps that change, and what this code wrote to it stays too`] : [] };
    return fail(r.error ?? 'the code failed', { kept: false, ops: r.ops ?? 0 });
  }
  if (name === 'wf_wait' && args.for === 'run') return runWait(args, ctx);
  if (name === 'wf_wait' && args.for === 'job') return jobWait(args, ctx);
  if (name === 'wf_job' && JOB_VERBS.includes(String(args.op ?? '').replace(/^job /, ''))) return jobVerb(String(args.op).replace(/^job /, ''), args, ctx);
  if (name === 'wf_job' && ['watch', 'watch start'].includes(String(args.op ?? ''))) return watchStart(args, ctx, caller);
  if (!args.op) return fail(`${name} needs op${name === 'wf_query' || name === 'wf_run' ? ' or code' : ''}; its operations are: ${opsOf(name).join(', ')}`);
  const op = fullOp(name, args.op);
  // `code` with an op is the field of that op; an op with no such field meant code mode.
  if ((name === 'wf_query' || name === 'wf_run') && typeof args.code === 'string' && !allOps().get(op)?.flags.some((f) => f.name === 'code')) {
    return fail(`${name}: give op or code, not both: ${op} has no field code, and code mode (the body of a function) takes no op`);
  }
  const why = name === 'wf_person' && PERSON_DECIDE.includes(op) ? null : refusal(name, op, args);
  if (why) return fail(why);
  // A job runs on in its own process and returns at once; `wait: true` runs it in the call.
  // `talk job` starts its own job, so it runs in the call.
  if (name === 'wf_job' && !args.wait && op !== 'talk job') return startOpJob(op, args, ctx, caller);
  if (name === 'wf_wait') return waitCall(op, args, run);
  if (name === 'wf_query' && op === 'help') return helpCall(args, run);
  // describe of one command: its help, which names the calls (describe of all is the whole registry).
  if (name === 'wf_query' && op === 'describe' && args.command) {
    const h = await helpCall({ ...args, op: 'help' }, run);
    return { ...h, warnings: ['describe takes no command: this is the help of the command', ...(h.warnings ?? [])] };
  }
  const { wait, ...rest } = args;
  const r = await run(op, strip(rest), READ_TOOLS.has(name) ? { SDLC_MCP_READ: '1' } : {});
  if (!r.ok || READ_TOOLS.has(name)) return r;
  const after = await afterOf(op, strip(rest), run);
  return after === undefined ? r : { ...r, after };
}

/**
 * The state that a write changed, read after it: the fields that record set wrote, the roster
 * row of a slice, a finding, or the steps of a slice. An agent needs no read back to check the
 * write. Undefined for a write with no such read; a read that fails gives null.
 */
async function afterOf(op, fields, run) {
  const read = async (o, x) => { const r = await run(o, x, { SDLC_MCP_READ: '1' }); return r.ok ? r.data : null; };
  const { slug } = fields;
  if (op === 'record set' && fields.name) {
    const paths = (Array.isArray(fields.path) ? fields.path : [fields.path]).filter(Boolean).map((p) => String(p).split('=')[0].replace(/[+-]$/, ''));
    const values = await Promise.all(paths.map((p) => read('record get', { slug, name: fields.name, field: p })));
    return Object.fromEntries(paths.map((p, i) => [p, values[i]]));
  }
  if ((op === 'slice drop' || op === 'slice move') && fields.slice) return read('record get', { slug, name: '03-slice', field: `slices[${fields.slice}]` });
  if (op === 'findings set' && fields.id) {
    // The fields that the write changed, not the whole finding.
    const all = await read('findings list', { slug });
    const f = Array.isArray(all) ? all.find((x) => x.id === fields.id) ?? null : null;
    return f && { id: f.id, status: f.status, ...(f.commit ? { commit: f.commit } : {}) };
  }
  if ((op === 'step' || op.startsWith('step ')) && op !== 'step where' && fields.slice) {
    const w = await read('step where', { slug, slice: fields.slice });
    return w && typeof w === 'object' ? { total: w.total, done: (w.done ?? []).map((d) => d.n), current: w.current ?? null, next: w.next ?? null, complete: w.complete ?? false } : w;
  }
  return undefined;
}

/**
 * The next events of a run after `cursor`: lines of the driver journal, messages and job ends.
 * The reader keeps no state and never takes the place of a watch of the session.
 */
async function runWait(args, ctx) {
  if (!args.slug) return fail('wf_wait for: run needs slug');
  const slug = String(args.slug);
  const source = args.source ?? 'run';
  if (!SOURCES.includes(source)) return fail(`wf_wait for: run takes source ${SOURCES.join(', ')}, not ${source}`);
  let cursor = args.cursor ?? null;
  // The watch of the session: a call with a cursor acknowledges the events before it, and a call
  // with none starts at the last acknowledged cursor, so a session that lost its wait misses nothing.
  if (source === 'watch') {
    try {
      if (cursor) writeWatchAck(ctx.root, slug, cursor);
      else cursor = readWatchAck(ctx.root, slug);
    } catch (e) { return fail(`the cursor of the watch: ${e.message}`); }
  }
  // A call that names its seconds is a bounded read (`"seconds": 0` reads once): no Task waits on it.
  const bounded = args.seconds !== undefined && args.seconds !== null && Number.isFinite(Number(args.seconds)) && Number(args.seconds) >= 0;
  if (ctx.tasks && !bounded) {
    const kind = source === 'run' ? 'run' : source;
    // A watch wait carries the mark of its start: a newer start makes an older Task stale.
    const mark = kind === 'watch' ? startWatchWait(ctx.root, slug) : null;
    // The wait starts the watch job itself (a second start gives the job that runs): the session
    // makes one call, and no session can start the job and skip the wait that wakes it.
    if (kind === 'watch' && existsSync(workflowDir(ctx.root, slug))) {
      try { (await import('../lib/watch-job.mjs')).startWatchJob(ctx.root, slug, { by: 'session' }); } catch { /* the wait still reads the events that the journal holds */ }
    }
    const id = [kind, slug, cursor ?? cursorNow(ctx.root, slug), ...(args.as || mark ? [args.as ? String(args.as) : ''] : []), ...(mark ? [mark] : [])].join('~');
    return { ok: true, task: taskOf(id, ctx.root) };
  }
  // With no Task, a watch wait returns inside 50 seconds: the session then starts the Monitor watch.
  const most = source === 'watch' ? WATCH_WAIT_SECONDS : WAIT_MAX_SECONDS;
  const seconds = bounded ? Math.min(Number(args.seconds), most) : most;
  try {
    const r = await waitRunEvents(ctx.root, slug, { cursor, as: args.as ?? null, seconds, source });
    const again = { for: 'run', slug: args.slug, cursor: r.cursor, ...(source !== 'run' ? { source } : {}), ...(args.as ? { as: args.as } : {}) };
    // The watch of the session with no Task: the client cannot be woken by a wait, so the watch is
    // the Monitor watch (_commentary.md), from the cursor that this call acknowledged. No poll, no job.
    if (source === 'watch') {
      return {
        ok: true, data: { ...r, tasks: false, watch: 'monitor' },
        warnings: ['this client runs no MCP Tasks: a wait cannot wake the session. Start the Monitor watch of next; do not start the watch job, and do not poll this wait.'],
        next: [{ tool: 'ToolSearch', arguments: { query: 'select:Monitor' }, why: 'load the Monitor tool' },
          { tool: 'Monitor', arguments: { command: `node "${join(PLUGIN_ROOT, 'skills', 'wf', 'scripts', 'yolo-watch.mjs')}" "${ctx.root}" ${slug}`, description: `yolo ${slug}`, timeout_ms: 1800000 }, why: r.events.length ? 'handle the events above, then start the watch: it streams each later event into the chat' : 'start the watch: it streams each event into the chat' }],
      };
    }
    return { ok: true, data: r, warnings: [], next: [{ tool: 'wf_wait', arguments: again, why: r.events.length ? 'handle the events, then call again for the next ones' : bounded ? 'no events yet: keep the cursor, and read from it when you need the timeline again' : 'nothing yet: call again now' }] };
  } catch (e) { return fail(e.message); }
}

/** The longest wait on the watch with no Task. */
export const WATCH_WAIT_SECONDS = 50;

/** Start the yolo watch as a job of the workflow, or give the watch job that runs. */
async function watchStart(args, ctx, caller) {
  if (!args.slug) return fail('wf_job watch start needs slug');
  const slug = String(args.slug);
  if (!existsSync(workflowDir(ctx.root, slug))) return fail(`watch start: no workflow folder for ${slug}`);
  const { startWatchJob } = await import('../lib/watch-job.mjs');
  let j;
  try { j = startWatchJob(ctx.root, slug, { driverPid: args['driver-pid'] ?? args.driverPid ?? null, by: String(caller ?? 'session') }); } catch (e) { return fail(e.message); }
  return {
    ok: true,
    data: { ...(j.id ? jobView({ ...j, op: 'watch start' }) : { state: j.state }), ...(j.existing ? { existing: true, note: 'the watch already runs as this job' } : {}) },
    warnings: [],
    // The job alone wakes no session: the wait on its events does.
    next: [{ tool: 'wf_wait', arguments: { for: 'run', slug, source: 'watch' }, why: 'wait on the events of the watch: a Task wakes the session with each one; with no Task, its next is the Monitor watch' }],
  };
}

/**
 * Wait for the end of a job, of a workflow or of the server. It returns within its time; `next` is
 * the same call. Of several jobs it waits for the next one to end, gives each that has, and `next`
 * waits for the rest: one call each would run one after another.
 */
async function jobWait(args, ctx) {
  if (!args.job) return fail('wf_wait for: job needs job, the id that wf_job gave');
  const ids = [...new Set((Array.isArray(args.job) ? args.job : String(args.job).split(',')).map((id) => String(id).trim()).filter(Boolean))];
  if (ids.length !== 1) return jobsWait(ids, args, ctx);
  const slug = jobSlug(args);
  const seconds = Math.min(Number(args.seconds) || WAIT_MAX_SECONDS, WAIT_MAX_SECONDS);
  const end = Date.now() + seconds * 1000;
  for (;;) {
    let j;
    try { j = jobState(ctx.root, slug, ids[0]); } catch (e) { return fail(e.message); }
    if (!j) return fail(`no job ${ids[0]}${slug === SERVER_JOBS ? '' : ` in ${slug}`}`, { fix: 'List the jobs with wf_job { "op": "list" }.' });
    // The wait succeeded: the job ended. Its exit is in the data, and a failed job also warns.
    if (j.state !== 'running') return { ok: true, data: jobView(j, 20), warnings: j.exit ? [`the job ended with exit ${j.exit}`] : [], next: [] };
    if (Date.now() >= end) return { ok: true, data: { ...jobView(j), state: 'running' }, warnings: [], next: [{ tool: 'wf_wait', arguments: { for: 'job', job: j.id, ...(slug === SERVER_JOBS ? {} : { slug }) }, why: 'the job still runs: call again now' }] };
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/** The wait on several jobs: `{ ended, running }`, and `next` for those that still run. */
async function jobsWait(ids, args, ctx) {
  if (!ids.length) return fail('wf_wait for: job needs job, the id that wf_job gave');
  const slug = jobSlug(args);
  const seconds = Math.min(Number(args.seconds) || WAIT_MAX_SECONDS, WAIT_MAX_SECONDS);
  const end = Date.now() + seconds * 1000;
  for (;;) {
    let all;
    try { all = ids.map((id) => jobState(ctx.root, slug, id)); } catch (e) { return fail(e.message); }
    const missing = ids.filter((_, i) => !all[i]);
    if (missing.length) return fail(`no job ${missing.join(', ')}${slug === SERVER_JOBS ? '' : ` in ${slug}`}`, { fix: 'List the jobs with wf_job { "op": "list" }.' });
    const ended = all.filter((j) => j.state !== 'running');
    if (ended.length || Date.now() >= end) {
      const running = all.filter((j) => j.state === 'running').map((j) => j.id);
      return {
        ok: true,
        data: { ended: ended.map((j) => jobView(j, 20)), running },
        warnings: ended.filter((j) => j.exit).map((j) => `the job ${j.id} ended with exit ${j.exit}`),
        next: running.length ? [{ tool: 'wf_wait', arguments: { for: 'job', job: running, ...(slug === SERVER_JOBS ? {} : { slug }) }, why: ended.length ? 'wait for the next of the rest to end' : 'the jobs still run: call again now' }] : [],
      };
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

/**
 * The help of the tools: the CLI help of the command, and for each operation that the words name,
 * its tool, its fields and the call. `command` may be one word (step) or the operation (profile run).
 */
async function helpCall(args, run) {
  const words = String(args.command ?? '').trim();
  // The name of a tool: every operation of the tool, by family. A tool lists only some of them in its description.
  if (TOOLS.includes(words)) {
    const families = {};
    for (const op of opsOf(words)) (families[op.split(' ')[0]] ||= []).push(op);
    return { ok: true, data: { tool: words, ops: families, help: 'wf_query { "op": "help", "command": "<op>" } gives the fields and the call of one op' }, warnings: [], next: [] };
  }
  const r = await run('help', strip({ ...args, command: words.split(/\s+/)[0] || undefined }), { SDLC_MCP_READ: '1' });
  if (!words) return r;
  const { renderCall } = await import('../lib/ops/render.mjs');
  const calls = [];
  for (const [op, row] of registry()) {
    if (op !== words && !op.startsWith(`${words} `) && op.split(' ')[0] !== words) continue;
    const form = allOps().get(op);
    const required = form.positionals.filter((p) => p.name && p.name !== 'root' && !p.optional && !p.fixed).map((p) => p.name);
    const optional = [...form.positionals.filter((p) => p.name && p.name !== 'root' && p.optional && !p.fixed).map((p) => p.name), ...form.flags.filter((x) => x.name !== 'json').map((x) => (x.boolean ? `${x.name} (true)` : x.name))];
    let call = null;
    try { call = renderCall(op, Object.fromEntries(required.map((n) => [n, `<${n}>`]))); } catch { /* a form with no call */ }
    calls.push({ op, tool: row.tool, required, optional, call });
  }
  if (!calls.length && !r.ok) return r;
  // The help of one operation keeps the forms of that operation only, not every form of the command.
  const one = calls.length === 1 && calls[0].op === words;
  let text = typeof r.data === 'string' ? r.data : r.data ?? null;
  if (one && typeof text === 'string') {
    const blocks = text.split(/\r?\n(?=\S)/);
    const mine = blocks.filter((b) => b.replace(/\s+/g, ' ').startsWith(`${words} `) || b.replace(/\s+/g, ' ') === words);
    if (mine.length) text = mine.join('\n');
  }
  return { ...r, ok: true, data: text, calls, warnings: r.ok ? r.warnings ?? [] : [], next: [] };
}

/**
 * The longest wait of one call. The prompt cache of a sub-agent lives 5 minutes: a wait that ends
 * after that makes the agent write its whole context to the cache again, and a shorter one reads it.
 */
export const WAIT_MAX_SECONDS = 240;

/**
 * A wait holds no state in the server: a wait that ends with nothing returns the same call as
 * `next`, with the cursor of what it saw in `after`. The call is all that the agent keeps, so a
 * wait goes on after a compaction and sees each message after the cursor once.
 */
async function waitCall(op, args, run) {
  const fields = strip(args);
  if (fields.seconds !== undefined) fields.seconds = String(Math.min(Number(fields.seconds) || WAIT_MAX_SECONDS, WAIT_MAX_SECONDS));
  else if (op === 'talk wait' || op === 'decide wait') fields.seconds = String(WAIT_MAX_SECONDS);
  // A watch prints until the run ends: a call reads it once.
  if (op === 'progress watch') fields.once = true;
  const r = await run(op, fields);
  if (r.ok && r.data && typeof r.data === 'object' && r.data.state === 'waiting') {
    const again = { op, ...strip(args), ...(r.data.cursor ? { after: r.data.cursor } : {}) };
    r.next = [{ tool: 'wf_wait', arguments: again, why: 'nothing yet: call again now; the cursor keeps the place, so no message is missed' }];
  }
  return r;
}

// The jobs of the server are recorded with the run of their workflow; a job of no workflow goes
// with the jobs of the server.
const JOB_VERBS = ['status', 'logs', 'stop', 'list'];
export const SERVER_JOBS = 'mcp-jobs';
const jobSlug = (args) => (typeof args.slug === 'string' && args.slug ? args.slug : SERVER_JOBS);

/** The workflow whose run folder holds the job `id`: the server's jobs first, else SERVER_JOBS. */
function slugOfJob(root, id) {
  if (existsSync(jobFile(root, SERVER_JOBS, id))) return SERVER_JOBS;
  let names = [];
  try { names = readdirSync(dirname(runDir(root, SERVER_JOBS)), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { /* no run folder */ }
  return names.find((name) => existsSync(jobFile(root, name, id))) ?? SERVER_JOBS;
}
const jobView = (j, tail = 0) => {
  const text = tail ? tailOf(j.log, tail).tail : null;
  // An operation with JSON output (profile run): its result as data, not as text to parse.
  let result;
  if (text && j.state === 'done') { try { result = JSON.parse(text); } catch { /* text output */ } }
  return {
    job: j.id, name: j.name, op: j.op ?? null, state: j.state, ...(j.state === 'done' ? { exit: j.exit ?? null } : {}),
    ...(j.stopped ? { stopped: true } : {}), ...(j.timedOut ? { timedOut: true } : {}), startedAt: j.startedAt, ...(j.endedAt ? { endedAt: j.endedAt } : {}), log: j.log,
    ...(result !== undefined ? { result } : text ? { tail: text } : {}),
  };
};

/** Start an operation as a detached job. The same call while it runs returns that job. */
function startOpJob(op, args, ctx, caller) {
  const { root } = ctx;
  const { wait, slug: _s, ...rest } = args;
  const fields = strip({ ...rest, ...(allOps().get(op)?.positionals.some((p) => p.name === 'slug') && args.slug ? { slug: args.slug } : {}) });
  const inl = inlineFields(root, op, fields);
  if (inl.error) return fail(inl.error);
  const c = commandOf(op, inl.fields, root);
  if (c.error) return result({ ok: false, error: c.error });
  const slug = jobSlug(args);
  const checkout = args.checkout ?? root;
  const sorted = Object.fromEntries(Object.entries(fields).sort(([a], [b]) => a.localeCompare(b)));
  const key = `${op} ${JSON.stringify(sorted)} @ ${checkout}`;
  // Only the variables of the caller go into the record: never the whole env.
  const env = { SDLC_MCP: '1', ...(ctx.env ?? {}), ...(caller === 'person' ? {} : { WF_ACTOR: String(caller ?? 'unknown') || 'unknown' }) };
  let j;
  try {
    j = startJob(root, slug, { argv: [process.execPath, ...c.words], env, unset: caller === 'person' ? ['WF_ACTOR'] : null, key, by: String(caller ?? 'agent'), name: op.replace(/\s+/g, '-'), cwd: checkout });
  } catch (e) { return fail(e.message); }
  if (j.id && !j.existing) writeJob(jobFile(root, slug, j.id), { op });
  const as = String(caller ?? 'agent');
  if (ctx.tasks && j.id) return { ok: true, task: taskOf(`job~${slug}~${j.id}`, root) };
  return {
    ok: true,
    data: { ...(j.id ? jobView({ ...j, op }) : { state: j.state }), ...(j.existing ? { existing: true, note: 'the same job already runs: this is that job' } : {}) },
    warnings: [],
    next: j.id ? [
      { tool: 'wf_wait', arguments: { for: 'job', job: j.id, ...(slug === SERVER_JOBS ? {} : { slug }) }, why: 'wait for the end of the job' },
      ...(slug === SERVER_JOBS ? [] : [{ tool: 'wf_wait', arguments: { op: 'talk wait', slug, as, job: j.id }, why: 'or wait for the end of the job and the messages of the run' }]),
      { tool: 'wf_job', arguments: { op: 'status', slug, job: j.id } },
    ] : [{ tool: 'wf_job', arguments: { op: 'list', slug } }],
  };
}

/**
 * A Task, read from disk: `job~<slug>~<id>` is a job, `run~<slug>~<cursor>[~<as>]` the next
 * events of a run after the cursor, `watch~<slug>~<cursor>~~<mark>` the next events of its watch,
 * and `all~<slug>~<cursor>[~<as>]` both. A watch Task whose mark is not the newest start is stale:
 * it ends as cancelled, so a session that waits again gets each event once. Returns
 * `{ id, status, createdAt, result? }`, or null.
 */
export function taskOf(id, root) {
  const [kind, slug, ref, rawAs, mark] = String(id ?? '').split('~');
  const as = rawAs || null;
  if (!slug || !ref) return null;
  if (kind === 'watch' && mark) {
    const newest = readWatchWait(root, slug);
    if (newest && newest !== mark) return { id, createdAt: new Date().toISOString(), pollMs: 2000, status: 'cancelled' };
  }
  if (kind === 'job') {
    let j;
    try { j = jobState(root, slug, ref); } catch { return null; }
    const view = { id, createdAt: j.startedAt, pollMs: 5000 };
    if (existsSync(`${jobFile(root, slug, ref)}.task-cancel`)) return { ...view, status: 'cancelled' };
    if (j.state === 'running') return { ...view, status: 'working' };
    if (j.state === 'lost') return { ...view, status: 'failed', result: fail(`the job ${ref} was lost: its runner is gone and wrote no end`) };
    return { ...view, status: 'completed', result: { ok: j.exit === 0, data: jobView(j, 40), warnings: [], next: [] } };
  }
  if (SOURCES.includes(kind)) {
    let r;
    try { r = readRunEvents(root, slug, ref, { as: as ?? null, source: kind }); } catch { return null; }
    const view = { id, createdAt: new Date().toISOString(), pollMs: 2000 };
    if (!r.events.length) {
      // The watch can end before the run does (its limit, a restart): the wait keeps it alive.
      if (kind === 'watch') { try { keepWatchJob(root, slug); } catch { /* the wait still reads the events */ } }
      return { ...view, status: 'working' };
    }
    const again = { for: 'run', slug, cursor: r.cursor, ...(kind !== 'run' ? { source: kind } : {}), ...(as ? { as } : {}) };
    return { ...view, status: 'completed', result: { ok: true, data: { state: 'events', ...r }, warnings: [], next: [{ tool: 'wf_wait', arguments: again, why: 'handle the events, then call again for the next ones' }] } };
  }
  return null;
}

/** Cancel a Task. A job Task ends as a Task only: wf_job stop stops the job. */
export function taskCancel(id, root) {
  const [kind, slug, ref] = String(id ?? '').split('~');
  if (kind === 'job') {
    try { jobState(root, slug, ref); } catch { return false; }
    writeFileAtomic(`${jobFile(root, slug, ref)}.task-cancel`, `${new Date().toISOString()}\n`);
    return true;
  }
  return SOURCES.includes(kind) && Boolean(slug && ref);
}

/** status, logs, stop and list of the jobs of a workflow. */
function jobVerb(verb, args, ctx) {
  const { root } = ctx;
  // A job id names its job: with no slug, the job is looked for in the run folder of each workflow.
  const slug = args.slug || !args.job ? jobSlug(args) : slugOfJob(root, String(args.job));
  try {
    if (verb === 'list') return { ok: true, data: listJobs(root, slug).slice(0, Number(args.limit ?? 20)).map((j) => jobView(j)), warnings: [], next: [] };
    if (!args.job) return fail(`job ${verb} needs job: the id that the start returned`, { fix: `Call wf_job { "op": "list", "slug": "${slug}" } for the ids.` });
    if (verb === 'status') return { ok: true, data: jobView(jobState(root, slug, String(args.job)), 10), warnings: [], next: [] };
    if (verb === 'logs') {
      const j = jobState(root, slug, String(args.job));
      const t = tailOf(j.log, Math.min(Number(args.lines ?? 200), 2000));
      return { ok: true, data: { job: j.id, state: j.state, size: t.size, tail: clip(t.tail, TEXT_LIMIT, `the whole log is ${j.log}`, { fromEnd: true }) }, warnings: [], next: [] };
    }
    const stopped = stopJob(root, slug, String(args.job));
    return { ok: true, data: stopped ? jobView(stopped) : { job: String(args.job), note: 'the job was not running' }, warnings: [], next: [] };
  } catch (e) { return fail(e.message); }
}

/** The fields of a call that are arguments of the form: no op, no checkout. */
function strip(args) {
  const { op, checkout, items, ...fields } = args;
  for (const [k, v] of Object.entries(fields)) if (typeof v === 'number') fields[k] = String(v);
  // Inline content keeps its shape: inlineFields writes it to a file.
  for (const k of ['records', 'found', 'entries', 'change', 'ac']) if (args[k] !== undefined) fields[k] = args[k];
  return fields;
}

export { allOps };
