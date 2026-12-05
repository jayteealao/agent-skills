// The scripted person of the scenarios. The runner plays the host: it answers each question the
// way a person at the host would, and logs it, and nothing in the plugin behaves differently.
//
//   held questions   a driver or a sub-agent holds a question (decide hold) and waits. The runner
//                    reads the held questions of the index, picks the answer from the scenario's
//                    answers, and records it with `decide add --by person` under a host token
//                    (mintHostProof), as a confirmed wf_person call does; then it releases the token.
//   question tool    a main session asks with the host question tool. A PreToolUse hook in the
//                    fixture's own settings (answer-hook.mjs) gives the answers as the tool input.
//
// The answers of a scenario: `{ answers: [{ key?, match?, answer, chore? }], default? }`. An entry
// matches by the key of a held question, else by a piece of the question text (`match`, case
// apart; `/…/` is a regular expression). `answer` is the text, or `<recommended>` (the recommended
// option, else the first) or `<first>`. `default` answers a question that no entry matches.
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { mintHostProof } from '../../../lib/person-proof.mjs';
import { heldQuestions } from '../../../lib/decide-wait.mjs';
import { answeredBy, decisionsOf } from '../../../lib/decisions.mjs';
import { workflowsRoot } from '../../../lib/records-root.mjs';
import { PLUGIN_ROOT } from './fixtures.mjs';

const WF_CLI = join(PLUGIN_ROOT, 'scripts', 'wf.mjs');

const RECOMMENDED = /\((?:recommended)\)/i;

const matches = (match, text) => {
  if (!match) return false;
  const re = /^\/(.+)\/([a-z]*)$/.exec(match);
  return re ? new RegExp(re[1], re[2].includes('i') ? re[2] : `${re[2]}i`).test(text) : String(text).toLowerCase().includes(String(match).toLowerCase());
};

/** The recommended option of a question: its `recommended`, else an option marked (Recommended), else the first. */
export function recommendedOf(q) {
  const opts = (q.options ?? []).map((o) => (typeof o === 'string' ? o : o?.label)).filter(Boolean);
  return q.recommended ?? opts.find((o) => RECOMMENDED.test(o)) ?? opts[0] ?? null;
}

/**
 * The answer of the scripted person to one question `{ key?, question, options?, recommended? }`:
 * `{ answer, via, chore }`, via `key`, `text` or `default`; null when nothing answers it.
 */
export function matchAnswer(spec, q) {
  const list = Array.isArray(spec?.answers) ? spec.answers : [];
  let entry = q.key ? list.find((e) => e.key && e.key === q.key) : null;
  let via = entry ? 'key' : null;
  if (!entry) { entry = list.find((e) => !e.key && matches(e.match, q.question ?? '')); via = entry ? 'text' : null; }
  const raw = entry ? entry.answer : spec?.default;
  if (raw == null) return null;
  const opts = (q.options ?? []).map((o) => (typeof o === 'string' ? o : o?.label)).filter(Boolean);
  const answer = raw === '<recommended>' ? recommendedOf(q) : raw === '<first>' ? opts[0] ?? null : String(raw);
  if (answer == null) return null;
  return { answer, via: via ?? 'default', chore: entry?.chore ?? null };
}

/**
 * The PreToolUse output of the answer hook for one call of the question tool: the call is allowed
 * with each answer in `answers` of its input, keyed by the question text, as the host's own
 * answer form does. `rows` are the lines of the person log. A question with no answer is left to
 * the host, and the call is not touched.
 */
export function hookOutput(payload, spec) {
  const input = payload?.tool_input ?? {};
  const asked = Array.isArray(input.questions) ? input.questions : [];
  const answers = {};
  const rows = [];
  for (const q of asked) {
    const m = matchAnswer(spec, { question: q.question, options: q.options });
    if (!m) return { output: null, rows: [] };
    answers[q.question] = m.answer;
    rows.push({ channel: 'tool', question: q.question, answer: m.answer, via: m.via, ...(m.chore ? { chore: m.chore } : {}) });
  }
  if (!rows.length) return { output: null, rows };
  return {
    output: { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', permissionDecisionReason: 'answered by the scripted person of the scenario', updatedInput: { ...input, answers } } },
    rows,
  };
}

/** Append rows to the person log, one JSON line each, with the time. */
export function logPerson(file, rows, now = new Date()) {
  for (const r of rows) appendFileSync(file, `${JSON.stringify({ at: now.toISOString(), ...r })}\n`);
}

/** The held questions of every workflow of `root` that have no answer yet: `{ slug, key, question, options, recommended, slice }`. */
export function openHeld(root) {
  const wfRoot = workflowsRoot(root);
  if (!existsSync(wfRoot)) return [];
  const out = [];
  for (const d of readdirSync(wfRoot, { withFileTypes: true })) {
    if (!d.isDirectory() || d.name.startsWith('.')) continue;
    const dir = join(wfRoot, d.name);
    let store = [];
    try { store = decisionsOf(dir); } catch { store = []; }
    for (const q of heldQuestions(dir)) {
      const slice = q.slice && q.slice !== 'slug-wide' ? q.slice : null;
      if (answeredBy(store, q.key, slice ? { slice } : {})) continue;
      out.push({ slug: d.name, key: q.key, question: q.question ?? q.key, options: q.options ?? [], recommended: q.recommended ?? null, slice });
    }
  }
  return out;
}

/**
 * Record the person's answer to one held question: `decide add --by person` with a host token in
 * the env of the call, the token released after it. Returns the result of the call.
 */
export function answerHeld(root, held, answer, { exec = spawnSync, mint = mintHostProof, env = process.env } = {}) {
  const proof = mint({ op: 'decide add' });
  try {
    const callEnv = { ...env, ...proof.env };
    delete callEnv.WF_ACTOR;
    const args = [WF_CLI, 'decide', 'add', root, held.slug, '--key', held.key, '--question', held.question, '--answer', answer, '--by', 'person', ...(held.slice ? ['--slice', held.slice] : [])];
    const r = exec(process.execPath, args, { encoding: 'utf8', env: callEnv, windowsHide: true });
    return { ok: r.status === 0, status: r.status, stderr: String(r.stderr ?? '').trim() };
  } finally {
    proof.release();
  }
}

/**
 * One pass of the scripted person over the held questions of `root`: each open one that the
 * answers cover is answered and logged. `done` holds the `<slug>/<slice>/<key>` already answered,
 * so a question is answered once. Returns the rows logged in this pass.
 */
export function answerOpenHeld(root, spec, { personLog = null, done = new Set(), answer = answerHeld } = {}) {
  const rows = [];
  for (const q of openHeld(root)) {
    const id = `${q.slug}/${q.slice ?? '-'}/${q.key}`;
    if (done.has(id)) continue;
    const m = matchAnswer(spec, q);
    if (!m) { rows.push({ channel: 'held', slug: q.slug, key: q.key, question: q.question, answer: null, unanswered: true }); done.add(id); continue; }
    const r = answer(root, q, m.answer);
    done.add(id);
    rows.push({ channel: 'held', slug: q.slug, key: q.key, question: q.question, answer: m.answer, via: m.via, ok: r.ok, ...(r.ok ? {} : { error: r.stderr }), ...(m.chore ? { chore: m.chore } : {}) });
  }
  if (personLog && rows.length) logPerson(personLog, rows);
  return rows;
}
