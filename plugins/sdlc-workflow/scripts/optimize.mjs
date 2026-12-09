#!/usr/bin/env node
/**
 * scripts/optimize.mjs — the disk side of /wf loop optimize.
 * skills/wf/scripts/optimize.mjs runs this script.
 *
 *   metric-check    <root> <slug> [--cmd c] [--key k] [--direction d] [--repeat n] [--min-gain g] [--timeout t] [--holdout c]
 *                                                     run a metric command in the project root and print its spread, its noise and
 *                                                     its resolution against the keep threshold; reads no state and writes nothing
 *   baseline        <root> <slug>                     the worktree, the guard, the metric `repeat` times, the holdout
 *   status          <root> <slug>                     running | complete | stopped | finished, and the next action with
 *                                                     its exact command, what the agent supplies, and what comes after
 *   propose-context <root> <slug> [--on <lane>]       the digest of the next proposer and the worktree of its lane
 *   trial           <root> <slug> <id> [--on <lane>] [--hypothesis t | --hypothesis-file f] [--expected e] [--apply] [--idea <id>]
 *                                                     judge the change in the worktree of the lane: kept, reverted, rejected, crashed, timeout
 *   round-open      <root> <slug>                     open a branch round: one branch and one worktree for each branch
 *   round-close     <root> <slug>                     pick the winner, fast-forward the trunk, remove the branch worktrees and branches
 *   merge-consider  <root> <slug> --try b2,b4 --skip "b3:<reason>"
 *                                                     record which candidates of the closed round to merge into the trunk
 *   merge-trial     <root> <slug> --branch <name>     merge one candidate into the trunk, and judge it as a trial
 *   merge-close     <root> <slug>                     end the merge step: skip the rest, delete the branches, checkpoint
 *   checkpoint      <root> <slug>                     run the holdout and compare it to the baseline
 *   finish          <root> <slug> [--message m] [--no-ablate] [--no-holdout] [--stash] [--drop <trials>]
 *                                                     put each kept change on the slug branch as its own commit; write the slice artifacts; clean up
 *                                                     (--drop: when the person kept the exact changes only, revert these kept trials too)
 *                                                     (a finish that stopped midway is put away first, and named in `recovered`)
 *   cleanup         <root> <slug>                     remove what finish could not: worktrees, the trunk branch, the build folder,
 *                                                     the worktree and the branch of a finish that stopped
 *   probe-open      <root> <slug> [--on <lane>]       a probe worktree at the best of the lane, for the proposer to instrument
 *   probe           <root> <slug> [--on <lane>] --cmd "<command>" [--label t]
 *                                                     run one command in the probe worktree, under the measure lock
 *                                                     (probe-open and probe refuse a proposer past twice its propose-time)
 *   idea-claim      <root> <slug> [--on <lane>] --target t [--family f] [--again "<reason>"]
 *                                                     claim an idea in the shared ideas ledger before the edit
 *   profile         <root> <slug>                     run the profile command of the spec on the trunk best
 *   profile-record  <root> <slug> --file <json> | --skip "<reason>"
 *                                                     record the profile of the profiler agent
 *   prune           <root> <slug>                     give the trials of a trailing branch to a new fork of the leader
 *   ablate          <root> <slug>                     revert each kept change alone and measure what it still gives (finish runs it too)
 *   resume          <root> <slug> [--revert]          clear a stored stop (plateau, holdout-regression); --revert first puts the trunk
 *                                                     back at the best of the last good checkpoint
 *   report          <root> <slug> | <root> --all      the trials, keeps, kept gain and measurement time of each search
 *                                                     mechanism; --all sums every optimize slug of the project
 *
 * `--on <lane>` names a branch that status lists in `next.ready`. A round whose branches have
 * their own worktrees lets the driver edit them at the same time; `trial` holds the measure
 * lock (optimize/.measure.lock), so one guard and one measurement run at a time. A proposer
 * builds and runs benchmarks only with `probe`, which takes the same lock: a build during a
 * measurement corrupts its numbers.
 *
 * Every command prints one JSON object on stdout. The model proposes and edits only:
 * this script makes every git write, every measurement, and every keep or revert.
 *
 * WARNING: this script runs `git reset --hard` and `git clean -fd` inside the optimize
 * worktree. It refuses to run them when the worktree path is the project root, or when
 * git does not report the worktree as its own top level. A reset in the person's own
 * tree destroys uncommitted work.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { safeParseFrontmatter } from '../lib/frontmatter.mjs';
import {
  SPEC_FILE, buildDigest, claimIdea, commandFiles, emptyIdeas, gainOf, holdoutRegressed, keepDecision, keptTable, laneBest, median, newState,
  STATE_VERSION, laneWorktree, mergeCandidates, nextAction, parseMetricSamples, parseProfile, parseSpec, pathViolations, pickWinner, profileLines,
  branchNameOf, settleIdea, noiseOf, pairOrder, pairedActive, pairedDecision, keepThreshold, noiseFor, seedsOf, paceOf,
  ablationDue, ablationTable, ablationVerdict, nearMisses, normTarget, proposeOvertime, overtimeRefusal, pauseGapMs, tickClock, keepMessage,
  instrumentOf, warningsOf, pushNoise, holdoutKind, countDryRound, dryRoundsOf, parseAmount, amountOf, parseDuration,
  nextSteps, reuseText, mechanismReport, sumMechanismReports, mechanismTable, trunkLineage,
  STYLE_SUBJECTS, commitStyleOf, commitStyleFor, trialSubject, typedSubject, TYPED_SUBJECT, thresholdNow,
  exactAlways, barOf, ACCEPT_CHANGE_KEY, ACCEPT_CHANGE_OPTIONS, ACCEPT_CHANGE_QUESTION, acceptChangeOf, compareTable, parseCompare,
} from '../lib/optimize.mjs';
import { appendStep, commitIdentity, readSteps } from '../lib/steps.mjs';
import { answeredBy, personHere, readDecisions } from '../lib/decisions.mjs';
import { workflowDir, workflowsRoot } from '../lib/records-root.mjs';
import { findRunFile } from '../lib/run-files.mjs';
import { isMainModule, runShell } from '../lib/proc.mjs';
import { costFiles, readCostRows } from '../lib/cost-ledger.mjs';
import { INDEX_NAME, hasDoc, readDoc, writeDoc } from '../lib/records.mjs';
import { appendRecord, writeFileAtomic } from '../lib/atomic-write.mjs';
import { dropLock as dropFileLock, isStaleLock, refreshLock, takeLock as takeFileLock, withLock as withFileLockAt } from '../lib/file-lock.mjs';
import { agentFix, failure, failureOf, fixLines, personFix, refuse, withFix } from '../lib/fix.mjs';

/** The commands of this script, in the order of USAGE. */
export const COMMANDS = Object.freeze(['metric-check', 'baseline', 'status', 'propose-context', 'trial', 'round-open', 'round-close', 'merge-consider', 'merge-trial', 'merge-close', 'checkpoint', 'finish', 'cleanup', 'probe-open', 'probe', 'idea-claim', 'profile', 'profile-record', 'prune', 'ablate', 'resume', 'report']);
const USAGE = `Usage: optimize.mjs <${COMMANDS.join('|')}> <projectRoot> <slug>|--all ...`;
// A usage error names its repair like every other failure.
const USAGE_FIX = fixLines(agentFix('Run the command again with a sub-command and the arguments that the usage line names.')).join('\n');
const PLUGIN_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
// The commands that `status` prints in `next` run the scripts of the skill, as the reference files do.
const SKILL_SCRIPT = join(PLUGIN_ROOT, 'skills', 'wf', 'scripts', 'optimize.mjs');
const GOAL_SCRIPT = join(PLUGIN_ROOT, 'skills', 'wf', 'scripts', 'goal.mjs');
const SLICE = 'optimize';

const wfDir = workflowDir;
const optDir = (root, slug) => join(wfDir(root, slug), 'optimize');
const statePath = (root, slug) => join(optDir(root, slug), 'state.json');
const resultsPath = (root, slug) => join(optDir(root, slug), 'results.jsonl');
const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

const writeAtomic = (file, text) => writeFileAtomic(file, text);

function gitRun(cwd, args) {
  return spawnSync('git', ['-c', 'core.longpaths=true', '-C', cwd, ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
}
function git(cwd, args) {
  const r = gitRun(cwd, args);
  return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() };
}
/**
 * A diff as git prints it, not trimmed: a hunk can end in a blank context line (" \n"), and a
 * trim cuts it, so the saved patch no longer applies. Empty when git fails.
 */
function gitDiff(cwd, args) {
  const r = gitRun(cwd, ['diff', ...args]);
  return r.status === 0 ? r.stdout || '' : '';
}
const gitOk = (cwd, args, what) => {
  const r = git(cwd, args);
  if (!r.ok) throw refuse(`${what}: git ${args.join(' ')} failed: ${r.err || r.out}`, gitFix(cwd));
  return r.out;
};

/**
 * One shell command in `cwd`, with a timeout. `env` adds variables to the environment of the command.
 * A command that times out is stopped with every process it started, so none of them runs on
 * into the next measurement. A holder of the measure lock refreshes its stamp first.
 */
function runCommand(command, cwd, timeoutMs, env = null) {
  if (measureLockHeld) refreshLock(measureLockHeld);
  const t0 = Date.now();
  const r = runShell(command, { cwd, timeoutMs: timeoutMs ?? null, env: env ? { ...process.env, ...env } : process.env });
  return { code: r.status ?? (r.timedOut ? 124 : 1), stdout: r.stdout || '', stderr: r.stderr || '', timedOut: !!r.timedOut, ms: Date.now() - t0 };
}
const tail = (text, n = 20) => String(text ?? '').split(/\r?\n/).filter((l) => l.trim()).slice(-n).join('\n');

function readFm(file) {
  if (!existsSync(file)) return null;
  const text = readFileSync(file, 'utf8');
  const p = safeParseFrontmatter(text);
  return { data: p.data, content: p.content ?? '', error: p.parseError };
}

/** One workflow record, in either layout, as readFm gives a file: { data, content, error }, or null. */
function readRecord(dir, name) {
  const doc = readDoc(dir, name);
  if (!doc) return null;
  return { data: doc.frontmatter, content: doc.body ?? '', error: doc.parseError };
}

function loadSpec(root, slug) {
  const f = readRecord(wfDir(root, slug), SPEC_FILE);
  if (!f) throw refuse(`no ${SPEC_FILE}: write the spec with /wf intake optimize first`, personFix(`The workflow ${slug} has no optimize spec. Write it with the person through /wf intake optimize; the person confirms it.`));
  const specAt = `the ${SPEC_FILE} record of ${slug}`;
  if (f.error) throw refuse(`${SPEC_FILE} does not parse: ${f.error}`, agentFix(`Repair the frontmatter of ${specAt} where the parse error points, then run the command again.`));
  const { spec, errors } = parseSpec(f.data);
  if (errors.length) throw refuse(`${SPEC_FILE}: ${errors.join('; ')}`, agentFix(`Repair the fields that the error names in ${specAt}, then run the command again.`));
  return { spec, prose: f.content.trim() };
}

const readState = (root, slug) => (existsSync(statePath(root, slug)) ? JSON.parse(readFileSync(statePath(root, slug), 'utf8')) : null);
const saveState = (root, slug, state) => writeAtomic(statePath(root, slug), `${JSON.stringify(state, null, 2)}\n`);
function readResults(root, slug) {
  const f = resultsPath(root, slug);
  if (!existsSync(f)) return [];
  return readFileSync(f, 'utf8').split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
}
function appendResult(root, slug, line) {
  mkdirSync(optDir(root, slug), { recursive: true });
  appendRecord(resultsPath(root, slug), `${JSON.stringify({ at: nowIso(), ...line })}\n`);
}
// The ideas ledger. Proposers claim ideas while a trial runs, so each change of the file
// holds a short lock of its own: a read, the change, and an atomic write.
const ideasPath = (root, slug) => join(optDir(root, slug), 'ideas.json');
/**
 * Whether the saved diffs (absolute paths) apply together, in order, on the committed code of a
 * worktree. The check reads the index, so an edit in the worktree does not change the answer.
 */
function diffsApply(wt, files) {
  return !!wt && existsSync(wt) && files.length > 0 && files.every((f) => existsSync(f)) && git(wt, ['apply', '--check', '--cached', ...files]).ok;
}
const patchesDir = (root, slug) => join(optDir(root, slug), 'patches');
const profileFile = (root, slug) => join(optDir(root, slug), 'profile.json');
const profilePatch = (root, slug) => join(optDir(root, slug), 'profile.patch');
function readIdeas(root, slug) {
  const f = ideasPath(root, slug);
  if (!existsSync(f)) return emptyIdeas();
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return emptyIdeas(); }
}
function withIdeas(root, slug, fn) {
  // The lock of a process that is gone is taken over at once (lib/file-lock.mjs).
  return withFileLockAt(join(optDir(root, slug), '.ideas.lock'), () => {
    const book = readIdeas(root, slug);
    const out = fn(book);
    writeAtomic(ideasPath(root, slug), `${JSON.stringify(book, null, 2)}\n`);
    return out;
  }, { waitMs: 10_000, pollMs: 50, busy: () => refuse('the ideas ledger is locked by another command: try again', agentFix('Wait a few seconds for the other command to end, then run the command again.')) });
}
const readProfile = (root, slug) => (existsSync(profileFile(root, slug)) ? JSON.parse(readFileSync(profileFile(root, slug), 'utf8')) : null);

// The stop request is a run file: <root>/.ai/run/<slug>/.control.json, else the workflow folder of an older run.
function readControl(root, slug) {
  const f = findRunFile(root, slug, '.control.json');
  if (!f) return null;
  try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return { action: 'stop', reason: '.control.json does not parse' }; }
}

/** The tokens of the slug since the start, from the cost ledger (lib/cost-ledger.mjs). */
function tokensSince(root, slug, startedAt) {
  const dir = wfDir(root, slug);
  if (!costFiles(dir).length) return null;
  let sum = 0;
  const t0 = Date.parse(startedAt);
  for (const row of readCostRows(dir)) {
    if (Date.parse(row.ts) < t0) continue;
    const add = (u) => { if (u) sum += Number(u.input_tokens ?? 0) + Number(u.output_tokens ?? 0); };
    add(row.main);
    for (const s of row.subagents ?? []) add(s);
  }
  return sum;
}

const indexOf = (root, slug) => readRecord(wfDir(root, slug), INDEX_NAME)?.data ?? null;
const samePath = (a, b) => {
  const n = (p) => { try { return realpathSync(p); } catch { return resolve(p); } };
  return n(a).replace(/\\/g, '/').toLowerCase() === n(b).replace(/\\/g, '/').toLowerCase();
};

/** WARNING guard: a reset runs only inside an optimize worktree: the trunk worktree, or the worktree of a branch. */
function assertWorktreePath(root, wt) {
  if (!wt || !existsSync(wt)) throw refuse(`the optimize worktree ${wt} does not exist`, personFix(`The worktree ${wt} of the loop is gone. Check git worktree list with the person: the loop cannot go on without it.`));
  if (samePath(wt, root)) throw refuse('the optimize worktree is the project root: refusing to reset it', personFix('The loop state names the project root as its worktree. Show this to the person; do not run the loop until the state names its own worktree.'));
  const top = git(wt, ['rev-parse', '--show-toplevel']);
  if (!top.ok || !samePath(top.out, wt)) throw refuse(`git does not report ${wt} as its own top level: refusing to reset it`, personFix(`${wt} is not a worktree of its own. Check git worktree list with the person; nothing is reset until it is.`));
}
const assertWorktree = (root, state) => assertWorktreePath(root, state.worktree);

/** The variables that every command of the loop gets: the shared build folder, when the spec names one. */
const envOf = (state, spec) => (spec.sharedBuild && state.buildDir ? { [spec.sharedBuild]: state.buildDir } : null);
/** The probe worktrees build in their own folder, so an instrumented build never replaces a build of a lane. */
function probeEnvOf(state, spec) {
  if (!spec.sharedBuild || !state.buildDir) return null;
  mkdirSync(`${state.buildDir}-probe`, { recursive: true });
  return { [spec.sharedBuild]: `${state.buildDir}-probe` };
}
/** The shared build folder is recorded once, beside the trunk worktree, and later commands use only that record. */
function ensureBuildDir(state, spec) {
  if (!spec.sharedBuild || state.buildDir) return false;
  state.buildDir = join(dirname(state.worktree), `${basename(state.worktree)}.build`);
  mkdirSync(state.buildDir, { recursive: true });
  return true;
}

// ---------------------------------------------------------------------------
// The measure lock: one guard and one measurement at a time, across processes.
// Two measured runs on one machine corrupt each other's numbers.
// ---------------------------------------------------------------------------
const lockPath = (root, slug) => join(optDir(root, slug), '.measure.lock');
// The measure lock that this process holds now: runCommand refreshes its stamp before each command.
let measureLockHeld = null;
/**
 * The holder of the lock, or null when no process holds it. One trial runs many commands under one
 * lock, so a process that still runs on this machine holds it however old its stamp is. The lock
 * of a dead process is stale, and so is the lock of another machine whose stamp is older than
 * three trial timeouts (lib/file-lock.mjs).
 */
function lockHolder(root, slug, trialTimeoutMs) {
  const f = lockPath(root, slug);
  let text;
  let mtimeMs;
  try { text = readFileSync(f, 'utf8'); mtimeMs = statSync(f).mtimeMs; } catch { return null; }
  if (isStaleLock(text, mtimeMs, { staleMs: trialTimeoutMs ? 3 * trialTimeoutMs : undefined })) return null;
  try { return JSON.parse(text); } catch { return null; }
}
function takeLock(root, slug, spec, lane, kind = 'trial') {
  const f = lockPath(root, slug);
  // A stale lock is moved aside and removed; a lock that another process made meanwhile stays.
  if (takeFileLock(f, { waitMs: 0, staleMs: 3 * spec.budget.trialTimeoutMs, info: { lane, kind } })) {
    measureLockHeld = f;
    return { ok: true };
  }
  const holder = lockHolder(root, slug, spec.budget.trialTimeoutMs);
  if (holder) return { ok: false, busy: true, holder, error: `a ${holder.kind ?? 'measurement'} runs on ${holder.lane ?? 'a lane'} (process ${holder.pid}, since ${holder.at}): measurements run one at a time`, fix: busyFix() };
  return { ok: false, busy: true, error: 'another measurement took the lock at the same time: measurements run one at a time', fix: busyFix() };
}
const LOCK_POLL_MS = Number(process.env.OPTIMIZE_LOCK_POLL_MS) || 1000;
const sleepMs = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
/**
 * Take the lock, and wait while `waitFor(holder)` is true, for at most one trial timeout. A probe
 * waits for any holder. A trial waits only for a probe: two trials never overlap, because the
 * driver queues them.
 */
function waitLock(root, slug, spec, lane, kind, waitFor) {
  const until = Date.now() + spec.budget.trialTimeoutMs;
  for (;;) {
    const l = takeLock(root, slug, spec, lane, kind);
    if (l.ok) return l;
    if (l.holder && !waitFor(l.holder)) return l;
    if (Date.now() >= until) return { ...l, error: `${l.error}; this ${kind} waited ${Math.round(spec.budget.trialTimeoutMs / 1000)} s for it` };
    sleepMs(LOCK_POLL_MS);
  }
}
/** Give up the measure lock. Only a lock that this process holds is removed. */
function dropLock(root, slug) {
  const f = lockPath(root, slug);
  dropFileLock(f);
  if (measureLockHeld === f) measureLockHeld = null;
}
const currentBranch = (cwd) => git(cwd, ['branch', '--show-current']).out;
const headOf = (cwd) => git(cwd, ['rev-parse', 'HEAD']).out;
/** The changed paths of the worktree, from the raw `-z` output: a trim would cut the status column. */
const dirtyPaths = (cwd) => {
  const r = spawnSync('git', ['-C', cwd, 'status', '--porcelain', '-z', '-uall'], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  const parts = (r.stdout || '').split('\0');
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const e = parts[i];
    if (e.length < 4) continue;
    out.push(e.slice(3));
    // A rename or a copy carries its source path as the next entry.
    if (e[0] === 'R' || e[0] === 'C') out.push(parts[++i]);
  }
  return out.filter(Boolean);
};
function resetTo(root, wt, commit) {
  assertWorktreePath(root, wt);
  gitOk(wt, ['reset', '--hard', commit], 'reset');
  gitOk(wt, ['clean', '-fd'], 'clean');
}
function checkout(root, state, branch) {
  if (currentBranch(state.worktree) === branch) return;
  if (dirtyPaths(state.worktree).length) {
    const on = currentBranch(state.worktree);
    throw refuse(`the worktree has uncommitted changes on ${on}: run trial on them, or discard them, before another branch takes its turn`,
      agentFix(`Run trial on the changes in ${state.worktree} on ${on}; ask the person before they are discarded.`, opt(root, state.slug, 'trial', `<id> --on ${on}`)));
  }
  gitOk(state.worktree, ['checkout', '-q', branch], 'checkout');
}

/** The metric `n` times in `cwd`. */
function measure(spec, cwd, n, command = spec.metric.command, key = spec.metric.key, env = null) {
  const values = [];
  const runs = [];
  const samples = [];
  for (let i = 0; i < n; i++) {
    const r = runCommand(command, cwd, spec.budget.trialTimeoutMs, env);
    runs.push({ code: r.code, ms: r.ms });
    if (r.timedOut) return { values, timeout: true, output: tail(r.stdout + r.stderr) };
    const s = r.code === 0 ? parseMetricSamples(r.stdout, key) : null;
    if (s === null) return { values, crashed: true, output: tail(r.stdout + r.stderr), code: r.code };
    values.push(median(s));
    samples.push(s);
  }
  return { values, median: median(values), runs, ...samplesField(samples) };
}
/** The samples of each run, kept only when a run printed more than one. The value of a run is their median. */
const samplesField = (samples) => (samples.some((s) => s.length > 1) ? { samples } : {});

// ---------------------------------------------------------------------------
// The reference worktree and paired measurement
// ---------------------------------------------------------------------------
/** The reference worktree: detached at the commit that a trial is compared with. */
const refPath = (state) => `${state.worktree}--ref`;
function refEnvOf(state, spec) {
  if (!spec.sharedBuild || !state.buildDir) return null;
  mkdirSync(`${state.buildDir}-ref`, { recursive: true });
  return { [spec.sharedBuild]: `${state.buildDir}-ref` };
}
/** Put the reference worktree at `commit`. It has its own build folder, so its binary never replaces the binary of a lane. */
function ensureRef(root, state, spec, commit) {
  const wt = refPath(state);
  if (existsSync(wt)) {
    assertWorktreePath(root, wt);
    gitOk(wt, ['checkout', '-q', '--detach', '-f', commit], 'checkout');
    gitOk(wt, ['clean', '-fd'], 'clean');
    return { ok: true, worktree: wt };
  }
  gitOk(root, ['worktree', 'add', '-q', '--detach', wt, commit], 'worktree add');
  if (spec.setup) {
    const s = runCommand(spec.setup, wt, 60 * 60_000, refEnvOf(state, spec));
    if (s.code !== 0) return { ok: false, error: `the setup command failed in ${wt} (exit ${s.code})`, output: tail(s.stdout + s.stderr), fix: specCommandFix('setup command') };
  }
  return { ok: true, worktree: wt };
}

/**
 * One paired block: a warm-up run on each side, then `n` pairs in the order A B, B A, A B, …
 * The gain of a pair is the gain of side B over side A. A is the reference; B is the trial.
 */
function pairedBlock(spec, a, b, n) {
  const one = (side) => {
    const r = runCommand(spec.metric.command, side.cwd, spec.budget.trialTimeoutMs, side.env);
    if (r.timedOut) return { timeout: true, output: tail(r.stdout + r.stderr) };
    const s = r.code === 0 ? parseMetricSamples(r.stdout, spec.metric.key) : null;
    return s === null ? { crashed: true, output: tail(r.stdout + r.stderr) } : { v: median(s), s };
  };
  const out = { ref: [], cand: [], gains: [] };
  const candSamples = [];
  for (const side of [a, b]) {
    const w = one(side);
    if (w.v === undefined) return { ...out, ...w };
  }
  for (let i = 0; i < n; i++) {
    const got = {};
    for (const s of pairOrder(i)) {
      const r = one(s === 'A' ? a : b);
      if (r.v === undefined) return { ...out, ...r };
      got[s] = r.v;
      if (s === 'B') candSamples.push(r.s);
    }
    out.ref.push(got.A);
    out.cand.push(got.B);
    out.gains.push(gainOf(spec.metric.direction, got.A, got.B));
  }
  return { ...out, median: median(out.gains), ...samplesField(candSamples) };
}

/**
 * Judge a committed change that passed the guard: the metric, the keep rule and the confirm run.
 * It fills `line` and returns { verdict, extra }. With paired measurement on, each block runs the
 * reference (the best of the lane) and the trial in turns; otherwise the trial runs alone and is
 * compared with the best value. `exact`: the guard proved the change leaves every result unchanged,
 * so a paired trial needs only min-gain (lib/optimize.mjs keepThreshold).
 */
function judge(root, state, spec, wt, env, best, line, exact = false) {
  // One noise floor for the whole trial. Each block of the trial adds its own sample for the trials after it.
  const noise = noiseFor(spec, state);
  if (spec.results) line.exact = exact;
  if (pairedActive(spec, state)) {
    const ref = ensureRef(root, state, spec, best.commit);
    if (!ref.ok) return { verdict: 'crashed', extra: { reason: ref.error, output: ref.output } };
    const A = { cwd: ref.worktree, env: refEnvOf(state, spec) };
    const B = { cwd: wt, env };
    const first = pairedBlock(spec, A, B, spec.metric.repeat);
    if (first.timeout || first.crashed) return { verdict: first.timeout ? 'timeout' : 'crashed', extra: { reason: `the metric ${first.timeout ? 'timed out' : 'did not print a number'} in a paired block`, values: first.cand, output: first.output } };
    line.values = first.cand;
    if (first.samples) line.samples = first.samples;
    line.median = median(first.cand);
    line.delta = first.median;
    line.paired = { ref: first.ref, gains: first.gains };
    pushNoise(state, first.gains);
    const bar = barOf(spec, state);
    let d = pairedDecision({ spec, best: best.value, noise, gains: first.gains, exact, bar });
    line.threshold = d.threshold;
    if (d.needConfirm) {
      const c = pairedBlock(spec, A, B, spec.metric.repeat);
      if (c.timeout || c.crashed) return { verdict: c.timeout ? 'timeout' : 'crashed', extra: { reason: 'the confirm block failed', output: c.output } };
      line.confirm = c.cand;
      Object.assign(line.paired, { confirmRef: c.ref, confirmGains: c.gains });
      pushNoise(state, c.gains);
      d = pairedDecision({ spec, best: best.value, noise, gains: first.gains, confirm: c.gains, exact, bar });
      if (d.kept) {
        line.median = median([...first.cand, ...c.cand]);
        line.delta = median([...first.gains, ...c.gains]);
      }
    }
    if (!d.kept) return { verdict: 'reverted', extra: { reason: d.wins ? 'the confirm block did not agree' : `the paired gain ${line.delta} is not above the threshold ${d.threshold}, or fewer than ${Math.max(1, first.gains.length - 1)} pairs gained` } };
    return { verdict: 'kept' };
  }
  const m = measure(spec, wt, spec.metric.repeat, undefined, undefined, env);
  if (m.timeout) return { verdict: 'timeout', extra: { reason: 'the metric timed out', values: m.values, output: m.output } };
  if (m.crashed) return { verdict: 'crashed', extra: { reason: 'the metric did not print a number', values: m.values, output: m.output } };
  line.values = m.values;
  if (m.samples) line.samples = m.samples;
  line.median = m.median;
  line.delta = gainOf(spec.metric.direction, best.value, m.median);
  pushNoise(state, m.values);
  const bar = barOf(spec, state);
  let d = keepDecision({ spec, best: best.value, noise, first: m.median, exact, bar });
  line.threshold = d.threshold;
  if (d.needConfirm) {
    const c = measure(spec, wt, spec.metric.repeat, undefined, undefined, env);
    if (c.timeout || c.crashed) return { verdict: c.timeout ? 'timeout' : 'crashed', extra: { reason: 'the confirm run failed', output: c.output } };
    line.confirm = c.values;
    pushNoise(state, c.values);
    d = keepDecision({ spec, best: best.value, noise, first: m.median, confirm: c.median, exact, bar });
    if (d.kept) {
      line.median = median([...m.values, ...c.values]);
      line.delta = gainOf(spec.metric.direction, best.value, line.median);
    }
  }
  if (!d.kept) return { verdict: 'reverted', extra: { reason: d.wins ? 'the confirm run did not agree' : `the gain ${line.delta} is not above the threshold ${d.threshold}` } };
  return { verdict: 'kept' };
}

/**
 * The ablation: each kept change of the trunk, reverted alone in the reference worktree on
 * top of the final code, and a paired block of the code without it against the final code. A
 * change whose removal costs no more than the keep threshold is weak. A revert that conflicts, or
 * a block that fails, is not checked. Nothing is removed: the person decides at verify.
 */
function runAblation(root, slug, state, spec) {
  checkout(root, state, state.trunk);
  const threshold = keepThreshold(spec, state.best.value, noiseFor(spec, state), barOf(spec, state));
  // A keep that was proven exact is weak only when its removal costs no more than min-gain.
  const exactThreshold = keepThreshold(spec, state.best.value, noiseFor(spec, state), barOf(spec, state, true));
  const results = readResults(root, slug);
  const commits = git(root, ['rev-list', '--first-parent', '--reverse', `${state.baseCommit}..${state.best.commit}`]).out.split(/\r?\n/).filter(Boolean);
  const final = { cwd: state.worktree, env: envOf(state, spec) };
  const changes = [];
  for (const commit of commits) {
    const parents = git(root, ['rev-list', '--parents', '-n', '1', commit]).out.split(' ').length - 1;
    const subject = git(root, ['log', '-1', '--format=%s', commit]).out;
    const row = results.find((x) => x.event === 'trial' && x.commit === commit);
    const trial = row?.trial ?? null;
    const c = { commit, subject, trial, gain: null, ...(exactAlways(spec) || row?.exact === true ? { exact: true } : {}) };
    changes.push(c);
    const ref = ensureRef(root, state, spec, state.best.commit);
    if (!ref.ok) { Object.assign(c, { verdict: 'not checked', reason: ref.error }); continue; }
    const rv = git(ref.worktree, ['revert', '--no-commit', ...(parents > 1 ? ['-m', '1'] : []), commit]);
    if (!rv.ok) {
      git(ref.worktree, ['revert', '--abort']);
      Object.assign(c, { verdict: 'not checked', reason: 'the revert conflicts with a later change' });
      continue;
    }
    git(ref.worktree, ['revert', '--quit']);
    const blk = pairedBlock(spec, { cwd: ref.worktree, env: refEnvOf(state, spec) }, final, spec.metric.repeat);
    if (blk.timeout || blk.crashed) { Object.assign(c, { verdict: 'not checked', reason: `the metric ${blk.timeout ? 'timed out' : 'did not print a number'}` }); continue; }
    c.gain = blk.median;
    c.verdict = ablationVerdict(c.gain, c.exact ? exactThreshold : threshold);
  }
  const lower = exactThreshold < threshold && changes.some((c) => c.exact) ? { exactThreshold } : {};
  const ablation = { at: nowIso(), threshold, ...lower, changes };
  appendResult(root, slug, { event: 'ablate', threshold, ...lower, changes: changes.map(({ commit, trial, gain, verdict, exact }) => ({ commit, trial, gain, verdict, ...(exact ? { exact } : {}) })) });
  return ablation;
}

function ablate(root, slug) {
  const state = readState(root, slug);
  if (!state) throw refuse('no baseline: nothing to check', statusFix(root, slug, 'The loop of this slug has no baseline yet: run status to see the state.'));
  if (state.finished) throw refuse('the loop is finished', agentFix('The loop is finished: run report to read what it kept.', opt(root, slug, 'report')));
  if (state.round) throw refuse('a branch round is open: run round-close first', statusFix(root, slug, 'Close the branch round first: status names round-close when the round is done, or the next trial of the round.'));
  if (state.merge) throw refuse('the merge step is open: run merge-close first', statusFix(root, slug, 'End the merge step first: status names its next action, merge-close at its end.'));
  const { spec } = loadSpec(root, slug);
  const err = consistency(root, slug, state, readResults(root, slug), spec);
  if (err) throw refuse(`state-error: ${err}`, stateErrorFix());
  state.ablation = runAblation(root, slug, state, spec);
  saveState(root, slug, state);
  return { ...optimizeStatus(root, slug), ok: true, ablation: state.ablation };
}

/** state.json and results.jsonl must agree, and the branch must sit where the loop left it, or the status is state-error. */
function consistency(root, slug, state, results, spec) {
  // A measurement in flight moves its lane and writes the ledger and the state one after the other.
  const holder = lockHolder(root, slug, spec?.budget.trialTimeoutMs);
  if (holder && holder.pid !== process.pid) return null;
  const trials = results.filter((r) => r.event === 'trial').length;
  if (trials !== state.counters.trials) return `state.json counts ${state.counters.trials} trials and results.jsonl holds ${trials}`;
  if (state.finished || !state.worktree || !existsSync(state.worktree)) return null;
  const branch = currentBranch(state.worktree);
  // A finish that stopped midway left the trunk worktree on its own branch: the next finish recovers it,
  // when the trunk branch itself is where the loop left it.
  if (finishLeft(root, state).trunkOn === branch && branch) {
    const at = refOf(root, state.trunk);
    return at && at !== state.best.commit ? `${state.trunk} is at ${at.slice(0, 12)}, and the loop left it at ${state.best.commit.slice(0, 12)}: the branch moved outside the loop` : null;
  }
  const best = laneBest(state, branch === state.trunk ? 'trunk' : branch);
  if (!best) return `the worktree is on ${branch || 'a detached HEAD'}, which is not a branch of the loop`;
  const head = headOf(state.worktree);
  if (head !== best.commit) return `HEAD of ${branch} is ${head.slice(0, 12)}, and the loop left it at ${best.commit.slice(0, 12)}: the branch moved outside the loop`;
  for (const b of state.round?.branches ?? []) {
    if (!b.worktree) continue;
    if (!existsSync(b.worktree)) return `the worktree of ${b.name} (${b.worktree}) does not exist`;
    const h = headOf(b.worktree);
    if (h !== b.best.commit) return `HEAD of ${b.name} is ${h.slice(0, 12)}, and the loop left it at ${b.best.commit.slice(0, 12)}: the branch moved outside the loop`;
  }
  return null;
}

/** One command line of the optimize script of the skill, for `next.command`. */
const commandLine = (root, slug) => (sub, rest = '') => `node "${SKILL_SCRIPT}" ${sub} "${root}" ${slug}${rest ? ` ${rest}` : ''}`;

// The fixes of the failures of this script (lib/fix.mjs): who repairs a failure, and the exact next command.
const opt = (root, slug, sub, rest = '') => commandLine(root, slug)(sub, rest);
const statusFix = (root, slug, doText = 'Run status: it names the next action and its exact command. Run that action.') => agentFix(doText, opt(root, slug, 'status'));
const baselineFix = (root, slug) => agentFix('Run baseline first: every other step of the loop starts from it.', opt(root, slug, 'baseline'));
const gitFix = (cwd) => personFix(`Git failed in ${cwd}. Look at its error and at git status in that folder, then run the command again.`);
const specCommandFix = (what) => personFix(`The ${what} of the spec failed. Look at its output with the person, repair the ${what} or the spec, then run the command again.`);
const busyFix = () => agentFix('Wait for the running measurement to end, then run the command again. Measurements run one at a time.');
const stateErrorFix = () => personFix('The loop state and the disk disagree. Show the error to the person; do not repair the branches or the state by hand.');
const leftoverFix = (what) => personFix(`${what} Check what it holds, and remove or rename it by hand only when nothing in it is needed; then run the command again.`);

/** The check command of a goal of kind optimize that is armed on the slug, or null. */
function goalCheckOf(root, slug) {
  const g = readFm(join(wfDir(root, slug), 'goal.md'));
  return g?.data?.state === 'armed' && g.data.kind === 'optimize' ? `node "${GOAL_SCRIPT}" check "${root}" ${slug}` : null;
}

/** The status with `next.command`, `next.needs` and `next.after` (lib/optimize.mjs nextSteps). */
function withSteps(root, slug, st) {
  if (!st?.next?.action) return st;
  const dirty = st.next.action === 'finish' && !!git(root, ['status', '--porcelain', '--untracked-files=no']).out;
  st.next = { ...st.next, ...nextSteps(st, { run: commandLine(root, slug), goal: goalCheckOf(root, slug), slug, dirty }) };
  return st;
}

/**
 * The status of the loop. Exported for scripts/goal.mjs (kind optimize). `next` carries the exact
 * command of the next action, what the agent supplies for it, and what it does after.
 */
export function optimizeStatus(root, slug) {
  return withSteps(root, slug, statusOf(root, slug));
}

function statusOf(root, slug) {
  const state = readState(root, slug);
  if (!state) {
    // No loop yet: a baseline is the next action only for an optimize workflow that exists.
    const type = indexOf(root, slug)?.['workflow-type'] ?? null;
    if (type !== 'optimize') {
      return failure(
        type ? `${slug} is a ${type} workflow, not an optimize workflow` : `no workflow ${slug}`,
        agentFix('Start an optimize workflow with /wf intake optimize <description>, or name an optimize slug that status lists.'),
      );
    }
    return { ok: true, state: 'stopped', reason: 'no-baseline', next: { action: 'baseline' } };
  }
  const { spec } = loadSpec(root, slug);
  const results = readResults(root, slug);
  const err = consistency(root, slug, state, results, spec);
  if (err) return { ok: true, state: 'stopped', reason: 'state-error', detail: err, next: { action: 'person', why: 'report; do not repair' } };
  const left = state.finished ? null : finishLeft(root, state);
  const recover = left && anyLeft(left) ? { recover: 'a finish stopped midway: the next finish puts its leftovers away and goes on' } : {};
  const ideas = readIdeas(root, slug);
  // A bundle of the ideas ledger joins only ideas whose last diffs apply together on the trunk.
  const canApply = (trials) => diffsApply(state.worktree, trials.map((t) => join(patchesDir(root, slug), `${t}.patch`)));
  const st = nextAction({ state, spec, control: readControl(root, slug), tokensUsed: tokensSince(root, slug, state.startedAt), ideas, pace: paceOf(results), canApply });
  // A port or a bundle has no proposer: the script applies the kept diffs, and the editor makes them by hand when they do not apply.
  if (st.next?.port) {
    const c = state.merge?.candidates.find((x) => x.name === st.next.port);
    if (c?.kind === 'bundle') {
      st.next.portOf = { kind: 'bundle', trials: c.trials, trial: c.trials[0], branch: c.branch, ideas: c.ideas, hypotheses: c.hypotheses, hypothesis: c.hypotheses.join(' | '), gain: c.gain, patches: c.patches.map((x) => join(optDir(root, slug), x)) };
      st.next.portOf.patch = st.next.portOf.patches[0];
    } else if (c) st.next.portOf = { trial: c.trial, branch: c.branch, idea: c.idea ?? null, hypothesis: c.hypothesis, gain: c.gain, patch: join(optDir(root, slug), c.patch), patches: [join(optDir(root, slug), c.patch)] };
  }
  if (st.next?.bundle) {
    const results = readResults(root, slug);
    st.next.bundleOf = st.next.bundle.map((id) => {
      const i = ideas.ideas.find((x) => x.id === id);
      return { id, target: i?.target, family: i?.family, pooled: i?.pooled, hypotheses: results.filter((r) => r.event === 'trial' && r.idea === id).map((r) => r.hypothesis?.text ?? ''), patches: (i?.patches ?? []).map((t) => join(patchesDir(root, slug), `${t}.patch`)) };
    });
  }
  // A complete loop goes on to finish; a finish that needs the person first says why.
  // Results that changed wait for the person's answer, whatever ended the loop.
  const accept = acceptPending(root, slug, state);
  const blocked = accept ? `accept-change: trial(s) ${accept.changed.join(', ')} change results; the person accepts the changed results or keeps the exact changes only (${ACCEPT_CHANGE_KEY})`
    : st.state === 'complete' ? finishBlock(root, slug, state) : null;
  return {
    ok: true,
    ...st,
    ...recover,
    ...(blocked ? { finishBlocked: blocked } : {}),
    ...(accept ? { acceptChange: accept } : {}),
    best: state.best,
    baseline: { median: state.baseline.median, noise: state.baseline.noise, ...(state.baseline.pairedNoise !== undefined ? { pairedNoise: state.baseline.pairedNoise } : {}), ...(state.baseline.instrument ? { instrument: state.baseline.instrument } : {}), noiseNow: noiseFor(spec, state), thresholdNow: thresholdNow(spec, state), ...(state.baseline.holdoutNoise !== undefined ? { holdout: state.baseline.holdout, holdoutNoise: state.baseline.holdoutNoise } : {}) },
    ...(warningsOf(spec, state).length ? { warnings: warningsOf(spec, state) } : {}),
    counters: state.counters,
    budget: { trials: spec.budget.trials, roundsMax: spec.rounds.at.length + spec.rounds.maxExtra, branches: spec.rounds.branches, width: spec.width },
    round: state.round ? { n: state.round.n, reason: state.round.reason, branches: state.round.branches.map((b) => ({ k: b.k, name: b.name, trials: b.trials, keeps: b.keeps, best: b.best.value })) } : null,
    merge: state.merge ? { ...state.merge, candidates: state.merge.candidates.map((c) => mergeView(root, slug, c, ideas, results, state.rounds.find((x) => x.n === state.merge.round)?.winner?.name ?? null)) } : null,
    rounds: state.rounds.length,
    metric: { command: spec.metric.command, unit: spec.metric.unit, direction: spec.metric.direction },
    // The convention of the loop's commits: typed subjects with the spec's type, and the subject limit of the branch.
    ...(state.commitStyle ? { commitStyle: { ...state.commitStyle, type: spec.commitType ?? null } } : {}),
    worktree: state.worktree,
    profile: spec.profile ? { mode: spec.profile === 'agent' ? 'agent' : 'command', last: state.profile ?? null, patch: existsSync(profilePatch(root, slug)) ? profilePatch(root, slug) : null } : null,
  };
}

/**
 * A merge candidate as the consider step reads it: a port or a bundle names its diff files, its
 * targets, and every idea of the ledger on those targets, with the lanes of their trials and their status.
 */
function mergeView(root, slug, c, ideas, results, winner = null) {
  if (!c.kind) return c;
  const own = c.kind === 'port' ? [c.idea] : c.ideas ?? [];
  const targets = [...new Set(own.map((id) => ideas.ideas.find((i) => i.id === id)?.target).filter(Boolean))];
  const laneOfTrial = (t) => results.find((x) => x.event === 'trial' && x.trial === t)?.branch ?? 'trunk';
  const ledger = ideas.ideas.filter((i) => targets.some((t) => normTarget(t) === normTarget(i.target)))
    .map((i) => ({ id: i.id, target: i.target, status: i.status, pooled: i.pooled, trials: i.trials.map((t) => ({ trial: t, lane: laneOfTrial(t) })) }));
  // The ideas of another lane on the same target that the winner or the trunk kept or nearly kept: a try may repeat them.
  const repeats = ledger.filter((i) => !own.includes(i.id) && ['kept', 'marginal'].includes(i.status) && i.trials.some((t) => t.lane === 'trunk' || t.lane === winner)).map((i) => i.id);
  return c.kind === 'port'
    ? { ...c, patchFile: join(optDir(root, slug), c.patch), targets, ledger, repeats }
    : { ...c, patchFiles: c.patches.map((x) => join(optDir(root, slug), x)), targets, ledger, repeats };
}

function requireNext(root, slug, action) {
  const st = optimizeStatus(root, slug);
  if (st.state !== 'running' || st.next?.action !== action) {
    const fix = st.reason === 'state-error' || st.next?.action === 'person'
      ? stateErrorFix()
      : st.state === 'running' && st.next?.command && COMMANDS.includes(st.next.action)
        ? agentFix(`The next action is ${st.next.action}, not ${action}: run it.`, st.next.command)
        : statusFix(root, slug, `The next action is ${st.next?.action ?? 'none'}, not ${action}: run status and follow its next action.`);
    throw refuse(`the next action is ${st.next?.action ?? 'none'} (${st.state}${st.reason && st.reason !== 'running' ? `: ${st.reason}` : ''}${st.detail ? `, ${st.detail}` : ''}), not ${action}`, fix);
  }
  return st;
}

// ---------------------------------------------------------------------------
// metric-check
// ---------------------------------------------------------------------------
/**
 * `metric-check`: run a metric command in the project root and say what the keep rule can resolve
 * with it. Intake runs it before the person confirms the spec, so it reads no state and writes
 * nothing. A flag overrides the field of the spec; with no spec, --cmd is needed.
 */
function metricCheck(root, slug, f) {
  const rec = readRecord(wfDir(root, slug), SPEC_FILE);
  const fm = rec && !rec.error && rec.data?.metric && typeof rec.data.metric === 'object' ? rec.data.metric : {};
  const text = (k, flag = k) => (typeof f[flag] === 'string' ? f[flag] : String(fm[k] ?? '').trim());
  const command = text('command', 'cmd');
  const again = (how) => agentFix(how, opt(root, slug, 'metric-check', '--cmd "<the metric command>"'));
  if (!command) throw refuse('metric-check needs a metric command: pass --cmd "<command>"', again('Pass the metric command of the brief.'));
  const direction = text('direction') || 'lower';
  const repeat = Number(text('repeat') || 5);
  const minGain = parseAmount(text('min-gain') || '2%');
  const timeoutMs = parseDuration(typeof f.timeout === 'string' ? f.timeout : '10m');
  if (!['lower', 'higher'].includes(direction) || !Number.isInteger(repeat) || repeat < 3 || minGain.invalid || !timeoutMs) {
    throw refuse('metric-check: --direction is lower or higher, --repeat is an integer of 3 or more, --min-gain is a number or a percent, and --timeout is a duration', again('Repair the flag that the error names, then run the command again.'));
  }
  const m = measure({ budget: { trialTimeoutMs: timeoutMs } }, root, repeat, command, text('key') || null);
  if (m.crashed || m.timeout) {
    return { ok: false, error: `the metric ${m.timeout ? 'timed out' : 'did not print a number'} in run ${m.values.length + 1}`, values: m.values, output: m.output, fix: personFix('The metric command failed. Show its output to the person and repair the command, then run the check again.') };
  }
  const noise = noiseOf(m.values);
  const threshold = Math.max(amountOf(minGain, m.median), 2 * noise);
  const instrument = instrumentOf(m.values, threshold, Number(text('coarse-steps') || 20));
  // The holdout is not run here: the check only compares its command with the metric command.
  const holdout = typeof f.holdout === 'string' ? f.holdout : String(rec?.data?.holdout?.command ?? '').trim();
  const warnings = warningsOf({ metric: { command, unit: text('unit'), stepFloor: Number(text('step-floor') || 3) }, holdout: holdout ? { command: holdout } : null }, { baseline: { instrument } });
  return {
    ok: true, command, direction, ...(holdout ? { holdout: { command: holdout, kind: holdoutKind(command, holdout) } } : {}), values: m.values, ...(m.samples ? { samples: m.samples } : {}), median: m.median,
    spread: Number((2 * noise).toPrecision(12)), noise, threshold, instrument,
    msPerRun: Math.round(m.runs.reduce((a, r) => a + r.ms, 0) / m.runs.length),
    ...(warnings.length ? { warnings } : {}),
  };
}

// ---------------------------------------------------------------------------
// baseline
// ---------------------------------------------------------------------------
function baseline(root, slug) {
  if (readState(root, slug)) throw refuse('the baseline exists: run status, or /wf loop optimize <slug> to continue', statusFix(root, slug, 'The baseline is there already: run status and go on with its next action.'));
  const { spec } = loadSpec(root, slug);
  if (!spec.confirmedBy) throw refuse(`${SPEC_FILE} has no confirmed-by: the person confirms the spec before the first trial (D3)`, personFix(`Show the spec of ${slug} to the person: only the person confirms it, and the confirmation goes in its confirmed-by field.`));
  const index = indexOf(root, slug);
  const slugBranch = String(index?.branch ?? '').trim() || currentBranch(root);
  const base = git(root, ['rev-parse', '--verify', `${slugBranch || 'HEAD'}^{commit}`]);
  if (!base.ok) throw refuse(`the slug branch ${slugBranch} does not resolve`, personFix(`The branch ${slugBranch || 'HEAD'} that the index of ${slug} names does not exist. Ask the person which branch the loop starts from.`));
  // The commits of the loop follow the convention of the branch: a branch of typed subjects needs the spec's commit-type.
  const style = commitStyleOf(git(root, ['log', `-${STYLE_SUBJECTS}`, '--no-merges', '--format=%s', base.out]).out.split(/\r?\n/));
  if (style.typed && !spec.commitType) {
    throw refuse(`${Math.round(style.share * 100)}% of the last ${style.subjects} commit subjects of ${slugBranch || 'HEAD'} read <type>: <subject>, and ${SPEC_FILE} has no commit-type`, personFix(`The commits of this repo have typed subjects, and a commit hook may refuse the loop's commits without one. Ask the person which type the loop's commits use (perf for a time or a size), write it as commit-type in the spec of ${slug}, and run the baseline again.`));
  }
  const commitStyle = { typed: style.typed, share: style.share, limit: style.limit, ...(spec.commitType ? { type: spec.commitType } : {}) };
  const wt = spec.worktree ? resolve(root, spec.worktree) : join(dirname(root), `${basename(root)}.optimize`, slug);
  const trunk = `optimize/${slug}`;
  if (existsSync(wt)) {
    if (!samePath(git(wt, ['rev-parse', '--show-toplevel']).out || '', wt) || currentBranch(wt) !== trunk) throw refuse(`${wt} exists and is not the optimize worktree of ${slug}: remove it or set worktree: in the spec`, leftoverFix(`${wt} exists and is not the worktree of this loop.`));
    if (headOf(wt) !== base.out) throw refuse(`${wt} is at ${headOf(wt).slice(0, 12)}, not at the slug branch ${base.out.slice(0, 12)}`, leftoverFix(`${wt} is a worktree of an earlier run at another commit.`));
  } else {
    mkdirSync(dirname(wt), { recursive: true });
    const has = git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${trunk}`]).ok;
    if (has) throw refuse(`the branch ${trunk} exists from another run: ask the person to delete or rename it`, leftoverFix(`The branch ${trunk} is left from another run.`));
    gitOk(root, ['worktree', 'add', '-q', '-b', trunk, wt, base.out], 'worktree add');
  }
  const build = { worktree: wt };
  ensureBuildDir(build, spec);
  const env = envOf(build, spec);
  if (spec.setup) {
    const s = runCommand(spec.setup, wt, 60 * 60_000, env);
    if (s.code !== 0) return { ok: false, error: `the setup command failed (exit ${s.code})`, output: tail(s.stdout + s.stderr), fix: specCommandFix('setup command') };
  }
  const g = runCommand(spec.guard.command, wt, spec.budget.trialTimeoutMs, env);
  if (g.code !== 0) return { ok: false, guardRed: true, error: `the guard fails at the baseline (exit ${g.code}): a loop cannot start from a red guard`, output: tail(g.stdout + g.stderr), fix: personFix('The guard of the spec fails before any change. Show its output to the person: the code or the guard is repaired first, then the baseline runs again.') };
  const m = measure(spec, wt, spec.metric.repeat, undefined, undefined, env);
  if (m.crashed || m.timeout) return { ok: false, error: `the metric ${m.timeout ? 'timed out' : 'did not print a number'} at the baseline`, output: m.output, fix: specCommandFix('metric command') };
  let holdout = null;
  let holdoutNoise = null;
  if (spec.holdout) {
    const h = measure(spec, wt, spec.metric.repeat, spec.holdout.command, null, env);
    if (h.crashed || h.timeout) return { ok: false, error: 'the holdout did not print a number at the baseline', output: h.output, fix: specCommandFix('holdout command') };
    holdout = h.median;
    holdoutNoise = noiseOf(h.values);
  }
  // An A/A block of the reference worktree against the trunk worktree, at the same commit,
  // gives the noise of a paired comparison.
  let pairedNoise = null;
  let aa = null;
  if (spec.metric.paired) {
    const ref = ensureRef(root, build, spec, base.out);
    if (!ref.ok) return { ok: false, error: ref.error, output: ref.output, fix: ref.fix };
    aa = pairedBlock(spec, { cwd: ref.worktree, env: refEnvOf(build, spec) }, { cwd: wt, env }, spec.metric.repeat);
    if (aa.timeout || aa.crashed) return { ok: false, error: 'the metric failed in the paired A/A block of the baseline', output: aa.output, fix: specCommandFix('metric command') };
    pairedNoise = noiseOf(aa.gains);
  }
  const state = newState({ slug, worktree: wt, baseCommit: base.out, values: m.values, holdoutValue: holdout, startedAt: nowIso(), slugBranch, pairedNoise, holdoutNoise, commitStyle });
  state.buildDir = build.buildDir ?? null;
  // Every value here is of one code state, so equal values and the gaps between them show the resolution of the metric.
  const instrument = instrumentOf([...m.values, ...(aa ? [...aa.ref, ...aa.cand] : [])], keepThreshold(spec, state.baseline.median, pairedNoise ?? state.baseline.noise, { exact: exactAlways(spec), paired: Number.isFinite(pairedNoise) }), spec.metric.coarseSteps);
  if (instrument) state.baseline.instrument = instrument;
  appendResult(root, slug, { event: 'baseline', commit: base.out, values: m.values, ...(m.samples ? { samples: m.samples } : {}), median: state.baseline.median, noise: state.baseline.noise, holdout, ...(holdoutNoise !== null ? { holdoutNoise } : {}), ...(aa ? { pairedNoise, aa: aa.gains } : {}), ...(instrument ? { instrument } : {}) });
  saveState(root, slug, state);
  return { ok: true, worktree: wt, branch: trunk, baseline: state.baseline, ...optimizeStatus(root, slug) };
}

// ---------------------------------------------------------------------------
// propose-context
// ---------------------------------------------------------------------------
function solutionsFor(root, spec) {
  const dir = join(root, '.ai', 'solutions');
  if (!existsSync(dir)) return [];
  const want = new Set(['optimize', ...spec.tags].map((t) => t.toLowerCase()));
  const out = [];
  const stack = [dir];
  while (stack.length && out.length < 10) {
    const d = stack.pop();
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) { stack.push(p); continue; }
      if (!e.name.endsWith('.md') || e.name === 'INDEX.md') continue;
      const f = readFm(p);
      const tags = Array.isArray(f?.data?.tags) ? f.data.tags.map((t) => String(t).toLowerCase()) : [];
      if (f?.data?.status === 'active' && tags.some((t) => want.has(t))) {
        out.push({ path: relative(root, p).replace(/\\/g, '/'), title: (/^#\s+(.+)$/m.exec(f.content) || [])[1] ?? e.name });
      }
    }
  }
  return out;
}

/** The lane that a trial or a proposer works on: `--on <lane>` when it is ready, else the lane whose turn it is. */
function laneOf(st, f) {
  const on = typeof f.on === 'string' && f.on ? f.on : st.next.on;
  const ready = st.next.ready ?? [st.next.on];
  if (!ready.includes(on)) throw refuse(`the lane ${on} cannot take a trial now; the ready lanes are: ${ready.join(', ')}`, agentFix(`Run the command again with --on set to a ready lane: ${ready.join(', ')}.`));
  return on;
}

function proposeContext(root, slug, f = {}) {
  const st = requireNext(root, slug, 'trial');
  const state = readState(root, slug);
  const { spec, prose } = loadSpec(root, slug);
  const on = laneOf(st, f);
  const wt = laneWorktree(state, on);
  if (wt === state.worktree) checkout(root, state, on);
  const lane = on === state.trunk ? 'trunk' : on;
  // A worktree that holds an edit from before a stop is a prepared trial: `trial` measures it.
  const paths = dirtyPaths(wt);
  // A new proposer of a lane releases the claims that the last proposer of the lane left with no trial.
  const ideas = paths.length ? readIdeas(root, slug) : withIdeas(root, slug, (book) => {
    book.ideas = book.ideas.filter((i) => !(i.claim === on && i.status === 'open' && !i.trials.length));
    for (const i of book.ideas) if (i.claim === on) i.claim = null;
    return book;
  });
  const digest = buildDigest({ spec, specProse: prose, state, results: readResults(root, slug), lane, solutions: lane === 'trunk' ? solutionsFor(root, spec) : [], ideas, profile: readProfile(root, slug) });
  // The start of the proposer of this lane: `trial` records the time from here to the measurement.
  // Each lane has a file of its own, because proposers run while a trial writes state.json.
  if (!paths.length) writeAtomic(proposeStamp(root, slug, laneTagOf(state, on)), `${JSON.stringify({ at: Date.now() })}\n`);
  return { ok: true, why: st.next.why, digest, prepared: paths.length ? { paths } : null };
}

// ---------------------------------------------------------------------------
// probes: the proposer's own builds and benchmarks, under the measure lock
// ---------------------------------------------------------------------------
/** `trunk`, or `r<n>b<k>` for a branch of a round. */
const laneTagOf = (state, lane) => (!lane || lane === 'trunk' || lane === state.trunk ? 'trunk' : (/--(r\d+b\d+)$/.exec(lane) || [])[1] || 'trunk');
const proposeStamp = (root, slug, tag) => join(optDir(root, slug), `.propose-${tag}.json`);
/** The probe worktree of a lane, beside the trunk worktree. Its path follows from the lane, so no write to state.json is needed. */
const probePath = (state, tag) => join(dirname(state.worktree), `${basename(state.worktree)}--probe-${tag}`);
/** The lane of a probe: the trunk, or a branch of the open round. */
function probeLane(state, f) {
  const lane = !f.on || f.on === 'trunk' ? state.trunk : String(f.on);
  if (state.finished) throw refuse('the loop is finished: no probe', agentFix('The loop is finished, and a probe has nothing to measure. Stop the research of this proposer.'));
  if (!laneBest(state, lane)) throw refuse(`${lane} is not a lane of the loop now: use the trunk or a branch of the open round`, agentFix(`Run the command again with --on trunk, or --on a branch of the open round${state.round ? `: ${state.round.branches.filter((b) => !b.pruned).map((b) => b.name).join(', ')}` : ''}.`));
  return lane;
}

/**
 * The refusal of a probe whose proposer runs past twice its propose-time, or null. The proposer
 * of a lane starts at its `propose-context` stamp. A probe is the costly work of a proposer, so
 * the refusal ends its research, and the loop goes on with the hypothesis that it returns.
 */
function proposerOverTime(root, slug, state, spec, lane) {
  const tag = laneTagOf(state, lane);
  let at = null;
  try { at = JSON.parse(readFileSync(proposeStamp(root, slug, tag), 'utf8')).at; } catch { return null; }
  const over = proposeOvertime(at, spec.budget.proposeTimeMs);
  if (!over) return null;
  appendResult(root, slug, { event: 'propose-overtime', lane: tag, ms: over.elapsedMs });
  return { ok: false, refused: true, overtime: true, lane, error: overtimeRefusal(lane, over), fix: agentFix('The proposer is past twice its propose-time: end the research, and return the hypothesis that it has now. No further probe runs for it.') };
}

function probeOpen(root, slug, f, { locked = false, proposer = false } = {}) {
  const state = readState(root, slug);
  if (!state) throw refuse('no baseline: run baseline first', baselineFix(root, slug));
  const { spec } = loadSpec(root, slug);
  const lane = probeLane(state, f);
  const over = proposer ? proposerOverTime(root, slug, state, spec, lane) : null;
  if (over) return over;
  const best = laneBest(state, lane);
  const wt = probePath(state, laneTagOf(state, lane));
  if (existsSync(wt)) {
    assertWorktreePath(root, wt);
    gitOk(wt, ['checkout', '-q', '--detach', '-f', best.commit], 'checkout');
    gitOk(wt, ['clean', '-fd'], 'clean');
    return { ok: true, lane, worktree: wt, commit: best.commit, fresh: false };
  }
  gitOk(root, ['worktree', 'add', '-q', '--detach', wt, best.commit], 'worktree add');
  if (spec.setup) {
    // The setup loads the machine, so it runs under the lock too. A caller that holds the lock passes locked.
    const l = locked ? { ok: true } : waitLock(root, slug, spec, lane, 'probe', () => true);
    if (!l.ok) return l;
    try {
      const r = runCommand(spec.setup, wt, 60 * 60_000, probeEnvOf(state, spec));
      if (r.code !== 0) return { ok: false, error: `the setup command failed in ${wt} (exit ${r.code})`, output: tail(r.stdout + r.stderr), fix: specCommandFix('setup command') };
    } finally { if (!locked) dropLock(root, slug); }
  }
  return { ok: true, lane, worktree: wt, commit: best.commit, fresh: true };
}

function probe(root, slug, f) {
  const state = readState(root, slug);
  if (!state) throw refuse('no baseline: run baseline first', baselineFix(root, slug));
  const { spec } = loadSpec(root, slug);
  const lane = probeLane(state, f);
  const tag = laneTagOf(state, lane);
  const wt = probePath(state, tag);
  if (!existsSync(wt)) throw refuse(`no probe worktree for ${lane}: run probe-open --on ${lane} first`, agentFix(`Open the probe worktree of ${lane} first, then run the probe again.`, opt(root, slug, 'probe-open', `--on ${lane === state.trunk ? 'trunk' : lane}`)));
  const command = typeof f.cmd === 'string' ? f.cmd.trim() : '';
  if (!command) throw refuse('probe needs --cmd "<command>"', agentFix('Run probe again with --cmd and the command to run in the probe worktree.', opt(root, slug, 'probe', `--on ${lane === state.trunk ? 'trunk' : lane} --cmd "<command>"`)));
  const label = (typeof f.label === 'string' && f.label.trim()) || command.slice(0, 60);
  const over = proposerOverTime(root, slug, state, spec, lane);
  if (over) return over;
  const l = waitLock(root, slug, spec, lane, 'probe', () => true);
  if (!l.ok) return l;
  try {
    const r = runCommand(command, wt, spec.budget.trialTimeoutMs, probeEnvOf(state, spec));
    appendResult(root, slug, { event: 'probe', lane: tag, label, code: r.code, ms: r.ms, ...(r.timedOut ? { timedOut: true } : {}) });
    return { ok: true, lane, worktree: wt, code: r.code, timedOut: r.timedOut, ms: r.ms, output: tail(r.stdout + r.stderr, 80) };
  } finally { dropLock(root, slug); }
}

// ---------------------------------------------------------------------------
// ideas and the profile
// ---------------------------------------------------------------------------
function ideaClaim(root, slug, f) {
  const state = readState(root, slug);
  if (!state) throw refuse('no baseline: run baseline first', baselineFix(root, slug));
  const lane = probeLane(state, f);
  const res = withIdeas(root, slug, (book) => claimIdea(book, { lane, target: f.target === true ? '' : f.target, family: f.family === true ? '' : f.family, again: typeof f.again === 'string' ? f.again : null }));
  if (res.ok) return { ok: true, lane, idea: res.idea, released: res.released };
  // The lib names the repair; the command of a claim again is filled in here.
  const on = lane === state.trunk ? 'trunk' : lane;
  const again = /--again/.test(res.fix?.do ?? '') ? ` --again "<a new reason>"` : '';
  return { ok: false, refused: true, error: res.reason, idea: res.idea ?? null, fix: { ...res.fix, command: opt(root, slug, 'idea-claim', `--on ${on} --target "<target>"${again}`) } };
}

/** Write the profile, and keep the instrumentation of the trunk probe worktree as a patch for the next profile. */
function saveProfile(root, slug, state, entries, source, ms = null) {
  const at = nowIso();
  writeAtomic(profileFile(root, slug), `${JSON.stringify({ commit: state.best.commit, at, trial: state.counters.trials, source, entries }, null, 2)}\n`);
  const wt = probePath(state, 'trunk');
  if (source === 'agent' && existsSync(wt)) {
    const d = gitDiff(wt, []);
    if (d) writeFileAtomic(profilePatch(root, slug), d);
  }
  // The value of the profiled code: a keep that moves the best far from it profiles again.
  state.profile = { commit: state.best.commit, value: state.best.value, at, trial: state.counters.trials, source, entries: entries.length };
  appendResult(root, slug, { event: 'profile', commit: state.best.commit, source, entries: entries.length, top: entries.slice(0, 5).map((e) => `${e.name} ${Math.round(e.share * 1000) / 10}%`), ...(Number.isFinite(ms) ? { ms } : {}) });
  saveState(root, slug, state);
}

/** `profile`: run the profile command of the spec in the probe worktree of the trunk. */
function profileRun(root, slug) {
  requireNext(root, slug, 'profile');
  const state = readState(root, slug);
  const { spec } = loadSpec(root, slug);
  if (spec.profile === 'agent') throw refuse('the spec names the profiler agent: the agent writes the profile with profile-record', agentFix('The profiler agent writes this profile: record it with profile-record.', opt(root, slug, 'profile-record', '--file "<profile.json>"')));
  const open = probeOpen(root, slug, { on: 'trunk' }, { locked: true });
  if (!open.ok) return open;
  const r = runCommand(spec.profile, open.worktree, spec.budget.trialTimeoutMs, probeEnvOf(state, spec));
  if (r.code !== 0) return { ok: false, error: `the profile command failed (exit ${r.code})`, output: tail(r.stdout + r.stderr), fix: specCommandFix('profile command') };
  const { entries, errors } = parseProfile(profileLines(r.stdout));
  if (!entries.length) return { ok: false, error: `the profile command printed no entry${errors.length ? `: ${errors[0]}` : ''}`, output: tail(r.stdout), fix: specCommandFix('profile command') };
  saveProfile(root, slug, state, entries, 'command', r.ms);
  return { ...optimizeStatus(root, slug), ok: true, entries: entries.length, top: entries.slice(0, 5) };
}

/** `profile-record`: the profiler agent writes its profile, or skips it with a reason. */
function profileRecord(root, slug, f) {
  requireNext(root, slug, 'profile');
  const state = readState(root, slug);
  if (typeof f.skip === 'string' && f.skip.trim()) {
    state.profile = { commit: state.best.commit, value: state.best.value, at: nowIso(), trial: state.counters.trials, source: 'skipped', entries: 0, skipped: f.skip.trim() };
    appendResult(root, slug, { event: 'profile', commit: state.best.commit, source: 'skipped', reason: f.skip.trim() });
    saveState(root, slug, state);
    return { ...optimizeStatus(root, slug), ok: true, skipped: true };
  }
  const file = typeof f.file === 'string' ? resolve(root, f.file) : null;
  if (!file || !existsSync(file)) throw refuse('profile-record needs --file <json> with the entries, or --skip "<reason>"', agentFix('Write the entries of the profile to a JSON file and pass it with --file, or skip the profile with --skip and the reason.', opt(root, slug, 'profile-record', '--file "<profile.json>"')));
  let input;
  try { input = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { throw refuse(`the profile file does not parse: ${e.message}`, agentFix(`Repair the JSON of ${file} where the parse error points, then run profile-record again.`, opt(root, slug, 'profile-record', `--file "${file}"`))); }
  const { entries, errors } = parseProfile(input);
  if (!entries.length) return { ok: false, error: `the profile holds no valid entry${errors.length ? `: ${errors[0]}` : ''}`, fix: agentFix(`Repair the entries of ${file} that the error names, then run profile-record again.`, opt(root, slug, 'profile-record', `--file "${file}"`)) };
  saveProfile(root, slug, state, entries, 'agent');
  return { ...optimizeStatus(root, slug), ok: true, entries: entries.length, ignored: errors.length };
}

/** Remove the probe worktree of each tag. The instrumentation in it is reset first, so git removes it without --force. */
function removeProbes(root, state, tags, out) {
  for (const tag of tags) {
    const wt = probePath(state, tag);
    if (!existsSync(wt)) continue;
    try { assertWorktreePath(root, wt); resetTo(root, wt, 'HEAD'); } catch { /* removeWorktree reports it */ }
    const res = removeWorktree(root, wt);
    if (res.removed) out.removed.push(wt);
    else out.kept.push({ path: wt, reason: res.reason });
  }
}
/** The tags of the probe worktrees that exist beside the trunk worktree. */
function probeTags(state) {
  const dir = dirname(state.worktree);
  const pre = `${basename(state.worktree)}--probe-`;
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((n) => n.startsWith(pre)).map((n) => n.slice(pre.length));
}

// ---------------------------------------------------------------------------
// trial
// ---------------------------------------------------------------------------
function trial(root, slug, id, f) {
  if (!id) throw refuse('trial needs a hypothesis id', agentFix('Run trial again with the id of the hypothesis as its first argument after the slug.', opt(root, slug, 'trial', `<id>${typeof f.on === 'string' ? ` --on ${f.on}` : ''}`)));
  const st = requireNext(root, slug, 'trial');
  const state = readState(root, slug);
  const { spec } = loadSpec(root, slug);
  const laneName = laneOf(st, f);
  const wt = laneWorktree(state, laneName);
  assertWorktreePath(root, wt);
  const isTrunk = laneName === state.trunk;
  if (currentBranch(wt) !== laneName) throw refuse(`the worktree is on ${currentBranch(wt)}, and this trial runs on ${laneName}: run propose-context first`, agentFix(`Run propose-context for ${laneName} first: it puts the worktree on the lane. Then run the trial again.`, opt(root, slug, 'propose-context', `--on ${laneName}`)));
  if (ensureBuildDir(state, spec)) saveState(root, slug, state);
  const env = envOf(state, spec);
  const round = state.round;
  const branch = isTrunk ? null : round.branches.find((b) => b.name === laneName);
  const best = isTrunk ? state.best : branch.best;
  const hf = f['hypothesis-file'] ? resolve(root, f['hypothesis-file']) : null;
  // A port or a bundle has no proposer: with no hypothesis given, the text names the trials whose diffs it makes again.
  const text = (hf && existsSync(hf) ? readFileSync(hf, 'utf8').trim() : String(f.hypothesis === true ? '' : f.hypothesis ?? '').trim())
    || reuseText({ port: st.next.port ? state.merge?.candidates.find((c) => c.name === st.next.port) : null, bundle: Array.isArray(st.next.bundle) ? st.next.bundle : null, bundleOf: st.next.bundleOf ?? [] });
  const hypothesis = { id, text, expected: String(f.expected === true ? '' : f.expected ?? '').trim() || (st.next.portOf?.gain !== undefined ? String(st.next.portOf.gain) : '') };
  const n = state.counters.trials + 1;
  const line = { event: 'trial', trial: n, round: isTrunk ? null : round.n, branch: isTrunk ? null : laneName, hypothesis, values: [], median: null, delta: null, noise: noiseFor(spec, state), guard: null };
  const stamp = proposeStamp(root, slug, laneTagOf(state, laneName));
  if (existsSync(stamp)) {
    try { line.prepareMs = Date.now() - JSON.parse(readFileSync(stamp, 'utf8')).at; } catch { /* no time */ }
    rmSync(stamp, { force: true });
  }
  // A port applies a kept idea of a branch that was not merged again; a bundle tries marginal ideas together.
  const mg = state.merge;
  const port = st.next.port ? mg?.candidates.find((c) => c.name === st.next.port) ?? null : null;
  const bundle = Array.isArray(st.next.bundle) ? st.next.bundle : null;
  // The near misses of the winner are a port of several diffs.
  const nearSet = port?.kind === 'bundle';
  if (port) line.port = nearSet ? { round: mg.round, trials: port.trials, branch: port.branch, kind: 'bundle' } : { round: mg.round, trial: port.trial, branch: port.branch };
  if (bundle) line.bundle = bundle;
  // `--apply` makes the change of a port or a bundle from its saved diffs. A diff that does not
  // apply leaves the worktree as it was and records no trial: the editor then makes the change by hand.
  if (f.apply === true && (port || bundle) && !dirtyPaths(wt).length) {
    const book = bundle ? readIdeas(root, slug) : null;
    const files = port
      ? (port.patches ?? [port.patch]).map((x) => join(optDir(root, slug), x))
      : bundle.map((id) => book.ideas.find((i) => i.id === id)?.patches?.at(-1)).filter((t) => t !== undefined).map((t) => join(patchesDir(root, slug), `${t}.patch`));
    const a = files.length && files.every((x) => existsSync(x)) ? git(wt, ['apply', '--3way', ...files]) : { ok: false, err: 'a saved diff is missing' } /* internal */;
    if (!a.ok) {
      resetTo(root, wt, best.commit);
      return { ok: false, apply: 'failed', error: `the saved diffs do not apply: ${tail(`${a.out ?? ''}\n${a.err ?? ''}`)}`, next: st.next, fix: agentFix(`Make the change of the saved diffs by hand in ${wt}, then run the trial again without --apply.`, opt(root, slug, 'trial', `${id} --on ${laneName}`)) };
    }
    line.applied = files.map((x) => basename(x));
  }
  const bundleSum = bundle ? Number(readIdeas(root, slug).ideas.filter((i) => bundle.includes(i.id)).reduce((s, i) => s + (i.pooled?.mean ?? 0), 0).toPrecision(6)) : null;
  // The idea of the trial: --idea, the idea of a port, or the claim in flight of its lane (a trial that waited through a stop).
  const ideaId = port ? (nearSet ? null : port.idea) : bundle ? null
    : typeof f.idea === 'string' && f.idea ? f.idea : readIdeas(root, slug).ideas.find((i) => i.claim === laneName)?.id ?? null;
  if (ideaId) line.idea = ideaId;
  let appended = false;
  /**
   * A step that fails after the commit (a git command, the ideas ledger, a write) would leave the
   * lane one commit ahead of state.json. The lane goes back to its best, and the trial is
   * recorded as crashed, so the lane, the state and the ledger agree.
   */
  const crash = (e) => {
    const error = e?.message ?? String(e);
    let fresh = null;
    try { fresh = readState(root, slug); } catch { /* the state is written below */ }
    fresh ??= state;
    let resetError = '';
    try { resetTo(root, wt, best.commit); } catch (r) { resetError = `; the reset of ${wt} failed too: ${r.message}`; }
    if (fresh.counters.trials < n) {
      fresh.counters.trials = n;
      if (isTrunk) { fresh.counters.trunkTrials++; fresh.counters.sinceCheckpoint++; fresh.counters.streak++; } else {
        const b = fresh.round?.branches.find((x) => x.name === laneName);
        if (b) b.trials++;
      }
      if (!appended) appendResult(root, slug, { ...line, verdict: 'crashed', reason: `the trial failed after its commit: ${error}` });
      saveState(root, slug, fresh);
    }
    const fix = resetError
      ? personFix(`The trial failed after its commit, and the lane ${wt} could not go back to its best. Show the error to the person; do not reset the worktree by hand.`)
      : statusFix(root, slug, 'The trial is recorded as crashed, and its lane is back at its best. Run status and go on with its next action.');
    return { ok: false, trial: n, lane: isTrunk ? 'trunk' : laneName, verdict: 'crashed', error: `${error}${resetError}`, fix };
  };
  const finish = (verdict, extra = {}) => {
    try { return record(verdict, extra); } catch (e) { return crash(e); }
  };
  const record = (verdict, extra) => {
    Object.assign(line, { verdict, ...extra });
    if (verdict === 'kept' && port) line.additive = nearSet ? { measured: line.delta, sum: port.gain } : { measured: line.delta, alone: port.gain };
    if (verdict === 'kept' && bundle) line.additive = { measured: line.delta, sum: bundleSum };
    // A kept change, and a reverted change with a real gain, keep their diff: a port or a bundle can use it.
    const keepPatch = !!line.commit && (verdict === 'kept' || (verdict === 'reverted' && Number.isFinite(line.delta) && line.delta > 0));
    if (keepPatch) {
      mkdirSync(patchesDir(root, slug), { recursive: true });
      writeFileAtomic(join(patchesDir(root, slug), `${n}.patch`), gitDiff(wt, [`${line.commit}~1`, line.commit]));
      line.patch = `patches/${n}.patch`;
    }
    if (ideaId) withIdeas(root, slug, (book) => settleIdea(book, ideaId, { trial: n, verdict, gain: line.delta, patch: keepPatch, cause: line.cause ?? null }));
    countCommitRefusal(state, line);
    const together = bundle ?? (nearSet ? port.ideas ?? [] : null);
    if (together?.length && verdict === 'kept') withIdeas(root, slug, (book) => { for (const i of book.ideas) if (together.includes(i.id)) { i.status = 'bundled'; i.trials.push(n); } });
    // A set of ideas that was tried together is not tried again as a bundle of the trunk.
    if (nearSet && port.ideas?.length) state.bundlesTried = [...(state.bundlesTried ?? []), [...port.ideas].sort().join(',')];
    if (verdict !== 'kept') resetTo(root, wt, best.commit);
    state.counters.trials = n;
    if (port) {
      // A port counts against budget.trials. It is not a hypothesis of the trunk, so the plateau streak does not change.
      port.verdict = verdict;
      if (line.reason) port.reason = line.reason;
    } else if (isTrunk) {
      // A scheduled round that did not fit in the time left is used up, and the line records it.
      if (st.next.skipRound !== undefined && !state.schedule.used.includes(st.next.skipRound)) {
        state.schedule.used.push(st.next.skipRound);
        line.skippedRound = { point: st.next.skipRound, why: st.next.why };
      }
      state.counters.trunkTrials++;
      state.counters.sinceCheckpoint++;
      state.counters.streak = verdict === 'kept' ? 0 : state.counters.streak + 1;
      if (bundle) state.bundlesTried = [...(state.bundlesTried ?? []), [...bundle].sort().join(',')];
    } else {
      branch.trials++;
    }
    appendResult(root, slug, line);
    appended = true;
    if (port && !mg.order.some((name) => !mg.candidates.find((c) => c.name === name).verdict)) closeMerge(root, slug, state, spec, 'not tried');
    saveState(root, slug, state);
    return { ok: true, trial: n, lane: isTrunk ? 'trunk' : laneName, verdict, reason: line.reason ?? null, median: line.median, delta: line.delta, threshold: line.threshold ?? null, best: isTrunk ? state.best : branch.best, ...(line.output ? { output: line.output } : {}), next: optimizeStatus(root, slug).next };
  };
  if (!dirtyPaths(wt).length) return finish('rejected', { reason: 'the worktree holds no change' });
  // The format command runs before the path check, so the check sees each file that it changes.
  if (spec.format) {
    const fr = runCommand(spec.format, wt, spec.budget.trialTimeoutMs, env);
    if (fr.code !== 0) return finish('rejected', { reason: `the format command failed (exit ${fr.code})`, output: tail(fr.stdout + fr.stderr) });
  }
  const paths = dirtyPaths(wt);
  if (!paths.length) return finish('rejected', { reason: 'the worktree holds no change after the format command' });
  const auto = commandFiles([spec.metric.command, spec.guard.command, spec.holdout?.command, spec.format, spec.exact?.command, spec.compare?.command], (p) => existsSync(join(wt, p)));
  const bad = pathViolations(paths, spec, auto);
  if (bad.length) return finish('rejected', { reason: `path check: ${bad.map((b) => `${b.path} (${b.reason})`).join(', ')}`, paths });
  gitOk(wt, ['add', '-A'], 'add');
  // The repo hooks run on this commit. A hook that refuses it rejects the trial. The loop never
  // skips the hooks, because the commits of finish must pass the same hooks. The subject follows
  // the commit convention of the branch.
  const c = git(wt, ['commit', '-q', '-m', trialSubject(commitStyleFor(spec, state), { id, n, text })]);
  if (!c.ok) return finish('rejected', { reason: 'the commit was refused', cause: 'hook', paths, output: tail(`${c.out}\n${c.err}`) });
  try {
    line.commit = headOf(wt);
    line.paths = paths;
    // The time of the guard and the measurement goes on the line: the schedule fits a round in the time left with it.
    const t0 = Date.now();
    const g = runCommand(spec.guard.command, wt, spec.budget.trialTimeoutMs, env);
    line.guard = g.code === 0 ? 'pass' : 'fail';
    if (g.timedOut) return finish('timeout', { reason: 'the guard timed out', output: tail(g.stdout + g.stderr) });
    if (g.code !== 0) return finish('reverted', { reason: `the guard failed (exit ${g.code})`, output: tail(g.stdout + g.stderr) });
    const exact = provedExact(spec, wt, env, line);
    const j = judge(root, state, spec, wt, env, best, line, exact);
    line.ms = Date.now() - t0;
    if (j.verdict !== 'kept') return finish(j.verdict, j.extra);
    const kept = { commit: line.commit, value: line.median, trial: n, reachedAt: n };
    if (isTrunk) state.best = kept;
    else {
      // A branch whose every keep is exact takes the exact bar at the merge step and the prune.
      branch.exact = (branch.keeps === 0 || branch.exact === true) && exact;
      branch.best = kept;
      branch.keeps++;
    }
    state.counters.keeps++;
    return finish('kept');
  } catch (e) {
    return crash(e);
  }
}

// ---------------------------------------------------------------------------
// branch rounds
// ---------------------------------------------------------------------------
function roundOpen(root, slug) {
  const st = requireNext(root, slug, 'round-open');
  const state = readState(root, slug);
  const { spec } = loadSpec(root, slug);
  assertWorktree(root, state);
  if (dirtyPaths(state.worktree).length) throw refuse('the worktree has uncommitted changes: a round forks from the trunk best only', agentFix(`Run trial on the changes in ${state.worktree} first; ask the person before they are discarded. Then open the round again.`, opt(root, slug, 'trial', `<id> --on ${state.trunk}`)));
  const n = state.rounds.length + 1;
  const point = st.next.point;
  const reason = point === 'extra' || /^plateau/.test(st.next.why ?? '') ? 'plateau' : 'schedule';
  // Each branch gets its own worktree beside the trunk worktree, so the branches can be edited at the same time.
  const branches = [];
  for (let k = 1; k <= spec.rounds.branches; k++) {
    const name = branchNameOf(slug, n, k);
    const worktree = join(dirname(state.worktree), `${basename(state.worktree)}--r${n}b${k}`);
    if (git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${name}`]).ok) throw refuse(`the branch ${name} exists: a branch of round ${n} from another run. Ask the person.`, leftoverFix(`The branch ${name} is left from another run.`));
    if (existsSync(worktree)) throw refuse(`${worktree} exists: a worktree of round ${n} from another run. Ask the person.`, leftoverFix(`The worktree ${worktree} is left from another run.`));
    branches.push({ k, name, worktree, best: { ...state.best, reachedAt: 0 }, trials: 0, keeps: 0 });
  }
  // Each branch starts at its own hot spot of the profile.
  const prof = readProfile(root, slug);
  if (prof?.entries?.length) {
    const seeds = seedsOf(prof.entries, readIdeas(root, slug), state.best.value, keepThreshold(spec, state.best.value, noiseFor(spec, state), barOf(spec, state, exactAlways(spec))), branches.length);
    branches.forEach((b, i) => { if (seeds[i]) b.seed = seeds[i]; });
  }
  if (ensureBuildDir(state, spec)) saveState(root, slug, state);
  const env = envOf(state, spec);
  const undo = () => {
    for (const b of branches) {
      if (removeWorktree(root, b.worktree).removed) git(root, ['branch', '-D', b.name]);
      else (state.leftovers ??= []).push({ path: b.worktree, branch: b.name });
    }
    saveState(root, slug, state);
  };
  for (const b of branches) {
    gitOk(root, ['branch', b.name, state.best.commit], 'branch');
    const w = git(root, ['worktree', 'add', '-q', b.worktree, b.name]);
    if (!w.ok) { undo(); throw refuse(`git worktree add ${b.worktree} failed: ${w.err}`, gitFix(root)); }
    if (spec.setup) {
      const s = runCommand(spec.setup, b.worktree, 60 * 60_000, env);
      if (s.code !== 0) { undo(); return { ok: false, error: `the setup command failed in ${b.worktree} (exit ${s.code})`, output: tail(s.stdout + s.stderr), fix: specCommandFix('setup command') }; }
    }
  }
  state.version = STATE_VERSION;
  state.round = { n, reason, point, why: st.next.why, branchTrials: spec.rounds.branchTrials, openedAtTrial: state.counters.trials, from: state.best.commit, fromValue: state.best.value, branches };
  if (point === 'extra') state.extraRounds++;
  else state.schedule.used.push(point);
  // The value at the fork and the seed of each branch: the mechanism report measures a round and its seeds with them.
  const seeds = Object.fromEntries(branches.filter((b) => b.seed).map((b) => [b.name, b.seed]));
  appendResult(root, slug, { event: 'round-open', round: n, reason, why: st.next.why, from: state.best.commit, fromValue: state.best.value, branches: branches.map((b) => b.name), ...(Object.keys(seeds).length ? { seeds } : {}) });
  saveState(root, slug, state);
  return { ok: true, round: n, reason, why: st.next.why, branches: branches.map((b) => b.name), branchTrials: spec.rounds.branchTrials, next: optimizeStatus(root, slug).next };
}

/**
 * Prune a branch that trails the leader with no keep. Its worktree and its branch go; its
 * other trials go to a new branch forked from the best of the leader, with the next free seed.
 */
function prune(root, slug) {
  const st = requireNext(root, slug, 'prune');
  const state = readState(root, slug);
  const { spec } = loadSpec(root, slug);
  const r = state.round;
  const b = r.branches.find((x) => x.name === st.next.branch);
  const leader = pickWinner({ branches: r.branches.filter((x) => !x.pruned) }, spec.metric.direction);
  if (!b || !leader) throw new Error(`prune: ${st.next.branch} or the leader of round ${r.n} is missing`); /* defect */
  if (existsSync(b.worktree) && dirtyPaths(b.worktree).length) resetTo(root, b.worktree, b.best.commit);
  const res = removeWorktree(root, b.worktree);
  if (res.removed) git(root, ['branch', '-D', b.name]);
  else (state.leftovers ??= []).push({ path: b.worktree, branch: b.name, reason: res.reason });
  removeProbes(root, state, [`r${r.n}b${b.k}`], { removed: [], kept: [] });
  const left = (b.limit ?? r.branchTrials) - b.trials;
  Object.assign(b, { pruned: true, limit: b.trials, worktree: null });
  // The removed worktree is out of state.json before the fork is made, so a failed fork leaves a state that agrees with the disk.
  saveState(root, slug, state);
  const k = Math.max(...r.branches.map((x) => x.k)) + 1;
  const name = branchNameOf(slug, r.n, k);
  const worktree = join(dirname(state.worktree), `${basename(state.worktree)}--r${r.n}b${k}`);
  if (git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${name}`]).ok || existsSync(worktree)) throw refuse(`${name} or ${worktree} exists from another run. Ask the person.`, leftoverFix(`The branch ${name} or the worktree ${worktree} is left from another run.`));
  gitOk(root, ['branch', name, leader.best.commit], 'branch');
  // A fork that fails goes again, as roundOpen undoes its branches: the round goes on without it.
  const undo = () => {
    if (removeWorktree(root, worktree).removed) git(root, ['branch', '-D', name]);
    else (state.leftovers ??= []).push({ path: worktree, branch: name });
    saveState(root, slug, state);
  };
  const w = git(root, ['worktree', 'add', '-q', worktree, name]);
  if (!w.ok) { undo(); return { ok: false, error: `git worktree add ${worktree} failed: ${w.err}`, fix: gitFix(root) }; }
  if (spec.setup) {
    const s = runCommand(spec.setup, worktree, 60 * 60_000, envOf(state, spec));
    if (s.code !== 0) { undo(); return { ok: false, error: `the setup command failed in ${worktree} (exit ${s.code})`, output: tail(s.stdout + s.stderr), fix: specCommandFix('setup command') }; }
  }
  const prof = readProfile(root, slug);
  const used = new Set(r.branches.filter((x) => !x.pruned).map((x) => x.seed).filter(Boolean));
  const seeds = prof?.entries?.length ? seedsOf(prof.entries, readIdeas(root, slug), leader.best.value, keepThreshold(spec, leader.best.value, noiseFor(spec, state), barOf(spec, state, exactAlways(spec))), r.branches.length + 1) : [];
  const seed = seeds.find((x) => x && !used.has(x)) ?? null;
  r.branches.push({ k, name, worktree, best: { ...leader.best, reachedAt: 0 }, trials: 0, keeps: 0, limit: left, forkedFrom: leader.name, ...(seed ? { seed } : {}) });
  appendResult(root, slug, { event: 'prune', round: r.n, branch: b.name, into: name, from: leader.name, trials: left, ...(seed ? { seed } : {}) });
  saveState(root, slug, state);
  return { ...optimizeStatus(root, slug), ok: true, pruned: b.name, into: name, from: leader.name, trials: left, seed };
}

function runCheckpoint(root, slug, state, spec) {
  if (!spec.holdout) return { ran: false };
  checkout(root, state, state.trunk);
  const h = measure(spec, state.worktree, spec.metric.repeat, spec.holdout.command, null, envOf(state, spec));
  const value = h.crashed || h.timeout ? null : h.median;
  const regressed = value === null || holdoutRegressed(spec, state.baseline.holdout, value, state.baseline.holdoutNoise ?? 0);
  const since = state.lastCheckpoint?.trial ?? 0;
  state.counters.sinceCheckpoint = 0;
  if (regressed) {
    state.stopped = { reason: 'holdout-regression', detail: value === null ? 'the holdout did not print a number' : `the holdout is ${value} against the baseline ${state.baseline.holdout}; trials ${since + 1} to ${state.counters.trials}`, at: nowIso() };
  } else state.lastCheckpoint = { trial: state.counters.trials, ok: true, value, best: { ...state.best } };
  appendResult(root, slug, { event: 'checkpoint', trial: state.counters.trials, value, baseline: state.baseline.holdout, ok: !regressed });
  return { ran: true, value, ok: !regressed };
}

/**
 * `resume`: go on after a stop that the loop stored, a plateau or a holdout regression. The person
 * first raises the budget or changes the spec; `status` then says whether the loop runs again.
 * `--revert` first puts the trunk back at its best of the last good checkpoint, and the trials
 * kept after that checkpoint leave the trunk, so finish does not commit them.
 */
function resumeLoop(root, slug, f) {
  const state = readState(root, slug);
  if (!state) throw refuse('no baseline: run baseline first', baselineFix(root, slug));
  if (state.finished) throw refuse('the loop is finished: nothing to resume', agentFix('The loop is finished: run report to read what it kept.', opt(root, slug, 'report')));
  const stop = state.stopped;
  if (!stop) return { ...optimizeStatus(root, slug), ok: true, resumed: null, note: 'the loop has no stored stop: status names the next action' };
  const out = { resumed: stop.reason };
  const event = { event: 'resume', reason: stop.reason };
  if (f.revert === true) {
    if (state.round || state.merge) throw refuse('a round or a merge step is open: resume --revert works on the trunk only', personFix('A revert works on the trunk only, while no round or merge step is open. Ask the person whether to resume without --revert.'));
    const cp = state.lastCheckpoint ?? { trial: 0 };
    const to = cp.best ?? (cp.trial ? null : { commit: state.baseCommit, value: state.baseline.median, trial: 0, reachedAt: 0 });
    if (!to) throw refuse(`the checkpoint of trial ${cp.trial} holds no commit: finish, or resume without --revert`, personFix(`The last good checkpoint holds no commit to revert to. Ask the person: finish the loop as it is, or resume without --revert.`));
    assertWorktree(root, state);
    checkout(root, state, state.trunk);
    resetTo(root, state.worktree, to.commit);
    state.best = { ...to };
    // The kept trials after the checkpoint are no longer in the trunk code.
    event.reverted = to.commit;
    event.dropped = readResults(root, slug).filter((r) => r.event === 'trial' && r.verdict === 'kept' && r.trial > cp.trial).map((r) => r.trial);
    out.reverted = to.commit;
    out.dropped = event.dropped;
  }
  // The person chose to go on after a plateau: the count of plateau rounds with no gain starts again.
  if (stop.reason === 'plateau') state.dryRounds = 0;
  // The person repaired the hook or the spec: the count of refusals in a row starts again.
  if (stop.reason === 'hook') state.hookStreak = 0;
  state.stopped = null;
  appendResult(root, slug, event);
  saveState(root, slug, state);
  return { ...optimizeStatus(root, slug), ok: true, ...out };
}

function roundClose(root, slug) {
  requireNext(root, slug, 'round-close');
  const state = readState(root, slug);
  const { spec } = loadSpec(root, slug);
  assertWorktree(root, state);
  const r = state.round;
  const winner = pickWinner(r, spec.metric.direction);
  // The value of the round base: the trunk does not move while a round is open.
  const base = r.fromValue ?? state.best.value;
  checkout(root, state, state.trunk);
  if (winner) {
    gitOk(state.worktree, ['merge', '-q', '--ff-only', winner.best.commit], 'fast-forward');
    state.best = { ...winner.best };
    state.digestFrom = { trial: state.counters.trials, round: r.n, branch: winner.name, merged: [] };
  }
  // The merge step (F): each other branch whose kept gain passes the threshold is a candidate. A
  // test merge onto the new trunk, which touches no worktree, finds the candidates that conflict.
  const results = readResults(root, slug);
  const changed = (commit) => git(root, ['diff', '--name-only', r.from, commit]).out.split(/\r?\n/).filter(Boolean);
  const winnerPaths = winner ? changed(winner.best.commit) : [];
  const candidates = mergeCandidates(r, winner, spec, base, noiseFor(spec, state), barOf(spec, state)).map((b) => {
    const paths = changed(b.best.commit);
    const conflict = !git(root, ['merge-tree', '--write-tree', state.best.commit, b.best.commit]).ok;
    return {
      name: b.name, k: b.k, commit: b.best.commit, value: b.best.value, gain: gainOf(spec.metric.direction, base, b.best.value),
      hypotheses: results.filter((x) => x.event === 'trial' && x.round === r.n && x.branch === b.name && x.verdict === 'kept').map((x) => x.hypothesis?.text ?? ''),
      paths, shared: paths.filter((p) => winnerPaths.includes(p)), conflict,
      ...(conflict ? { decision: 'skip', reason: 'conflict', verdict: 'skipped' } : {}),
    };
  });
  // Each kept trial of a branch that did not win, and that no merge candidate can bring in whole,
  // is a port candidate: its saved diff can be applied again on the trunk code. A diff that does not
  // apply to the new trunk is skipped as a conflict.
  const whole = new Set(candidates.filter((c) => !c.conflict).map((c) => c.name));
  const ports = spec.rounds.merge === 'off' ? [] : results.filter((x) => x.event === 'trial' && x.round === r.n && x.branch && x.branch !== winner?.name && !whole.has(x.branch) && x.verdict === 'kept' && x.patch).map((x) => {
    const file = join(optDir(root, slug), x.patch);
    const conflict = !existsSync(file) || !git(state.worktree, ['apply', '--check', file]).ok;
    return {
      kind: 'port', name: `t${x.trial}`, trial: x.trial, branch: x.branch, idea: x.idea ?? null, hypothesis: x.hypothesis?.text ?? '', patch: x.patch, gain: x.delta, paths: x.paths ?? [], conflict,
      ...(conflict ? { decision: 'skip', reason: 'conflict', verdict: 'skipped' } : {}),
    };
  });
  // The near misses of the winner: its reverted trials with a gain above 0. They were measured
  // on the code that is now the trunk, so their saved diffs apply as they are, and together they can pass.
  const near = winner && spec.rounds.merge !== 'off'
    ? nearMisses(results, r.n, winner.name, (patches) => diffsApply(state.worktree, patches.map((x) => join(optDir(root, slug), x))))
    : [];
  const bundles = near.length ? [{
    kind: 'bundle', name: `n${r.n}`, trials: near.map((x) => x.trial), branch: winner.name, ideas: near.map((x) => x.idea).filter(Boolean),
    hypotheses: near.map((x) => x.hypothesis?.text ?? ''), patches: near.map((x) => x.patch), gains: near.map((x) => x.delta),
    gain: Number(near.reduce((s, x) => s + x.delta, 0).toPrecision(6)), paths: [...new Set(near.flatMap((x) => x.paths ?? []))], conflict: false,
  }] : [];
  // The branch worktrees go first: git does not delete a branch that a worktree holds. A prepared
  // trial that was not measured is discarded with its worktree.
  const removed = [];
  for (const b of r.branches) {
    if (!b.worktree) continue;
    if (existsSync(b.worktree) && dirtyPaths(b.worktree).length) resetTo(root, b.worktree, b.best.commit);
    const res = removeWorktree(root, b.worktree);
    if (res.removed) removed.push(b.worktree);
    else (state.leftovers ??= []).push({ path: b.worktree, branch: b.name, reason: res.reason });
  }
  const probes = { removed: [], kept: [] };
  removeProbes(root, state, r.branches.map((b) => `r${r.n}b${b.k}`), probes);
  removed.push(...probes.removed);
  for (const k of probes.kept) (state.leftovers ??= []).push(k);
  // CAUTION: delete only the branches that state.json lists for this round, by their exact names.
  // A candidate keeps its branch until the merge step ends.
  const deleted = [];
  for (const b of r.branches) {
    if (candidates.some((c) => c.name === b.name)) continue;
    if (git(root, ['branch', '-D', b.name]).ok) deleted.push(b.name);
  }
  state.counters.streak = 0;
  // The plateau stop counts the plateau rounds in a row with no winner.
  countDryRound(state, r, winner);
  const summary = { n: r.n, reason: r.reason, from: r.from, winner: winner ? { k: winner.k, name: winner.name, value: winner.best.value, commit: winner.best.commit } : null, branches: r.branches.map((b) => ({ k: b.k, trials: b.trials, keeps: b.keeps, best: b.best.value })), merged: [] };
  state.rounds.push(summary);
  state.round = null;
  // A plateau round with no winner stops the loop when max-extra such rounds in a row found nothing.
  const dry = dryRoundsOf(state);
  if (!winner && r.reason === 'plateau' && dry >= Math.max(1, spec.rounds.maxExtra)) {
    state.stopped = { reason: 'plateau', detail: `the trunk found no gain in ${spec.budget.plateau} trials, and no branch of round ${r.n} beat it${dry > 1 ? `: ${dry} plateau rounds in a row found no gain` : ''}`, at: nowIso() };
  }
  appendResult(root, slug, { event: 'round-close', round: r.n, winner: summary.winner, branches: summary.branches, candidates: candidates.map((c) => ({ name: c.name, gain: c.gain, conflict: c.conflict })), ports: ports.map((c) => ({ name: c.name, branch: c.branch, gain: c.gain, conflict: c.conflict })), bundles: bundles.map((c) => ({ name: c.name, trials: c.trials, gain: c.gain })) });
  let cp = { ran: false };
  const all = [...candidates, ...ports, ...bundles];
  if (all.length && !state.stopped) {
    state.merge = { round: r.n, from: r.from, base, worktree: state.worktree, considered: all.every((c) => c.conflict), order: [], candidates: all };
    if (state.merge.considered) cp = closeMerge(root, slug, state, spec, 'no candidate applies cleanly');
  } else if (!state.stopped) cp = runCheckpoint(root, slug, state, spec);
  saveState(root, slug, state);
  return { ok: true, round: r.n, winner: summary.winner ?? 'trunk', deleted, removed, leftovers: state.leftovers ?? [], candidates: candidates.map((c) => ({ name: c.name, conflict: c.conflict })), ports: ports.map((c) => ({ name: c.name, branch: c.branch, conflict: c.conflict })), bundles: bundles.map((c) => ({ name: c.name, trials: c.trials })), checkpoint: cp, ...optimizeStatus(root, slug) };
}

// ---------------------------------------------------------------------------
// The merge step after a round (F)
// ---------------------------------------------------------------------------

/** A candidate by its full branch name, `b<k>` or `r<n>b<k>`. */
function candidateOf(merge, token) {
  const t = String(token ?? '').trim();
  return merge.candidates.find((c) => c.name === t || (!c.kind && (`b${c.k}` === t || `r${merge.round}b${c.k}` === t))) ?? null;
}

/**
 * End the merge step: a candidate to try that was not tried is skipped with `why`, the branches
 * of the candidates are deleted, and the checkpoint runs on the new trunk.
 */
function closeMerge(root, slug, state, spec, why, { checkpoint: runCp = true } = {}) {
  const mg = state.merge;
  for (const c of mg.candidates) {
    if (!c.verdict) Object.assign(c, { verdict: 'skipped', reason: c.decision === 'try' ? why : (c.reason ?? why) });
  }
  // CAUTION: delete only the candidate branches that state.json lists, by their exact names.
  for (const c of mg.candidates) if (!c.kind) git(root, ['branch', '-D', c.name]);
  const merged = mg.candidates.filter((c) => !c.kind && c.verdict === 'kept').map((c) => c.name);
  const summary = state.rounds.find((x) => x.n === mg.round);
  if (summary) summary.merged = merged;
  appendResult(root, slug, { event: 'merge-close', round: mg.round, merged, skipped: mg.candidates.filter((c) => c.verdict !== 'kept').map((c) => ({ name: c.name, reason: c.reason ?? c.verdict })) });
  state.merge = null;
  return runCp && !state.stopped ? runCheckpoint(root, slug, state, spec) : { ran: false };
}

function mergeConsider(root, slug, f) {
  requireNext(root, slug, 'merge-consider');
  const state = readState(root, slug);
  const { spec } = loadSpec(root, slug);
  const mg = state.merge;
  const tries = String(f.try ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const skips = (Array.isArray(f.skip) ? f.skip : f.skip ? [f.skip] : []).map(String);
  const decided = new Map();
  const open = () => mg.candidates.filter((c) => !c.conflict).map((c) => c.name);
  const again = (doText) => agentFix(doText, opt(root, slug, 'merge-consider', '--try <names> --skip "<name>:<reason>"'));
  const decide = (token, decision, reason) => {
    const c = candidateOf(mg, token);
    if (!c) throw refuse(`merge-consider: ${token} is not a candidate; the candidates are: ${mg.candidates.map((x) => x.name).join(', ')}`, again(`Run merge-consider again, and name only the candidates: ${open().join(', ')}.`));
    if (c.conflict) throw refuse(`merge-consider: ${c.name} conflicts with the trunk; it is skipped already`, again(`Run merge-consider again without ${c.name}: it is skipped already. Decide the others: ${open().join(', ')}.`));
    if (decided.has(c.name)) throw refuse(`merge-consider: ${c.name} has two decisions`, again(`Run merge-consider again with one decision for ${c.name}: --try or --skip, not both.`));
    decided.set(c.name, { decision, reason });
  };
  for (const t of tries) decide(t, 'try', null);
  for (const s of skips) {
    const i = s.indexOf(':');
    if (i < 1 || !s.slice(i + 1).trim()) throw refuse(`merge-consider: --skip "${s}" needs the form "<branch>:<reason>"`, again('Run merge-consider again with each --skip in the form "<branch>:<reason>".'));
    decide(s.slice(0, i), 'skip', s.slice(i + 1).trim());
  }
  const undecided = mg.candidates.filter((c) => !c.conflict && !decided.has(c.name));
  if (undecided.length) throw refuse(`merge-consider: decide every candidate with --try or --skip; no decision for: ${undecided.map((c) => c.name).join(', ')}`, again(`Run merge-consider again with a decision for every candidate: ${open().join(', ')}.`));
  for (const [name, d] of decided) Object.assign(mg.candidates.find((c) => c.name === name), d, d.decision === 'skip' ? { verdict: 'skipped' } : {});
  mg.order = tries.map((t) => candidateOf(mg, t).name);
  mg.considered = true;
  appendResult(root, slug, { event: 'merge-consider', round: mg.round, try: mg.order, skip: [...decided].filter(([, d]) => d.decision === 'skip').map(([name, d]) => ({ name, reason: d.reason })) });
  const cp = mg.order.length ? { ran: false } : closeMerge(root, slug, state, spec, 'not tried');
  saveState(root, slug, state);
  return { ...optimizeStatus(root, slug), ok: true, try: mg.order, checkpoint: cp };
}

/**
 * Two refused commits in a row stop the loop: a hook, the commit identity or signing is a fault of
 * the setup, and more trials only use up the budget. A merge commit counts as a trial commit does.
 * `cause: 'hook'` names any refused commit; the name stays for the runs that wrote it.
 */
function countCommitRefusal(state, line) {
  state.hookStreak = line.cause === 'hook' ? (state.hookStreak ?? 0) + 1 : 0;
  if (state.hookStreak >= 2 && !state.stopped) {
    state.stopped = { reason: 'hook', detail: `git refused ${state.hookStreak} trial commits in a row; its output: ${tail(line.output ?? '', 6)}`, output: line.output ?? '', at: nowIso() };
  }
}

function mergeTrial(root, slug, f) {
  const st = requireNext(root, slug, 'merge-trial');
  const state = readState(root, slug);
  const { spec } = loadSpec(root, slug);
  const mg = state.merge;
  const cand = f.branch ? candidateOf(mg, f.branch) : mg.candidates.find((c) => c.name === st.next.branch);
  if (!cand || cand.name !== st.next.branch) throw refuse(`the next merge is ${st.next.branch}, not ${f.branch}`, agentFix(`The merges run in the order of merge-consider: run the merge of ${st.next.branch}.`, opt(root, slug, 'merge-trial', `--branch ${st.next.branch}`)));
  assertWorktree(root, state);
  const wt = state.worktree;
  if (currentBranch(wt) !== state.trunk) throw refuse(`the trunk worktree is on ${currentBranch(wt)}, not on ${state.trunk}`, personFix(`The trunk worktree ${wt} is on ${currentBranch(wt) || 'a detached HEAD'}, and the loop left it on ${state.trunk}. Show this to the person; do not switch it by hand.`));
  if (dirtyPaths(wt).length) throw refuse('the trunk worktree has uncommitted changes: a merge starts from the trunk best only', personFix(`The trunk worktree ${wt} has uncommitted changes that no trial holds. Ask the person whether they are needed before anything discards them.`));
  const env = envOf(state, spec);
  const best = state.best;
  const n = state.counters.trials + 1;
  const text = `merge of ${cand.name}: ${cand.hypotheses.join(' | ')}`;
  const line = { event: 'trial', trial: n, round: null, branch: null, merge: { round: mg.round, branch: cand.name }, hypothesis: { id: `m${n}`, text, expected: String(cand.gain) }, values: [], median: null, delta: null, noise: noiseFor(spec, state), guard: null };
  const done = (verdict, extra = {}) => {
    Object.assign(line, { verdict, ...extra });
    // A merge that conflicts made no commit: it says nothing of the commits, and the count stays.
    if (!/conflicts/.test(line.reason ?? '')) countCommitRefusal(state, line);
    // A reset also ends a merge that stopped at a conflict.
    if (verdict !== 'kept') resetTo(root, wt, best.commit);
    cand.verdict = verdict;
    if (extra.reason) cand.reason = extra.reason;
    // A merge trial counts against budget.trials. It is not a hypothesis of the trunk, so the plateau streak does not change.
    state.counters.trials = n;
    appendResult(root, slug, line);
    const left = mg.order.some((name) => !mg.candidates.find((c) => c.name === name).verdict);
    const cp = left ? { ran: false } : closeMerge(root, slug, state, spec, 'not tried');
    saveState(root, slug, state);
    return { ...optimizeStatus(root, slug), ok: true, trial: n, lane: 'trunk', branch: cand.name, verdict, reason: line.reason ?? null, median: line.median, delta: line.delta, threshold: line.threshold ?? null, checkpoint: cp, ...(line.output ? { output: line.output } : {}) };
  };
  // The merge commit passes the repo hooks, as a trial commit does.
  const type = commitStyleFor(spec, state).type;
  const mergeSubject = type ? `${type}: merge round ${mg.round} branch ${cand.k}` : `experiment merge r${mg.round}b${cand.k}: ${(cand.hypotheses[0] ?? '').split(/\r?\n/)[0].slice(0, 50)}`;
  const m = git(wt, ['merge', '--no-ff', '-q', '-m', mergeSubject, cand.commit]);
  if (!m.ok) {
    const conflict = /CONFLICT/.test(`${m.out}\n${m.err}`);
    return done('rejected', { reason: conflict ? 'the merge conflicts' : 'the merge commit was refused', ...(conflict ? {} : { cause: 'hook' }), output: tail(`${m.out}\n${m.err}`) });
  }
  line.commit = headOf(wt);
  const paths = git(wt, ['diff', '--name-only', best.commit, line.commit]).out.split(/\r?\n/).filter(Boolean);
  line.paths = paths;
  const auto = commandFiles([spec.metric.command, spec.guard.command, spec.holdout?.command, spec.format, spec.exact?.command, spec.compare?.command], (p) => existsSync(join(wt, p)));
  const bad = pathViolations(paths, spec, auto);
  if (bad.length) return done('rejected', { reason: `path check: ${bad.map((b) => `${b.path} (${b.reason})`).join(', ')}` });
  const t0 = Date.now();
  const g = runCommand(spec.guard.command, wt, spec.budget.trialTimeoutMs, env);
  line.guard = g.code === 0 ? 'pass' : 'fail';
  if (g.timedOut) return done('timeout', { reason: 'the guard timed out', output: tail(g.stdout + g.stderr) });
  if (g.code !== 0) return done('reverted', { reason: `the guard failed (exit ${g.code})`, output: tail(g.stdout + g.stderr) });
  const j = judge(root, state, spec, wt, env, best, line, provedExact(spec, wt, env, line));
  line.ms = Date.now() - t0;
  if (j.verdict !== 'kept') return done(j.verdict, j.extra);
  state.best = { commit: line.commit, value: line.median, trial: n, reachedAt: n };
  state.counters.keeps++;
  if (state.digestFrom?.round === mg.round) state.digestFrom.merged = [...(state.digestFrom.merged ?? []), cand.name];
  // The ideas of a merged branch are in the trunk now: their ports have nothing left to do.
  for (const c of mg.candidates) if (c.kind === 'port' && c.branch === cand.name && !c.verdict) Object.assign(c, { verdict: 'skipped', reason: 'merged with its branch' });
  return done('kept');
}

function mergeClose(root, slug) {
  const st = requireNext(root, slug, 'merge-close');
  const state = readState(root, slug);
  const { spec } = loadSpec(root, slug);
  const why = /budget/.test(st.next.why ?? '') ? 'budget' : 'not tried';
  const cp = closeMerge(root, slug, state, spec, why);
  saveState(root, slug, state);
  return { ...optimizeStatus(root, slug), ok: true, checkpoint: cp };
}

function checkpoint(root, slug) {
  const st = optimizeStatus(root, slug);
  if (st.state !== 'running') throw refuse(`the loop is ${st.state}: ${st.reason}`, st.reason === 'state-error' ? stateErrorFix() : statusFix(root, slug, `The loop is ${st.state}, and a checkpoint runs only while it runs: run status and follow its next action.`));
  if (st.round) throw refuse('a branch round is open: the checkpoint runs at round-close', statusFix(root, slug, 'The checkpoint runs at round-close: run status and go on with the round.'));
  const state = readState(root, slug);
  const { spec } = loadSpec(root, slug);
  if (!spec.holdout) return { ok: true, ran: false, note: 'the spec names no holdout' };
  assertWorktree(root, state);
  const cp = runCheckpoint(root, slug, state, spec);
  saveState(root, slug, state);
  return { ok: true, ...cp, ...optimizeStatus(root, slug) };
}

// ---------------------------------------------------------------------------
// results that may change
// ---------------------------------------------------------------------------
/**
 * The change in `wt` is exact: by the spec (`results: unchanged`), or, for `results: may-change`,
 * when the exact command passes after the guard. The line records the check.
 */
function provedExact(spec, wt, env, line) {
  if (exactAlways(spec)) return true;
  if (!spec.exact) return false;
  const r = runCommand(spec.exact.command, wt, spec.budget.trialTimeoutMs, env);
  line.exactCheck = r.timedOut ? 'timeout' : r.code === 0 ? 'pass' : 'fail';
  return !r.timedOut && r.code === 0;
}

/** The kept changes of the trunk that a may-change run did not prove exact. */
const changedKeeps = (spec, results) => (spec.results === 'may-change' ? trunkLineage(results).kept.filter((r) => r.commit && r.exact !== true) : []);
const compareFile = (root, slug) => join(optDir(root, slug), 'compare.md');
/** A compare command may run a large sample: it gets at least an hour. */
const COMPARE_TIMEOUT_MS = 60 * 60_000;

function runCompareAt(spec, cwd, env, where) {
  const r = runCommand(spec.compare.command, cwd, Math.max(spec.budget.trialTimeoutMs, COMPARE_TIMEOUT_MS), env);
  const stats = r.code === 0 && !r.timedOut ? parseCompare(r.stdout) : null;
  if (stats) return stats;
  const why = r.timedOut ? 'timed out' : r.code !== 0 ? `failed (exit ${r.code})` : 'printed no JSON object of statistics on its last line';
  throw refuse(`the compare command ${why} at ${where}: ${tail(r.stdout + r.stderr, 8)}`, specCommandFix('compare command'));
}

/**
 * The compare table of finish: the compare command at the base commit in the reference worktree,
 * and at the final code in the trunk worktree. A table of the same final code is not run again.
 */
function compareResults(root, slug, state, spec, changed) {
  if (state.compare?.final === state.best.commit && state.compare.table) return state.compare;
  const ref = ensureRef(root, state, spec, state.baseCommit);
  if (!ref.ok) throw refuse(ref.error, ref.fix ?? specCommandFix('setup command'));
  const before = runCompareAt(spec, ref.worktree, refEnvOf(state, spec), `the base commit ${state.baseCommit.slice(0, 12)}`);
  let cwd = state.worktree;
  let env = envOf(state, spec);
  if (!existsSync(cwd) || headOf(cwd) !== state.best.commit) {
    const at = ensureRef(root, state, spec, state.best.commit);
    if (!at.ok) throw refuse(at.error, at.fix ?? specCommandFix('setup command'));
    cwd = at.worktree;
    env = refEnvOf(state, spec);
  }
  const after = runCompareAt(spec, cwd, env, `the final code ${state.best.commit.slice(0, 12)}`);
  const t = compareTable(before, after);
  state.compare = { at: nowIso(), base: state.baseCommit, final: state.best.commit, before, after, moved: t.moved, changed: changed.map((r) => r.trial), table: t.markdown };
  writeFileAtomic(compareFile(root, slug), `# Results before and after\n\n${t.markdown}\n\nKept changes that change results: trial(s) ${state.compare.changed.join(', ')}.\n`);
  appendResult(root, slug, { event: 'compare', final: state.best.commit, moved: t.moved, changed: state.compare.changed });
  saveState(root, slug, state);
  return state.compare;
}

/** The person's answer to the change of results, given after the compare table: accept, refuse, or null. */
function acceptAnswer(root, slug, state) {
  let e = null;
  try { e = answeredBy(readDecisions(wfDir(root, slug)), ACCEPT_CHANGE_KEY); } catch { return null; }
  if (!e || !personHere(e)) return null;
  const at = Date.parse(e.at ?? '');
  const since = Date.parse(state.compare?.at ?? '');
  if (Number.isFinite(at) && Number.isFinite(since) && at < since) return null;
  return acceptChangeOf(e.answer);
}

/** The compare table that waits for the person's answer, or null. */
function acceptPending(root, slug, state) {
  const c = state.compare;
  if (state.finished || !c?.changed?.length || c.final !== state.best.commit || acceptAnswer(root, slug, state)) return null;
  return { table: c.table, moved: c.moved, changed: c.changed, file: compareFile(root, slug) };
}

/**
 * The person kept the exact changes only. In the trunk worktree, each change that alters results is
 * reverted, newest first, with the kept trials of `finish --drop`, and the guard and the metric run
 * on what is left: its value is the kept value of finish, since the reverted gains are gone. The tree
 * becomes a commit that no branch holds, the target of finish. The trunk worktree then goes back to
 * the trunk best. A revert that conflicts, a red guard or a failed metric stops the finish; the
 * person then accepts the changed results, or names with --drop the later trials to revert as well.
 */
function dropChanged(root, slug, state, spec, changed, also = []) {
  assertWorktree(root, state);
  const wt = state.worktree;
  if (currentBranch(wt) !== state.trunk || dirtyPaths(wt).length) throw refuse(`the trunk worktree is not clean on ${state.trunk}: the changes that alter results cannot be reverted there`, personFix(`The trunk worktree ${wt} is not clean on ${state.trunk}. Show this to the person; do not reset it by hand.`));
  const order = git(root, ['rev-list', '--first-parent', `${state.baseCommit}..${state.best.commit}`]).out.split(/\r?\n/).filter(Boolean);
  const all = [...changed, ...also.filter((r) => !changed.some((c) => c.trial === r.trial))];
  const newestFirst = [...all].sort((a, b) => order.indexOf(a.commit) - order.indexOf(b.commit));
  const back = () => resetTo(root, wt, state.best.commit);
  const dropped = new Set(all.map((r) => r.trial));
  // The kept trials after `r` that stay: a revert that conflicts conflicts with one of them.
  const laterOf = (r) => trunkLineage(readResults(root, slug)).kept
    .filter((k) => k.commit && !dropped.has(k.trial) && order.indexOf(k.commit) !== -1 && order.indexOf(k.commit) < order.indexOf(r.commit)).map((k) => k.trial);
  const stop = (message, later = []) => personFix(`${message} The person chooses: accept the changed results (answer ${ACCEPT_CHANGE_KEY} again), revert later kept trials as well with finish --drop <trials>${later.length ? ` (kept after it: ${later.join(', ')})` : ''}, or a new optimize slug.`);
  for (const r of newestFirst) {
    const parents = git(root, ['rev-list', '--parents', '-n', '1', r.commit]).out.split(' ').length - 1;
    const rv = git(wt, ['revert', '--no-commit', ...(parents > 1 ? ['-m', '1'] : []), r.commit]);
    if (!rv.ok) {
      git(wt, ['revert', '--abort']);
      back();
      const later = laterOf(r);
      throw refuse(`the revert of trial ${r.trial} conflicts with a later change: the exact changes cannot be kept alone`, stop(`The change of trial ${r.trial} is reverted, and its revert conflicts with a later change.`, later));
    }
    git(wt, ['revert', '--quit']);
  }
  const env = envOf(state, spec);
  const g = runCommand(spec.guard.command, wt, spec.budget.trialTimeoutMs, env);
  if (g.code !== 0) {
    back();
    throw refuse(`the guard fails on the exact changes alone (exit ${g.code}): ${tail(g.stdout + g.stderr, 8)}`, stop('The guard fails once the changes that alter results are reverted.'));
  }
  const m = measure(spec, wt, spec.metric.repeat, undefined, undefined, env);
  if (m.timeout || m.crashed) {
    back();
    throw refuse(`the metric ${m.timeout ? 'timed out' : 'did not print a number'} on the exact changes alone: ${tail(m.output ?? '', 8)}`, stop('The metric fails once the changes that alter results are reverted.'));
  }
  gitOk(wt, ['add', '-A'], 'add');
  const tree = gitOk(wt, ['write-tree'], 'write-tree');
  const target = gitOk(wt, ['commit-tree', tree, '-p', state.best.commit, '-m', 'the exact changes of the loop only'], 'commit-tree');
  back();
  appendResult(root, slug, { event: 'drop-changed', trials: newestFirst.map((r) => r.trial), target, value: m.median, values: m.values });
  return { target, skip: all.map((r) => r.commit), trials: all.map((r) => r.trial), value: m.median };
}

/** The kept trials that `finish --drop` names, as kept rows of the trunk. */
function dropList(f, results) {
  if (f.drop === undefined) return [];
  const words = [].concat(f.drop).flatMap((v) => String(v === true ? '' : v).split(/[\s,]+/)).filter(Boolean);
  const kept = trunkLineage(results).kept.filter((r) => r.commit);
  const rows = words.map((w) => kept.find((r) => String(r.trial) === w));
  const bad = words.filter((w, i) => !rows[i]);
  if (!words.length || bad.length) throw refuse(`finish --drop names kept trials of the trunk by number${bad.length ? `; not kept: ${bad.join(', ')}` : ''}`, agentFix(`Give --drop the numbers of kept trials, for example --drop ${kept.at(-1)?.trial ?? 3}.`));
  return rows;
}

// ---------------------------------------------------------------------------
// finish and cleanup
// ---------------------------------------------------------------------------

function finish(root, slug, f) {
  const state = readState(root, slug);
  if (!state) throw refuse('no baseline: nothing to finish', statusFix(root, slug, 'The loop of this slug has no baseline yet: run status to see the state.'));
  if (state.finished) return { ok: true, already: true, finished: state.finished };
  if (state.round) throw refuse('a branch round is open: run round-close first', statusFix(root, slug, 'Close the branch round first: status names round-close when the round is done, or the next trial of the round.'));
  // A finish that stopped midway left its branch, its worktree or its commits: put them away first.
  // When the slug branch holds the commits already, only the records are left to write.
  const rec = recoverFinish(root, slug, state);
  const recovered = rec.recovered.length ? { recovered: rec.recovered } : {};
  // A merge step that a stop left open ends here, without its checkpoint: the finish commits what the trunk holds.
  if (state.merge) closeMerge(root, slug, state, loadSpec(root, slug).spec, 'finish', { checkpoint: false });
  const { spec } = loadSpec(root, slug);
  const results = readResults(root, slug);
  const err = consistency(root, slug, state, results, spec);
  if (err) throw refuse(`state-error: ${err}`, stateErrorFix());
  // The ablation runs before the commits of finish, while the trunk worktree holds the final code.
  if (!rec.built && ablationDue(spec, state) && f['no-ablate'] !== true) {
    state.ablation = runAblation(root, slug, state, spec);
    saveState(root, slug, state);
  }
  // A change kept after the last checkpoint is checked on the holdout before the commits of finish.
  if (!rec.built && spec.holdout && f['no-holdout'] !== true && state.best.commit !== state.baseCommit && (state.lastCheckpoint?.trial ?? 0) < (state.best.trial ?? 0)) {
    const cp = runCheckpoint(root, slug, state, spec);
    saveState(root, slug, state);
    if (!cp.ok) throw refuse(`the holdout regressed before finish: ${state.stopped?.detail ?? `it reads ${cp.value}`}. Look at the trials since the last good checkpoint; finish --no-holdout commits them anyway`, personFix('The holdout got worse with the trials since the last good checkpoint. Ask the person: resume with --revert to drop them, or finish with --no-holdout to commit them anyway.'));
  }
  const at = nowIso();
  // The kept trials that the trunk holds (lib/optimize.mjs trunkLineage): the commits, the table and the report read the same list.
  const kept = trunkLineage(results).kept;
  if (state.best.commit === state.baseCommit) {
    state.finished = { commit: null, at, gain: 0, kept: 0 };
    appendResult(root, slug, { event: 'finish', commit: null, gain: 0 });
    saveState(root, slug, state);
    return { ok: true, kept: 0, note: 'no trial was kept: nothing to commit. Close the slug, or write a new spec.', mechanisms: { idle: reportOf(root, slug, state, spec).idle, keptGain: 0 }, ...recovered, cleanup: cleanupAll(root, slug, state) };
  }
  // The finish stopped after the slug branch moved: the commits are there, and only the records are written.
  if (rec.built) return { ...land(rec.built), ...recovered };
  const branch = state.slugBranch;
  if (branch && currentBranch(root) !== branch) throw refuse(`the main checkout is on ${currentBranch(root) || 'a detached HEAD'}, not on the slug branch ${branch}: switch to it, then finish again`, personFix(`The main checkout is on ${currentBranch(root) || 'a detached HEAD'}. The person moves it to the slug branch ${branch}; then finish runs again.`));
  // A finish that stopped with --stash left the person's files in the stash. A new stash would replace their copies.
  const stashDir = join(optDir(root, slug), 'finish-stash');
  if (existsSync(stashDir)) throw refuse(`a finish that stopped left the stashed files of the main checkout: \`git stash list\` names "optimize finish ${slug}", and the copies are in ${stashDir}. Put them back with git stash pop --index, delete that folder, then finish again`, personFix(`The person's own files wait in the stash "optimize finish ${slug}", with copies in ${stashDir}. The person puts them back with git stash pop --index and deletes that folder; then finish runs again.`));
  // Results that may change: before any commit, the compare table, and the person accepts the change once.
  let drop = null;
  const changed = changedKeeps(spec, results);
  if (changed.length) {
    const cmp = compareResults(root, slug, state, spec, changed);
    const answer = acceptAnswer(root, slug, state);
    if (!answer) {
      return {
        ...optimizeStatus(root, slug), ok: false,
        error: `results changed: trial(s) ${cmp.changed.join(', ')} are kept and not proven exact. The person accepts the changed results, or keeps the exact changes only`,
        compare: { table: cmp.table, moved: cmp.moved, changed: cmp.changed, file: compareFile(root, slug) },
        fix: personFix(`Show the compare table to the person and ask once: "${ACCEPT_CHANGE_QUESTION}" (${ACCEPT_CHANGE_OPTIONS.join(' | ')}). Record the answer with wf_decide by the person, key ${ACCEPT_CHANGE_KEY}; then finish runs again.`),
      };
    }
    if (answer === 'refuse') drop = dropChanged(root, slug, state, spec, changed, dropList(f, results));
    else if (f.drop !== undefined) throw refuse('finish --drop reverts kept trials only when the person kept the exact changes only, and the answer accepts the changed results', personFix(`The person accepted the changed results. Run finish without --drop, or record the person's new answer to ${ACCEPT_CHANGE_KEY}.`));
  } else if (f.drop !== undefined) {
    throw refuse('finish --drop reverts kept trials only when kept changes alter results and the person kept the exact changes only', agentFix('Run finish without --drop.', opt(root, slug, 'finish')));
  }
  // --stash puts the person's uncommitted tracked files aside for the commits of finish, and restores them after.
  const stash = stashForFinish(root, slug, state, f);
  let out;
  try {
    out = { ...land(buildHistory(root, slug, state, spec, results, f, drop)), ...recovered };
  } catch (e) {
    if (stash) {
      const back = popFinishStash(root, stash);
      e.message += `; ${JSON.stringify(back)}`;
      if (!back.restored) e.fix = personFix(`The finish stopped, and the person's stashed files did not all come back: ${back.error}. The person puts them back before anything else runs.`);
    }
    throw e;
  }
  if (stash) out.stash = popFinishStash(root, stash);
  return out;

  function land(built) {
    // The exact changes only: the value measured on what is left, not the best that the reverted changes reached.
    const keptValue = Number.isFinite(built.value) ? built.value : state.best.value;
    const keptCount = kept.length - (built.dropped?.length ?? 0);
    const gain = gainOf(spec.metric.direction, state.baseline.median, keptValue);
    const unit = spec.metric.unit ? ` ${spec.metric.unit}` : '';
    const { base, history, changes } = built;
    const sha = built.tip;
    const shas = [...new Set(changes.map((c) => c.commit).filter(Boolean))];
    const files = gitOk(root, ['diff', '--name-only', base, sha], 'diff').split(/\r?\n/).filter(Boolean);
    const stat = gitOk(root, ['diff', '--numstat', base, sha], 'diff').split(/\r?\n/).filter(Boolean).map((l) => l.split('\t'));
    const added = stat.reduce((s, x) => s + (Number(x[0]) || 0), 0);
    const removed = stat.reduce((s, x) => s + (Number(x[1]) || 0), 0);
    const dir = wfDir(root, slug);
    const mech = reportOf(root, slug, state, spec);
    const next = { 'next-command': 'wf-verify', 'next-invocation': `/wf verify ${slug} ${SLICE}` };
    if (!hasDoc(dir, '03-slice.md')) {
      writeDoc(dir, '03-slice.md', {
        frontmatter: {
          schema: 'sdlc/v1', type: 'slice-index', slug, status: 'complete', 'stage-number': 3, 'created-at': at, 'updated-at': at,
          'total-slices': 1, 'best-first-slice': SLICE, tags: ['optimize'], slices: [{ slug: SLICE, status: 'complete', complexity: 'm', 'depends-on': [] }],
          refs: { index: '00-index.md', spec: SPEC_FILE }, ...next,
        },
        body: ['# Slice Index', '', `One slice, \`${SLICE}\`: the kept changes of the optimize loop, on the slug branch.`, ''].join('\n'),
      });
    }
    const holdoutAc = spec.holdout ? `\n3. When the holdout runs, \`${spec.holdout.command}\` is within ${spec.holdout.tolerance.percent !== undefined ? `${spec.holdout.tolerance.percent}%` : spec.holdout.tolerance.absolute} of the baseline holdout ${state.baseline.holdout}.` : '';
    writeDoc(dir, `03-slice-${SLICE}.md`, {
      frontmatter: {
        schema: 'sdlc/v1', type: 'slice', slug, 'slice-slug': SLICE, status: 'complete', 'stage-number': 3, 'created-at': at, 'updated-at': at,
        complexity: 'm', 'depends-on': [], tags: ['optimize'], 'ux-impact': 'none',
        refs: { index: '00-index.md', 'slice-index': '03-slice.md', implement: `05-implement-${SLICE}.md` }, ...next,
      },
      body: [
        `# Slice: ${SLICE}`, '', `The kept trials of the loop toward: ${spec.objective}`, '',
        '## Acceptance Criteria', '',
        `1. \`${spec.metric.command}\`, ${spec.metric.repeat} runs, reaches ${keptValue}${unit} within the noise floor ${state.baseline.noise}${unit} (median; direction ${spec.metric.direction}).`,
        `2. \`${spec.guard.command}\` exits 0.${holdoutAc}`, '',
      ].join('\n'),
    });
    writeDoc(dir, `05-implement-${SLICE}.md`, {
      frontmatter: {
        schema: 'sdlc/v1', type: 'implement', slug, 'slice-slug': SLICE, status: 'complete', 'stage-number': 5, 'created-at': at, 'updated-at': at,
        'metric-files-changed': files.length, 'metric-lines-added': added, 'metric-lines-removed': removed, 'metric-deviations-from-plan': 0, 'metric-review-fixes-applied': 0,
        'commit-sha': sha, 'files-modified': files, tags: ['optimize'],
        'optimize-baseline': state.baseline.median, 'optimize-kept-value': keptValue, 'optimize-noise': state.baseline.noise,
        'optimize-trials': state.counters.trials, 'optimize-kept': keptCount, 'optimize-rounds': state.rounds.length,
        'optimize-history': history, 'optimize-commits': shas,
        refs: { index: '00-index.md', 'slice-def': `03-slice-${SLICE}.md`, verify: `06-verify-${SLICE}.md`, results: 'optimize/results.jsonl' }, ...next,
      },
      body: [
      `# Implement: ${SLICE}`, '', '## Summary of Changes', '',
      `- The loop ran ${state.counters.trials} trials in ${state.rounds.length} branch round(s) and kept ${keptCount}.`,
      `- The metric moved from ${state.baseline.median}${unit} to ${keptValue}${unit} (gain ${gain}${unit}; noise floor ${state.baseline.noise}${unit}).`,
    ...warningsOf(spec, state).map((w) => `- Warning: ${w}`),
    ...(built.dropped?.length ? [`- The person kept the exact changes only: trial(s) ${built.dropped.join(', ')} were reverted at finish. The value above is measured without them; with them the loop reached ${state.best.value}${unit}.`]
      : state.compare?.changed?.length ? [`- The person accepted the changed results of trial(s) ${state.compare.changed.join(', ')}.`] : []),
    ...(spec.holdout && state.lastCheckpoint?.value !== null && state.lastCheckpoint?.value !== undefined ? [`- The holdout moved from ${state.baseline.holdout} to ${state.lastCheckpoint.value} (checked at trial ${state.lastCheckpoint.trial}).`] : []),
      history === 'per-change'
        ? `- ${shas.length} commit${shas.length === 1 ? '' : 's'} on the slug branch, one for each kept change, ending at ${sha}.`
        : `- One commit with every kept change: ${sha}. Each change could not get its own commit: ${built.reason}.`,
      '', '## Kept Changes', '', changesTable(changes, unit), '',
      '## Kept Trials', '', keptTable(kept, spec), '',
      ...(state.compare?.table ? ['## Results', '',
        `The statistics of \`${spec.compare?.command ?? 'the compare command'}\` at the base commit and at the final code of the trunk. "yes" marks a move of more than 3 standard errors.`, '',
        state.compare.table, '', `Kept changes that change results: trial(s) ${state.compare.changed.join(', ')}.`, ''] : []),
      ...(state.ablation ? ['## Ablation', '',
        `Each kept change, reverted alone on the final code and measured in pairs against it. A change whose removal costs no more than ${state.ablation.threshold}${unit}${state.ablation.exactThreshold !== undefined ? ` (${state.ablation.exactThreshold}${unit} for a change proven exact)` : ''} is weak; decide at verify whether it stays.`, '',
        ablationTable(state.ablation, spec), ''] : []),
      '## Search Mechanisms', '',
      'The trials, keeps, kept gain and measurement time of each way the loop searched. A kept change counts for one mechanism: a keep of a round winner counts for its branch (round, seed, or prune when a prune forked it).', '',
      mechanismTable(mech), '',
      mech.idle.length ? `Produced no kept gain in this run: ${mech.idle.join(', ')}.` : 'Every mechanism that ran produced kept gain.', '',
      '## Files Changed', '', ...files.map((p) => `- ${p}`), '',
      ].join('\n'),
    });
    // The step ledger records each commit as a done step of the slice, as implement does, and the
    // last commit completes the slice. The slice has no plan record, so no plan hash.
    // A finish that stopped after some of these rows wrote them already: a row is written once.
    const ledgerBranch = built.branch ?? (currentBranch(root) || null);
    const have = new Set(readSteps(dir).filter((r) => r.slice === SLICE).map((r) => `${r.event}:${r.step ?? ''}:${r.sha}`));
    shas.forEach((s, i) => { if (!have.has(`done:${i + 1}:${s}`)) appendStep(dir, { slice: SLICE, event: 'done', step: i + 1, sha: s, ...commitIdentity(root, s), branch: ledgerBranch, trials: changes.filter((c) => c.commit === s).map((c) => c.trial) }); });
    if (!have.has(`complete::${sha}`)) appendStep(dir, { slice: SLICE, event: 'complete', sha, planHash: null, branch: ledgerBranch });
    const why = { ...(built.reason ? { reason: built.reason } : {}), ...(built.dropped?.length ? { dropped: built.dropped } : {}) };
    state.finished = { commit: sha, commits: shas, history, ...why, at, gain, kept: keptCount };
    delete state.finishing;
    if (!results.some((r) => r.event === 'finish' && r.commit === sha)) appendResult(root, slug, { event: 'finish', commit: sha, commits: shas, history, ...why, gain, kept: keptCount });
    saveState(root, slug, state);
    // The loop is done: its worktrees, its trunk branch and its build folder go. A cleanup that
    // cannot remove a worktree never fails the finish; the result names what is left.
    return {
      ok: true, commit: sha, commits: shas, history, ...why, gain, kept: keptCount, ...(built.dropped?.length ? { keptValue } : {}),
      ...(history === 'per-change' && String(f.message ?? '').trim() ? { message: 'unused: each kept change has its own commit and subject' } : {}),
      ...(state.ablation ? { weak: state.ablation.changes.filter((c) => c.verdict === 'weak').length } : {}),
      mechanisms: { idle: mech.idle, keptGain: mech.keptGain },
      files, wrote: ['03-slice.md', `03-slice-${SLICE}.md`, `05-implement-${SLICE}.md`], cleanup: cleanupAll(root, slug, state), next: { action: 'verify', invocation: `/wf verify ${slug} ${SLICE}` },
    };
  }
}

/** The kept changes of finish as a markdown table: the commit of each on the slug branch and its ablation verdict. */
function changesTable(changes, unit) {
  const cell = (s) => String(s ?? '').replace(/\|/g, '\\|');
  const value = (v) => (v === null || v === undefined ? '—' : `${v}${unit}`);
  const rows = changes.map((c) => `| ${c.trial ?? '—'} | ${c.commit ? c.commit.slice(0, 12) : '—'} | ${cell(c.subject ?? c.note)} | ${value(c.before)} | ${value(c.after)} | ${value(c.gain)} | ${c.ablation ?? '—'} |`);
  return ['| Trial | Commit | Change | Before | After | Gain | Ablation |', '|---|---|---|---|---|---|---|', ...rows].join('\n');
}

const treeOf = (cwd, rev = 'HEAD') => git(cwd, ['rev-parse', `${rev}^{tree}`]).out;

/**
 * The commits of finish, built on a temporary branch and moved onto the slug branch only when
 * they are whole.
 *
 * The trunk history holds only kept changes: a reverted trial is reset away, a round winner is a
 * fast-forward of the trunk to the winner's own commits, a port or a bundle is one trial commit,
 * and a merge trial is one merge commit. Each first-parent commit of the trunk since the baseline
 * becomes one commit on the slug branch, in the same order, with a message from its trial. A
 * merge trial becomes one commit, because the loop measured the merged branch as one change.
 *
 * The commits are made in the trunk worktree, where the trials passed the same hooks with the
 * same setup. When a change does not apply on its own, a trunk commit is no kept trial, or the
 * commits do not give the tree of the trunk, the commits go, and one commit holds every change
 * instead (`history: 'one-commit'`, with the reason). The result must have the tree that a merge
 * of the trunk into the slug branch gives. Then the commit hooks run once more as the slug
 * branch sees them (`hooksAs`). Only then does the slug branch move, by a fast-forward. A commit
 * that a hook refuses undoes it all: the slug branch does not move.
 *
 * state.finishing records the start of the slug branch, and the commits before the fast-forward,
 * so that a finish that stops midway can be put away by the next one (recoverFinish).
 *
 * `drop` (results that may change, refused by the person): `target` is a commit of the trunk code
 * without the changes that alter results, and `skip` the trunk commits of those changes. They get
 * no commit, and the result must have the tree of `target` in place of the trunk.
 */
function buildHistory(root, slug, state, spec, results, f, drop = null) {
  const head = headOf(root);
  const slugBranch = currentBranch(root) || null;
  const where = slugBranch || 'HEAD';
  const goal = drop?.target ?? state.best.commit;
  const mt = git(root, ['merge-tree', '--write-tree', head, goal]);
  const conflictFix = personFix(`The kept changes of ${state.trunk} conflict with ${where}, which moved since the loop started. The person merges them by hand, or brings ${where} back in line; then finish runs again.`);
  if (!mt.ok) throw refuse(`the kept changes of ${state.trunk} do not apply cleanly to ${where}: ${tail(mt.out, 8) || mt.err}`, conflictFix);
  const want = mt.out.split(/\r?\n/)[0].trim();
  const temp = finishBranch(state);
  if (refOf(root, temp)) throw refuse(`the branch ${temp} exists from a finish that stopped: delete it, then finish again`, leftoverFix(`The branch ${temp} is left from a finish that stopped.`));
  // The trunk worktree has the setup and the tools of the trials. When it is gone, a worktree of its own.
  const own = !existsSync(state.worktree);
  const wt = own ? finishWorktree(state) : state.worktree;
  if (!own && dirtyPaths(wt).length) throw refuse('the trunk worktree has uncommitted changes: run trial on them, or discard them, then finish again', agentFix(`Run trial on the changes in ${wt}; ask the person before they are discarded. Then run finish again.`, opt(root, slug, 'trial', `<id> --on ${state.trunk}`)));
  state.finishing = { branch: slugBranch, base: head, at: nowIso() };
  saveState(root, slug, state);
  if (own) gitOk(root, ['worktree', 'add', '-q', '-b', temp, wt, head], 'worktree add');
  else gitOk(wt, ['checkout', '-q', '-b', temp, head], 'checkout');
  // Back to where the loop left the trunk worktree, and the temporary branch goes.
  const close = () => {
    try { resetTo(root, wt, 'HEAD'); } catch { /* the remove or the checkout below reports it */ }
    if (own) removeWorktree(root, wt);
    else git(wt, ['checkout', '-q', state.trunk]);
    git(root, ['branch', '-D', temp]);
    delete state.finishing;
    saveState(root, slug, state);
  };
  // Each failure of the build undoes it; the fix of a refused commit is the person's.
  const hookFix = personFix(`A commit hook of the repo refuses the commits of finish, and the finish is undone: ${where} did not move. The person reads the hook's message and decides how the commits pass it; then finish runs again.`);
  const nothingFix = personFix(`${where} holds every kept change of the loop already, so finish has nothing to commit. Ask the person whether the loop is done.`);
  const fail = (message, fix = hookFix) => { close(); return refuse(message, fix); };

  const unit = spec.metric.unit ? ` ${spec.metric.unit}` : '';
  const style = commitStyleFor(spec, state);
  const kept = trunkLineage(results).kept.filter((r) => r.commit);
  const verdicts = new Map((state.ablation?.changes ?? []).map((c) => [c.commit, c.verdict]));
  const commits = git(root, ['rev-list', '--first-parent', '--reverse', `${state.baseCommit}..${state.best.commit}`]).out.split(/\r?\n/).filter(Boolean);
  let before = state.baseline.median;
  const changes = commits.map((commit) => {
    const row = kept.find((r) => r.commit === commit) ?? null;
    const c = { trial: row?.trial ?? null, trunkCommit: commit, row, before, after: row?.median ?? null, gain: row?.delta ?? null, ablation: verdicts.get(commit) ?? null, commit: null, subject: null };
    if (row) before = row.median;
    return c;
  });

  let reason = null;
  for (const c of changes) {
    if (!c.row) { reason = `the trunk commit ${c.trunkCommit.slice(0, 12)} is no kept trial`; break; }
    if (drop?.skip.includes(c.trunkCommit)) { Object.assign(c, { note: 'reverted at finish: it changes results, and the person kept the exact changes only', dropped: true }); continue; }
    const parents = git(root, ['rev-list', '--parents', '-n', '1', c.trunkCommit]).out.split(' ').length - 1;
    const pick = git(wt, ['cherry-pick', '--no-commit', ...(parents > 1 ? ['-m', '1'] : []), c.trunkCommit]);
    if (!pick.ok) { reason = `the change of trial ${c.trial} does not apply on its own after the changes before it`; break; }
    // A change that the slug branch holds already gives no commit: finish never makes an empty one.
    if (git(wt, ['diff', '--cached', '--quiet']).ok) { c.note = 'the slug branch holds this change already'; continue; }
    const merged = c.row.merge ? kept.filter((r) => r.round === c.row.merge.round && r.branch === c.row.merge.branch) : [];
    const msg = keepMessage(c.row, { before: c.before, after: c.after, spec, merged, style });
    const made = git(wt, ['commit', '-q', '-m', msg.subject, '-m', msg.body]);
    if (!made.ok) throw fail(`the commit of trial ${c.trial} failed, and the finish is undone: ${made.err || made.out}`);
    Object.assign(c, { commit: headOf(wt), subject: msg.subject });
  }
  if (!reason && treeOf(wt) !== want) reason = 'the commits of the kept changes do not give the tree of the trunk';

  if (reason) {
    // One commit with every change, from the tip of the slug branch.
    resetTo(root, wt, head);
    const m = git(wt, ['merge', '--squash', goal]);
    if (!m.ok) throw fail(`the kept changes of ${state.trunk} do not apply cleanly to ${where}: ${m.err || m.out}`, conflictFix);
    if (git(wt, ['diff', '--cached', '--quiet']).ok) throw fail(`${where} holds every kept change already: finish has nothing to commit`, nothingFix);
    const given = String(f.message ?? '').trim() || `${spec.objective}: ${state.baseline.median}${unit} to ${state.best.value}${unit}`;
    // With a commit type, the one commit is typed too, unless the message is typed already.
    const subject = style.type && !TYPED_SUBJECT.test(given) ? typedSubject(style.type, given, style.limit) : given;
    const trials = changes.map((c) => c.trial).filter((t) => t !== null);
    const body = `One commit holds every kept change, because ${reason}.${trials.length ? `\nTrials: ${trials.join(', ')}.` : ''}`;
    const made = git(wt, ['commit', '-q', '-m', subject, '-m', body]);
    if (!made.ok) throw fail(`the commit of finish failed, and the finish is undone: ${made.err || made.out}`);
    const one = headOf(wt);
    for (const c of changes) if (!c.dropped) Object.assign(c, { commit: one, subject: c.row ? keepMessage(c.row, { before: c.before, after: c.after, spec, style }).subject : null, note: undefined });
    if (treeOf(wt) !== want) throw fail('the commit of finish does not give the tree of the trunk, and the finish is undone', personFix(`The commit of finish does not hold the code of ${state.trunk}, so the finish is undone and ${where} did not move. A hook may change files at commit: show this to the person.`));
  }
  const tip = headOf(wt);
  if (tip === head) throw fail(`${where} holds every kept change already: finish has nothing to commit`, nothingFix);
  // The commits were made on the temporary branch. A hook that decides by branch name judges them again on the slug branch.
  if (slugBranch) {
    const refused = hooksAs(wt, slugBranch, head, tip);
    if (refused) throw fail(`the commit hooks refuse the commits of finish on ${slugBranch}, and the finish is undone: ${refused}`);
  }

  // The commits are whole: the trunk worktree goes back to the trunk, and the slug branch moves.
  const built = { branch: slugBranch, base: head, tip, history: reason ? 'one-commit' : 'per-change', ...(reason ? { reason } : {}), ...(drop ? { dropped: drop.trials, value: drop.value } : {}), changes: changes.map(({ row, ...c }) => c) };
  state.finishing.built = built;
  saveState(root, slug, state);
  if (own) removeWorktree(root, wt);
  else gitOk(wt, ['checkout', '-q', state.trunk], 'checkout');
  const ff = git(root, ['merge', '--ff-only', '-q', tip]);
  git(root, ['branch', '-D', temp]);
  if (!ff.ok) {
    delete state.finishing;
    saveState(root, slug, state);
    throw refuse(`${where} did not fast-forward to the commits of finish, and the finish is undone: ${ff.err || ff.out}`, personFix(`${where} moved while finish ran, so it did not fast-forward to the commits of finish. The person looks at what moved it; then finish runs again.`));
  }
  return built;
}

/**
 * Run the commit hooks of the repo in `wt` as a commit on `branch` would see them, without a commit
 * on it: HEAD of the worktree names `branch` for the time of the hooks, the index holds the tree of
 * `tip`, and `pre-commit` runs once, then `commit-msg` once for each message of `base..tip`. The
 * branch does not move. The worktree is a worktree of the loop, so the main checkout is not touched.
 * Returns why a hook refused, or null. A hook that changes files is a refusal too: the commits are made.
 */
function hooksAs(wt, branch, base, tip) {
  const back = gitOk(wt, ['symbolic-ref', 'HEAD'], 'symbolic-ref');
  const msgFile = resolve(wt, git(wt, ['rev-parse', '--git-path', 'OPTIMIZE_FINISH_MSG']).out);
  const shas = git(wt, ['rev-list', '--reverse', `${base}..${tip}`]).out.split(/\r?\n/).filter(Boolean);
  let refused = null;
  gitOk(wt, ['symbolic-ref', 'HEAD', `refs/heads/${branch}`], 'symbolic-ref');
  try {
    const pre = git(wt, ['hook', 'run', '--ignore-missing', 'pre-commit']);
    if (!pre.ok) refused = `pre-commit: ${pre.err || pre.out || 'exit code not 0'}`;
    for (const s of refused ? [] : shas) {
      writeFileSync(msgFile, `${git(wt, ['show', '-s', '--format=%B', s]).out}\n`);
      const r = git(wt, ['hook', 'run', '--ignore-missing', 'commit-msg', '--', msgFile]);
      if (!r.ok) { refused = `commit-msg: ${r.err || r.out || 'exit code not 0'}`; break; }
    }
  } finally {
    git(wt, ['symbolic-ref', 'HEAD', back]);
    rmSync(msgFile, { force: true });
  }
  const changed = refused ? '' : git(wt, ['status', '--porcelain', '--untracked-files=no']).out;
  if (changed) refused = `a hook changed tracked files: ${changed.split(/\r?\n/).slice(0, 3).join(', ')}`;
  return refused;
}

const finishBranch = (state) => `${state.trunk}--finish`;
const finishWorktree = (state) => `${state.worktree}--finish`;
const refOf = (root, name) => { const r = git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${name}^{commit}`]); return r.ok ? r.out : null; };
const isAncestor = (root, a, b) => git(root, ['merge-base', '--is-ancestor', a, b]).ok;

/**
 * What a finish that stopped midway left: its temporary branch, its own worktree, the trunk
 * worktree on the temporary branch or on the slug branch (while hooksAs ran), and its record in state.json.
 */
function finishLeft(root, state) {
  const temp = finishBranch(state);
  const slugBranch = state.finishing?.branch ?? state.slugBranch ?? null;
  const on = state.worktree && existsSync(state.worktree) ? currentBranch(state.worktree) : null;
  return {
    temp: refOf(root, temp),
    own: existsSync(finishWorktree(state)) ? finishWorktree(state) : null,
    trunkOn: on && (on === temp || on === slugBranch) ? on : null,
    marker: state.finishing ?? null,
  };
}
const anyLeft = (l) => !!(l.temp || l.own || l.trunkOn || l.marker);

/**
 * Put away what a finish that stopped left: the trunk worktree goes back on the trunk branch (a
 * cherry-pick, a merge or staged changes in progress go with a reset), the worktree of finish goes
 * when it holds no link, and the temporary branch is deleted. The slug branch is not touched.
 */
function clearFinishLeft(root, state, left) {
  const out = { recovered: [], removed: [], kept: [] };
  const temp = finishBranch(state);
  if (left.trunkOn) {
    const wt = state.worktree;
    const inProgress = ['CHERRY_PICK_HEAD', 'MERGE_HEAD'].filter((r) => git(wt, ['rev-parse', '--verify', '--quiet', r]).ok).map((r) => (r === 'MERGE_HEAD' ? 'a merge' : 'a cherry-pick'));
    const staged = !git(wt, ['diff', '--cached', '--quiet']).ok;
    // HEAD names the trunk again before the reset, so the reset puts the worktree at the trunk best and moves no branch.
    gitOk(wt, ['symbolic-ref', 'HEAD', `refs/heads/${state.trunk}`], 'symbolic-ref');
    resetTo(root, wt, 'HEAD');
    const what = [...inProgress, ...(staged && !inProgress.length ? ['staged changes'] : [])];
    out.recovered.push(`the trunk worktree was on ${left.trunkOn}${what.length ? ` with ${what.join(' and ')}` : ''}: it is back on ${state.trunk}`);
  }
  if (left.own) {
    try { resetTo(root, left.own, 'HEAD'); } catch { /* removeWorktree reports it */ }
    const res = removeWorktree(root, left.own);
    if (res.removed) { out.removed.push(left.own); out.recovered.push(`the worktree of finish ${left.own} is removed`); } else out.kept.push({ path: left.own, branch: temp, reason: res.reason });
  }
  if (refOf(root, temp)) {
    const d = git(root, ['branch', '-D', temp]);
    if (d.ok) { out.removed.push(temp); out.recovered.push(`the branch ${temp} is deleted`); } else out.kept.push({ path: null, branch: temp, reason: `git branch -D failed: ${d.err}` });
  }
  return out;
}

/**
 * The start of finish after one that stopped midway. The trunk branch must be where the loop left
 * it, or nothing changes. The slug branch moves only by the last fast-forward, so a finish that
 * stopped before it left the slug branch as it was: the leftovers go, and finish builds again.
 * When the slug branch holds the commits of the earlier finish, they are kept, and only the
 * records are left to write (`built`).
 */
function recoverFinish(root, slug, state) {
  const left = finishLeft(root, state);
  if (!anyLeft(left)) return { recovered: [], built: null };
  const trunkAt = refOf(root, state.trunk);
  if (trunkAt && trunkAt !== state.best.commit) throw refuse(`state-error: a finish stopped midway, and ${state.trunk} is at ${trunkAt.slice(0, 12)}, not at ${state.best.commit.slice(0, 12)} where the loop left it: the branch moved outside the loop, and finish changes nothing`, stateErrorFix());
  if (left.own) {
    const links = linksUnder(left.own);
    if (links.length) throw refuse(`a finish stopped midway, and its worktree ${left.own} holds links (${links.slice(0, 3).join(', ')}). A recursive delete can follow a link. Remove the links, then finish again`, personFix(`The worktree ${left.own} of a finish that stopped holds links, and a recursive delete can follow a link into the main checkout. The person removes the links by hand; then finish runs again.`));
  }
  const m = left.marker;
  const slugBranch = m?.branch ?? state.slugBranch ?? null;
  const slugAt = slugBranch ? refOf(root, slugBranch) : headOf(root);
  const landed = !!(m?.built && slugAt && isAncestor(root, m.built.tip, slugAt));
  // The slug branch holds commits of the temporary branch only after the fast-forward.
  if (!landed && m && left.temp && slugAt && left.temp !== m.base && isAncestor(root, left.temp, slugAt)) {
    throw refuse(`state-error: ${slugBranch ?? 'HEAD'} holds commits of ${finishBranch(state)} that finish did not move onto it: look at both branches, then delete ${finishBranch(state)}`, personFix(`${slugBranch ?? "HEAD"} holds commits of ${finishBranch(state)} that finish did not move onto it. The person looks at both branches and decides; nothing is deleted before that.`));
  }
  const out = clearFinishLeft(root, state, left);
  if (out.kept.length) throw refuse(`a finish stopped midway, and its leftovers stay: ${out.kept.map((k) => `${k.path ?? k.branch}: ${k.reason}`).join('; ')}`, leftoverFix('A finish that stopped left worktrees or branches that it could not put away; the error names each one and why.'));
  if (landed) out.recovered.push(`${slugBranch ?? 'HEAD'} holds the commits of the finish that stopped, up to ${m.built.tip.slice(0, 12)}: finish writes their records`);
  else {
    if (m && slugAt && slugAt !== m.base) out.recovered.push(`${slugBranch ?? 'HEAD'} moved since the finish that stopped: the commits are built on its new tip`);
    delete state.finishing;
  }
  if (!out.recovered.length) out.recovered.push('a finish stopped before it made its branch: its record is cleared');
  saveState(root, slug, state);
  return { recovered: out.recovered, built: landed ? m.built : null };
}

/**
 * The stash of finish. Without --stash, uncommitted changes to tracked files stop the finish. With
 * it, each such file is copied to optimize/finish-stash/ and stashed. A file that the commits or the
 * records of finish also write is refused: its pop would conflict.
 */
/** The uncommitted tracked files of the main checkout, and those of them that the commits or the records of finish also change. */
function stashOverlap(root, slug, state) {
  const files = git(root, ['diff', '--name-only', 'HEAD']).out.split(/\r?\n/).filter(Boolean);
  const changed = new Set(git(root, ['diff', '--name-only', 'HEAD', state.trunk]).out.split(/\r?\n/).filter(Boolean));
  const records = relative(root, wfDir(root, slug)).split('\\').join('/');
  return { files, overlap: files.filter((x) => changed.has(x) || x === records || x.startsWith(`${records}/`)) };
}
const finishStashDir = (root, slug) => join(optDir(root, slug), 'finish-stash');

/**
 * Why a finish of a complete loop cannot run without the person, or null: the main checkout is
 * not on the slug branch, a finish that stopped left its stashed files, or an uncommitted file
 * also changes in the commits or the records of finish (`--stash` refuses it).
 */
function finishBlock(root, slug, state) {
  const branch = state.slugBranch;
  const on = currentBranch(root);
  if (branch && on !== branch) return `the main checkout is on ${on || 'a detached HEAD'}, not on the slug branch ${branch}: the person switches to it`;
  if (existsSync(finishStashDir(root, slug))) return `a finish that stopped left the stashed files of the main checkout in ${finishStashDir(root, slug)}: the person puts them back with git stash pop --index and deletes that folder`;
  if (!git(root, ['status', '--porcelain', '--untracked-files=no']).out) return null;
  const { overlap } = stashOverlap(root, slug, state);
  return overlap.length ? `${overlap.join(', ')} have uncommitted changes and also change in the commits or the records of finish: the person commits them` : null;
}

function stashForFinish(root, slug, state, f) {
  const tracked = git(root, ['status', '--porcelain', '--untracked-files=no']).out;
  if (!tracked) return null;
  if (f.stash !== true) throw refuse('the main checkout has uncommitted changes to tracked files: commit or stash them, or run finish --stash, then finish again', personFix('The main checkout has uncommitted changes of the person. Ask the person: commit them, or let finish put them aside with finish --stash.'));
  const { files, overlap } = stashOverlap(root, slug, state);
  if (overlap.length) throw refuse(`finish --stash: ${overlap.join(', ')} also change in the commits or in the records of finish; commit them first`, personFix(`${overlap.join(", ")} have uncommitted changes and also change in the commits or the records of finish. The person commits them; then finish runs again.`));
  const dir = finishStashDir(root, slug);
  rmSync(dir, { recursive: true, force: true });
  const copies = files.map((x) => {
    const from = join(root, x);
    const to = join(dir, x);
    mkdirSync(dirname(to), { recursive: true });
    if (!existsSync(from)) return { path: x, deleted: true };
    writeFileSync(to, readFileSync(from));
    return { path: x, deleted: false };
  });
  gitOk(root, ['stash', 'push', '-q', '-m', `optimize finish ${slug}`, '--', ...files], 'stash');
  return { files, copies, dir };
}

/**
 * Pop the stash of finish. The pop gives back the index; the copies then give back the exact bytes,
 * because a checkout can change the line ends of a file. A failed pop keeps the stash and the copies.
 */
function popFinishStash(root, stash) {
  const pop = git(root, ['stash', 'pop', '-q', '--index']);
  if (!pop.ok) return { restored: false, files: stash.files, copies: stash.dir, error: `git stash pop failed: ${pop.err || pop.out}. The stash stays in git stash list, and the copies stay in ${stash.dir}` };
  const missing = [];
  for (const c of stash.copies) {
    const at = join(root, c.path);
    if (c.deleted) { if (existsSync(at)) missing.push(c.path); continue; }
    if (!existsSync(at)) { missing.push(c.path); continue; }
    writeFileSync(at, readFileSync(join(stash.dir, c.path)));
  }
  if (missing.length) return { restored: false, files: stash.files, copies: stash.dir, error: `${missing.join(', ')} did not come back from the stash; the copies stay in ${stash.dir}` };
  rmSync(stash.dir, { recursive: true, force: true });
  return { restored: true, files: stash.files };
}

/** A junction or a symbolic link under the worktree: a recursive delete can follow one into the main checkout. */
function linksUnder(dir, limit = 20) {
  const found = [];
  const stack = [dir];
  while (stack.length && found.length < limit) {
    const d = stack.pop();
    let entries = [];
    try { entries = readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      if (e.name === '.git') continue;
      const p = join(d, e.name);
      let st;
      try { st = lstatSync(p); } catch { continue; }
      if (st.isSymbolicLink()) found.push(relative(dir, p));
      else if (st.isDirectory()) stack.push(p);
    }
  }
  return found;
}

/**
 * Remove one optimize worktree, after the link check. It never forces: a worktree that git
 * refuses stays, and the caller records it.
 * CAUTION: `git worktree remove --force` deletes through a node_modules junction into the main checkout.
 */
function removeWorktree(root, wt) {
  if (!wt || !existsSync(wt)) return { removed: true };
  if (samePath(wt, root)) return { removed: false, reason: 'the path is the project root' };
  const links = linksUnder(wt);
  if (links.length) return { removed: false, reason: `the worktree holds links (${links.slice(0, 3).join(', ')}). A recursive delete can follow a link. Remove the links, then run cleanup again.` };
  const r = git(root, ['worktree', 'remove', wt]);
  if (!r.ok) return { removed: false, reason: `git worktree remove failed: ${r.err}. The worktree may hold files that git does not track; look at them, then remove the folder yourself.` };
  return { removed: true };
}

/** The cleanup after finish: the leftover worktrees of the rounds, the trunk worktree and branch, and the shared build folder. */
function cleanupAll(root, slug, state) {
  const out = { removed: [], kept: [] };
  const drop = (wt, branch) => {
    const had = wt && existsSync(wt);
    const res = removeWorktree(root, wt);
    if (!res.removed) { out.kept.push({ path: wt, branch, reason: res.reason }); return; }
    if (had) out.removed.push(wt);
    if (branch && git(root, ['branch', '-D', branch]).ok) out.removed.push(branch);
  };
  // What a finish that stopped midway left: the trunk worktree on its branch, its worktree, its branch.
  const left = finishLeft(root, state);
  if (left.trunkOn || left.own || left.temp) {
    let c;
    try { c = clearFinishLeft(root, state, left); } catch (e) { c = { removed: [], kept: [{ path: state.worktree, branch: finishBranch(state), reason: e.message }] }; }
    out.removed.push(...c.removed);
    out.kept.push(...c.kept);
  }
  const probeLeft = (p) => /--probe-[^\\/]+$/.test(p ?? '');
  for (const l of state.leftovers ?? []) if (!probeLeft(l.path)) drop(l.path, l.branch);
  removeProbes(root, state, probeTags(state), out);
  if (existsSync(refPath(state))) {
    try { assertWorktreePath(root, refPath(state)); resetTo(root, refPath(state), 'HEAD'); } catch { /* removeWorktree reports it */ }
    drop(refPath(state), null);
  }
  drop(state.worktree, state.trunk);
  // The build folders: the shared one, and the folders of the probes and of the reference worktree.
  const builds = state.buildDir ? [state.buildDir, `${state.buildDir}-probe`, `${state.buildDir}-ref`] : [];
  for (const bd of builds) {
    if (!existsSync(bd)) continue;
    // WARNING: a recursive delete. It deletes only the exact folders that follow from the folder that
    // state.json records, beside the trunk worktree, and only when they hold no link. A delete of a
    // path from the spec text, or through a link, can delete files of the main checkout.
    const links = linksUnder(bd);
    if (samePath(bd, root) || !samePath(dirname(bd), dirname(state.worktree))) out.kept.push({ path: bd, reason: 'the build folder is not beside the trunk worktree: remove it yourself' });
    else if (links.length) out.kept.push({ path: bd, reason: `the build folder holds links (${links.slice(0, 3).join(', ')}): remove them, then run cleanup again` });
    else { rmSync(bd, { recursive: true, force: true }); out.removed.push(bd); }
  }
  state.leftovers = out.kept.filter((k) => !builds.includes(k.path));
  state.cleanedAt = nowIso();
  saveState(root, slug, state);
  return out;
}

function cleanup(root, slug) {
  const state = readState(root, slug);
  if (!state) throw refuse('no baseline: nothing to clean up', agentFix('There is no loop of this slug: nothing to clean up. Run status to see the state.', opt(root, slug, 'status')));
  if (!state.finished) throw refuse('the loop is not finished: run finish first', statusFix(root, slug, 'Cleanup runs after finish: run status and go on with its next action.'));
  const out = cleanupAll(root, slug, state);
  return {
    ok: out.kept.length === 0, ...out,
    ...(out.kept.length ? {
      error: out.kept.map((k) => `${k.path}: ${k.reason}`).join('; '),
      fix: leftoverFix('Cleanup could not remove each worktree, branch or folder that the error names, for the reason it gives.'),
    } : {}),
  };
}

// ---------------------------------------------------------------------------
// report: which search mechanisms produced kept gain (lib/optimize.mjs mechanismReport)
// ---------------------------------------------------------------------------
function reportOf(root, slug, state, spec) {
  return mechanismReport(readResults(root, slug), { direction: spec.metric.direction, unit: spec.metric.unit, best: state?.best?.value ?? null });
}

function report(root, slug) {
  const state = readState(root, slug);
  if (!state) throw refuse('no baseline: nothing to report', statusFix(root, slug, 'The loop of this slug has no baseline yet: run status to see the state.'));
  const { spec } = loadSpec(root, slug);
  return { ok: true, slug, finished: !!state.finished, ...reportOf(root, slug, state, spec) };
}

/** The report of every optimize slug of the project, summed. The records may live in a linked records clone. */
function reportAll(root) {
  const home = workflowsRoot(root);
  const names = existsSync(home) ? readdirSync(home, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort() : [];
  const runs = [];
  const skipped = [];
  for (const slug of names) {
    if (!existsSync(resultsPath(root, slug)) || indexOf(root, slug)?.['workflow-type'] !== 'optimize') continue;
    try { runs.push(report(root, slug)); } catch (e) { skipped.push({ slug, reason: e.message }); }
  }
  return {
    ok: true,
    ...sumMechanismReports(runs),
    slugs: runs.map((r) => ({ slug: r.slug, unit: r.unit, trials: r.trials, keeps: r.keeps, keptGain: r.keptGain, finished: r.finished, idle: r.idle })),
    ...(skipped.length ? { skipped } : {}),
  };
}

/**
 * The clock of the wall-clock budget, under the measure lock: the time since the last command
 * counts up to a pause gap, and the time of this command counts whole (lib/optimize.mjs tickClock).
 */
function tick(root, slug, gapMs) {
  const state = readState(root, slug);
  if (!state || state.finished) return;
  tickClock(state, Date.now(), gapMs);
  saveState(root, slug, state);
}

/** Run `fn` while this process holds the measure lock. */
function withLock(root, slug, lane, fn) {
  const { spec } = loadSpec(root, slug);
  const l = waitLock(root, slug, spec, lane, 'trial', (h) => h.kind === 'probe');
  if (!l.ok) return l;
  try {
    tick(root, slug, pauseGapMs(spec));
    const out = fn();
    tick(root, slug, Infinity);
    return out;
  } finally { dropLock(root, slug); }
}

// ---------------------------------------------------------------------------
function flags(rest) {
  const pos = [];
  const f = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const v = rest[i + 1];
      let val = true;
      if (v !== undefined && !v.startsWith('--')) { val = v; i++; }
      // A repeated flag (`--skip a --skip b`) collects its values.
      f[k] = k in f ? [].concat(f[k], val) : val;
    } else pos.push(a);
  }
  return { pos, f };
}

export function main(argv = process.argv.slice(2)) {
  const [cmd, rootArg, slug, ...rest] = argv;
  if (!cmd || !rootArg || !slug) { process.stderr.write(`${USAGE}\n${USAGE_FIX}\n`); return 2; }
  const root = resolve(rootArg);
  const { pos, f } = flags(rest);
  let out;
  try {
    switch (cmd) {
      case 'metric-check': out = metricCheck(root, slug, f); break;
      case 'baseline': out = withLock(root, slug, null, () => baseline(root, slug)); break;
      case 'status': out = optimizeStatus(root, slug); break;
      case 'propose-context': out = proposeContext(root, slug, f); break;
      case 'trial': out = withLock(root, slug, typeof f.on === 'string' ? f.on : null, () => trial(root, slug, pos[0], f)); break;
      case 'round-open': out = withLock(root, slug, null, () => roundOpen(root, slug)); break;
      case 'round-close': out = withLock(root, slug, null, () => roundClose(root, slug)); break;
      case 'checkpoint': out = withLock(root, slug, null, () => checkpoint(root, slug)); break;
      case 'merge-consider': out = withLock(root, slug, null, () => mergeConsider(root, slug, f)); break;
      case 'merge-trial': out = withLock(root, slug, null, () => mergeTrial(root, slug, f)); break;
      case 'merge-close': out = withLock(root, slug, null, () => mergeClose(root, slug)); break;
      case 'finish': out = withLock(root, slug, null, () => finish(root, slug, f)); break;
      case 'ablate': out = withLock(root, slug, null, () => ablate(root, slug)); break;
      case 'cleanup': out = cleanup(root, slug); break;
      case 'probe-open': out = probeOpen(root, slug, f, { proposer: true }); break;
      case 'probe': out = probe(root, slug, f); break;
      case 'idea-claim': out = ideaClaim(root, slug, f); break;
      case 'profile': out = withLock(root, slug, null, () => profileRun(root, slug)); break;
      case 'profile-record': out = withLock(root, slug, null, () => profileRecord(root, slug, f)); break;
      case 'prune': out = withLock(root, slug, null, () => prune(root, slug)); break;
      case 'resume': out = withLock(root, slug, null, () => resumeLoop(root, slug, f)); break;
      case 'report': out = slug === '--all' ? reportAll(root) : report(root, slug); break;
      default: out = null;
    }
  } catch (e) {
    out = failureOf(e, 'optimize.mjs');
  }
  if (out === null) { process.stderr.write(`${USAGE}\n${USAGE_FIX}\n`); return 2; }
  withFix(out, 'optimize.mjs');
  process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
  return out.ok ? 0 : 1;
}

export { PLUGIN_ROOT };

if (isMainModule(import.meta.url)) {
  process.exitCode = main();
}
