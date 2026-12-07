// What an agent of a run is told on the result of a call that it makes anyway: the messages for it
// that it has not read, the redirects of the session that it has not answered, and the steers of
// the person that came after its stage began. A running agent cannot be interrupted, so each
// such result is a reading point (lib/talk.mjs).
import { existsSync } from 'node:fs';

import { cleanScope, liveDecisions, readDecisions } from './decisions.mjs';
import { runNotices } from './progress.mjs';
import { readDoc } from './records.mjs';
import { stageFileOf } from './stage-done.mjs';
import { readSteps } from './steps.mjs';
import { messagesOf, readTalk, rootOf, unreadFor } from './talk.mjs';

/** The kind of a post of the session that changes the course of an agent: it wants `done:` or `cannot:`. */
export const REDIRECT = 'redirect';
/** The kind of a post that asks an agent for work (an issue delivered to a slice is one). */
export const REQUEST = 'request';
const ANSWER_RE = /^\s*(done|cannot):/i;
const short = (s, n = 120) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };

/**
 * The notice of the unread messages of an actor, or null when it has none:
 * `2 unread for implement:api: T-14 from session (redirect), T-15 from verify:api. Run talk read before your next edit.`
 * It names ids, senders and kinds, never the text.
 */
export function unreadNotice(events, actor) {
  if (!actor) return null;
  const { messages, pings } = unreadFor(events, actor);
  const items = [
    ...messages.map((m) => `${m.id} from ${m.by}${m.kind && m.kind !== 'info' ? ` (${m.kind})` : ''}`),
    ...pings.map((p) => `a ping of ${p.of} from ${p.by}`),
  ];
  if (!items.length) return null;
  return `${items.length} unread for ${actor}: ${items.join(', ')}. Run talk read before your next edit.`;
}

/**
 * The notice of the runs of a project for the first call that a session makes after the wf server
 * starts (a reload, a restart): the runs that `sessionId` launched, and the live or dead runs that
 * record no session, each with what to do (lib/progress.mjs runNotices). Null when none needs a
 * word. Never throws.
 */
export function runsNoticeOf(root, { sessionId = null } = {}) {
  try { return runNotices(root, { sessionId, own: true }).text; } catch { return null; }
}

/** The notice of the actor in the folder of a workflow, or null. Never throws. */
export function unreadNoticeIn(dir, actor) {
  try { return existsSync(dir) ? unreadNotice(readTalk(dir), actor) : null; } catch { return null; }
}

/**
 * The redirects of the session to an actor that the actor has not answered: a post of kind
 * redirect for it, open, with no reply of the actor in its thread that starts `done:` or `cannot:`.
 */
export function openRedirects(events, actor) {
  const posts = messagesOf(events);
  const sliceOf = (a) => (a.includes(':') ? a.slice(a.indexOf(':') + 1) : null);
  const out = [];
  for (const m of posts.values()) {
    if (m.kind !== REDIRECT || m.re || m.closed) continue;
    if (!(m.to ?? []).some((t) => t === actor || t === 'all' || t === sliceOf(actor))) continue;
    const answered = [...posts.values()].some((r) => r.by === actor && r.re && rootOf(posts, r.id)?.id === m.id && ANSWER_RE.test(r.text));
    if (!answered) out.push({ id: m.id, by: m.by, text: m.text });
  }
  return out;
}

/**
 * The requests for an actor that it has not answered: a post of kind request to it (or to its bare
 * slice), whose thread is open, with no later reply of the actor in the thread that starts
 * `done:` or `cannot:`. An issue delivered to a slice is such a request, posted in the thread of
 * the issue (lib/issue-apply.mjs).
 */
export function openRequests(events, actor) {
  const posts = messagesOf(events);
  const slice = actor.includes(':') ? actor.slice(actor.indexOf(':') + 1) : null;
  const num = (id) => Number(String(id).replace(/^\D+/, '')) || 0;
  const out = [];
  for (const m of posts.values()) {
    if (m.kind !== REQUEST || m.by === actor || m.closed) continue;
    if (!(m.to ?? []).some((t) => t === actor || (slice && t === slice))) continue;
    const root = rootOf(posts, m.id);
    if (root?.closed) continue;
    const answered = [...posts.values()].some((r) => r.by === actor && r.re && num(r.id) > num(m.id) && rootOf(posts, r.id)?.id === root?.id && ANSWER_RE.test(r.text));
    if (!answered) out.push({ id: m.id, by: m.by, text: m.text });
  }
  return out;
}

/**
 * The time the current run of the implement of a slice began: the first step start after its last
 * complete. Null before its first step.
 */
export function stageStartOf(dir, slice) {
  const rows = readSteps(dir).filter((r) => r.slice === slice);
  let from = 0;
  rows.forEach((r, i) => { if (r.event === 'complete') from = i + 1; });
  return rows.slice(from).find((r) => r.event === 'start')?.at ?? null;
}

/**
 * The live steers of a slice (its own and the slug-wide ones) written after `since`, oldest first,
 * and the answers of the person written for that slice: `decide add --slice <slice>` with no
 * --kind is an answer, and it binds the running implement as a steer does.
 */
export function lateSteers(dir, slice, since) {
  if (!since) return [];
  const t = Date.parse(since);
  if (!Number.isFinite(t)) return [];
  let list = [];
  try { list = readDecisions(dir); } catch { return []; }
  return liveDecisions(list, { slice }, { kind: 'steer,answer' })
    .filter((e) => e.kind === 'steer' || (e.by === 'person' && cleanScope(e.scope).slice === slice))
    .filter((e) => Date.parse(e.at ?? '') > t)
    .map((e) => ({ id: e.id, at: e.at, answer: e.answer }));
}

/** The line of a late steer, for a step result. */
export const lateSteerLine = (s) => `steer ${s.id} came after this stage began: "${short(s.answer)}". Honour it, and name ${s.id} in ## Steers honoured of the implement record.`;

/** The ids that the `## Steers honoured` section of a record names. */
export function steersHonoured(text) {
  const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
  const at = lines.findIndex((l) => /^##\s+steers honou?red\b/i.test(l));
  if (at < 0) return new Set();
  let end = at + 1;
  while (end < lines.length && !/^#{1,2}\s/.test(lines[end])) end += 1;
  return new Set(lines.slice(at + 1, end).join('\n').match(/\bD-\d+\b/g) ?? []);
}

/**
 * The implement record of a slice, in either records layout: `05-implement-<slice>.md`, or
 * `05-implement.md` when the workflow keeps un-suffixed stage files (`stageFileOf` holds the rule).
 */
export const implementNameOf = (dir, slice) => stageFileOf(dir, '05-implement', slice);

/** The late steers of a slice that its implement record does not name. */
export function unhonouredSteers(dir, slice, since) {
  const late = lateSteers(dir, slice, since);
  if (!late.length) return [];
  const named = steersHonoured(readDoc(dir, implementNameOf(dir, slice))?.body ?? '');
  return late.filter((s) => !named.has(s.id));
}

