// The runner of one job (scripts/job-run.mjs), run here in the foreground on a record that
// lib/jobs.mjs startJob wrote: the command's output goes to the log, the exit code and the
// commit lands on the record, and a stop mark or a limit ends the command.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { readJob, startJob, stopMark } from '../../lib/jobs.mjs';

const tmp = () => mkdtempSync(path.join(tmpdir(), 'sdlc-job-run-'));

/** Write the record of a job with startJob, then run its runner to its end in this process's place. */
function runJob(root, opts) {
  let args = null;
  const job = startJob(root, 'demo', { by: 'session', name: 'check', ...opts, run: (_exe, a) => { args = a; return { pid: null, unref() {} }; } });
  const file = args[1];
  assert.match(path.basename(args[0]), /^job-run\.mjs$/, 'startJob hands the record to the runner');
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', windowsHide: true, timeout: 60_000 });
  assert.equal(r.status, 0, `the runner ends with 0: ${r.stderr}`);
  return { job, file, end: readJob(file) };
}

test('a job writes its output to the log, and its exit code, runner and end on the record', () => {
  const root = tmp();
  try {
    const { job, end } = runJob(root, { argv: [process.execPath, '-e', 'console.log("hello from the job"); process.exit(3)'] });
    assert.equal(end.state, 'done');
    assert.equal(end.exit, 3);
    assert.ok(Number.isInteger(end.runnerPid));
    assert.ok(end.endedAt);
    assert.equal(end.timedOut, undefined);
    assert.equal(end.stopped, undefined);
    assert.match(readFileSync(job.log, 'utf8'), /hello from the job/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a job runs with the variables it names, and without the ones it unsets', () => {
  const root = tmp();
  const saved = process.env.SDLC_JOB_RUN_TEST_DROP;
  process.env.SDLC_JOB_RUN_TEST_DROP = 'still here';
  try {
    const code = 'console.log(`keep=${process.env.SDLC_JOB_RUN_TEST_KEEP ?? "none"} drop=${process.env.SDLC_JOB_RUN_TEST_DROP ?? "none"}`)';
    const { job, end } = runJob(root, { argv: [process.execPath, '-e', code], env: { SDLC_JOB_RUN_TEST_KEEP: 'yes' }, unset: ['SDLC_JOB_RUN_TEST_DROP'] });
    assert.equal(end.exit, 0);
    assert.match(readFileSync(job.log, 'utf8'), /keep=yes drop=none/);
  } finally {
    if (saved === undefined) delete process.env.SDLC_JOB_RUN_TEST_DROP; else process.env.SDLC_JOB_RUN_TEST_DROP = saved;
    rmSync(root, { recursive: true, force: true });
  }
});

test('a job in a git checkout names the commit it ran on, and the files that differ from it', (t) => {
  const root = tmp();
  const git = (...a) => spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...a], { encoding: 'utf8', windowsHide: true });
  try {
    if (git('init', '-q').status !== 0) { t.skip('git is not available'); return; }
    writeFileSync(path.join(root, 'a.txt'), 'a\n');
    git('add', 'a.txt');
    git('commit', '-q', '-m', 'one');
    const head = git('rev-parse', 'HEAD').stdout.trim();
    writeFileSync(path.join(root, 'a.txt'), 'changed\n');
    const { end } = runJob(root, { argv: [process.execPath, '-e', 'process.exit(0)'] });
    assert.equal(end.head, head);
    assert.equal(end.headEnd, head);
    assert.ok(Array.isArray(end.dirty) && end.dirty.length >= 1, 'the changed file is named');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a stop mark that came before the runner ends the command, and the job says it was stopped', () => {
  const root = tmp();
  try {
    let args = null;
    startJob(root, 'demo', { by: 'session', name: 'long', argv: [process.execPath, '-e', 'setTimeout(() => {}, 60000)'], run: (_e, a) => { args = a; return { pid: null, unref() {} }; } });
    writeFileSync(stopMark(args[1]), 'stop\n');
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', windowsHide: true, timeout: 30_000 });
    assert.equal(r.status, 0);
    const end = readJob(args[1]);
    assert.equal(end.state, 'done');
    assert.equal(end.stopped, true);
    assert.equal(end.exit, null);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a command that outlives its limit is ended and marked as timed out', () => {
  const root = tmp();
  try {
    const { end } = runJob(root, { argv: [process.execPath, '-e', 'setTimeout(() => {}, 60000)'], maxMs: 1 });
    assert.equal(end.state, 'done');
    assert.equal(end.timedOut, true);
    assert.equal(end.exit, null);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a runner with no record exits 2 and writes nothing', () => {
  const runner = fileURLToPath(new URL('../../scripts/job-run.mjs', import.meta.url));
  assert.equal(spawnSync(process.execPath, [runner], { windowsHide: true }).status, 2);
  assert.equal(spawnSync(process.execPath, [runner, path.join(tmpdir(), 'sdlc-no-such-job.json')], { windowsHide: true }).status, 2);
});
