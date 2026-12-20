// The yolo watch as a job (lib/watch-job.mjs): one watch job per workflow, the watch script with
// its limit, and the driver process only when it is a real one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { jobFile } from '../../lib/jobs.mjs';
import { runDir } from '../../lib/records-root.mjs';
import { WATCH_JOB_MINUTES, WATCH_JOB_NAME, WATCH_STATE_FILE, keepWatchJob, startWatchJob } from '../../lib/watch-job.mjs';

const capture = () => {
  const calls = [];
  return { calls, start: (root, slug, o) => { calls.push({ root, slug, ...o }); return { id: 'J-1', state: 'running' }; } };
};

test('the watch job runs the watch script with its limit, keyed once per workflow', () => {
  const c = capture();
  const r = startWatchJob('/repo', 'demo', { start: c.start });
  assert.deepEqual(r, { id: 'J-1', state: 'running' }, 'the job that the start gives is returned');
  const [call] = c.calls;
  assert.equal(call.root, '/repo');
  assert.equal(call.slug, 'demo');
  assert.equal(call.key, 'watch demo');
  assert.equal(call.name, WATCH_JOB_NAME);
  assert.equal(call.by, 'session');
  assert.equal(call.maxMs, (WATCH_JOB_MINUTES + 10) * 60_000, 'the job outlives the watch limit by a margin');
  assert.equal(call.argv[0], process.execPath);
  assert.equal(path.basename(call.argv[1]), 'yolo-watch.mjs');
  assert.deepEqual(call.argv.slice(2), ['/repo', 'demo', '--max-minutes', String(WATCH_JOB_MINUTES)]);
});

test('a driver process is passed on only when it is a positive whole number', () => {
  const c = capture();
  startWatchJob('/repo', 'demo', { start: c.start, driverPid: 4242, by: 'driver' });
  startWatchJob('/repo', 'demo', { start: c.start, driverPid: '77' });
  for (const bad of [0, -1, 'x', 1.5, null]) startWatchJob('/repo', 'demo', { start: c.start, driverPid: bad });
  assert.deepEqual(c.calls[0].argv.slice(-2), ['--driver-pid', '4242']);
  assert.equal(c.calls[0].by, 'driver');
  assert.deepEqual(c.calls[1].argv.slice(-2), ['--driver-pid', '77']);
  for (const call of c.calls.slice(2)) assert.ok(!call.argv.includes('--driver-pid'));
});

test('a watch job that ended while its run goes on starts again, and only then', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-watch-keep-'));
  try {
    const c = capture();
    const now = Date.parse('2026-12-02T10:00:00Z');
    const job = (over) => { mkdirSync(path.dirname(jobFile(root, 'demo', 'J-1')), { recursive: true }); writeFileSync(jobFile(root, 'demo', 'J-1'), JSON.stringify({ id: 'J-1', name: 'watch', by: 'session', state: 'done', exit: 0, startedAt: '2026-12-01T10:00:00Z', endedAt: '2026-12-02T09:59:00Z', ...over })); };
    const state = (polledAt) => { mkdirSync(runDir(root, 'demo'), { recursive: true }); writeFileSync(path.join(runDir(root, 'demo'), WATCH_STATE_FILE), JSON.stringify({ polledAt })); };
    const keep = (alive = true) => keepWatchJob(root, 'demo', { now, start: c.start, live: () => alive });
    assert.equal(keep(), null, 'no session started a watch job');
    job();
    state(now - 5000);
    assert.equal(keep(), null, 'a watch polled it a moment ago');
    state(now - 10 * 60_000);
    assert.equal(keep(false), null, 'the run ended');
    job({ stopped: true });
    assert.equal(keep(), null, 'the session stopped it');
    job({ startedAt: new Date(now - 2000).toISOString() });
    assert.equal(keep(), null, 'it was started a moment ago');
    assert.equal(c.calls.length, 0);
    job();
    assert.equal(keep()?.id, 'J-1');
    assert.equal(c.calls[0].key, 'watch demo');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a watch job lasts a day', () => {
  assert.equal(WATCH_JOB_NAME, 'watch');
  assert.equal(WATCH_JOB_MINUTES, 24 * 60);
});
