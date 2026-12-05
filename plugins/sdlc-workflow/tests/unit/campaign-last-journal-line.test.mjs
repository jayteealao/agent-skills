// The last line of a driver journal that says where the run stands: a run-end agent that ended
// complete, in a run whose record says done, ended the run even when its end line is missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { driverLive, lastJournalLine } from '../../scripts/campaign.mjs';
import { writeProgress } from '../../lib/progress.mjs';
import { workflowDir } from '../../lib/records-root.mjs';

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'campaign-last-line-'));
  const dir = workflowDir(root, 'demo');
  mkdirSync(dir, { recursive: true });
  const put = (l) => appendFileSync(path.join(dir, '.driver-journal.jsonl'), `${JSON.stringify({ at: '2026-12-04T09:00:00Z', run: 'r1', ...l })}\n`);
  return { root, dir, put, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('a run-end line is the end; the run-end agent lines around it are skipped', () => {
  const f = fixture();
  try {
    f.put({ event: 'agent-end', agent: 'review' });
    f.put({ event: 'agent-start', agent: 'run-end' });
    f.put({ event: 'run-end', agent: 'run-end' });
    f.put({ event: 'agent-end', agent: 'run-end', status: 'complete' });
    assert.equal(lastJournalLine(f.root, 'demo').event, 'run-end');
  } finally { f.done(); }
});

test('with no end line, a complete run-end agent ends the run only when the run record says done', () => {
  const f = fixture();
  try {
    f.put({ event: 'agent-end', agent: 'review' });
    f.put({ event: 'agent-start', agent: 'run-end' });
    f.put({ event: 'agent-end', agent: 'run-end', status: 'complete' });
    writeProgress(f.dir, { run: 'r1', driver: 'yolo', status: 'stopped', reason: 'tests red' });
    assert.equal(lastJournalLine(f.root, 'demo').agent, 'review', 'a stopped run has not ended clean');
    writeProgress(f.dir, { status: 'done' });
    const last = lastJournalLine(f.root, 'demo');
    assert.deepEqual([last.event, last.stoppedAt, last.from], ['run-end', undefined, 'run-end agent']);
  } finally { f.done(); }
});

test('a run whose run-end agent wrote its end line after the run-end line is not live', () => {
  const f = fixture();
  try {
    f.put({ event: 'agent-start', agent: 'orient' });
    assert.equal(driverLive(f.root, 'demo'), true, 'a fresh journal with no end is live');
    f.put({ event: 'agent-start', agent: 'run-end' });
    f.put({ event: 'run-end', agent: 'run-end' });
    f.put({ event: 'agent-end', agent: 'run-end', status: 'complete' });
    assert.equal(driverLive(f.root, 'demo'), false);
  } finally { f.done(); }
});
