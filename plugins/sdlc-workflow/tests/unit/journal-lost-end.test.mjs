// A stage agent that returned without its agent-end line: the watch closes it when a later stage of
// the same slice starts, and the end that the driver writes (`line --if-missing`) is written only
// when the agent's own end is missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { applyLines, freshRunState, laterStageCloses, openAgents } from '../../lib/live-events.mjs';
import { appendJournalLine, endMissing } from '../../scripts/yolo-watch.mjs';

const line = (seq, event, agent, extra = {}) => ({ at: new Date(Date.UTC(2026, 11, 5, 12, seq)).toISOString(), run: 'r1', seq, event, agent, ...extra });

test('a later stage of the same slice closes the earlier stage that lost its end line', () => {
  const st = freshRunState();
  applyLines('demo', st, [
    line(0, 'agent-start', 'implement:keeper', { stage: 'implement', slice: 'keeper' }),
    line(1, 'agent-start', 'implement:shot', { stage: 'implement', slice: 'shot' }),
    line(2, 'agent-start', 'verify:keeper', { stage: 'verify', slice: 'keeper' }),
  ]);
  assert.deepEqual(openAgents(st).sort(), ['implement:shot', 'verify:keeper'], 'the implement of another slice still runs');
});

test('a plan of another slice, a slug-wide agent or an earlier stage closes nothing', () => {
  const open = { 'implement:a': 'x', 'verify:b': 'y', 'plan:c': 'z' };
  assert.deepEqual(laterStageCloses(open, 'plan', 'a'), []);
  assert.deepEqual(laterStageCloses(open, 'review', null), []);
  assert.deepEqual(laterStageCloses(open, 'implement', 'b'), [], 'a verify is not earlier than an implement');
  assert.deepEqual(laterStageCloses(open, 'review', 'b'), ['verify:b']);
});

test('line --if-missing writes the end only for an agent whose start has no end', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'lost-end-'));
  try {
    const file = path.join(dir, '.driver-journal.jsonl');
    writeFileSync(file, [
      line(1, 'agent-start', 'implement:a', { stage: 'implement', slice: 'a', phase: 'Drive' }),
      line(2, 'agent-start', 'plan:b', { stage: 'plan', slice: 'b', phase: 'Drive' }),
      line(2, 'agent-end', 'plan:b', { stage: 'plan', slice: 'b', status: 'complete' }),
    ].map((l) => `${JSON.stringify(l)}\n`).join(''));
    const flags = (agent, seq, stage, slice) => ({ run: 'r1', seq, event: 'agent-end', agent, phase: 'Drive', stage, slice, status: 'complete', 'if-missing': true });
    assert.equal(endMissing(file, { run: 'r1', seq: 1, agent: 'implement:a' }), true);
    const wrote = appendJournalLine(file, null, flags('implement:a', 1, 'implement', 'a'));
    assert.equal(wrote.by, 'driver');
    assert.equal(appendJournalLine(file, null, flags('implement:a', 1, 'implement', 'a')), null, 'written once');
    assert.equal(appendJournalLine(file, null, flags('plan:b', 2, 'plan', 'b')), null, 'the agent wrote its own end');
    assert.equal(appendJournalLine(file, null, flags('verify:c', 3, 'verify', 'c')), null, 'an agent with no start (a stop-request check stopped it) gets no end');
    const lines = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(lines.length, 4);
    assert.deepEqual([lines[3].event, lines[3].agent, lines[3].seq, lines[3].status], ['agent-end', 'implement:a', 1, 'complete']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
