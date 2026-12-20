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
// One check can hold several red tests, and each may go to its own slice (`--red <test>`): the row
// then keeps one line for each test (`carried.tests`), and the same test carried again moves.
//
// A red is never carried back: the slice that takes it is open, and the slice that found the red
// does not depend on it. The place of a row in the roster says nothing of the order of the run.
//
// The same store holds owed passes (`kind: 'pass'`). A slice whose verify passed at its verified
// head V, and whose fix commits then joined other work (a merge), owes each of its slice checks
// once more on the merged code. The merge stage writes the owed passes (`step check --owe`) to the
// next slice, or to the packet review (`@review`) when no slice follows. The next slice runs each
// one (only the gap: a covered suite reuses its receipt, a tree with no code change since V is met
// by `--unchanged`), and its verify does not pass while one is owed; the packet review does not end
// while any is owed.
//
// It holds known reds too (`kind: 'known'`): a red test of a slice that is known (a flaky test, a
// red that is not the slice's) and named once with `step check --known <test> --reason <why>`. A
// run of a check of the slice whose only red tests are known reds meets the check, with the known
// reds named in its proof, so the run is not made again for them. A known red is never owed: the
// brief of each stage, the review and the status name it until `carried drop` takes it out.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { appendRecord, writeFileAtomic } from './atomic-write.mjs';
import { SLICE_CLOSED } from './enums.mjs';
import { agentFix, refuse } from './fix.mjs';

export const CARRIED_FILE = 'carried-reds.jsonl';
/** The target of an owed pass that no later slice takes: the packet review. */
export const REVIEW_TARGET = '@review';
/** An owed pass, not a red. */
export const isPass = (e) => e?.kind === 'pass';
/** A known red of a slice: never owed. */
export const isKnown = (e) => e?.kind === 'known';
const testKey = (t) => String(t ?? '').replace(/\s+/g, ' ').trim();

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

/** True when `slice` depends on `other`, directly or through other slices of the roster. */
function dependsOnSlice(roster, slice, other) {
  const deps = new Map(roster.map((s) => [s.slug, s.dependsOn ?? s['depends-on'] ?? []]));
  const seen = new Set();
  const next = [slice];
  while (next.length) {
    for (const d of deps.get(next.pop()) ?? []) {
      if (d === other) return true;
      if (!seen.has(d)) { seen.add(d); next.push(d); }
    }
  }
  return false;
}

/**
 * Refuse a carry that is not a carry forward to open work.
 *
 * @param {object} o
 * @param {{ slug: string, slice: string }} o.from the slice that found the red
 * @param {{ slug: string, slice: string }} o.to the slice that takes it
 * @param {{ slug: string, status: string, dependsOn?: string[] }[]} o.roster the roster of the workflow of `to`, in order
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
  if (same && dependsOnSlice(roster, from.slice, to.slice)) {
    throw redo(`step check: ${from.slice} depends on the slice ${to.slice}: a red is never carried back`, 'Fix the red here, or carry it to a later slice that has its own work in that code.');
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

/**
 * Write a red into the workflow of the slice that takes it. Returns the entry. `name` is the red
 * test (`<binary_id> <test>` when the check named it with --red), and `check` the name of the
 * slice check that found it, when that differs: the later slice clears the red by recording that
 * check met. `moves`: where the red was carried before, when the slice that found it carried it on
 * (the `moves` lines of moveCarriedInto).
 */
export function addCarried(dir, { name, check = null, command = null, from, to, reason, sha = null, log = null, moves = [] }, { now = nowIso() } = {}) {
  const entry = { at: now, name: String(name), ...(check && String(check) !== String(name) ? { check: String(check) } : {}), ...(command ? { command: String(command) } : {}), from: { ...from, ...(sha ? { sha } : {}), ...(log ? { log } : {}) }, to: to.slice, reason: String(reason).trim(), ...(moves?.length ? { moves } : {}) };
  appendRecord(join(dir, CARRIED_FILE), `${JSON.stringify(entry)}\n`);
  return entry;
}

/** The name of the owed pass of the check `check` of slice `slice`: it never meets a check of the slice that owes it. */
export const passName = (slice, check) => `${slice}: ${String(check).trim()}`;

/**
 * Write the owed passes of the slice checks of `from.slice`, verified at `from.sha`, to `to` (a
 * slice of the same workflow, or REVIEW_TARGET). A check already owed to the same target is not
 * written again. Returns the entries written.
 *
 * @param {string} dir the folder of the workflow
 * @param {object} o
 * @param {{ slug: string, slice: string, sha: string }} o.from the slice and its verified head
 * @param {string} o.to
 * @param {{ name: string, command: string | null }[]} o.checks the slice checks of `from.slice`
 * @param {string} o.reason
 * @param {string | null} [o.merge] the merge commit that joined the work
 */
export function addOwedPasses(dir, { from, to, checks, reason, merge = null }, { now = nowIso(), rows = null } = {}) {
  const owedNow = new Set(carriedInto(dir, to, rows ?? []).filter((e) => isPass(e) && e.state === 'owed').map((e) => e.name));
  const out = [];
  for (const c of checks) {
    const name = passName(from.slice, c.name);
    if (owedNow.has(name)) continue;
    // `after`: the count of check rows when it was owed. Only a row after it settles the pass, also
    // within the same second as the owe.
    const entry = { at: now, kind: 'pass', name, of: String(c.name).trim(), ...(c.command ? { command: String(c.command) } : {}), from: { slug: from.slug, slice: from.slice, sha: from.sha }, to, reason: String(reason).trim(), ...(merge ? { merge } : {}), ...(rows ? { after: rows.length } : {}) };
    appendRecord(join(dir, CARRIED_FILE), `${JSON.stringify(entry)}\n`);
    out.push(entry);
  }
  return out;
}

const oneLine = (c) => String(c ?? '').replace(/\s+/g, ' ').trim();
// A placeholder of a command in a plan, such as <commit> or <slice base>: the run fills it in.
const PLACEHOLDER = /<[^<>\s][^<>]*>/;

/** True when the command `run` is the command `owed`, with one argument in the place of each placeholder. */
export function sameOwedCommand(owed, run) {
  const [a, b] = [oneLine(owed), oneLine(run)];
  if (a === b) return true;
  if (!PLACEHOLDER.test(a)) return false;
  const parts = a.split(new RegExp(PLACEHOLDER.source, 'g')).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${parts.join('(?:"[^"]*"|\'[^\']*\'|[^\\s"\']+)')}$`).test(b);
}

/**
 * The command of an owed pass. A plan line can name a file in its first code span (`keys.json`),
 * which runs nothing: when the stored command is one word, the command of the run that last met the
 * check before it was owed stands for it.
 */
function owedCommandOf(e, rows) {
  if (!isPass(e) || !e.command || /\s/.test(oneLine(e.command))) return e.command ?? null;
  const at = Date.parse(e.at ?? '');
  const met = rows.filter((r, i) => r.slice === e.from?.slice && r.name === e.of && r.result === 'met' && r.proof?.command
    && (Number.isInteger(e.after) ? i < e.after : !(Date.parse(r.at ?? '') > at))).at(-1);
  return met?.proof.command ?? e.command;
}

/**
 * The reds and owed passes carried into a slice (or REVIEW_TARGET), each with its state: `owed`
 * until the slice records the same check (`check` of the entry, else its `name`) as met on a run
 * after the carry, then `cleared`. An owed pass is also settled by the slice it came from, when
 * that slice records the check (its own name `of`, or the pass name) met after it was owed: the
 * packet review settles a pass owed to it so. A run of another command meets no owed pass
 * (sameOwedCommand: a placeholder of the command takes any one argument).
 *
 * @param {string} dir the folder of the workflow of the slice
 * @param {string} slice
 * @param {object[]} rows the rows of slice-checks.jsonl of that workflow
 */
export function carriedInto(dir, slice, rows) {
  const all = readCarried(dir);
  // A red that the person dropped is no longer carried: a drop row after it takes it out.
  const droppedAfter = (e) => all.some((d) => d.dropped && d.name === e.name && d.to === e.to && String(d.at ?? '') >= String(e.at ?? ''));
  const meets = (e, r) => {
    if (!r.name) return false;
    if (!isPass(e)) return r.slice === slice && r.name === (e.check ?? e.name);
    const named = (r.slice === slice && r.name === e.name) || (r.slice === e.from?.slice && (r.name === e.name || r.name === e.of));
    return named && (!e.command || !r.proof?.command || sameOwedCommand(e.command, r.proof.command));
  };
  return all.filter((e) => e.to === slice && !isKnown(e) && !e.dropped && !droppedAfter(e)).map((stored) => {
    const command = owedCommandOf(stored, rows);
    const e = command && command !== stored.command ? { ...stored, command } : stored;
    const since = Date.parse(e.at ?? '');
    const runs = Number.isInteger(e.after) ? rows.filter((r, i) => i >= e.after && meets(e, r)) : rows.filter((r) => meets(e, r) && (!Number.isFinite(since) || Date.parse(r.at ?? '') >= since));
    const last = runs[runs.length - 1] ?? null;
    return { ...e, state: last && last.result === 'met' ? 'cleared' : 'owed', ...(last ? { last: { result: last.result, sha: last.sha ?? null, at: last.at } } : {}) };
  });
}

/** The live known reds of a slice, oldest first: one entry for each test. */
export function knownRedsOf(dir, slice) {
  const all = readCarried(dir);
  const seen = new Map();
  for (const e of all) {
    if (!isKnown(e) || e.to !== slice) continue;
    const dropped = all.some((d) => d.dropped && d.to === slice && testKey(d.name) === testKey(e.name) && String(d.at ?? '') >= String(e.at ?? ''));
    if (!dropped && !seen.has(testKey(e.name))) seen.set(testKey(e.name), e);
  }
  return [...seen.values()];
}

/**
 * Name a red test of `slice` as a known red, once: a test already known is not written again.
 * Returns the entry, or null when it was known.
 */
export function addKnownRed(dir, { name, check = null, from, slice, reason, sha = null, log = null }, { now = nowIso() } = {}) {
  if (!String(reason ?? '').trim()) throw redo('step check: --known needs --reason: why the red is known (a flaky test, a red that is not this slice\'s)', 'Run the command again with --reason "<why the red is known>".');
  if (knownRedsOf(dir, slice).some((e) => testKey(e.name) === testKey(name))) return null;
  const entry = { at: now, kind: 'known', name: testKey(name), ...(check ? { check: String(check) } : {}), from: { ...from, ...(sha ? { sha } : {}), ...(log ? { log } : {}) }, to: slice, reason: String(reason).trim() };
  appendRecord(join(dir, CARRIED_FILE), `${JSON.stringify(entry)}\n`);
  return entry;
}

/** The failed tests of a run that are not known reds of the slice. */
export const unknownReds = (failed, known) => failed.filter((t) => !known.some((e) => testKey(e.name) === testKey(t)));

/**
 * The step check that settles a carried entry owed by `to`: a pass owed to the review is recorded
 * on the slice it came from. `named`: the command names the slice (a gate of another stage).
 */
export function settleCommand(e, to, { named = false } = {}) {
  const review = isPass(e) && to === REVIEW_TARGET;
  const where = review || named ? ` ${review ? e.from?.slice : to}` : '';
  const name = review ? e.of ?? e.name : isPass(e) ? e.name : e.check ?? e.name;
  return `step check${where} --name "${name}"${e.command ? ` --run "${e.command}"` : ''}${isPass(e) ? ` (or --unchanged when no code changed since ${String(e.from?.sha ?? '').slice(0, 8)})` : ''}`;
}

/** The red tests that a row of a check carried out: `{ test, to, reason }`. A row with no list carried the check as a whole. */
export function carriedTests(row) {
  const c = row?.carried;
  if (!c?.to) return [];
  return Array.isArray(c.tests) && c.tests.length ? c.tests : [{ test: row.name, to: c.to, reason: c.reason }];
}

/** The row with each slice that took a red of it renamed by `rename`. */
export function retargetCarried(row, rename) {
  if (!row?.carried?.to) return row;
  const { tests } = row.carried;
  return { ...row, carried: { ...row.carried, to: rename(String(row.carried.to)), ...(Array.isArray(tests) ? { tests: tests.map((t) => ({ ...t, to: rename(String(t.to)) })) } : {}) } };
}

/** The reds that a slice carried out, from the rows of its checks: `{ name, to, reason, sha }`. */
export function carriedOutOf(rows, slice) {
  const last = new Map();
  for (const r of rows) if (r.slice === slice && r.name) last.set(r.name, r);
  return [...last.values()].flatMap((r) => carriedTests(r).map((t) => ({ name: t.test, to: t.to, reason: t.reason, sha: r.sha ?? null })));
}

/** The reds of a slice carried from its base (proved red at the base commit). */
export function carriedFromBase(rows, slice) {
  const last = new Map();
  for (const r of rows) if (r.slice === slice && r.name) last.set(r.name, r);
  return [...last.values()].filter((r) => r.result === 'not-met' && r.carried && r.carried.base).map((r) => ({ name: r.name, base: r.carried.base }));
}

/** One line of a red or an owed pass carried into a slice. */
export function carriedLine(e) {
  const from = `${e.from?.slug ?? '?'}:${e.from?.slice ?? '?'}`;
  if (isPass(e)) return `${e.name}: ${e.state} — owed pass of ${from}, verified at ${String(e.from?.sha ?? '?').slice(0, 8)} (${e.reason})${e.command ? `; run: ${e.command}` : ''}`;
  return `${e.name}${e.check ? ` (check "${e.check}")` : ''}: ${e.state} — carried from ${from} on ${String(e.at ?? '').slice(0, 10)} (${e.reason})${e.command ? `; run: ${e.command}` : ''}`;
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
    for (const e of carriedInto(dir, s, rows)) out.push(`- ${tag}${isPass(e) ? 'owed pass' : 'carried in'}: ${carriedLine(e)}`);
    for (const r of carriedOutOf(rows, s)) out.push(`- ${tag}carried out: ${r.name} to ${r.to} (${r.reason})`);
    for (const r of carriedFromBase(rows, s)) out.push(`- ${tag}red at the base: ${r.name} (red at ${String(r.base).slice(0, 8)})`);
    for (const e of knownRedsOf(dir, s)) out.push(`- ${tag}known red: ${e.name} (${e.reason}): a run whose only reds are known reds meets its check`);
  }
  return out;
}

/**
 * The test that a carried name names: `{ binary, test }` for a name of two words
 * (`<binary_id> <test>`, the form of a nextest list), else null: a check name of more words, or
 * with the brackets and commas of prose, is no test that a launcher can leave out.
 */
export function testOf(name) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  return words.length === 2 && !words.some((w) => /[(),]/.test(w)) ? { binary: words[0], test: words[1] } : null;
}

/**
 * The command that runs one carried red, so the slice that owes it can check it again cheaply.
 * A name of two words is `<binary_id> <test>` (the form of a nextest list); the template is
 * `carried-run` of .ai/sdlc-config.json, with {binary}, {test}, {filter} and {name}; with no
 * template, a cargo project runs `cargo nextest run -E '<filter>'`. Null when nothing fits.
 *
 * @param {string} name
 * @param {{ template?: string | null, cargo?: boolean }} [o]
 */
export function runOf(name, { template = null, cargo = false } = {}) {
  const { binary, test } = testOf(name) ?? { binary: null, test: null };
  const filter = binary ? `binary_id(=${binary}) & test(=${test})` : null;
  if (template) {
    if (!binary && /\{(binary|test|filter)\}/.test(template)) return null;
    return template.replaceAll('{binary}', binary ?? '').replaceAll('{test}', test ?? '').replaceAll('{filter}', filter ?? '').replaceAll('{name}', String(name).trim());
  }
  return cargo && filter ? `cargo nextest run -E '${filter}'` : null;
}

// ---- The old carried list of a project, and the reds that no open slice owns yet -------------
//
// A project that kept its carried reds in a text file (`.scratch/carried-reds.txt`, one red a
// line: `<test id>  # <why>`) moves them into wf with `carried import`. Each line goes to the open
// slice that it names (a slice name in its why, or the slice of a decision it names when the
// import is given the workflow of those decisions). A line that names no open slice is not placed
// by a guess: it waits in the unplaced list of the project, with its guesses, until the person
// places it (`carried place`) or drops it (`carried drop`). The project's launcher then reads the
// list from `carried list --names`, and the file is retired.

/** The old carried list of a project, where projects kept it. */
export const OLD_LIST = '.scratch/carried-reds.txt';
/** The reds that no open slice owns yet, in the records root of the project. */
export const UNPLACED_FILE = '_carried-unplaced.jsonl';

const SLICE_NAME = /\b[a-z0-9]+(?:-[a-z0-9]+)+\b/g;

/** The lines of an old carried list: `{ name, why, decisions, findings, names }`; comments and blanks are left out. */
export function parseCarriedList(text) {
  const out = [];
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const at = line.indexOf('#');
    const name = (at < 0 ? line : line.slice(0, at)).trim().replace(/\s+/g, ' ');
    const why = at < 0 ? '' : line.slice(at + 1).trim();
    if (!name) continue;
    out.push({ name, why, decisions: [...new Set(why.match(/\bD-\d+\b/g) ?? [])], findings: [...new Set(why.match(/\b[A-Z]{2,5}-\d+\b/g)?.filter((x) => !x.startsWith('D-')) ?? [])], names: [...new Set(why.match(SLICE_NAME) ?? [])] });
  }
  return out;
}

/**
 * Where each line of an old list goes.
 *
 * @param {object[]} lines parseCarriedList
 * @param {{ slug: string, dir: string, open: boolean, roster: { slug: string, status: string }[] }[]} workflows
 * @param {object} [o]
 * @param {{ slug: string, decisions: object[] } | null} [o.from] the workflow whose decision ids the lines name, with its live decisions
 * @param {Set<string>} [o.known] the names already carried or unplaced: a line of one is skipped
 * @returns {{ placed: object[], unplaced: object[], skipped: object[] }}
 */
export function planImport(lines, workflows, { from = null, known = new Set() } = {}) {
  const placed = [];
  const unplaced = [];
  const skipped = [];
  const openSlice = (w, s) => w.open && w.roster.some((r) => r.slug === s && !SLICE_CLOSED.has(r.status));
  const where = (s) => workflows.filter((w) => w.roster.some((r) => r.slug === s));
  for (const l of lines) {
    if (known.has(l.name)) { skipped.push({ ...l, why: l.why, reason: 'already in wf' }); continue; }
    const targets = new Map();
    const guesses = new Set();
    for (const s of l.names) {
      for (const w of where(s)) {
        if (openSlice(w, s)) targets.set(`${w.slug}:${s}`, { slug: w.slug, slice: s, by: `the slice named in its why (${s})` });
        else guesses.add(`${w.slug}:${s} (${w.roster.find((r) => r.slug === s)?.status ?? 'closed'})`);
      }
    }
    // A decision id names the slice where the red was found and carried from, in the workflow that
    // the import was given: the source of the red, never the slice that fixes it.
    let source = null;
    if (from) {
      for (const id of l.decisions) {
        const s = from.decisions.find((d) => d.id === id)?.scope?.slice;
        if (s) { source = { slug: from.slug, slice: s, by: id }; break; }
      }
    }
    const found = source ? { source } : {};
    if (targets.size === 1) placed.push({ ...l, ...found, to: [...targets.values()][0] });
    else unplaced.push({ ...l, ...found, guesses: targets.size > 1 ? [...targets.keys()].map((k) => `${k} (one of ${targets.size} open slices of that name)`) : [...guesses], ...(l.findings.length ? { note: `names ${l.findings.join(', ')}` } : {}) });
  }
  return { placed, unplaced, skipped };
}

/** The unplaced reds of a project: each red that is waiting, with its guesses. */
export function readUnplaced(root) {
  const file = join(root, UNPLACED_FILE);
  if (!existsSync(file)) return [];
  const rows = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { rows.push(JSON.parse(line)); } catch { /* a torn line is left out */ }
  }
  // The newest row of each name decides: a placed or dropped red is no longer waiting.
  const last = new Map();
  for (const r of rows) last.set(r.name, r);
  return [...last.values()].filter((r) => !r.placed && !r.dropped);
}

/** Add a red to the unplaced list, or close it there (`placed` or `dropped`). */
export function writeUnplaced(root, row, { now = nowIso() } = {}) {
  appendRecord(join(root, UNPLACED_FILE), `${JSON.stringify({ at: now, ...row })}\n`);
}

/** Every name carried into a workflow of the project, or waiting unplaced. */
export function knownNames(root, dirs) {
  const names = new Set(readUnplaced(root).map((r) => r.name));
  for (const d of dirs) for (const e of readCarried(d)) if (!e.dropped && !isPass(e)) names.add(e.name);
  return names;
}

/** Take a red out of a workflow that it was carried to. Returns the drop row. `movedTo`: the workflow that a slice move took it to. */
export function dropCarried(dir, { name, to, reason, movedTo = null }, { now = nowIso() } = {}) {
  const row = { at: now, name: String(name), to, dropped: String(reason).trim(), ...(movedTo ? { 'moved-to': String(movedTo) } : {}) };
  appendRecord(join(dir, CARRIED_FILE), `${JSON.stringify(row)}\n`);
  return row;
}

/**
 * The owed passes of `slice`, a slice that no verify will run now (dropped, skipped, merged into
 * another, or moved out of the workflow): each goes to the packet review of the workflow
 * (REVIEW_TARGET), with a `moves` line. A pass is never dropped. Returns the names.
 *
 * @param {object[]} rows the rows of slice-checks.jsonl of the workflow: a pass already met stays
 */
export function retargetPasses(dir, slice, { why, rows = null }, { now = nowIso() } = {}) {
  if (slice === REVIEW_TARGET) return [];
  const out = [];
  for (const { state, last: _l, after: _a, ...e } of carriedInto(dir, slice, rows ?? [])) {
    if (!isPass(e) || state !== 'owed') continue;
    appendRecord(join(dir, CARRIED_FILE), `${JSON.stringify({ ...e, at: now, to: REVIEW_TARGET, ...(rows ? { after: rows.length } : {}), moves: [...(e.moves ?? []), { at: now, from: slice, to: REVIEW_TARGET, why: String(why) }] })}\n`);
    dropCarried(dir, { name: e.name, to: slice, reason: `owed to the packet review: ${String(why)}` }, { now });
    out.push(e.name);
  }
  return out;
}

/**
 * Where the reds that `match` picks, carried to `place` ({ slug, slice }), live now: a slice move
 * takes them to the workflow it went to, which its drop rows name (`moved-to`). Follows the moves;
 * returns { slug, slice, dir, entries }, with no entries when none is live.
 *
 * @param {(slug: string) => string} dirOf the folder of a workflow
 */
export function carriedNow(dirOf, place, match, { hops = 8 } = {}) {
  let at = { ...place };
  for (let i = 0; i < hops; i++) {
    const dir = dirOf(at.slug);
    if (!dir || !existsSync(dir)) break;
    const entries = carriedInto(dir, at.slice, []).filter(match);
    if (entries.length) return { ...at, dir, entries };
    const went = readCarried(dir).filter((d) => d.dropped && d.to === at.slice && d['moved-to']).at(-1)?.['moved-to'];
    if (!went || went === at.slug) break;
    at = { slug: went, slice: at.slice };
  }
  return { ...at, dir: dirOf(at.slug), entries: [] };
}

/**
 * A slice moves to another workflow (slice move): the reds owed to it go with it. Each live red of
 * the store of `fromDir` carried to `slice` is written into the store of `toDir` with `moved-from`
 * and a `moves` line, and a drop row takes it out of the source. An owed pass stays in the source,
 * owed to its packet review (retargetPasses). Returns the names of the reds moved.
 */
export function moveCarriedInto(fromDir, toDir, slice, { from, to, why }, { now = nowIso(), rows = null } = {}) {
  retargetPasses(fromDir, slice, { why: `the slice ${slice} moved to ${to}`, rows }, { now });
  const moved = [];
  for (const { state: _s, last: _l, ...e } of carriedInto(fromDir, slice, [])) {
    if (isPass(e)) continue;
    appendRecord(join(toDir, CARRIED_FILE), `${JSON.stringify({ ...e, 'moved-from': from, moves: [...(e.moves ?? []), { at: now, from: `${from}/${slice}`, to: `${to}/${slice}`, why: String(why) }] })}\n`);
    dropCarried(fromDir, { name: e.name, to: slice, reason: `moved with the slice ${slice} to ${to}`, movedTo: to }, { now });
    moved.push(e.name);
  }
  return moved;
}

/**
 * A slice is split: each red owed to it goes to the part that `partOf(entry)` names, else it stays.
 * Returns `{ name, to, named }` for each owed red; `named`: a criterion of the part names it.
 */
export function divideCarried(dir, slice, partOf, { why, rows }, { now = nowIso() } = {}) {
  const out = [];
  for (const { state, last: _l, ...e } of carriedInto(dir, slice, rows)) {
    if (isPass(e) || state !== 'owed') continue;
    const part = partOf(e);
    out.push({ name: e.name, to: part ?? slice, named: part != null });
    if (part == null || part === slice) continue;
    dropCarried(dir, { name: e.name, to: slice, reason: `went to the part ${part}: ${why}` }, { now });
    appendRecord(join(dir, CARRIED_FILE), `${JSON.stringify({ ...e, to: part, moves: [...(e.moves ?? []), { at: now, from: slice, to: part, why: String(why) }] })}\n`);
  }
  return out;
}

/**
 * The reds that a moved slice carried to other slices name it by its new workflow: in each store of
 * `dirs`, an entry whose `from` is `<from>:<slice>` says `<to>:<slice>`. Returns the count changed.
 */
export function repointCarriedFrom(dirs, slice, { from, to }) {
  let n = 0;
  for (const dir of new Set(dirs)) {
    const file = join(dir, CARRIED_FILE);
    if (!existsSync(file)) continue;
    let changed = false;
    const lines = readFileSync(file, 'utf8').split('\n').map((line) => {
      if (!line.trim()) return line;
      let e;
      try { e = JSON.parse(line); } catch { return line; }
      if (e?.from?.slug !== from || e.from.slice !== slice) return line;
      changed = true;
      n += 1;
      return JSON.stringify({ ...e, from: { ...e.from, slug: to } });
    });
    if (changed) writeFileAtomic(file, lines.join('\n'));
  }
  return n;
}
