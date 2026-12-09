// The decision store of a workflow: .ai/workflows/<slug>/decisions.yaml.
//
// One keyed list holds every answer, standing steer, approval, try-out verdict and delegated
// choice. An entry is live until a later entry supersedes it. A later entry with the same key
// and the same scope supersedes the earlier one, so a question is asked once and a reversal is
// one more entry. A brief takes only the live entries in its scope.
//
//   id             D-001, D-002, ... in the order of writing
//   at             the time of writing (ISO 8601, seconds)
//   kind           answer | steer | approval | try-out | delegate | note | settled
//                  steer: a standing rule of the person. note: a hand-off from a stage to one
//                  slice, open until it is ended. settled: a decision that a stage settled itself;
//                  it is kept for the count and the audit, and no list or brief shows it unless asked.
//   key            a stable question key, or null for a free steer
//   question       the question as asked, or null
//   answer         the answer, exact
//   by             person | policy | delegate | standing:<id> (a case that a standing answer settled)
//                  | standing rule (a standing answer of the project) | standing default (of a campaign)
//   scope          { list, packet, slice, files } — an absent field means every packet, slice or file;
//                  list: a steer of a brainstorm for every packet of its list (read live, never copied)
//   folded-into    where a steer was written into a packet's shape: `<record> r<n>` for a steer of the
//                  packet, or `{ <packet>: <record> r<n> }` for a list steer
//   stage          the stage that asked, or null
//   source         where the entry came from (a stage, or the file an import read)
//   rewrote        the records that the answer changed, for an answer that changes the build
//   class          implementation-detail | intent-bearing, for a settled or a delegate entry
//   superseded-by  the id of the entry that replaced this one, `ended` for an entry that was
//                  ended with no successor (with ended-at and ended-why), or null
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { writeFileAtomic } from './atomic-write.mjs';
import { withFileLock } from './file-lock.mjs';
import { parse, stringify } from './yaml.mjs';
import { agentFix, refuse } from './fix.mjs';
import { clip, compact } from './output-budget.mjs';
import { SLICE_CLOSED } from './enums.mjs';
import { requirePerson } from './person-proof.mjs';
import { witnessedEntry } from './answer-witness.mjs';
import { machineName } from './home.mjs';
import { lastRunEndAt } from './stop-request.mjs';

export const DECISIONS_FILE = 'decisions.yaml';
export const KINDS = ['answer', 'steer', 'approval', 'try-out', 'delegate', 'note', 'settled'];
export const BY = ['person', 'policy', 'delegate', 'stage'];
/** The `by` of an entry imported from po-answers.md or steer.md: it proves no word of the person. */
export const LEGACY_BY = 'legacy';
/** The stages that run as agents of a build. They write notes and settled entries, never a steer. */
export const STAGE_WRITERS = ['plan', 'implement', 'verify', 'review'];
export const CLASSES = ['implementation-detail', 'intent-bearing'];
/** The `superseded-by` of an entry that was ended with no successor. */
export const ENDED = 'ended';
export const LEGACY_ANSWERS = 'po-answers.md';
export const LEGACY_STEER = 'steer.md';

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const idOf = (n) => `D-${String(n).padStart(3, '0')}`;
const norm = (p) => String(p).replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');

/**
 * The entries that are no longer live (superseded or ended) move to this file when the store
 * passes DECISIONS_ROTATE_BYTES. `decide list --all` reads both.
 */
export const DECISIONS_HISTORY_FILE = 'decisions-history.yaml';
export const DECISIONS_ROTATE_BYTES = 25 * 1024;

const idNum = (id) => Number(String(id ?? '').replace(/^D-/, '')) || 0;
/** The highest id that the store has minted: its entries, and the `last-id` kept when entries moved to the history. */
export const maxIdOf = (list) => list.reduce((m, e) => Math.max(m, idNum(e.id)), idNum(list.lastId));

const withLastId = (list, lastId) => {
  Object.defineProperty(list, 'lastId', { value: lastId ?? null, writable: true, enumerable: false, configurable: true });
  return list;
};

/** Read the store. A missing file is an empty store. The list carries `lastId`, the highest id ever minted. */
export function readDecisions(slugDir) {
  const file = join(slugDir, DECISIONS_FILE);
  if (!existsSync(file)) return withLastId([], null);
  const doc = parse(readFileSync(file, 'utf8')) ?? {};
  return withLastId(Array.isArray(doc.decisions) ? doc.decisions : [], doc['last-id'] ?? null);
}

/** The entries moved to the history, in the order of writing. */
export function readDecisionsHistory(slugDir) {
  const file = join(slugDir, DECISIONS_HISTORY_FILE);
  if (!existsSync(file)) return [];
  const doc = parse(readFileSync(file, 'utf8')) ?? {};
  return Array.isArray(doc.decisions) ? doc.decisions : [];
}

/** The text of a store that holds a list. */
export const storeText = (list, lastId = list.lastId ?? null) => `${stringify({ schema: 'sdlc/v1', type: 'decisions', ...(lastId ? { 'last-id': lastId } : {}), decisions: list })}\n`;

/**
 * Write the store whole, through a temp file of this write. Over DECISIONS_ROTATE_BYTES, the
 * entries that are no longer live move to the history file first, and `last-id` keeps the
 * highest id, so no id is minted twice.
 */
export function writeDecisions(slugDir, list) {
  let text = storeText(list);
  if (Buffer.byteLength(text, 'utf8') > DECISIONS_ROTATE_BYTES && list.some((e) => !isLive(e))) {
    const last = idOf(maxIdOf(list));
    const gone = list.filter((e) => !isLive(e));
    const live = list.filter((e) => isLive(e));
    const history = readDecisionsHistory(slugDir);
    const have = new Set(history.map((e) => e.id));
    writeFileAtomic(join(slugDir, DECISIONS_HISTORY_FILE), storeText([...history, ...gone.filter((e) => !have.has(e.id))], null));
    list.splice(0, list.length, ...live);
    withLastId(list, last);
    text = storeText(list, last);
  }
  writeFileAtomic(join(slugDir, DECISIONS_FILE), text);
}

// A read-modify-write of the store holds the lock of the store file, so two writers lose no
// entry and never mint one id twice.
const withStoreLock = (slugDir, fn) => withFileLock(join(slugDir, DECISIONS_FILE), fn);

export function cleanScope(scope = {}) {
  const s = {};
  // `list`: a steer of a brainstorm that binds every packet of its list that is not done. Each
  // brief of a packet reads it live from the brainstorm; it is never copied into a packet.
  if (scope.list) s.list = String(scope.list);
  if (scope.packet) s.packet = String(scope.packet);
  if (scope.slice) s.slice = String(scope.slice);
  const files = (Array.isArray(scope.files) ? scope.files : String(scope.files ?? '').split(','))
    .map((f) => f.trim()).filter(Boolean).map(norm).sort();
  if (files.length) s.files = files;
  return s;
}

// An approval or a try-out verdict sits beside the choice that it judges, under the same key:
// it supersedes only an earlier verdict of its own kind. A note and a settled entry are what a
// build stage wrote: each supersedes only its own kind, so it never takes the place of an answer or
// a steer of the person under the same key. Every other kind is a choice.
const OWN_FAMILY = ['approval', 'try-out', 'note', 'settled'];
const familyOf = (kind) => (OWN_FAMILY.includes(kind) ? kind : 'choice');

const sameScope = (a = {}, b = {}) => JSON.stringify(cleanScope(a)) === JSON.stringify(cleanScope(b));

// A file in an entry scope covers itself and, as a folder, everything under it.
const covers = (entryFile, file) => file === entryFile || file.startsWith(`${entryFile}/`) || entryFile.startsWith(`${file}/`);

/**
 * True when an entry applies to a query scope. Each field of the entry scope must agree with
 * the same field of the query; a field that the query does not give does not narrow it.
 */
export function inScope(entry, query = {}) {
  const s = cleanScope(entry.scope);
  const q = cleanScope(query);
  if (s.packet && q.packet && s.packet !== q.packet) return false;
  if (s.slice && q.slice && s.slice !== q.slice) return false;
  if (s.files && q.files && !s.files.some((f) => q.files.some((g) => covers(f, g)))) return false;
  return true;
}

export const isLive = (e) => !e['superseded-by'];

/** True when an entry is the person's own: ending or replacing it takes the proof of the person. */
export const ofPerson = (e) => e?.by === 'person';

/**
 * True when an entry by the person counts as the person's on this computer: one written here, or
 * one from before entries named their computer. An entry that a sync brought from another
 * computer is kept and read, but a gate that needs the person does not count it until the person
 * records it again here: anyone with push to the records repo can write one.
 */
export const personHere = (e, here = machineName()) => ofPerson(e) && (!e.machine || e.machine === here);

/** The project root of a local workflow folder (<root>/.ai/workflows/<slug>), or null for a records clone. */
export function projectRootOf(slugDir) {
  const m = /^(.*)[\\/]\.ai[\\/]workflows[\\/][^\\/]+[\\/]?$/.exec(resolve(String(slugDir)));
  return m ? m[1] : null;
}

/** The prefix of the key of a standing answer: `standing:<kind>` settles each question `<kind>:<case>`. */
export const STANDING_PREFIX = 'standing:';

/** True when an entry was settled by a standing answer: its `by` is `standing:<id>`. */
const byStanding = (by) => typeof by === 'string' && by.startsWith(STANDING_PREFIX);

/**
 * The `by` of an entry that a standing answer of the project settled (`standing rule`,
 * lib/standing.mjs), or a standing default of a campaign (`standing default`).
 */
export const STANDING_BY = ['standing rule', 'standing default'];

export const settledByStanding = (by) => byStanding(by) || STANDING_BY.includes(by);

/** A note for the whole workflow: written before it had slices, for one slice or file of none. */
export const wideNote = (e) => e?.kind === 'note' && !cleanScope(e.scope).slice && !cleanScope(e.scope).files;

/**
 * True when the workflow has slices: its 03-slice record names at least one. A note of a workflow
 * with no slices yet may be for the whole workflow.
 */
export function hasSlices(slugDir) {
  const file = join(slugDir, '03-slice.md');
  if (!existsSync(file)) return false;
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'));
  let fm = null;
  try { fm = m ? parse(m[1]) : null; } catch { return true; }
  return Array.isArray(fm?.slices) ? fm.slices.length > 0 : true;
}

/**
 * The live entries in a scope, in the order of writing. `by: 'standing'` takes the cases that a
 * standing answer settled. A `settled` entry is given only when `kind` asks for it: it is a record
 * of what a stage chose, not an input of the next stage. A note of one slice is given only to a
 * query of that slice.
 */
export function liveDecisions(list, query = {}, { by = null, kind = null } = {}) {
  // `kind` takes one kind, or several with commas.
  const kinds = kind ? String(kind).split(',').map((k) => k.trim()).filter(Boolean) : null;
  const q = cleanScope(query);
  return list.filter((e) => isLive(e) && inScope(e, query)
    && (e.kind !== 'settled' || Boolean(kinds?.includes('settled')))
    && (e.kind !== 'note' || !cleanScope(e.scope).slice || !q.slice || cleanScope(e.scope).slice === q.slice)
    && (e.kind !== 'note' || Boolean(q.slice) || Boolean(q.files) || Boolean(kinds?.includes('note')) || wideNote(e))
    && (!by || (by === 'standing' ? settledByStanding(e.by) : e.by === by)) && (!kinds || kinds.includes(e.kind)));
}

/** The kind of a question key: the part before the first colon, or null for a key with no colon. */
export function kindOfKey(key) {
  const k = String(key ?? '');
  if (k.startsWith(STANDING_PREFIX)) return null;
  const i = k.indexOf(':');
  return i > 0 ? k.slice(0, i) : null;
}

/**
 * The live entry that answers a question key in a scope, or null. With no entry for the key
 * itself, a live standing answer `standing:<kind>` answers a key `<kind>:<case>`.
 */
export function answeredBy(list, key, query = {}) {
  if (!key) return null;
  const live = liveDecisions(list, query);
  const hit = mostSpecific(live.filter((e) => e.key === key), query);
  if (hit) return hit;
  const kind = kindOfKey(key);
  if (!kind) return null;
  return mostSpecific(live.filter((e) => e.kind === 'steer' && e.key === `${STANDING_PREFIX}${kind}`), query);
}

/**
 * The entry of `hits` (all live, all in the scope of `query`) that fits the query best: one of
 * exactly the query scope; else, for a query that names a slice, one of that slice over one with
 * no slice; for a query with no slice, one with no slice over one of a slice. A tie goes to the
 * entry written last.
 */
function mostSpecific(hits, query) {
  if (!hits.length) return null;
  const q = cleanScope(query);
  const exact = hits.filter((e) => sameScope(e.scope, q));
  if (exact.length) return exact.at(-1);
  const sliceOfEntry = (e) => cleanScope(e.scope).slice ?? null;
  const better = hits.filter((e) => sliceOfEntry(e) === (q.slice ?? null));
  return (better.length ? better : hits).at(-1);
}

/** Drop the questions that a live entry already answers. Returns { ask, answered }. */
export function dropAnswered(list, questions, query = {}) {
  const ask = [];
  const answered = [];
  for (const q of questions) {
    const hit = answeredBy(list, q.key, { ...query, ...(q.scope ?? {}) });
    if (hit) answered.push({ ...q, decision: hit.id, answer: hit.answer });
    else ask.push(q);
  }
  return { ask, answered };
}

/** The keys of the destroy gate of ship, `infra-destroy:<run-id>:<hash>`: only the person answers them. */
export const INFRA_DESTROY_KEY = /^infra-destroy(?::|$)/;

/**
 * Append an entry to a list in memory. A live entry with the same key and the same scope is
 * superseded by the new one. Returns { entry, superseded }.
 *
 * `copied`: the entry is a copy of one that the person already recorded elsewhere, and
 * `input.source` names where. An agent of a run may carry such a copy (a packet takes the
 * decisions of its brainstorm); it still never writes a new entry in the name of the person.
 */
export function appendEntry(list, input, { now = nowIso(), copied = false, root = null, env = process.env, sliced = true } = {}) {
  // `decision` is what agents call an answer (the list of kinds says "answer (a decision or a
  // choice)"): it is taken as answer.
  const kind = input.kind === 'decision' ? 'answer' : input.kind ?? 'answer';
  // With no --by, the entry is the entry of a stage: `by: person` is always said, and proven.
  const by = input.by ?? 'stage';
  const copy = copied && typeof input.source === 'string' && input.source.trim() !== '';
  if (!copy && by === 'person') {
    // The key names the entry, so a refused batch says which of its entries has no proof.
    const named = input.key ? ` (${input.key})` : '';
    const what = `${kind === 'steer' ? 'write a steer' : kind === 'approval' ? 'write an approval' : 'record an entry'}${named}`;
    requirePerson(what, { env, witness: root ? (session) => witnessedEntry(root, { ...input, kind }, { session }) : null });
  } else if (!copy && (kind === 'steer' || kind === 'approval') && by !== 'policy') {
    requirePerson(`write ${kind === 'steer' ? 'a steer' : 'an approval'}`, { env });
  }
  // The destroy gate of ship (ship/_release.md Step 5.0) is the person's alone: no stage, delegate,
  // standing answer or policy says yes to an apply that destroys.
  if (!copy && INFRA_DESTROY_KEY.test(String(input.key ?? '')) && by !== 'person') {
    throw refuse(`the key ${input.key} is the destroy gate of ship: only the person answers it`, agentFix('Hold the question for the person (decide hold), or stop the ship with status awaiting-input. No other answer covers an apply that destroys.'));
  }
  if (!KINDS.includes(kind)) {
    throw refuse(`kind ${kind} is not a kind; the kinds are: answer (a decision or a choice), steer (a standing rule of the person), approval (a sign-off of a decision), try-out (a manual check: works or fails), delegate (a decision that the run made for the person), note (a hand-off from a stage to one slice), settled (a decision that a stage settled itself)`, agentFix('Run the command again with a --kind that the error lists.'));
  }
  if (!BY.includes(by) && !(copy && by === LEGACY_BY) && !STANDING_BY.includes(by) && !(byStanding(by) && /^D-\d+$/.test(by.slice(STANDING_PREFIX.length)))) throw refuse(`by must be one of ${BY.join(', ')}, ${STANDING_BY.join(', ')}, or standing:<id> of a standing answer`, agentFix('Run the command again with the --by that says who decided: one of the values that the error lists.'));
  if (input.answer == null || String(input.answer).trim() === '') throw refuse('an answer is required', agentFix('Run the command again with --answer, the answer in the words of who gave it.'));
  // A steer is a standing rule of the person. A build stage that has something for a later slice
  // writes a note to that slice; a choice of its own is a settled entry.
  if (kind === 'steer' && STAGE_WRITERS.includes(input.stage)) {
    throw refuse(`the ${input.stage} stage does not write a steer: a steer is a standing rule of the person`, agentFix('For a hand-off to another slice, run the command again with --kind note --slice <the slice it is for>. For a choice that you settled, use --kind settled --class implementation-detail --slice <your slice>. To record the words of the person, give --by person and leave --stage out.'));
  }
  // A note is for one slice or some files. Before the workflow has slices, a note with neither is
  // for the whole workflow: the slice stage reads it and narrows it onto the slices it makes, and
  // until then it reaches every brief.
  if (kind === 'note' && sliced && !cleanScope(input.scope).slice && !cleanScope(input.scope).files) {
    throw refuse('a note needs the slice that it is for', agentFix('Run the command again with --slice <the slice that must read the note>, or with --files <paths> for a note about some files. (Only a workflow with no slices yet takes a note with neither.)'));
  }
  if (input.class != null && !CLASSES.includes(input.class)) throw refuse(`class must be one of ${CLASSES.join(', ')}`, agentFix('Run the command again with a --class that the error lists.'));
  if (kind === 'settled' && !input.class) throw refuse('a settled entry needs --class', agentFix(`Run the command again with --class, one of ${CLASSES.join(', ')}.`));
  const replaces = [...new Set((Array.isArray(input.replaces) ? input.replaces : []).map(String))];
  for (const id of replaces) {
    const old = list.find((e) => e.id === id);
    // An id at or under last-id that the store lacks moved to the history: it is not live, so it has nothing to supersede.
    if (!old && !(list.lastId && idNum(id) <= idNum(list.lastId))) throw refuse(`no entry ${id} to replace`, agentFix('Run decide list to see the ids, then run the command again with --replaces <an id of the list>.'));
    // Replacing an entry of the person takes the proof that writing one takes.
    if (old && !copy && ofPerson(old)) requirePerson(`replace ${id}, an entry of the person`, { env });
  }
  if (!['steer', 'note', 'settled'].includes(kind) && !input.key) throw refuse(`a${/^[aeiou]/.test(kind) ? 'n' : ''} ${kind} needs --key <a short stable name of the question>`, agentFix('Run the command again with --key, a short stable name of the question.'));
  const max = maxIdOf(list);
  const entry = {
    id: idOf(max + 1),
    at: input.at ?? now,
    kind,
    key: input.key ?? null,
    question: input.question ?? null,
    answer: String(input.answer),
    by,
    scope: cleanScope(input.scope),
    stage: input.stage ?? null,
    source: input.source ?? input.stage ?? null,
    rewrote: Array.isArray(input.rewrote) ? input.rewrote.map(norm) : [],
    ...(input.class ? { class: input.class } : {}),
    // The computer that wrote an entry of the person: a sync brings entries of other computers.
    ...(by === 'person' && !copy ? { machine: machineName() } : {}),
    'superseded-by': null,
  };
  const superseded = [];
  // An entry that names the entries it replaces supersedes them, whatever their key and scope:
  // a new rule that contradicts an old one takes its place, and the old one leaves every list.
  for (const e of list) {
    if (replaces.includes(e.id) && isLive(e)) { e['superseded-by'] = entry.id; superseded.push(e.id); }
  }
  if (entry.key) {
    const same = (e) => isLive(e) && e.key === entry.key && sameScope(e.scope, entry.scope) && familyOf(e.kind) === familyOf(kind);
    // The answer of the person stands until the person changes it: no stage and no delegate writes over it.
    const ofPerson = by === 'person' ? null : list.find((e) => same(e) && e.by === 'person');
    if (ofPerson) throw refuse(`the person answered ${entry.key} (${ofPerson.id}): that answer stands`, agentFix(`Follow ${ofPerson.id}. When it does not fit the case, hold the question for the person with decide hold; do not record another answer under the same key.`));
    for (const e of list) {
      if (same(e)) {
        e['superseded-by'] = entry.id;
        superseded.push(e.id);
      }
    }
  }
  list.push(entry);
  return { entry, superseded };
}

/**
 * Add an entry and write the store. The first write of a workflow that still has
 * po-answers.md or steer.md imports them first, as legacy entries, when the person makes it:
 * the old logs are files that anyone could write. Otherwise `decide import` imports them later.
 */
export function addDecision(slugDir, input, { now = nowIso(), root = null, env = process.env } = {}) {
  return withStoreLock(slugDir, () => {
    if (!existsSync(join(slugDir, DECISIONS_FILE)) && hasLegacy(slugDir)) {
      let proven = false;
      try { requirePerson('import the old answer logs', { env }); proven = true; } catch { /* left for decide import */ }
      if (proven) importLegacyLocked(slugDir, { now });
    }
    const list = readDecisions(slugDir);
    const r = appendEntry(list, input, { now, root: root ?? projectRootOf(slugDir), env, sliced: hasSlices(slugDir) });
    writeDecisions(slugDir, list);
    return r;
  });
}

/**
 * End a live entry that has no successor: a rule that no longer holds, or a note that was handled.
 * Returns the entry, or throws when the id is not a live entry.
 */
export function endDecision(slugDir, id, why, { now = nowIso(), env = process.env } = {}) {
  return withStoreLock(slugDir, () => {
    const list = readDecisions(slugDir);
    const e = list.find((x) => x.id === id) ?? readDecisionsHistory(slugDir).find((x) => x.id === id);
    if (!e) throw refuse(`no entry ${id}`, agentFix('Run decide list to see the ids, then run the command again with an id of the list.'));
    if (!isLive(e)) throw refuse(`entry ${id} is not live: ${e['superseded-by'] === ENDED ? 'it was ended' : `${e['superseded-by']} replaced it`}`, agentFix('Nothing to do: the entry is already out of every list.'));
    if (!String(why ?? '').trim()) throw refuse('an end needs its reason', agentFix('Run the command again with --reason "<why the entry no longer holds, or how the note was handled>".'));
    if (ofPerson(e)) requirePerson(`end ${id}, an entry of the person`, { env });
    e['superseded-by'] = ENDED;
    e['ended-at'] = now;
    e['ended-why'] = String(why).trim();
    writeDecisions(slugDir, list);
    return e;
  });
}

/**
 * Move the live entries scoped to slice `from` to the slices that now hold its work: a split, a
 * merge or a move of the slice. `pick(entry)` returns the slices an entry goes to (one or more);
 * the first takes the entry itself, and each other gets a copy with a new id and `copied-from`.
 * Every move adds a line to the `moves:` history of the entry. Returns the ids moved and copied.
 */
export function rescopeDecisions(slugDir, from, pick, why, { now = nowIso() } = {}) {
  return withStoreLock(slugDir, () => {
    const list = readDecisions(slugDir);
    const moved = [];
    const copied = [];
    let max = maxIdOf(list);
    for (const e of [...list]) {
      if (!isLive(e) || cleanScope(e.scope).slice !== from) continue;
      const to = [...new Set((pick(e) ?? []).map(String).filter(Boolean))];
      if (!to.length || (to.length === 1 && to[0] === from)) continue;
      const line = (slice) => ({ at: now, from, to: slice, why: String(why) });
      const [first, ...rest] = to;
      for (const slice of rest) {
        max += 1;
        const copy = { ...structuredClone(e), id: idOf(max), scope: { ...cleanScope(e.scope), slice }, 'copied-from': e.id, moves: [...(e.moves ?? []), line(slice)] };
        list.push(copy);
        copied.push(copy.id);
      }
      if (first !== from) {
        e.scope = { ...cleanScope(e.scope), slice: first };
        e.moves = [...(e.moves ?? []), line(first)];
        moved.push(e.id);
      }
    }
    if (moved.length || copied.length) writeDecisions(slugDir, list);
    return { moved, copied };
  });
}

/**
 * The live decisions that bind the whole of `from` (no slice in their scope) bind a part taken
 * from it too: each is copied to the store of `toDir` with `copied-from` and a `moves` line, and
 * stays live in the source. An entry whose key the target holds live already is not copied again.
 */
export function copyPacketDecisions(fromDir, toDir, { from, to, why = 'campaign split: it binds the whole packet' }, { now = nowIso() } = {}) {
  const source = readDecisions(fromDir);
  const target = readDecisions(toDir);
  const held = new Set(target.filter((e) => isLive(e) && e.key).map((e) => e.key));
  let max = maxIdOf(target);
  const ids = [];
  for (const e of source) {
    if (!isLive(e) || e.scope?.slice || (e.key && held.has(e.key))) continue;
    max += 1;
    const id = idOf(max);
    target.push({ ...structuredClone(e), id, 'copied-from': `${from}:${e.id}`, moves: [...(e.moves ?? []), { at: now, from, to, why: String(why) }] });
    if (e.key) held.add(e.key);
    ids.push(`${e.id} → ${id}`);
  }
  if (ids.length) writeDecisions(toDir, target);
  return ids;
}

/**
 * The live decisions scoped to a slice of `slices` go with it to the store of `toDir`: a copy with
 * a new id and a `moves` line, and the entry in the source is ended with the reason.
 */
export function moveScopedDecisions(fromDir, toDir, slices, { from, to, why = 'campaign split' }, { now = nowIso() } = {}) {
  const source = readDecisions(fromDir);
  const target = readDecisions(toDir);
  let max = maxIdOf(target);
  const ids = [];
  for (const e of source) {
    if (!isLive(e) || !slices.has(e.scope?.slice)) continue;
    max += 1;
    const id = idOf(max);
    target.push({ ...structuredClone(e), id, 'copied-from': `${from}:${e.id}`, moves: [...(e.moves ?? []), { at: now, from: `${from}/${e.scope.slice}`, to: `${to}/${e.scope.slice}`, why: String(why) }] });
    e['superseded-by'] = ENDED;
    e['ended-at'] = now;
    e['ended-why'] = `moved with the slice ${e.scope.slice} to ${to} (${id})`;
    ids.push(`${e.id} → ${id}`);
  }
  if (ids.length) { writeDecisions(toDir, target); writeDecisions(fromDir, source); }
  return ids;
}

// A deferred slice still runs a verify: its steers and notes stay (SLICE_CLOSED).
const DONE_SLICE = [...SLICE_CLOSED];

/**
 * The tidy of the steers and notes of a store, against the roster (`statusOf`: slice → status).
 * Returns { end, toNote, review }:
 * - `end`: a live steer or note of one slice whose slice is complete, skipped or dropped;
 * - `toNote`: a live steer of one open slice that a build stage wrote: it is a hand-off, so it
 *   becomes a note;
 * - `review`: each other live steer, oldest first, for the person: keep it, end it, or move it to
 *   the rules of the project. `fromStage` marks one that a build stage wrote.
 */
export function tidyPlan(list, statusOf = {}) {
  const end = [];
  const toNote = [];
  const review = [];
  for (const e of list) {
    if (!isLive(e) || (e.kind !== 'steer' && e.kind !== 'note')) continue;
    const slice = cleanScope(e.scope).slice ?? null;
    const fromStage = STAGE_WRITERS.includes(e.stage);
    if (slice && DONE_SLICE.includes(statusOf[slice])) end.push({ id: e.id, kind: e.kind, slice, why: `its slice ${slice} is ${statusOf[slice]}` });
    else if (e.kind === 'steer' && slice && fromStage) toNote.push({ id: e.id, slice });
    else if (e.kind === 'steer') review.push({ id: e.id, at: e.at, key: e.key ?? null, by: e.by, fromStage, slice, chars: String(e.answer ?? '').length + String(e.question ?? '').length });
  }
  return { end, toNote, review };
}

/** Apply the `end` and `toNote` rows of a tidy plan, and write the store. Returns the plan. */
export function applyTidy(slugDir, statusOf = {}, { now = nowIso(), env = process.env } = {}) {
  return withStoreLock(slugDir, () => {
    const list = readDecisions(slugDir);
    const plan = tidyPlan(list, statusOf);
    const byId = new Map(list.map((e) => [e.id, e]));
    // An entry of the person ends only with the proof of the person: without it, the row stays for the person.
    let proven = null;
    const mayChange = (id) => {
      if (!ofPerson(byId.get(id))) return true;
      if (proven === null) { try { requirePerson('end an entry of the person', { env }); proven = true; } catch { proven = false; } }
      return proven;
    };
    const held = [...plan.end, ...plan.toNote].filter((r) => !mayChange(r.id));
    if (held.length) {
      const ids = new Set(held.map((r) => r.id));
      plan.end = plan.end.filter((r) => !ids.has(r.id));
      plan.toNote = plan.toNote.filter((r) => !ids.has(r.id));
      plan.held = held.map((r) => ({ id: r.id, why: 'an entry of the person: end it with wf_person { "op": "decide end" }' }));
    }
    for (const r of plan.end) { const e = byId.get(r.id); e['superseded-by'] = ENDED; e['ended-at'] = now; e['ended-why'] = r.why; }
    for (const r of plan.toNote) { const e = byId.get(r.id); e.kind = 'note'; e['was-kind'] = 'steer'; }
    if (plan.end.length || plan.toNote.length) writeDecisions(slugDir, list);
    return plan;
  });
}

// ---------------------------------------------------------------- import

/** Read the entries of a po-answers.md log: `## <at> — <stage>`, then **Q:** and **A:** lines. */
export function parseLegacyAnswers(text) {
  const rows = [];
  const parts = String(text).split(/^## /m).slice(1);
  for (const part of parts) {
    const [head, ...body] = part.split(/\r?\n/);
    const m = /^(\S+)\s+[—–-]+\s+(.+?)\s*$/.exec(head.trim());
    const rest = body.join('\n');
    const q = /\*\*Q:\*\*\s*([\s\S]*?)(?=\n\*\*[A-Z]+:\*\*|$)/.exec(rest);
    const a = /\*\*A:\*\*\s*([\s\S]*?)(?=\n\*\*[A-Z]+:\*\*|$)/.exec(rest);
    if (!a || !a[1].trim()) continue;
    rows.push({ at: m ? m[1] : null, stage: m ? m[2] : null, question: q ? q[1].trim() : null, answer: a[1].trim() });
  }
  return rows;
}

/**
 * Read the verdict lines that a campaign walk appended to po-answers.md:
 * `- <key>: approved` is an approval, `- try-out: works` (or `fails`) is a try-out.
 */
export function parseLegacyVerdicts(text) {
  const rows = [];
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^-\s+\W*([A-Za-z0-9][\w.-]*)\W*:\s+(approved|works|fails)\b(.*)$/.exec(line.trim());
    if (!m) continue;
    const [, key, verdict, rest] = m;
    const note = rest.replace(/^\s*[—–-]\s*/, '').trim();
    if (key === 'try-out') rows.push({ kind: 'try-out', key: 'try-out', answer: verdict, question: note || null });
    else if (verdict === 'approved') rows.push({ kind: 'approval', key, answer: 'approved', question: note || null });
  }
  return rows;
}

/** Read the bullets of a steer.md file. A bullet that runs over lines is one entry. */
export function parseLegacySteer(text) {
  const rows = [];
  let cur = null;
  for (const line of String(text).split(/\r?\n/)) {
    const b = /^\s*[-*]\s+(.*)$/.exec(line);
    if (b) { if (cur) rows.push(cur); cur = b[1].trim(); continue; }
    if (cur !== null && line.trim() && /^\s+/.test(line)) cur += ` ${line.trim()}`;
    else if (cur !== null) { rows.push(cur); cur = null; }
  }
  if (cur) rows.push(cur);
  return rows.filter(Boolean);
}

const slugKey = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'answer';

/** The entries that po-answers.md and steer.md hold, as store inputs, oldest first. */
export function legacyInputs(slugDir) {
  const inputs = [];
  const answers = join(slugDir, LEGACY_ANSWERS);
  if (existsSync(answers)) {
    const text = readFileSync(answers, 'utf8');
    const seen = new Map();
    for (const r of parseLegacyAnswers(text)) {
      // Each old question gets its own key: the log never named one, and two answers to
      // different questions must not supersede each other.
      const base = `legacy-${slugKey(r.question ?? r.answer)}`;
      const n = (seen.get(base) ?? 0) + 1;
      seen.set(base, n);
      inputs.push({ kind: 'answer', key: n > 1 ? `${base}-${n}` : base, question: r.question, answer: r.answer,
        by: LEGACY_BY, stage: r.stage, source: LEGACY_ANSWERS, at: r.at ?? undefined });
    }
    for (const v of parseLegacyVerdicts(text)) inputs.push({ ...v, by: LEGACY_BY, source: LEGACY_ANSWERS });
  }
  const steer = join(slugDir, LEGACY_STEER);
  if (existsSync(steer)) {
    for (const s of parseLegacySteer(readFileSync(steer, 'utf8'))) {
      inputs.push({ kind: 'steer', key: null, answer: s, by: LEGACY_BY, source: LEGACY_STEER });
    }
  }
  return inputs;
}

export const hasLegacy = (slugDir) => existsSync(join(slugDir, LEGACY_ANSWERS)) || existsSync(join(slugDir, LEGACY_STEER));

/**
 * Import po-answers.md and steer.md into the store. An entry that the store already holds
 * (the same source, key and answer) is not added again, so an import can run twice.
 * The old files stay. Returns { added, skipped }.
 */
export function importLegacy(slugDir, opts = {}) {
  // The old logs are files that anyone could write: only the person imports them, as legacy entries.
  requirePerson('import the old answer logs', { env: opts.env ?? process.env });
  return withStoreLock(slugDir, () => importLegacyLocked(slugDir, opts));
}

function importLegacyLocked(slugDir, { now = nowIso() } = {}) {
  const list = readDecisions(slugDir);
  const sig = (e) => `${e.source}\u0000${e.key}\u0000${e.answer}`;
  // Only the entries that the store held before this import count as known: a line that repeats
  // an earlier line of the same file (a verdict that flips back) is kept, in its order.
  const have = new Set(list.map(sig));
  let added = 0;
  let skipped = 0;
  for (const input of legacyInputs(slugDir)) {
    if (have.has(sig({ key: null, ...input }))) { skipped += 1; continue; }
    appendEntry(list, input, { now, copied: true });
    added += 1;
  }
  if (added) writeDecisions(slugDir, list);
  return { added, skipped };
}

/**
 * The decisions of a workflow: the store, or, before the first write, the entries that
 * po-answers.md and steer.md hold, read in memory.
 */
export function decisionsOf(slugDir, { all = false } = {}) {
  // `all`: the entries of the history too, in the order of their ids.
  if (existsSync(join(slugDir, DECISIONS_FILE))) {
    const live = readDecisions(slugDir);
    if (!all) return live;
    const seen = new Set(live.map((e) => e.id));
    return withLastId([...readDecisionsHistory(slugDir).filter((e) => !seen.has(e.id)), ...live].sort((a, b) => idNum(a.id) - idNum(b.id)), live.lastId);
  }
  const list = [];
  for (const input of legacyInputs(slugDir)) appendEntry(list, input, { copied: true });
  return list;
}

// ---------------------------------------------------------------- run decisions

/** The key of the steer entry that says how a run settles the decisions of the person. */
export const RUN_DECISIONS_KEY = 'run-decisions';

/** The question that the launch of a driver asks, recorded under RUN_DECISIONS_KEY. */
export const RUN_DECISIONS_QUESTION = 'When the run reaches a decision of yours, should it stop and wait, or take the recommended option and show you each one at the end?';

/** The 2 answers of the run-decisions question. */
export const RUN_DECISIONS_OPTIONS = ['Stop and wait for me', 'Take the recommended option and show me each one at the end'];

/**
 * The key of the answer to how far one call of a campaign walk goes, recorded in the folder of
 * the list's source. Its answers are next, all, or a number of packets: a number is free text, so
 * the key has no closed set of options and no standing answer.
 */
export const HOW_FAR_KEY = 'campaign-how-far';

/** The question of how far, recorded under HOW_FAR_KEY. */
export const HOW_FAR_QUESTION = 'How far should this call of the walk go: the next packet, all of them, or a number of packets?';

/**
 * True when a run-decisions answer says: take the recommended option, do not stop and wait.
 * That is the second option, or a plain yes to it ("take the recommended option",
 * "delegate"). An answer with a negation, a stop, a wait or an ask in it is false: when the
 * answer is unclear, the run asks.
 */
export function delegatesDecisions(answer) {
  const a = String(answer ?? '').trim().toLowerCase().replace(/[\s.!]+$/, '').replace(/\s+/g, ' ');
  if (!a) return false;
  if (a === RUN_DECISIONS_OPTIONS[1].toLowerCase()) return true;
  // A tail that only declines the digest changes nothing: "take the recommended option, no need to show me".
  // The tails are a closed list. Any other tail is read with the rest of the answer.
  const body = a.replace(/\s*(?:[,;:]|\band\b)\s*(?:no need to show me|(?:do not|don'?t) show me)(?: each one| them| the digest)?$/, '').replace(/\s*[,;:]\s*no digest$/, '');
  if (body !== a) return delegatesDecisions(body);
  // A negation, a stop, or a condition ("unless", "only for", "before", "first") is not a plain yes: the run asks.
  if (/\b(no|not|never|none|nor|neither|without|stop|wait|ask|unless|except|only|if|when|before|first|until|don'?t|doesn'?t|won'?t)\b|n't\b/.test(a)) return false;
  return /\b(take|use|pick|choose|go with|accept|follow)\b.*\brecommend/.test(a)
    || /^(the )?recommended( option| one)?$/.test(a)
    || /^(yes,? )?delegate\b/.test(a)
    || /\bdecide for me\b/.test(a);
}

/** True when the live run-decisions steer of a workflow folder takes the recommended option. */
export function runDelegatedIn(slugDir) {
  try {
    const entry = answeredBy(decisionsOf(slugDir), RUN_DECISIONS_KEY);
    // Only the person, or a standing answer of the person, lets a run settle the decisions of the person.
    return Boolean(entry) && (personHere(entry) || settledByStanding(entry.by)) && delegatesDecisions(entry.answer);
  } catch { return false; }
}

// ---------------------------------------------------------------- ship unattended

/**
 * The key of the person's steer that lets one yolo run ship on its own when it ends clean: merge
 * and release. It is asked at the start of every run and is not a standing key: it holds for the
 * run that it was given for, until that run reaches its endpoint.
 */
export const SHIP_UNATTENDED_KEY = 'ship-unattended';

/** The question that the launch of a yolo run asks, with the run-decisions question. */
export const SHIP_UNATTENDED_QUESTION = 'When the run is clean, may it ship on its own, merge and release?';

/** The 2 answers of the ship-unattended question. */
export const SHIP_UNATTENDED_OPTIONS = ['Yes, merge and release when clean', 'No, stop before ship'];

/**
 * True when a ship-unattended answer is the yes option itself, whatever its case and end
 * punctuation. Every other answer is a no: a typed answer can carry a condition ("yes, after CI",
 * "merge and release later") that no word list catches.
 */
export function shipsUnattended(answer) {
  const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ').replace(/[\s.!?;:,]+$/, '');
  return norm(answer) === norm(SHIP_UNATTENDED_OPTIONS[0]);
}

/**
 * The person's live ship-unattended yes for the current run of a workflow folder, or null. The
 * yes counts when it was recorded after the last end of a run that reached its endpoint: a run
 * that stopped for a question or a gate and is launched again keeps it; the next run asks again.
 */
export function shipUnattendedIn(slugDir) {
  try {
    const entry = answeredBy(decisionsOf(slugDir), SHIP_UNATTENDED_KEY);
    if (!entry || entry.kind !== 'steer' || !personHere(entry) || !shipsUnattended(entry.answer)) return null;
    const ended = lastRunEndAt(join(slugDir, '.driver-journal.jsonl'), { clean: true });
    const at = Date.parse(entry.at ?? '');
    return ended === null || (Number.isFinite(at) && at > ended) ? entry : null;
  } catch { return null; }
}

// ---------------------------------------------------------------- text

/** The characters of the answer in a short line or a short entry. */
export const SHORT_ANSWER = 120;

/** The characters of the question in a short line. */
export const SHORT_QUESTION = 100;

/**
 * The line of decisionLine with the question cut to 100 characters and the answer to `answer` (120);
 * safe as a map callback. With `where` (a text, or a function of the entry), a cut answer ends in the
 * cut marker that names where the whole answer is.
 */
export function decisionShort(e, { answer = SHORT_ANSWER, where = null } = {}) {
  const at = typeof where === 'function' ? where(e) : where;
  const text = at ? clip(String(e.answer ?? '').replace(/\s+/g, ' ').trim(), answer, at) : clip(e.answer, answer);
  return decisionLine({ ...e, question: e.question ? clip(e.question, SHORT_QUESTION) : e.question, answer: text });
}

/**
 * The read that gives the whole answer of an entry, as a real command form: its key (with its
 * slice, so another slice's entry of the key does not answer), or the entry by id (in the list
 * workflow of a list steer). `slug`, when known, names the workflow.
 */
export const wholeAnswerAt = (e, slug = null) => {
  if (e.listOf) return `decide list ${e.listOf} --id ${String(e.id).replace(`${e.listOf}:`, '')} --full`;
  const at = slug ? ` ${slug}` : '';
  const slice = typeof e.scope?.slice === 'string' ? ` --slice ${e.scope.slice}` : '';
  return e.key ? `decide answered${at} --key ${e.key}${slice}` : `decide list${at} --id ${e.id} --full`;
};

/** The short JSON of an entry: the id, the time, the kind, the key, the answer cut to 120, the scope and who. */
export function decisionBrief(e) {
  return compact({ id: e.id, at: e.at, kind: e.kind, key: e.key, answer: clip(e.answer, SHORT_ANSWER), scope: cleanScope(e.scope), by: e.by, ...(e['superseded-by'] ? { 'superseded-by': e['superseded-by'] } : {}) });
}

/** One line per entry, for a brief or a list. The key of the entry, when it has one, follows its id as `[key]`. */
export function decisionLine(e) {
  const where = Object.entries(cleanScope(e.scope)).map(([k, v]) => `${k}=${[].concat(v).join(',')}`).join(' ');
  const key = e.key ? `[${e.key}] ` : '';
  const q = e.question ? `${e.question} → ` : '';
  const gone = e['superseded-by'] === ENDED ? `ended: ${e['ended-why'] ?? ''}`.trim() : e['superseded-by'] ? `superseded by ${e['superseded-by']}` : null;
  const tail = [e.kind, e.class ?? null, e.by !== 'person' ? `by ${e.by}` : null, where || null, gone]
    .filter(Boolean).join('; ');
  return `${e.id} ${key}${q}${e.answer} (${tail})`;
}
