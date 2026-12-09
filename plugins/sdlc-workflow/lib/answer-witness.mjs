// An entry by the person that the host's question tool proves. The PostToolUse hook of
// AskUserQuestion (request_user_input on Codex) logs each answer of the person in answers.jsonl
// (lib/answers.mjs). A decide add of the main session that records such an answer or steer, with
// the question that was asked and the option the person picked, needs no second ask: the host
// already asked the person. wf_person stays for what the log cannot prove: an answer or a steer
// typed in the chat, an approval (reference/_decisions.md, Picked or typed). An entry may name the event by the witness id `A-<n>` that the hook gave
// back; matching the question text stays as the fallback.
import { WITNESS_ID, norm, readAnswerEvents } from './answers.mjs';

export const WITNESS_MS = 12 * 60 * 60_000;

const fold = (s) => norm(s).toLowerCase().replace(/[?.!:\s]+$/, '');
const commas = (s) => s.replace(/\s*,\s*/g, ', ');

/** The entries of a decide add call, from `entries` (a list or its JSON text) or the single form. */
export function entriesOf(args) {
  let list = args?.entries;
  if (typeof list === 'string') { try { list = JSON.parse(list); } catch { return null; } }
  if (Array.isArray(list)) return list;
  if (list && typeof list === 'object') return [list];
  return [{ kind: args?.kind, key: args?.key, question: args?.question, answer: args?.answer, by: args?.by, replaces: args?.replaces, witness: args?.witness }];
}

const SEPARATOR = /^\s*(?:[—–:(]|-\s)/;

/**
 * Whether an answer is the option that the person picked: the same text, or the option followed
 * by a separator (a dash, a colon, an open bracket) and the words of the agent.
 */
export function answerMatches(answer, option) {
  // A quote around the person's words is not a change of them: "'Steer on 43' — …" is their answer.
  // The options of a multi-select answer are joined with ", " in the log and with "," in the tool
  // result that the agent reads: the same answer either way.
  const want = commas(fold(answer).replace(/^["'“‘`]+/, ''));
  const got = commas(fold(option));
  if (!want || !got) return false;
  if (want === got) return true;
  if (!want.startsWith(got)) return false;
  const rest = want.slice(got.length).replace(/^["'”’`]+/, '');
  // A picked option is followed by a dash, a colon or a bracket. A typed answer (the Other field)
  // is long and the person's own: any punctuation after it starts the agent's words.
  return rest === '' || SEPARATOR.test(rest) || (got.length >= 24 && /^\s*[.,;!?]/.test(rest));
}

/** Whether one logged answer is the answer of an entry: the same question, and the answer of the option. */
function matches(entry, q) {
  return fold(entry.question) === fold(q.question) && answerMatches(entry.answer, q.answer);
}

/** The logged answers of one session in the last 12 hours. A row with no session, or of another, does not count. */
export function sessionEvents(root, session, { now = Date.now(), events = null } = {}) {
  if (!session) return [];
  return (events ?? readAnswerEvents(root)).filter((ev) => {
    const at = Date.parse(ev.at);
    return at <= now && now - at <= WITNESS_MS && Boolean(ev.session) && ev.session === session;
  });
}

/**
 * Whether the answer log of `session` proves one entry by the person: an answer, or a steer that
 * records the pick of a question (the run-decisions question of a launch), whose question and
 * option the question tool logged. An approval and an entry that replaces others are never proven
 * this way: they go through wf_person.
 */
export function witnessedEntry(root, entry, { session = null, now = Date.now(), events = null } = {}) {
  if (!entry || (entry.kind && entry.kind !== 'answer' && entry.kind !== 'steer')) return false;
  if (!entry.question) return false;
  if (Array.isArray(entry.replaces) ? entry.replaces.length : entry.replaces) return false;
  const log = sessionEvents(root, session, { now, events });
  if (witnessById(entry, log)) return true;
  return log.some((ev) => (ev.questions ?? []).some((q) => matches(entry, q)));
}

/**
 * Whether the witness id of an entry (`witness: "A-<n>"`, which the question hook gave back)
 * names an event of this session's log whose answer is the entry's: its question with the same
 * text, or its only question when the agent wrote the question in other words. The answer must
 * still be the option the person picked.
 */
function witnessById(entry, log) {
  const id = typeof entry.witness === 'string' ? entry.witness.trim() : '';
  if (!WITNESS_ID.test(id)) return false;
  const ev = log.findLast((e) => e.id === id);
  if (!ev) return false;
  const qs = ev.questions ?? [];
  const q = qs.find((x) => fold(entry.question) === fold(x.question)) ?? (qs.length === 1 ? qs[0] : null);
  return Boolean(q && answerMatches(entry.answer, q.answer));
}

/**
 * Whether every entry by the person in a decide add call is an answer that this session's question
 * tool logged in the last 12 hours. False when no entry is by the person, when one is a steer or an
 * approval, or when one has no logged answer.
 */
export function witnessed(root, args, { session = null, now = Date.now(), events = null } = {}) {
  const list = entriesOf(args);
  if (!list || !list.length) return false;
  const person = list.filter((e) => e?.by === 'person');
  if (!person.length) return false;
  const log = events ?? readAnswerEvents(root);
  return person.every((e) => witnessedEntry(root, e, { session, now, events: log }));
}
