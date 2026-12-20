// The results of the slice checks of an implement (`wf.mjs step check`), and the gate that reads
// them at the end of the stage.
//
// A slice check is a test set, a guard set, a measured run or a device check that the plan names
// under `## Slice Checks`. The implement stage records each one with the commit that it ran on.
// The stage is done only when each required check ran on the code that the slice ends with:
//
//   met       the check passed
//   not-met   the check ran and did not pass: the stage may end, and verify must rule on it
//   not-run   the check did not run: a required check that did not run blocks the end
//
// A check whose commit is older than a code change is stale: it counts as not run. A check that
// is not met because of an earlier slice ("carried") needs the proof: the same check red at the
// base commit of the slice. A red that a later slice takes ("carried to", lib/carried-reds.mjs)
// is not met here and owed there: the verify of this slice does not count it.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { agentFix, refuse } from './fix.mjs';
import { appendRecord } from './atomic-write.mjs';
import { CHECK_RUN_MINUTES } from './enums.mjs';
import { carriedTests } from './carried-reds.mjs';
import { measureChecks, measureOfCheck, rejudgeRow } from './measures.mjs';

export const CHECKS_FILE = 'slice-checks.jsonl';
export const RESULTS = ['met', 'not-met', 'not-run'];
/** The heading of the plan that names the slice checks. */
export const CHECKS_HEADING = /^##\s+Slice Checks\s*$/im;

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const git = (root, args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', windowsHide: true });
const redo = (message, fix, command = null) => refuse(message, agentFix(fix, command));

/** A file whose change does not make a check stale: prose, and the records of the workflow. */
export const isProse = (file) => /\.(md|mdx|txt|rst)$/i.test(file) || /^(\.ai|docs)\//.test(String(file).replace(/\\/g, '/'));

/** The text under the `## Slice Checks` heading of a plan, or null when the plan has none. */
export function checksSection(planBody) {
  const m = CHECKS_HEADING.exec(String(planBody ?? ''));
  if (!m) return null;
  const rest = String(planBody).slice(m.index + m[0].length);
  const next = /^##\s+\S/m.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
}

// A filter on a test command: a test path, a name filter, a package, or the changed files of wf.
const FILTER = /(?:^|\s)(?:-t|-p|-E|-k|--tests|--package|--filter|--grep|--test-name-pattern|--testNamePattern)(?:[\s=]|$)|\$\{?SDLC_(?:CHANGED_FILES|BASE)\b|\s--\s+\S|\s\S+\.(?:test|spec)\.[cm]?[jt]sx?\b|\s\S*tests?\/\S+|profile affected/;

/**
 * The checks of the `## Slice Checks` section whose command is a bare suite command of the test
 * profile, with no filter: a slice check runs the tests of the slice, never a whole suite.
 * Returns one problem text per such line.
 */
export function bareSuiteChecks(planBody, profile) {
  const section = checksSection(planBody);
  if (!section || !profile) return [];
  const norm = (c) => String(c ?? '').replace(/\s+/g, ' ').trim();
  const suites = Object.entries(profile).filter(([k, v]) => k !== 'budget' && v && typeof v === 'object' && v.command).map(([k, v]) => [k, norm(v.command)]);
  const out = [];
  for (const line of section.split(/\r?\n/)) {
    if (!/^\s*(?:[-*]|\d+\.)\s+\S/.test(line)) continue;
    for (const m of line.matchAll(/`([^`]+)`/g)) {
      const cmd = norm(m[1]);
      const hit = suites.find(([, c]) => cmd === c || (cmd.startsWith(`${c} `) && !FILTER.test(cmd.slice(c.length))));
      if (hit && !FILTER.test(cmd)) out.push(`the slice check "${line.trim().slice(0, 80)}" runs the whole ${hit[0]} suite (\`${cmd}\`). A slice check runs the tests of the slice: give the command a filter (a test path, -p <crate>, --tests <class>), or use the command that profile affected prints`);
    }
  }
  return out;
}

// A top-level list item of the section, and the text after its marker.
const ITEM = /^(?:[-*]|\d+\.)\s+(.*\S)/;
// A check is a list item that names its command in a code span; a bullet with no command is prose.
const COMMAND = /`([^`]+)`/;
// The name of a measure check at the start of an item: the colon in it does not end the name.
const MEASURE_NAME = /^measure:[a-z0-9]+(?:-[a-z0-9]+)*/;

/** The number of checks that the section lists: its top-level list items that carry a command. */
export const countChecks = (section) => planChecks(section).length;

/** The top-level list items of the section that name no command: prose, not checks. */
export function proseItems(section) {
  const out = [];
  for (const line of String(section ?? '').split(/\r?\n/)) {
    const m = ITEM.exec(line);
    if (m && !COMMAND.test(m[1])) out.push(m[1]);
  }
  return out;
}

/** The warnings of a plan body: each bullet of `## Slice Checks` that names no command is not a check. */
export function proseCheckWarnings(planBody) {
  return proseItems(checksSection(planBody)).map((t) => `the slice check "${t.slice(0, 80)}" names no command, so it is not a check: write it as "- <name>: \`<command>\`", or move the prose out of ## Slice Checks`);
}

/**
 * The checks that the section lists, one per top-level item that carries a command:
 * `{ name, command, optional }`. The name is the text before the first colon or command; the
 * command is the first code span; a check is optional only when its own line says so. A bullet
 * with no command is prose, not a check. The name of a measure keeps its id (`measure:<id>`). A
 * name that an earlier line has gets a number, `tick cost (2)`, and `base`, so each line of the
 * plan takes its own result.
 */
export function planChecks(section) {
  const out = [];
  for (const line of String(section ?? '').split(/\r?\n/)) {
    const m = ITEM.exec(line);
    if (!m) continue;
    const text = m[1];
    const command = COMMAND.exec(text)?.[1] ?? null;
    if (!command) continue;
    const name = MEASURE_NAME.exec(text)?.[0] ?? (text.split(/[:`]/)[0].replace(/\(optional\)/i, '').trim() || command || text);
    const same = out.filter((c) => (c.base ?? c.name) === name).length;
    out.push({ name: same ? `${name} (${same + 1})` : name, command, optional: /\boptional\b/i.test(text), ...(same ? { base: name } : {}) });
  }
  return out;
}

const normName = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * The checks that a slice must record: those of its plan, and each live shared measure that it
 * affects (`{ name, command, optional, measure? }`). A measure that the plan lists too is one
 * check: the store gives its command, and the line of the plan may make it optional.
 */
export function requiredChecks(dir, slice, planBody) {
  const listed = planChecks(checksSection(planBody));
  const measured = measureChecks(dir, slice).map((c) => ({ ...c, optional: listed.find((p) => p.name === c.name)?.optional ?? c.optional }));
  return [...listed.filter((p) => !measured.some((c) => c.name === (p.base ?? p.name))), ...measured];
}

/** The plan check that a recorded check is a result of: same name, one name inside the other, or the same command. */
function planCheckOf(row, plan, taken) {
  const n = normName(row.name);
  const fits = (p) => {
    const q = normName(p.base ?? p.name);
    return (n && q && (n === q || q.includes(n) || n.includes(q))) || (p.command && row.proof?.command === p.command);
  };
  return plan.find((p) => !taken.has(p) && normName(p.name) === n) ?? plan.find((p) => !taken.has(p) && fits(p)) ?? null;
}

/** The rows of the file, oldest first. */
export function readChecks(dir) {
  const file = join(dir, CHECKS_FILE);
  if (!existsSync(file)) return [];
  const out = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { out.push(JSON.parse(line)); } catch { /* a torn line is left out */ }
  }
  return out;
}

/** The newest row of each check of a slice. */
export function checksOf(dir, slice) {
  const last = new Map();
  for (const r of readChecks(dir)) if (r.slice === slice && r.name) last.set(r.name, r);
  return [...last.values()];
}

/**
 * Record the result of one check.
 *
 * @param {string} dir the folder of the workflow
 * @param {object} c `{ slice, name, result, sha, required, note, carriedFrom, proof, base, baseRed, carryTo, carryReason, owes }`
 *   `owes`: the slice whose owed pass this run settles (lib/carried-reds.mjs).
 *   `baseRed`: the base job is judged red although it exited 0 (a measure out of its band).
 *   `carryTo`: the later slice that takes this red, as `<slice>` or `<slug>:<slice>` (checked by the caller).
 *   `carryTests`: the red tests of the check that slices took, `[{ test, to, reason }]`, when it is more than the check as a whole.
 *   `proof`: `{ by: 'job' | 'run' | 'receipt' | 'unchanged', id, exit, log, command, since }`, the run that wf saw. A check is `met` only with one.
 * @param {object} [o]
 * @param {(sha: string) => string | null} [o.resolve] the full commit of a name, or null
 * @param {(base: string, head: string) => boolean} [o.isAncestor]
 * @param {(path: string) => boolean} [o.exists]
 */
export function addCheck(dir, c, { now = nowIso(), resolve = () => null, isAncestor = () => true, exists = existsSync } = {}) {
  const name = String(c.name ?? '').trim();
  if (!c.slice) throw redo('step check: <slice> is required', 'Run the command again with the slice.');
  if (!name) throw redo('step check: --name is required', 'Run the command again with --name, the name of the check as the plan gives it.');
  if (!RESULTS.includes(c.result)) throw redo(`step check: --result must be one of ${RESULTS.join(', ')}`, 'Run the command again with one of those results.');
  const envFault = c.envFault == null ? null : String(c.envFault).trim();
  if (c.envFault != null && !envFault) throw redo('step check: --env-fault needs the reason', 'Run the command again with --env-fault "<what failed in the environment>", such as "the emulator did not boot".');
  if (envFault && c.result !== 'not-run') throw redo('step check: --env-fault records a check that did not run', 'Give --env-fault alone, with no --run, --job or --result: the check is recorded as not run.');
  if (c.result === 'met' && c.proof?.band && !(c.proof.value >= c.proof.band[0] && c.proof.value <= c.proof.band[1])) throw redo('step check: a measure is met only inside its band', 'Record the run as wf judges it: step check --name measure:<id> --run "<its command>".');
  // A run whose only red tests are known reds of the slice (lib/carried-reds.mjs) meets it too, with them named.
  const knownOnly = Array.isArray(c.proof?.known) && c.proof.known.length > 0 && !c.proof.band;
  if (c.result === 'met' && !(c.proof && (c.proof.exit === 0 || knownOnly))) {
    throw redo('step check: a check is met by its exit code, not by your word', `Run the check through wf, so that wf sees its exit code: step check --name "<the check>" --run "<the command>" for a command under ${CHECK_RUN_MINUTES} minutes, or start it with talk job and give step check --job <the id> when it ended.`);
  }
  let sha = null;
  if (c.result !== 'not-run') {
    sha = c.sha ? resolve(c.sha) : null;
    if (!sha) throw redo('step check: --sha <the commit that the check ran on> is required for a check that ran', 'Run the command again with --sha HEAD when the check ran on the code as it is now, else with the commit that it ran on.');
  }
  let carried = null;
  if (c.carriedFrom) {
    if (c.result !== 'not-met') throw redo('step check: --carried-from is for a check that is not met', 'Leave --carried-from out, or record the check as not-met.');
    const base = resolve(c.carriedFrom);
    if (!base || !isAncestor(base, sha)) throw redo(`step check: ${c.carriedFrom} is not a commit before ${sha.slice(0, 8)}`, 'Give --carried-from the base commit of the slice: the commit before its first step.');
    // The proof is a job of this run that ran the same check on the base commit and failed there.
    const b = c.base;
    // A measure is red at the base also when its command exits 0 with a value out of its band (`baseRed`).
    if (!b || b.head !== base || b.exit == null || (b.exit === 0 && !c.baseRed)) throw redo('step check: a red that is carried from an earlier slice needs --base-job, a job that ran the same check at the base commit and failed there', 'Make a scratch worktree at the base commit, start the check there with talk job --cwd <that worktree>, wait for its end, and run the command again with --base-job <its id>. With no such run, the red belongs to this slice: fix it.');
    carried = { base, job: b.id, log: b.log ?? null };
  }
  if (c.carryTo) {
    if (carried) throw redo('step check: give --carried-from or --carry-to, not both', 'A red of an earlier slice is --carried-from; a red that a later slice takes is --carry-to.');
    if (c.result !== 'not-met') throw redo('step check: --carry-to is for a check that ran and is not met', 'Run the check through wf first (--run or --job). Carry it only when it is red.');
    carried = { to: String(c.carryTo), reason: String(c.carryReason ?? '').trim(), ...(c.carryTests?.length ? { tests: c.carryTests } : {}) };
  }
  const row = {
    at: now, slice: c.slice, name, result: c.result, required: c.required !== false,
    ...(sha ? { sha } : {}), ...(c.owes ? { owes: String(c.owes) } : {}), ...(c.note ? { note: String(c.note) } : {}), ...(envFault ? { envFault } : {}), ...(carried ? { carried } : {}),
    ...(c.proof ? { proof: { by: c.proof.by, ...(c.proof.id ? { id: c.proof.id } : {}), exit: c.proof.exit, ...(c.proof.log ? { log: c.proof.log } : {}), ...(c.proof.command ? { command: c.proof.command } : {}), ...(c.proof.shell ? { shell: c.proof.shell } : {}), ...(c.proof.notFound ? { notFound: c.proof.notFound } : {}), ...(c.proof.value != null ? { value: c.proof.value } : {}), ...(Array.isArray(c.proof.band) ? { band: c.proof.band } : {}), ...(c.proof.since ? { since: c.proof.since } : {}), ...(Array.isArray(c.proof.dirty) && c.proof.dirty.length ? { dirty: c.proof.dirty } : {}), ...(knownOnly ? { known: c.proof.known.map(String) } : {}) } } : {}),
  };
  appendRecord(join(dir, CHECKS_FILE), `${JSON.stringify(row)}\n`);
  return row;
}

/**
 * The state of the checks of a slice against the code at `head`.
 *
 * @param {object[]} checks the newest row of each check
 * @param {object} o
 * @param {boolean} o.planned the plan has a `## Slice Checks` section
 * @param {number} [o.count] the number of checks that the section lists
 * @param {boolean} [o.optionalOk] the section marks a check as optional (with no `plan`)
 * @param {{ name: string, command: string | null, optional: boolean }[] | null} [o.plan] the checks of the plan by name (planChecks)
 * @param {string | null} o.head the commit that the slice ends with
 * @param {(sha: string) => string[] | null} o.changedSince the files that changed from `sha` to `head`; null when git cannot say
 * @returns {{ blocking: string[], unmet: object[], stale: object[] }}
 */
export function checkState(checks, { planned, head, changedSince, count = 0, optionalOk = true, plan = null }) {
  const blocking = [];
  const unmet = [];
  const stale = [];
  // With the checks of the plan by name, each one needs its own result, and a check is optional
  // only when its own line in the plan says so.
  const optionalOf = new Map();
  if (planned && Array.isArray(plan) && plan.length) {
    const taken = new Set();
    for (const c of checks) {
      // A run of a pass that another slice owes this one is not a check of this plan.
      if (c.owes) continue;
      const p = planCheckOf(c, plan, taken);
      if (p) { taken.add(p); optionalOf.set(c, p.optional); }
    }
    if (!checks.length) blocking.push('the plan has slice checks, and no result of a check is recorded');
    else for (const p of plan.filter((x) => !taken.has(x))) blocking.push(`the plan check "${p.name}" has no recorded result`);
  } else if (planned && !checks.length) blocking.push('the plan has slice checks, and no result of a check is recorded');
  else if (planned && checks.length < count) blocking.push(`the plan lists ${count} slice checks, and ${checks.length} ${checks.length === 1 ? 'is' : 'are'} recorded`);
  for (const c of checks) {
    const mayBeOptional = optionalOf.has(c) ? optionalOf.get(c) : optionalOk;
    let result = c.result;
    // A red that a later slice took stays red here: code that changed after it does not make it stale.
    if (c.carried?.to && result === 'not-met') continue;
    if (result !== 'not-run' && head && c.sha && c.sha !== head) {
      const files = changedSince(c.sha);
      const code = files === null ? ['(git cannot compare the commits)'] : files.filter((f) => !isProse(f));
      if (code.length) { result = 'not-run'; stale.push({ ...c, changed: code.slice(0, 5), more: Math.max(0, code.length - 5) }); }
    }
    // A check is optional only when the plan says so.
    if (result === 'not-run' && (c.required !== false || !mayBeOptional)) {
      const why = c.result === 'not-run' ? 'did not run' : `ran on ${String(c.sha).slice(0, 8)}, and code changed after it`;
      blocking.push(`the check "${c.name}" ${why}`);
    } else if (result === 'not-met' && !(c.carried && c.carried.to)) unmet.push(c);
  }
  return { blocking, unmet, stale };
}

/** The state of the checks of a slice in a checkout. */
export function sliceCheckState(dir, slice, { checkout, planBody = '' }) {
  const r = git(checkout, ['rev-parse', 'HEAD']);
  const head = r.status === 0 ? r.stdout.trim() : null;
  const changedSince = (sha) => {
    // The trees are compared, not the history: a check that ran on a commit that HEAD does not hold
    // (an amended or rebased commit) still holds when the code is the same. A commit that git cannot
    // find here cannot be compared, and the check counts as not run.
    if (git(checkout, ['rev-parse', '--verify', '--quiet', `${sha}^{commit}`]).status !== 0) return null;
    const d = git(checkout, ['diff', '--name-only', sha, head]);
    return d.status === 0 ? d.stdout.split(/\r?\n/).filter(Boolean) : null;
  };
  // A section whose bullets name no command lists no check: its prose asks for no result.
  // Each live shared measure that the slice affects is one more check (lib/measures.mjs), judged
  // against its band as it is now; a measure the slice no longer affects asks for nothing.
  // A measure:<id> that only the plan lists, with its own command, is an ordinary check.
  const all = requiredChecks(dir, slice, planBody);
  const measured = all.filter((c) => c.measure);
  const plan = all.map(({ measure, ...c }) => c);
  const rows = checksOf(dir, slice).flatMap((r) => {
    if (measureOfCheck(r.name) == null) return [r];
    const m = measured.find((c) => c.name === r.name)?.measure;
    return m ? [rejudgeRow(r, m)] : plan.some((c) => c.name === r.name) ? [r] : [];
  });
  return { head, ...checkState(rows, { planned: plan.length > 0, head, changedSince, count: plan.length, optionalOk: false, plan }) };
}

/** One line of a check. */
export function checkLine(c) {
  return `${c.name}: ${c.result}${c.required === false ? ' (optional)' : ''}${c.sha ? ` at ${c.sha.slice(0, 8)}` : ''}${c.proof ? ` (${c.proof.by === 'job' ? `job ${c.proof.id}` : c.proof.by === 'unchanged' ? `no code change since ${String(c.proof.since ?? '').slice(0, 8)}` : 'run by wf'}, exit ${c.proof.exit}${c.proof.value != null ? `, value ${c.proof.value}${c.proof.band ? ` for the band [${c.proof.band.join(', ')}]` : ''}` : ''}${c.proof.known?.length ? `, only known reds: ${c.proof.known.join('; ')}` : ''})` : ''}${c.carried?.base ? ` (carried from ${c.carried.base.slice(0, 8)}, proof ${c.carried.job ?? c.carried.log})` : ''}${c.carried?.to ? ` (${carriedTests(c).map((t) => `${c.carried.tests ? `${t.test} ` : ''}carried to ${t.to}: ${t.reason}`).join('; ')})` : ''}${c.envFault ? ` (environment fault: ${c.envFault})` : ''}${c.note ? ` — ${c.note}` : ''}`;
}

/** The lines of the brief of a verify: the checks that the implement left not met (a red carried to a later slice is not one). */
export function unmetLines(dir, slice) {
  return checksOf(dir, slice).filter((c) => c.result === 'not-met' && !c.carried?.to).map((c) => `- ${checkLine(c)}`);
}

/** The fix rounds that a slice may take in one run of its steps. When they run out, the reds go forward to verify as not met. */
export const MAX_FIX_ROUNDS = 3;

/**
 * The fix rounds of the current run of a slice: each commit at which a required slice check was
 * recorded not met after the first such commit, from `since` (the time the run started; all rows
 * when null). Only a check that is still failing counts: its newest result is not met. A check
 * that later went green, an optional check, and a check that did not run for a fault of the
 * environment count no round. The first red is the finding, not a round. A round is a commit, so
 * two checks that failed at one commit are one round.
 */
export function fixRounds(dir, slice, since = null) {
  const from = since ? Date.parse(since) : NaN;
  const rows = readChecks(dir).filter((r) => r.slice === slice && r.name);
  // The newest result of each check; a fault of the environment says nothing of the code.
  const newest = new Map();
  for (const r of rows) if (!r.envFault) newest.set(r.name, r);
  // A red that a later slice took is no round of this one.
  const failing = new Set([...newest.values()].filter((r) => r.result === 'not-met' && r.required !== false && !r.carried?.to).map((r) => r.name));
  const shas = new Set();
  for (const r of rows) {
    if (r.result !== 'not-met' || r.required === false || !failing.has(r.name)) continue;
    if (Number.isFinite(from) && !(Date.parse(r.at ?? '') >= from)) continue;
    shas.add(String(r.sha ?? r.at ?? ''));
  }
  return Math.max(0, shas.size - 1);
}

/**
 * The tracked files of a checkout that differ from HEAD, from the NUL-separated output of
 * `git status --porcelain -z`: the path after the two status letters and a space, the new path
 * of a rename or a copy (its old path follows as a field of its own).
 */
export function porcelainPaths(text) {
  const fields = String(text ?? '').split('\0');
  const out = [];
  for (let i = 0; i < fields.length; i += 1) {
    const f = fields[i];
    if (f.length < 4) continue;
    out.push(f.slice(3));
    if (/[RC]/.test(f.slice(0, 2))) i += 1;
  }
  return out;
}

/**
 * The tracked files of the checkout `cwd` that differ from HEAD, staged or not, outside the
 * untracked ones: `[{ path, hash }]` with the path from the top of the checkout and the blob hash
 * of the file in the work tree (null for a deleted file). Null when git cannot say.
 */
export function uncommittedFiles(cwd) {
  const top = git(cwd, ['rev-parse', '--show-toplevel']);
  if (top.status !== 0) return null;
  const root = top.stdout.trim();
  const st = git(root, ['status', '--porcelain', '-z', '--untracked-files=no']);
  if (st.status !== 0) return null;
  const paths = porcelainPaths(st.stdout);
  // A submodule is a folder, not a file: it has no blob hash.
  const present = paths.filter((p) => { try { return statSync(join(root, p)).isFile(); } catch { return false; } });
  const hashes = new Map();
  if (present.length) {
    const h = git(root, ['hash-object', '--', ...present]);
    if (h.status === 0) h.stdout.trim().split(/\r?\n/).forEach((x, i) => hashes.set(present[i], x.trim() || null));
  }
  return paths.map((p) => ({ path: p, hash: hashes.get(p) ?? null }));
}
