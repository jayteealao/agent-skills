// Shared measures: a figure that several slices move, with the band that it must stay in.
//
// A measure is the shape of a measure outcome of a contract (lib/orchestrate.mjs):
// `{ id, says, kind: 'measure', proof: { command, field? } }`, plus
//   band   [low, high]: the value that the command prints must lie in it, both ends included;
//          no band, and the exit code alone decides (a plain guard).
//   roles  the free labels of the sides that move the figure: [attack, defence, arbiter] for a
//          contest, [producer, consumer] for an API, [writer, reader] for a data format, or []
//          for a plain budget (bundle size, p95 latency).
//
// Two stores, one shape: a list keeps its measures in <source>/work/measures.json, and they bind
// every packet whose slices affect them; one workflow keeps its own in <wf-dir>/measures.json. A
// packet workflow sees its own and its list's (the list through `origin-packet`). Only a change
// set writes a store (lib/change-set.mjs): measure-add, measure-edit, measure-end.
//
// A slice names what it moves in `affects: [{ measure, role }]` on its roster entry (the slice
// record holds a copy). Each live measure that a slice affects is a slice check of that slice,
// named `measure:<id>` (lib/slice-checks.mjs sliceCheckState): the verify does not pass while the
// figure is not recorded inside its band on the code of the slice.
//
// The band judgement: the value is the number after `<field>:` or `<field>=` when the proof names
// a field (barCheck of lib/orchestrate.mjs reads it), else the last number that the command
// prints. Met = exit code 0 and low <= value <= high. The judgement is made again on each read,
// against the band as it is now, so a band that changed after the run counts.
//
// The pairing check: a measure that declares roles, with the open slices of one role in packet N
// and another role only in later packets, is a split pair; a split pair whose measure has no band
// is unguarded too. Each warning carries its fix as a ready change set.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { writeFileAtomic } from './atomic-write.mjs';
import { barCheck, normalizeOutcome, shapeErrors } from './orchestrate.mjs';
import { listPackets, packetOfWorkflow } from './packet-scope.mjs';
import { frontmatterOfDoc } from './records.mjs';
import { isOpen, rosterEntries } from './roster.mjs';

export const MEASURES_FILE = 'measures.json';
/** The name of the slice check of a measure. */
export const CHECK_PREFIX = 'measure:';
const ID_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CLOSED = new Set(['done', 'dropped']);

const str = (v) => String(v ?? '').trim();
const list = (v) => (Array.isArray(v) ? v : []);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export const isLiveMeasure = (m) => m && m.state !== 'ended';
export const checkName = (id) => `${CHECK_PREFIX}${id}`;
export const measureOfCheck = (name) => (String(name ?? '').startsWith(CHECK_PREFIX) ? String(name).slice(CHECK_PREFIX.length) : null);

// ---------------------------------------------------------------- the shape

/** The errors of one measure; [] when it is well-formed. The says and the proof are checked as an outcome's (shapeErrors). */
export function measureErrors(m) {
  const id = str(m?.id);
  const errors = [];
  if (!ID_RE.test(id)) errors.push(`${id || '(no id)'}: a measure id is lower-case words joined by -`);
  errors.push(...shapeErrors({ ...m, id, kind: 'measure' }, { judged: true }));
  if (m?.band != null) {
    const b = m.band;
    if (!Array.isArray(b) || b.length !== 2 || !b.every(isNum)) errors.push(`${id}: band is [low, high], two numbers`);
    else if (b[0] > b[1]) errors.push(`${id}: the band [${b[0]}, ${b[1]}] has its low end above its high end`);
  }
  if (m?.roles != null) {
    const r = m.roles;
    if (!Array.isArray(r) || !r.every((x) => ID_RE.test(str(x)))) errors.push(`${id}: roles is a list of labels, lower-case words joined by - (or [] for a plain budget)`);
    else if (new Set(r).size !== r.length) errors.push(`${id}: roles names a role twice`);
  }
  return errors;
}

/** One measure in its stored shape. */
export function normalizeMeasure(m, extra = {}) {
  const { id, says, kind, proof } = normalizeOutcome({ ...m, kind: 'measure' });
  return {
    id, says, kind, proof, ...(Array.isArray(m.band) ? { band: m.band.map(Number) } : {}), roles: list(m.roles).map(str),
    state: m.state === 'ended' ? 'ended' : 'live', ...extra,
  };
}

/** One line of a measure: its id, band and roles. */
export const measureLine = (m) => `${m.id} ${m.band ? `[${m.band[0]}, ${m.band[1]}]` : 'no band'}${list(m.roles).length ? ` roles ${m.roles.join('/')}` : ''}${isLiveMeasure(m) ? '' : ' (ended)'}`;

// ---------------------------------------------------------------- the stores

/** The store file of a workflow (`<dir>/measures.json`), or of the list of a source (`<dir>/work/measures.json`). */
export const storeFile = (dir, { list: ofList = false } = {}) => join(dir, ...(ofList ? ['work'] : []), MEASURES_FILE);

/** The measures of a store file, ended ones included. */
export function readStore(file) {
  try {
    const s = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(s?.measures) ? s.measures : [];
  } catch { return []; }
}

function writeStore(file, measures) {
  writeFileAtomic(file, `${JSON.stringify({ schema: 'sdlc/v1', type: 'measures', measures }, null, 2)}\n`);
}

/** Add a measure to a store; throws when it is malformed or its id is taken. */
export function addMeasure(file, m, extra = {}) {
  const errors = measureErrors(m);
  if (errors.length) throw new Error(errors.join('; '));
  const all = readStore(file);
  if (all.some((x) => x.id === str(m.id))) throw new Error(`the store has a measure ${m.id} already: change it with measure-edit`);
  const made = normalizeMeasure(m, extra);
  writeStore(file, [...all, made]);
  return made;
}

/** The fields that measure-edit changes. A null band removes the band. */
export const EDIT_FIELDS = Object.freeze(['says', 'proof', 'band', 'roles']);

/** Change fields of a live measure of a store; the result is checked as a new one is. */
export function editMeasure(file, id, set, extra = {}) {
  const all = readStore(file);
  const at = all.findIndex((x) => x.id === id && isLiveMeasure(x));
  if (at < 0) throw new Error(`the store has no live measure ${id}`);
  const bad = Object.keys(set ?? {}).filter((k) => !EDIT_FIELDS.includes(k));
  if (bad.length) throw new Error(`${bad.join(', ')} cannot change; a measure-edit changes ${EDIT_FIELDS.join(', ')}`);
  const next = { ...all[at], ...set };
  if (set.band === null) delete next.band;
  const errors = measureErrors(next);
  if (errors.length) throw new Error(errors.join('; '));
  const made = { ...all[at], ...normalizeMeasure(next), ...extra };
  if (set.band === null) delete made.band;
  writeStore(file, all.map((x, i) => (i === at ? made : x)));
  return made;
}

/** End a live measure: it stays in the store, and guards nothing more. */
export function endMeasure(file, id, extra = {}) {
  const all = readStore(file);
  const at = all.findIndex((x) => x.id === id && isLiveMeasure(x));
  if (at < 0) throw new Error(`the store has no live measure ${id}`);
  const made = { ...all[at], state: 'ended', ...extra };
  writeStore(file, all.map((x, i) => (i === at ? made : x)));
  return made;
}

/** The list of a workflow: `{ source, sourceDir }`, or null for a workflow that no list opened. */
function listOf(dir) {
  try { return packetOfWorkflow(dir); } catch { return null; }
}

/**
 * The measures that a workflow sees: its own, then its list's (a packet of a list), each with
 * `store` ('workflow' | 'list'). A measure of its own hides one of the list with the same id.
 */
export function measuresOf(dir, { all = false } = {}) {
  const own = readStore(storeFile(dir)).map((m) => ({ ...m, store: 'workflow' }));
  const pk = listOf(dir);
  const fromList = pk ? readStore(storeFile(pk.sourceDir, { list: true })).map((m) => ({ ...m, store: 'list', list: pk.source })) : [];
  const out = [...own, ...fromList.filter((l) => !own.some((o) => o.id === l.id))];
  return all ? out : out.filter(isLiveMeasure);
}

// ---------------------------------------------------------------- the effect map

/** The effect map of a value: `[{ measure, role? }]`; a text `measure` or `measure:role` is one entry. */
export function normalizeAffects(v) {
  const raw = Array.isArray(v) ? v : v == null || v === '' ? [] : String(v).split(',');
  return raw.map((a) => {
    if (a && typeof a === 'object') return { measure: str(a.measure), ...(str(a.role) ? { role: str(a.role) } : {}) };
    const [measure, role] = String(a).split(':').map(str);
    return { measure, ...(role ? { role } : {}) };
  }).filter((a) => a.measure);
}

/** The effect map of a slice: its roster entry, else its slice record. */
export function affectsOf(dir, slice, entries = rosterEntries(dir)) {
  const e = (entries ?? []).find((x) => x.slug === slice);
  return normalizeAffects(e?.affects ?? frontmatterOfDoc(dir, `03-slice-${slice}.md`)?.affects);
}

/** The problems of an effect map against the measures a workflow sees: an unknown measure, a role that the measure does not declare. */
export function affectsErrors(affects, measures) {
  const out = [];
  for (const a of normalizeAffects(affects)) {
    const m = measures.find((x) => x.id === a.measure);
    if (!m) { out.push(`${a.measure} is no measure of the store (${measures.filter(isLiveMeasure).map((x) => x.id).join(', ') || 'none'}): add it with measure-add first`); continue; }
    if (!isLiveMeasure(m)) continue;
    const roles = list(m.roles);
    if (a.role && !roles.includes(a.role)) out.push(`${a.measure} declares ${roles.length ? `the roles ${roles.join(', ')}` : 'no role'}, not ${a.role}`);
    if (!a.role && roles.length) out.push(`${a.measure} declares the roles ${roles.join(', ')}: name the role of the slice`);
  }
  return out;
}

/** The problems of the effect maps of the open slices of a workflow, each naming its slice. */
export function workflowAffectsErrors(dir, label) {
  const entries = rosterEntries(dir);
  if (!entries) return [];
  const measures = measuresOf(dir, { all: true });
  return entries.filter(isOpen).flatMap((e) => affectsErrors(affectsOf(dir, e.slug, entries), measures).map((p) => `${label}: the slice ${e.slug} affects ${p}`));
}

/** The slice checks of the live measures that a slice affects: `[{ name, command, optional, measure }]`. */
export function measureChecks(dir, slice) {
  const affects = affectsOf(dir, slice);
  if (!affects.length) return [];
  const measures = measuresOf(dir);
  const out = [];
  for (const id of [...new Set(affects.map((a) => a.measure))]) {
    const m = measures.find((x) => x.id === id);
    if (m) out.push({ name: checkName(id), command: str(m.proof?.command) || null, optional: false, measure: m });
  }
  return out;
}

/** The measure of a check name of a slice (`measure:<id>` that it affects), or null. */
export function measureOfSliceCheck(dir, slice, name) {
  const id = measureOfCheck(name);
  return id ? measureChecks(dir, slice).find((c) => c.measure.id === id)?.measure ?? null : null;
}

// ---------------------------------------------------------------- the band judgement

/** The value of a measure in the output of its command: the number after `<field>:` (or `=`), else the last number. */
export function valueOf(text, field = null) {
  if (str(field)) {
    const r = barCheck(text, field, '>= 0');
    return r.pass === null ? null : r.value;
  }
  const all = String(text ?? '').match(/-?\d+(?:\.\d+)?/g);
  return all ? Number(all.at(-1)) : null;
}

export const inBand = (v, band) => isNum(v) && Array.isArray(band) && v >= band[0] && v <= band[1];

/**
 * Judge one run of the command of a measure: `{ met, value, why }`. With a band, met is exit 0
 * and the value inside the band; with none, exit 0.
 */
export function judgeMeasure(m, { exit, text }) {
  const value = valueOf(text, m?.proof?.field);
  if (!Array.isArray(m?.band)) return { met: exit === 0, value, why: exit === 0 ? null : `the command exited ${exit}` };
  if (exit !== 0) return { met: false, value, why: `the command exited ${exit}` };
  if (value == null) return { met: false, value, why: `the output has no value${str(m.proof?.field) ? ` of ${m.proof.field}` : ''}: print it ${str(m.proof?.field) ? `as ${m.proof.field}: <n>` : 'as the last number of the output'}` };
  return inBand(value, m.band) ? { met: true, value, why: null } : { met: false, value, why: `${value} is outside the band [${m.band[0]}, ${m.band[1]}]` };
}

/** A recorded row of a measure check, judged again against the band as it is now. */
export function rejudgeRow(row, m) {
  if (row.result === 'not-run' || !Array.isArray(m?.band)) return row;
  const v = row.proof?.value;
  if (row.proof?.exit === 0 && inBand(v, m.band)) return row;
  return { ...row, result: 'not-met', note: v == null ? 'no value of the measure is recorded' : `${v} is outside the band [${m.band[0]}, ${m.band[1]}]` };
}

// ---------------------------------------------------------------- ownership and pairing

/** The ids of the live measures that the open slices of a workflow affect: the measures it owns. */
export function ownedBy(dir) {
  const entries = rosterEntries(dir);
  if (!entries) return [];
  const live = new Set(measuresOf(dir).map((m) => m.id));
  return [...new Set(entries.filter(isOpen).flatMap((e) => affectsOf(dir, e.slug, entries).map((a) => a.measure)))].filter((id) => live.has(id)).sort();
}

/** The packets of a list that are not done, in order, each with its open slices and their effect maps. */
function packetSlices(sourceDir) {
  const top = dirname(sourceDir);
  return listPackets(sourceDir).filter((p) => !CLOSED.has(p.state)).map((p) => {
    const dir = join(top, p.slug);
    const entries = existsSync(dir) ? rosterEntries(dir) ?? [] : [];
    return { key: p.key, slug: p.slug, order: p.order, dir, slices: entries.filter(isOpen).map((e) => ({ slug: e.slug, affects: affectsOf(dir, e.slug, entries) })) };
  });
}

/** Per packet of a list that is not done, the measures it owns: `[{ key, slug, owns }]`. */
export function listOwnership(sourceDir) {
  return packetSlices(sourceDir).map((p) => ({ key: p.key, slug: p.slug, owns: existsSync(p.dir) ? ownedBy(p.dir) : [] }));
}

/**
 * The pairing warnings of a list: `[{ kind: 'split-pair' | 'unguarded-pair', measure, packet,
 * later, text, fix }]`. A measure with roles whose open slices of one role are in packet N (the
 * first packet that has any of its slices) and of another role only in later packets is a split
 * pair; its fix moves those slices into N. A split pair of a measure with no band is unguarded
 * too; its fix gives the measure a band (the agent fills the two ends). A measure with no roles
 * has no pair.
 */
export function pairWarnings(sourceDir) {
  const measures = readStore(storeFile(sourceDir, { list: true })).filter(isLiveMeasure).filter((m) => list(m.roles).length);
  if (!measures.length) return [];
  const packets = packetSlices(sourceDir);
  const out = [];
  for (const m of measures) {
    // role -> [{ packet, slices }], in packet order
    const byRole = new Map();
    for (const p of packets) {
      for (const s of p.slices) {
        for (const a of s.affects.filter((x) => x.measure === m.id && x.role)) {
          if (!byRole.has(a.role)) byRole.set(a.role, []);
          const rows = byRole.get(a.role);
          const row = rows.find((r) => r.packet.key === p.key) ?? (rows.push({ packet: p, slices: [] }), rows.at(-1));
          if (!row.slices.includes(s.slug)) row.slices.push(s.slug);
        }
      }
    }
    if (byRole.size < 2) continue;
    const first = packets.find((p) => [...byRole.values()].some((rows) => rows.some((r) => r.packet.key === p.key)));
    const here = [...byRole].filter(([, rows]) => rows.some((r) => r.packet.key === first.key)).map(([role]) => role);
    const away = [...byRole].filter(([, rows]) => !rows.some((r) => r.packet.key === first.key));
    if (!away.length) continue;
    let unguarded = false;
    for (const [role, rows] of away) {
      const later = rows[0];
      const moves = rows.flatMap((r) => r.slices.map((slice) => ({ kind: 'slice-move', slice, from: r.packet.key, to: first.key, why: `the ${role} side of ${m.id} moves with its ${here.join('/')} side` })));
      out.push({
        kind: 'split-pair', measure: m.id, packet: first.key, later: later.packet.key, role,
        text: `split pair: ${m.id} has its ${here.join('/')} side in ${first.key} and its ${role} side only in the later ${rows.map((r) => r.packet.key).join(', ')} (${rows.flatMap((r) => r.slices).join(', ')}): each slice passes on its own while the shared figure moves`,
        fix: { why: `the sides of ${m.id} move together in ${first.key}`, changes: moves },
      });
      if (!Array.isArray(m.band) && !unguarded) {
        unguarded = true;
        out.push({
          kind: 'unguarded-pair', measure: m.id, packet: first.key, later: later.packet.key, role,
          text: `unguarded pair: ${m.id} is split between ${first.key} and ${later.packet.key} and has no band, so no verify holds the shared figure: give it a band`,
          fix: { why: `${m.id} gets the band that each slice that affects it must keep`, changes: [{ kind: 'measure-edit', measure: m.id, set: { band: ['<low>', '<high>'] }, why: 'fill in the two ends of the band' }] },
        });
      }
    }
  }
  return out;
}

/** The pairing warnings of the list of a packet workflow that name this packet; [] for a workflow of no list. */
export function packetPairWarnings(dir) {
  const pk = listOf(dir);
  if (!pk) return [];
  return pairWarnings(pk.sourceDir).filter((w) => w.packet === pk.key || w.later === pk.key);
}
