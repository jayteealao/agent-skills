// Reds that one slice carries to a later slice (`wf.mjs step check --carry-to`).
//
// The stage that finds a red fixes it. One exception: a later slice that has its own work in the
// code of the red may take it, and fixes it there. The slice that found the red records its check
// as not met with `--carry-to <slice>` (or `<slug>:<slice>` for a slice of another workflow) and
// the reason. wf then:
//
//   - keeps the row of the check with `carried.to`: the verify of this slice does not count it as
//     a check that is not met, and the fix-round limit does not count it;
//   - writes the red into `carried-reds.jsonl` of the workflow of the later slice, and a note to
//     that slice, so its stages read it;
//   - refuses a pass of the verify of the later slice until that slice records the same check as
//     met, on a run after the carry.
//
// A red is never carried back: the later slice is open, and in the same workflow it comes after
// this one in the roster.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appendRecord } from './atomic-write.mjs';
import { SLICE_CLOSED } from './enums.mjs';
import { agentFix, refuse } from './fix.mjs';

export const CARRIED_FILE = 'carried-reds.jsonl';

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const redo = (message, fix) => refuse(message, agentFix(fix));

/** The target of `--carry-to`: `<slice>` of this workflow, or `<slug>:<slice>` of another one. */
export function carryTarget(spec, slug) {
  const s = String(spec ?? '').trim();
  if (!s) throw redo('step check: --carry-to needs the slice that takes the red', 'Run the command again with --carry-to <slice>, or --carry-to <slug>:<slice> for a slice of another workflow.');
  const at = s.indexOf(':');
  const to = at < 0 ? { slug, slice: s } : { slug: s.slice(0, at).trim(), slice: s.slice(at + 1).trim() };
  if (!to.slug || !to.slice) throw redo(`step check: --carry-to ${s} names no slice`, 'Give --carry-to <slice>, or <slug>:<slice>.');
  return to;
}

/**
 * Refuse a carry that is not a carry forward to open work.
 *
 * @param {object} o
 * @param {{ slug: string, slice: string }} o.from the slice that found the red
 * @param {{ slug: string, slice: string }} o.to the slice that takes it
 * @param {{ slug: string, status: string }[]} o.roster the roster of the workflow of `to`, in order
 * @param {string} o.reason why the later slice fixes it: its own work in that code
 * @param {string} o.result the result of the check
 */
export function checkCarry({ from, to, roster, reason, result }) {
  if (result !== 'not-met') throw redo('step check: --carry-to is for a check that ran and is not met', 'Run the check through wf first (--run or --job). Carry it only when it is red.');
  if (!String(reason ?? '').trim()) throw redo('step check: --carry-to needs --reason: the work of the later slice in the code of this red', 'Run the command again with --reason "<what the later slice changes in that code>".');
  const same = to.slug === from.slug;
  if (same && to.slice === from.slice) throw redo('step check: a slice cannot carry a red to itself', 'Fix the red here, or name a later slice that has its own work in that code.');
  const at = roster.findIndex((s) => s.slug === to.slice);
  if (at < 0) throw redo(`step check: the workflow ${to.slug} has no slice ${to.slice}`, `Run step check again with --carry-to a slice of the roster of ${to.slug}.`);
  if (SLICE_CLOSED.has(roster[at].status)) throw redo(`step check: the slice ${to.slice} is ${roster[at].status}, so it takes no red`, 'Fix the red here. A red goes only to a later slice that is still open and has its own work in that code.');
  if (same && at < roster.findIndex((s) => s.slug === from.slice)) {
    throw redo(`step check: the slice ${to.slice} comes before ${from.slice}: a red is never carried back`, 'Fix the red here, or carry it to a later slice that has its own work in that code.');
  }
}

/** Every red carried into the workflow of `dir`, oldest first. */
export function readCarried(dir) {
  const file = join(dir, CARRIED_FILE);
  if (!existsSync(file)) return [];
  const out = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* a torn line is left out */ }
  }
  return out;
}

/** Write a red into the workflow of the slice that takes it. Returns the entry. */
export function addCarried(dir, { name, command = null, from, to, reason, sha = null, log = null }, { now = nowIso() } = {}) {
  const entry = { at: now, name: String(name), ...(command ? { command: String(command) } : {}), from: { ...from, ...(sha ? { sha } : {}), ...(log ? { log } : {}) }, to: to.slice, reason: String(reason).trim() };
  appendRecord(join(dir, CARRIED_FILE), `${JSON.stringify(entry)}\n`);
  return entry;
}

/**
 * The reds carried into a slice, each with its state: `owed` until the slice records the same
 * check as met on a run after the carry, then `cleared`.
 *
 * @param {string} dir the folder of the workflow of the slice
 * @param {string} slice
 * @param {object[]} rows the rows of slice-checks.jsonl of that workflow
 */
export function carriedInto(dir, slice, rows) {
  const mine = rows.filter((r) => r.slice === slice && r.name);
  return readCarried(dir).filter((e) => e.to === slice).map((e) => {
    const since = Date.parse(e.at ?? '');
    const runs = mine.filter((r) => r.name === e.name && (!Number.isFinite(since) || Date.parse(r.at ?? '') >= since));
    const last = runs[runs.length - 1] ?? null;
    return { ...e, state: last && last.result === 'met' ? 'cleared' : 'owed', ...(last ? { last: { result: last.result, sha: last.sha ?? null, at: last.at } } : {}) };
  });
}

/** The reds that a slice carried out, from the rows of its checks: `{ name, to, reason, sha }`. */
export function carriedOutOf(rows, slice) {
  const last = new Map();
  for (const r of rows) if (r.slice === slice && r.name) last.set(r.name, r);
  return [...last.values()].filter((r) => r.carried && r.carried.to).map((r) => ({ name: r.name, to: r.carried.to, reason: r.carried.reason, sha: r.sha ?? null }));
}

/** The reds of a slice carried from its base (proved red at the base commit). */
export function carriedFromBase(rows, slice) {
  const last = new Map();
  for (const r of rows) if (r.slice === slice && r.name) last.set(r.name, r);
  return [...last.values()].filter((r) => r.result === 'not-met' && r.carried && r.carried.base).map((r) => ({ name: r.name, base: r.carried.base }));
}

/** One line of a red carried into a slice. */
export function carriedLine(e) {
  const from = `${e.from?.slug ?? '?'}:${e.from?.slice ?? '?'}`;
  return `${e.name}: ${e.state} — carried from ${from} on ${String(e.at ?? '').slice(0, 10)} (${e.reason})${e.command ? `; run: ${e.command}` : ''}`;
}

/**
 * The carried reds of one slice, or of every slice of the workflow when `slice` is null, as lines
 * for a brief or a status: the reds carried in (owed or cleared), the reds carried out to a later
 * slice, and the reds carried from the base of the slice.
 */
export function carriedLines(dir, slice, rows) {
  const slices = slice ? [slice] : [...new Set([...rows.map((r) => r.slice), ...readCarried(dir).map((e) => e.to)].filter(Boolean))];
  const out = [];
  for (const s of slices) {
    const tag = slice ? '' : `${s}: `;
    for (const e of carriedInto(dir, s, rows)) out.push(`- ${tag}carried in: ${carriedLine(e)}`);
    for (const r of carriedOutOf(rows, s)) out.push(`- ${tag}carried out: ${r.name} to ${r.to} (${r.reason})`);
    for (const r of carriedFromBase(rows, s)) out.push(`- ${tag}red at the base: ${r.name} (red at ${String(r.base).slice(0, 8)})`);
  }
  return out;
}
