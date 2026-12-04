// The issues of a run are investigated within two caps: issues.maxParallel at once, and
// issues.maxPerRun in all, a second investigation counted too. An issue that an earlier run
// investigated is placed from its record, and one that waits for the person is placed again only
// once the person answered it.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { issueInvestigations } from '../../../skills/wf/workflows/yolo/issues.mjs';

const issue = (n, more = {}) => ({ id: `T-${n}`, by: 'verify:a', text: `issue ${n}`, ...more });

/** The investigations, with each agent held open until the test ends it. */
function work(caps, more = {}) {
  const started = [];
  const ends = new Map();
  const logs = [];
  const w = issueInvestigations({
    ...caps,
    log: (m) => logs.push(m),
    investigate: (i, final) => { started.push([i.id, final]); return new Promise((r) => ends.set(i.id, r)); },
    ...more,
  });
  const end = async (id, result = { ok: true, record: 'r' }) => { ends.get(id)(result); await w.runs.get(id).promise; };
  return { w, started, logs, end };
}

test('no more than maxParallel investigations run at once; the next boundary starts the rest', async () => {
  const { w, started, end } = work({ maxParallel: 2, maxPerRun: 12 });
  const open = [issue(1), issue(2), issue(3)];
  w.start(open);
  assert.deepEqual(started.map(([id]) => id), ['T-1', 'T-2']);
  assert.equal(w.active(), 2);
  w.start(open);
  assert.equal(started.length, 2, 'a boundary with no free place starts none');
  await end('T-1');
  w.start(open);
  assert.deepEqual(started.map(([id]) => id), ['T-1', 'T-2', 'T-3']);
});

test('past maxPerRun an issue is not investigated in this run, and the report says so once', async () => {
  const { w, started, logs, end } = work({ maxParallel: 3, maxPerRun: 2 });
  const open = [issue(1), issue(2), issue(3)];
  w.start(open);
  await end('T-1');
  await end('T-2');
  w.start(open);
  w.start(open);
  assert.equal(started.length, 2);
  assert.deepEqual(w.report.notStarted, ['T-3']);
  assert.equal(logs.filter((l) => l.includes('T-3 is not investigated in this run')).length, 1);
});

test('a second investigation counts against maxPerRun', async () => {
  const { w, started, end } = work({ maxParallel: 3, maxPerRun: 2 });
  w.start([issue(1)]);
  await end('T-1', { ok: true, record: 'r' });
  assert.equal(w.canStart(), true);
  w.startOne(issue(1), true);
  assert.deepEqual(started, [['T-1', false], ['T-1', true]]);
  assert.equal(w.canStart(), false, 'two investigations used the cap of the run');
  w.start([issue(1), issue(2)]);
  assert.deepEqual(w.report.notStarted, ['T-2']);
});

test('an issue that an earlier run investigated is placed from its record, not investigated again', () => {
  const { w, started, logs } = work({ maxParallel: 1, maxPerRun: 1 }, { earlier: ['t7'] });
  w.start([issue(7), issue(8)]);
  assert.deepEqual(started.map(([id]) => id), ['T-8'], 'the reused record takes no place of the caps');
  assert.deepEqual(w.runs.get('T-7').result, { record: '05i-issue-t7.md' });
  assert.deepEqual(w.toPlace([issue(7)]), ['T-7']);
  assert.ok(logs.some((l) => l.includes('T-7 has an investigation from an earlier run')));
});

test('a finished investigation is placed once; a held issue again only once its answer is in', async () => {
  const held = { placed: { text: 'T-4 held for the person → verify:a' } };
  const plain = work({ maxParallel: 2, maxPerRun: 4 });
  plain.w.start([issue(3)]);
  assert.deepEqual(plain.w.toPlace([issue(3)]), [], 'a running investigation is not placed');
  await plain.end('T-3');
  assert.deepEqual(plain.w.toPlace([issue(3)]), ['T-3']);
  plain.w.runs.get('T-3').placedOnce = true;
  assert.deepEqual(plain.w.toPlace([issue(3)]), []);
  assert.deepEqual(plain.w.toPlace([issue(4, held)]), [], 'no answer yet');
  const answered = work({ maxParallel: 2, maxPerRun: 4 }, { answered: [{ key: 'issue-t4', answer: 'fix it' }] });
  assert.deepEqual(answered.w.toPlace([issue(4, held)]), ['T-4']);
  // An answer given during the run comes with the read of the boundary, not with the launch.
  assert.deepEqual(plain.w.toPlace([issue(4, { ...held, answered: true })]), ['T-4'], 'an answer read at this boundary');
});

test('a delivery to a slice that ended, or a refused one, is placed again', () => {
  const { w } = work({ maxParallel: 2, maxPerRun: 4 });
  const delivered = issue(5, { placed: { text: 'T-5 placed → implement:b' } });
  assert.deepEqual(w.toPlace([delivered]), []);
  w.finished.add('b');
  assert.deepEqual(w.toPlace([delivered]), ['T-5']);
  assert.deepEqual(w.toPlace([issue(6, { placed: { text: 'x → verify:c' }, refused: ['verify:c'] })]), ['T-6']);
});
