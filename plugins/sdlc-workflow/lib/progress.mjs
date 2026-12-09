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
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { hostname } from 'node:os';
import { join } from 'node:path';

import { readSteps, whereOf } from './steps.mjs';
import { runRoot, workflowsRoot } from './records-root.mjs';
import { ensureRunFolder, runDirOf } from './run-files.mjs';
import { undoGitBashPath } from './msys.mjs';
import { pidAlive } from './proc.mjs';
import { withFileLock } from './file-lock.mjs';
import { appendRecord, writeFileAtomic } from './atomic-write.mjs';
import { applyLines, freshRunState, openAgents, parseJsonLines, stageOf } from './live-events.mjs';
import { sessionOf } from './person-proof.mjs';
import { lastRunEndAt, madeAfterLastRun } from './stop-request.mjs';
import { safeParseFrontmatter } from './frontmatter.mjs';
import { pinWrites } from './wf-shim.mjs';
import { cliWithPaths, renderCall, renderCli } from './ops/render.mjs';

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
  // pi runs the driver in its own process: the run ends when that session ends.
  const pi = p.agentHost === 'pi' ? '; a pi run ends with its session' : '';
  if (p.state === 'running' && p.busy?.what) return `running ${where(p)}, in ${p.busy.what}${pi}`;
  if (p.state === 'running') return `running ${where(p)}${p.etaSeconds != null ? `, about ${Math.max(1, Math.round(p.etaSeconds / 60))} min left in the slice` : ''}${pi}`;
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

// ---------------------------------------------------------------------------------------------
// Liveness of a driver run: the one reading that campaign, orchestrate, the watch, detach and the
// run notice share. A reader of `scripts/` imports it from here (no file of lib/ imports scripts/).

function journalLines(slugDir) {
  try { return parseJsonLines(readFileSync(join(slugDir, JOURNAL), 'utf8')).lines.filter(Boolean); } catch { return null; }
}

/**
 * The last line of the driver journal that says where its run stands, or null. The run-end agent
 * writes its own start and end lines around the run-end line, and after it: they are not the
 * state of the run, so they are skipped. A run-end agent that ended complete after the last line,
 * in a run whose record says done, ended the run even when its end line is missing.
 */
export function lastJournalLine(slugDir) {
  const lines = journalLines(slugDir);
  if (!lines) return null;
  const last = lines.findLast((l) => l.event === 'run-end' || l.agent !== 'run-end') ?? null;
  if (!last || last.event === 'run-end') return last;
  const end = lines.findLast((l) => l.agent === 'run-end' && l.event === 'agent-end');
  if (end && end.status === 'complete' && lines.lastIndexOf(end) > lines.lastIndexOf(last)) {
    const p = readProgress(slugDir);
    if (p?.status === 'done' && (!end.run || p.run === end.run)) return { ...end, event: 'run-end', from: 'run-end agent' };
  }
  return last;
}

/**
 * True when the driver journal of a workflow shows a run that has not ended and is alive.
 *   - a run-end line (or a run whose `ignore(last)` is true) is not live;
 *   - the host process of the run decides when the record names one on this machine;
 *   - a record that says stopped or done, written at or after the last journal line, ended the run
 *     even with no run-end line;
 *   - otherwise silence decides, after DEAD_AFTER_MS, the same limit as progressOf.
 */
export function driverLive(slugDir, slug, { now = Date.now(), alive = pidAlive, host = hostname(), ignore = null } = {}) {
  const file = join(slugDir, JOURNAL);
  let mtimeMs;
  try { mtimeMs = statSync(file).mtimeMs; } catch { return false; }
  const last = lastJournalLine(slugDir);
  if (!last || last.event === 'run-end') return false;
  if (ignore && ignore(last)) return false;
  let p = null;
  try { p = progressOf(slugDir, slug, { now, alive, host }); } catch { /* no record */ }
  if (p) {
    const lastAt = ms(last.at);
    const recordAfter = !Number.isFinite(lastAt) || ms(p.updatedAt) >= lastAt;
    if ((p.status === 'stopped' || p.status === 'done') && recordAfter) return false;
    if (p.status === 'running' || p.status === 'waiting') {
      if (p.hostAlive === false) return false;
      if (p.hostAlive === true) return true;
    }
  }
  return now - mtimeMs < DEAD_AFTER_MS;
}

/**
 * The slices that the running driver of a workflow holds now, of `slices` (every one when null):
 * the slice of each stage agent open in the journal of its run (a verify that runs behind the next
 * implement is open too), and the slice of its newest stage line, which the driver works on until
 * it starts the next. A change to a held slice waits; one to a slice the driver has not reached
 * does not. Empty when no driver runs.
 */
export function driverHolds(slugDir, slug, slices = null, opts = {}) {
  if (!driverLive(slugDir, slug, opts)) return [];
  const lines = journalLines(slugDir) ?? [];
  const st = freshRunState();
  applyLines(slug, st, lines);
  const held = new Set(openAgents(st).map((k) => stageOf({ agent: k }).slice).filter(Boolean));
  const newest = lines.findLast((l) => (!st.run || l.run === st.run) && stageOf(l).stage);
  if (newest && stageOf(newest).slice) held.add(stageOf(newest).slice);
  return slices == null ? [...held] : [...new Set(slices)].filter((s) => held.has(s));
}

/**
 * Write the end of a run into its journal. `inferred` marks an end that a reader concluded (the
 * driver process is gone and wrote none), so a later reader does not infer it again. The second end
 * of one run appends nothing; a run id that ran agents after its last end gets a new end.
 */
export function appendRunEnd(slugDir, { stoppedAt = null, now = Date.now(), reason = null, run = null, agent = null, inferred = false } = {}) {
  const file = join(slugDir, JOURNAL);
  const lines = journalLines(slugDir) ?? [];
  let id = null;
  for (const l of lines) if (l.run) id = l.run;
  if (run) id = run;
  if (id && endedRun(lines, id)) return null;
  const line = {
    at: new Date(now).toISOString(), run: id, event: 'run-end', agent: agent || 'main-session',
    ...(stoppedAt ? { stoppedAt } : {}), ...(reason ? { reason: String(reason) } : {}), ...(inferred ? { inferred: true } : {}),
  };
  mkdirSync(slugDir, { recursive: true });
  appendRecord(file, `${JSON.stringify(line)}\n`);
  return line;
}

/** True when the newest line of the run `run` that is not of its run-end agent is its run-end. */
export function endedRun(lines, run) {
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const l = lines[i];
    if (l.run !== run) continue;
    if (l.event === 'run-end') return true;
    if (l.agent === 'run-end') continue;
    if (l.event === 'agent-start' || l.event === 'agent-end') return false;
  }
  return false;
}

/**
 * The host process of a running run of this machine, from its record, or null. A record written
 * before `since` (ms) may be of an earlier run, whose host is gone by now.
 */
export function liveHostPid(slugDir, { since = 0, host = hostname() } = {}) {
  const p = readProgress(slugDir);
  if (!p || (Date.parse(p.updatedAt || '') || 0) < since) return null;
  return p.status === 'running' && p.host === host && Number.isInteger(p.hostPid) ? p.hostPid : null;
}

// ---------------------------------------------------------------------------------------------
// The session that owns a run. Each host records `agentHost`, `hostPid` and `sessionId` in the
// progress record when a driver starts. The session comes from the host's own variable; a host
// that gives its commands none is found by the session file that its session start wrote:
// <root>/.ai/run/session-<hostPid>.json.

/** The session file of one host process of a project. */
export const sessionFilePath = (projectRoot, hostPid) => join(runRoot(projectRoot), `session-${hostPid}.json`);

/**
 * Write the session file of a host process: `{ sessionId, hostPid, agentHost, source, at }`. The
 * files of host processes that are gone are removed on the way. Returns the file, or null.
 */
export function writeSessionFile(projectRoot, { hostPid, sessionId, agentHost = null, source = null, now = nowIso(), alive = pidAlive } = {}) {
  if (!Number.isInteger(hostPid) || hostPid <= 0 || !sessionId) return null;
  const dir = runRoot(projectRoot);
  mkdirSync(dir, { recursive: true });
  const ignore = join(dir, '.gitignore');
  if (!existsSync(ignore)) { try { writeFileAtomic(ignore, '# The files of this machine: never committed.\n*\n'); } catch { /* the ignore file is a help */ } }
  for (const name of readdirSync(dir)) {
    const m = /^session-(\d+)\.json$/.exec(name);
    if (m && Number(m[1]) !== hostPid && !alive(Number(m[1]))) { try { rmSync(join(dir, name), { force: true }); } catch { /* another session removed it */ } }
  }
  const file = sessionFilePath(projectRoot, hostPid);
  writeFileAtomic(file, `${JSON.stringify({ sessionId: String(sessionId), hostPid, ...(agentHost ? { agentHost } : {}), ...(source ? { source } : {}), at: now })}\n`);
  return file;
}

/** The session file of a host process, or null. */
export function readSessionFile(projectRoot, hostPid) {
  if (!Number.isInteger(hostPid) || hostPid <= 0) return null;
  try { return JSON.parse(readFileSync(sessionFilePath(projectRoot, hostPid), 'utf8')); } catch { return null; }
}

/** The kind of agent host that runs this command: claude, codex or pi. */
export const agentHostOf = (env = process.env) => (['codex', 'pi'].includes(env?.SDLC_HOST) ? env.SDLC_HOST : 'claude');

/**
 * The owner fields of a driver run for its progress record: `agentHost`, and `sessionId` when it
 * can be told. `thread` is the session that launched a detached run (its own process has none);
 * else the host's variable; else the session file of the host process.
 */
export function runOwner(projectRoot, { hostPid = null, thread = null, env = process.env } = {}) {
  const sessionId = thread || sessionOf(env) || readSessionFile(projectRoot, hostPid)?.sessionId || null;
  return { agentHost: agentHostOf(env), ...(sessionId ? { sessionId: String(sessionId) } : {}) };
}

const CONTROL_FILE = '.control.json';

/** True when a stop request waits for the run: an action stop made after the last run end. */
function stopAsked(slugDir, root) {
  const runDir = runDirOf(slugDir, root);
  for (const d of runDir ? [runDir, slugDir] : [slugDir]) {
    let req;
    try { req = JSON.parse(readFileSync(join(d, CONTROL_FILE), 'utf8')); } catch { continue; }
    if (!req || req.action !== 'stop') return false;
    const end = lastRunEndAt(join(slugDir, JOURNAL));
    return end === null || madeAfterLastRun(req, end);
  }
  return false;
}

/** The plugin version a packet workflow is pinned to, or null. */
function pinnedVersion(slugDir) {
  try {
    const fm = safeParseFrontmatter(readFileSync(join(slugDir, '00-index.md'), 'utf8')).data;
    return fm?.['origin-packet'] && fm['plugin-version'] ? String(fm['plugin-version']) : null;
  } catch { return null; }
}

/**
 * Where a run stands for a session that starts or comes back, or null for a run that ended done,
 * or is older than NOTICE_DAYS. `outcome` is one of:
 *   - live: its host lives, or its journal still moves: watch it, start no driver;
 *   - awaiting: it waits on the person (`reason` names the question);
 *   - stopped: stopped on purpose (its record says stopped, a stop request waits, or the run
 *     wrote its own end): never resumed on its own;
 *   - dead: its host is gone, or it is silent past DEAD_AFTER_MS, with no end of its own.
 * `ended` says that the journal already has a run end. `pin` names an older pinned version that
 * records no session.
 */
export function runState(slugDir, slug, { root = null, now = Date.now(), alive = pidAlive, host = hostname() } = {}) {
  const p = progressOf(slugDir, slug, { now, alive, host });
  if (!p || p.status === 'done') return null;
  if (p.quietMinutes != null && p.quietMinutes >= NOTICE_DAYS * 24 * 60) return null;
  const pin = pinnedVersion(slugDir);
  const base = { slug, p, sessionId: p.sessionId ?? null, line: progressLine(p), ...(pin && !pinWrites(pin, 'progress-session') ? { pin } : {}) };
  if (p.status === 'waiting') return { ...base, outcome: 'awaiting' };
  if (p.status === 'stopped') return { ...base, outcome: 'stopped', why: 'record' };
  if (!p.dead) return { ...base, outcome: 'live' };
  if (stopAsked(slugDir, root)) return { ...base, outcome: 'stopped', why: 'stop-request' };
  const last = lastJournalLine(slugDir);
  // The driver wrote its own end and no last record: it ended, it did not die.
  if (last?.event === 'run-end' && !last.inferred) return { ...base, outcome: 'stopped', why: 'run-end', ended: true };
  return { ...base, outcome: 'dead', ended: last?.event === 'run-end' };
}

const watchCall = (slug) => `wf_wait { "for": "run", "slug": "${slug}", "source": "watch" }`;

/** What a session does about one run, by who launched it: the words after its progress line. */
function adviceOf(s, who) {
  const pin = s.pin ? ` It runs the pinned version ${s.pin}, which records no session.` : '';
  switch (s.outcome) {
    case 'live':
      if (who === 'owned') return `Its driver lives: restore the watch with ${watchCall(s.slug)} and start no new driver.`;
      if (who === 'other') return 'It runs in another session: leave it to that session.';
      return `It records no session, so this session does not take it over.${pin}`;
    case 'awaiting':
      return who === 'other' ? 'It waits in another session.' : 'Ask the person that question, record the answer, then relaunch the run.';
    case 'stopped':
      return `${s.why === 'stop-request' ? 'A stop request ended it' : 'It stopped on purpose'}: resume it only when the person asks.`;
    case 'dead':
      if (who === 'owned') return 'This session launched it: resume it now. The staging claims the launch, so no other session starts it too.';
      if (who === 'other') return 'Another session launched it: do not resume it unless the person asks.';
      return `It records no session: do not resume it unless the person asks.${pin}`;
    default: return '';
  }
}

/**
 * What a session is told of the runs of a project: `{ text, runs, resume }`. `text` is null when no
 * run needs a word; `runs` holds each named run with `who` (owned, other, unknown); `resume` the
 * slugs that this session resumes (dead, and launched by it). `own` limits the notice to the runs
 * of `sessionId` and the live or dead runs that record no session (a compaction, or a reload of
 * the MCP server). A dead run with no end in its journal, of this machine, gets an inferred end
 * (`write: false` writes none), so no later reader takes it for live.
 */
export function runNotices(projectRoot, { now = Date.now(), sessionId = null, own = false, alive = undefined, host = hostname(), write = true, git = spawnSync } = {}) {
  const states = runStates(projectRoot, { now, ...(alive ? { alive } : {}), host });
  const named = [];
  for (const s of states) {
    const who = sessionId && s.sessionId === sessionId ? 'owned' : s.sessionId ? 'other' : 'unknown';
    if (own && !(who === 'owned' || (who === 'unknown' && ['live', 'dead'].includes(s.outcome)))) continue;
    named.push({ ...s, who });
    if (s.outcome === 'dead' && !s.ended && write && (!s.p.host || s.p.host === host)) {
      const slugDir = join(workflowsRoot(projectRoot), s.slug);
      if (existsSync(join(slugDir, JOURNAL))) {
        const reason = s.p.hostAlive === false ? 'the host process of the run is gone, and it wrote no end of the run' : `no sign of life for ${s.p.quietMinutes} min, and no end of the run`;
        try { appendRunEnd(slugDir, { stoppedAt: 'driver', now, reason, agent: 'run-notice', inferred: true }); } catch { /* the notice still says it */ }
      }
    }
  }
  if (!named.length) return { text: null, runs: [], resume: [] };
  // A run that died may have left work in the checkout: say how much, so the resume judges it.
  let left = null;
  if (named.some((r) => r.outcome === 'dead')) {
    try {
      const r = git('git', ['-C', projectRoot, 'status', '--porcelain'], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
      const n = r.status === 0 ? String(r.stdout).split(/\r?\n/).filter(Boolean).length : 0;
      if (n) left = `The checkout has ${n} uncommitted file${n === 1 ? '' : 's'}: a run that died may have left them. The next run judges them before its own work; do not restore or delete them.`;
    } catch { /* no git: no count */ }
  }
  const text = [
    'Workflow runs:',
    ...named.map((r) => `- ${r.slug}: ${r.line}. ${adviceOf(r, r.who)}`),
    ...(left ? [left] : []),
    statusHint(projectRoot),
  ].join('\n');
  return { text, runs: named, resume: named.filter((r) => r.outcome === 'dead' && r.who === 'owned').map((r) => r.slug) };
}

/**
 * Where a workflow stands, as the tool call and as the command line with its paths, so no agent
 * has to look for wf.mjs on the disk.
 */
export function statusHint(projectRoot) {
  const fields = { slug: '<slug>', brief: true };
  return `For where a workflow stands: \`${renderCall('status', fields)}\` (CLI: \`${cliWithPaths(renderCli('status', fields), projectRoot)}\`).`;
}

/** runState of each workflow of a project that has a run to tell. */
export function runStates(projectRoot, opts = {}) {
  const root = workflowsRoot(projectRoot);
  if (!existsSync(root)) return [];
  const out = [];
  for (const e of readdirSync(root, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    try { const s = runState(join(root, e.name), e.name, { root: projectRoot, ...opts }); if (s) out.push(s); } catch { /* a record that cannot be read tells nothing */ }
  }
  return out;
}
