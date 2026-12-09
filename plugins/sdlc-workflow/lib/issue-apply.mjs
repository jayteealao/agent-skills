// `wf.mjs issue place`: place one issue of the talk, and apply the placement.
//
// The investigate agent wrote the facts into `05i-issue-<key>.md`. This reads them with the
// state of the slices, runs the placer (lib/issue-place.mjs), writes the placement into the
// record, and with `apply` does what the rung says:
//   deliver  a talk request in the issue thread to the stage that takes it (rungs 1, 2, 4b)
//   carry    `slice carry` into the slice, then the thread closes (rungs 3, 4)
//   add      `slice add` from the proposal of the investigation, then the thread closes (rung 5)
//   packet   the issue goes to the next packet of the campaign list, then the thread closes (rung 6)
//   hold     a held question to the person (out of scope, rung 7, an incomplete investigation)
//   gone     already fixed at the tip: the thread closes, and the poster is told
// A placement that was applied is not applied again: the record says so, and the call prints
// `already`. An answer of the person to the held question is applied the same way.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { answeredBy, decisionsOf } from './decisions.mjs';
import { issueKeyOf, issueQuestionKey, issueRecordOf, placeIssue, placementLine, sliceStates } from './issue-place.mjs';
import { limitsOf } from './limits.mjs';
import { packetSteps, rosterEntries } from './roster.mjs';
import { workflowDir } from './records-root.mjs';
import { INDEX_NAME, frontmatterOfDoc, setFields } from './records.mjs';
import { addSlice, carrySlice } from './slice-ops.mjs';
import { close, issuesOf, post, readTalk } from './talk.mjs';
import { sliceRows } from './wf-status.mjs';
import { holdQuestion } from './wf-ops.mjs';
import { writeFileAtomic } from './atomic-write.mjs';
import { safeParseFrontmatter } from './frontmatter.mjs';
import { proposePacket } from './packets.mjs';

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

/**
 * The packet file that `origin-packet` names, in the records store: the path in the index is
 * `<.ai/workflows>/<source>/work/<packet>.md`, and the list lives in the folder of its source
 * workflow, which may be the store and not the old `.ai` mirror. Null without one.
 */
export function originPacketFile(projectRoot, index) {
  const origin = index?.['origin-packet'];
  if (!origin) return null;
  const m = /(?:^|\/)([^/]+)\/work\/([^/]+\.md)$/.exec(String(origin).replace(/\\/g, '/'));
  return m ? join(workflowDir(projectRoot, m[1]), 'work', m[2]) : resolve(projectRoot, String(origin));
}

/** The next packet of the campaign list of a packet workflow: `{ key, slug, file, workDir }`, or null. */
export function nextPacketOf(projectRoot, index) {
  return laterPacketsOf(projectRoot, index)[0] ?? null;
}

/**
 * The packets after this one in the campaign list that are written or open, in list order, each
 * with what a placement reads of it: `title`, and the `## Goal`, `## In scope`, `## Out of scope`,
 * `## Acceptance criteria` and `## Constraints` sections of its body.
 */
export function laterPacketsOf(projectRoot, index) {
  const file = originPacketFile(projectRoot, index);
  if (!file) return [];
  const workDir = dirname(file);
  if (!existsSync(file) || !existsSync(workDir)) return [];
  const read = (f) => { try { return safeParseFrontmatter(readFileSync(f, 'utf8')); } catch { return null; } };
  const own = read(file)?.data;
  if (!own) return [];
  const packets = readdirSync(workDir).filter((f) => f.endsWith('.md') && !['index.md', 'changes.md', 'migration.md'].includes(f))
    .map((f) => { const p = read(join(workDir, f)); return { f, d: p?.data ?? null, body: p?.content ?? '' }; }).filter((x) => x.d?.type === 'packet');
  return packets.filter((x) => Number(x.d.order ?? 0) > Number(own.order ?? 0) && ['written', 'open'].includes(String(x.d.state ?? 'written')))
    .sort((a, b) => Number(a.d.order) - Number(b.d.order))
    .map((x) => ({
      key: String(x.d.key), slug: String(x.d['packet-slug'] ?? x.d.key), file: join(workDir, x.f), workDir, state: String(x.d.state ?? 'written'),
      estimatedSlices: Number.isInteger(x.d['estimated-slices']) ? x.d['estimated-slices'] : null,
      title: String(x.d.title ?? ''), sections: packetSections(x.body),
    }));
}

const SECTIONS = { goal: 'Goal', inScope: 'In scope', outOfScope: 'Out of scope', ac: 'Acceptance criteria', constraints: 'Constraints' };
function packetSections(body) {
  const out = {};
  for (const [k, h] of Object.entries(SECTIONS)) {
    const m = new RegExp(`^## ${h}\\s*$([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm').exec(String(body ?? ''));
    out[k] = m ? m[1].trim() : '';
  }
  return out;
}

// A packet whose goal, out of scope or constraints keep the behaviour of the product the same
// (a speed packet with identical results) cannot take an issue that changes behaviour.
const KEEPS_BEHAVIOUR = /\b(?:bit[- ]identical|identical (?:results?|behaviou?r|play|matches)|(?:results?|behaviou?r|play) (?:stays? |remains? |are |is )?identical|tick for tick|behaviou?r[- ]preserving|no (?:change|changes) (?:to|in) (?:\w+ ){0,2}(?:results?|behaviou?r|play)|changing what (?:\w+ ){0,3}plays?|(?:results?|behaviou?r|ledger(?: hashes)?) (?:stay|stays|remain|remains) (?:the same|unchanged))\b/i;
/** Does the packet forbid changes of behaviour? The phrase that says so, or null. */
export function keepsBehaviour(packet) {
  const s = packet?.sections ?? {};
  const m = KEEPS_BEHAVIOUR.exec([s.goal, s.outOfScope, s.constraints].filter(Boolean).join('\n'));
  return m ? m[0] : null;
}

const STOP = new Set(['that', 'this', 'with', 'from', 'into', 'when', 'what', 'which', 'their', 'there', 'than', 'then', 'them', 'they', 'have', 'been', 'each', 'only', 'more', 'less', 'over', 'does', 'make', 'made', 'after', 'before', 'about', 'where', 'while', 'every', 'other', 'still', 'same', 'some', 'test', 'tests', 'slice', 'packet', 'issue', 'should', 'would', 'could']);
const words = (text) => new Set(String(text ?? '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4 && !STOP.has(w)));

/**
 * The packet of `packets` that a "later packet" answer sends the issue to: the earliest one whose
 * title, goal, scope or criteria share at least `min` words with the issue and that does not keep
 * the behaviour the same. `{ packet, score, refused: [{ key, why }] }`; `packet` is null when none fits.
 */
export function matchLaterPacket(inv, issueText, packets, { min = 3, full = () => null } = {}) {
  const own = words([inv?.area, inv?.cause?.summary, inv?.proposal?.title, inv?.proposal?.scope, issueText, ...(Array.isArray(inv?.owner?.files) ? inv.owner.files : []), ...(Array.isArray(inv?.proposal?.files) ? inv.proposal.files : [])].filter(Boolean).join(' '));
  const refused = [];
  for (const p of packets) {
    const keeps = keepsBehaviour(p);
    if (keeps) { refused.push({ key: p.key, why: `its scope keeps the behaviour the same ("${keeps}")` }); continue; }
    const theirs = words([p.title, p.sections?.goal, p.sections?.inScope, p.sections?.ac].join(' '));
    const score = [...own].filter((w) => theirs.has(w)).length;
    if (score < min) continue;
    const isFull = full(p);
    if (isFull) { refused.push({ key: p.key, why: `it is full: ${isFull}` }); continue; }
    return { packet: p, score, refused };
  }
  return { packet: null, score: 0, refused };
}

/** The issues carried into a packet that has no workflow yet: `work/<packet-slug>.issues.json`, written only here and by campaign.mjs. */
export const packetIssuesFile = (packet) => join(packet.workDir, `${packet.slug}.issues.json`);
export function readPacketIssues(file) {
  try { const d = JSON.parse(readFileSync(file, 'utf8')); return Array.isArray(d.issues) ? d.issues : []; } catch { return []; }
}
/**
 * The steps that a packet holds now: the roster of its workflow once it is open, else its estimate
 * of slices at the step limit, plus the steps of the issues carried into it.
 */
export function packetLoad(projectRoot, packet, limits) {
  const carried = readPacketIssues(packetIssuesFile(packet)).reduce((n, i) => n + (Number(i.steps) > 0 ? Number(i.steps) : limits.maxSteps), 0);
  const entries = packet.state === 'open' ? rosterEntries(workflowDir(projectRoot, packet.slug)) : null;
  if (entries) return packetSteps(workflowDir(projectRoot, packet.slug), entries, limits).steps + carried;
  return (packet.estimatedSlices ?? limits.targetSlices) * limits.maxSteps + carried;
}

/**
 * Bring the issues carried into a packet into the talk of its new workflow, each as an issue that
 * cites the investigation of the workflow it came from, and move the file to `history/`, so that it
 * is read once. Returns the ids of the issues posted.
 */
export function importPacketIssues(packet, dir, { now = nowIso() } = {}) {
  const file = packetIssuesFile(packet);
  const issues = readPacketIssues(file);
  if (!existsSync(file)) return [];
  const ids = issues.map((i) => post(dir, { by: 'driver', to: ['driver'], issue: true, text: `${i.text} (carried from ${i.issue}; its investigation is ${i.record})`, refs: [i.record].filter(Boolean) }).entry.id);
  const history = join(packet.workDir, 'history');
  mkdirSync(history, { recursive: true });
  renameSync(file, join(history, `${now.replace(/[:]/g, '')}-${basename(file)}`));
  return ids;
}

/**
 * A packet leaves the list (a change set merges or dissolves it): the issues carried into it go
 * to the packet `to` that takes its work. An open `to` (its workflow folder `toDir`) gets them on
 * its talk, as `campaign open` would; a written one gets them in its own issues file. The file of
 * the packet that leaves moves to `history/`. Returns null when nothing was carried into it.
 */
export function movePacketIssues(from, to, { toDir = null, now = nowIso() } = {}) {
  const file = packetIssuesFile(from);
  if (!existsSync(file)) return null;
  const issues = readPacketIssues(file);
  if (toDir) return { from: from.key, to: to.key, issues: issues.length, posted: importPacketIssues(from, toDir, { now }) };
  const target = packetIssuesFile(to);
  const had = readPacketIssues(target);
  const same = (a, b) => (a.placement ?? a.issue) === (b.placement ?? b.issue);
  writeFileAtomic(target, `${JSON.stringify({ packet: to.key, issues: [...had, ...issues.filter((i) => !had.some((h) => same(h, i)))] }, null, 2)}\n`);
  const history = join(from.workDir, 'history');
  mkdirSync(history, { recursive: true });
  renameSync(file, join(history, `${now.replace(/[:]/g, '')}-${basename(file)}`));
  return { from: from.key, to: to.key, issues: issues.length, file: basename(packetIssuesFile(to)) };
}

export function carryToPacket(packet, row) {
  const file = packetIssuesFile(packet);
  const issues = readPacketIssues(file);
  if (issues.some((i) => i.placement === row.placement)) return { packet: packet.key, carried: false, already: true };
  writeFileAtomic(file, `${JSON.stringify({ packet: packet.key, issues: [...issues, row] }, null, 2)}\n`);
  return { packet: packet.key, carried: true, file };
}

// The labels of the held question (lib/issue-place.mjs), and the words of an answer in other words.
// Park is read first: "Place as proposed ... then park it" parks. A proposal needs the words of a new
// packet, never "proposed" alone; a later packet needs "later". An answer that names none parks.
const LABELS = { 'add a slice in this workflow': 'add', 'leave it to a later packet or workflow': 'later', 'park it': 'park' };
const ANSWERS = { park: /\bpark/i, add: /\badd a (new )?slice\b/i, propose: /\bnew packet\b|\bpropose an? (new )?packet\b/i, later: /\blater\b/i };
/** The choice of an answer: add, propose, later or park. The exact label of an option wins. */
export function answerChoice(text) {
  const a = String(text ?? '').replace(/\s*\(recommended\)\s*/i, ' ').trim();
  const label = LABELS[a.toLowerCase().replace(/[.\s]+$/, '')];
  if (label) return label;
  for (const k of ['park', 'add', 'propose', 'later']) if (ANSWERS[k].test(a)) return k;
  return 'park';
}

/**
 * Place the issue `issueId` of the workflow folder `dir`.
 * @param {object} o
 * @param {string} o.projectRoot
 * @param {boolean} [o.apply] do what the rung says
 * @param {string[]|string} [o.running] the stages that run now (`implement:api`)
 * @param {boolean} [o.reviewOpen] the slug-wide review has not run
 * @param {boolean} [o.final] the second investigation: missing facts go to the person
 * @param {string} [o.as] the placer: driver (default) or session
 */
export function placeAndApply(dir, issueId, { projectRoot, apply = false, running = [], reviewOpen = false, final = false, as = 'driver' } = {}) {
  const issue = issuesOf(readTalk(dir)).find((i) => i.id === issueId);
  if (!issue) throw new Error(`issue place: ${issueId} is no issue of the talk; list them with talk read --issues`);
  const key = issueKeyOf(issueId);
  const record = issueRecordOf(key);
  const fm = frontmatterOfDoc(dir, record);
  if (!fm) throw new Error(`issue place: no investigation ${record}; the investigate agent writes it first`);
  if (issue.closed) return { issue: issueId, record, already: true, closed: issue.closed, placement: fm.placement ?? null };
  const index = frontmatterOfDoc(dir, INDEX_NAME) ?? {};
  const states = sliceStates(sliceRows(dir), running);
  const laters = laterPacketsOf(projectRoot, index);
  const packet = laters[0] ?? null;
  // The second question of a "later packet" answer that no packet clearly fits: which packet.
  const packetKey = `${issueQuestionKey(key)}-packet`;
  // The question after a new slice was chosen and no investigation proposed one.
  const sliceKey = `${issueQuestionKey(key)}-slice`;
  // A refusal, or a target that ended without the issue, places it one rung higher.
  const prior = fm.placement ?? null;
  const priorTargetDone = prior?.action === 'deliver' && prior.applied && String(prior.target) !== 'review:slug-wide'
    && states.find((s) => s.slice === String(prior.target).split(':')[1])?.done;
  const refused = issue.refused.length > 0 || priorTargetDone;
  if (prior?.applied && !refused && prior.status !== 'ask') return { issue: issueId, record, already: true, placement: prior };
  const decisions = decisionsOf(dir);
  // An answer that waits for a proposal still counts when the issue is placed again.
  const asked = prior?.status === 'ask' || (prior?.status === 'incomplete' && prior.answer);
  const packetAnswer = asked ? answeredBy(decisions, packetKey) : null;
  const sliceAnswer = asked ? answeredBy(decisions, sliceKey) : null;
  const answer = asked ? (packetAnswer ?? sliceAnswer ?? answeredBy(decisions, issueQuestionKey(key))) : null;
  if (prior?.status === 'ask' && prior.applied && !answer) return { issue: issueId, record, already: true, waiting: issueQuestionKey(key), placement: prior };
  if (prior?.status === 'ask' && prior.applied && prior.ask?.key === packetKey && !packetAnswer) return { issue: issueId, record, already: true, waiting: packetKey, placement: prior };
  if (prior?.status === 'ask' && prior.applied && prior.ask?.key === sliceKey && !sliceAnswer) return { issue: issueId, record, already: true, waiting: sliceKey, placement: prior };

  // The room of each slice and the load of the packet come from the roster, not from the investigation.
  const limits = limitsOf(projectRoot);
  const entries = rosterEntries(dir) ?? [];
  const size = packetSteps(dir, entries, limits);
  const room = Object.fromEntries(Object.entries(size.bySlice).filter(([, v]) => v.from !== 'limit').map(([s, v]) => [s, Math.max(0, limits.maxSteps - v.steps)]));
  const steps = Number(fm.size?.steps) > 0 ? Number(fm.size.steps) : 0;
  const nextLoad = packet ? packetLoad(projectRoot, packet, limits) : 0;
  const nextPacketFull = packet && nextLoad + steps > limits.budgetSteps ? `it holds ${nextLoad} steps of its budget of ${limits.budgetSteps}` : null;
  let p = answer ? fromAnswer(fm, answer, states, laters, index, { packetKey, sliceKey, issueText: issue.text, full: (x) => { const load = packetLoad(projectRoot, x, limits); return load + steps > limits.budgetSteps ? `it holds ${load} steps of its budget of ${limits.budgetSteps}` : null; } }) : placeIssue(fm, {
    slices: states, reporter: issue.by, reviewOpen, nextPacket: packet?.key ?? null, final, maxSteps: limits.maxSteps,
    room, budget: { steps: size.steps, limit: limits.budgetSteps }, nextPacketFull,
    above: refused && prior?.rung ? prior.rung : 0,
  });
  // A new slice was chosen, no investigation proposed one, and none is left to run: the person
  // adds the slice, or sends the issue elsewhere. The run never waits in silence for it.
  if (p.status === 'incomplete' && answer && final) {
    const what = String(fm.cause?.summary ?? issue.text).replace(/\s+/g, ' ').slice(0, 200);
    p = {
      status: 'ask', rung: null, target: null, action: 'hold', lower: p.lower, gate: null, why: `${p.why}; no investigation is left to propose it`,
      ask: { key: sliceKey, question: `You chose a new slice for this issue, and no investigation proposed one: ${what}. Add the slice yourself with slice add --by person and park the issue here, or send it elsewhere.`, options: ['Leave it to a later packet or workflow', 'Park it'], recommended: 'Park it' },
    };
  }
  const placement = { ...p, at: nowIso(), applied: false, ...(answer ? { answer: answer.id } : {}), ...(prior ? { previous: { rung: prior.rung, target: prior.target } } : {}) };
  setFields(dir, record, { placement });
  if (!apply || p.status === 'incomplete') return { issue: issueId, record, placement, applied: false };

  const line = placementLine(p);
  let result = null;
  const text = `${issue.text}${issue.refs.length ? ` {${issue.refs.join(', ')}}` : ''}`;
  if (p.action === 'deliver') {
    result = post(dir, { by: as, to: [p.target], re: issueId, kind: 'request', text: `${line}. Take this issue into your stage: ${text}. Investigation: ${record}. Close the thread when it is handled; when you cannot take it, reply "cannot: <why>".`, refs: issue.refs }).entry;
  } else if (p.action === 'carry') {
    result = carrySlice(dir, p.target, { issue: issueId, text: fm.cause?.summary ? `${fm.cause.summary} (${issue.text})` : issue.text, placement: record, steps: Number(fm.size?.steps) > 0 ? Number(fm.size.steps) : null, maxSteps: limits.maxSteps }, { decisions });
  } else if (p.action === 'add') {
    const prop = fm.proposal ?? {};
    const owner = String(fm.owner?.slice ?? '');
    const after = [...new Set([...(Array.isArray(prop.after) ? prop.after : []), ...(owner && states.some((s) => s.slice === owner && s.roster !== 'dropped') ? [owner] : [])])];
    result = addSlice(dir, {
      slice: p.target, title: prop.title, scope: prop.scope, ac: prop.ac, after, before: prop.before ?? [], files: prop.files ?? [],
      complexity: prop.complexity, uxImpact: prop.uxImpact ?? null, madeFor: key, limits,
      ...(answer ? { by: 'person', decision: answer.id } : { placement: record }),
    }, { decisions });
  } else if (p.action === 'packet') {
    const packet = laters.find((x) => x.key === String(p.target)) ?? laters[0];
    const row = { issue: `${index.slug ?? ''}:${issueId}`, text: fm.cause?.summary ?? issue.text, record: `${index.slug ?? ''}/${record}`, placement: `${index.slug ?? ''}/${record}`, steps: Number(fm.size?.steps) > 0 ? Number(fm.size.steps) : null, at: nowIso() };
    // An open packet has a workflow that reads its talk: the issue goes there. A written one gets it at campaign open.
    const target = packet.state === 'open' ? workflowDir(projectRoot, packet.slug) : null;
    result = target && existsSync(target)
      ? { packet: packet.key, carried: true, posted: post(target, { by: 'driver', to: ['driver'], issue: true, text: `${row.text} (carried from ${row.issue}; its investigation is ${row.record})`, refs: [row.record] }).entry.id }
      : carryToPacket(packet, row);
  } else if (p.action === 'propose') {
    const prop = fm.proposal ?? {};
    const workDir = dirname(originPacketFile(projectRoot, index));
    result = proposePacket(workDir, {
      title: prop.title ?? fm.cause?.summary ?? issue.text, goal: prop.scope ?? fm.cause?.summary ?? issue.text, ac: prop.ac ?? [],
      from: index.slug ?? null, issue: `${index.slug ?? ''}:${issueId}`, record: `${index.slug ?? ''}/${record}`,
    });
  } else if (p.action === 'hold') {
    result = holdQuestion(dir, { key: p.ask.key ?? issueQuestionKey(key), question: p.ask.question, stage: 'yolo', options: p.ask.options, recommended: p.ask.recommended });
  } else if (p.action === 'park') {
    result = { parked: true };
  } else if (p.action === 'gone') {
    result = { gone: true };
  }
  const closes = ['carry', 'add', 'packet', 'propose', 'park', 'gone'].includes(p.action);
  if (p.action !== 'deliver') post(dir, { by: as, to: [issue.by], re: issueId, kind: 'info', text: `${line}. Investigation: ${record}.` });
  if (closes) close(dir, as, issueId, `${line}; ${record}`);
  setFields(dir, record, { placement: { ...placement, applied: true, 'applied-at': nowIso() } });
  return { issue: issueId, record, placement: { ...placement, applied: true }, applied: true, result, closed: closes };
}

/** The placement that an answer of the person to the held question of an issue gives. */
function fromAnswer(fm, answer, states, laters, index = {}, { packetKey = null, sliceKey = null, issueText = '', full = () => null } = {}) {
  const a = String(answer.answer ?? '');
  const lower = [{ rung: 'person', failed: `the person answered: ${a}` }];
  const packet = laters[0] ?? null;
  // The answer to "which later packet": the packet that it names, a new packet, or parked.
  if (packetKey && answer.key === packetKey) {
    // "Packet <key>: <goal>" names its packet first; else a key that the answer says as a word.
    const head = /^\s*packet\s+([^\s:]+)/i.exec(a)?.[1]?.toLowerCase() ?? null;
    const tokens = new Set(a.toLowerCase().split(/[\s:,;()"'`]+/).filter(Boolean));
    const named = (head && laters.find((x) => x.key.toLowerCase() === head)) ?? laters.find((x) => tokens.has(x.key.toLowerCase()));
    if (named) return { status: 'placed', rung: 6, target: named.key, action: 'packet', why: `the person chose the packet ${named.key} (${answer.id})`, lower, gate: null };
    if (index?.['origin-packet'] && ANSWERS.propose.test(a)) return { status: 'placed', rung: 7, target: 'proposal', action: 'propose', why: `the person sent it to a new packet of the list (${answer.id})`, lower, gate: null };
    return { status: 'placed', rung: null, target: null, action: 'park', why: `the person answered "${a}" (${answer.id})`, lower, gate: null };
  }
  const choice = answerChoice(a);
  // The answer after a chosen slice that no investigation proposed: the person adds the slice.
  if (sliceKey && answer.key === sliceKey && choice === 'add') return { status: 'placed', rung: null, target: null, action: 'park', why: `the person adds the slice with slice add --by person (${answer.id})`, lower, gate: null };
  if (choice === 'add') {
    const name = String(fm.proposal?.slice ?? '').trim();
    // The answer stays the person's: with no proposal the thread stays open, and the issue is
    // investigated again for one, never parked in its place.
    if (!name) return { status: 'incomplete', rung: null, target: null, action: 'investigate-again', missing: ['proposal'], why: `the person chose a new slice (${answer.id}), but the investigation proposes none: it needs a proposal (slice, scope, ac), or the person adds it with slice add --by person`, lower, gate: null };
    return { status: 'placed', rung: 5, target: name, action: 'add', why: `the person chose a new slice (${answer.id})`, lower, gate: { pass: true, failed: [], by: 'person' } };
  }
  // A new packet, or a later packet when no packet of the list is next: the list gets a proposal,
  // which the person confirms into the board (campaign.mjs confirm).
  if (index?.['origin-packet'] && (choice === 'propose' || (choice === 'later' && !packet))) return { status: 'placed', rung: 7, target: 'proposal', action: 'propose', why: `the person sent it to a new packet of the list (${answer.id})`, lower, gate: null };
  // A later packet: the earliest one whose scope covers the issue, never one that keeps the
  // behaviour the same. When none clearly does, the person picks the packet.
  if (choice === 'later' && packet) {
    const m = matchLaterPacket(fm, issueText, laters, { full });
    if (m.packet) return { status: 'placed', rung: 6, target: m.packet.key, action: 'packet', why: `the person sent it to a later packet (${answer.id}); ${m.packet.key} is the first whose scope covers it${m.refused.length ? ` (not ${m.refused.map((r) => `${r.key}: ${r.why}`).join('; ')})` : ''}`, lower, gate: null };
    const open = laters.filter((x) => !keepsBehaviour(x)).slice(0, 3);
    const options = [...open.map((x) => `Packet ${x.key}: ${(x.sections?.goal || x.title).replace(/\s+/g, ' ').slice(0, 90)}`), 'A new packet', 'Park it'];
    return {
      status: 'ask', rung: null, target: null, action: 'hold', lower, gate: null,
      why: `the person sent it to a later packet (${answer.id}), and no later packet clearly covers it${m.refused.length ? ` (${m.refused.map((r) => `${r.key}: ${r.why}`).join('; ')})` : ''}`,
      ask: { key: packetKey, question: `Which later packet takes this issue? ${String(fm.cause?.summary ?? issueText).replace(/\s+/g, ' ').slice(0, 200)}`, options, recommended: options[0] },
    };
  }
  return { status: 'placed', rung: null, target: null, action: 'park', why: `the person ${ANSWERS.park.test(a) ?'parked it' : `answered "${a}"`} (${answer.id})`, lower, gate: null };
}
