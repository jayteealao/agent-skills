// How a comment on an artifact reaches the agent that works in the repo.
//
// The comment files are the only queue: a comment waits until it has an answer, and to read it
// takes nothing away. This module says what waits, for whom, and by which way it gets there:
//
//   a running session    a note on its next wf tool result, and at the end of its turn (Stop hook)
//   a session that waits `artifact wait` ends when the person presses Send
//   Codex, idle          `codex queue` puts one message in the session
//   pi, idle             the pi extension sends one message
//   no session           the next session that starts in the project gets the note
//
// A note holds the id of the artifact and a count, never the words of the person: the agent reads
// those with `artifact comments`, inside their fence. No separate agent is ever started: with no
// session, the comment waits, and the viewer says so.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { listArtifacts, localDir, readHead } from './artifacts.mjs';
import { writeJson } from './design-surface.mjs';
import { codexEnv } from './drive-detach.mjs';
import { codexEntry } from './drive.mjs';
import { commentsDir, readThreads, waitingThreads } from './page-comments.mjs';
import { pidAlive } from './proc.mjs';
import { runRoot } from './records-root.mjs';

const readJson = (p) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return null; } };
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const safe = (s) => String(s).replace(/[^A-Za-z0-9_.-]+/g, '_').slice(0, 80);

/** The sessions of a project whose host process is alive: `[{ sessionId, hostPid, agentHost, at }]`, the newest first. */
export function liveSessions(root, { alive = pidAlive } = {}) {
  let names = [];
  try { names = readdirSync(runRoot(root)).filter((n) => /^session-\d+\.json$/.test(n)); } catch { return []; }
  return names.map((n) => readJson(join(runRoot(root), n))).filter((s) => s?.sessionId && Number.isInteger(s.hostPid) && alive(s.hostPid))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

const waitsDir = (root) => join(localDir(root), 'waits');
const waitFile = (root, session) => join(waitsDir(root), `${safe(session ?? 'none')}.json`);
/** The waits that run now: `[{ session, pid, id }]`. */
export function liveWaits(root, { alive = pidAlive } = {}) {
  let names = [];
  try { names = readdirSync(waitsDir(root)); } catch { return []; }
  return names.map((n) => readJson(join(waitsDir(root), n))).filter((w) => w && alive(w.pid));
}

/**
 * Who works on an artifact now: `{ state, host, session, text }`. The session that published it
 * last comes first; with that one gone, any open session of the project takes its comments.
 *   waits    a session waits for exactly this
 *   queue    a Codex session takes a message at once
 *   open     a session is open and takes the note at its next step
 *   none     no session: the comment waits for the next one
 */
export function listenerOf(root, head, { sessions = liveSessions(root), waits = liveWaits(root) } = {}) {
  const wait = waits.find((w) => w.session === head?.session) ?? waits.find((w) => !w.id || w.id === head?.id);
  if (wait) return { state: 'waits', host: head?.host ?? 'claude', session: wait.session ?? null };
  const own = sessions.find((s) => s.sessionId === head?.session);
  const s = own ?? sessions[0];
  if (s) return { state: s.agentHost === 'codex' ? 'queue' : 'open', host: s.agentHost ?? 'claude', session: s.sessionId };
  // Codex keeps a closed thread, and gives it the message when the person opens it again.
  if (head?.host === 'codex' && head.session) return { state: 'queue', host: 'codex', session: head.session };
  return { state: 'none', host: null, session: null };
}

/**
 * The artifacts with comments that wait: `[{ id, title, live, threads, drafts }]`. With a
 * `session`, only those that this session takes: its own, and those whose session is gone.
 */
export function pendingComments(root, { session = null, sessions = null } = {}) {
  const out = [];
  let alive = sessions;
  for (const a of listArtifacts(root, { asked: true })) {
    if (!existsSync(commentsDir(root, a.id))) continue;
    const all = readThreads(root, a.id);
    const threads = waitingThreads(all);
    if (!threads.length) continue;
    if (session && a.session && a.session !== session) {
      alive ??= liveSessions(root);
      if (alive.some((s) => s.sessionId === a.session)) continue;
    }
    out.push({ id: a.id, title: a.title, live: a.live, ...(a.asked ? { asked: true } : {}), threads, drafts: all.filter((t) => t.state === 'draft').length });
  }
  return out;
}

/** The note about what waits: ids and counts only. Null when nothing waits. `fresh` counts only comments that no agent read yet. */
export function commentsNote(pending, { fresh = false } = {}) {
  const rows = pending.map((p) => ({ ...p, threads: fresh ? p.threads.filter((t) => t.state === 'sent') : p.threads })).filter((p) => p.threads.length);
  if (!rows.length) return null;
  const list = rows.slice(0, 4).map((p) => (p.asked ? `a request for a new artifact, ${p.id}` : `${plural(p.threads.length, 'comment')} on ${p.id}`)).join(', ');
  return `The person sent ${list}${rows.length > 4 ? ` and ${rows.length - 4} more artifacts` : ''}. Read them with artifact comments (wf_query { "op": "artifact comments", "id": "${rows[0].id}" }), make the change, and answer each one with artifact put or artifact reply. The guide is reference/artifact.md of the wf skill.`;
}

/** A mark of what a note told a session last, so that the same comments make one note and not one for each call. */
const toldFile = (root, session, way) => join(localDir(root), 'told', `${safe(session ?? 'none')}-${way}.json`);
const markOf = (pending) => pending.flatMap((p) => p.threads.map((t) => `${p.id}/${t.id}/${t.sentAt}`)).sort().join('|');
/**
 * The note for a session by one way (`tool`, `stop`, `start`), or null when it had this note
 * already or nothing waits. Never throws: a note is a help.
 */
export function noteFor(root, session, way, { fresh = true } = {}) {
  try {
    // A new session also hears of comments that came with the records from another computer.
    if (way !== 'start' && !existsSync(join(localDir(root), 'sent.json'))) return null;
    const pending = pendingComments(root, { session });
    const text = commentsNote(pending, { fresh });
    if (!text) return null;
    const mark = markOf(pending);
    const file = toldFile(root, session, way);
    if (readJson(file)?.mark === mark) return null;
    writeJson(file, { mark, at: new Date().toISOString() });
    return text;
  } catch { return null; }
}

/** The fixed text of a message that a script puts in a session. It says that a script wrote it. */
export const wakeText = (pending) => `[sdlc-workflow artifacts] This message was written by a script of wf, because the person pressed Send in the artifact viewer. ${commentsNote(pending) ?? 'Comments wait on an artifact.'}`;

/** Queue one message for a Codex session, with no wait of the server for it: `{ ok, reason }`. */
export function queueCodex(thread, text, { entry = codexEntry(), run = spawn, ms = 60_000 } = {}) {
  if (!entry) return Promise.resolve({ ok: false, reason: 'the codex command is not on this computer' });
  return new Promise((ok) => {
    let said = '';
    const child = run(entry.cmd, [...entry.pre, 'queue', '--thread', thread, '--message', text], { env: codexEnv(process.env), windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    const t = setTimeout(() => { child.kill(); ok({ ok: false, reason: 'codex did not answer in time' }); }, ms);
    child.stderr?.on('data', (d) => { said = (said + d).slice(-2000); });
    child.on('error', (e) => { clearTimeout(t); ok({ ok: false, reason: e.message }); });
    child.on('close', (code) => { clearTimeout(t); ok(code === 0 ? { ok: true } : { ok: false, reason: said.trim().split(/\r?\n/).at(-1) || `exit ${code}` }); });
  });
}

const queued = new Map();
/**
 * The person pressed Send. Tell the session that takes the comments, once for each press.
 * Returns the listener, with `ok` and `reason` when a message was tried. A wait of a session ends
 * by itself, and an open session gets the note at its next step.
 */
export async function deliver(root, id, { queue = queueCodex, sessions = undefined } = {}) {
  const head = readHead(root, id);
  // The note of a tool result looks for this file first: a project with no sent comment costs nothing.
  writeJson(join(localDir(root), 'sent.json'), { id, at: new Date().toISOString() });
  const to = listenerOf(root, head, sessions ? { sessions } : {});
  if (to.state !== 'queue') return to;
  const pending = pendingComments(root).filter((p) => p.id === id);
  if (!pending.length) return to;
  // Two presses in a short time are one message: the message names what waits, not what was sent.
  const key = `${to.session}/${id}`;
  if (Date.now() - (queued.get(key) ?? 0) < 1500) return { ...to, ok: true };
  queued.set(key, Date.now());
  const r = await Promise.resolve(queue(to.session, wakeText(pending))).catch((e) => ({ ok: false, reason: e.message }));
  return r.ok ? { ...to, ok: true } : { ...to, state: 'none', ok: false, reason: `the message to Codex failed: ${String(r.reason).slice(0, 200)}` };
}

/**
 * Wait until the person sends comments that no agent has read: `{ state: 'comments' | 'waiting' |
 * 'none', pending }`. It ends at once when some wait already. The wait is registered, so the viewer can
 * say that a session listens.
 */
export async function waitComments(root, { id = null, session = null, seconds = 540, poll = 700, now = Date.now, sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)) } = {}) {
  // In a project with no artifact nobody can press Send.
  if (!listArtifacts(root, { asked: true }).length) return { state: 'none', pending: [] };
  const file = waitFile(root, session);
  const until = now() + seconds * 1000;
  writeJson(file, { session, pid: process.pid, id, at: new Date().toISOString() });
  const drop = () => rmSync(file, { force: true });
  process.once('exit', drop);
  try {
    let seen = null;
    for (;;) {
      // The folder time of the comments changes with each event: nothing is read while it stands still.
      const stamp = (id ? [id] : listArtifacts(root, { asked: true }).map((a) => a.id)).map((x) => { try { return statSync(commentsDir(root, x)).mtimeMs; } catch { return 0; } }).join();
      if (stamp !== seen) {
        seen = stamp;
        const pending = pendingComments(root, { session }).filter((p) => (!id || p.id === id) && p.threads.some((t) => t.state === 'sent'));
        if (pending.length) return { state: 'comments', pending };
      }
      if (now() >= until) return { state: 'waiting', pending: [] };
      await sleep(poll);
    }
  } finally { drop(); process.removeListener('exit', drop); }
}

/** What the viewer says about the way of a comment, in the words of the person. */
export function listenerText(to) {
  const host = { claude: 'Claude', codex: 'Codex', pi: 'pi' }[to?.host] ?? 'the agent';
  if (to?.reason) return `Saved, but not delivered: ${to.reason}. It waits for the next session in this project.`;
  if (to?.state === 'waits') return `Sent. ${host} is waiting for it in this project.`;
  if (to?.state === 'queue') return `Sent. ${host} gets it in its session.`;
  if (to?.state === 'open') return `Saved. ${host} is open in this project, and takes it at its next step.`;
  return 'Saved. No session is open in this project now. The next one takes it.';
}
