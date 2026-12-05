// The order of the investigation queue: an issue that blocks a stage first, then by kind, then by
// id; a blocking issue has a slot past the cap; the issues that wait are named with their reason.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { issueInvestigations, issueOrder } from '../../../skills/wf/workflows/yolo/issues.mjs';

const issue = (n, more = {}) => ({ id: `T-${n}`, by: 'verify:a', text: `issue ${n}`, ...more });

test('the queue takes a blocking issue first, then by kind, then in the order of posting', () => {
  const open = [issue(1), issue(2, { issueKind: 'docs' }), issue(3, { issueKind: 'regression' }), issue(4, { issueKind: 'bug', blockingStage: 'verify:a' }), issue(5, { issueKind: 'bug' })];
  assert.deepEqual(issueOrder(open).map((i) => i.id), ['T-4', 'T-3', 'T-5', 'T-2', 'T-1']);
});

test('a blocking issue starts past the cap, and the issues that wait are named', () => {
  const started = [];
  const w = issueInvestigations({ maxParallel: 1, maxPerRun: 12, investigate: (i) => { started.push(i.id); return new Promise(() => {}); } });
  w.start([issue(1), issue(2)]);
  assert.deepEqual(started, ['T-1']);
  assert.deepEqual(w.report.waits.map((x) => x.id), ['T-2']);
  assert.match(w.report.waits[0].why, /busy/);
  w.start([issue(1), issue(2), issue(3, { blockingStage: 'implement:a' })]);
  assert.deepEqual(started, ['T-1', 'T-3'], 'the blocking issue does not wait behind T-2');
  assert.deepEqual(w.report.waits.map((x) => x.id), ['T-2']);
});
