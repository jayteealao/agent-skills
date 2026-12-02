// The evidence of a running slice (lib/fidelity.mjs): it gathers what a reviewer reads to judge
// whether the slice does its plan, and judges nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { fidelityEvidence, fidelityText, namedFiles } from '../../lib/fidelity.mjs';
import { appendStep, readPlan } from '../../lib/steps.mjs';
import { workflowDir } from '../../lib/records-root.mjs';

const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

const PLAN = [
  '---', 'slice: api', '---', '# Plan', '',
  '## Likely Files / Areas to Touch', '', '- `src/api.js`', '- `src/cache.js`', '',
  // A plan that names its steps section `## Steps` is read the same as `## Step-by-Step Plan`.
  '## Steps', '',
  '1. **Route** — files: `src/api.js`. Done when: lint passes.',
  '2. **Cost read** — files: `docs/cost.md`. Done when: the read is written.',
  '3. **Cache** — files: `src/cache.js`. Done when: lint passes.', '',
  '## Slice Checks', '', '- `npm test` passes', '',
].join('\n');

function fixture() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'fidelity '));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.email', 'f@test');
  git(root, 'config', 'user.name', 'f');
  mkdirSync(path.join(root, 'src'));
  writeFileSync(path.join(root, 'src', 'api.js'), 'v1\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'base');
  const dir = workflowDir(root, 'demo');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, '04-plan-api.md'), PLAN);
  writeFileSync(path.join(dir, '03-slice-api.md'), '---\nslice: api\n---\n# Slice\n\n## Goal\n\nServe the list.\n');
  return { root, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('a plan with its steps under ## Steps is read as the step plan', () => {
  assert.deepEqual(readPlan(PLAN).steps.map((s) => s.n), [1, 2, 3]);
});

test('namedFiles reads the paths in backticks, not the commands', () => {
  assert.deepEqual(namedFiles('files: `src/a.js`, `docs/b.md`. Done when: `npm test` passes, `x.rs:12`'), ['src/a.js', 'docs/b.md', 'x.rs']);
});

test('the evidence maps each step to its commit, names a step done with no change, and a commit with no step', () => {
  const f = fixture();
  try {
    const base = git(f.root, 'rev-parse', 'HEAD');
    appendStep(f.dir, { slice: 'api', event: 'start', step: 1, title: 'Route', head: base });
    writeFileSync(path.join(f.root, 'src', 'api.js'), 'v2\n');
    git(f.root, 'commit', '-q', '-am', 'feat: route');
    appendStep(f.dir, { slice: 'api', event: 'done', step: 1, sha: git(f.root, 'rev-parse', 'HEAD'), subject: 'feat: route' });
    appendStep(f.dir, { slice: 'api', event: 'start', step: 2, title: 'Cost read', head: git(f.root, 'rev-parse', 'HEAD') });
    appendStep(f.dir, { slice: 'api', event: 'done', step: 2, noChange: true, sha: git(f.root, 'rev-parse', 'HEAD') });
    mkdirSync(path.join(f.root, 'tests'));
    writeFileSync(path.join(f.root, 'tests', 'api.test.js'), 'skip\n');
    git(f.root, 'add', '.');
    git(f.root, 'commit', '-q', '-m', 'test: loosen the api test');
    const e = fidelityEvidence(f.root, 'demo', 'api', { checkout: f.root });
    assert.equal(e.base, base);
    assert.deepEqual(e.steps.map((s) => [s.n, s.state]), [[1, 'done'], [2, 'done, no change'], [3, 'not done']]);
    assert.deepEqual(e.order, [1, 2]);
    assert.deepEqual(e.commits.map((c) => [c.subject, c.step]), [['feat: route', 1], ['test: loosen the api test', null]]);
    assert.deepEqual(e.files.untouched, ['src/cache.js', 'docs/cost.md']);
    assert.deepEqual(e.files.tests, ['tests/api.test.js']);
    assert.equal(e.goal.Goal, 'Serve the list.');
    const text = fidelityText(e);
    assert.match(text, /### 2\. Cost read — done, no change/);
    assert.match(text, /\[no step\] test: loosen the api test/);
  } finally { f.done(); }
});
