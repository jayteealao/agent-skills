// Packets. A brainstorm's `done`, or an ideate pick, writes
// one ordered list: work/index.md plus one work/<packet>.md per packet, generated from
// the board (brainstorm-board.json or ideate-work.json). The board stays the single
// truth for the text; the packet file owns its `state` once the campaign walk starts it.
// A carried decision reaches its packet word for word.
//
// Pure functions first (checkList, renderPacket, renderListIndex, ...), then writeList,
// the one function that touches the disk.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { stringify } from './yaml.mjs';

import { safeParseFrontmatter } from './frontmatter.mjs';
import { DEFAULT_LIMITS, limitsOr } from './limits.mjs';
import { setFrontmatterValue } from './roster-edit.mjs';
import { validateBrainstormBoard, validateFrontmatter } from './schema-validator.mjs';
import { appendRecord, writeFileAtomic } from './atomic-write.mjs';
import { UX_IMPACT } from './enums.mjs';

// The forms that open or extend a workflow slug get a packet file.
export const PACKET_FORMS = Object.freeze(['intake', 'investigate', 'discover', 'rca', 'fix', 'hotfix', 'task', 'extension']);
// The forms that the campaign walk builds: it opens the folder, slices it and runs yolo (6.1).
export const BUILD_FORMS = Object.freeze(['intake', 'fix', 'hotfix', 'extension']);
// Forms that target an existing workflow slug.
export const TARGETED_FORMS = Object.freeze(['extension', 'fix', 'hotfix']);
// The states of a packet file: written → open → built → done, or dropped (4.1).
export const PACKET_STATES = Object.freeze(['written', 'open', 'built', 'done', 'dropped']);
// A packet in one of these states is never rewritten: the walk owns it.
export const STARTED_STATES = Object.freeze(['open', 'built', 'done', 'dropped']);
// The fields of a packet file that the walk writes besides `state`: a skip of the person, the
// packets that the person let this packet run ahead of, the time it reached done, and in the
// landed shape its PR, its merge, the branch it lands on and its fidelity fix runs. A write of
// the list keeps them.
export const WALK_FIELDS = Object.freeze(['skipped', 'ahead-of', 'done-at', 'pr-number', 'pr-url', 'merged-at', 'land-base', 'fidelity-fixes']);
// The fields of work/index.md that a write of the list keeps: the PR shape of the list and its PR.
export const LIST_KEPT_FIELDS = Object.freeze(['pr-shape', 'pr-number', 'pr-url']);
/** The walk fields of a packet file's frontmatter that are set. */
export const walkFieldsOf = (data) => Object.fromEntries(WALK_FIELDS.filter((k) => data?.[k] != null).map((k) => [k, data[k]]));
// The packets that a run proposes for its list, from an issue no packet of the list holds:
// work/proposed.json. The walk never builds a proposal; the person confirms it into the board
// (campaign.mjs confirm), or drops it.
export const PROPOSED_FILE = 'proposed.json';
/** The proposals of a list, from its work folder: `[{ n, title, goal, ac, from, issue, record, state, at }]`. */
export function readProposals(workDir) {
  try { const d = JSON.parse(readFileSync(join(workDir, PROPOSED_FILE), 'utf8')); return Array.isArray(d.proposals) ? d.proposals : []; } catch { return []; }
}
/** Add a proposal to a list (state proposed). The same issue is proposed once. */
export function proposePacket(workDir, row, { now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') } = {}) {
  const all = readProposals(workDir);
  const same = row.issue ? all.find((p) => p.issue === row.issue) : null;
  if (same) return { proposed: false, n: same.n, existing: true };
  const n = all.reduce((m, p) => Math.max(m, Number(p.n) || 0), 0) + 1;
  const entry = {
    n, state: 'proposed', title: String(row.title ?? '').trim() || `Proposal ${n}`, goal: String(row.goal ?? '').trim(),
    ac: (Array.isArray(row.ac) ? row.ac : []).map(String).filter(Boolean),
    ...(row.from ? { from: row.from } : {}), ...(row.issue ? { issue: row.issue } : {}), ...(row.record ? { record: row.record } : {}), at: now,
  };
  mkdirSync(workDir, { recursive: true });
  writeFileAtomic(join(workDir, PROPOSED_FILE), `${JSON.stringify({ proposals: [...all, entry] }, null, 2)}\n`);
  return { proposed: true, n };
}
/** Set the state of proposal n (confirmed, with the key of its packet, or dropped). */
export function setProposal(workDir, n, fields) {
  const all = readProposals(workDir);
  const at = all.findIndex((p) => Number(p.n) === Number(n));
  if (at < 0) return null;
  all[at] = { ...all[at], ...fields };
  writeFileAtomic(join(workDir, PROPOSED_FILE), `${JSON.stringify({ proposals: all }, null, 2)}\n`);
  return all[at];
}

// The slice band of a packet by default: a target of 10, a band of 6 to 14. A project sets the
// top of the band (slices.maxPerPacket) and the step limit (slices.maxSteps): lib/limits.mjs.
export const SLICE_TARGET = DEFAULT_LIMITS.targetSlices;
export const SLICE_MIN = DEFAULT_LIMITS.minSlices;
export const SLICE_MAX = DEFAULT_LIMITS.maxSlices;
export const UX_IMPACTS = UX_IMPACT;

// A citation of a gitignored scratch path. `.scratch/` is the plugin's own scratch
// folder; a citation of it breaks on another machine and in a worktree.
const SCRATCH_RE = /(?:^|[\s`'"(/\\])\.scratch[/\\]/;

const SIGNATURE_LINE_RE = /^(?:revision|list-revision|generated-at):.*$/gm;

// The board a list is generated from, and the lead document beside it. A brainstorm's
// board is brainstorm-board.json; an ideate run's board is ideate-work.json, in the same shape.
export const DEFAULT_FILES = Object.freeze({ board: 'brainstorm-board.json', lead: '01-brainstorm.md' });
export const IDEATE_FILES = Object.freeze({ board: 'ideate-work.json', lead: '01-ideate.md' });
export function filesFor(boardFile = DEFAULT_FILES.board) {
  if (boardFile === IDEATE_FILES.board) return IDEATE_FILES;
  return { board: boardFile, lead: DEFAULT_FILES.lead };
}

/** The list branch of a source folder (6.2): `packets/<source-slug>`. */
export const listBranch = (sourceSlug) => `packets/${sourceSlug}`;
/** The end branch of a packet (6.2): named by key, with `--`, so it never nests under the list branch. */
export const endBranch = (sourceSlug, key) => `packets/${sourceSlug}--${key}`;

export function isPacket(packet) {
  return PACKET_FORMS.includes(packet?.shape);
}

export function isBuildPacket(packet) {
  return BUILD_FORMS.includes(packet?.shape ?? packet?.form);
}

export function isWriteNowPacket(packet) {
  return packet?.shape === 'write-now';
}

export function isStartedState(state) {
  return STARTED_STATES.includes(state);
}

function byKey(list = []) {
  const map = new Map();
  for (const entry of list) if (entry?.key) map.set(entry.key, entry);
  return map;
}

function ordered(packets) {
  return [...packets].sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || String(a.key).localeCompare(String(b.key)));
}

function isLive(item) {
  return item && !item['replaced-by'] && item.scope !== 'cut' && item.scope !== 'later';
}

const list = (v) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : []);

/** The carried decisions above which a packet is warned to split. */
export const PACKET_DECISION_WARN = 150;

/** The kept decisions a packet carries, in the packet's own order. */
export function carriedDecisionItems(board, packet) {
  const items = byKey(board.items);
  return (packet.items ?? [])
    .map((key) => items.get(key))
    .filter((item) => item?.kind === 'decision' && isLive(item));
}

/** The packet file name for a packet: its slug, or its key when it has none. */
export function packetFileName(packet) {
  return `${packet.slug ?? packet.key}.md`;
}

/** A packet the person can try. ux-impact other than none always can. */
export function tryOutOf(packet) {
  if ((packet['ux-impact'] ?? 'none') !== 'none') return 'yes';
  return packet['try-out'] === 'yes' || packet['try-out'] === true ? 'yes' : 'no';
}

/** Every path a board cites: item evidence, packet references, brief sources. */
export function boardCitations(board) {
  const out = [];
  for (const item of board.items ?? []) {
    if (typeof item.evidence === 'string') out.push({ where: `items.${item.key}.evidence`, text: item.evidence });
  }
  for (const packet of board.work ?? []) {
    for (const ref of packet.references ?? []) out.push({ where: `work.${packet.key}.references`, text: ref });
  }
  for (const brief of board.briefs ?? []) {
    if (typeof brief.source === 'string') out.push({ where: `briefs.${brief.key}.source`, text: brief.source });
  }
  return out;
}

/** Citations of `.scratch/` and, with `isIgnored`, of any other gitignored path. */
export function findIgnoredCitations(board, { isIgnored = null } = {}) {
  const hits = [];
  for (const citation of boardCitations(board)) {
    if (SCRATCH_RE.test(citation.text) || citation.text.startsWith('.scratch/')) {
      hits.push(citation);
      continue;
    }
    if (isIgnored) {
      const path = citation.text.replace(/[#:].*$/, '').trim();
      if (path && !/^[a-z]+:\/\//i.test(path) && !/^F\d+$/.test(path) && isIgnored(path)) hits.push(citation);
    }
  }
  return hits;
}

/**
 * The sequence of the packets: every packet has an `order`, the orders are 1 to n with
 * no gap and no repeat, and each packet after order 1 has a `why-here` note.
 */
export function sequenceErrors(packets) {
  const errors = [];
  const seen = new Map();
  for (const packet of packets) {
    if (!Number.isInteger(packet.order) || packet.order < 1) {
      errors.push(`packet ${packet.key}: no order. Agree its place in the list with the person.`);
      continue;
    }
    if (seen.has(packet.order)) errors.push(`packets ${seen.get(packet.order)} and ${packet.key} have the same order ${packet.order}: the list order is strict.`);
    else seen.set(packet.order, packet.key);
    if (packet.order > 1 && !String(packet['why-here'] ?? '').trim()) errors.push(`packet ${packet.key} (order ${packet.order}): no why-here. Record why it comes after the packets before it, in the person's words.`);
  }
  const n = packets.length;
  for (let i = 1; i <= n; i++) if (!seen.has(i) && seen.size) errors.push(`the list has no packet with order ${i}: the orders are 1 to ${n}, each used once.`);
  return errors;
}

/** A packet that the walk started, or that the migration made from a unit, keeps its own write-up. */
const writtenUp = (packet) => isStartedState(packet.state) || packet.migrated;

/**
 * Check a board's list before its packets are written (section 4.2, 4.3).
 * Errors stop the write; warnings go to the person.
 */
export function checkList(board, { isIgnored = null, limits = null } = {}) {
  const lim = limitsOr(limits);
  const errors = [];
  const warnings = [];
  const packets = board.work ?? [];
  const items = byKey(board.items);

  const shape = validateBrainstormBoard(board);
  if (!shape.valid) {
    for (const e of shape.errors) errors.push(`board schema: ${e.path || '/'} ${e.message}`);
  }

  // Slugs: every packet names the slug it opens, and no two share one.
  const slugs = new Map();
  for (const packet of packets.filter(isPacket)) {
    if (!packet.slug) errors.push(`packet ${packet.key}: no slug. Agree the slug that the packet opens.`);
    else if (slugs.has(packet.slug)) errors.push(`packets ${slugs.get(packet.slug)} and ${packet.key} open the same slug ${packet.slug}.`);
    else slugs.set(packet.slug, packet.key);
    if (TARGETED_FORMS.includes(packet.shape) && !packet['target-slug']) {
      errors.push(`packet ${packet.key}: form ${packet.shape} needs target-slug, the existing workflow it changes.`);
    }
  }

  errors.push(...sequenceErrors(packets));

  // Coverage (4.2 rule 6): every kept decision lands in exactly one packet.
  const homes = new Map();
  for (const packet of packets) {
    if (packet.state === 'dropped') continue;
    for (const key of packet.items ?? []) {
      if (!items.has(key)) {
        errors.push(`packet ${packet.key} names item ${key}, which is not on the board.`);
        continue;
      }
      if (!homes.has(key)) homes.set(key, []);
      homes.get(key).push(packet);
    }
  }
  for (const item of board.items ?? []) {
    if (item.kind !== 'decision' || item.scope !== 'keep' || item['replaced-by']) continue;
    const owners = homes.get(item.key) ?? [];
    if (!owners.length) errors.push(`kept decision ${item.key} ("${item.text}") lands in no packet.`);
    else if (owners.length > 1) errors.push(`kept decision ${item.key} lands in ${owners.map((p) => p.key).join(', ')}: put it in exactly one packet.`);
  }

  // Open items: no shape runs for a build packet, so each open question, open tension and
  // named assumption that touches a build packet that is not started is settled with the
  // person at done: answered, dropped, or left to the build in exactly one build packet.
  const unsettled = new Map();
  for (const packet of packets.filter(isBuildPacket)) {
    if (writtenUp(packet) || packet.state === 'dropped') continue;
    for (const item of openItemsOf(board, packet)) {
      if (LEFT_TO_BUILD.includes(item['left-to-build'])) continue;
      if (!unsettled.has(item.key)) unsettled.set(item.key, { item, keys: [] });
      unsettled.get(item.key).keys.push(packet.key);
    }
  }
  for (const { item, keys } of unsettled.values()) {
    errors.push(`open ${item.kind} ${item.key} ("${item.text}") touches packet ${keys.join(', ')} and is not settled. Ask the person: answer it now, ask it before the slice, let the build decide, or drop it.`);
  }
  for (const item of board.items ?? []) {
    if (!LEFT_TO_BUILD.includes(item['left-to-build']) || !isOpenItem(item)) continue;
    const owners = (homes.get(item.key) ?? []).filter(isBuildPacket);
    if (owners.length !== 1) {
      errors.push(`${item.kind} ${item.key} is left to the build and is in the items of ${owners.length ? owners.map((p) => p.key).join(', ') : 'no build packet'}: put it in the items of exactly one build packet.`);
    }
  }

  // The write-up of each build packet that is not started (4.3): goal, acceptance criteria,
  // the confirmed ux-impact, the try-out, and the slice estimate.
  let buildNotStarted = 0;
  for (const packet of packets.filter(isBuildPacket)) {
    if (writtenUp(packet) || packet.state === 'dropped') continue;
    buildNotStarted++;
    if (!String(packet.goal ?? '').trim()) errors.push(`packet ${packet.key}: no goal. Write the goal of the packet.`);
    if (!list(packet['acceptance-criteria']).length) errors.push(`packet ${packet.key}: no acceptance criteria. Write each checkable criterion.`);
    if (!UX_IMPACTS.includes(packet['ux-impact'])) errors.push(`packet ${packet.key}: no ux-impact. Propose one; the person confirms it.`);
    else if (packet['ux-impact-confirmed'] !== true) errors.push(`packet ${packet.key}: ux-impact ${packet['ux-impact']} is not confirmed by the person.`);
    if (packet['try-out'] === 'no' && (packet['ux-impact'] ?? 'none') !== 'none') errors.push(`packet ${packet.key}: try-out no with ux-impact ${packet['ux-impact']}: a packet with a user-facing change gets a try-out (D37).`);
    const est = packet['estimated-slices'];
    if (!Number.isInteger(est)) warnings.push(`packet ${packet.key}: no estimated-slices. Estimate the capability slices; the target is ${lim.targetSlices}.`);
    else if (est > lim.maxSlices || est * lim.maxSteps > lim.budgetSteps) warnings.push(`packet ${packet.key}: about ${est} slices, above ${Math.min(lim.maxSlices, Math.floor(lim.budgetSteps / lim.maxSteps))} (a budget of ${lim.budgetSteps} steps at ${lim.maxSteps} a slice). Propose a split at a point where the first part is complete; the person may keep it.`);
    else if (est < lim.minSlices) warnings.push(`packet ${packet.key}: about ${est} slices, below ${lim.minSlices}. Propose a merge with a packet of the same family; the person may keep it.`);
  }

  // For each packet that is not started: the open step shows
  // the person how old each carried decision is, and a packet needs findings as evidence.
  for (const packet of packets.filter(isPacket)) {
    if (writtenUp(packet) || packet.state === 'dropped') continue;
    const carried = carriedDecisionItems(board, packet);
    const undated = carried.filter((i) => i.session == null || !i['decided-at']);
    if (undated.length) {
      warnings.push(`packet ${packet.key}: ${undated.length} carried decision(s) have no session or decided-at (${undated.slice(0, 3).map((i) => i.key).join(', ')}${undated.length > 3 ? ', …' : ''}): write both on each decision.`);
    }
    // Each carried decision reaches the briefs of the packet: past this many, its briefs spend
    // more on decisions than on the work.
    if (carried.length > PACKET_DECISION_WARN) {
      warnings.push(`packet ${packet.key} carries ${carried.length} decisions, more than ${PACKET_DECISION_WARN}: split it, so that each part carries the decisions of its own slices.`);
    }
    if (carried.length && !touchingItems(board, packet, 'finding').length) {
      warnings.push(`packet ${packet.key} carries ${carried.length} decisions and no finding: put the findings that bear on them in its items or on its threads, or say why there are none.`);
    }
  }

  // The stack (4.3 step 4): confirmed once for the list.
  if (buildNotStarted && board.stack?.['user-confirmed'] !== true) {
    errors.push('the list has build packets and no confirmed stack. Detect the stack, confirm it with the person, and write it to the board with user-confirmed: true.');
  }

  // Sketches: no sketch is left an idea, every carried sketch lands in a packet,
  // and a packet names only sketches on the board.
  const sketchKeys = new Set((board.sketches ?? []).map((s) => s?.key).filter(Boolean));
  const placed = new Set(packets.flatMap((p) => p.sketches ?? []));
  for (const sketch of board.sketches ?? []) {
    if (sketch?.state === 'idea') {
      errors.push(`sketch ${sketch.key} ("${sketch.caption ?? ''}") is still an idea: carry it into a packet, drop it, or keep it as a reference.`);
    } else if (sketch?.state === 'carried' && !placed.has(sketch.key)) {
      errors.push(`carried sketch ${sketch.key} ("${sketch.caption ?? ''}") is in no packet: name it in the sketches of the packet it serves, or drop it.`);
    }
  }
  for (const packet of packets) {
    for (const key of packet.sketches ?? []) {
      if (!sketchKeys.has(key)) errors.push(`packet ${packet.key} names sketch ${key}, which is not on the board.`);
    }
  }

  // Write-now packets.
  for (const packet of packets.filter(isWriteNowPacket)) {
    if (packet.state === 'written' && !(packet['written-files'] ?? []).length) {
      errors.push(`write-now packet ${packet.key} is written but records no written-files.`);
    }
    if (packet.state !== 'written' && packet.state !== 'proposed') {
      errors.push(`write-now packet ${packet.key} has state ${packet.state}; it is proposed or written.`);
    }
  }

  // Sources: no citation of a gitignored path.
  for (const hit of findIgnoredCitations(board, { isIgnored })) {
    errors.push(`${hit.where} cites ${hit.text}, a gitignored path: copy it into references/ or record a pointer row, then cite the reference id.`);
  }

  return { errors, warnings };
}

// ---------------------------------------------------------------- rendering

function dump(data) {
  return stringify(data);
}

function itemLine(item, { withWhy = false, boardFile = DEFAULT_FILES.board } = {}) {
  const parts = [`- **${item.key}** — ${item.text}`];
  if (withWhy && item.why) parts.push(` Why: ${item.why}`);
  if (item['accepted-risk']) parts.push(` Accepted risk: ${item['accepted-risk']}`);
  if (item.evidence) parts.push(` Evidence: \`${item.evidence}\`.`);
  parts.push(` ([board](../${boardFile}#${item.key}))`);
  return parts.join('');
}

function itemsOfKind(board, packet, kinds, predicate = () => true) {
  const items = byKey(board.items);
  return (packet.items ?? []).map((k) => items.get(k)).filter((i) => i && kinds.includes(i.kind) && predicate(i));
}

function threadItems(board, packet, predicate) {
  const threads = new Set(packet.threads ?? []);
  const own = new Set(packet.items ?? []);
  return (board.items ?? []).filter((i) => threads.has(i.thread) && !own.has(i.key) && predicate(i));
}

/**
 * The items of one kind that touch a packet: in its items, on its threads, or (a
 * tension) naming one of its carried decisions in `between`.
 */
export function touchingItems(board, packet, kind, predicate = isLive) {
  const own = itemsOfKind(board, packet, [kind], predicate);
  const seen = new Set(own.map((i) => i.key));
  const threads = new Set(packet.threads ?? []);
  const decisions = new Set(carriedDecisionItems(board, packet).map((i) => i.key));
  const more = (board.items ?? []).filter((i) => i && i.kind === kind && !seen.has(i.key) && predicate(i)
    && (threads.has(i.thread) || (Array.isArray(i.between) && i.between.some((k) => decisions.has(k)))));
  return [...own, ...more];
}

const liveAssumption = (i) => isLive(i) && i.state !== 'rejected';
const openTension = (i) => i.state === 'open' && !i['replaced-by'];

/** What the person can leave to the build: `ask` (the walk asks before the slice) or `decide` (the build decides). */
export const LEFT_TO_BUILD = Object.freeze(['ask', 'decide']);

/** An item that the person has not settled: an open question, an open tension, or an assumption that is only named. */
export function isOpenItem(item) {
  if (!isLive(item)) return false;
  if (item.kind === 'question') return item.state !== 'answered';
  if (item.kind === 'tension') return item.state !== 'resolved';
  if (item.kind === 'assumption') return item.state !== 'confirmed' && item.state !== 'rejected';
  return false;
}

/** The open items that touch a packet: in its items, on its threads, or a tension that names one of its carried decisions. */
export function openItemsOf(board, packet) {
  const seen = new Set();
  const out = [];
  for (const kind of ['question', 'tension', 'assumption']) {
    for (const item of touchingItems(board, packet, kind, isOpenItem)) {
      if (!seen.has(item.key)) { seen.add(item.key); out.push(item); }
    }
  }
  return out;
}

/** The open items that the person left to the build of this packet: in its items, with `left-to-build`. */
export function leftToBuildItems(board, packet) {
  return itemsOfKind(board, packet, ['question', 'tension', 'assumption'], (i) => isOpenItem(i) && LEFT_TO_BUILD.includes(i['left-to-build']));
}

const LEFT_TO_BUILD_NOTE = {
  ask: ' Left to the build: the walk asks the person before it slices the packet.',
  decide: ' Left to the build: the build chooses, and records the choice as an assumption.',
};

function researchLink(id, researchFiles) {
  const file = researchFiles.find((f) => f === `${id}.md` || f.startsWith(`${id}-`));
  return file ? `[${id}](../research/${file})` : id;
}

function referenceLink(ref) {
  return /^F\d+$/.test(ref) ? `[${ref}](../references/index.md#${ref.toLowerCase()})` : `\`${ref}\``;
}

/**
 * The carried sketches of a packet: each key with its file (an explore sketch in
 * `.ai/design/explore/`, or a file under the board's `design/sketches/` on an older
 * board), its link, and its caption. A path that does not start with `.ai/` is
 * relative to the board folder. The `#<artboard>` anchor stays in `path`.
 */
export function packetSketches(board, packet) {
  const sketches = byKey(board.sketches);
  return (packet.sketches ?? []).map((key) => {
    const s = sketches.get(key) ?? {};
    const raw = s.path ? String(s.path).split('\\').join('/') : '';
    const at = raw.indexOf('#');
    const file = at < 0 ? raw : raw.slice(0, at);
    const anchor = at < 0 ? '' : raw.slice(at);
    const path = file ? `${file.startsWith('.ai/') ? file : `.ai/workflows/${board.slug}/${file.replace(/^\.\//, '')}`}${anchor}` : null;
    const canvas = s.canvas && typeof s.canvas === 'object' ? s.canvas : null;
    return {
      key, path, link: canvas?.link ?? s.link ?? null,
      ...(s.caption ? { caption: s.caption } : {}),
      ...(canvas ? { canvas } : {}),
    };
  });
}

/** The frontmatter object of a packet file (4.1). */
export function packetFrontmatter(board, packet, { revision = 1, generatedAt = null, state = null, walk = {} } = {}) {
  const decisions = carriedDecisionItems(board, packet);
  const keysOf = (l) => l.map((i) => i.key);
  const build = isBuildPacket(packet);
  const leftToBuild = build ? leftToBuildItems(board, packet) : [];
  return {
    schema: 'sdlc/v1',
    type: 'packet',
    slug: board.slug,
    key: packet.key,
    'packet-slug': packet.slug ?? packet.key,
    title: packet.title,
    form: packet.shape,
    'target-slug': packet['target-slug'] ?? null,
    amends: packet.amends ?? null,
    urgency: packet.urgency ?? 'normal',
    revision,
    'origin-source': board.slug,
    order: packet.order ?? 1,
    ...(packet['why-here'] ? { 'why-here': packet['why-here'] } : {}),
    ...(packet['retire-when']?.condition ? { 'retire-when': packet['retire-when'] } : {}),
    state: state ?? (isStartedState(packet.state) ? packet.state : 'written'),
    'carried-decisions': decisions.map((i) => ({
      key: i.key,
      text: i.text,
      ...(i.why ? { why: i.why } : {}),
      session: i.session ?? null,
      'decided-at': i['decided-at'] ?? null,
    })),
    'open-ideas': keysOf([
      ...itemsOfKind(board, packet, ['idea', 'question'], isLive),
      ...threadItems(board, packet, (i) => i.kind === 'question' && (i.state === 'open' || i.state === 'for-plan')),
      ...touchingItems(board, packet, 'tension', openTension),
    ]),
    findings: keysOf(touchingItems(board, packet, 'finding')),
    assumptions: keysOf(touchingItems(board, packet, 'assumption', liveAssumption)),
    ...(build && leftToBuild.length ? {
      'left-to-build': leftToBuild.map((i) => ({ key: i.key, kind: i.kind, text: i.text, how: i['left-to-build'] })),
    } : {}),
    later: keysOf(threadItems(board, packet, (i) => i.scope === 'later')),
    research: packet.research ?? [],
    references: packet.references ?? [],
    'ux-impact': packet['ux-impact'] ?? 'none',
    ...(build ? { 'try-out': tryOutOf(packet) } : {}),
    ...(Number.isInteger(packet['estimated-slices']) ? { 'estimated-slices': packet['estimated-slices'] } : {}),
    'design-form': packet['design-form'] ?? 'none',
    ...(packet.sketches?.length ? { sketches: packetSketches(board, packet) } : {}),
    ...(packet.migrated ? { migrated: packet.migrated } : {}),
    ...walkFieldsOf(walk),
    ...(generatedAt ? { 'generated-at': generatedAt } : {}),
  };
}

function bullets(l) {
  return l.length ? l.map((x) => `- ${x}`) : ['- None.'];
}

/** The full text of a packet file (4.1). */
export function renderPacket(board, packet, { revision = 1, generatedAt = null, researchFiles = [], files = DEFAULT_FILES, state = null, walk = {} } = {}) {
  const fm = packetFrontmatter(board, packet, { revision, generatedAt, state, walk });
  const packets = board.work ?? [];
  const packetKeys = byKey(packets);
  const decisions = carriedDecisionItems(board, packet);
  const open = itemsOfKind(board, packet, ['idea', 'question'], isLive);
  const openTensions = touchingItems(board, packet, 'tension', openTension);
  const openQuestions = threadItems(board, packet, (i) => i.kind === 'question' && (i.state === 'open' || i.state === 'for-plan'));
  const findings = touchingItems(board, packet, 'finding');
  const assumptions = touchingItems(board, packet, 'assumption', liveAssumption);
  const risks = decisions.filter((i) => i['accepted-risk']);
  const later = threadItems(board, packet, (i) => i.scope === 'later');
  const cut = threadItems(board, packet, (i) => i.scope === 'cut');
  const linkTo = (key) => {
    const other = packetKeys.get(key);
    if (!other) return `\`${key}\``;
    if (isWriteNowPacket(other)) return `${other.title} (written in the brainstorm session; state ${other.state})`;
    return `[${other.title}](${packetFileName(other)})`;
  };
  const none = '- None.';
  const lines = [];
  lines.push('---', dump(fm), '---', '');
  lines.push(`# ${packet.title}`, '');
  lines.push(`The board wins where this packet and the board differ: [${files.board}](../${files.board}), [${files.lead}](../${files.lead}). The list: [index.md](index.md).`, '');

  lines.push('## Place in the list', '');
  lines.push(`Form: \`${packet.shape}\`${packet['target-slug'] ? ` on \`${packet['target-slug']}\`` : ''}. Order: ${packet.order ?? 1}. Carried decisions: ${decisions.length}.${Number.isInteger(packet['estimated-slices']) ? ` Estimated slices: ${packet['estimated-slices']}.` : ''}`, '');
  const before = (packet.order ?? 1) > 1 ? packets.find((p) => p.order === packet.order - 1) : null;
  if (before) lines.push(`Comes after: ${linkTo(before.key)}, because ${String(packet['why-here'] ?? '').trim().replace(/\.$/, '')}.`, '');
  lines.push(isBuildPacket(packet) ? `The campaign walk builds this packet: \`/wf campaign ${board.slug}\`.` : `The campaign walk routes this packet to its own command (form \`${packet.shape}\`).`, '');

  lines.push('## Goal', '', String(packet.goal ?? '').trim() || '- None.', '');
  lines.push('## In scope', '', ...bullets(list(packet['in-scope'])), '');
  lines.push('## Out of scope', '', ...bullets(list(packet['out-of-scope'])), '');
  lines.push('## Acceptance criteria', '');
  const acs = list(packet['acceptance-criteria']);
  lines.push(...(acs.length ? acs.map((ac, i) => `- **AC-${i + 1}** — ${ac}`) : [none]), '');
  // Each number that the packet computes, and what it means: shape does not run for a packet.
  const measures = list(packet.measures);
  if (measures.length) lines.push('## Measures', '', ...bullets(measures), '');
  lines.push('## Constraints', '', ...bullets(list(packet.constraints)), '');
  lines.push('## Risks', '', ...bullets(list(packet.risks)), '');

  lines.push('## What the person decided', '');
  lines.push('The campaign copies these decisions word for word into the workflow folder. Nobody re-words them.', '');
  if (decisions.length) {
    for (const item of decisions) {
      const when = [item.session ? `session ${item.session}` : null, item['decided-at'] ?? null].filter(Boolean).join(', ');
      lines.push(`${itemLine(item, { withWhy: true, boardFile: files.board })}${when ? ` (${when})` : ''}`);
    }
  } else lines.push(none);
  lines.push('');

  lines.push('## What is still open', '');
  const openLine = (i) => `${itemLine(i, { boardFile: files.board })}${LEFT_TO_BUILD_NOTE[i['left-to-build']] ?? ''}`;
  const openAll = [...open, ...openQuestions, ...openTensions];
  lines.push(...(openAll.length ? openAll.map(openLine) : [none]), '');

  lines.push('## What we found', '');
  lines.push(...(findings.length ? findings.map((i) => itemLine(i, { boardFile: files.board })) : [none]), '');

  lines.push('## What we assume', '');
  const assumeLines = [...assumptions.map(openLine),...risks.map((i) => `- Accepted risk with **${i.key}**: ${i['accepted-risk']}`)];
  lines.push(...(assumeLines.length ? assumeLines : [none]), '');

  lines.push('## Left for later and cut', '');
  const leftLines = [
    ...later.map((i) => `${itemLine(i, { boardFile: files.board })} Left for later.`),
    ...cut.map((i) => `${itemLine(i, { boardFile: files.board })} Cut${i.reason ? `: ${i.reason}` : ''}.`),
  ];
  lines.push(...(leftLines.length ? leftLines : [none]), '');

  lines.push('## Sources', '');
  const sources = [
    ...(packet.research ?? []).map((id) => `- Research: ${researchLink(id, researchFiles)}`),
    ...(packet.references ?? []).map((ref) => `- Reference: ${referenceLink(ref)}`),
    ...(fm.sketches ?? []).map((sk) => `- Sketch \`${sk.key}\`: ${sk.path ? `\`${sk.path}\`` : 'no file'}${sk.link ? ` ([canvas](${sk.link}))` : ''}${sk.caption ? ` — ${sk.caption}` : ''}`),
  ];
  lines.push(...(sources.length ? sources : [none]), '');
  return lines.join('\n');
}

/** The text of work/index.md: the list (4.1). `states` maps a packet key to its file's state. */
export function renderListIndex(board, { revision = 1, generatedAt = null, files = DEFAULT_FILES, states = {}, kept = {} } = {}) {
  const packets = ordered(board.work ?? []);
  const own = packets.filter(isPacket);
  const writeNow = packets.filter(isWriteNowPacket);
  const fm = {
    schema: 'sdlc/v1',
    type: 'list',
    slug: board.slug,
    'list-revision': revision,
    'list-branch': listBranch(board.slug),
    packets: own.map((p) => p.key),
    slugs: own.map((p) => p.slug ?? p.key),
    written: writeNow.filter((p) => p.state === 'written').map((p) => p.key),
    ...(board.stack ? { stack: board.stack } : {}),
    ...Object.fromEntries(LIST_KEPT_FIELDS.filter((k) => kept[k] != null && kept[k] !== '').map((k) => [k, kept[k]])),
    ...(generatedAt ? { 'generated-at': generatedAt } : {}),
  };
  const lines = ['---', dump(fm), '---', ''];
  lines.push(`# List: ${board.topic ?? board.slug}`, '');
  lines.push(`The board wins where this file and the board differ: [${files.board}](../${files.board}). Changes by revision: [changes.md](changes.md).`, '');

  lines.push('## Packets', '');
  if (own.length) {
    lines.push('| Order | Packet | Form | State | Try-out | Why here |', '|---|---|---|---|---|---|');
    for (const p of own) {
      const state = states[p.key] ?? (isStartedState(p.state) ? p.state : 'written');
      lines.push(`| ${p.order ?? ''} | [${p.title}](${packetFileName(p)}) | ${p.shape}${p['target-slug'] ? ` on \`${p['target-slug']}\`` : ''} | ${state} | ${isBuildPacket(p) ? tryOutOf(p) : '—'} | ${String(p['why-here'] ?? '').trim() || '—'} |`);
    }
  } else lines.push('- None.');
  lines.push('');

  lines.push('## Written in the brainstorm session', '');
  if (writeNow.length) {
    for (const p of writeNow) {
      const wf = (p['written-files'] ?? []).map((f) => `\`${f.path}\`${f.section ? ` (${f.section})` : ''}`).join(', ');
      lines.push(`- **${p.key}** — ${p.title}. State: ${p.state}.${wf ? ` Files: ${wf}.` : ''}`);
    }
  } else lines.push('- None.');
  lines.push('');

  lines.push('## Build the list', '');
  lines.push(own.length
    ? `Type \`/wf campaign ${board.slug}\`. The walk builds the packets in order, one at a time, on the branch \`${listBranch(board.slug)}\`.`
    : '- Nothing to build.', '');
  return lines.join('\n');
}

/** The text of research/index.md. `notes` are { file, data } from research/. */
export function renderResearchIndex(board, notes) {
  const lines = ['# Research notes', '', 'Each line: the note, its question, and the board items that cite it.', ''];
  if (!notes.length) lines.push('- None.');
  for (const note of notes) {
    const id = note.data?.id ?? note.file.replace(/-.*$/, '').replace(/\.md$/, '');
    const citing = (board.items ?? [])
      .filter((i) => typeof i.evidence === 'string' && i.evidence.includes(`research/${note.file}`))
      .map((i) => i.key);
    const packets = (board.work ?? []).filter((p) => (p.research ?? []).includes(id)).map((p) => p.key);
    const cites = [...citing, ...packets.map((k) => `work:${k}`)];
    lines.push(`- [${id}](${note.file}) — ${note.data?.question ?? '(no question recorded)'} — cited by: ${cites.length ? cites.join(', ') : 'nothing yet'}`);
  }
  lines.push('');
  return lines.join('\n');
}

function signature(text) {
  return String(text ?? '').replace(/\r\n/g, '\n').replace(SIGNATURE_LINE_RE, '').trim();
}

/** What a packet says, without its revision, its time and its state. */
export function packetContent(text) {
  const p = safeParseFrontmatter(String(text ?? ''));
  if (!p.data) return signature(text);
  const d = { ...p.data };
  for (const k of ['revision', 'generated-at', 'state', ...WALK_FIELDS]) delete d[k];
  return `${JSON.stringify(d)}\n${signature(p.content)}`;
}

function latestHistoryCopy(historyDir, key) {
  let names = [];
  try { names = readdirSync(historyDir); } catch { return null; }
  const prefix = `work-${key}.r`;
  let best = null;
  for (const n of names) {
    if (!n.startsWith(prefix) || !n.endsWith('.md')) continue;
    const r = Number(n.slice(prefix.length, -3));
    if (Number.isInteger(r) && (!best || r > best.r)) best = { r, n };
  }
  return best ? readFileSync(join(historyDir, best.n), 'utf8') : null;
}

/**
 * Refuse a rewrite of a started packet: the walk owns an open, built, done or dropped
 * packet, and a write may change only its `state`. Returns an error string, or null.
 */
export function startedPacketRewriteError(oldText, newText) {
  const before = safeParseFrontmatter(oldText);
  if (!before.data || before.data.type !== 'packet' || !isStartedState(before.data.state)) return null;
  const after = safeParseFrontmatter(newText);
  if (!after.data) return null;
  const strip = (data) => {
    const copy = { ...data };
    for (const k of ['state', 'order', 'generated-at', ...WALK_FIELDS]) delete copy[k];
    return JSON.stringify(copy);
  };
  if (strip(before.data) !== strip(after.data) || signature(before.content) !== signature(after.content)) {
    return `packet ${before.data.key ?? ''} is ${before.data.state}: a started packet is never rewritten. A change to it is a new packet (extension, fix, or hotfix) with amends: ${before.data.key ?? '<key>'}.`;
  }
  return null;
}

// ---------------------------------------------------------------- disk

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function readResearchNotes(dir) {
  const research = join(dir, 'research');
  if (!existsSync(research)) return [];
  return readdirSync(research)
    .filter((f) => /^R\d+.*\.md$/.test(f))
    .sort()
    .map((file) => ({ file, data: safeParseFrontmatter(readFileSync(join(research, file), 'utf8')).data ?? {} }));
}

/** The packet files, and the files of the old work-packet form, of a work folder. */
export function readWorkFiles(workDir) {
  const packets = new Map();
  const legacyPackets = [];
  if (!existsSync(workDir)) return { packets, legacyPackets };
  for (const file of readdirSync(workDir)) {
    if (!file.endsWith('.md') || file === 'index.md' || file === 'changes.md' || file === 'migration.md') continue;
    const text = readFileSync(join(workDir, file), 'utf8');
    const data = safeParseFrontmatter(text).data;
    if (data?.type === 'packet') packets.set(data.key ?? file, { file, text, data });
    else if (data?.type === 'work-packet') legacyPackets.push(file);
  }
  return { packets, legacyPackets };
}

function stamp(now) {
  return (now ?? new Date()).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * Write the list of the source folder `dir` from its board (4.3 step 6): each packet,
 * then research/index.md, then work/index.md last. A started packet is kept; its
 * regenerated text goes to history/. Old packet files move to work/archive/packets/.
 */
export function writeList(dir, { now = null, isIgnored = null, dryRun = false, boardFile = DEFAULT_FILES.board, limits = null, frozen = null, hasGiven = null } = {}) {
  // `frozen(packetData)`: true when a started packet keeps its text. With no test, every started
  // packet keeps it. The campaign passes the test of its walk: a packet is frozen once its build
  // began, so an open packet that has not begun takes the board's changes (and its records are
  // refreshed by the caller).
  const keeps = (data) => isStartedState(data.state) && (frozen ? frozen(data) : true);
  const files = filesFor(boardFile);
  const board = readJson(join(dir, files.board));
  const check = checkList(board, { isIgnored, limits });
  if (check.errors.length) return { ok: false, ...check };

  const workDir = join(dir, 'work');
  const historyDir = join(dir, 'history');
  const at = stamp(now);
  const { packets: existing, legacyPackets: oldPackets } = readWorkFiles(workDir);
  const indexPath = join(workDir, 'index.md');
  const oldIndex = existsSync(indexPath) ? safeParseFrontmatter(readFileSync(indexPath, 'utf8')).data ?? {} : {};
  const oldRevision = oldIndex.type === 'list' && Number.isInteger(oldIndex['list-revision']) ? oldIndex['list-revision'] : 0;
  const revision = oldRevision + 1;
  const researchFiles = readResearchNotes(dir).map((n) => n.file);

  const added = [];
  const changed = [];
  const kept = [];
  const historyOnly = [];
  const reordered = [];
  const refreshed = [];
  const given = {};
  const writes = [];
  const states = {};
  for (const packet of ordered((board.work ?? []).filter(isPacket))) {
    const prior = existing.get(packet.key);
    existing.delete(packet.key);
    const state = prior && PACKET_STATES.includes(prior.data.state) ? prior.data.state : (isStartedState(packet.state) ? packet.state : 'written');
    states[packet.key] = state;
    // The walk fields of the old file stay: a write of the list does not undo a skip of the person.
    const walk = prior ? walkFieldsOf(prior.data) : {};
    const text = renderPacket(board, packet, { revision, generatedAt: at, researchFiles, files, state, walk });
    const shape = validateFrontmatter(packetFrontmatter(board, packet, { revision, generatedAt: at, state, walk }));
    if (!shape.valid) return { ok: false, errors: shape.errors.map((e) => `packet ${packet.key}: ${e.path} ${e.message}`), warnings: check.warnings };
    if (prior && keeps(prior.data)) {
      kept.push(packet.key);
      // A decision that the board added to a packet whose build began: the caller gives it to the
      // packet as a steer, which binds it from its next stage.
      const had = new Set((prior.data['carried-decisions'] ?? []).map((d) => String(d.key)));
      // `hasGiven(packetData, itemKey)`: the caller's store already holds it, so it is not given twice.
      const fresh = carriedDecisionItems(board, packet).filter((i) => !had.has(String(i.key)) && !(hasGiven && hasGiven(prior.data, i.key)));
      if (fresh.length) given[packet.key] = fresh.map((i) => ({ key: i.key, text: i.text, session: i.session ?? null }));
      // A packet placed before a started one (a fix or a hotfix, section 10) moves its order: the one field a write changes.
      if (Number.isInteger(packet.order) && prior.data.order !== packet.order) {
        const moved = setFrontmatterValue(prior.text, 'order', packet.order);
        if (moved) { writes.push({ path: join(workDir, prior.file), text: moved }); reordered.push(packet.key); }
      }
      if (packetContent(latestHistoryCopy(historyDir, packet.key) ?? prior.text) !== packetContent(text)) {
        historyOnly.push(packet.key);
        writes.push({ path: join(historyDir, `work-${packet.key}.r${revision}.md`), text });
      }
      continue;
    }
    if (!prior) added.push(packet.key);
    else if (signature(prior.text) !== signature(text)) {
      changed.push(packet.key);
      // An open packet whose build has not begun: its records are written again from the new text.
      if (isStartedState(prior.data.state)) refreshed.push(packet.key);
    } else continue;
    writes.push({ path: join(workDir, packetFileName(packet)), text, removeFirst: prior && prior.file !== packetFileName(packet) ? join(workDir, prior.file) : null });
  }

  // A packet file whose packet is gone: a written one moves to history/; a started one stays.
  const cut = [];
  const pendingCut = [];
  for (const [key, prior] of existing) {
    if (isStartedState(prior.data.state)) pendingCut.push(key);
    else cut.push({ key, file: prior.file });
  }

  const priorWritten = new Set(oldIndex.written ?? []);
  const writtenNow = (board.work ?? []).filter((p) => isWriteNowPacket(p) && p.state === 'written' && !priorWritten.has(p.key));

  const changedSet = added.length || changed.length || cut.length || historyOnly.length || reordered.length || writtenNow.length || oldPackets.length || Object.keys(given).length || oldIndex.type !== 'list';
  const finalRevision = changedSet || !oldRevision ? revision : oldRevision;
  if (!changedSet && oldRevision) {
    return { ok: true, revision: oldRevision, added, changed, kept, refreshed: [], given: {}, cut: [], pendingCut, writtenNow: [], archivedPackets: [], warnings: check.warnings, unchanged: true };
  }

  if (!dryRun) {
    mkdirSync(workDir, { recursive: true });
    if (oldPackets.length) {
      const archive = join(workDir, 'archive', 'packets');
      mkdirSync(archive, { recursive: true });
      for (const f of oldPackets) renameSync(join(workDir, f), join(archive, f));
    }
    for (const w of writes) {
      mkdirSync(join(w.path, '..'), { recursive: true });
      if (w.removeFirst) mkdirSync(historyDir, { recursive: true });
      if (w.removeFirst && existsSync(w.removeFirst)) renameSync(w.removeFirst, join(historyDir, `work-${w.removeFirst.split(/[\\/]/).pop().replace(/\.md$/, '')}.r${oldRevision || 1}.md`));
      writeFileAtomic(w.path, w.text);
    }
    for (const c of cut) {
      mkdirSync(historyDir, { recursive: true });
      renameSync(join(workDir, c.file), join(historyDir, `work-${c.key}.r${oldRevision || 1}.md`));
    }
    const notes = readResearchNotes(dir);
    if (notes.length || existsSync(join(dir, 'research'))) {
      mkdirSync(join(dir, 'research'), { recursive: true });
      writeFileAtomic(join(dir, 'research', 'index.md'), renderResearchIndex(board, notes));
    }
    const entry = [
      `## Revision ${finalRevision} — ${at}`,
      '',
      ...added.map((k) => `- Added: \`${k}\`.`),
      ...changed.map((k) => `- Changed: \`${k}\`.`),
      ...refreshed.map((k) => `- Open, build not begun: \`${k}\` is rewritten, and its records are written again.`),
      ...Object.entries(given).map(([k, items]) => `- Started, given ${items.length} new decision(s) as steers: \`${k}\` (${items.map((i) => i.key).join(', ')}).`),
      ...cut.map((c) => `- Cut: \`${c.key}\` (moved to history/).`),
      ...pendingCut.map((k) => `- Pending cut: \`${k}\` is started; the person decides whether to remove the work.`),
      ...historyOnly.map((k) => `- Started, not rewritten: \`${k}\`; the regenerated text is in history/work-${k}.r${finalRevision}.md.`),
      ...reordered.map((k) => `- Started, moved in the order: \`${k}\` is now order ${(board.work ?? []).find((p) => p.key === k)?.order}.`),
      ...writtenNow.map((p) => `- Written in the session: \`${p.key}\` — ${(p['written-files'] ?? []).map((f) => `\`${f.path}\``).join(', ')}.`),
      ...(oldPackets.length ? [`- Old work packets moved to work/archive/packets/: ${oldPackets.map((f) => `\`${f}\``).join(', ')}.`] : []),
      '',
    ].join('\n');
    const changesPath = join(workDir, 'changes.md');
    if (!existsSync(changesPath)) writeFileAtomic(changesPath, '# List changes\n\nOne entry per revision of the list.\n\n');
    appendRecord(changesPath, entry);
    // A new list lands packet by packet; a list written before keeps its shape (single when it names none).
    const kept = oldIndex.type === 'list' ? oldIndex : { 'pr-shape': 'landed' };
    writeFileAtomic(indexPath, renderListIndex(board, { revision: finalRevision, generatedAt: at, files, states, kept }));
  }

  return { ok: true, revision: finalRevision, added, changed, kept, refreshed, given, reordered, cut: cut.map((c) => c.key), pendingCut, writtenNow: writtenNow.map((p) => p.key), archivedPackets: oldPackets, warnings: check.warnings };
}
