// While the person is away, the watch wakes the session only for a question that needs them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { keptWhileAway } from '../../scripts/yolo-watch.mjs';
import { endAway, isAway, setAway } from '../../lib/presence.mjs';

test('only a question that needs the person passes while away', () => {
  const rows = [
    [{ event: 'commit', sha: 'abc', subject: 'x' }, true],
    [{ event: 'stage-end', stage: 'implement' }, true],
    [{ event: 'run-end', slug: 'demo' }, true],
    [{ event: 'stale', slug: 'demo' }, true],
    [{ event: 'question', questions: [{ key: 'scope-cut', class: 'intent' }] }, false],
    [{ event: 'question', questions: [{ key: 'some-new-question' }] }, false],
    [{ event: 'question', questions: [{ key: 'next-step', class: 'default:next-step' }] }, true],
    [{ event: 'watch-end', reason: 'done' }, false],
    [{ event: 'watch-timeout', minutes: 30 }, false],
  ];
  for (const [ev, kept] of rows) assert.equal(keptWhileAway(ev), kept, JSON.stringify(ev));
});

test('the away window of the project turns the filter on and off', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-away-'));
  try {
    assert.equal(isAway(root), false);
    setAway(root);
    assert.equal(isAway(root), true);
    endAway(root, { now: Date.now() + 1000 });
    assert.equal(isAway(root, { now: Date.now() + 2000 }), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
