// One reading of whether a driver run is live, shared by campaign, orchestrate and the watch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import path from 'node:path';

import { appendRunEnd, driverHolds, driverLive, writeProgress } from '../../lib/progress.mjs';

function fixture() {
  const dir = mkdtempSync(path.join(tmpdir(), 'driver-live-'));
  mkdirSync(dir, { recursive: true });
  const put = (l) => appendFileSync(path.join(dir, '.driver-journal.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), run: 'r1', ...l })}\n`);
  return { dir, put, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('a journal that ends with the run-end agent\'s own end line is not live', () => {
  const f = fixture();
  try {
    f.put({ event: 'agent-start', agent: 'implement:a' });
    f.put({ event: 'run-end', agent: 'run-end' });
    f.put({ event: 'agent-end', agent: 'run-end', status: 'complete' });
    assert.equal(driverLive(f.dir, 's'), false);
  } finally { f.done(); }
});

test('an orchestrate run is not live through its own journal lines', () => {
  const f = fixture();
  try {
    f.put({ event: 'agent-start', agent: 'unit', run: 'orchestrate-1' });
    assert.equal(driverLive(f.dir, 's', { ignore: (l) => String(l.run).startsWith('orchestrate-') }), false);
    assert.equal(driverLive(f.dir, 's'), true);
  } finally { f.done(); }
});

test('a record that says stopped after the last line ends the run with no run-end line', () => {
  const f = fixture();
  try {
    f.put({ event: 'agent-start', agent: 'implement:a', at: '2026-12-05T09:00:00Z' });
    writeProgress(f.dir, { run: 'r1', driver: 'yolo', status: 'stopped', reason: 'tests red' }, { now: '2026-12-05T09:01:00Z' });
    assert.equal(driverLive(f.dir, 's'), false);
  } finally { f.done(); }
});

test('the host process decides when the record names one', () => {
  const f = fixture();
  try {
    f.put({ event: 'agent-start', agent: 'implement:a' });
    writeProgress(f.dir, { run: 'r1', driver: 'yolo', status: 'running', host: hostname(), hostPid: 4242 });
    assert.equal(driverLive(f.dir, 's', { alive: () => false }), false, 'a dead host is dead at once');
    assert.equal(driverLive(f.dir, 's', { alive: () => true, now: Date.now() + 3 * 3600_000 }), true, 'a live host is live through silence');
  } finally { f.done(); }
});

test('an inferred end is written once and marked', () => {
  const f = fixture();
  try {
    f.put({ event: 'agent-start', agent: 'implement:a' });
    const line = appendRunEnd(f.dir, { stoppedAt: 'driver', agent: 'watch', inferred: true });
    assert.equal(line.inferred, true);
    assert.equal(appendRunEnd(f.dir, { inferred: true }), null, 'the second end of one run appends nothing');
    assert.equal(readFileSync(path.join(f.dir, '.driver-journal.jsonl'), 'utf8').trim().split('\n').length, 2);
    assert.equal(driverLive(f.dir, 's'), false);
  } finally { f.done(); }
});

test('driverHolds: the slice of an open stage is held, a slice the driver has not reached is not, and a verify behind counts', () => {
  const f = fixture();
  try {
    f.put({ event: 'agent-start', agent: 'plan:a' });
    f.put({ event: 'agent-end', agent: 'plan:a', status: 'complete' });
    f.put({ event: 'agent-start', agent: 'implement:a' });
    assert.deepEqual(driverHolds(f.dir, 's'), ['a']);
    assert.deepEqual(driverHolds(f.dir, 's', ['a', 'b', 'c']), ['a'], 'b and c are not reached: they may change');
    // The verify of a runs behind while b implements: both are held.
    f.put({ event: 'agent-end', agent: 'implement:a', status: 'complete' });
    f.put({ event: 'agent-start', agent: 'verify:a', stage: 'verify', slice: 'a' });
    f.put({ event: 'agent-start', agent: 'implement:b' });
    assert.deepEqual(driverHolds(f.dir, 's', ['a', 'b', 'c']).sort(), ['a', 'b']);
    // Between two stages the driver still works on the slice of its newest stage line.
    f.put({ event: 'agent-end', agent: 'verify:a', status: 'complete' });
    f.put({ event: 'agent-end', agent: 'implement:b', status: 'complete' });
    assert.deepEqual(driverHolds(f.dir, 's', ['a', 'b']), ['b']);
    // No run: nothing is held.
    f.put({ event: 'run-end', agent: 'main-session' });
    assert.deepEqual(driverHolds(f.dir, 's'), []);
  } finally { f.done(); }
});
