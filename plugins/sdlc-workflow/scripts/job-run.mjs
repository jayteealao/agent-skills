#!/usr/bin/env node
// The runner of one long command of a run (`wf.mjs talk job`). It is started detached, with the
// record of the job as its one argument. It runs the command with its output in the log file,
// keeps the claim of the job alive, marks the run as busy, and writes the exit code at the end.
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, existsSync, fstatSync, openSync, readSync, statSync } from 'node:fs';
import { notFoundLine, shellOf } from '../lib/agent-shell.mjs';
import { JOB_BEAT_MS, killTree, readJob, stopMark, writeJob } from '../lib/jobs.mjs';
import { markBusy } from '../lib/progress.mjs';
import { pidAlive } from '../lib/proc.mjs';
import { uncommittedFiles } from '../lib/slice-checks.mjs';
import { release, renew } from '../lib/talk.mjs';

const file = process.argv[2];
const job = file ? readJob(file) : null;
if (!job) process.exit(2);

const iso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const quiet = (fn) => { try { return fn(); } catch { return null; } };

// The commit and the state of the tree that the command runs on: a check takes its commit from here.
const gitOut = (args) => { const r = spawnSync('git', ['-C', job.cwd, ...args], { encoding: 'utf8', windowsHide: true }); return r.status === 0 ? r.stdout.trim() : null; };
const headOf = () => gitOut(['rev-parse', 'HEAD']);
const head = headOf();
// The top folder of the checkout: a check refuses a job of another checkout than its own.
const top = head ? gitOut(['rev-parse', '--show-toplevel']) : null;
// The files that differ from HEAD, each with the hash of its content: a check names them in its proof.
const dirty = head ? (quiet(() => uncommittedFiles(job.cwd)) ?? []) : [];

// The log of a job is new: it opens for writing. An append handle breaks a Git Bash child on Windows
// (it exits 1 and writes nothing), so 'a' is kept only for a log that holds something already.
const fd = openSync(job.log, quiet(() => statSync(job.log).size) ? 'a' : 'w');
let shellName = null;
// A job with argv runs with no shell; env and unset change only the variables that the job names.
const env = { ...process.env, ...(job.env ?? {}) };
for (const k of job.unset ?? []) delete env[k];
const child = Array.isArray(job.argv) && job.argv.length
  ? spawn(job.argv[0], job.argv.slice(1), { cwd: job.cwd, env, stdio: ['ignore', fd, fd], windowsHide: true })
  : (() => {
    // A command line runs in the shell that its docs are written for: Git Bash on Windows (lib/agent-shell.mjs).
    const sh = shellOf(job.command, { env });
    shellName = sh.name;
    return spawn(sh.file, sh.args, { cwd: job.cwd, env: sh.env, shell: sh.shell, stdio: ['ignore', fd, fd], windowsHide: true });
  })();
writeJob(file, { runnerPid: process.pid, childPid: child.pid ?? null, head, ...(top ? { top } : {}), dirty, ...(shellName ? { shell: shellName } : {}) });
const startedMs = Date.now();
let timedOut = false;
let hostGone = false;
quiet(() => markBusy(job.projectRoot, `the job ${job.name}`));

let claimLost = false;
const beat = setInterval(() => {
  quiet(() => writeJob(file, { beatAt: iso() }));
  quiet(() => markBusy(job.projectRoot, `the job ${job.name}`));
  if (job.hold && !claimLost) {
    // A lease that is lost stays lost: the command runs on, and the end of the job says so.
    try { renew(job.hold.dir, job.by, job.hold.resource, { epoch: job.hold.epoch, scope: job.hold.scope ?? null, ...(job.hold.leaseMs ? { leaseMs: job.hold.leaseMs } : {}) }); } catch { claimLost = true; }
  }
}, JOB_BEAT_MS);

// The ends that the command does not choose, looked at every 2 seconds:
// - A stop: its mark asks the runner to end the command, also when the stop came before the
//   runner had written its process.
// - The job belongs to a run. When the host process of that run is gone, nobody waits for the job.
// - A command that outlives its limit is ended: a job that hangs holds no resource for ever.
let stopped = false;
const guard = setInterval(() => {
  if (timedOut || hostGone || stopped) return;
  if (existsSync(stopMark(file))) { stopped = true; quiet(() => killTree(child.pid)); return; }
  if (job.hostPid && !pidAlive(job.hostPid)) hostGone = true;
  else if (job.maxMs && Date.now() - startedMs > job.maxMs) timedOut = true;
  if (timedOut || hostGone) quiet(() => killTree(child.pid));
}, 2000);

// The end of the log: a shell that did not find a command says so there.
function logTail() {
  try {
    const f = openSync(job.log, 'r');
    try { const size = fstatSync(f).size; const n = Math.min(size, 64 * 1024); const b = Buffer.alloc(n); readSync(f, b, 0, n, size - n); return b.toString('utf8'); } finally { closeSync(f); }
  } catch { return ''; }
}

function end(exit, signal) {
  clearInterval(beat);
  clearInterval(guard);
  quiet(() => closeSync(fd));
  const notFound = job.command && !stopped && !timedOut && !hostGone ? quiet(() => notFoundLine(exit, logTail())) : null;
  if (job.hold && !claimLost) quiet(() => release(job.hold.dir, job.by, job.hold.resource, { epoch: job.hold.epoch, scope: job.hold.scope ?? null }));
  quiet(() => markBusy(job.projectRoot, null));
  // A job that `talk jobs --stop` ended keeps that end.
  if (stopped) writeJob(file, { state: 'done', exit: null, stopped: true, headEnd: headOf(), endedAt: readJob(file)?.endedAt ?? iso() });
  else if (readJob(file)?.state === 'running') writeJob(file, { state: 'done', exit: timedOut || hostGone ? null : exit ?? null, ...(timedOut ? { timedOut: true } : {}), ...(hostGone ? { hostGone: true, stopped: true } : {}), headEnd: headOf(), ...(signal ? { signal } : {}), ...(claimLost ? { claimLost: true } : {}), ...(notFound ? { notFound } : {}), endedAt: iso() });
  process.exit(0);
}
child.on('exit', (code, signal) => end(code, signal));
child.on('error', (e) => { quiet(() => writeJob(file, { error: e.message })); end(127, null); });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { quiet(() => child.kill()); });
