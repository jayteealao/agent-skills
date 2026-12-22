#!/usr/bin/env node
// The wf MCP server: stdio JSON-RPC, one JSON message per line, no dependencies. It speaks the
// `initialize` handshake (2025-11-25) and the 2026-07-28 form with `server/discover`. Its stdout
// carries only the protocol; logs go to stderr. Each call runs in a worker process
// (lib/ops/invoke.mjs), so the server holds no state that a restart loses.
import readline from 'node:readline';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainModule } from '../lib/proc.mjs';
import { resolveProjectRoot } from '../lib/project-root.mjs';
import { noteFor } from '../lib/artifact-inbox.mjs';
import { BEAT_MS, callerOf, takeCaller, writeBeat } from '../lib/mcp-callers.mjs';
import { callTool, taskOf, taskCancel, toolList } from './tools.mjs';
import { runsNoticeOf } from '../lib/talk-notice.mjs';
import { buildId, readClaudeInstalls, readCodexInstalls, versionVerdict } from '../lib/doctor.mjs';

const PLUGIN_ROOT = fileURLToPath(new URL('..', import.meta.url));
const VERSION = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'package.json'), 'utf8')).version;
const BUILD = buildId(PLUGIN_ROOT);
const MODERN = '2026-07-28';
export const TASKS = 'io.modelcontextprotocol/tasks';
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26'];
// The call sheet: which tool fits which job, and the calls that agents make most, in their exact
// form. Claude Code loads it at the start of every session, also when the tools are deferred, and
// cuts it at 4,096 characters (tests/unit/mcp-ops.test.mjs). wf_query help holds the rest.
export const INSTRUCTIONS = [
  'The wf tools run /wf: use them, not a shell call of wf.mjs. An op is the words of the CLI ("step done"); a tool also takes its last words ("done"). A result has `next` when there are calls to make after it. A write of records or steps returns `after`, the state it changed: it needs no read back. A read gives a summary; `full: true` gives all of it. A result over 12,000 characters comes in pages: its `next` reads the next one.',
  'Start: wf_context { "slug", "stage" } gives the brief and its ready calls; wf_context { "argv": ["<word>", …] } runs the /wf words.',
  'Read, several in one call: wf_read { "slug", "items": [{ "op": "record get", "name": ["index", "03-slice"] }, { "op": "decide list" }, { "op": "findings list", "open": true }] }. Read with code: wf_query { "slug", "code": "return wf.findings.list().filter((f) => f.severity === \'HIGH\')" }; wf.help(\'findings\') lists the functions.',
  'Write records: wf_run { "op": "record set", "slug", "name": "03-slice", "path": ["slices[s4].status=in-progress", "slices[s5].status=in-progress"] } (several paths, one call); wf_run { "op": "slice drop", "slug", "slice", "reason" }; wf_run { "op": "findings set", "slug", "id", "status", "commit" }; wf_run { "slug", "code": "…" } makes several writes with code.',
  'Steps of a slice, several in order: wf_step { "slug", "slice", "steps": [{ "op": "start", "n": 4, "title": "Docs" }, { "op": "done", "n": 4, "no-change": true }] }; wf_step { "op": "done_next", "slug", "slice", "n", "sha": "HEAD", "next_title" } ends step n (sha, or "no-change": true) and starts n + 1.',
  'Decisions: wf_decide { "op": "decide add", "slug", "key", "question", "answer", "by": "stage" } records a choice of your own; "entries": [{ "key", "question", "answer", "by" }, …] records several. A question for the person: wf_decide { "op": "decide hold", "slug", "key", "question", "options": "a|b", "recommended" }, then wf_wait { "op": "decide wait", "slug", "key" }.',
  'Long work: wf_job { "op": "profile run", "suite": "fast" } starts a job and returns its id; wf_wait { "for": "job", "job": "<id>" } waits for its end; wf_wait { "for": "run", "slug", "cursor" } waits for the next event of a run. Call a wait again with its `next` until it ends.',
  'Git, GitHub, servers and worktrees: wf_act. An answer or a steer that the person picked in AskUserQuestion records with wf_decide { "op": "decide add", "by": "person" } and the question as asked: the answer log proves it, and the person is not asked again. The main session records the other choices of the person (an answer or a steer typed in the chat, an approval) with wf_person, and the host asks the person to confirm it; a sub-agent never calls it, it holds the question. No other call writes in the name of the person.',
  'A fault or a gap of wf itself (a tool that fails, a doc that the code contradicts, a missing option): wf_run { "op": "report add", "slug", "kind": "bug|docs|feature|friction", "title", "body" }, then go on. The person decides what is built.',
  'Help: wf_query { "op": "help", "command": "<word or op>" } gives the tool, the fields and the call of each op. A call with a wrong field fails with the field it most likely means and the corrected `call`.',
].join('\n');

const root = () => resolveProjectRoot(process.env.CLAUDE_PROJECT_DIR || process.cwd());
const log = (...a) => process.stderr.write(`wf-mcp: ${a.join(' ')}\n`);
const send = (o) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...o })}\n`);

/** The most characters of one result; a larger one comes in pages. */
export const PAGE_LIMIT = 12_000;
/**
 * The most characters of a brief: the stage reads it whole before it acts, so it is not paged
 * below this. Its budgets (lib/brief.mjs) keep it far under; this guards against a runaway.
 */
export const WHOLE_LIMIT = 80_000;

/** True for a call that is read whole: a brief (wf_context with op brief, or a stage and no op), or the evidence of a slice. */
const wholeRead = (call) => (call?.name === 'wf_context' && (call.args?.op === 'brief' || (Boolean(call.args?.stage) && !call.args?.op && !call.args?.argv)))
  // The evidence of a slice is read whole by its reviewer too.
  || (call?.name === 'wf_query' && /^(progress )?evidence$/.test(String(call.args?.op ?? '')));

/** The argument of a call that asks for a later page: the index of the first item, or of the first character. */
export const PAGE_ARG = 'pageFrom';

/**
 * One page of a result over PAGE_LIMIT characters. A list (the data, or the largest list of the
 * data) gives the items that fit from `pageFrom`; anything else gives its text from that
 * character, cut at a line end. `page` says how many there are, and `next` is the same call for
 * the next page. `call` is `{ name, args }` of the tool call, or null for a Task.
 */
export function pageOf(r, call = null) {
  const LIMIT = wholeRead(call) ? WHOLE_LIMIT : PAGE_LIMIT;
  if (JSON.stringify(r).length <= LIMIT) return r;
  const from = Math.max(0, Math.floor(Number(call?.args?.[PAGE_ARG]) || 0));
  const again = (to) => (call ? [{ tool: call.name, arguments: { ...call.args, [PAGE_ARG]: to }, why: 'the next page of this result' }] : []);
  const said = (what) => `the result is larger than ${LIMIT} characters, so it comes in pages: this is ${what}; ask for less (a filter, a section, --limit) or call next for the next page`;
  // The list to page: the data itself, or its largest list field.
  let key = null;
  let list = Array.isArray(r.data) ? r.data : null;
  if (!list && r.data && typeof r.data === 'object') {
    const big = Object.entries(r.data).filter(([, v]) => Array.isArray(v) && v.length).sort((a, b) => JSON.stringify(b[1]).length - JSON.stringify(a[1]).length)[0];
    if (big) [key, list] = big;
  }
  const withData = (data, page, to, count, what) => ({ ...r, data, page, warnings: [...(r.warnings ?? []), said(what)], next: to < count ? again(to) : r.next ?? [] });
  if (list && from < list.length) {
    const build = (items) => (key === null ? items : { ...r.data, [key]: items });
    const pageTo = (to) => withData(build(list.slice(from, to)), { of: key ? `data.${key}` : 'data', count: list.length, from, to }, to, list.length,
      `items ${from + 1} to ${to} of ${list.length}${key ? ` of data.${key}` : ''}`);
    let to = from;
    while (to < list.length && JSON.stringify(pageTo(to + 1)).length <= LIMIT) to += 1;
    if (to > from) return pageTo(to);
  }
  // Text: the data as it is, or its JSON text, from the character `from`, cut at a line end.
  const body = typeof r.data === 'string' ? r.data : JSON.stringify(r.data, null, 1);
  let n = LIMIT - 1500;
  let to;
  let out;
  for (;; n = Math.floor(n * 0.8)) {
    to = Math.min(body.length, from + n);
    // Cut at the last line end, unless it is in the first half of the window: a long line
    // (a string of the JSON on one line) is cut in its middle, so a page is never nearly empty.
    const nl = body.lastIndexOf('\n', to);
    if (to < body.length && nl > from && nl + 1 - from >= (to - from) / 2) to = nl + 1;
    out = withData(body.slice(from, to), { of: 'characters', count: body.length, from, to }, to, body.length, `characters ${from} to ${to} of ${body.length}`);
    if (JSON.stringify(out).length <= LIMIT || n < 1000) break;
  }
  return out;
}

/**
 * The tool result: the JSON as text, in pages over PAGE_LIMIT. The tools declare no output
 * schema, so the spec asks for no structured content (MCP 2025-06-18, "Structured Content":
 * a server SHOULD send the same JSON as text too). A client that shows both to the model would
 * read each result twice, so only the text goes out.
 */
export function toolResult(r, call = null) {
  return { content: [{ type: 'text', text: JSON.stringify(pageOf(compactResult(r, call), call)) }], isError: !r.ok };
}

/** The tools whose results come in their compact form: a wait is polled often, and a read is read once. */
const COMPACT_TOOLS = new Set(['wf_wait', 'wf_query']);

/**
 * The compact form of a result of wf_wait or wf_query (`full: true` keeps the whole): no empty
 * `warnings` or `next`, and a wait that saw nothing gives its state and cursor, with no empty list
 * of events. The data is not changed otherwise.
 */
export function compactResult(r, call = null) {
  if (!r || typeof r !== 'object' || !COMPACT_TOOLS.has(call?.name) || call?.args?.full) return r;
  const { warnings, next, ...rest } = r;
  const out = { ...rest, ...(warnings?.length ? { warnings } : {}), ...(next?.length ? { next } : {}) };
  const d = out.data;
  if (d && typeof d === 'object' && !Array.isArray(d) && d.state === 'waiting' && Array.isArray(d.events) && !d.events.length) {
    const { events, ...left } = d;
    out.data = left;
  }
  return out;
}

/** The view of a Task: its state now, and the result of the call at its end. */
function taskView(t, projectRoot) {
  const now = t.id ? taskOf(t.id, projectRoot) ?? t : t;
  return { taskId: now.id, status: now.status, createdAt: now.createdAt, lastUpdatedAt: new Date().toISOString(), ttlMs: 24 * 3600_000, pollIntervalMs: now.pollMs ?? 2000, ...(now.result ? { result: toolResult(now.result) } : {}) };
}

// The runs of the project are checked once per server start, on the first call of a session (not
// of a sub-agent): after a reload, the session learns again of the runs it launched. A reload does
// not wake an idle client; the notice comes with the next call.
let runsChecked = false;

/** The result with the runs notice of the first call of a session, as a warning (the talk notice pattern). */
export function withRunsNotice(r, identity, { rootDir = root(), env = process.env, notice = runsNoticeOf } = {}) {
  if (runsChecked || callerOf(identity).startsWith('agent:')) return r;
  runsChecked = true;
  const text = notice(rootDir, { sessionId: identity?.session_id ?? env.CLAUDE_CODE_SESSION_ID ?? null });
  return text ? { ...r, warnings: [...(r.warnings ?? []), text] } : r;
}

/** The result with a note when the person sent comments on an artifact since the last note. A sub-agent gets none. */
export function withCommentsNote(r, identity, { rootDir = root(), env = process.env, note = noteFor } = {}) {
  if (callerOf(identity).startsWith('agent:')) return r;
  const text = note(rootDir, identity?.session_id ?? env.CLAUDE_CODE_SESSION_ID ?? null, 'tool');
  return text ? { ...r, warnings: [...(r.warnings ?? []), text] } : r;
}

/** Forget the check of the runs, as a new server start does (tests). */
export const resetRunsCheck = () => { runsChecked = false; };

/**
 * The version installed beside the tree that this server runs from, when it is newer, else null.
 * The tree itself may have been written again (a path install, a dev checkout): its package.json
 * or BUILD_SHA then differ from what the server read at its start. A host that keeps one folder
 * per version (the plugin caches of Claude Code and Codex, as doctor reads them) has a newer
 * folder beside this one, counted only when it applies to this project (installApplies). A version
 * that cannot be read says nothing.
 */
export function installedNewer({ pluginRoot = PLUGIN_ROOT, version = VERSION, build = BUILD, projectRoot = null, installs = () => [...readClaudeInstalls(), ...readCodexInstalls().installs] } = {}) {
  let now = null;
  try { now = JSON.parse(readFileSync(join(pluginRoot, 'package.json'), 'utf8')).version ?? null; } catch { now = null; }
  if (now && versionVerdict(version, now) === 'behind') return now;
  const nowBuild = buildId(pluginRoot);
  if (now === version && build && nowBuild && nowBuild !== build) return `${now} (${nowBuild.slice(0, 8)})`;
  const key = (p) => { const r = resolve(p); return process.platform === 'win32' ? r.toLowerCase() : r; };
  const home = key(dirname(resolve(pluginRoot)));
  let rows = [];
  try { rows = installs(); } catch { rows = []; }
  const newer = rows.filter((r) => r?.installPath && r.version && installApplies(r, projectRoot) && key(dirname(resolve(r.installPath))) === home && versionVerdict(version, r.version) === 'behind').map((r) => r.version);
  return newer.reduce((a, b) => (a == null || versionVerdict(a, b) === 'behind' ? b : a), null);
}

/**
 * True when an install row (lib/doctor.mjs) is one that a session of the project at `projectRoot`
 * loads: a Claude Code install of user scope, or of project or local scope for this project; a
 * Codex install that config.toml enables. Any other row, or one that does not say, is not counted.
 */
export function installApplies(row, projectRoot) {
  const key = (p) => { const r = resolve(p); return process.platform === 'win32' ? r.toLowerCase() : r; };
  if (row?.host === 'claude') {
    if (row.scope === 'user') return true;
    return ['project', 'local'].includes(row.scope) && !!row.projectPath && !!projectRoot && key(row.projectPath) === key(projectRoot);
  }
  if (row?.host === 'codex') return row.enabled === true;
  return false;
}

// The server keeps the code it started with: a newer install is used only after a restart of the
// session, which is the host's. The session is told once; the check runs at most once a minute.
let versionWarned = false;
let versionCheckedAt = 0;

/** The result with a warning when a newer wf is installed than the one this server runs, once per session. */
export function withVersionNotice(r, identity, { now = Date.now(), newer = () => installedNewer({ projectRoot: root() }), version = VERSION } = {}) {
  if (versionWarned || callerOf(identity).startsWith('agent:') || now - versionCheckedAt < 60_000) return r;
  versionCheckedAt = now;
  const v = newer();
  if (!v) return r;
  versionWarned = true;
  return { ...r, warnings: [...(r.warnings ?? []), `the wf tools run ${version}; ${v} is installed: restart the session to use it`] };
}

/** Forget the version check, as a new server start does (tests). */
export const resetVersionCheck = () => { versionWarned = false; versionCheckedAt = 0; };

export async function handle(m) {
  const meta = m.params?._meta ?? {};
  const modern = meta['io.modelcontextprotocol/protocolVersion'] === MODERN;
  const ok = (result) => ({ id: m.id, result: modern ? { resultType: 'complete', ...result } : result });
  const err = (code, message) => ({ id: m.id, error: { code, message } });
  switch (m.method) {
    case 'server/discover':
      return ok({ supportedVersions: [MODERN, ...LEGACY], capabilities: { tools: {}, extensions: { [TASKS]: {} } }, serverInfo: { name: 'wf', version: VERSION }, instructions: INSTRUCTIONS, ttlMs: 0, cacheScope: 'private' });
    case 'initialize': {
      const asked = m.params?.protocolVersion;
      return ok({ protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0], capabilities: { tools: {} }, serverInfo: { name: 'wf', version: VERSION }, instructions: INSTRUCTIONS });
    }
    case 'ping': return ok({});
    // Tasks are read from disk: a restart of the server loses none.
    case 'tasks/get': {
      const t = taskOf(m.params?.taskId, root());
      return t ? ok(taskView(t, root())) : err(-32602, `no task ${m.params?.taskId}`);
    }
    case 'tasks/cancel': return taskCancel(m.params?.taskId, root()) ? ok({}) : err(-32602, `no task ${m.params?.taskId}`);
    case 'tools/list': return ok({ tools: toolList(), ...(modern ? { ttlMs: 0, cacheScope: 'private' } : {}) });
    case 'tools/call': {
      const name = m.params?.name;
      try {
        // A client that runs Tasks gets a job or a run wait as a Task, which it reads with tasks/get.
        const tasks = modern && meta['io.modelcontextprotocol/clientCapabilities']?.extensions?.[TASKS] !== undefined;
        // Who calls, from the row that the PreToolUse hook wrote for this call (lib/mcp-callers.mjs).
        const identity = takeCaller(meta['claudecode/toolUseId']);
        // A later page runs the same call: the page argument is the server's, not the operation's.
        const args = m.params?.arguments ?? {};
        const { [PAGE_ARG]: _page, ...opArgs } = args;
        const r = await callTool(name, opArgs, { root: root(), tasks, caller: callerOf(identity), identity });
        if (r.task) return ok({ ...taskView(r.task, root()), ...(modern ? { resultType: 'task' } : {}) });
        return ok(toolResult(withVersionNotice(withCommentsNote(withRunsNotice(r, identity), identity), identity), { name, args }));
      } catch (e) {
        log('call failed', name, e.stack ?? e.message);
        return ok(toolResult({ ok: false, error: { message: e.message, who: 'person', fix: 'Report this error: it is a defect of the wf server.' } }));
      }
    }
    default: return m.id === undefined ? null : err(-32601, `method not found: ${m.method}`);
  }
}

export function serve(input = process.stdin) {
  const rl = readline.createInterface({ input });
  // The beat of this session's server: the shell note of the hook needs a live server.
  const session = process.env.CLAUDE_CODE_SESSION_ID;
  if (session) {
    writeBeat(session);
    setInterval(() => writeBeat(session), BEAT_MS).unref();
  }
  rl.on('line', async (line) => {
    if (!line.trim()) return;
    let m;
    try { m = JSON.parse(line); } catch { send({ id: null, error: { code: -32700, message: 'parse error' } }); return; }
    if (m.id === undefined) return;
    const reply = await handle(m);
    if (reply) send(reply);
  });
  rl.on('close', () => process.exit(0));
}

if (isMainModule(import.meta.url)) serve();
