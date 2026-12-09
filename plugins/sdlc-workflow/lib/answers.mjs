// The answer events of the host question tool, as a log that a hook writes.
//
// A host hook sees each answer event: Claude Code's PostToolUse on AskUserQuestion, pi's
// tool_result on ask_user_question (the bridge sends it in Claude Code's shape), and Codex's
// PostToolUse on request_user_input and request_user_input_async. The hook appends one line per
// event to answers.jsonl in the run folder of the project (<root>/.ai/run/): the answers of a
// session stay on its machine. Each line has a witness id `A-<n>`, which the hook gives back to
// the agent, so a write that records the answer can name the event instead of matching its text.
// A script that must know what the person answered (the model-invocation consent, a confirmed
// design direction) reads the log, never the agent's word. An older plugin wrote the log in
// .ai/workflows/, so the reader reads that file too.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { linkedProject, localWorkflowsRoot, runRoot, workflowsRoot } from './records-root.mjs';
import { appendRecord } from './atomic-write.mjs';
import { withFileLock } from './file-lock.mjs';

export const ANSWERS_FILE = 'answers.jsonl';

/**
 * The question tools whose answers are logged: Claude Code's (and pi's, through the bridge), and
 * Codex's, which asks with request_user_input_async in its default mode and request_user_input
 * in plan mode.
 */
export const QUESTION_TOOLS = Object.freeze(['AskUserQuestion', 'request_user_input', 'request_user_input_async']);

/** Whether a tool name is a Codex question tool. */
export const isCodexQuestionTool = (tool) => tool === 'request_user_input' || tool === 'request_user_input_async';

/** The form of a witness id: the id of one logged answer event, `A-<n>`. */
export const WITNESS_ID = /^A-\d+$/;

export const answersPath = (projectRoot) => join(runRoot(projectRoot), ANSWERS_FILE);

/** The answer log of an older plugin. */
export const oldAnswersPath = (projectRoot) => join(localWorkflowsRoot(projectRoot), ANSWERS_FILE);

const text = (v) => (Array.isArray(v) ? v.map(text).filter(Boolean).join(', ') : v == null ? '' : String(v));

function jsonOf(v) {
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return v; }
}

/**
 * One hook payload → `{ tool, questions: [{ question, header, answer, options? }] }`, or null when
 * the payload is not an answer event. A question that has no answer is left out. `options` holds
 * the labels of the options offered, so a reader can tell a picked label from the person's own text.
 */
export function answerEventOf(payload) {
  const tool = payload?.tool_name ?? payload?.toolName;
  if (!QUESTION_TOOLS.includes(tool)) return null;
  const input = jsonOf(payload.tool_input ?? payload.toolInput) ?? {};
  const response = jsonOf(payload.tool_response ?? payload.toolResponse) ?? {};
  const asked = Array.isArray(input.questions) ? input.questions : [];
  const answers = jsonOf(response.answers) ?? {};
  const questions = [];
  for (const q of asked) {
    const question = text(q?.question);
    if (!question) continue;
    // Claude Code keys the answer by the question text; Codex keys it by the question id.
    let a = answers[question];
    if (a === undefined && q.id != null) a = answers[q.id];
    if (a && typeof a === 'object' && !Array.isArray(a)) a = a.answers ?? a.answer ?? a.selected;
    const answer = text(a);
    const options = (Array.isArray(q.options) ? q.options : []).map((o) => text(o?.label ?? o)).filter(Boolean);
    if (answer) questions.push({ question, header: text(q.header) || null, answer, ...(options.length ? { options } : {}) });
  }
  return questions.length ? { tool, questions } : null;
}

const idNum = (id) => (typeof id === 'string' && WITNESS_ID.test(id) ? Number(id.slice(2)) : 0);

/**
 * Append one answer event, with its witness id `A-<n>`: one more than the highest id of the log.
 * The id is minted and the row written under the lock of the log, so two hooks that run at once
 * never give one id twice. The log is written only in a project that has a records folder: a
 * local one, or the records clone of a linked project. The log itself stays in <root>/.ai/run/.
 * Returns the id of the row, or null when no log is written. An older row has no id.
 */
export function logAnswerEvent(projectRoot, event, { host = null, session = null, now = new Date() } = {}) {
  if (!existsSync(workflowsRoot(projectRoot)) && !linkedProject(projectRoot)) return null;
  const dir = runRoot(projectRoot);
  mkdirSync(dir, { recursive: true });
  const ignore = join(dir, '.gitignore');
  if (!existsSync(ignore)) writeFileSync(ignore, '# The files of this machine: never committed.\n*\n');
  const file = join(dir, ANSWERS_FILE);
  return withFileLock(file, () => {
    const max = readAnswerEvents(projectRoot).reduce((m, ev) => Math.max(m, idNum(ev.id)), 0);
    const id = `A-${max + 1}`;
    const row = { id, at: now.toISOString(), host, session, tool: event.tool, questions: event.questions };
    appendRecord(file, `${JSON.stringify(row)}\n`);
    return id;
  });
}

/** Append one answer event (logAnswerEvent). Returns whether the log was written. */
export function appendAnswerEvent(projectRoot, event, opts = {}) {
  return logAnswerEvent(projectRoot, event, opts) != null;
}

/** The logged answer event with the witness id `id`, or null. */
export function answerEventById(projectRoot, id, { events = null } = {}) {
  if (typeof id !== 'string' || !WITNESS_ID.test(id.trim())) return null;
  const want = id.trim();
  return (events ?? readAnswerEvents(projectRoot)).findLast((ev) => ev.id === want) ?? null;
}

/** Every answer event of the project, oldest first: the old log, then the new. A line that does not parse is skipped. */
export function readAnswerEvents(projectRoot) {
  return [oldAnswersPath(projectRoot), answersPath(projectRoot)].flatMap((file) => {
    if (!existsSync(file)) return [];
    return readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean).flatMap((line) => {
      try { return [JSON.parse(line)]; } catch { return []; }
    });
  });
}

export const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/**
 * The newest answer to a question, or null. `question` is the exact text (white space aside),
 * or a function that takes the normalized text of a question and says whether it matches. With
 * `since`, an older event does not count. With `session` given, an event counts only when it names
 * a session, and that session when `session` is not null.
 *
 * With `witness` (the id `A-<n>` that the hook gave for an answer event), that event answers when
 * it passes the same `since` and session filters: its question that matches, or its only question
 * when the agent asked it in other words. When the id names no such event, the text match of the
 * whole log is the fallback.
 */
export function findAnswer(projectRoot, question, { since = null, witness = null, ...opts } = {}) {
  const bound = Object.hasOwn(opts, 'session');
  const want = typeof question === 'function' ? null : norm(question);
  const matches = typeof question === 'function' ? question : (text) => text === want;
  const after = since ? Date.parse(since) : null;
  const counts = (ev) => !(after != null && Date.parse(ev.at) < after) && !(bound && (!ev.session || (opts.session != null && ev.session !== opts.session)));
  const of = (ev, hit) => ({ at: ev.at, host: ev.host ?? null, session: ev.session ?? null, ...(ev.id ? { id: ev.id } : {}), ...hit });
  const events = readAnswerEvents(projectRoot);
  const named = witness ? answerEventById(projectRoot, witness, { events }) : null;
  if (named && counts(named)) {
    const qs = named.questions ?? [];
    const hit = qs.find((q) => matches(norm(q.question))) ?? (qs.length === 1 ? qs[0] : null);
    if (hit) return of(named, hit);
  }
  for (const ev of events.reverse()) {
    if (!counts(ev)) continue;
    const hit = (ev.questions ?? []).find((q) => matches(norm(q.question)));
    if (hit) return of(ev, hit);
  }
  return null;
}
