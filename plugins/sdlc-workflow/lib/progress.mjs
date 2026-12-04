// The progress record of a workflow: .ai/workflows/<slug>/progress.json, written by scripts only.
//
//   { run, driver, stage, slice, status, step: { n, of, title } | null, startedAt, updatedAt,
//     reason, resume }
//
// status is running, waiting (on the person), stopped or done. A run that says running but has
// written nothing (no progress record, no driver journal line) for DEAD_AFTER_MS is stopped: its
// driver died. The ETA of a slice comes from the start and done times of its steps.
//
// A driver run also records `hostPid` and `host`: the agent host process that runs it, and its
// machine. On that machine the process decides: while it lives, silence is not death (a long
// command writes no line), and when it is gone the run is dead at once. `busy` names a suite
// that runs now.
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';

import { readSteps, whereOf } from './steps.mjs';
import { workflowsRoot } from './records-root.mjs';
import { ensureRunFolder, runDirOf } from './run-files.mjs';
import { undoGitBashPath } from './msys.mjs';
import { pidAlive } from './proc.mjs';
import { withFileLock } from './file-lock.mjs';
import { writeFileAtomic } from './atomic-write.mjs';

export const PROGRESS_FILE = 'progress.json';
export const STATUSES = ['running', 'waiting', 'stopped', 'done'];
export const DEAD_AFTER_MS = 30 * 60 * 1000;
const JOURNAL = '.driver-journal.jsonl';

const nowIso = (ms = Date.now()) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const ms = (iso) => (iso ? Date.parse(iso) : NaN);

/** The progress record, or null. */
export function readProgress(slugDir) {
  const file = join(slugDir, PROGRESS_FILE);
  if (!existsSync(file)) return null;
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

/** Merge a change into the record and write it. A new run id starts a new record. */
export function writeProgress(slugDir, change, { now = nowIso(), root = null } = {}) {
  // `complete` is the word of the stage records; the run record says `done`.
  if (change.status === 'complete' || change.status === 'completed') change = { ...change, status: 'done' };
  if (change.status && !STATUSES.includes(change.status)) throw new Error(`status must be one of ${STATUSES.join(', ')}`);
  if (typeof change.resume === 'string') change = { ...change, resume: undoGitBashPath(change.resume).value };
  const file = join(slugDir, PROGRESS_FILE);
  // Several processes write this record (the stage agents, a suite that starts and ends): one
  // read-modify-write at a time, and each write through its own temp file.
  const next = withFileLock(file, () => {
    const old = readProgress(slugDir) ?? {};
    const fresh = change.run && change.run !== old.run;
    const base = fresh ? {} : old;
    const merged = { ...base, ...change, updatedAt: now };
    // A new status with no reason of its own does not keep the reason of the status before it
    // (a run that ends done does not say "implement stopped" from an earlier attempt).
    if (change.status && change.status !== base.status) {
      for (const k of ['reason', 'stoppedAt']) if (!Object.hasOwn(change, k)) delete merged[k];
    }
    if (!merged.startedAt || fresh) merged.startedAt = now;
    // A suite mark belongs to the stage that started it: a new stage, slice or status ends it.
    const moved = ['stage', 'slice', 'status'].some((k) => change[k] != null && change[k] !== base[k]);
    if (moved && !Object.hasOwn(change, 'busy')) merged.busy = null;
    writeFileAtomic(file, `${JSON.stringify(merged, null, 2)}\n`);
    return merged;
  });
  // The end of a driver run (its last `progress set`) saves the outcome on this machine.
  if (next.driver && change.status && change.status !== 'running') {
    writeDriverOutcome(slugDir, { run: next.run ?? null, driver: next.driver, status: next.status, stage: next.stage ?? null, slice: next.slice ?? null, reason: next.reason ?? null, resume: next.resume ?? null }, { now, root });
  }
  return next;
}

/**
 * The outcome of the last driver run on this machine. It lives in the run folder of the project,
 * <root>/.ai/run/<slug>/ (lib/run-files.mjs); `root` names the project when the caller knows it.
 */
export const OUTCOME_FILE = '.driver-outcome.json';

/** Merge `outcome` into the saved outcome of the run; a new run replaces the old outcome. */
export function writeDriverOutcome(slugDir, outcome, { now = nowIso(), root = null } = {}) {
  const old = readDriverOutcome(slugDir, { root });
  const base = old && old.run === (outcome.run ?? old.run) ? old : {};
  const next = { ...base, ...Object.fromEntries(Object.entries(outcome).filter(([, v]) => v !== undefined)), at: now };
  const run = runDirOf(slugDir, root);
  const dir = run ? ensureRunFolder(run) : slugDir;
  const file = join(dir, OUTCOME_FILE);
  writeFileSync(`${file}.tmp`, `${JSON.stringify(next, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
  return next;
}

/** The saved outcome: the run folder first, then the workflow folder where an older plugin wrote it. */
export function readDriverOutcome(slugDir, { root = null } = {}) {
  const dir = runDirOf(slugDir, root);
  for (const d of dir ? [dir, slugDir] : [slugDir]) {
    try { return JSON.parse(readFileSync(join(d, OUTCOME_FILE), 'utf8')); } catch { /* the next place */ }
  }
  return null;
}

// The newest `at` of the driver journal, or NaN.
function journalSeen(slugDir) {
  const file = join(slugDir, JOURNAL);
  if (!existsSync(file)) return NaN;
  const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    try { const t = ms(JSON.parse(lines[i]).at); if (Number.isFinite(t)) return t; } catch { /* a torn line */ }
  }
  return NaN;
}

/** The seconds that the open steps of a slice still need, from the times of its done steps, or null. */
export function etaSeconds(slugDir, slice) {
  if (!slice) return null;
  const rows = readSteps(slugDir).filter((r) => r.slice === slice);
  const started = new Map();
  const took = [];
  for (const r of rows) {
    if (r.event === 'complete') { started.clear(); took.length = 0; continue; }
    if (r.event === 'start') started.set(r.step, ms(r.at));
    if (r.event === 'done' && started.has(r.step)) {
      const d = ms(r.at) - started.get(r.step);
      if (Number.isFinite(d) && d >= 0) took.push(d / 1000);
    }
  }
  if (!took.length) return null;
  const w = whereOf(slugDir, slice);
  const open = w.total - w.done.length;
  if (open <= 0) return 0;
  return Math.round((took.reduce((a, b) => a + b, 0) / took.length) * open);
}

/** The default resume command of a run. */
export function resumeOf(p, slug) {
  if (p?.resume) return undoGitBashPath(p.resume).value;
  if (p?.driver === 'yolo') return `/wf yolo ${slug}`;
  return `/wf ${slug}`;
}

/**
 * The progress of a workflow as a person reads it, or null when it has none: the record plus
 * `state` (the status, or `stopped` for a dead run), `quietMinutes` and `etaSeconds`.
 */
export function progressOf(slugDir, slug, { now = Date.now(), alive = pidAlive, host = hostname() } = {}) {
  const p = readProgress(slugDir);
  if (!p) return null;
  const seen = Math.max(...[ms(p.updatedAt), journalSeen(slugDir)].filter(Number.isFinite), -Infinity);
  const quietMinutes = Number.isFinite(seen) ? Math.floor((now - seen) / 60000) : null;
  const quiet = Number.isFinite(seen) && now - seen > DEAD_AFTER_MS;
  // null: no host process to ask (another machine, an older record), so silence decides.
  const hostAlive = p.host === host && Number.isInteger(p.hostPid) ? alive(p.hostPid) : null;
  const dead = p.status === 'running' && (hostAlive === false || (hostAlive === null && quiet));
  return {
    ...p,
    state: dead ? 'stopped' : p.status,
    dead,
    hostAlive,
    quietAlive: p.status === 'running' && hostAlive === true && quiet,
    quietMinutes,
    etaSeconds: p.status === 'running' && !dead ? etaSeconds(slugDir, p.slice) : null,
    resume: resumeOf(p, slug),
  };
}

const where = (p) => [p.stage, p.slice].filter(Boolean).join(' ') + (p.step ? ` step ${p.step.n}${p.step.of ? ` of ${p.step.of}` : ''}${p.step.title ? ` (${p.step.title})` : ''}` : '');

/** One line for a person. */
export function progressLine(p) {
  if (!p) return 'no progress record';
  if (p.dead && p.hostAlive === false) return `stopped at ${where(p)}: the host process that ran it is gone. Resume with ${p.resume}`;
  if (p.dead) return `stopped at ${where(p)}: no sign of life for ${p.quietMinutes} min. Resume with ${p.resume}`;
  // The host lives: a long command writes no line. No resume command, so no second run starts over this one.
  if (p.quietAlive) return `running ${where(p)}: no line for ${p.quietMinutes} min, and its host process is alive${p.busy?.what ? ` (in ${p.busy.what})` : ''}. A long command writes no line. Do not start another run: look at the task of this run first`;
  if (p.state === 'running' && p.busy?.what) return `running ${where(p)}, in ${p.busy.what}`;
  if (p.state === 'running') return `running ${where(p)}${p.etaSeconds != null ? `, about ${Math.max(1, Math.round(p.etaSeconds / 60))} min left in the slice` : ''}`;
  if (p.state === 'waiting') return `waiting on the person at ${where(p)}${p.reason ? `: ${p.reason}` : ''}`;
  if (p.state === 'stopped') return `stopped at ${where(p)}${p.reason ? `: ${p.reason}` : ''}. Resume with ${p.resume}`;
  return `done${p.stage ? ` after ${p.stage}` : ''}`;
}

/**
 * Say that a suite runs now (`what`), or that it ended (null), in each running driver run of the
 * project. The write moves `updatedAt`, so a long suite is a sign of life at its start and its end.
 */
export function markBusy(projectRoot, what, { now = nowIso(), alive = pidAlive, host = hostname() } = {}) {
  const root = workflowsRoot(projectRoot);
  if (!existsSync(root)) return 0;
  let n = 0;
  for (const e of readdirSync(root, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const dir = join(root, e.name);
    const p = readProgress(dir);
    if (!p || p.status !== 'running' || !p.driver) continue;
    // Only a run of this machine whose host process lives: the suite cannot be of another run, and a
    // write would make an abandoned run look alive.
    if (p.host !== host || !Number.isInteger(p.hostPid) || !alive(p.hostPid)) continue;
    // The end of a suite changes only a record that still holds the mark.
    if (!what && !p.busy) continue;
    try { writeProgress(dir, { busy: what ? { what: String(what), at: now } : null }, { now }); n += 1; } catch { /* a record that cannot be written stays */ }
  }
  return n;
}

// A stopped run older than this is history: the session notice leaves it out.
export const NOTICE_DAYS = 7;

/** The recent stopped runs of a project: one { slug, line } per workflow whose run stopped or died. */
export function stoppedRuns(projectRoot, { now = Date.now() } = {}) {
  const root = workflowsRoot(projectRoot);
  if (!existsSync(root)) return [];
  const out = [];
  for (const e of readdirSync(root, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const p = progressOf(join(root, e.name), e.name, { now });
    const recent = p && p.quietMinutes != null && p.quietMinutes < NOTICE_DAYS * 24 * 60;
    if (recent && (p.dead || p.state === 'stopped')) out.push({ slug: e.name, line: progressLine(p), dead: Boolean(p.dead) });
  }
  return out;
}
