// The presence of the person in a project, on this computer: when they last interacted, and the
// away window. The files are run files of this computer, in <root>/.ai/run/, never committed:
//
//   last-prompt.json   what the person last typed in a Claude Code session (the UserPromptSubmit
//                      hook): { at, session, wf, recent: [{ at, session, wf }] }. `wf` holds the
//                      words of a prompt that starts with `wf` or `/wf`, and nothing else of it.
//   last-person.json   the last interactive /wf dispatch, on every host: { at, recent: [at] }.
//   away.json          the away window of the project: { since, until?, by, ended? }.
//
// One away window per project, not per session: the watch has no session, a detached driver
// loses the thread variables, and `decide hold` runs in sub-agents. Any interaction of the person
// after `since` ends the window, on any host, and so does its `until`; nothing has to clear it.
// The answers of the host question tool (lib/answers.mjs) count as interactions too.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { appendRecord, writeFileAtomic } from './atomic-write.mjs';
import { readAnswerEvents } from './answers.mjs';
import { runRoot } from './records-root.mjs';

export const PROMPT_FILE = 'last-prompt.json';
export const PERSON_FILE = 'last-person.json';
export const AWAY_FILE = 'away.json';
/** The prompts and dispatches that each file keeps. */
const KEEP = 10;
/** How far back a typed `wf <key>` still stands for the person's request, in the same session. */
export const PROMPT_WINDOW_MS = 10 * 60_000;
/** The interactions of the current exchange: the since-away view starts before them. */
export const CURRENT_MS = 2 * 60_000;

const iso = (t) => new Date(t).toISOString();
const ms = (v) => { const t = Date.parse(String(v ?? '')); return Number.isFinite(t) ? t : null; };
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };

function writeRun(root, name, value) {
  const dir = runRoot(root);
  // The run folder of this computer: its own ignore file keeps it out of git.
  if (!existsSync(join(dir, '.gitignore'))) appendRecord(join(dir, '.gitignore'), '# The files of this machine: never committed.\n*\n');
  writeFileAtomic(join(dir, name), `${JSON.stringify(value, null, 2)}\n`);
}

/** The words of a prompt that asks for /wf (`wf implement demo`, `/wf status`), or null. */
export function wfWords(prompt) {
  const m = /^\s*\/?(?:sdlc-workflow:)?wf(?:\s+(.*))?$/is.exec(String(prompt ?? '').split(/\r?\n/)[0]);
  if (!m) return null;
  return String(m[1] ?? '').replace(/^\/?wf\s+/i, '').trim().slice(0, 200);
}

/** Record one prompt of the person (the UserPromptSubmit hook of Claude Code). */
export function notePrompt(root, { session = null, prompt = '', now = Date.now() } = {}) {
  const old = readJson(join(runRoot(root), PROMPT_FILE));
  const row = { at: iso(now), session: session ? String(session) : null, wf: wfWords(prompt) };
  const recent = [row, ...(Array.isArray(old?.recent) ? old.recent : [])].slice(0, KEEP);
  writeRun(root, PROMPT_FILE, { ...row, recent });
  return row;
}

/** Record an interactive /wf dispatch (no WF_ACTOR: the person's own command). */
export function notePerson(root, { now = Date.now() } = {}) {
  const old = readJson(join(runRoot(root), PERSON_FILE));
  const recent = [iso(now), ...(Array.isArray(old?.recent) ? old.recent : [])].slice(0, KEEP);
  writeRun(root, PERSON_FILE, { at: iso(now), recent });
}

/** Every interaction of the person that this computer saw, newest first: `{ at, source }` with `at` in ms. */
export function interactions(root) {
  const out = [];
  const prompt = readJson(join(runRoot(root), PROMPT_FILE));
  for (const r of Array.isArray(prompt?.recent) ? prompt.recent : prompt?.at ? [prompt] : []) {
    const t = ms(r?.at); if (t !== null) out.push({ at: t, source: 'prompt' });
  }
  const person = readJson(join(runRoot(root), PERSON_FILE));
  for (const a of Array.isArray(person?.recent) ? person.recent : person?.at ? [person.at] : []) {
    const t = ms(a); if (t !== null) out.push({ at: t, source: 'dispatch' });
  }
  let answers = [];
  try { answers = readAnswerEvents(root); } catch { answers = []; }
  for (const ev of answers.slice(-KEEP)) { const t = ms(ev?.at); if (t !== null) out.push({ at: t, source: 'answer' }); }
  return out.sort((a, b) => b.at - a.at);
}

/**
 * The away window of the project: `{ since, until, by, active, endedAt, endedBy }`, or null when
 * none was set. It ends at its `until`, at an explicit end, or at the first interaction of the
 * person after `since`.
 */
export function readAway(root, { now = Date.now(), seen = null } = {}) {
  const a = readJson(join(runRoot(root), AWAY_FILE));
  const since = ms(a?.since);
  if (since === null) return null;
  const until = ms(a.until);
  const ends = [];
  if (ms(a.ended) !== null) ends.push({ at: ms(a.ended), by: 'back' });
  if (until !== null && until <= now) ends.push({ at: until, by: 'until' });
  const back = (seen ?? interactions(root)).filter((x) => x.at > since && x.at <= now).sort((x, y) => x.at - y.at)[0];
  if (back) ends.push({ at: back.at, by: back.source });
  const end = ends.sort((x, y) => x.at - y.at)[0] ?? null;
  return {
    since: iso(since), until: until !== null ? iso(until) : null, by: a.by ?? null,
    active: !end && since <= now, endedAt: end ? iso(end.at) : null, endedBy: end?.by ?? null,
  };
}

/** Whether the person is away now: only a question that needs them (of intent) is pushed. */
export const isAway = (root, opts = {}) => Boolean(readAway(root, opts)?.active);

/**
 * The end time of an away window from the person's words: an ISO time, or a clock time
 * (`7:30`, `7am`, `19:00`) at its next occurrence. Null when the words name no time.
 */
export function untilOf(words, now = Date.now()) {
  const s = String(words ?? '').trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}T/.test(s)) return ms(s);
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) { if (h === 12) h = 0; if (/pm/i.test(m[3])) h += 12; }
  if (h > 23 || min > 59) return null;
  const d = new Date(now);
  d.setHours(h, min, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}

/** Start the away window of the project now. `until`: the person's end time, or null. */
export function setAway(root, { until = null, by = 'person', now = Date.now() } = {}) {
  const end = until == null ? null : typeof until === 'number' ? until : untilOf(until, now);
  if (until != null && end === null) throw new Error(`away: "${until}" is not a time; give a clock time (7:30, 7am) or an ISO time`);
  const value = { since: iso(now), ...(end !== null ? { until: iso(end) } : {}), by };
  writeRun(root, AWAY_FILE, value);
  return readAway(root, { now, seen: [] });
}

/** End the away window now ("I'm back"), when one is open. */
export function endAway(root, { now = Date.now() } = {}) {
  const a = readJson(join(runRoot(root), AWAY_FILE));
  if (!a?.since) return null;
  writeRun(root, AWAY_FILE, { ...a, ended: iso(now) });
  return readAway(root, { now });
}

/**
 * The last interaction of the person before the current exchange, on this computer:
 * `{ at, source }` (`at` an ISO time), or null. The end of an away window counts as one.
 */
export function lastInteraction(root, { now = Date.now(), currentMs = CURRENT_MS } = {}) {
  const seen = interactions(root);
  const away = readAway(root, { now, seen });
  const list = [...seen];
  if (away?.endedAt) list.push({ at: ms(away.endedAt), source: 'away-end' });
  const before = list.filter((x) => x.at <= now - currentMs).sort((a, b) => b.at - a.at)[0] ?? null;
  return before ? { at: iso(before.at), source: before.source } : null;
}

/**
 * Whether the person typed `wf …` naming `slug` (or one bare key, with no workflow named) in this
 * session within the window: the request of the person, as the slash command would be.
 */
export function typedWf(root, { session, slug, now = Date.now(), windowMs = PROMPT_WINDOW_MS } = {}) {
  if (!session) return false;
  const prompt = readJson(join(runRoot(root), PROMPT_FILE));
  const rows = Array.isArray(prompt?.recent) ? prompt.recent : [];
  const word = new RegExp(`(?:^|\\s)${String(slug).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|\\s)`, 'i');
  return rows.some((r) => {
    const t = ms(r?.at);
    if (t === null || t > now || now - t > windowMs || r.session !== String(session) || typeof r.wf !== 'string' || !r.wf) return false;
    return word.test(r.wf) || r.wf.split(/\s+/).length === 1;
  });
}
