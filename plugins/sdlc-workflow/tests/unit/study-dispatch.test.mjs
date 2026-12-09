// The study key: its branch, the old intake forms that moved to it, and the recall of typed words.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { dispatch, nearMiss, nextStep, recall } from '../../lib/dispatch.mjs';
import { studyBranch } from '../../lib/intake-branch.mjs';
import { PLUGIN_ROOT, loadRegistry } from '../../lib/registry.mjs';

const RECORDS = {
  demo: { '00-index.md': { 'workflow-type': 'feature', 'next-invocation': '/wf intake demo brainstorm design' } },
  ideas: { '00-index.md': { 'next-invocation': '/wf intake rca why-slow' } },
};
const SLICES = { demo: ['api', 'ui'], other: ['ui'] };
const disk = {
  hasWorkflow: (s) => s in RECORDS,
  hasWorkflowDir: (s) => s in RECORDS,
  slicesOf: (s) => SLICES[s] ?? [],
  workflowsOfSlice: (x) => Object.keys(SLICES).filter((s) => SLICES[s].includes(x)),
  hasBranch: () => false,
  recordOf: (s, name) => RECORDS[s]?.[name] ?? null,
  packetOf: (t) => (t === 'notes/p1.md' ? { form: 'rca', source: 'ideas' } : null),
  packetBySlug: () => null,
  nextOf: (s) => ({ invocation: RECORDS[s]?.['00-index.md']?.['next-invocation'] ?? null, closed: false }),
};
const reg = loadRegistry();

test('study runs a mode, a slug with a mode, a packet, and classifies plain text', () => {
  assert.deepEqual(studyBranch(['rca', 'login', 'broke'], disk), { branch: 'explicit', reference: 'reference/study/rca.md', mode: 'rca', seed: 1 });
  assert.equal(studyBranch(['demo', 'brainstorm', 'design'], disk).branch, 'slug-mode');
  assert.equal(studyBranch(['notes/p1.md'], disk).reference, 'reference/study/rca.md');
  assert.equal(studyBranch(['why', 'is', 'it', 'slow'], disk).branch, 'classify');
  assert.equal(studyBranch([], disk).branch, 'empty');
});

test('a typed old intake form runs the study mode and warns', () => {
  const r = dispatch(reg, ['intake', 'rca', 'login', 'broke'], disk);
  assert.equal(r.key, 'study rca');
  assert.equal(r.reference, 'reference/study/rca.md');
  assert.deepEqual(r.tokens, ['study', 'rca', 'login', 'broke']);
  assert.deepEqual(r.modeAlias, { from: 'intake rca', to: 'study rca', stored: false });
});

test('the mode after a slug moves too, and keeps the slug and the words after it', () => {
  const r = dispatch(reg, ['intake', 'demo', 'brainstorm', 'design'], disk);
  assert.deepEqual(r.tokens, ['study', 'demo', 'brainstorm', 'design']);
  assert.equal(r.reference, 'reference/study.md');
  assert.equal(r.branch.branch, 'slug-mode');
  assert.equal(r.branch.reference, 'reference/study/brainstorm.md');
});

test('a stored next step with an old form resolves with no warning, and keeps the new tokens', () => {
  const r = nextStep(reg, 'demo', disk);
  assert.deepEqual(r.tokens, ['study', 'demo', 'brainstorm', 'design']);
  assert.equal(r.modeAlias.stored, true);
  const s = nextStep(reg, 'ideas', disk);
  assert.equal(s.key, 'study rca');
  assert.deepEqual(s.tokens, ['study', 'rca', 'why-slow']);
});

test('the intake modes that build stay in intake', () => {
  const r = dispatch(reg, ['intake', 'fix', 'the', 'typo'], disk);
  assert.equal(r.key, 'intake fix');
  assert.equal(r.modeAlias, undefined);
});

test('typed words are recalled: case, a retyped /wf, a near sub-key, a slice in place of its slug', () => {
  assert.deepEqual(recall(reg, ['Status'], disk), ['status']);
  assert.deepEqual(recall(reg, ['/wf', 'status'], disk), ['status']);
  assert.deepEqual(recall(reg, ['STUDY', 'RCA', 'x'], disk), ['study', 'rca', 'x']);
  assert.deepEqual(recall(reg, ['plan', 'api'], disk), ['plan', 'demo', 'api'], 'api is a slice of one workflow');
  assert.deepEqual(recall(reg, ['plan', 'ui'], disk), ['plan', 'ui'], 'ui is a slice of two workflows: no guess');
  assert.equal(nearMiss('plna', ['plan', 'docs']), 'plan');
  assert.equal(nearMiss('pl', ['plan']), null);
  assert.equal(nearMiss('dcos', ['docs']), 'docs', 'two letters swapped is one slip');
  assert.equal(nearMiss('doc', ['docs', 'dog']), null, 'two names within reach: no guess');
});

test('a closed brainstorm board stops before quick capture: add takes no packet on a closed board', () => {
  const text = readFileSync(join(PLUGIN_ROOT, 'skills', 'wf', 'reference', 'study', 'brainstorm.md'), 'utf8');
  const step0 = text.slice(text.indexOf('# Step 0'), text.indexOf('# Step 1'));
  const closed = step0.indexOf('`status: closed` → STOP');
  const add = step0.indexOf('the next token is `add` → **quick capture**');
  assert.ok(closed > 0 && add > 0, 'Step 0 holds both branches');
  assert.ok(closed < add, 'the closed check comes before quick capture');
});
