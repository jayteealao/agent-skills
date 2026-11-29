import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { budgetErrors, measureAll, measureCall, readBudget } from '../../scripts/lint-load.mjs';

const row = (name, words, extra = {}) => ({ name, words, alwaysRows: 0, missing: [], ...extra });

test('a load over its target or its ceiling is an error, and a load within both is not', () => {
  const budget = { targets: { base: 6000 }, ceilings: { retro: 1000 }, alwaysRows: {} };
  assert.deepEqual(budgetErrors([row('base', 6000), row('retro', 1000)], budget), []);
  const errors = budgetErrors([row('base', 6001), row('retro', 1001)], budget);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /^base: 6001 words/);
  assert.match(errors[1], /^retro: 1001 words/);
});

test('a load with no budget, one always row too many or a missing section is an error', () => {
  const budget = { targets: { plan: 100 }, alwaysRows: { plan: 1 } };
  assert.equal(budgetErrors([row('new-stage', 10)], budget).length, 1);
  assert.equal(budgetErrors([row('plan', 10, { alwaysRows: 2 })], budget).length, 1);
  assert.equal(budgetErrors([row('plan', 10, { missing: ['x.md: Gone'] })], budget).length, 1);
});

test('the load of a call counts the reference, its contracts and its always procedure rows, once each', () => {
  const root = mkdtempSync(join(tmpdir(), 'wf-load-'));
  mkdirSync(join(root, 'st'));
  writeFileSync(join(root, '_c.md'), 'one two three\n');
  writeFileSync(join(root, 'st', '_p.md'), '# P\n\n## Kept\n\nfour five\n\n## Left\n\nsix seven eight\n');
  writeFileSync(join(root, 'st.md'), [
    '# St', '', '## Requires', '', '| Input | Kind | When | Sections |', '|---|---|---|---|',
    '| `st/_p.md` | procedure | always | Kept |', '| `st/_p.md` | procedure | mode:x | |', '',
  ].join('\n'));
  const skill = join(root, 'SKILL.md');
  writeFileSync(skill, 'a b\n');
  const r = measureCall('st', ['st.md'], { root, skill, contracts: () => [{ file: '_c.md', sections: [] }, { file: '_c.md', sections: [] }] });
  assert.deepEqual(r.parts.map((p) => p.file), ['SKILL.md', '_c.md', 'st.md', 'st/_p.md']);
  assert.equal(r.parts.at(-1).words, 4); // the "## Kept" section only
  assert.equal(r.alwaysRows, 1);
  assert.deepEqual(r.missing, []);
});

test('every load of the plugin is within scripts/load-budget.json', () => {
  assert.deepEqual(budgetErrors(measureAll(), readBudget()), []);
});
