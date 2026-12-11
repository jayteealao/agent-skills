// The record and decision operations that the CLI (scripts/wf.mjs) and the library
// (lib/wf-api.mjs) share. Each one returns data and prints nothing, so both doors keep the
// same rules: the record names, the enum check of the schema, and the settle of a question.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KINDS, addDecision, appendEntry, decisionsOf, hasSlices, liveDecisions, personHere, projectRootOf, readDecisions } from './decisions.mjs';
import { SLICE_CLOSED } from './enums.mjs';
import { limitsOf } from './limits.mjs';
import { PATH_FORMS, applySet, enumAt, parseSetArg } from './record-path.mjs';
import { putChecked } from './record-put.mjs';
import { assertNoProtectedChange } from './protected-fields.mjs';
import { INDEX_NAME, docText, frontmatterOfDoc, listDocs, markSuperseded, recordPlaceNote, readDoc, replaceOnce, replaceSection, updateFields, writeDoc } from './records.mjs';
import { agentFix, refuse } from './fix.mjs';
import { rosterOf } from './roster-edit.mjs';
import { rosterLimitProblems, rosterMoveProblems, syncRosterCopies } from './roster.mjs';
import { verifyResultProblems } from './verify-gate.mjs';
import { STANDING_RULE_BY, refuseUncoveredStanding } from './standing.mjs';
import { steerTouchesBar } from './orchestrate.mjs';
import { parse as parseYaml } from './yaml.mjs';

const SCHEMA_FILE = fileURLToPath(new URL('../schemas/frontmatter.schema.json', import.meta.url));

export function schemaOf() {
  return JSON.parse(readFileSync(SCHEMA_FILE, 'utf8'));
}

export function resolveRef(schema, node) {
  let n = node;
  while (n?.$ref) n = schema.$defs[n.$ref.split('/').pop()];
  return n ?? {};
}

/** The definition whose `type` property accepts the given artifact type. */
export function defOfType(schema, type) {
  for (const branch of (schema.allOf ?? []).flatMap((a) => a.oneOf ?? [])) {
    const def = resolveRef(schema, branch);
    const t = def.properties?.type;
    if (t?.const === type || t?.enum?.includes(type)) return def;
  }
  return null;
}

// An answer settles its question at once: its key leaves `open-questions` of the index.
// Only a stage rewrites the rest of the index, so without this the status shows the
// workflow as blocked until that stage runs again.
/**
 * A question held for the person ends on an answer of the person, a delegate or a standing rule
 * (lib/decide-wait.mjs). A stage answer under the key of a held question is refused. `by` is the
 * by of the entry as given; with none, the entry is by the stage.
 */
export function refuseStageAnswerToHeld(dir, { key, kind, by } = {}) {
  // A kind that the store refuses is refused there, with the kinds it takes.
  if (!key || !KINDS.includes(String(kind ?? 'answer')) || ['note', 'steer', 'settled'].includes(String(kind ?? 'answer'))) return;
  const as = by ?? 'stage';
  if (as !== 'stage') return;
  const held = frontmatterOfDoc(dir, INDEX_NAME)?.['open-questions'];
  if (!Array.isArray(held) || !held.some((q) => (q && typeof q === 'object' ? q.key ?? q.id : q) === key)) return;
  throw refuse(`decide add: ${key} is a question held for the person, and a stage answer does not settle it`, agentFix('Hold the question and wait for its answer with decide wait, or record your own choice under another key.'));
}

export function settleQuestion(dir, key) {
  if (!key) return false;
  if (!Array.isArray(frontmatterOfDoc(dir, INDEX_NAME)?.['open-questions'])) return false;
  let settled = false;
  updateFields(dir, INDEX_NAME, (fm) => {
    const open = Array.isArray(fm['open-questions']) ? fm['open-questions'] : [];
    const kept = open.filter((q) => (q && typeof q === 'object' ? q.key ?? q.id : q) !== key);
    if (kept.length === open.length) return false;
    fm['open-questions'] = kept;
    settled = true;
  });
  return settled;
}

// A stage that holds a question and continues with other work publishes it in `open-questions`
// of the index, so the watch, a look-in and decide list can name its exact key; `blocks` names
// the work that waits for the answer. A second hold of the same key
// replaces the entry. `settleQuestion` removes it when an answer with that key is recorded.
export function holdQuestion(dir, q) {
  if (!q?.key) throw refuse('decide hold: --key is required', agentFix('Run decide hold again with --key, a short stable name of the question.'));
  if (!q.question) throw refuse('decide hold: --question is required', agentFix('Run decide hold again with --question, the question in full.'));
  const entry = {
    key: q.key, question: q.question, stage: q.stage ?? null,
    ...(q.slice && q.slice !== 'slug-wide' ? { slice: q.slice } : {}),
    ...(q.options?.length ? { options: q.options } : {}),
    ...(q.recommended ? { recommended: q.recommended } : {}),
    // The causes (a red, a finding, a check) whose work waits for the answer; the rest goes on.
    ...(q.blocks?.length ? { blocks: q.blocks } : {}),
    'held-at': q.heldAt ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
  };
  // A question is held by its key and its slice: two stages that work at the same time can hold the
  // same key for two slices, and neither takes the question of the other out of the index.
  const sliceOf = (x) => (x && typeof x === 'object' && x.slice && x.slice !== 'slug-wide' ? x.slice : null);
  const mine = q.slice && q.slice !== 'slug-wide' ? q.slice : null;
  let replaced = false;
  updateFields(dir, INDEX_NAME, (fm) => {
    const open = Array.isArray(fm['open-questions']) ? fm['open-questions'] : [];
    const kept = open.filter((x) => (x && typeof x === 'object' ? x.key ?? x.id : x) !== q.key || sliceOf(x) !== mine);
    replaced = kept.length !== open.length;
    fm['open-questions'] = [...kept, entry];
  }, { missing: () => refuse(`decide hold: the workflow has no ${INDEX_NAME}`, agentFix('Run the command again with the slug of a workflow that status lists.')) });
  return { entry, replaced };
}

// The short names of a record for `record get` and `record set`.
const RECORD_ALIASES = { index: INDEX_NAME, state: INDEX_NAME, meta: INDEX_NAME };
// A name without `.md` (`05-implement-api`) names the same record.
export const recordName = (n) => RECORD_ALIASES[n] ?? (/^\d{2}[a-z]?-[^.]+$/.test(n) ? `${n}.md` : n);
export const noRecord = (name, slug, dir) => `no record ${name}${recordPlaceNote(recordName(String(name)))} in ${slug}; its records are: ${listDocs(dir).join(', ') || 'none'}`;

/**
 * The record that a name fits, by these rules, in order; the first rule with a match wins:
 *   1. the exact name, `index`, or the name with `.md` added (`04-plan-api`);
 *   2. the name without its number (`implement-api` → 05-implement-api.md, `review` → 07-review.md);
 *   3. the name and a dash start the record name, with or without its number
 *      (`05-implement` or `implement` → 05-implement-api.md).
 * A rule that fits more than one record is an error that lists them. A name that fits no
 * record comes back as `recordName` gives it, so the reader says "no record".
 */
export function resolveRecord(dir, name, verb = 'record') {
  const n = recordName(String(name));
  let exact = null;
  try { exact = readDoc(dir, n); } catch { /* a folder of that name is not a record */ }
  if (n === INDEX_NAME || exact) return n;
  const names = listDocs(dir);
  const want = n.replace(/\.md$/, '');
  const stem = (r) => r.replace(/\.md$/, '');
  const bare = (r) => stem(r).replace(/^\d{2}[a-z]?-/, '');
  const rules = [
    (r) => bare(r) === want,
    (r) => stem(r).startsWith(`${want}-`) || bare(r).startsWith(`${want}-`),
  ];
  for (const fits of rules) {
    const hits = names.filter((r) => r !== INDEX_NAME && fits(r));
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) throw refuse(`${verb}: ${name} fits ${hits.length} records: ${hits.join(', ')}; name one of them`, agentFix('Run the command again with one of the record names that the error lists.'));
  }
  return n;
}

/**
 * Apply the path forms of `record set` to one record (lib/record-path.mjs). A value outside the
 * enum of the schema is refused with the allowed values. Returns `{ frontmatter, keys }`.
 */
/**
 * Throw unless `id` names a decision that a finding may be dismissed by: a live answer, steer
 * or approval of the person. `findings set --decision` and the library's `findings.set` check it.
 */
export function checkDismissDecision(dir, id, what = 'findings set') {
  const d = decisionsOf(dir).find((x) => x.id === id);
  if (!d) throw refuse(`${what}: no decision ${id}`, agentFix('List the decisions with decide list, then run the command again with an id that it lists.'));
  if (d['superseded-by'] === 'ended') throw refuse(`${what}: decision ${d.id} was ended${d['ended-why'] ? `: ${d['ended-why']}` : ''}`, agentFix('Run the command again with the id of a live answer, steer or approval of the person.'));
  if (d['superseded-by']) throw refuse(`${what}: decision ${d.id} is superseded by ${d['superseded-by']}`, agentFix('Run the command again with the id of the decision that supersedes it.'));
  if (!personHere(d) || !['answer', 'steer', 'approval'].includes(d.kind)) throw refuse(`${what}: decision ${d.id} is not an answer, steer or approval of the person`, agentFix('Run the command again with the id of an answer, steer or approval of the person.'));
}

/** A `cleared-by` of a deferral names its evidence: a probe or verify receipt, or a decision that the store holds. */
const CLEARING = /^(probe|verify|receipt)[-:]\S/;

/**
 * Apply the path forms of `record set` to one record. A move of a roster status follows
 * canMove (lib/roster.mjs): `reopen` is the reason of a move of a complete slice back to
 * in-progress. A change of the roster holds the limits of the project (`root` names it).
 */
export function setRecordPaths(dir, name, args, { slug = basename(dir), root = null, reopen = null } = {}) {
  const schema = schemaOf();
  const changes = args.map((a) => (typeof a === 'string'
    ? parseSetArg(a)
    : a));
  const isRoster = basename(name) === '03-slice.md';
  // A compressed slice on a workflow that was never sliced (an rca, a fix in slug mode) starts the
  // roster: with no 03-slice.md, dispatch, status and the steps know no slice.
  if (isRoster && !frontmatterOfDoc(dir, '03-slice.md') && changes.length && changes.every((c) => c.op === '+=' && c.path.length === 1 && c.path[0].key === 'slices')) {
    const at = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    writeDoc(dir, '03-slice.md', {
      frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug, status: 'complete', 'stage-number': 3, 'created-at': at, 'updated-at': at, tags: [], refs: { index: INDEX_NAME }, 'next-command': '', 'next-invocation': '', slices: [] },
      body: ['# Slices', '', 'The roster of the slices that were added to this workflow on their own, before or without a slice stage.', ''].join('\n'),
    });
  }
  // The read, the path changes and the write are one step under the lock: a path into a list
  // (`slices[api].status`) changes the list that is on disk now, not a copy read before.
  const written = updateFields(dir, name, (fm) => {
    const before = isRoster && Array.isArray(fm.slices) ? structuredClone(fm.slices) : null;
    const deferralsBefore = structuredClone(Array.isArray(fm['runtime-evidence-deferrals']) ? fm['runtime-evidence-deferrals'] : []);
    const def = defOfType(schema, fm.type ?? (name === INDEX_NAME ? 'index' : null));
    const fmBefore = structuredClone(fm);
    for (const c of changes) {
      const allowed = def && c.op === '=' && c.value !== null ? enumAt(def, c.path, (n) => resolveRef(schema, n)) : null;
      if (allowed && !allowed.includes(c.value)) {
        throw refuse(`record set: ${c.key}=${c.value} is not allowed; the values are: ${allowed.join(', ')}. The path forms are: ${PATH_FORMS}`, agentFix('Run record set again with one of the values that the error lists.'));
      }
      applySet(fm, c);
    }
    for (const k of new Set(changes.map((c) => c.path[0].key))) if (fm[k] == null) delete fm[k];
    // A verify that says pass agrees with its own acceptance counts, whichever write sets it.
    if (/^06-verify(-[^.]+)?\.md$/.test(basename(name))) {
      const bad = verifyResultProblems(fm);
      if (bad.length) throw refuse(`record set: the verify: ${bad.join('; ')}`, agentFix('Run record set again with the result that the evidence supports (result=partial or result=fail), or evidence each AC first.'));
    }
    if (before) {
      const moves = rosterMoveProblems(before, fm.slices, { reopen });
      if (moves.length) throw refuse(`record set: the roster: ${moves.join('; ')}`, agentFix('Run record set again with a status that the move allows. A complete slice reopens with --reopen "<reason>".'));
      // A reopen names its reason in the entry.
      if (reopen) {
        const was = new Map(before.map((e) => [e?.slug, e?.status]));
        fm.slices = fm.slices.map((e) => (e && was.get(e.slug) === 'complete' && e.status === 'in-progress' ? { ...e, 'reopen-reason': String(reopen) } : e));
      }
      let decisions = [];
      try { decisions = liveDecisions(decisionsOf(dir)); } catch { decisions = []; }
      const limits = rosterLimitProblems(dir, fm.slices, limitsOf(root), { stored: before, decisions, override: fm['limit-override'] ?? null });
      if (limits.length) throw refuse(`record set: the roster: ${limits.join('; ')}`, agentFix('Keep the roster inside the limits: split the slice or the packet. When the person accepts the roster as it is, write the id of that answer as limit-override.'));
    }
    // A deferral is cleared by its evidence: a receipt, or a decision that the store holds. Only a
    // cleared-by that this write changes is checked, so an older entry with a value of an earlier
    // form does not block an append or a change of another entry.
    if (Array.isArray(fm['runtime-evidence-deferrals'])) {
      const clearedOf = (d) => (d && typeof d === 'object' ? d['cleared-by'] ?? null : null);
      const changed = fm['runtime-evidence-deferrals'].filter((d, i) => JSON.stringify(clearedOf(d)) !== JSON.stringify(clearedOf(deferralsBefore[i])));
      const ids = changed.length ? new Set(decisionsOf(dir).filter((e) => !e['superseded-by']).map((e) => e.id)) : new Set();
      for (const d of changed) {
        const v = clearedOf(d);
        if (v == null || v === '') continue;
        const s = String(v).trim();
        if (/^D-\d+$/.test(s) ? !ids.has(s) : !CLEARING.test(s)) throw refuse(`record set: cleared-by ${s} of the deferral of ${d.slice ?? '?'} names no evidence: it takes a probe or verify receipt (probe:<descriptor>) or the id of a live decision`, agentFix('Clear the deferral with the evidence that cleared it: the receipt of the probe or verify run, or the id of the decision of the person that accepts it.'));
      }
    }
    // A field of the person, or of the op that owns it, is not a field of record set.
    assertNoProtectedChange(`record set ${name}`, fmBefore, fm, { dir });
  }, { missing: () => refuse(noRecord(name, slug, dir), agentFix('Run the command again with the name of a record of the workflow.')) });
  // A change of the roster, a slice record or the plan index brings the read-only copies of the roster in step.
  if (/^(03-slice(-[^.]+)?|04-plan)\.md$/.test(basename(name))) syncRosterCopies(dir);
  return { frontmatter: written, keys: changes.map((c) => c.key) };
}

/**
 * Change the body of one record in place, with the checks of `record put`, and no draft:
 * `{ section, text }` replaces the text under one `##` heading, and `{ replace, with }` makes
 * one exact replacement (refused when the text matches zero times or more than once).
 * `updated-at` moves when the record has it. Returns the result of the put.
 */
export function editRecord(dir, name, change, { slug = basename(dir), root = null, now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') } = {}) {
  const doc = readDoc(dir, name);
  if (!doc?.frontmatter) throw refuse(noRecord(name, slug, dir), agentFix('Run the command again with the name of a record of the workflow.'));
  let body;
  if (change.section !== undefined) body = replaceSection(doc.body, change.section, change.text ?? '');
  else if (change.replace !== undefined) body = replaceOnce(doc.body, change.replace, change.with ?? '');
  else throw refuse('record edit: give --section <heading> --from <file>, or --replace <old> --with <new> (in a tool call or in code: the fields section + text, or replace + with)', agentFix('Run record edit again with --section <heading> --from <file>, or with --replace <old> --with <new>; in a tool call or in code, with the fields section and text, or replace and with.'));
  const frontmatter = Object.hasOwn(doc.frontmatter, 'updated-at') ? { ...doc.frontmatter, 'updated-at': now } : doc.frontmatter;
  const tmp = mkdtempSync(join(tmpdir(), 'wf-edit-'));
  try {
    const path = join(tmp, basename(name));
    writeFileSync(path, docText({ frontmatter, body }));
    return putChecked(dir, path, { root });
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

/** The frontmatter fields `keys` of a record; a missing field reads as null. */
export const pick = (fm, keys) => Object.fromEntries(keys.map((k) => [k, k.split('.').reduce((v, p) => (v == null ? undefined : v[p]), fm) ?? null]));

/**
 * Record one answer or decision as `decide add` does: the entry supersedes the older ones of
 * its key, the records that name them get a marker, and an answer settles its open question.
 * `a` is `{ kind, key, question, answer, by, packet, slice, files, stage, source, rewrote }`.
 */
/** Throw when a note names a slice that is complete: a note is a hand-off to work that is still to do. */
export function refuseNoteToDoneSlice(dir, a) {
  if (a.kind === 'note' && a.slice && a.slice !== 'slug-wide') {
    let status = null;
    try { status = rosterOf(dir).find((s) => s.slug === a.slice)?.status ?? null; } catch { status = null; }
    if (SLICE_CLOSED.has(status)) {
      throw refuse(`decide add: the slice ${a.slice} is ${status}, so it reads no note`, agentFix('Fix the matter in your own slice. A red test that your slice turned red is yours to make green. When it cannot be fixed there, hold a question for the person with decide hold.'));
    }
  }
}

/** The store input of one entry of decide add: the flags of the call are the default of each entry. */
function decideInput(a, { by = null, stage = null, kind = null, cls = null } = {}) {
  // The flags of the call (--kind, --class) are the default of every entry of a file; an entry
  // that names its own wins.
  a = { ...a, kind: a.kind ?? kind ?? undefined, class: a.class ?? cls ?? undefined };
  return {
    kind: a.kind, key: a.key, question: a.question, answer: a.answer, by: a.by ?? by,
    scope: { packet: a.packet, slice: a.slice && a.slice !== 'slug-wide' ? a.slice : undefined, files: a.files },
    stage: a.stage ?? stage, source: a.source, rewrote: Array.isArray(a.rewrote) ? a.rewrote : [],
    class: a.class, replaces: Array.isArray(a.replaces) ? a.replaces : [],
    // The witness id `A-<n>` that the question hook gave back: it names the logged answer that
    // proves an entry by the person (lib/answer-witness.mjs). The store does not keep it.
    ...(typeof a.witness === 'string' && a.witness.trim() ? { witness: a.witness.trim() } : {}),
  };
}

/**
 * Check every entry of a decide add call on a copy of the store before any is written: an entry
 * that the proof of the person or a rule refuses refuses the whole call, so a call never writes
 * half of its entries.
 */
/**
 * An entry `by: standing rule` needs no proof of the person, so a standing answer of the project
 * must cover its key and its answer (lib/standing.mjs standingCover): a question of intent never is.
 */
export function refuseUncoveredStandingEntry(dir, { key, answer, by, questionClass = null } = {}, root = null) {
  if (by !== STANDING_RULE_BY) return null;
  return refuseUncoveredStanding(root ?? projectRootOf(dir), { key, answer, cls: questionClass });
}

export function checkDecideAll(dir, list, defaults = {}, { root = null } = {}) {
  const store = readDecisions(dir);
  const sliced = hasSlices(dir);
  const copy = structuredClone(store);
  copy.lastId = store.lastId;
  for (const a of list) {
    refuseNoteToDoneSlice(dir, { ...a, kind: a.kind ?? defaults.kind ?? undefined });
    refuseStageAnswerToHeld(dir, { key: a.key, kind: a.kind ?? defaults.kind, by: a.by ?? defaults.by });
    refuseUncoveredStandingEntry(dir, { key: a.key, answer: a.answer, by: a.by ?? defaults.by, questionClass: a.questionClass }, root);
    refuseDelegateOverPerson(dir, { key: a.key, answer: a.answer, by: a.by ?? defaults.by, kind: a.kind ?? defaults.kind });
    appendEntry(copy, decideInput(a, defaults), { root, sliced });
  }
}

/** The contract of an orchestrate run of this workflow, or null. */
function orchestrateContract(dir) {
  const file = join(dir, 'orchestrate', 'contract.yaml');
  if (!existsSync(file)) return null;
  try { return parseYaml(readFileSync(file, 'utf8')) ?? null; } catch { return null; }
}

/**
 * In an orchestrate run, a choice of the lead never overrides the person: a delegate entry with
 * the key of a live steer is refused, and so is one that moves the bar of a measure outcome.
 */
export function refuseDelegateOverPerson(dir, { key, answer, by, kind }) {
  if (by !== 'delegate' || kind === 'steer') return;
  const contract = orchestrateContract(dir);
  if (!contract) return;
  const steer = liveDecisions(readDecisions(dir)).find((e) => e.kind === 'steer' && e.key === key);
  if (steer) throw refuse(`decide add: ${key} is a live steer of the person, and a delegate choice does not override it`, agentFix('Follow the steer. When it cannot hold, hold a question for the person with decide hold.'));
  const bar = steerTouchesBar(contract, answer);
  if (bar) throw refuse(`decide add: the answer moves the bar of ${bar}, which is the person's`, agentFix('Keep the bar of the contract. A new bar is a contract change: propose it with orchestrate change propose, and the person approves it.'));
}

/** The live entry that a call would write again word for word: the same key, answer and author. */
function sameLiveEntry(dir, a, by) {
  try {
    return liveDecisions(readDecisions(dir)).find((e) => e.key === a.key && String(e.answer ?? '') === String(a.answer ?? '') && (e.by ?? null) === (a.by ?? by ?? null) && (!a.kind || e.kind === a.kind)) ?? null;
  } catch { return null; }
}

export function decideAdd(dir, a, { by = null, stage = null, kind = null, cls = null, root = null } = {}) {
  // A call that repeats a live entry writes nothing: a retry after a lost reply is safe.
  const again = a.key ? sameLiveEntry(dir, a, by) : null;
  if (again) return { entry: again, superseded: [], marked: [], settled: false, already: true };
  refuseDelegateOverPerson(dir, { key: a.key, answer: a.answer, by: a.by ?? by, kind: a.kind ?? kind });
  refuseNoteToDoneSlice(dir, { ...a, kind: a.kind ?? kind ?? undefined });
  refuseStageAnswerToHeld(dir, { key: a.key, kind: a.kind ?? kind, by: a.by ?? by });
  refuseUncoveredStandingEntry(dir, { key: a.key, answer: a.answer, by: a.by ?? by, questionClass: a.questionClass }, root);
  const r = addDecision(dir, decideInput(a, { by, stage, kind, cls }), { root });
  const marked = markSuperseded(dir, r.superseded, r.entry.id);
  return { ...r, marked, settled: !['steer', 'note', 'settled'].includes(r.entry.kind) && settleQuestion(dir, r.entry.key) };
}
