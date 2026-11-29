// What the person sees of a run: every agent that runs, no quiet or ended run while an agent is
// open, and the end of a merge as news.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { applyLines, freshRunState, judgeSilence, livenessOf } from '../../lib/live-events.mjs';
import { journalAgents, runView } from '../../lib/drive-detach.mjs';

const T0 = Date.parse('2026-11-28T10:00:00Z');
const at = (min) => new Date(T0 + min * 60_000).toISOString();
const line = (min, event, agent, extra = {}) => ({ at: at(min), run: 'r1', seq: min, event, agent, ...extra });

// An implement runs; the verify of the slice before ends beside it.
const OVERLAP = [
  line(0, 'agent-start', 'implement:b', { stage: 'implement', slice: 'b' }),
  line(1, 'agent-start', 'verify:a', { stage: 'verify', slice: 'a' }),
  line(30, 'agent-end', 'verify:a', { status: 'complete' }),
];

test('a verify that ends beside a running implement: 60 minutes of silence is neither quiet nor ended', () => {
  const st = freshRunState();
  applyLines('demo', st, OVERLAP);
  const now = T0 + 90 * 60_000;
  // The transcript of the implement wrote a minute ago: the run is live.
  assert.deepEqual(judgeSilence('demo', st, now, T0, now - 60_000), []);
  assert.notEqual(livenessOf(st, now).state, 'ended');
  // With no sign of the implement, the silence is a stale agent, never the quiet end of the run.
  const events = judgeSilence('demo', st, now, T0);
  assert.equal(events.length, 1);
  assert.equal(events[0].event, 'stale');
  // When the implement ends too, silence reads as quiet again.
  applyLines('demo', st, [line(40, 'agent-end', 'implement:b', { status: 'complete' })]);
  assert.equal(judgeSilence('demo', st, now, T0)[0].event, 'quiet');
  assert.equal(livenessOf(st, now).state, 'ended');
});

test('the run view lists each open agent of the journal when the run has no drive folder', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'wf-run-view-'));
  try {
    const journal = path.join(root, 'journal.jsonl');
    const two = [line(0, 'agent-start', 'implement:b', { stage: 'implement', slice: 'b' }), line(1, 'agent-start', 'verify:a', { stage: 'verify', slice: 'a' })];
    writeFileSync(journal, `${two.map((l) => JSON.stringify(l)).join('\n')}\n`);
    const j = journalAgents(journal, { now: T0 + 10 * 60_000 });
    assert.deepEqual(j.agents.map((a) => [a.label, a.state]), [['implement:b', 'running'], ['verify:a', 'running']]);
    mkdirSync(path.join(root, 'project'), { recursive: true });
    const v = runView(path.join(root, 'project'), 'demo', { journalFile: journal, now: T0 + 10 * 60_000 });
    assert.equal(v.run, 'r1');
    assert.equal(v.agents.filter((a) => a.state === 'running').length, 2);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the end of a merge stage is news, with what it merged', () => {
  const st = freshRunState();
  const events = applyLines('demo', st, [
    line(0, 'agent-start', 'merge:a', { stage: 'merge', slice: 'a' }),
    line(3, 'agent-end', 'merge:a', { status: 'complete', merged: true, conflicts: [] }),
  ]);
  const end = events.find((e) => e.event === 'stage-end');
  assert.ok(end, JSON.stringify(events));
  assert.equal(end.stage, 'merge');
  assert.equal(end.slice, 'a');
  assert.equal(end.merged, true);
  assert.deepEqual(end.conflicts, []);
  assert.equal(end.worktreeRemoved, true);
  const failed = applyLines('demo', freshRunState(), [line(0, 'agent-start', 'merge:a', { stage: 'merge' }), line(3, 'agent-end', 'merge:a', { status: 'hard-stop', merged: false, conflicts: ['src/x.js'] })]);
  const f = failed.find((e) => e.event === 'stage-end');
  assert.deepEqual([f.merged, f.conflicts, f.worktreeRemoved], [false, ['src/x.js'], false]);
});
