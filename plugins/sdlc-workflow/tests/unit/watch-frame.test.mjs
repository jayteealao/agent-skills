// A frame of `progress watch` after the first shows only what changed (lib/drive-detach.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { frameDelta, readLastFrame, runViewLines, writeLastFrame } from '../../lib/drive-detach.mjs';

const view = (agents, notes = []) => ({ run: 'r1', ended: false, driver: { pid: 7, alive: true }, watch: null, agents, notes });
const A = { n: 1, label: 'implement:a', state: 'running', minutes: 4 };
const B = { n: 2, label: 'plan:b', state: 'running', minutes: 1 };

test('the first frame is the whole view', () => {
  const lines = runViewLines(view([A, B], ['- 10:00 stage start']), 'run r1: implement a');
  assert.deepEqual(frameDelta(null, lines), lines);
});

test('a frame with no change is one short line', () => {
  const lines = runViewLines(view([A, B]), 'p');
  const again = frameDelta(lines, runViewLines(view([A, B]), 'p'));
  assert.equal(again.length, 1);
  assert.ok(again[0].length < 40);
});

test('a change shows only the lines that changed', () => {
  const before = runViewLines(view([A, B], ['- one']), 'p');
  const after = runViewLines(view([{ ...A, minutes: 5 }, B], ['- one', '- two']), 'p');
  const d = frameDelta(before, after);
  assert.ok(d.length < after.length);
  assert.ok(d.some((l) => l.includes('implement:a') && l.includes('5 min')));
  assert.ok(d.includes('  - two'));
  assert.ok(!d.some((l) => l.includes('plan:b')), 'an agent that did not change is not shown again');
});

test('a --once frame compares with the last frame that a --once kept for the run', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'watch-frame-'));
  try {
    assert.equal(readLastFrame(dir), null);
    writeLastFrame(dir, ['a', 'b']);
    assert.deepEqual(readLastFrame(dir), ['a', 'b']);
    assert.equal(readLastFrame(null), null);
    writeLastFrame(null, ['x']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
