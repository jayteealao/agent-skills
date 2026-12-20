// A change set: several changes of the slices and packets of running work, proposed by an agent
// and applied by the person in one answer.
//
//   propose  an agent writes the changes into a JSON file. The whole set runs on a copy of the
//            folders it touches (a project in a temporary folder), every check runs, the diff is
//            taken there, and the copy is deleted: a proposal never writes the live folders. The
//            set is kept with its diff as the one question for the person.
//   approve  the person's words, with the changes the person leaves out. Each change is made
//            again, for real; any failure puts every folder back, but the files that a running
//            driver writes meanwhile (RUN_STORES). The approval is a decision of
//            the person, and each guarded write inside the set names it. The files the set wrote
//            are kept as they were before in history/change-<n>/, the roster and the history of
//            each workflow get a line, and one records commit holds every workflow.
//   refuse   the person's words; nothing changes.
//   undo     the person puts an applied set back, when no file that it wrote has changed since.
//   show     a set, or the sets of the store.
//
// The store of a list is <source>/work/changes.json; of one workflow, <wf-dir>/changes.json. A
// list takes the packet kinds too. Every write goes through the function that does it alone:
// slice moves through moveSlice, slice cuts through splitSlice and mergeSlices, board edits
// through board-ops, packet order through the campaign's placePacket, the list through its write,
// and a dropped packet through its close. The campaign passes those (the `list` of the scope).
// The effect map of a slice and the shared measures go through lib/measures.mjs: a measure kind
// writes the store of the scope (the list's work/measures.json, or the workflow's measures.json),
// or the store of the workflow that it names.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';

import { writeFileAtomic } from './atomic-write.mjs';
import { keepFiles, putBack } from './fs-snapshot.mjs';
import { mergeSlices, moveSlice, rosterRevision, splitSlice } from './slice-ops.mjs';
import { DRAFT_DIR, INDEX_NAME, OLD_DIR, frontmatterOfDoc, setFields as setRecordFields, writeDoc } from './records.mjs';
import { AI_DIR, RUN_FILES, localWorkflowsRoot, workflowDir, workflowsRoot } from './records-root.mjs';
import { PROJECT_DIR } from './project-records.mjs';
import { JOURNAL_FILE } from './run-events.mjs';
import { LEGACY_PROGRESS, STEPS_FILE } from './steps.mjs';
import { TALK_FILE } from './talk.mjs';
import { COUNT_FILE, RECEIPTS_FILE } from './suite-runs.mjs';
import { addDecision, cleanScope, copyPacketDecisions, decisionsOf, isLive, readDecisions } from './decisions.mjs';
import { carriedTests, readCarried } from './carried-reds.mjs';
import { readLedger, repointDeferred } from './findings.mjs';
import { movePacketIssues } from './issue-apply.mjs';
import { CHECKS_FILE, readChecks } from './slice-checks.mjs';
import { OUTCOME_FILE, PROGRESS_FILE, driverHolds, driverLive } from './progress.mjs';
import { packetOfWorkflow, tellAgents } from './packet-scope.mjs';
import { addSliceOrder, closesCycle, setRosterEntry } from './roster-edit.mjs';
import { pairOf } from './slice-files.mjs';
import { limitsOf } from './limits.mjs';
import { boardApply, readBoard } from './board-ops.mjs';
import { personOnly } from './actor.mjs';
import { agentFix, personFix, refuse } from './fix.mjs';
import { renderCall } from './ops/render.mjs';
import { INDEX_HISTORY_FILE, appendHistoryNote } from './history.mjs';
import { afterChange } from './after-change.mjs';
import { SLICE_DONE } from './enums.mjs';
import { syncRosterCopies } from './roster.mjs';
import { EDIT_FIELDS as MEASURE_FIELDS, addMeasure, affectsErrors, editMeasure, endMeasure, measureErrors, measureLine, measuresOf, normalizeAffects, ownedBy, pairWarnings, readStore, storeFile, workflowAffectsErrors } from './measures.mjs';

export const STORE_FILE = 'changes.json';
/** The kinds of one workflow and of a list: slices, the effect map of a slice, and the shared measures. */
export const SLICE_KINDS = Object.freeze(['slice-move', 'slice-order', 'slice-split', 'slice-merge', 'slice-affects', 'measure-add', 'measure-edit', 'measure-end']);
export const PACKET_KINDS = Object.freeze(['packet-edit', 'packet-move', 'packet-split', 'packet-merge', 'packet-dissolve']);
/** The fields of a packet that a packet-edit changes. */
export const EDIT_FIELDS = Object.freeze(['title', 'goal', 'acceptance-criteria', 'items', 'ux-impact', 'try-out', 'why-here', 'estimated-slices']);
export const SET_STATES = Object.freeze(['proposed', 'applied', 'refused', 'undone']);
/**
 * The files of a workflow folder that a run writes while a set is applied: the driver journal and
 * progress, the step, check and talk stores, the suite logs and the run files of the machine. An
 * approval neither keeps nor puts them back, and its history leaves them out, so a line that a
 * running driver writes meanwhile stays. The locks and temp files of every writer (isRunStore) too.
 */
export const RUN_STORES = Object.freeze(new Set([JOURNAL_FILE, PROGRESS_FILE, OUTCOME_FILE, STEPS_FILE, LEGACY_PROGRESS, CHECKS_FILE, TALK_FILE, 'talk-history.jsonl', RECEIPTS_FILE, COUNT_FILE, ...RUN_FILES]));
const TRANSIENT = /\.lock$|\.lock\.takeover$|\.tmp$/;
/** True for a file that a change set leaves alone: a run store, a cost log, a lock or a temp file. */
export const isRunStore = (name) => RUN_STORES.has(name) || /^cost(-\d{4}-\d{2})?\.jsonl$/.test(name) || TRANSIENT.test(name);

// The fields of each kind: the ones it needs and the ones it may have, beside id, kind and why.
const FIELDS = {
  'slice-move': { need: ['slice', 'to'], may: ['from', 'after', 'before'] },
  'slice-order': { need: ['slice'], may: ['after', 'before', 'workflow', 'packet'] },
  'slice-split': { need: ['slice', 'parts'], may: ['workflow', 'packet', 'keep'] },
  'slice-merge': { need: ['into', 'from'], may: ['workflow', 'packet'] },
  'slice-affects': { need: ['slice'], may: ['affects', 'workflow', 'packet'] },
  'measure-add': { need: ['measure'], may: ['workflow', 'packet'] },
  'measure-edit': { need: ['measure', 'set'], may: ['workflow', 'packet'] },
  'measure-end': { need: ['measure'], may: ['workflow', 'packet'] },
  'packet-edit': { need: ['packet', 'set'], may: [] },
  'packet-move': { need: ['packet'], may: ['after', 'before', 'why-here'] },
  'packet-split': { need: ['packet', 'into'], may: ['set'] },
  'packet-merge': { need: ['packet', 'into'], may: [] },
  'packet-dissolve': { need: ['packet', 'into'], may: ['place'] },
};
// Every change may name the files of the investigation that asks for it: its evidence.
const COMMON = ['id', 'kind', 'why', 'evidence'];

const ROSTER = '03-slice.md';
const RETIRED = new Set(['skipped', 'dropped']);
const FINISHED = new Set(['complete', 'deferred']);
// The decision that stands for the person's approval while a proposal runs on the copy: nothing of the dry run is kept.
const DRY_DECISION = 'D-dry-run';

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const str = (v) => String(v ?? '').trim();
const listOf = (v) => [...new Set((Array.isArray(v) ? v : String(v ?? '').split(',')).map((s) => String(s).trim()).filter(Boolean))];
const posix = (p) => String(p).split('\\').join('/');
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const rosterOf = (dir) => (Array.isArray(frontmatterOfDoc(dir, ROSTER)?.slices) ? frontmatterOfDoc(dir, ROSTER).slices : []).map((s) => (typeof s === 'string' ? { slug: s, status: 'defined' } : s));
const dependsOf = (s) => (Array.isArray(s?.['depends-on']) ? s['depends-on'] : []);

// ---------------------------------------------------------------- the scope and the store

/**
 * The scope of the change sets of one workflow: the store is in its folder, and the slice kinds
 * name workflows by their slug. `commit(root, slugs, label)` makes the records commit of a change.
 */
export function workflowScope(root, slug, { commit = null, line = null, stop = null } = {}) {
  const dir = workflowDir(root, slug);
  const ctx = { root, kind: 'workflow', slug, dir, storeDir: dir, list: null, commit: commit ?? defaultCommit, line: line ?? ((verb, ...rest) => `wf.mjs change ${verb} ${root} ${slug}${rest.length ? ` ${rest.join(' ')}` : ''}`), stop: stop ?? defaultStop(root) };
  // The same scope in another project root: the copy that a proposal runs on.
  ctx.at = (other) => workflowScope(other, slug, { commit: ctx.commit, line: ctx.line, stop: ctx.stop });
  return ctx;
}

/**
 * The scope of the change sets of a list: the store is in work/ of the source, the slice kinds
 * name packets by their key (or slug), and the packet kinds run. `list` holds the operations of
 * the campaign: packets(), buildBegan(packet), place(work, packets, key, { after, before }),
 * write() (the list from the board), close(key) (drop a packet), check() (the list check),
 * boardFile. `at(root)` is the same scope in another project root, with the operations of that
 * root: the copy that a proposal runs on.
 */
export function listScope(root, source, list, { commit = null, line = null, stop = null, at = null } = {}) {
  const dir = workflowDir(root, source);
  return { root, kind: 'list', slug: source, dir, storeDir: join(dir, 'work'), list, at, commit: commit ?? defaultCommit, line: line ?? ((verb, ...rest) => `campaign.mjs change ${verb} ${root} ${source}${rest.length ? ` ${rest.join(' ')}` : ''}`), stop: stop ?? defaultStop(root) };
}

const defaultCommit = (root, slugs, label) => afterChange(root, slugs.length === 1 ? slugs[0] : slugs, { label });
// The stop of a run at its next boundary: a change of a slice that the driver holds waits for it.
const defaultStop = (root) => (slug) => `wf.mjs control stop ${root} ${slug} --after current`;

const storePath = (ctx) => join(ctx.storeDir, STORE_FILE);

/** The change sets of a scope, oldest first. */
export function readSets(ctx) {
  try {
    const s = JSON.parse(readFileSync(storePath(ctx), 'utf8'));
    return Array.isArray(s?.sets) ? s.sets : [];
  } catch { return []; }
}

function writeSets(ctx, sets) {
  mkdirSync(ctx.storeDir, { recursive: true });
  writeFileAtomic(storePath(ctx), `${JSON.stringify({ schema: 'sdlc/v1', type: 'change-sets', [ctx.kind === 'list' ? 'source' : 'slug']: ctx.slug, sets }, null, 2)}\n`);
}

/** The set that waits for the person, or null. */
export const openSet = (sets) => sets.find((s) => s.state === 'proposed') ?? null;

/** The slices of a set that a running driver holds now, per workflow: [{ workflow, slices }]. */
function heldBy(ctx, set) {
  return Object.entries(set.slices ?? {}).map(([s, names]) => ({ workflow: s, slices: driverHolds(workflowDir(ctx.root, s), s, names) })).filter((h) => h.slices.length);
}

/**
 * The waiting set of a list as a question of the walk, or null (the walk asks it as it asks a
 * proposed packet). When a running driver holds a slice of the set, the question offers to stop
 * that run after its current agent first (`stop`), then to apply.
 */
export function waitingQuestion(ctx) {
  const s = openSet(readSets(ctx));
  if (!s) return null;
  const held = heldBy(ctx, s);
  const runs = held.map((h) => `${h.workflow} runs ${h.slices.join(', ')} now`).join('; ');
  return {
    kind: 'change', n: s.n, why: s.why, changes: s.changes.map((c) => ({ id: c.id, kind: c.kind, why: c.why ?? null })),
    question: held.length ? `Apply change set ${s.n}: ${s.why}? ${runs}: stop that run after its current agent first, then apply?` : `Apply change set ${s.n}: ${s.why}?`,
    ...(held.length ? { held, stop: held.map((h) => ctx.stop(h.workflow)) } : {}),
    show: ctx.line('show', String(s.n)),
    ...personCalls(ctx),
  };
}

const WORDS = '<the person\'s words>';

/**
 * The calls of the person's answer to a waiting set: approve, approve with changes left out, and
 * refuse. Each is the wf_person call that the main session makes, then the command line after it
 * for a host with no tool. Only the person's answer runs one.
 */
function personCalls(ctx) {
  const op = (verb) => (ctx.kind === 'list' ? `campaign change ${verb}` : `change ${verb}`);
  const key = ctx.kind === 'list' ? { source: ctx.slug } : { slug: ctx.slug };
  const both = (verb, fields, ...rest) => `${renderCall(op(verb), { ...key, ...fields })} (CLI: ${ctx.line(verb, ...rest)})`;
  return {
    approve: both('approve', { words: WORDS }, '--words', `"${WORDS}"`),
    leave: both('approve', { leave: '<c2,c3>', words: WORDS }, '--leave', '<c2,c3>', '--words', `"${WORDS}"`),
    refuse: both('refuse', { words: WORDS }, '--words', `"${WORDS}"`),
  };
}

// ---------------------------------------------------------------- the shape of a set

/** The changes of a set, each with its id, checked against the kinds of the scope. Throws with every error. */
export function checkChanges(ctx, input) {
  const raw = Array.isArray(input) ? input : Array.isArray(input?.changes) ? input.changes : null;
  if (!raw || !raw.length) throw refuse('the change set has no change', agentFix('Write at least one change into the changes field of the file.'));
  const kinds = ctx.kind === 'list' ? [...SLICE_KINDS, ...PACKET_KINDS] : SLICE_KINDS;
  const errors = [];
  const ids = new Set();
  const changes = raw.map((c, i) => {
    const id = str(c?.id) || `c${i + 1}`;
    if (ids.has(id)) errors.push(`${id}: two changes have this id`);
    ids.add(id);
    if (!c || typeof c !== 'object' || Array.isArray(c)) { errors.push(`${id}: a change is a JSON object`); return { id }; }
    if (!kinds.includes(c.kind)) {
      errors.push(`${id}: ${c.kind ?? 'no kind'} is not a kind of a change set of ${ctx.kind === 'list' ? 'a list' : 'one workflow'}; the kinds are ${kinds.join(', ')}`);
      return { ...c, id };
    }
    const f = FIELDS[c.kind];
    for (const k of f.need) if (c[k] == null || c[k] === '' || (Array.isArray(c[k]) && !c[k].length)) errors.push(`${id} (${c.kind}): ${k} is required`);
    const odd = Object.keys(c).filter((k) => ![...COMMON, ...f.need, ...f.may].includes(k));
    if (odd.length) errors.push(`${id} (${c.kind}): ${odd.join(', ')} ${odd.length === 1 ? 'is no field' : 'are no fields'} of the kind; its fields are ${[...f.need, ...f.may].join(', ')}`);
    if (ctx.kind === 'workflow' && c.packet != null) errors.push(`${id} (${c.kind}): packet names a packet of a list; a change set of one workflow names a workflow with workflow`);
    if (c.evidence != null && (!Array.isArray(c.evidence) || c.evidence.some((p) => typeof p !== 'string' || !p.trim()))) errors.push(`${id} (${c.kind}): evidence is a list of file paths`);
    if (c.kind === 'slice-move' && c.after && c.before) errors.push(`${id} (slice-move): give after or before, not both`);
    if (c.kind === 'slice-order' && Boolean(c.after) === Boolean(c.before)) errors.push(`${id} (slice-order): give one of after or before`);
    if (c.kind === 'packet-dissolve' && c.place != null) {
      const bad = c.place && typeof c.place === 'object' && !Array.isArray(c.place) ? Object.entries(c.place).filter(([, w]) => !w || typeof w !== 'object' || Boolean(w.after) === Boolean(w.before)).map(([s]) => s) : null;
      if (!bad) errors.push(`${id} (packet-dissolve): place is a map per slice, { "<slice>": { "after" | "before": "<slice>" } }`);
      else if (bad.length) errors.push(`${id} (packet-dissolve): place of ${bad.join(', ')} gives one of after or before`);
    }
    if (c.kind === 'packet-move' && Boolean(c.after) === Boolean(c.before)) errors.push(`${id} (packet-move): give one of after or before`);
    if (c.kind === 'packet-edit' && c.set && typeof c.set === 'object') {
      const bad = Object.keys(c.set).filter((k) => !EDIT_FIELDS.includes(k));
      if (bad.length) errors.push(`${id} (packet-edit): ${bad.join(', ')} cannot change; a packet-edit changes ${EDIT_FIELDS.join(', ')}`);
    }
    if (c.kind === 'packet-split' && c.into && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(str(c.into.key))) errors.push(`${id} (packet-split): into.key is the key of the new packet, lower-case words joined by -`);
    if (c.kind === 'slice-affects' && !Array.isArray(c.affects)) errors.push(`${id} (slice-affects): affects is the list of the measures that the slice moves, [{ "measure", "role" }] ([] for none)`);
    if (c.kind === 'measure-add') {
      if (!c.measure || typeof c.measure !== 'object' || Array.isArray(c.measure)) errors.push(`${id} (measure-add): measure is the measure, { "id", "says", "proof": { "command" }, "band": [low, high], "roles": [] }`);
      else errors.push(...measureErrors(c.measure).map((e) => `${id} (measure-add): ${e}`));
    }
    if (['measure-edit', 'measure-end'].includes(c.kind) && c.measure != null && typeof c.measure !== 'string') errors.push(`${id} (${c.kind}): measure is the id of the measure`);
    if (c.kind === 'measure-edit' && c.set && typeof c.set === 'object') {
      const bad = Object.keys(c.set).filter((k) => !MEASURE_FIELDS.includes(k));
      if (bad.length) errors.push(`${id} (measure-edit): ${bad.join(', ')} cannot change; a measure-edit changes ${MEASURE_FIELDS.join(', ')}`);
    }
    return { ...c, id };
  });
  if (errors.length) throw refuse(`the change set has ${errors.length} error(s):\n${errors.join('\n')}`, agentFix('Correct each change that the error names in the changes file, then run change propose again.'));
  return changes;
}

// ---------------------------------------------------------------- the workflows a change names

function packetNamed(run, name, what) {
  const p = run.packets.find((x) => x.key === name || x['packet-slug'] === name);
  if (!p) throw new Error(`${what}: ${name} is no packet of the list ${run.ctx.slug}; its packets are: ${run.packets.map((x) => x.key).join(', ') || 'none'}`);
  return p;
}

/** A packet that takes work: not done and not dropped. */
function takesWork(p, what) {
  if (['done', 'dropped'].includes(p.state)) throw new Error(`${what}: ${p.key} is ${p.state}, so it takes nothing`);
  return p;
}

/**
 * The workflow that a change names: a packet of the list (by key or slug), or a workflow by its
 * slug. `target`: the change writes into it, so a done or dropped packet is refused (takesWork).
 */
function workflowNamed(run, name, what, { target = false } = {}) {
  if (run.ctx.kind === 'list') {
    const p = packetNamed(run, str(name), what);
    if (target) takesWork(p, what);
    const dir = workflowDir(run.ctx.root, p['packet-slug']);
    return { slug: p['packet-slug'], dir, packet: p, label: p.key, opened: Boolean(frontmatterOfDoc(dir, INDEX_NAME)) };
  }
  const dir = workflowDir(run.ctx.root, str(name));
  if (!frontmatterOfDoc(dir, INDEX_NAME)) throw new Error(`${what}: no workflow ${name}`);
  return { slug: str(name), dir, packet: null, label: str(name), opened: true };
}

/** The workflow whose roster holds `slice` open: the scope's own workflow, or the one packet of the list that has it. */
function homeOf(run, slice, what) {
  if (run.ctx.kind === 'workflow') return workflowNamed(run, run.ctx.slug, what);
  const homes = run.packets.filter((p) => !['done', 'dropped'].includes(p.state)).map((p) => workflowNamed(run, p.key, what))
    .filter((w) => w.opened && rosterOf(w.dir).some((s) => s.slug === slice && !RETIRED.has(String(s.status))));
  if (homes.length === 1) return homes[0];
  throw new Error(homes.length ? `${what}: ${slice} is a slice of ${homes.map((w) => w.label).join(' and ')}; name the packet it leaves with from` : `${what}: no packet of the list has an open slice ${slice}`);
}

/** A target that takes slices: its workflow is open, and it gets an empty roster when it has none (as a split does). */
function takesSlices(run, wf, what) {
  if (!wf.opened) throw new Error(`${what}: ${wf.label} is not open yet, so it has no workflow to take slices; open it first (campaign open ${wf.label}), then propose again`);
  if (!frontmatterOfDoc(wf.dir, ROSTER)) writeDoc(wf.dir, ROSTER, { frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug: wf.slug, slices: [] } });
}

/**
 * The slices of workflow `wf` that a change touches. A slice that its running driver holds
 * (driverHolds) refuses the approval; a proposal keeps the set, which waits for that run to stop.
 * A slice that the driver has not reached changes while it runs.
 */
function touches(run, wf, slices, what) {
  const names = listOf(slices);
  if (!run.sources.has(wf.slug)) run.sources.set(wf.slug, new Set());
  for (const s of names) run.sources.get(wf.slug).add(s);
  // The changes that touched each slice: their evidence goes on its record.
  for (const s of names) {
    const k = `${wf.slug}\u0000${s}`;
    if (!run.changed.has(k)) run.changed.set(k, new Set());
    if (run.current) run.changed.get(k).add(run.current);
  }
  if (run.dry) return;
  const held = driverHolds(wf.dir, wf.slug, names);
  if (held.length) throw Object.assign(new Error(`${what}: the driver of ${wf.slug} has ${held.join(', ')} in progress now; the change waits for its run to stop (${run.ctx.stop(wf.slug)}, then approve again)`), { fix: agentFix('Stop that run after its current agent, wait for its end, then approve again.', run.ctx.stop(wf.slug)) });
}

const parts = (v) => (Array.isArray(v) ? v : String(v ?? '').split(';').map((p) => p.trim()).filter(Boolean).map((p) => {
  const at = p.indexOf(':');
  return at < 1 ? { slice: p, acs: '' } : { slice: p.slice(0, at).trim(), acs: p.slice(at + 1) };
}));

// ---------------------------------------------------------------- the kinds

const reasonOf = (run, c) => str(c.why) || run.why;

/**
 * The slice-moves of a set, per workflow that they leave: `{ checked, target }`, where `target`
 * maps each moving slice to `{ key }` of where it goes. Each move of a group takes the others as
 * `together`, so a slice and the slice it waits for move in one set. A move whose workflows cannot
 * be named is left out: its own run says what is wrong.
 */
function moveGroups(run, changes) {
  const groups = new Map();
  for (const c of changes) {
    if (c.kind !== 'slice-move') continue;
    let from;
    let to;
    try {
      from = c.from ? workflowNamed(run, c.from, c.id) : homeOf(run, c.slice, c.id);
      to = workflowNamed(run, c.to, c.id);
    } catch { continue; }
    if (!groups.has(from.slug)) groups.set(from.slug, { checked: false, target: new Map() });
    groups.get(from.slug).target.set(c.slice, { key: to.packet?.key ?? to.slug });
  }
  return groups;
}

/**
 * The order check of slices that move together: a slice that waits for one that goes to a later
 * packet is refused; outside a list, two workflows have no order, so the two go to the same one.
 * `target` maps each moving slice to `{ key }`, the packet (or workflow) it goes to. The orders are
 * those that the earlier changes of the set left (run.packets); a packet of the list with no order
 * yet is not checked.
 */
function checkWaitOrder(run, moving, target, what) {
  const order = new Map(run.packets.map((p) => [p.key, p.order ?? 0]));
  const list = run.ctx.kind === 'list';
  for (const s of moving) {
    for (const d of dependsOf(s)) {
      if (!target.has(d) || target.get(d).key === target.get(s.slug).key) continue;
      const [od, os] = [order.get(target.get(d).key), order.get(target.get(s.slug).key)];
      if ((od == null || os == null) && list) continue;
      if (od == null || os == null) throw new Error(`${what}: ${s.slug} waits for ${d}, and they go to ${target.get(s.slug).key} and ${target.get(d).key}, which have no order; send them to the same workflow`);
      if (od > os) throw new Error(`${what}: ${s.slug} waits for ${d}, which would go to the later packet ${target.get(d).key}; send ${d} to ${target.get(s.slug).key} or to a packet before it`);
    }
  }
}

/** Drop the waits of a moved slice that `crosses` names (a slice that went to another, earlier packet): the packet order holds them. Returns the waits dropped. */
function dropCrossedWaits(toDir, slug, crosses) {
  const gone = dependsOf(frontmatterOfDoc(toDir, `03-slice-${slug}.md`) ?? rosterOf(toDir).find((x) => x.slug === slug)).filter(crosses);
  if (!gone.length) return gone;
  const keep = (list) => list.filter((d) => !gone.includes(d));
  setRosterEntry(toDir, slug, { 'depends-on': keep(dependsOf(rosterOf(toDir).find((x) => x.slug === slug))) });
  const rec = frontmatterOfDoc(toDir, `03-slice-${slug}.md`);
  if (rec) setRecordFields(toDir, `03-slice-${slug}.md`, { 'depends-on': keep(dependsOf(rec)) });
  return gone;
}

function sliceMove(run, c) {
  const what = `${c.id} (slice-move)`;
  const from = c.from ? workflowNamed(run, c.from, what) : homeOf(run, c.slice, what);
  const to = workflowNamed(run, c.to, what, { target: true });
  takesSlices(run, to, what);
  touches(run, from, [c.slice], what);
  // The moves of the set out of this workflow go as one group, checked once. The groups are read at
  // the first move, after the changes of the set before it (a packet that a split made).
  run.groups ??= moveGroups(run, run.changes ?? []);
  const group = run.groups.get(from.slug) ?? null;
  if (group && !group.checked) {
    group.checked = true;
    checkWaitOrder(run, rosterOf(from.dir).filter((s) => group.target.has(s.slug)), group.target, what);
  }
  const together = group ? [...group.target.keys()].filter((s) => s !== c.slice) : [];
  const r = moveSlice(from.dir, to.dir, c.slice, { fromSlug: from.slug, toSlug: to.slug, reason: reasonOf(run, c), after: c.after ?? null, before: c.before ?? null, together, why: `change set ${run.n} ${c.id}`, changeSet: run.n, live: false });
  touches(run, to, [c.slice], what);
  for (const d of r.touched) run.touched.add(basename(d));
  const mine = group?.target.get(c.slice)?.key;
  const gone = group ? dropCrossedWaits(to.dir, c.slice, (d) => group.target.has(d) && group.target.get(d).key !== mine) : [];
  const crossed = [...(r.crossed ?? []), ...gone];
  return { slice: c.slice, from: from.label, to: to.label, status: r.status, ...(r.place ? { place: r.place } : {}), ...(crossed.length ? { crossed } : {}), records: r.records.length, decisions: r.decisions.length, packetWide: r.packetWide.length, ...(r.reds ? { reds: r.reds } : {}), ...(r.findings ? { findings: r.findings } : {}), ...(r.talk ? { talk: r.talk.length } : {}), ...(r.commits ? { commits: r.commits } : {}) };
}

function sliceCut(run, c) {
  const what = `${c.id} (${c.kind})`;
  const slice = c.kind === 'slice-split' ? c.slice : c.into;
  const name = c.workflow ?? c.packet ?? null;
  const wf = name ? workflowNamed(run, name, what, { target: true }) : homeOf(run, slice, what);
  touches(run, wf, c.kind === 'slice-split' ? [c.slice] : [c.into, ...listOf(c.from)], what);
  run.touched.add(wf.slug);
  const reason = reasonOf(run, c);
  const by = { 'changed-by': `change set ${run.n}` };
  if (c.kind === 'slice-split') {
    const r = splitSlice(wf.dir, c.slice, { parts: parts(c.parts), decision: run.decision, reason, keep: c.keep ?? null }, { decisions: run.decisions });
    // The new parts came from the set: a running driver takes them (rewalk).
    const made = r.parts.map((x) => x.slice).filter((s) => s !== c.slice);
    for (const p of made) setRosterEntry(wf.dir, p, by);
    touches(run, wf, made, what);
    return { workflow: wf.label, slice: c.slice, parts: r.parts.map((p) => p.slice), ...(r.carried ? { carried: r.carried } : {}) };
  }
  const r = mergeSlices(wf.dir, c.into, c.from, { decision: run.decision, reason, maxSteps: limitsOf(run.ctx.root).maxSteps }, { decisions: run.decisions });
  // The slices that the merge retired name the set, so a running driver says why it drops them.
  for (const s of listOf(r.merged)) setRosterEntry(wf.dir, s, by);
  return { workflow: wf.label, slice: c.into, merged: r.merged };
}

/**
 * The order of two slices of one workflow, as `campaign slice-order` gives it: a depends-on edge.
 * `after: t` makes the slice wait for t; `before: t` makes t wait for the slice. The slice that
 * gets the wait has not started. The edit, its cycle and why rules, and the implementation-order
 * of the plan are those of campaign slice-order (addSliceOrder of lib/roster-edit.mjs).
 */
function sliceOrder(run, c) {
  const what = `${c.id} (slice-order)`;
  const name = c.workflow ?? c.packet ?? null;
  const wf = name ? workflowNamed(run, name, what, { target: true }) : homeOf(run, c.slice, what);
  const roster = rosterOf(wf.dir);
  const live = (s) => roster.find((x) => x.slug === s && !RETIRED.has(String(x.status)));
  const other = str(c.after ?? c.before);
  for (const s of [c.slice, other]) if (!live(s)) throw new Error(`${what}: ${wf.label} has no open slice ${s}; its slices are: ${roster.filter((x) => !RETIRED.has(String(x.status))).map((x) => x.slug).join(', ') || 'none'}`);
  if (other === c.slice) throw new Error(`${what}: a slice cannot wait for itself`);
  // `waits` gets the edge on `on`. A slice that has started keeps its waits, and a slice that its
  // running driver holds waits for that run (touches); the edit is campaign slice-order's (addSliceOrder).
  const [waits, on] = c.after ? [c.slice, other] : [other, c.slice];
  const w = live(waits);
  if (FINISHED.has(String(w.status)) || String(w.status) === 'in-progress' || frontmatterOfDoc(wf.dir, `05-implement-${waits}.md`)) throw new Error(`${what}: ${waits} has started or is finished, so it cannot wait for ${on}`);
  touches(run, wf, [c.slice, other], what);
  const r = addSliceOrder(wf.dir, waits, on, { why: str(c.why), pair: () => pairOf(wf.dir, waits, on) });
  if (r.cycle) throw new Error(`${what}: ${waits} after ${on} closes a cycle, because ${on} already waits for ${waits}`);
  if (r.needsWhy) throw new Error(`${what}: ${waits} and ${on} share no planned file, so the change needs its own why: why ${waits} needs the code of ${on}`);
  if (r.missing) throw new Error(`${what}: ${wf.label} has no slice ${r.missing}`);
  if (r.added) {
    syncRosterCopies(wf.dir);
    rosterRevision(wf.dir, 'scope-change', `slice order: ${waits} after ${on}: ${reasonOf(run, c)}`, waits, run.n);
  }
  run.touched.add(wf.slug);
  return { workflow: wf.label, slice: waits, after: on, added: r.added, walkOrder: r.walkOrder };
}

/** The effect map of a slice: the measures it moves, each checked against the measures its workflow sees. */
function sliceAffects(run, c) {
  const what = `${c.id} (slice-affects)`;
  const name = c.workflow ?? c.packet ?? null;
  const wf = name ? workflowNamed(run, name, what, { target: true }) : homeOf(run, c.slice, what);
  if (!rosterOf(wf.dir).some((s) => s.slug === c.slice && !RETIRED.has(String(s.status)))) throw new Error(`${what}: ${wf.label} has no open slice ${c.slice}`);
  touches(run, wf, [c.slice], what);
  const affects = normalizeAffects(c.affects);
  const wrong = affectsErrors(affects, measuresOf(wf.dir, { all: true }));
  if (wrong.length) throw new Error(`${what}: ${wrong.join('; ')}`);
  setRosterEntry(wf.dir, c.slice, { affects });
  syncRosterCopies(wf.dir);
  run.touched.add(wf.slug);
  return { workflow: wf.label, slice: c.slice, affects: affects.map((a) => (a.role ? `${a.measure}:${a.role}` : a.measure)) };
}

/** The store that a measure change writes: of the workflow it names, else of the scope (a list's work/, or the workflow). */
function measureStore(run, c, what) {
  const name = c.workflow ?? c.packet ?? null;
  if (name) {
    const wf = workflowNamed(run, name, what, { target: true });
    if (!wf.opened) throw new Error(`${what}: ${wf.label} is not open yet, so it has no store of its own`);
    run.touched.add(wf.slug);
    return { file: storeFile(wf.dir), label: wf.label };
  }
  return run.ctx.kind === 'list' ? { file: storeFile(run.ctx.dir, { list: true }), label: `the list ${run.ctx.slug}` } : { file: storeFile(run.ctx.dir), label: run.ctx.slug };
}

function measureChange(run, c) {
  const what = `${c.id} (${c.kind})`;
  const store = measureStore(run, c, what);
  const by = { 'changed-by': `change set ${run.n}` };
  run.measures = true;
  try {
    if (c.kind === 'measure-add') return { store: store.label, measure: measureLine(addMeasure(store.file, c.measure, by)) };
    if (c.kind === 'measure-edit') return { store: store.label, measure: measureLine(editMeasure(store.file, str(c.measure), c.set, by)) };
    return { store: store.label, measure: measureLine(endMeasure(store.file, str(c.measure), by)) };
  } catch (e) { throw new Error(`${what}: ${e.message}`); }
}

/** The entry of a packet on the board, and its packet file. */
function boardEntry(run, name, what) {
  const p = packetNamed(run, str(name), what);
  const { board } = readBoard(run.ctx.dir, run.ctx.list.boardFile);
  const w = (board.work ?? []).find((x) => x.key === p.key);
  if (!w) throw new Error(`${what}: the board of ${run.ctx.slug} has no packet ${p.key}`);
  return { packet: p, entry: w, board };
}

function notBegun(run, p, what) {
  if (['done', 'dropped'].includes(p.state)) throw new Error(`${what}: ${p.key} is ${p.state}`);
  if (run.ctx.list.buildBegan(p)) throw new Error(`${what}: the build of ${p.key} began, so it keeps its text; add new work as a new packet, or move its open slices with slice-move`);
}

// Every set of a change set is on a packet: `work:<key>` keeps a thread of the same key out of it.
function applyBoard(run, change) {
  const set = change.set && Object.fromEntries(Object.entries(change.set).map(([k, v]) => [`work:${k}`, v]));
  boardApply(run.ctx.dir, set ? { ...change, set } : change, { file: run.ctx.list.boardFile });
  run.listChanged = true;
}

/** The orders that `placed` (placePacket's work) changes on `work`, as board fields. */
function orderFields(work, placed) {
  const set = {};
  for (const w of placed) {
    const was = work.find((x) => x.key === w.key);
    if (!was) continue;
    const f = {};
    if (was.order !== w.order) f.order = w.order;
    if ((w['why-here'] ?? null) !== (was['why-here'] ?? null)) f['why-here'] = w['why-here'];
    if (Object.keys(f).length) set[w.key] = f;
  }
  return set;
}

function placeOrThrow(run, work, key, where, what) {
  const p = run.ctx.list.place(work, run.ctx.list.packets(), key, where);
  if (p.error) throw new Error(`${what}: ${p.error}`);
  return p;
}

function packetEdit(run, c) {
  const what = `${c.id} (packet-edit)`;
  const { packet } = boardEntry(run, c.packet, what);
  notBegun(run, packet, what);
  const fields = Object.fromEntries(Object.entries(c.set).filter(([k]) => EDIT_FIELDS.includes(k)));
  // The person approves the set, so a new ux-impact is confirmed by that answer.
  if (fields['ux-impact']) fields['ux-impact-confirmed'] = true;
  applyBoard(run, { set: { [packet.key]: fields } });
  return { packet: packet.key, set: Object.keys(fields) };
}

function packetMove(run, c) {
  const what = `${c.id} (packet-move)`;
  const { packet, board } = boardEntry(run, c.packet, what);
  const p = placeOrThrow(run, board.work ?? [], packet.key, { after: c.after ?? null, before: c.before ?? null }, what);
  const whyHere = str(c['why-here']) || (p.needsWhy ? str(c.why) : '');
  if (p.needsWhy && !whyHere) throw new Error(`${what}: ${packet.key} would come after other packets with no why-here; give why-here`);
  const set = orderFields(board.work ?? [], p.work);
  if (whyHere) set[packet.key] = { ...(set[packet.key] ?? {}), 'why-here': whyHere };
  if (Object.keys(set).length) applyBoard(run, { set });
  return { packet: packet.key, order: [p.from, p.order] };
}

const criteriaOf = (v) => { const l = (Array.isArray(v) ? v : v ? [v] : []).map(str).filter(Boolean); return l.length ? l : null; };

function packetSplit(run, c) {
  const what = `${c.id} (packet-split)`;
  const { packet, entry, board } = boardEntry(run, c.packet, what);
  notBegun(run, packet, what);
  const into = c.into;
  const items = listOf(into.items);
  const own = entry.items ?? [];
  const stray = items.filter((k) => !own.includes(k));
  if (stray.length) throw new Error(`${what}: ${stray.join(', ')} ${stray.length === 1 ? 'is' : 'are'} not in the items of ${packet.key}`);
  const stem = String(board.slug ?? run.ctx.slug).replace(/^brainstorm-/, '');
  const order = (board.work ?? []).filter((w) => Number.isInteger(w.order)).reduce((m, w) => Math.max(m, w.order), 0) + 1;
  const fresh = {
    key: into.key, title: str(into.title) || `${entry.title ?? packet.key}: ${into.key}`, shape: entry.shape ?? 'intake', slug: str(into.slug) || `${stem}-${into.key}`,
    entry: `split from ${packet.key}`, state: 'written', order, 'why-here': str(into['why-here']) || `split from ${packet.key}: ${reasonOf(run, c)}`, 'split-from': packet.key, items,
    goal: str(into.goal) || `The part of ${packet.key} split from it: ${reasonOf(run, c)}`, 'acceptance-criteria': criteriaOf(into['acceptance-criteria']) ?? entry['acceptance-criteria'] ?? [],
    'ux-impact': into['ux-impact'] ?? entry['ux-impact'] ?? 'none', 'ux-impact-confirmed': true, 'try-out': into['try-out'] ?? entry['try-out'] ?? 'no',
    ...(Number.isInteger(into['estimated-slices']) ? { 'estimated-slices': into['estimated-slices'] } : {}),
  };
  const work = [...(board.work ?? []), fresh];
  const p = placeOrThrow(run, work, fresh.key, { after: packet.key }, what);
  const set = orderFields(work, p.work);
  delete set[fresh.key];
  const kept = Object.fromEntries(Object.entries(c.set ?? {}).filter(([k]) => EDIT_FIELDS.includes(k) && k !== 'items'));
  set[packet.key] = { ...(set[packet.key] ?? {}), ...kept, items: own.filter((k) => !items.includes(k)) };
  applyBoard(run, { add: { work: [{ ...fresh, order: p.order }] }, set });
  return { packet: packet.key, into: fresh.key, order: p.order, items };
}

/**
 * The slices of packet `from` that have not finished go to the packets that `targetOf(slice)`
 * names (moveSlice, all of them in `together`); its done slices stay where they finished. A slice
 * that waits for one that goes to a later packet is refused; a wait on one that goes to an earlier
 * packet is dropped, as a move between packets drops it. `place` puts a slice in the roster of its
 * target: `{ <slice>: { after | before: <slice> } }`, as slice-move places one.
 */
function moveOpenSlices(run, from, targetOf, what, { place = {} } = {}) {
  if (!from.opened || !frontmatterOfDoc(from.dir, ROSTER)) return [];
  const moving = rosterOf(from.dir).filter((s) => !RETIRED.has(String(s.status)) && !FINISHED.has(String(s.status)));
  if (!moving.length) return [];
  const stray = Object.keys(place ?? {}).filter((s) => !moving.some((m) => m.slug === s));
  if (stray.length) throw new Error(`${what}: place names ${stray.join(', ')}, which ${stray.length === 1 ? 'is' : 'are'} no open slice of ${from.label}`);
  const target = new Map(moving.map((s) => [s.slug, targetOf(s.slug)]));
  checkWaitOrder(run, moving, target, what);
  const together = moving.map((s) => s.slug);
  touches(run, from, together, what);
  const wide = new Set();
  const out = [];
  for (const s of moving) {
    const t = target.get(s.slug);
    const to = workflowNamed(run, t.key, what);
    takesSlices(run, to, what);
    const at = place?.[s.slug] ?? {};
    const r = moveSlice(from.dir, to.dir, s.slug, { fromSlug: from.slug, toSlug: to.slug, reason: `${what}: ${run.why}`, after: at.after ?? null, before: at.before ?? null, together, packetWide: !wide.has(to.slug), why: `change set ${run.n} ${what}`, changeSet: run.n, live: false });
    wide.add(to.slug);
    touches(run, to, [s.slug], what);
    for (const d of r.touched) run.touched.add(basename(d));
    // A wait kept for a slice that went to another (earlier) packet is dropped: the packet order holds it.
    const gone = dropCrossedWaits(to.dir, s.slug, (d) => target.has(d) && target.get(d).key !== t.key);
    out.push({ slice: s.slug, to: t.key, ...(r.crossed || gone.length ? { crossed: [...(r.crossed ?? []), ...gone] } : {}) });
  }
  return out;
}

/** A packet that leaves the list: its open slices and its items go to named homes, then it is dropped on the board. */
function packetLeave(run, c) {
  const what = `${c.id} (${c.kind})`;
  const { packet, entry, board } = boardEntry(run, c.packet, what);
  if (['done', 'dropped'].includes(packet.state)) throw new Error(`${what}: ${packet.key} is ${packet.state}`);
  const into = c.into;
  const named = (k, of) => {
    const p = packetNamed(run, str(k), what);
    if (p.key === packet.key) throw new Error(`${what}: ${packet.key} cannot hand ${of} to itself`);
    return takesWork(p, what);
  };
  const merge = c.kind === 'packet-merge';
  const sliceHome = merge ? into : (typeof into.slices === 'string' ? into.slices : null);
  const itemHome = merge ? into : (typeof into.items === 'string' ? into.items : null);
  const from = workflowNamed(run, packet.key, what);
  const slices = moveOpenSlices(run, from, (slice) => {
    const k = sliceHome ?? into.slices?.[slice];
    if (!k) throw new Error(`${what}: the open slice ${slice} of ${packet.key} has no home; name it in into.slices`);
    return named(k, `the slice ${slice}`);
  }, what, { place: c.place ?? {} });
  // Lesson of the list check: every item of a packet that leaves has a named home.
  const items = entry.items ?? [];
  const homes = new Map();
  for (const k of items) {
    const h = itemHome ?? into.items?.[k];
    if (!h) throw new Error(`${what}: the item ${k} of ${packet.key} has no home; name it in into.items`);
    homes.set(k, named(h, `the item ${k}`).key);
  }
  // The decisions that bind the whole packet go to each packet that takes its work (a decision
  // whose key the target holds is not copied twice); one of them must be open to take them.
  const kept = from.opened ? readDecisions(from.dir).filter((e) => isLive(e) && !cleanScope(e.scope).slice && !String(e.source ?? '').includes('#')) : [];
  const takers = [...new Set([...slices.map((s) => s.to), ...homes.values()])].map((k) => workflowNamed(run, k, what));
  const open = takers.filter((w) => w.opened);
  if (kept.length && !open.length) throw new Error(`${what}: ${packet.key} holds ${kept.length} decision(s) that bind the whole packet (${kept.map((e) => e.id).join(', ')}), and no packet that takes its work is open to keep them; open one first`);
  const handed = {};
  for (const w of open) {
    const ids = from.opened ? copyPacketDecisions(from.dir, w.dir, { from: from.slug, to: w.slug, why: `change set ${run.n} ${what}: it bound the whole of ${packet.key}` }) : [];
    if (ids.length) { handed[w.label] = ids; run.touched.add(w.slug); }
  }
  // What names the packet goes to the packet that now holds its work: the findings deferred to it,
  // the issues carried into it, and the hooks of slice records that name it.
  const candidates = merge ? [named(into, 'its work')] : into.rest ? [named(into.rest, 'its work')] : [...new Set([...slices.map((s) => s.to), ...homes.values()])].map((k) => named(k, 'its work'));
  const rest = candidates.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9))[0] ?? null;
  const repointed = rest ? repoint(run, packet, rest, what) : {};
  if (!rest && pointsAt(run, packet)) throw new Error(`${what}: findings, carried issues or hooks name ${packet.key}, and no packet takes its work; name the packet that takes the rest in into.rest`);
  const set = {};
  for (const [k, h] of homes) {
    const was = set[h]?.items ?? (board.work ?? []).find((w) => w.key === h)?.items ?? [];
    set[h] = { items: [...new Set([...was, k])] };
  }
  set[packet.key] = { state: 'dropped' };
  applyBoard(run, { set });
  run.closes.push(packet.key);
  return { packet: packet.key, slices, items: Object.fromEntries(homes), ...(Object.keys(handed).length ? { decisions: handed } : {}), ...(rest ? { rest: rest.key } : {}), ...repointed, closes: packet.key };
}

// ---------------------------------------------------------------- references to a packet that leaves

/** The open workflows of the list, the source first: their ledgers and slice records may name a packet. */
function listWorkflows(run) {
  const out = [{ slug: run.ctx.slug, dir: run.ctx.dir }];
  for (const p of run.packets) {
    const dir = workflowDir(run.ctx.root, p['packet-slug']);
    if (p['packet-slug'] !== run.ctx.slug && frontmatterOfDoc(dir, INDEX_NAME)) out.push({ slug: p['packet-slug'], dir });
  }
  return out;
}

const namesOf = (p) => [...new Set([p.key, p['packet-slug']].filter(Boolean).map(String))];

/** The slice records of a workflow that list hooks, each with its record name. */
function hookedRecords(dir) {
  return rosterOf(dir).map((s) => ({ slice: s.slug, name: `03-slice-${s.slug}.md` }))
    .map((r) => ({ ...r, fm: frontmatterOfDoc(dir, r.name) })).filter((r) => Array.isArray(r.fm?.hooks) && r.fm.hooks.length);
}

const issuesOf = (run, p) => ({ key: p.key, slug: p['packet-slug'], workDir: p.path ? dirname(p.path) : run.ctx.storeDir });

/** True when a finding, a carried issue or a hook names the packet `p`. */
function pointsAt(run, p) {
  const names = namesOf(p);
  if (existsSync(join(issuesOf(run, p).workDir, `${p['packet-slug']}.issues.json`))) return true;
  return listWorkflows(run).some(({ dir }) => {
    let deferred = [];
    try { deferred = readLedger(dir).findings.filter((f) => f.status === 'deferred' && names.includes(String(f['deferred-to'] ?? ''))); } catch { deferred = []; }
    return deferred.length || hookedRecords(dir).some((r) => r.fm.hooks.some((h) => names.includes(String(h?.packet ?? ''))));
  });
}

/**
 * Re-point what names packet `from` to packet `to`: the findings deferred to it, in every ledger
 * of the list; the issues carried into it (work/<packet-slug>.issues.json); and the hooks of every
 * slice record that name it. Returns the retargets, which the diff lists.
 */
function repoint(run, from, to, what) {
  const names = namesOf(from);
  const why = `change set ${run.n} ${what}: ${from.key} left the list, and ${to.key} takes its work`;
  const findings = [];
  const hooks = [];
  for (const wf of listWorkflows(run)) {
    const ids = repointDeferred(wf.dir, names, to.key, { why });
    if (ids.length) { findings.push(...ids.map((id) => `${wf.slug}:${id}`)); run.touched.add(wf.slug); }
    for (const r of hookedRecords(wf.dir)) {
      let n = 0;
      const next = r.fm.hooks.map((h) => {
        if (!names.includes(String(h?.packet ?? ''))) return h;
        n += 1;
        hooks.push(`${wf.slug}/${r.slice}: ${h.file}${h.line ? `:${h.line}` : ''} ${h.packet} → ${to.key}`);
        return { ...h, packet: to.key, 'retargeted-from': String(h.packet) };
      });
      if (n) { setRecordFields(wf.dir, r.name, { hooks: next }); run.touched.add(wf.slug); }
    }
  }
  const toDir = workflowDir(run.ctx.root, to['packet-slug']);
  const issues = movePacketIssues(issuesOf(run, from), issuesOf(run, to), { toDir: to.state === 'open' && frontmatterOfDoc(toDir, INDEX_NAME) ? toDir : null });
  if (issues?.posted) run.touched.add(to['packet-slug']);
  const out = { ...(findings.length ? { findings } : {}), ...(hooks.length ? { hooks } : {}), ...(issues ? { issues } : {}) };
  if (Object.keys(out).length) run.retargets.push({ packet: from.key, to: to.key, ...out });
  return out;
}

const KIND_RUN = {
  'slice-move': sliceMove, 'slice-order': sliceOrder, 'slice-split': sliceCut, 'slice-merge': sliceCut, 'slice-affects': sliceAffects,
  'measure-add': measureChange, 'measure-edit': measureChange, 'measure-end': measureChange,
  'packet-edit': packetEdit, 'packet-move': packetMove, 'packet-split': packetSplit, 'packet-merge': packetLeave, 'packet-dissolve': packetLeave,
};

// ---------------------------------------------------------------- the folders, the views and the checks

/** The workflow slugs that a set may write: the list and its packets, or the named workflows, and the workflows their slices carried reds to. */
function slugsOf(ctx, changes) {
  const out = new Set([ctx.slug]);
  if (ctx.kind === 'list') {
    for (const p of ctx.list.packets()) if (frontmatterOfDoc(workflowDir(ctx.root, p['packet-slug']), INDEX_NAME)) out.add(p['packet-slug']);
  } else {
    for (const c of changes) for (const n of c.kind === 'slice-move' ? [c.from, c.to] : [c.workflow, c.packet]) if (typeof n === 'string' && n.trim()) out.add(n.trim());
  }
  for (const s of [...out]) {
    let rows = [];
    try { rows = readChecks(workflowDir(ctx.root, s)); } catch { rows = []; }
    for (const t of rows.flatMap(carriedTests)) if (String(t.to).includes(':')) out.add(String(t.to).split(':')[0]);
  }
  return [...out].filter((s) => existsSync(workflowDir(ctx.root, s)));
}

// The folders that a write of a workflow may make: retired records, history copies, the list's packets and research.
const MADE = [OLD_DIR, 'history', 'work', join('work', OLD_DIR), join('work', 'archive'), join('work', 'archive', 'packets'), join('work', 'history'), 'research'];

/** Every folder under `dir`, itself first. */
function foldersUnder(dir) {
  const out = [dir];
  let names = [];
  try { names = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  // The drafts of the agents are theirs: a set neither writes nor puts them back.
  for (const n of names) if (n.isDirectory() && n.name !== DRAFT_DIR) out.push(...foldersUnder(join(dir, n.name)));
  return out;
}

/** The folders of those workflows whose files the set may write: every folder in each, and the ones a write may make. */
function foldersOf(ctx, slugs) {
  const out = new Set();
  for (const s of slugs) {
    const d = workflowDir(ctx.root, s);
    for (const f of foldersUnder(d)) out.add(f);
    for (const m of MADE) out.add(join(d, m));
  }
  // A new folder is put back after the folders in it, so that it is empty by then.
  return [...out].sort((a, b) => b.length - a.length);
}

/** What a workflow holds that a change set may change: its roster, live decisions, owed reds and open findings. */
function viewOf(dir) {
  const slices = rosterOf(dir).map((s) => ({ slug: s.slug, status: String(s.status ?? 'defined'), deps: dependsOf(s) }));
  let decisions = [];
  try { decisions = readDecisions(dir).filter(isLive).map((e) => `${e.id} ${e.kind}${e.key ? ` ${e.key}` : ''}${cleanScope(e.scope).slice ? ` (${cleanScope(e.scope).slice})` : ''}`); } catch { decisions = []; }
  const reds = readCarried(dir).filter((e) => !e.dropped && e.to).map((e) => `${e.kind === 'pass' ? 'owed pass ' : e.kind === 'known' ? 'known red ' : ''}${e.name} → ${e.to}`);
  let findings = [];
  try { findings = (readLedger(dir).findings ?? []).filter((f) => ['open', 'deferred'].includes(String(f.status))).map((f) => `${f.id}${f['placed-slice'] ? ` (${f['placed-slice']})` : ''}`); } catch { findings = []; }
  // The measures of its stores (its own, and its list's when it is a source), and the ones that its open slices own.
  const measures = [...readStore(storeFile(dir)), ...readStore(storeFile(dir, { list: true }))].map(measureLine);
  let owns = [];
  try { owns = ownedBy(dir); } catch { owns = []; }
  return { slices, decisions, reds, findings, measures, owns };
}

const minus = (a, b) => a.filter((x) => !b.includes(x));
const edgesOf = (slices) => slices.filter((s) => !RETIRED.has(s.status)).flatMap((s) => s.deps.map((d) => `${s.slug} waits for ${d}`));
const openOf = (slices) => slices.filter((s) => !RETIRED.has(s.status)).map((s) => `${s.slug} (${s.status})`);

/** The diff of one workflow, or null when nothing of it changed. */
function viewDiff(a, b) {
  const pair = (x, y) => ({ added: minus(y, x), removed: minus(x, y) });
  const d = {
    slices: { before: openOf(a.slices), after: openOf(b.slices) },
    edges: pair(edgesOf(a.slices), edgesOf(b.slices)),
    decisions: { added: minus(b.decisions, a.decisions), ended: minus(a.decisions, b.decisions) },
    reds: pair(a.reds, b.reds),
    findings: pair(a.findings, b.findings),
    measures: pair(a.measures, b.measures),
    owns: { before: a.owns, after: b.owns },
  };
  const same = JSON.stringify(d.slices.before) === JSON.stringify(d.slices.after) && [d.edges, d.reds, d.findings, d.measures].every((p) => !p.added.length && !p.removed.length) && !d.decisions.added.length && !d.decisions.ended.length && JSON.stringify(d.owns.before) === JSON.stringify(d.owns.after);
  return same ? null : d;
}

function boardView(ctx) {
  if (ctx.kind !== 'list') return null;
  try {
    return (readBoard(ctx.dir, ctx.list.boardFile).board.work ?? []).map((w) => ({ key: w.key, order: w.order ?? null, state: w.state ?? null, items: w.items ?? [], title: w.title ?? null, goal: w.goal ?? null, criteria: w['acceptance-criteria'] ?? [] }));
  } catch { return []; }
}

function listDiff(a, b, closes) {
  const rows = [];
  for (const w of b) {
    const was = a.find((x) => x.key === w.key);
    if (!was) { rows.push({ key: w.key, added: true, order: w.order, items: w.items }); continue; }
    const r = { key: w.key };
    if (was.order !== w.order) r.order = [was.order, w.order];
    if (was.state !== w.state) r.state = [was.state, w.state];
    const items = { added: minus(w.items, was.items), removed: minus(was.items, w.items) };
    if (items.added.length || items.removed.length) r.items = items;
    for (const k of ['title', 'goal']) if (was[k] !== w[k]) r[k] = [was[k], w[k]];
    if (JSON.stringify(was.criteria) !== JSON.stringify(w.criteria)) r.criteria = w.criteria;
    if (Object.keys(r).length > 1) rows.push(r);
  }
  return { packets: rows, ...(closes.length ? { closes } : {}) };
}

/** The checks of the rosters a set wrote: no wait on a slice that is gone or dropped, and no cycle (closesCycle). */
function rosterProblems(dir, slug) {
  const roster = rosterOf(dir);
  const at = new Map(roster.map((s) => [s.slug, s]));
  const graph = roster.map((s) => ({ slug: s.slug, dependsOn: dependsOf(s) }));
  const out = [];
  for (const s of roster) {
    if (RETIRED.has(String(s.status))) continue;
    for (const d of dependsOf(s)) {
      if (!at.has(d)) out.push(`${slug}: ${s.slug} waits for ${d}, which is no slice of ${slug}`);
      else if (RETIRED.has(String(at.get(d).status))) out.push(`${slug}: ${s.slug} waits for ${d}, which is ${at.get(d).status}${at.get(d)['moved-to'] ? ` (moved to ${at.get(d)['moved-to']})` : ''}`);
      else if (closesCycle(graph, s.slug, d)) out.push(`${slug}: ${s.slug} and ${d} wait for each other (a cycle)`);
    }
  }
  return [...new Set(out)];
}

// ---------------------------------------------------------------- one run of a set

/**
 * The packets of a list as the set has left them so far: the packet files, with the order and a
 * drop that the board holds before the list is written, and a packet that only the board has yet.
 */
function packetsNow(ctx) {
  if (ctx.kind !== 'list') return [];
  const files = ctx.list.packets();
  let work = [];
  try { work = readBoard(ctx.dir, ctx.list.boardFile).board.work ?? []; } catch { work = []; }
  const out = files.map((p) => {
    const w = work.find((x) => x.key === p.key);
    return w ? { ...p, order: w.order ?? p.order, ...(w.state === 'dropped' ? { state: 'dropped' } : {}) } : p;
  });
  for (const w of work) if (!out.some((p) => p.key === w.key)) out.push({ key: w.key, 'packet-slug': w.slug ?? w.key, state: w.state === 'dropped' ? 'dropped' : 'written', order: w.order ?? null, form: w.shape ?? 'intake' });
  return out.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9));
}

/**
 * Make the changes of a set on disk, in order, then the list from the board, then run every check.
 * Throws at the first failure, naming the change. Returns the results and the warnings.
 */
function runChanges(ctx, set, { decision, decisions, dry = false }) {
  const run = { ctx, n: set.n, why: set.why, decision, decisions, dry, packets: packetsNow(ctx), touched: new Set([ctx.slug]), sources: new Map(), changed: new Map(), current: null, retargets: [], closes: [], listChanged: false };
  // The slice-moves of the set out of one workflow move together (moveGroups, read at the first move).
  run.changes = set.changes;
  run.groups = null;
  const results = [];
  for (const c of set.changes) {
    run.current = c.id;
    try {
      results.push({ id: c.id, kind: c.kind, ...KIND_RUN[c.kind](run, c) });
    } catch (e) {
      throw refuse(`${c.id} (${c.kind}): ${String(e?.message ?? e).replace(new RegExp(`^${c.id} \\(${c.kind}\\): `), '')}`, e?.fix ?? failFix(dry, 'Correct the change that the error names (or leave it out), then propose the set again.', c.id));
    }
    // A packet's later change reads the board and the packets as they are now.
    run.packets = packetsNow(ctx);
  }
  run.current = null;
  const evidence = writeEvidence(run, set);
  const errors = [];
  const warnings = [];
  if (ctx.kind === 'list' && run.listChanged) {
    const w = ctx.list.write();
    if (!w.ok) errors.push(...(w.errors?.length ? w.errors : [w.error ?? 'the list does not pass its check']));
  }
  if (ctx.kind === 'list') {
    const c = ctx.list.check();
    errors.push(...(c.errors ?? []));
    warnings.push(...(c.warnings ?? []));
  }
  // A changed store checks the effect map of every workflow that sees it: no slice names a measure or a role that is gone.
  const mapped = run.measures ? (ctx.kind === 'list' ? [ctx.slug, ...packetsNow(ctx).map((p) => p['packet-slug'])] : [...run.touched]) : [...run.touched];
  for (const s of new Set([...run.touched, ...mapped])) {
    const dir = workflowDir(ctx.root, s);
    if (!frontmatterOfDoc(dir, ROSTER)) continue;
    if (run.touched.has(s)) errors.push(...rosterProblems(dir, s));
    errors.push(...workflowAffectsErrors(dir, s));
  }
  // The pairing check of a list: a warning with its ready fix, never a refusal.
  const pairs = ctx.kind === 'list' ? pairWarnings(ctx.dir) : [];
  warnings.push(...pairs.map((p) => p.text));
  // The slices a running driver holds: the approval waits for the run to stop. A proposal runs on
  // the copy, so proposeSet names them from the live folders (heldWarnings).
  const slices = Object.fromEntries([...run.sources].map(([s, names]) => [s, [...names]]));
  const held = dry ? [] : heldBy(ctx, { slices });
  if (held.length && !errors.length) throw refuse(`the change set waits:\n${heldWarnings(held, ctx).join('\n')}`, agentFix('Stop that run after its current agent, wait for its end, then approve again.', held.map((h) => ctx.stop(h.workflow)).join('\n')));
  errors.push(...heldWarnings(held, ctx));
  if (errors.length) throw refuse(`the change set does not pass its checks:\n${[...new Set(errors)].join('\n')}`, failFix(dry, 'Correct the changes so that the checks pass (each error names what fails), then propose the set again.'));
  return { results, warnings: [...new Set(warnings)], pairs, closes: run.closes, touched: [...run.touched], slices, retargets: run.retargets, evidence };
}

const heldWarnings = (held, ctx) => held.map((h) => `the driver of ${h.workflow} has ${h.slices.join(', ')} in progress now: the set waits for that run to stop (${ctx.stop(h.workflow)})`);

/**
 * The fix of a set that fails: a proposal is corrected and proposed again; a set that waits cannot
 * be proposed again, so a failed approval goes to the person: refuse the set, or apply it without
 * the change that fails.
 */
function failFix(dry, text, id = null) {
  if (dry) return agentFix(text);
  return personFix(`The set does not apply as it is now. Ask the person: refuse it (change refuse; then a corrected set can be proposed), or apply it without the change that fails (change approve --leave ${id ?? '<ids>'}).`);
}

/**
 * The evidence of the set, and of each change, on the record of every open slice that a change
 * moved or changed (the slices it touched, where they are now). Returns the slices written.
 */
function writeEvidence(run, set) {
  const out = [];
  const base = listOf(set.evidence ?? []);
  for (const [k, ids] of run.changed) {
    const [slug, slice] = k.split('\u0000');
    const own = [...ids].flatMap((id) => listOf(set.changes.find((c) => c.id === id)?.evidence ?? []));
    const add = [...new Set([...base, ...own])];
    if (!add.length) continue;
    const dir = workflowDir(run.ctx.root, slug);
    const row = rosterOf(dir).find((s) => s.slug === slice);
    if (!row || RETIRED.has(String(row.status))) continue;
    const name = `03-slice-${slice}.md`;
    const fm = frontmatterOfDoc(dir, name);
    if (!fm) continue;
    const had = Array.isArray(fm.evidence) ? fm.evidence.map(String) : [];
    const next = [...new Set([...had, ...add])];
    if (next.length === had.length) continue;
    setRecordFields(dir, name, { evidence: next });
    run.touched.add(slug);
    out.push(`${slug}/${slice}`);
  }
  return out;
}

/** The evidence paths of a set and of its changes that are no file: relative to the project, or to the folder of the scope. */
function missingEvidence(ctx, input, changes) {
  const paths = [...listOf(Array.isArray(input?.evidence) ? input.evidence : []), ...changes.flatMap((c) => listOf(c.evidence ?? []))];
  const at = (p) => (isAbsolute(p) ? [p] : [join(ctx.root, p), join(ctx.dir, p)]);
  return [...new Set(paths)].filter((p) => !at(p).some((f) => { try { return statSync(f).isFile(); } catch { return false; } }));
}

/**
 * Run `fn(copy)` on a copy: a project in a temporary folder that holds the workflows of `slugs`,
 * the lists that they are packets of, the project records and the files of .ai/ (the config
 * without its records link, so that the copy keeps its records in its own folder). `copy` is the
 * scope in that root (ctx.at). The live folders are only read; the copy is deleted after `fn`,
 * whatever it does. An error names the live folders, not the copy.
 */
function onCopy(ctx, slugs, fn) {
  if (typeof ctx.at !== 'function') throw new Error('change set: the scope has no at(root) for its copy'); /* defect */
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'sdlc-change-')));
  const live = workflowsRoot(ctx.root);
  const into = localWorkflowsRoot(tmp);
  try {
    // A lock or a temp file of a live writer is not copied: the copy has no other writer.
    const filter = (p) => !TRANSIENT.test(basename(p)) && basename(p) !== DRAFT_DIR;
    const copied = new Set();
    const copy = (name) => {
      if (!name || copied.has(name) || !existsSync(join(live, name))) return;
      copied.add(name);
      cpSync(join(live, name), join(into, name), { recursive: true, filter });
    };
    for (const s of slugs) { copy(s); copy(packetOfWorkflow(join(live, s))?.source); }
    copy(PROJECT_DIR);
    const ai = join(ctx.root, AI_DIR);
    let top = [];
    try { top = readdirSync(ai, { withFileTypes: true }).filter((e) => e.isFile() && !TRANSIENT.test(e.name)); } catch { top = []; }
    for (const e of top) cpSync(join(ai, e.name), join(tmp, AI_DIR, e.name));
    const cfg = join(tmp, AI_DIR, 'sdlc-config.json');
    if (existsSync(cfg)) {
      try {
        const c = JSON.parse(readFileSync(cfg, 'utf8').replace(/^\uFEFF/, ''));
        delete c.records;
        writeFileAtomic(cfg, `${JSON.stringify(c, null, 2)}\n`);
      } catch { rmSync(cfg, { force: true }); }
    }
    const at = ctx.at(tmp);
    try {
      return fn({ ...at, line: ctx.line, stop: ctx.stop });
    } catch (e) {
      if (e && typeof e.message === 'string') e.message = e.message.split(into).join(live).split(tmp).join(ctx.root);
      throw e;
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- propose

/**
 * Propose a set: `input` is the changes file ({ why, evidence, changes }); `why` is --why. The
 * set runs on a copy of the folders it touches (onCopy); the set is kept with its diff.
 */
export function proposeSet(ctx, input, { why = null, now = nowIso() } = {}) {
  const sets = readSets(ctx);
  const open = openSet(sets);
  if (open) throw refuse(`change set ${open.n} waits for the person already`, personFix(`Ask the person about change set ${open.n} first: approve (with the changes to leave out) or refuse. Then propose again.`));
  const text = str(why) || str(input?.why);
  if (!text) throw refuse('change propose needs --why', agentFix('Run change propose again with the reason of the set in --why. The person reads it.'));
  const changes = checkChanges(ctx, input);
  const missing = missingEvidence(ctx, input, changes);
  if (missing.length) throw refuse(`the evidence of the set names ${missing.length === 1 ? 'a file that is' : 'files that are'} not there: ${missing.join(', ')}`, agentFix('Name each file of the investigation by its path from the project root (or from the folder of the workflow), or leave it out, then propose the set again.'));
  const n = sets.reduce((m, s) => Math.max(m, Number(s.n) || 0), 0) + 1;
  const evidence = Array.isArray(input?.evidence) ? listOf(input.evidence) : [];
  const set = { n, why: text, changes, ...(evidence.length ? { evidence } : {}) };
  const slugs = slugsOf(ctx, changes);
  const out = onCopy(ctx, slugs, (copy) => {
    const before = new Map(slugs.map((s) => [s, viewOf(workflowDir(copy.root, s))]));
    const boardBefore = boardView(copy);
    const r = runChanges(copy, set, { decision: DRY_DECISION, decisions: [{ id: DRY_DECISION, by: 'person', 'superseded-by': null }], dry: true });
    return { ...r, boardBefore, diff: diffOf(copy, slugs, before, boardBefore, r) };
  });
  // From the live folders: the slices that a running driver holds now, and the code comments that name a packet that moves or leaves.
  out.warnings = [...new Set([...out.warnings, ...heldWarnings(heldBy(ctx, { slices: out.slices }), ctx)])];
  const refs = codeRefsOf(ctx, out.diff, out.boardBefore, out.closes);
  if (refs) out.diff.codeRefs = refs;
  const entry = {
    n, state: 'proposed', at: now, why: text, ...(evidence.length ? { evidence } : {}),
    changes, diff: out.diff, results: out.results, slices: out.slices, ...(out.warnings.length ? { warnings: out.warnings } : {}), ...(out.pairs.length ? { pairs: out.pairs } : {}),
  };
  writeSets(ctx, [...sets, entry]);
  ctx.commit(ctx.root, [ctx.slug], `${ctx.slug}: change set ${n} proposed`);
  const held = heldBy(ctx, entry);
  return {
    ok: true, n, changes: changes.length, diff: out.diff, results: out.results, ...(out.warnings.length ? { warnings: out.warnings } : {}), ...(out.pairs.length ? { pairs: out.pairs } : {}),
    ...(held.length ? { held, stop: held.map((h) => ctx.stop(h.workflow)) } : {}),
    ask: `Show the person the changes and the diff in chat as one numbered list, and ask one question: apply the set, apply it without some changes (name them), or refuse it.${held.length ? ' A running driver holds a slice of the set (held): the answer that applies it first stops that run after its current agent (stop), then applies once the run has ended.' : ''}${out.diff.codeRefs?.refs?.length ? ' The diff names code comments that name a packet that moves or leaves (codeRefs): list them as fixes for the next slice of the packet that takes the work; the set edits no code.' : ''} Until the person answers, nothing changes. The answer runs one of approve, leave and refuse through wf_person in the main session (a sub-agent holds the question with decide hold).`,
    ...personCalls(ctx),
  };
}

/**
 * The diff of a run: per workflow, the list's packets, what the set re-pointed (findings, issues,
 * hooks) and the slices that got its evidence. The code comments come after (codeRefsOf).
 */
function diffOf(ctx, slugs, before, boardBefore, r) {
  const workflows = {};
  for (const s of slugs) {
    const d = viewDiff(before.get(s), viewOf(workflowDir(ctx.root, s)));
    if (d) workflows[s] = d;
  }
  const out = { workflows };
  if (ctx.kind === 'list') {
    out.list = listDiff(boardBefore ?? [], boardView(ctx) ?? [], r.closes);
  }
  if (r.retargets?.length) out.retargets = r.retargets;
  if (r.evidence?.length) out.evidence = r.evidence;
  return out;
}

/**
 * The code comments of the live project that name a packet whose order a diff changed or that
 * left the list (reported, never edited), or null. It runs outside any window in which the
 * folders of a set are changed: the search may take seconds.
 */
function codeRefsOf(ctx, diff, boardBefore, closes) {
  if (ctx.kind !== 'list' || !diff.list) return null;
  const renamed = diff.list.packets.filter((p) => Array.isArray(p.order) && Number.isInteger(p.order[0])).map((p) => ({ key: p.key, order: p.order[0], now: p.order[1] }));
  const left = closes.filter((k) => !renamed.some((p) => p.key === k)).map((k) => ({ key: k, order: (boardBefore ?? []).find((w) => w.key === k)?.order ?? null, now: null }));
  const refs = packetCodeRefs(ctx.root, [...renamed, ...left].map((p) => ({ ...p, left: closes.includes(p.key) })));
  return refs.refs.length || refs.note ? refs : null;
}

// ---------------------------------------------------------------- code comments that name a packet

const CODE_REFS_MAX = 100;
const CODE_REFS_TIMEOUT_MS = 5000;
// "packet 4", "packets 40, 41 and 44", "packet #4": the numbers after the word.
const NUMBERED = /\bpackets?\s*#?\s*\d+(?:\s*(?:,|and|&|\/)\s*#?\d+)*/gi;

/**
 * The lines of the project's files that name one of `packets` ({ key, order, now, left }): by
 * its key ("packet <key>", or the key alone when it holds a dash or a digit), or by its old order
 * number ("packet <n>", "packets <n>, <m>"). One rg over the project root (it respects .gitignore,
 * and skips .ai/ and .git/), bounded by a timeout, a match cap per file and a cap of
 * CODE_REFS_MAX lines. Returns { refs: [{ file, line, packet, by, text }], truncated?, note? };
 * a project without rg gets a note and no refs. Nothing is edited.
 */
export function packetCodeRefs(root, packets, { max = CODE_REFS_MAX, timeout = CODE_REFS_TIMEOUT_MS } = {}) {
  const wanted = packets.filter((p) => p?.key);
  if (!wanted.length || !existsSync(root)) return { refs: [] };
  const esc = (k) => String(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const keyRes = wanted.map((p) => ({ p, re: new RegExp(/[-0-9]/.test(p.key) ? `(?<![\\w-])${esc(p.key)}(?![\\w-])` : `\\bpackets?\\W{1,3}${esc(p.key)}\\b`, 'i') }));
  const patterns = ['(?i)\\bpackets?\\s*#?\\s*\\d+', ...keyRes.map(({ p }) => (/[-0-9]/.test(p.key) ? `(?i)\\b${esc(p.key)}\\b` : `(?i)\\bpackets?\\W{1,3}${esc(p.key)}\\b`))];
  const args = ['--no-heading', '--line-number', '--color', 'never', '--no-messages', '--max-count', '20', '--max-filesize', '1M', '-g', '!.ai', '-g', '!.git', ...patterns.flatMap((p) => ['-e', p]), '--', '.'];
  const r = spawnSync('rg', args, { cwd: root, encoding: 'utf8', timeout, maxBuffer: 4 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  if (r.error?.code === 'ENOENT') return { refs: [], note: 'rg is not installed: the code comments that name a packet were not searched' };
  const timedOut = r.error?.code === 'ETIMEDOUT' || r.signal === 'SIGTERM';
  const refs = [];
  let truncated = timedOut;
  for (const raw of String(r.stdout ?? '').split(/\r?\n/)) {
    const m = /^(.*?):(\d+):(.*)$/.exec(raw);
    if (!m) continue;
    const file = posix(m[1]).replace(/^\.\//, '');
    const text = m[3];
    const numbers = new Set([...text.matchAll(NUMBERED)].flatMap((x) => (x[0].replace(/^\D+/, '').match(/\d+/g) ?? []).map(Number)));
    for (const { p, re } of keyRes) {
      const by = re.test(text) ? 'key' : Number.isInteger(p.order) && numbers.has(p.order) ? `number ${p.order}` : null;
      if (!by) continue;
      if (refs.length >= max) { truncated = true; break; }
      refs.push({ file, line: Number(m[2]), packet: p.key, by, ...(p.left ? { left: true } : { now: p.now }), text: text.trim().slice(0, 200) });
    }
    if (refs.length >= max) { truncated = true; break; }
  }
  return { refs, ...(truncated ? { truncated: true } : {}), ...(timedOut ? { note: `the search stopped after ${timeout} ms` } : {}) };
}

// ---------------------------------------------------------------- approve and refuse

const changedFiles = (kept, after) => {
  const out = [];
  kept.forEach(({ dir, files }, i) => {
    const now = after[i].files;
    for (const [name, bytes] of now) if (!files.get(name)?.equals(bytes)) out.push({ dir, name, before: files.get(name) ?? null, after: bytes });
    for (const [name, bytes] of files) if (!now.has(name)) out.push({ dir, name, before: bytes, after: null });
  });
  return out;
};

/** The history of an applied set: the bytes before of each file it wrote, and the hash it left. */
function keepHistory(ctx, n, written) {
  const top = join(ctx.dir, 'history', `change-${n}`);
  const wfRoot = dirname(ctx.dir);
  const files = written.map((f, i) => {
    if (f.before) writeFileAtomic(join(top, 'files', String(i)), f.before);
    return { path: posix(relative(wfRoot, join(f.dir, f.name))), before: f.before ? `files/${i}` : null, after: f.after ? sha(f.after) : null };
  });
  writeFileAtomic(join(top, 'manifest.json'), `${JSON.stringify({ schema: 'sdlc/v1', type: 'change-history', n, files }, null, 2)}\n`);
  return posix(relative(ctx.dir, top));
}

/** A file of the store or the history of a workflow is no change of the set: undo keeps it. */
const ownFile = (ctx, f) => (f.dir === ctx.storeDir && f.name === STORE_FILE) || f.name === INDEX_HISTORY_FILE;

/**
 * Apply the waiting set with the person's words, without the changes of `leave`. Every change is
 * made again; a failure of any change or check puts every folder back and leaves the set waiting.
 */
export function approveSet(ctx, { words, leave = [], now = nowIso() } = {}) {
  personOnly('record an approval');
  const sets = readSets(ctx);
  const set = openSet(sets);
  if (!set) throw refuse(`${ctx.slug} has no change set that waits`, agentFix('Run change show to see the sets of the store.', ctx.line('show')));
  if (!str(words)) throw refuse('the answer has no words of the person', agentFix('Show the change set to the person in chat, then run the command again with the person\'s words in --words.'));
  const left = listOf(leave);
  const unknown = left.filter((id) => !set.changes.some((c) => c.id === id));
  if (unknown.length) throw refuse(`change set ${set.n} has no change ${unknown.join(', ')}; its changes are ${set.changes.map((c) => c.id).join(', ')}`, agentFix('Run approve again with --leave naming changes of the set.'));
  const changes = set.changes.filter((c) => !left.includes(c.id));
  if (!changes.length) throw refuse('every change is left out: nothing to apply', personFix('The person leaves out every change: refuse the set instead.', ctx.line('refuse', '--words', '"<the person\'s words>"')));
  const slugs = slugsOf(ctx, changes);
  const folders = foldersOf(ctx, slugs);
  // The files that a running driver writes meanwhile are neither kept nor put back (RUN_STORES).
  const snap = () => keepFiles(folders, { skip: isRunStore });
  const outer = snap();
  let result;
  let historyTop = null;
  let boardBefore = null;
  let closes = [];
  try {
    const before = new Map(slugs.map((s) => [s, viewOf(workflowDir(ctx.root, s))]));
    boardBefore = boardView(ctx);
    // The approval is a decision of the person in the store of the scope; each guarded write names it.
    const { entry: decision } = addDecision(ctx.dir, { kind: 'approval', key: `change-set-${set.n}`, by: 'person', question: `Apply change set ${set.n}: ${set.why}?`, answer: str(words), stage: ctx.kind === 'list' ? 'campaign' : 'change' }, { now });
    const kept = snap();
    const r = runChanges(ctx, { ...set, changes }, { decision: decision.id, decisions: decisionsOf(ctx.dir) });
    closes = r.closes;
    // Nothing irreversible happens before every check passed: the packets that left close last.
    const closed = [];
    for (const key of r.closes) {
      const c = ctx.list.close(key);
      if (!c?.ok) throw refuse(`the close of ${key} failed: ${c?.error ?? 'no answer'}`, c?.fix ?? failFix(false, ''));
      closed.push(key);
    }
    // Each workflow that the set wrote, and the list, get a roster revision line and a history line.
    const slugOf = (dir) => slugs.find((s) => { const d = workflowDir(ctx.root, s); return dir === d || dir.startsWith(`${d}\\`) || dir.startsWith(`${d}/`); }) ?? ctx.slug;
    const wrote = [...new Set([ctx.slug, ...changedFiles(kept, snap()).map((f) => slugOf(f.dir))])];
    const line = `change set ${set.n}: ${set.why} (${changes.map((c) => `${c.id} ${c.kind}`).join(', ')})${left.length ? `; left out ${left.join(', ')}` : ''}; approved by ${decision.id}`;
    for (const s of wrote) {
      const dir = workflowDir(ctx.root, s);
      if (frontmatterOfDoc(dir, ROSTER)) rosterRevision(dir, 'scope-change', line, null, set.n);
      appendHistoryNote(dir, line, ctx.kind === 'list' ? 'campaign' : 'change', { now });
    }
    const diff = diffOf(ctx, slugs, before, boardBefore, r);
    const written = changedFiles(kept, snap()).filter((f) => !ownFile(ctx, f));
    // The history is written last, just before the store: a failure after it removes it (it is in no snapshot).
    historyTop = join(ctx.dir, 'history', `change-${set.n}`);
    const history = keepHistory(ctx, set.n, written);
    const applied = { ...set, state: 'applied', 'settled-at': now, words: str(words), decision: decision.id, ...(left.length ? { left } : {}), applied: changes.map((c) => c.id), results: r.results, diff, ...(closed.length ? { closed } : {}), history, workflows: wrote, slices: r.slices };
    writeSets(ctx, sets.map((s) => (s.n === set.n ? applied : s)));
    result = { ok: true, n: set.n, applied: applied.applied, ...(left.length ? { left } : {}), decision: decision.id, results: r.results, diff, ...(closed.length ? { closed } : {}), history, workflows: wrote, ...(r.warnings.length ? { warnings: r.warnings } : {}) };
    const told = tellRunning(ctx, set.n, wrote, before);
    if (told.length) result.told = told;
  } catch (e) {
    if (historyTop) rmSync(historyTop, { recursive: true, force: true });
    putBack(outer);
    throw e;
  }
  // Out of the window above: the search of the code that names a packet that moved or left.
  const refs = codeRefsOf(ctx, result.diff, boardBefore, closes);
  if (refs) {
    result.diff = { ...result.diff, codeRefs: refs };
    writeSets(ctx, readSets(ctx).map((s) => (s.n === set.n ? { ...s, diff: result.diff } : s)));
  }
  const c = ctx.commit(ctx.root, result.workflows, `${ctx.slug}: change set ${set.n} applied`);
  return { ...result, ...(c?.commit ? { commit: c.commit } : {}) };
}

/**
 * The message of an applied set to the agents of each workflow it wrote whose driver runs: the
 * slices that the roster gained and lost. The driver reads the roster again after the slice it
 * runs, takes the added ones and retires the removed ones (rewalk). Returns the slugs told.
 */
function tellRunning(ctx, n, wrote, before) {
  const told = [];
  for (const s of wrote) {
    const dir = workflowDir(ctx.root, s);
    if (!before.has(s) || !frontmatterOfDoc(dir, ROSTER) || !driverLive(dir, s)) continue;
    const open = (v) => v.slices.filter((x) => !RETIRED.has(x.status)).map((x) => x.slug);
    const was = open(before.get(s));
    const now = open(viewOf(dir));
    const rows = rosterOf(dir);
    const added = now.filter((x) => !was.includes(x)).map((x) => { const from = frontmatterOfDoc(dir, `03-slice-${x}.md`)?.['moved-from']; return from ? `${x} (from ${from})` : x; });
    const removed = was.filter((x) => !now.includes(x)).map((x) => { const to = rows.find((y) => y.slug === x)?.['moved-to']; return to ? `${x} (moved to ${to})` : x; });
    if (!added.length && !removed.length) continue;
    const text = `Change set ${n} changed the roster of ${s}: ${[added.length ? `added ${added.join(', ')}` : '', removed.length ? `removed ${removed.join(', ')}` : ''].filter(Boolean).join('; ')}. The driver reads the roster again after the slice it runs now: it takes the added slices in this run and drops the removed ones.`;
    if (tellAgents(dir, { text, key: `change-set-${n}` })) told.push(s);
  }
  return told;
}

/** Refuse the waiting set with the person's words: nothing changes, and the refusal is a decision of the person. */
export function refuseSet(ctx, { words, now = nowIso() } = {}) {
  personOnly('record an approval');
  const sets = readSets(ctx);
  const set = openSet(sets);
  if (!set) throw refuse(`${ctx.slug} has no change set that waits`, agentFix('Run change show to see the sets of the store.', ctx.line('show')));
  if (!str(words)) throw refuse('the answer has no words of the person', agentFix('Show the change set to the person in chat, then run the command again with the person\'s words in --words.'));
  const { entry } = addDecision(ctx.dir, { kind: 'approval', key: `change-set-${set.n}-refused`, by: 'person', question: `Apply change set ${set.n}: ${set.why}?`, answer: str(words), stage: ctx.kind === 'list' ? 'campaign' : 'change' }, { now });
  writeSets(ctx, sets.map((s) => (s.n === set.n ? { ...s, state: 'refused', 'settled-at': now, words: str(words), decision: entry.id } : s)));
  ctx.commit(ctx.root, [ctx.slug], `${ctx.slug}: change set ${set.n} refused`);
  return { ok: true, n: set.n, state: 'refused', decision: entry.id };
}

// ---------------------------------------------------------------- undo and show

/**
 * Put an applied set back: each file it wrote takes its bytes from before the set, and each file
 * it made goes. Refused when a file it wrote changed since (the refusal names each one), or while
 * a driver runs a workflow it wrote.
 */
export function undoSet(ctx, n, { words = null, now = nowIso() } = {}) {
  personOnly('undo a change set');
  const sets = readSets(ctx);
  const set = sets.find((s) => Number(s.n) === Number(n));
  if (!set) throw refuse(`${ctx.slug} has no change set ${n ?? ''}`.trim(), agentFix('Run change show to see the sets of the store.', ctx.line('show')));
  if (set.state !== 'applied') throw refuse(`change set ${set.n} is ${set.state}; only an applied set is undone`, agentFix('Run change show to see the state of each set.', ctx.line('show', String(set.n))));
  // A close is more than files: its workflow ended, its lease went, a worktree may be gone. Undo puts back files only.
  if (set.closed?.length) throw refuse(`change set ${set.n} closed ${set.closed.join(', ')}, and an undo puts back files only: the close of a packet does not come back`, personFix(`The person changes the list with a new change set instead; campaign reopen opens a built packet again, and a packet that left comes back as a new packet on the board.`));
  const top = join(ctx.dir, set.history ?? join('history', `change-${set.n}`));
  let manifest;
  try { manifest = JSON.parse(readFileSync(join(top, 'manifest.json'), 'utf8')); } catch { throw refuse(`change set ${set.n} has no history in ${posix(relative(ctx.dir, top))}`, personFix('The history of the set is gone, so it cannot be put back: the person changes the work with a new change set.')); }
  const wfRoot = dirname(ctx.dir);
  // A slice of the set that a running driver holds now waits for that run to stop; the others go back while it runs.
  const held = heldBy(ctx, set);
  if (held.length) throw refuse(`change set ${set.n} cannot be undone now: ${held.map((h) => `the driver of ${h.workflow} has ${h.slices.join(', ')} in progress`).join('; ')}`, agentFix('Stop that run after its current agent, wait for its end, then undo again.', held.map((h) => ctx.stop(h.workflow)).join('\n')));
  const changed = manifest.files.filter((f) => {
    const file = join(wfRoot, f.path);
    const now = existsSync(file) ? sha(readFileSync(file)) : null;
    return now !== f.after;
  }).map((f) => f.path);
  if (changed.length) throw refuse(`change set ${set.n} cannot be undone: ${changed.length} file(s) it wrote changed since: ${changed.join(', ')}`, personFix('A later change wrote these files, so putting the set back would lose it. The person changes the work with a new change set instead.'));
  for (const f of manifest.files) {
    const file = join(wfRoot, f.path);
    if (f.before) writeFileAtomic(file, readFileSync(join(top, f.before)));
    else rmSync(file, { force: true });
  }
  const line = `change set ${set.n} undone${str(words) ? `: ${str(words)}` : ''}`;
  for (const s of set.workflows ?? [ctx.slug]) {
    const dir = workflowDir(ctx.root, s);
    if (existsSync(dir)) appendHistoryNote(dir, line, ctx.kind === 'list' ? 'campaign' : 'change', { now });
  }
  writeSets(ctx, sets.map((s) => (s.n === set.n ? { ...s, state: 'undone', 'undone-at': now, ...(str(words) ? { 'undone-words': str(words) } : {}) } : s)));
  const c = ctx.commit(ctx.root, set.workflows ?? [ctx.slug], `${ctx.slug}: change set ${set.n} undone`);
  return { ok: true, n: set.n, state: 'undone', files: manifest.files.length, ...(c?.commit ? { commit: c.commit } : {}) };
}

/** One set (`n`), or every set of the store in a line each, with the one that waits. */
export function showSets(ctx, n = null) {
  const sets = readSets(ctx);
  if (n != null && n !== '') {
    const s = sets.find((x) => Number(x.n) === Number(n));
    if (!s) throw refuse(`${ctx.slug} has no change set ${n}`, agentFix('Run change show to see the sets of the store.', ctx.line('show')));
    return { ok: true, set: s };
  }
  const open = openSet(sets);
  // The measures that a set of the scope can name: the list's, or the ones the workflow sees.
  const measures = (ctx.kind === 'list' ? readStore(storeFile(ctx.dir, { list: true })) : measuresOf(ctx.dir, { all: true })).map(measureLine);
  return { ok: true, sets: sets.map((s) => ({ n: s.n, state: s.state, at: s.at, why: s.why, changes: s.changes.length })), ...(measures.length ? { measures } : {}), ...(open ? { waiting: waitingQuestion(ctx) } : {}) };
}

/**
 * One call of `change <verb>`: propose (`file`, `why`), approve (`words`, `leave`), refuse
 * (`words`), undo (`n`, `words`), show (`n`). Reads the changes file of a propose.
 */
export function changeCommand(ctx, verb, { file = null, n = null, why = null, words = null, leave = null } = {}) {
  if (verb === 'propose') {
    if (!file) throw refuse('change propose needs the changes file', agentFix('Write the changes into a JSON file, then run change propose with its path.'));
    let input;
    try { input = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { throw refuse(`the changes file ${file} is not JSON: ${e.message}`, agentFix('Write the changes file as one JSON object with a changes list, then run change propose again.')); }
    return proposeSet(ctx, input, { why });
  }
  if (verb === 'approve') return approveSet(ctx, { words, leave: leave ?? [] });
  if (verb === 'refuse') return refuseSet(ctx, { words });
  if (verb === 'undo') return undoSet(ctx, n, { words });
  if (verb === 'show') return showSets(ctx, n);
  throw refuse(`change has no verb ${verb ?? ''}; its verbs are propose, approve, refuse, undo and show`.replace('  ', ' '), agentFix('Run change with one of its verbs.'));
}
