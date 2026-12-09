// A reload of the MCP server while the session waits on the yolo watch: the host may keep polling
// the Task it held, and the session waits again from the same cursor. The two waits share one
// cursor; only the newest one delivers, so each numbered watch event reaches the session once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { appendWatchEvents, readWatchWait, startWatchWait, watchEventsPath } from '../../lib/watch-events.mjs';
import { callTool, taskOf } from '../../mcp/tools.mjs';

const tmp = () => mkdtempSync(path.join(tmpdir(), 'sdlc-watch-reload-'));
const SLUG = 'demo';
// A cursor at the start of every source: the journal, the talk, the job ends and the watch.
const START = 'E-0-0-0-0';

/** A watch wait as a client with Tasks makes it; returns the Task id. No workflow folder, so no watch job starts. */
async function watchWait(root, cursor) {
  const r = await callTool('wf_wait', { for: 'run', slug: SLUG, source: 'watch', cursor }, { root, tasks: true });
  assert.equal(r.ok, true, JSON.stringify(r));
  return r.task.id;
}

/** The seq numbers that a Task delivers, or null while it delivers nothing. */
const delivered = (root, id) => {
  const t = taskOf(id, root);
  return t.status === 'completed' ? t.result.data.events.map((e) => e.seq) : null;
};

test('two waits from one cursor deliver each watch event once, also when the old Task is polled again', async () => {
  const root = tmp();
  try {
    const first = await watchWait(root, START);
    const second = await watchWait(root, START);
    const cursorOf = (id) => id.split('~')[2];
    assert.equal(cursorOf(first), cursorOf(second), 'both waits read from the same cursor');
    assert.notEqual(first, second, 'each start carries its own mark');
    assert.equal(readWatchWait(root, SLUG), second.split('~').at(-1));

    appendWatchEvents(watchEventsPath(root, SLUG), [{ event: 'stage-end' }, { event: 'question' }]);
    const seen = [];
    // The host polls both Tasks, the stale one more than once.
    for (const id of [first, second, first]) {
      const t = taskOf(id, root);
      if (id === first) assert.equal(t.status, 'cancelled', 'the wait from before the reload is stale');
      if (t.status === 'completed') seen.push(...t.result.data.events.map((e) => e.seq));
    }
    assert.deepEqual(seen, [1, 2]);

    // The next wait goes on from the cursor that the delivering Task gave: only the new event comes.
    const next = taskOf(second, root).result.next[0].arguments;
    assert.equal(next.source, 'watch');
    const third = await watchWait(root, next.cursor);
    assert.equal(delivered(root, third), null, 'nothing new yet');
    appendWatchEvents(watchEventsPath(root, SLUG), [{ event: 'run-end' }]);
    assert.deepEqual(delivered(root, third), [3]);
    assert.equal(taskOf(second, root).status, 'cancelled', 'a newer wait makes the one before stale');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a run wait that names its seconds reads once: a run with no events returns at once, also on a client with Tasks', async () => {
  const root = tmp();
  try {
    const t0 = Date.now();
    const r = await callTool('wf_wait', { for: 'run', slug: SLUG, cursor: START, source: 'all', seconds: 0 }, { root, tasks: true });
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.task, undefined, 'no Task waits on a bounded read');
    assert.equal(r.data.state, 'waiting');
    assert.deepEqual(r.data.events, []);
    assert.ok(r.data.cursor, 'the cursor to read from later');
    assert.ok(Date.now() - t0 < 5000, 'no wait');
    assert.match(r.next[0].why, /no events yet: keep the cursor/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('two starts in the same millisecond still get two marks, and only the newer one delivers', () => {
  const root = tmp();
  try {
    const a = startWatchWait(root, SLUG, 1_000_000);
    const b = startWatchWait(root, SLUG, 1_000_000);
    assert.notEqual(a, b);
    assert.ok(parseInt(b, 36) > parseInt(a, 36));
    const c = startWatchWait(root, SLUG, 5);
    assert.ok(parseInt(c, 36) > parseInt(b, 36), 'a clock that went back still gives a newer mark');
    appendWatchEvents(watchEventsPath(root, SLUG), [{ event: 'stage-end' }]);
    const ids = [a, b, c].map((m) => ['watch', SLUG, START, '', m].join('~'));
    assert.deepEqual(ids.map((id) => taskOf(id, root).status), ['cancelled', 'cancelled', 'completed']);
    assert.deepEqual(delivered(root, ids[2]), [1]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
