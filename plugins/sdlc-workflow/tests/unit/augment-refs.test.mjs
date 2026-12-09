// tests/unit/augment-refs.test.mjs — the augmentation, ship-plan and
// observability references agree with how they run.
//
//   augmentations — each registers with `augmentations+=` and never sets the
//     whole list; a run inside a stage gives no hand-off of its own.
//   profile — runs only from plan, once for the workflow; probe does not profile.
//   benchmark and tune — every slice is measured; no slice overwrites another.
//   instrument — sub-agent 2 runs after sub-agent 1; its examples use user.id.
//   ship-plan — the audit lenses run at medium or low; build never writes the
//     plan; `edit <block>` asks no block question.
//   observability build — reads and builds the Objectives.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ref = (...p) => readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', ...p), 'utf8');

test('augmentations add their index entry and never set the whole list', () => {
  for (const f of ['benchmark.md', 'experiment.md', 'instrument.md', 'migrate.md', 'tune.md', 'codemod.md', 'profile.md']) {
    const s = ref('augment', f);
    assert.doesNotMatch(s, /augmentations=<list>/, `${f} sets the whole list`);
    assert.match(s, /augmentations\+=\{type: /, `${f} adds no entry`);
  }
});

test('an augmentation inside a stage gives no Next of its own', () => {
  for (const f of ['benchmark.md', 'experiment.md', 'instrument.md', 'profile.md']) {
    const s = ref('augment', f);
    assert.doesNotMatch(s, /^Next: /m, `${f} prints a Next line`);
    assert.match(s, /no `Next:` line/, `${f} does not say the stage's route stands`);
  }
});

test('profile runs from plan only, once for the workflow', () => {
  const s = ref('augment', 'profile.md');
  assert.doesNotMatch(s, /ad-hoc via `\/wf probe`|or from `\/wf probe`/);
  assert.match(s, /augmentations\+=\{type: profile/);
  assert.match(s, /decide hold/);
  assert.doesNotMatch(s, /from `\$ARGUMENTS`/);
  assert.match(ref('plan', '_augmentations.md'), /`profile` entry of `augmentations:`: when it exists, read its `artifact` and do not profile again/);
  for (const f of [['augment', 'benchmark.md'], ['augment', 'benchmark', '_artifact.md']]) {
    assert.doesNotMatch(ref(...f), /\(or `\/wf probe`|via `\/wf probe`/, `${f.join('/')} sends a profile to probe`);
  }
});

test('benchmark and tune measure every slice', () => {
  const b = ref('augment', 'benchmark.md');
  assert.match(b, /\*\*Per slice\.\*\*/);
  assert.match(b, /'augmentations\[<n>\]\.mode=baseline' 'augmentations\[<n>\]\.status=ready'/);
  assert.match(ref('augment', 'benchmark', '_artifact.md'), /\| Target \| Slice \| Type \|/);
  const t = ref('augment', 'tune.md');
  assert.match(t, /one section for each slice that runs a loop/);
  assert.match(t, /## Loop: <slice-slug>/);
  assert.match(ref('implement', '_augment.md'), /add the section and keep the others/);
});

test('instrument runs its sub-agents in order and its examples use user.id', () => {
  const s = ref('augment', 'instrument.md');
  assert.doesNotMatch(s, /Launch both sub-agents in parallel/);
  assert.match(s, /Run sub-agent 1, then sub-agent 2/);
  assert.doesNotMatch(ref('augment', 'instrument', '_artifact.md'), /user_id/);
  assert.match(ref('augment', 'wide-event-observability.md'), /does not gate on it/);
});

test('ship-plan: audit lenses at medium, build never writes the plan, edit takes its block', () => {
  const audit = ref('ship-plan', 'audit.md');
  const step2 = audit.slice(audit.indexOf('# Step 2'), audit.indexOf('# Step 3'));
  assert.doesNotMatch(step2, /\*\*high\*\*/);
  assert.match(step2, /\*\*medium\*\*/);
  const sec = ref('ship-plan', 'build', 'security.md');
  assert.doesNotMatch(sec, /are added there too/);
  assert.match(sec, /never edits `\.ai\/ship-plan\.md`/);
  const edit = ref('ship-plan', 'edit.md');
  assert.match(edit, /When the command names a block, it is the block: do not ask/);
});

test('observability build reads and builds the Objectives', () => {
  const s = ref('observability', 'build.md');
  assert.match(s, /the `objectives:` list/);
  assert.match(s, /## Audit E — Objectives/);
  assert.match(s, /## 5c — Alert rules and runbooks/);
  assert.match(ref('observability', 'build', '_artifact.md'), /E-objectives:/);
});
