// The wiring of the review eval (tests/evals/wf-review.mjs) with a mock model: the fixture becomes
// a repo with a branch, the whole yolo driver runs its review fan-out, and the scan that reaches the
// review writer is scored. No real agent runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { answerJson, readKey, runOnce, scanOf } from '../evals/wf-review.mjs';

test('a mock run reaches the review writer with the findings of every scout', async () => {
  const at = mkdtempSync(join(tmpdir(), 'review-eval-'));
  try {
    const key = readKey();
    const r = await runOnce({ at, key, mock: true });
    assert.equal(r.scan.length, key.rubrics.length, 'one finding per scout');
    assert.equal(r.score.found.length, key.rubrics.length);
    assert.equal(r.score.falseFindings, 0);
  } finally {
    rmSync(at, { recursive: true, force: true });
  }
});

test('the answer of an agent is the JSON of its last fenced block, or its last object', () => {
  assert.deepEqual(answerJson('I looked.\n```json\n{"findings":[]}\n```\n'), { findings: [] });
  assert.deepEqual(answerJson('Done: {"a":1} and then {"findings":[{"file":"x"}]}'), { findings: [{ file: 'x' }] });
  assert.deepEqual(answerJson('{\n  "findings": [ { "file": "x" } ],\n  "checked": [ "all" ]\n}'), { findings: [{ file: 'x' }], checked: ['all'] });
  assert.equal(answerJson('no json'), null);
  assert.deepEqual(scanOf('Merge them. Findings: [{"file":"a]b","line":"3"}] then write'), [{ file: 'a]b', line: '3' }]);
});
