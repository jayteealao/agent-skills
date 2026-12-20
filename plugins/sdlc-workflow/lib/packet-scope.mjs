// The scope of a packet: everything that binds a packet workflow of a list, in one place.
//
// A packet opens with its intake and shape, written from the board. What the person decides
// later reaches it in one of three ways:
//   - while its build has not begun, the board: `campaign write` rewrites the packet and its
//     records (buildBegan below says when a build began);
//   - a steer in the packet's own store;
//   - a list steer of the brainstorm (`scope.list`), read live by every packet of the list that is
//     not done, and a rule of the list (a project rule with `list`), read live the same way.
// At the slice stage the steers are folded into the shape: the shape is written again with each
// steer in the section it binds, and each steer is marked `folded-into`. A brief then names a
// folded steer by its key only. A folded steer that changes or ends leaves the shape stale for it
// until the next fold.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { cleanScope, decisionsOf, isLive, readDecisions, writeDecisions } from './decisions.mjs';
import { withFileLock } from './file-lock.mjs';
import { readLedger } from './findings.mjs';
import { parseJsonLines } from './live-events.mjs';
import { readRules } from './project-rules.mjs';
import { INDEX_NAME, readDoc, setFields } from './records.mjs';
import { rosterEntries } from './roster.mjs';
import { safeParseFrontmatter } from './frontmatter.mjs';
import { post } from './talk.mjs';
import { agentFix, refuse } from './fix.mjs';

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

/** The record that a fold writes again. */
export const FOLD_RECORD = '02-shape.md';
/** A packet with more unfolded steers than this is due a fold. */
export const FOLD_DUE = 60;
/** The carried decisions plus the live steers of a packet past which a split is proposed. */
export const SCOPE_SPLIT = 150;
/** A steer that the same text holds in this many packets of a list is a list steer or a list rule. */
export const COPY_LIMIT = 3;

// A slice in one of these states has not been built yet.
const SLICE_UNBUILT = new Set(['defined', 'planned', 'dropped', 'deferred', 'skipped']);

/**
 * True when the build of a packet began: it is built or done, or it is open and its driver ran or
 * a slice of its roster went past plan. Opening a packet only writes its records folder (no branch,
 * no commit), so an open packet whose build has not begun still takes the board's changes.
 * `dir` is the folder of the packet's workflow.
 */
export function buildBeganAt(dir, state) {
  if (['built', 'done'].includes(state)) return true;
  if (state !== 'open') return false;
  try { if (parseJsonLines(readFileSync(join(dir, '.driver-journal.jsonl'), 'utf8')).lines.length) return true; } catch { /* no run yet */ }
  return (rosterEntries(dir) ?? []).some((e) => !SLICE_UNBUILT.has(String(e.status)));
}

/**
 * The packet of a workflow: `{ source, sourceDir, key, file, state, doneAt, slug }` from the
 * `origin-packet` of its index and the packet file, or null for a workflow that no list opened.
 */
export function packetOfWorkflow(dir) {
  let index = null;
  try { index = readDoc(dir, INDEX_NAME)?.frontmatter ?? null; } catch { index = null; }
  const m = /(?:^|\/)([^/]+)\/work\/([^/]+\.md)$/.exec(String(index?.['origin-packet'] ?? '').replace(/\\/g, '/'));
  if (!m) return null;
  const sourceDir = join(dirname(dir), m[1]);
  const fileOf = join(sourceDir, 'work', m[2]);
  const data = existsSync(fileOf) ? safeParseFrontmatter(readFileSync(fileOf, 'utf8')).data ?? {} : {};
  return { source: m[1], sourceDir, key: data.key ?? m[2].replace(/\.md$/, ''), file: m[2], state: data.state ?? null, doneAt: data['done-at'] ?? null, slug: basename(dir), fold: index?.fold ?? null };
}

/** True when an entry is a list steer of the brainstorm `source`. */
export const isListSteer = (e, source) => e?.kind === 'steer' && cleanScope(e.scope).list === source;

/**
 * The list steers that bind a packet: the live steers of the brainstorm with `scope.list`. A packet
 * that is done keeps only those written before it was done.
 */
export function listSteersOf(packet, { all = false } = {}) {
  if (!packet) return [];
  let list = [];
  try { list = decisionsOf(packet.sourceDir, { all }); } catch { list = []; }
  const doneAt = packet.state === 'done' ? Date.parse(String(packet.doneAt ?? '')) : NaN;
  return list.filter((e) => isListSteer(e, packet.source) && (all || isLive(e)) && (!Number.isFinite(doneAt) || (Date.parse(String(e.at ?? '')) || 0) <= doneAt));
}

/**
 * True for a steer that the start of a packet wrote by itself to say what it took up (the sheets of
 * the design system). It asks for no text in the shape, so it is never folded and never stale.
 */
export const isTakenNote = (e) => e?.by === 'policy' && /-taken$/.test(String(e?.key ?? ''));

/** True when a steer of the packet store, or a list steer, is folded into the packet's shape. */
export function foldedInto(e, packetKey) {
  const f = e?.['folded-into'];
  if (!f) return null;
  if (typeof f === 'string') return f;
  return typeof f === 'object' && packetKey ? f[packetKey] ?? null : null;
}

/**
 * The fold state of a packet: the live steers of its own store and of its list, each folded or not,
 * and the stale ones (folded, then changed or ended). Returns
 * `{ packet, own, list, unfolded, stale, revision, at }`.
 */
export function foldState(dir) {
  const packet = packetOfWorkflow(dir);
  const all = decisionsOf(dir, { all: true });
  const ownSteers = all.filter((e) => e.kind === 'steer');
  const own = ownSteers.filter(isLive);
  const listAll = listSteersOf(packet, { all: true });
  const list = listAll.filter(isLive);
  const key = packet?.key ?? null;
  const unfolded = [...own.filter((e) => !foldedInto(e, key) && !isTakenNote(e)).map((e) => ({ ...e, from: 'packet' })), ...list.filter((e) => !foldedInto(e, key)).map((e) => ({ ...e, from: 'list' }))];
  const stale = [...ownSteers.filter((e) => !isLive(e) && foldedInto(e, key) && !isTakenNote(e)).map((e) => ({ ...e, from: 'packet' })), ...listAll.filter((e) => !isLive(e) && foldedInto(e, key)).map((e) => ({ ...e, from: 'list' }))];
  return { packet, own, list, unfolded, stale, revision: packet?.fold?.revision ?? 0, at: packet?.fold?.at ?? null };
}

/** How an entry is cited in a shape: its key, or its id (`<source>:<id>` for a list steer). */
export const citeOf = (e, source) => (e.from === 'list' ? `${source}:${e.id}` : e.id);

/** True when the text of a shape cites an entry: its key in brackets or backticks, or its id. */
function cites(text, e, source) {
  const t = String(text);
  if (e.key && (t.includes(`[${e.key}]`) || t.includes(`\`${e.key}\``) || t.includes(`**${e.key}**`))) return true;
  const id = citeOf(e, source);
  return new RegExp(`(^|[^\\w:-])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(t);
}

/**
 * Fold the steers of a packet into its shape. The stage wrote the shape again first (record put
 * 02-shape.md), with each live steer, its own and its list's, in the section that it binds and cited
 * by its key or id. This checks that every live steer is cited, then marks each one `folded-into`,
 * clears the stale marks, and moves the fold revision of the index. A steer that the shape does not
 * cite stops the fold, with its key. Returns `{ revision, folded, cleared }`.
 */
export function foldPacket(dir, { now = nowIso() } = {}) {
  const st = foldState(dir);
  if (!st.packet) throw refuse(`${basename(dir)} is not a packet of a list: only a packet folds its steers`, agentFix('Run the fold on a workflow that a list opened (its index names an origin-packet).'));
  const shape = readDoc(dir, FOLD_RECORD)?.body ?? '';
  const live = [...st.own.filter((e) => !isTakenNote(e)).map((e) => ({ ...e, from: 'packet' })), ...st.list.map((e) => ({ ...e, from: 'list' }))];
  const missing = live.filter((e) => !cites(shape, e, st.packet.source));
  if (missing.length) {
    throw refuse(`the shape cites no place for ${missing.length} steer(s): ${missing.slice(0, 12).map((e) => `${citeOf(e, st.packet.source)}${e.key ? ` [${e.key}]` : ''}`).join(', ')}${missing.length > 12 ? ', …' : ''}`,
      agentFix(`Write each of them into the section of ${FOLD_RECORD} that it binds (In scope, Out of scope, Acceptance Criteria or Known Constraints), cited by its [key] or its id (a list steer as <brainstorm>:<id>), put the record, then run the fold again.`));
  }
  const revision = st.revision + 1;
  const mark = `${FOLD_RECORD.replace(/\.md$/, '')} r${revision}`;
  const key = st.packet.key;
  const folded = [];
  const cleared = [];
  // The packet's own store: mark the live steers, clear the marks of the ones no longer live.
  withFileLock(join(dir, 'decisions.yaml'), () => {
    const list = readDecisions(dir);
    for (const e of list) {
      if (e.kind !== 'steer') continue;
      if (isLive(e) && !isTakenNote(e)) { e['folded-into'] = mark; folded.push(e.id); } else if (e['folded-into']) { delete e['folded-into']; cleared.push(e.id); }
    }
    writeDecisions(dir, list);
  });
  // The list steers: one mark per packet.
  if (st.list.length || st.stale.some((e) => e.from === 'list')) {
    withFileLock(join(st.packet.sourceDir, 'decisions.yaml'), () => {
      const list = readDecisions(st.packet.sourceDir);
      for (const e of list) {
        if (!isListSteer(e, st.packet.source)) continue;
        const marks = typeof e['folded-into'] === 'object' && e['folded-into'] ? { ...e['folded-into'] } : {};
        if (isLive(e)) { marks[key] = mark; folded.push(`${st.packet.source}:${e.id}`); } else if (marks[key]) { delete marks[key]; cleared.push(`${st.packet.source}:${e.id}`); }
        if (Object.keys(marks).length) e['folded-into'] = marks; else delete e['folded-into'];
      }
      writeDecisions(st.packet.sourceDir, list);
    });
  }
  setFields(dir, INDEX_NAME, { fold: { revision, at: now, record: FOLD_RECORD } }, { now });
  return { revision, folded, cleared };
}

// ---------------------------------------------------------------- similar text

const STOP = new Set('a an and are as at be but by can do does each every for from has have he his in into is it its may must no not of on one or so than that the their them then there these they this to under was what when where which who will with without would your over only also more most some such same been being both how why while all any our out off very per'.split(' '));

/** The content words of a text: lower case, four letters or more, no stop words. */
export function contentWords(text) {
  return new Set(String(text ?? '').toLowerCase().replace(/[`*_[\]()]/g, ' ').split(/[^a-z0-9'-]+/).map((w) => w.replace(/^'+|'+$/g, '')).filter((w) => w.length >= 4 && !STOP.has(w)));
}

/** The share of content words that two texts have in common (Jaccard), and the count. */
export function overlap(a, b) {
  const x = contentWords(a);
  const y = contentWords(b);
  let shared = 0;
  for (const w of x) if (y.has(w)) shared += 1;
  const union = x.size + y.size - shared;
  return { shared, ratio: union ? shared / union : 0 };
}

/** True when two texts say the same thing: equal once spaces and case are set aside. */
export const sameText = (a, b) => String(a ?? '').replace(/\s+/g, ' ').trim().toLowerCase() === String(b ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * The live steers that a new steer may repeat: the same key in another scope, or most of the same
 * words (half of the content words, and six or more; two thirds, and two or more, for a short steer). Returns `[{ id, key, why, ratio }]`, the
 * nearest first, at most five.
 */
export function similarSteers(entries, { key = null, text = '' } = {}) {
  const out = [];
  for (const e of entries) {
    if (!isLive(e) || e.kind !== 'steer') continue;
    if (key && e.key === key) { out.push({ id: e.id, key: e.key, why: 'the same key', ratio: 1, from: e.from ?? null }); continue; }
    const o = overlap(text, `${e.question ?? ''} ${e.answer ?? ''}`);
    // A short steer (five content words or fewer) repeats another with two thirds of its words.
    const short = Math.min(contentWords(text).size, contentWords(`${e.question ?? ''} ${e.answer ?? ''}`).size) <= 5;
    if (sameText(text, e.answer) || (o.shared >= 6 && o.ratio >= 0.5) || (short && o.shared >= 2 && o.ratio >= 0.66)) out.push({ id: e.id, key: e.key ?? null, why: `${o.shared} words in common`, ratio: sameText(text, e.answer) ? 1 : o.ratio, from: e.from ?? null });
  }
  return out.sort((a, b) => b.ratio - a.ratio).slice(0, 5);
}

/**
 * The packets of the list of `packet` (not this one) whose own store holds a live steer that says
 * the same thing as `text`. Returns their slugs.
 */
export function copiesInList(packet, text) {
  if (!packet) return [];
  const work = join(packet.sourceDir, 'work');
  if (!existsSync(work)) return [];
  const slugs = new Set();
  for (const p of listPackets(packet.sourceDir)) {
    if (p.slug === packet.slug) continue;
    const dir = join(dirname(packet.sourceDir), p.slug);
    if (!existsSync(dir)) continue;
    let list = [];
    try { list = readDecisions(dir); } catch { continue; }
    if (list.some((e) => isLive(e) && e.kind === 'steer' && (sameText(e.answer, text) || overlap(text, e.answer).ratio >= 0.8))) slugs.add(p.slug);
  }
  return [...slugs];
}

// ---------------------------------------------------------------- the list

/** The packets of a list, from their files, in order: `[{ key, slug, state, order, title, file, text, data }]`. */
export function listPackets(sourceDir) {
  const work = join(sourceDir, 'work');
  if (!existsSync(work)) return [];
  const out = [];
  for (const file of readdirSafe(work)) {
    if (!file.endsWith('.md') || ['index.md', 'changes.md', 'migration.md'].includes(file)) continue;
    const text = readFileSync(join(work, file), 'utf8');
    const data = safeParseFrontmatter(text).data;
    if (data?.type !== 'packet') continue;
    out.push({ key: data.key ?? file.replace(/\.md$/, ''), slug: data['packet-slug'] ?? data.key, state: data.state ?? 'written', order: data.order ?? null, title: data.title ?? null, form: data.form ?? data.shape ?? 'intake', file, text, data });
  }
  return out.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9));
}

function readdirSafe(dir) {
  try { return readdirSync(dir); } catch { return []; }
}

/** The packets of a list whose build began and that are not done: a new list steer or rule reaches them at their next stage. */
export function buildingPackets(sourceDir) {
  return listPackets(sourceDir).filter((p) => p.state === 'open' || p.state === 'built')
    .filter((p) => buildBeganAt(join(dirname(sourceDir), p.slug), p.state));
}

/**
 * Tell each packet of a list whose build is running about a new entry that binds it from its next
 * stage: one message to all of its agents. Returns the slugs told.
 */
export function tellBuilding(sourceDir, { text, key = null, now = Date.now() } = {}) {
  return buildingPackets(sourceDir).filter((p) => tellAgents(join(dirname(sourceDir), p.slug), { text, key, now })).map((p) => p.slug);
}

/**
 * One info message to every agent of a workflow (its talk). True when it was posted now; false
 * when the key was posted before or the talk cannot be written (its next brief tells it then).
 */
export function tellAgents(dir, { text, key = null, now = Date.now() } = {}) {
  try {
    return !post(dir, { by: 'session', to: ['all'], kind: 'info', text, ...(key ? { key } : {}) }, { now }).again;
  } catch { return false; }
}

// ---------------------------------------------------------------- one read of a packet

/**
 * Everything that binds a packet, in one read: the shape and its fold, the steers of the packet and
 * of its list (folded or not), the rules of the list, the packet findings (placed or not), the
 * questions held for the person, and the stale folds.
 */
export function packetScope(root, dir) {
  const st = foldState(dir);
  const index = readDoc(dir, INDEX_NAME)?.frontmatter ?? {};
  const held = Array.isArray(index['open-questions']) ? index['open-questions'].map((q) => q.key ?? q.question ?? String(q)) : [];
  const short = (e) => ({ id: e.from === 'list' ? `${st.packet?.source}:${e.id}` : e.id, key: e.key ?? null, folded: foldedInto(e, st.packet?.key) ?? null, answer: String(e.answer ?? '').replace(/\s+/g, ' ').slice(0, 200) });
  const rules = readRules(root, { slug: basename(dir) });
  let findings = [];
  try { findings = readLedger(dir).findings.filter((f) => f.source === 'packet'); } catch { findings = []; }
  const unplaced = findings.filter(isUnplaced);
  const placed = findings.filter((f) => !isUnplaced(f));
  const carried = Array.isArray(index['origin-items']) ? index['origin-items'].length : 0;
  return {
    slug: basename(dir),
    packet: st.packet ? { key: st.packet.key, source: st.packet.source, state: st.packet.state } : null,
    shape: { record: FOLD_RECORD, revision: st.revision, foldedAt: st.at },
    carried,
    steers: st.own.map((e) => short({ ...e, from: 'packet' })),
    listSteers: st.list.map((e) => short({ ...e, from: 'list' })),
    rules: rules.map((r) => ({ key: r.key, list: r.list ?? null, text: r.text })),
    findings: { unplaced: unplaced.map(findingShort), placed: placed.map(findingShort) },
    held,
    unfolded: st.unfolded.map((e) => (e.from === 'list' ? `${st.packet?.source}:${e.id}` : e.id)),
    stale: st.stale.map((e) => (e.from === 'list' ? `${st.packet?.source}:${e.id}` : e.id)),
  };
}

const findingShort = (f) => ({ id: f.id, severity: f.severity, status: f.status, issue: String(f.issue ?? '').slice(0, 160), ...(f['placed-slice'] ? { slice: f['placed-slice'] } : {}), ...(f['deferred-to'] ? { deferredTo: f['deferred-to'] } : {}), ...(f.approval ? { approval: f.approval } : {}) });

/** True when a packet finding still waits for its place: open, on no slice, deferred to no packet. */
export const isUnplaced = (f) => f.source === 'packet' && f.status === 'open' && !f['placed-slice'];

/** The text of a packet scope, for a person or an agent. */
export function scopeText(s) {
  const lines = [`${s.slug}${s.packet ? ` — packet ${s.packet.key} of ${s.packet.source} (${s.packet.state})` : ''}`];
  lines.push(`shape: ${s.shape.record} fold r${s.shape.revision}${s.shape.foldedAt ? ` at ${s.shape.foldedAt}` : ' (never folded)'}; ${s.carried} carried decision(s)`);
  const row = (e) => `- ${e.id}${e.key ? ` [${e.key}]` : ''}${e.folded ? ` (folded into ${e.folded})` : ''}: ${e.answer}`;
  if (s.steers.length) lines.push('', `steers of the packet (${s.steers.length}):`, ...s.steers.map(row));
  if (s.listSteers.length) lines.push('', `list steers (${s.listSteers.length}):`, ...s.listSteers.map(row));
  if (s.rules.length) lines.push('', `rules (${s.rules.length}):`, ...s.rules.map((r) => `- [${r.key}]${r.list ? ` (list ${r.list})` : ''} ${r.text.slice(0, 200)}`));
  if (s.findings.unplaced.length || s.findings.placed.length) {
    lines.push('', `packet findings: ${s.findings.unplaced.length} to place, ${s.findings.placed.length} placed`, ...s.findings.unplaced.map((f) => `- ${f.id} ${f.severity}: ${f.issue}`));
  }
  if (s.held.length) lines.push('', `held for the person: ${s.held.join(', ')}`);
  if (s.unfolded.length) lines.push('', `not folded yet (${s.unfolded.length}): ${s.unfolded.slice(0, 20).join(', ')}${s.unfolded.length > 20 ? ', …' : ''}`);
  if (s.stale.length) lines.push(`fold stale: ${s.stale.join(', ')} changed or ended after the fold`);
  return lines.join('\n');
}

// ---------------------------------------------------------------- health of a list

/**
 * One row per packet of a list that is not done or dropped: what it carries, its steers, its folds,
 * its findings and its size, with the flags that ask for an action.
 */
export function listHealth(sourceDir) {
  const rows = [];
  for (const p of listPackets(sourceDir)) {
    if (['done', 'dropped'].includes(p.state)) continue;
    const dir = join(dirname(sourceDir), p.slug);
    const carried = Array.isArray(p.data['carried-decisions']) ? p.data['carried-decisions'].length : 0;
    if (!existsSync(dir) || !readDoc(dir, INDEX_NAME)) {
      rows.push({ key: p.key, state: p.state, began: false, carried, steers: 0, listSteers: 0, unfolded: 0, stale: 0, unplaced: 0, size: carried, flags: carried > SCOPE_SPLIT ? ['split proposed'] : [] });
      continue;
    }
    const st = foldState(dir);
    let unplaced = 0;
    try { unplaced = readLedger(dir).findings.filter(isUnplaced).length; } catch { unplaced = 0; }
    const index = readDoc(dir, INDEX_NAME)?.frontmatter ?? {};
    const newest = st.own.reduce((m, e) => (String(e.at ?? '') > m ? String(e.at) : m), '');
    const size = carried + st.own.length;
    const began = buildBeganAt(dir, p.state);
    const sliced = Boolean(rosterEntries(dir)?.length);
    const flags = [];
    if (st.unfolded.length > FOLD_DUE || (sliced && st.unfolded.length && !st.revision)) flags.push('fold due');
    if (st.stale.length) flags.push('fold stale');
    if (size > SCOPE_SPLIT) flags.push('split proposed');
    if (unplaced && sliced) flags.push('findings to place');
    rows.push({
      key: p.key, state: p.state, began, carried, steers: st.own.length, listSteers: st.list.length, unfolded: st.unfolded.length, stale: st.stale.length,
      unplaced, size, intakeAt: index['created-at'] ?? null, newestSteerAt: newest || null, fold: st.revision, flags,
    });
  }
  return rows;
}

/** The words of a steer as copies compare them: no "(carried from …)" note, spaces and case aside. */
export const copyText = (text) => String(text ?? '').replace(/\(carried from[^)]*\)/gi, '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * True when a steer holds an audit finding (a gap- key, or Flaw:, Where: and Fix:): scope-migrate makes
 * it a packet finding, so it is never a copy group nor a copied steer.
 */
export const isGapSteer = (e) => e.kind === 'steer' && (/^gap-/.test(String(e.key ?? '')) || (/\bFlaw:/.test(String(e.answer ?? '')) && /\bWhere:/.test(String(e.answer ?? '')) && /\bFix:/.test(String(e.answer ?? ''))));

// A steer for one night's run: away mode, a goodnight. Over once the run went on.
const ONE_TIME = /\b(good ?night|going to bed|away mode|away-mode)\b/i;

/** True when a steer was for one night's run (away mode, a goodnight), so it is over, not a steer of the list. */
// Only its opening words: a note of when a standing rule was given ('before going to bed') is not a night's steer.
export const oneTimeText = (text, key = null) => ONE_TIME.test(String(text ?? '').slice(0, 160)) || /^night-|-away(-mode)?$/.test(String(key ?? ''));

/**
 * The person's steers said again in `min` or more packets of a list, one group for each text, and what
 * each becomes. A list steer or a rule of the list binds every packet of the list, so a group becomes
 * one only when its packets are at least half of the live packets of the list (not done or dropped):
 * a steer copied among a few packets, as when one packet was split, is a decision of those packets
 * and stays in each (`stays`). A steer of one night's run is over (`end`). Otherwise `rule` for how
 * the work runs, `steer` for what to build. Each group has an id, a G and its place in the order, that an override names.
 */
export function copyGroups(sourceDir, { min = COPY_LIMIT } = {}) {
  const groups = new Map();
  const packets = listPackets(sourceDir);
  const liveSlugs = new Set(packets.filter((p) => !['done', 'dropped'].includes(p.state)).map((p) => p.slug));
  const wide = Math.max(min, Math.ceil(liveSlugs.size / 2));
  for (const p of packets) {
    const dir = join(dirname(sourceDir), p.slug);
    if (!existsSync(dir)) continue;
    let list = [];
    try { list = readDecisions(dir); } catch { continue; }
    for (const e of list) {
      if (!isLive(e) || e.kind !== 'steer' || e.by !== 'person' || cleanScope(e.scope).slice || isGapSteer(e)) continue;
      const k = copyText(e.answer);
      if (!k) continue;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push({ packet: p.key, slug: p.slug, dir, id: e.id, key: e.key ?? null, at: e.at, answer: e.answer, question: e.question ?? null });
    }
  }
  return [...groups.entries()].filter(([, g]) => new Set(g.map((x) => x.slug)).size >= min)
    .map(([k, g]) => {
      const slugs = [...new Set(g.map((x) => x.slug))];
      const key = g.find((x) => x.key)?.key ?? null;
      const live = slugs.filter((x) => liveSlugs.has(x)).length;
      const kind = oneTimeText(g[0].answer, key) ? 'end' : live < wide ? 'stays' : processText(g[0].answer) ? 'rule' : 'steer';
      return { text: g[0].answer, key, packets: slugs, live, wide, entries: g, kind, sort: k };
    })
    .sort((a, b) => b.packets.length - a.packets.length || a.sort.localeCompare(b.sort))
    .map(({ sort: _s, ...g }, i) => ({ id: `G${i + 1}`, ...g }));
}

// The words of a rule of how the work runs (tests, runs, budgets, machines), not of what to build.
const PROCESS = /\b(nextest|end[- ]run|test(s|ing)?\b|suite|time box|timebox|agent budget|token|context(-| )?(window|limit)|budget|commit|worktree|ci\b|pipeline|mac mini|machine|step(s)? (run|check)|run (the|a) (match|suite)|receipt|verify (runs|stage)|stage(s)? (run|stop))/i;

/** True when a text is a rule of how the work runs, so a list rule, not a list steer. */
export const processText = (text) => PROCESS.test(String(text ?? ''));

// ---------------------------------------------------------------- place a new decision

/**
 * Where a new decision of the person belongs, by the place order of the person: a packet whose
 * build began takes a steer (it binds from its next stage); a packet that has not begun takes a
 * board decision and a write; several packets take one list steer, or a list rule for how the
 * work runs. Returns `{ kind, homes: [{ key, slug, state, began, score, call }], why }`.
 */
export function placeDecision(sourceDir, text) {
  const src = basename(sourceDir);
  const words = contentWords(text);
  const scored = [];
  for (const p of listPackets(sourceDir)) {
    if (['done', 'dropped'].includes(p.state)) continue;
    const dir = join(dirname(sourceDir), p.slug);
    let steers = '';
    try { steers = readDecisions(dir).filter((e) => isLive(e) && e.kind === 'steer').map((e) => e.answer).join(' '); } catch { steers = ''; }
    const theirs = contentWords(`${p.title ?? ''} ${p.text} ${steers}`);
    let shared = 0;
    for (const w of words) if (theirs.has(w)) shared += 1;
    if (!shared) continue;
    const began = existsSync(dir) && buildBeganAt(dir, p.state);
    scored.push({ key: p.key, slug: p.slug, state: p.state, began, score: Math.round((shared / Math.max(1, words.size)) * 100) / 100 });
  }
  scored.sort((a, b) => b.score - a.score);
  const strong = scored.filter((s) => s.score >= 0.34);
  const q = (s) => JSON.stringify(s);
  const steerCall = (slug) => `wf_person { "op": "decide add", "slug": "${slug}", "kind": "steer", "by": "person", "answer": ${q(text)} }`;
  const boardCall = (key) => `add the decision to the items of packet ${key} on the board (a brainstorm session), then wf_run { "op": "campaign write", "source-dir": "${sourceDir.replace(/\\/g, '/')}" }`;
  const homes = scored.slice(0, 5).map((s) => ({ ...s, call: s.began ? steerCall(s.slug) : boardCall(s.key) }));
  if (strong.length >= COPY_LIMIT) {
    const rule = processText(text);
    return {
      kind: rule ? 'list rule' : 'list steer', homes,
      why: `${strong.length} packets of the list match it: one ${rule ? 'rule of the list (how the work runs)' : 'list steer (what to build)'} binds them all, never a copy in each`,
      call: rule ? `wf_person { "op": "rule add", "list": "${src}", "text": ${q(text)} }` : `wf_person { "op": "decide add", "slug": "${src}", "kind": "steer", "by": "person", "list": "${src}", "answer": ${q(text)} }`,
    };
  }
  if (!homes.length) return { kind: 'new packet', homes: [], why: 'no packet of the list that is not done shares its words', call: `wf_run { "op": "campaign propose", "source": "${src}", "title": "<title>", "goal": ${q(text)} }` };
  const top = homes[0];
  return { kind: top.began ? 'steer' : 'board decision', homes, why: top.began ? `${top.key} matches it best, and its build began: a steer binds it from its next stage` : `${top.key} matches it best, and its build has not begun: the board reaches it with the next write`, call: top.call };
}
