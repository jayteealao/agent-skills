// The rule for long commands says the same in the yolo prompt and in the reference: start
// independent jobs at once and keep working, claim the resources of the project, and map no host.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const flat = (s) => s.replace(/`\s*\+\s*`/g, '').replace(/\s+/g, ' ');

test('the yolo prompt and the long-runs reference give the same start-at-once sentence', () => {
  const rules = flat(read('skills/wf/workflows/yolo/rules.js'));
  const longRuns = flat(read('skills/wf/reference/_long-runs.md'));
  const sentence = 'Start independent jobs at once, not one after another: a screen at any time, and a run whose result nothing open (a held question, an unmerged fix) can change. Keep working while they run, and wait for each when you need its result.';
  assert.ok(rules.includes(sentence), 'LONG_RULE');
  assert.ok(longRuns.includes(sentence), '_long-runs.md');
  assert.match(rules, /The hosts of the project are among its resources; wf knows none of its own/);
});

test('no prose promises a split across budget machines', () => {
  for (const p of ['skills/wf/reference/_long-runs.md', 'skills/wf/reference/_check-budget.md', 'skills/wf/reference/_talk.md', 'docs/commands.html']) {
    assert.doesNotMatch(read(p), /budget\.machines|split across|--machines/, p);
  }
});
