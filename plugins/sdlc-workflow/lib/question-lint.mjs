/**
 * Plain questions: a check of the text that the person reads in a question.
 *
 * The person answers a question without the records in front of them. Two things in a question
 * text make it hard to answer:
 *
 *   bare-id   a workflow id (`D-12`, `T-3`, `AC-2`, `R-4`) with no words that say what it is.
 *             The check is exact: an id is glossed when it stands in brackets after words
 *             ("the database choice (D-12)"), or when a bracket, a colon or a dash and words
 *             follow it ("D-12 (Postgres)", "T-3: the flaky test"). A list of ids with no
 *             words ("D-3, D-4?") is bare.
 *   jargon    a word of the workflow that the person need not know (`walk`, `look-in`,
 *             `carried red`, ...) with no gloss beside it. A word list is a heuristic, so this
 *             kind only ever warns.
 *
 * The shape follows lib/leak-lexicon.mjs: `scanQuestion` returns the findings of one text,
 * `formatQuestionFindings` makes the one-line warning. `questionTextsOf` reads the texts of a
 * question tool call (AskUserQuestion, request_user_input, ask_user_question share the shape),
 * and `questionTextsIn` reads the static question texts of a reference file.
 */

/** The workflow ids that a question names: decisions, talk threads, criteria, reports. */
const ID_RE = /(?<![\w-])((?:D|T|AC|R)-(?:\d+(?:\.\d+)*|<[^<>\s]+>))(?![\w-])/g;

/** The words of the workflow that the person does not need, each with what to say instead. */
export const JARGON = Object.freeze([
  { term: 'walk', say: 'say what is checked, in plain words' },
  { term: 'look-in', say: 'say what is read, in plain words' },
  { term: 'carried red', say: 'say which tests failed before this work began' },
  { term: 'delegate', say: 'say that the run chose for the person' },
  { term: 'fidelity row', say: 'say which planned step is compared with what was built' },
  { term: 'repin', say: 'say that the run moves to the newer plugin version' },
  { term: 'wave base', say: 'say which commit the work starts from' },
]);

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const JARGON_RES = JARGON.map((j) => ({ ...j, re: new RegExp(`(?<![\\w-])(${escapeRe(j.term).replace(/ /g, '\\s+')})(?![\\w-])`, 'gi') }));

/** A gloss after a token: a bracket, a colon or a dash, then a word. */
const GLOSS_AFTER = /^\s*(?:\(\s*[^)\s]|[:—–]\s*[A-Za-z`"'<]|\s-\s+[A-Za-z`"'<])/;

/** Whether the token at [start, end) stands inside brackets that open after words. */
function inGlossedBrackets(s, start, end) {
  const open = s.lastIndexOf('(', start);
  if (open < 0 || s.lastIndexOf(')', start) > open) return false;
  const close = s.indexOf(')', end);
  if (close < 0) return false;
  // Words before the bracket say what the id is: "the database choice (D-12)".
  return /[A-Za-z]{2,}[^A-Za-z]*$/.test(s.slice(Math.max(0, open - 40), open));
}

/** Whether the token at [start, end) of `s` has words beside it that say what it is. */
function glossed(s, start, end) {
  return GLOSS_AFTER.test(s.slice(end)) || inGlossedBrackets(s, start, end);
}

/**
 * The findings of one question text: `[{ kind: 'bare-id' | 'jargon', match, index, fix }]`,
 * deduplicated by kind and match. An empty list when the text is plain.
 */
export function scanQuestion(text) {
  const s = String(text ?? '');
  const out = [];
  const seen = new Set();
  const push = (f) => {
    const key = `${f.kind}:${f.match.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push(f);
  };
  for (const m of s.matchAll(ID_RE)) {
    if (glossed(s, m.index, m.index + m[1].length)) continue;
    push({ kind: 'bare-id', match: m[1], index: m.index, fix: `say in words what ${m[1]} is, beside it: "<what it is> (${m[1]})"` });
  }
  for (const j of JARGON_RES) {
    j.re.lastIndex = 0;
    for (const m of s.matchAll(j.re)) {
      if (glossed(s, m.index, m.index + m[1].length)) continue;
      push({ kind: 'jargon', match: m[1], index: m.index, fix: j.say });
    }
  }
  return out.sort((a, b) => a.index - b.index);
}

/** The findings of several texts, each with the text it came from. */
export function scanQuestions(texts) {
  return (texts ?? []).flatMap((text) => scanQuestion(text).map((f) => ({ ...f, text })));
}

/** One line for a warning: each finding with its fix. */
export function formatQuestionFindings(findings, { limit = 5 } = {}) {
  const shown = findings.slice(0, limit).map((f) => `\`${f.match}\` (${f.kind === 'bare-id' ? 'an id with no words' : 'a workflow word'}: ${f.fix})`);
  const more = findings.length > limit ? ` (+${findings.length - limit} more)` : '';
  return shown.join('; ') + more;
}

/** The warning for the agent that wrote the question, or null when the texts are plain. */
export function questionWarning(texts) {
  const findings = scanQuestions(texts);
  if (!findings.length) return null;
  return `The question names what the person may not know: ${formatQuestionFindings(findings)}. The person answers without the records: write each id with what it is, and plain words for workflow terms, in this question and the next ones.`;
}

/**
 * The texts that the person reads in one call of a question tool: each question, its header and
 * the label and description of each option. The input may be the JSON text of the input.
 */
export function questionTextsOf(toolInput) {
  let input = toolInput;
  if (typeof input === 'string') { try { input = JSON.parse(input); } catch { return [input]; } }
  const out = [];
  const add = (v) => { if (typeof v === 'string' && v.trim()) out.push(v); };
  for (const q of Array.isArray(input?.questions) ? input.questions : []) {
    add(q?.question);
    add(q?.header);
    for (const o of Array.isArray(q?.options) ? q.options : []) {
      if (typeof o === 'string') add(o);
      else { add(o?.label); add(o?.description); }
    }
  }
  if (!out.length) add(input?.question);
  return out;
}

/** A text that is only a placeholder (`<the question>`) is no question text. */
const PLACEHOLDER_ONLY = /^\s*<[^<>]+>\s*$/;

/**
 * The static question texts of a reference file, each with its line: `question: "…"`,
 * `"question": "…"`, `--question "…"` and the prose form `question "…"`.
 */
export function questionTextsIn(markdown) {
  const s = String(markdown ?? '');
  const out = [];
  for (const m of s.matchAll(/(?:"question"\s*:\s*|--question\s+|\bquestion:?\s+)"([^"\n]+)"/g)) {
    if (PLACEHOLDER_ONLY.test(m[1])) continue;
    out.push({ text: m[1], line: s.slice(0, m.index).split('\n').length });
  }
  return out;
}
