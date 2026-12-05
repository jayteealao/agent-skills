// The yolo watch as a job (lib/watch-job.mjs): one watch job per workflow, the watch script with
// its limit, and the driver process only when it is a real one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import { WATCH_JOB_MINUTES, WATCH_JOB_NAME, startWatchJob } from '../../lib/watch-job.mjs';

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

test('a watch job lasts a day', () => {
  assert.equal(WATCH_JOB_NAME, 'watch');
  assert.equal(WATCH_JOB_MINUTES, 24 * 60);
});
