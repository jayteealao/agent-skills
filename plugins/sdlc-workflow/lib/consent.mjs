// The consent that lets the model start /wf for a workflow or a list.
//
// The person gives it once, as an answer to the host question tool. The hook writes the answer
// event to answers.jsonl (lib/answers.mjs), and `grantConsent` writes the consent into the index
// only when that event exists and its answer is a yes. A work packet workflow also runs under
// the consent of its list: the workflow that holds the packet file.
import { findAnswer, norm, readAnswerEvents } from './answers.mjs';
import { INDEX_NAME, frontmatterOfDoc, setFields } from './records.mjs';
import { workflowDir } from './records-root.mjs';
import { answerSession, requirePerson, sessionOf } from './person-proof.mjs';
import { typedWf } from './presence.mjs';

export const CONSENT_FIELD = 'model-invocation';

/** The question that the person answers. */
export const consentQuestion = (slug) => `May I start the next steps of ${slug} on my own, without a /wf command from you each time?`;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Whether a question asks the consent for `slug`: after `norm()`, it holds the words "start the
 * next steps" and the slug as a whole word. A question with added words still counts; a question
 * about another slug, or one without those words, does not.
 */
export function isConsentQuestion(text, slug) {
  const t = norm(text).toLowerCase();
  if (!t.includes('start the next steps')) return false;
  // The consent question asks for the consent itself. A question that only offers something
  // before the steps start is not one.
  if (!t.includes('on my own')) return false;
  return new RegExp(`(?:^|[^a-z0-9_-])${escapeRe(String(slug).toLowerCase())}(?:$|[^a-z0-9_-])`).test(t);
}

const HEDGE = /\b(but|only|except|unless|ask|before|not|until|first)\b/i;

/**
 * Whether an answer is a yes without a condition. A picked "Yes — <the step>" option gives the
 * consent: the step's own words after the dash are not a hedge. The hedge words are tested on the
 * rest: the label's lead-in before its dash ("Yes, but ask me first" is all lead-in), the text
 * typed after the picked label, or the whole answer when it is free text.
 */
export function isConsentYes(answer, options = []) {
  const a = norm(answer);
  if (!/^yes\b/i.test(a)) return false;
  const label = (options ?? []).map(norm).filter((l) => /^yes\b/i.test(l) && a.startsWith(l)).sort((x, y) => y.length - x.length)[0];
  if (!label) return !HEDGE.test(a);
  const dash = /\s[—–-]\s/.exec(label);
  return !HEDGE.test(dash ? label.slice(0, dash.index) : label) && !HEDGE.test(a.slice(label.length));
}

/** The list workflow of a work packet workflow, from its `origin-packet` path, or null. */
export function listOf(index) {
  const m = /(?:^|\/)([^/]+)\/work\/[^/]+\.md$/.exec(String(index?.['origin-packet'] ?? '').replace(/\\/g, '/'));
  return m ? m[1] : null;
}

/**
 * The consent of an index, when the answer log of this machine holds the answer that granted it:
 * a field that an agent wrote by hand grants nothing.
 */
const granted = (projectRoot, index, slug) => {
  const c = index?.[CONSENT_FIELD];
  if (!c || typeof c !== 'object' || c.granted !== true || !c['answered-at']) return null;
  const logged = readAnswerEvents(projectRoot).some((ev) => ev.at === c['answered-at'] && ev.session
    && (ev.questions ?? []).some((q) => isConsentQuestion(q.question, slug) && /^\s*yes\b/i.test(String(q.answer ?? ''))));
  return logged ? c : null;
};

/**
 * Whether the model may start /wf for `slug`: `{ ok, via, consent }`. `via` is the slug whose
 * consent counts: the workflow itself, or its list.
 */
export function checkConsent(projectRoot, slug, { env = process.env, now = Date.now() } = {}) {
  const index = frontmatterOfDoc(workflowDir(projectRoot, slug), INDEX_NAME);
  if (!index) return { ok: false, via: null, consent: null, reason: `no workflow ${slug}` };
  // The person typed `wf <key> …` without the slash in this session a moment ago (the prompt hook
  // of Claude Code recorded it): that is their request, as the slash command would be. A host
  // with no prompt hook records nothing, and keeps the consent question.
  const session = sessionOf(env);
  if (session && typedWf(projectRoot, { session, slug, now })) return { ok: true, via: slug, consent: { typed: true, session, at: new Date(now).toISOString() } };
  const own = granted(projectRoot, index, slug);
  if (own) return { ok: true, via: slug, consent: own };
  const list = listOf(index);
  const of = list ? granted(projectRoot, frontmatterOfDoc(workflowDir(projectRoot, list), INDEX_NAME), list) : null;
  if (of) return { ok: true, via: list, consent: of };
  return { ok: false, via: null, consent: null, reason: 'no consent recorded', question: consentQuestion(list ?? slug), for: list ?? slug };
}

/**
 * Record the consent of the person for `slug`, from the newest answer event to the consent
 * question. Without that event, or with an answer that is not a yes, nothing is written. After a
 * revoke, only an answer given after the revoke counts: an older yes does not grant it again.
 */
export function grantConsent(projectRoot, slug, { since = null, now = new Date(), env = process.env, witness = null } = {}) {
  // The answer counts only when this session's question tool logged it. A witness id `A-<n>`
  // names that answer event.
  const bound = answerSession('grant consent', env, { witness });
  const dir = workflowDir(projectRoot, slug);
  const index = frontmatterOfDoc(dir, INDEX_NAME);
  if (!index) return { ok: false, reason: `no workflow ${slug}` };
  const question = consentQuestion(slug);
  const revokedAt = Date.parse(index[CONSENT_FIELD]?.['revoked-at'] ?? '');
  const after = Number.isFinite(revokedAt) ? new Date(revokedAt + 1).toISOString() : null;
  const from = since && after ? (Date.parse(since) > Date.parse(after) ? since : after) : (since ?? after);
  const answer = findAnswer(projectRoot, (text) => isConsentQuestion(text, slug), { since: from, ...bound });
  if (!answer) return { ok: false, reason: 'no answer event for the consent question', question };
  // A yes with a condition ("yes, but ask me before implement") is not the consent.
  if (!isConsentYes(answer.answer, answer.options)) return { ok: false, reason: `the person answered: ${answer.answer}`, question };
  const consent = { granted: true, by: 'person', at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), answer: answer.answer, 'answered-at': answer.at, host: answer.host };
  setFields(dir, INDEX_NAME, { [CONSENT_FIELD]: consent });
  return { ok: true, consent };
}

/**
 * Withdraw the consent of `slug`. The index keeps when, so that the yes answer that granted it
 * cannot grant it again: a new grant needs an answer given after this time.
 */
export function revokeConsent(projectRoot, slug, { now = new Date(), env = process.env } = {}) {
  requirePerson('revoke consent', { env });
  const dir = workflowDir(projectRoot, slug);
  if (!frontmatterOfDoc(dir, INDEX_NAME)) return { ok: false, reason: `no workflow ${slug}` };
  setFields(dir, INDEX_NAME, { [CONSENT_FIELD]: { granted: false, 'revoked-at': now.toISOString() } });
  return { ok: true };
}
