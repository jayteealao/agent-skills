// The old carried list of a project moves into wf: a line that names one open slice is carried to
// it, every other line waits for the person, and a red that was dropped is owed nowhere.
// The rules audit flags what code can see: restates, same-key, plugin and closed-scope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { addCarried, carriedInto, dropCarried, parseCarriedList, planImport, readUnplaced, writeUnplaced } from '../../lib/carried-reds.mjs';
import { auditOf, auditRules, auditText } from '../../lib/rules-audit.mjs';

const LIST = `# carried reds: <binary> <test>  # why
engine::it keeper_set::depth  # owed by keeper-depth (D-12)
engine::it gate::golden  # D-12, wave boundary
engine::it tackle::slides  # RES-2 (review fixes it)

engine::it done::already  # keeper-depth
`;
const workflows = [
  { slug: 'defence', dir: 'x', open: true, roster: [{ slug: 'keeper-depth', status: 'defined' }, { slug: 'old', status: 'complete' }] },
];

test('each line of the old list is read with its name, its why and the ids it names', () => {
  const lines = parseCarriedList(LIST);
  assert.equal(lines.length, 4);
  assert.deepEqual(lines[0], { name: 'engine::it keeper_set::depth', why: 'owed by keeper-depth (D-12)', decisions: ['D-12'], findings: [], names: lines[0].names });
  assert.deepEqual(lines[2].findings, ['RES-2']);
});

test('a line that names one open slice is placed; the rest wait, with the slice where it was found', () => {
  const from = { slug: 'defence', decisions: [{ id: 'D-12', kind: 'steer', scope: { slice: 'old' } }] };
  const plan = planImport(parseCarriedList(LIST), workflows, { from, known: new Set(['engine::it done::already']) });
  assert.deepEqual(plan.placed.map((p) => [p.name, `${p.to.slug}:${p.to.slice}`]), [['engine::it keeper_set::depth', 'defence:keeper-depth']]);
  assert.deepEqual(plan.unplaced.map((u) => u.name), ['engine::it gate::golden', 'engine::it tackle::slides']);
  // A decision id names where the red was found, never the slice that fixes it.
  assert.deepEqual(plan.unplaced[0].source, { slug: 'defence', slice: 'old', by: 'D-12' });
  assert.match(plan.unplaced[1].note, /RES-2/);
  assert.deepEqual(plan.skipped.map((s) => s.name ?? s), ['engine::it done::already']);
});

test('the unplaced list keeps the newest row of a name, and a placed or dropped red leaves it', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-unplaced-'));
  try {
    writeUnplaced(root, { name: 'a', why: 'one' });
    writeUnplaced(root, { name: 'b', why: 'two' });
    writeUnplaced(root, { name: 'a', why: 'one, again' });
    assert.deepEqual(readUnplaced(root).map((u) => [u.name, u.why]), [['a', 'one, again'], ['b', 'two']]);
    writeUnplaced(root, { name: 'a', placed: 'defence:keeper-depth' });
    writeUnplaced(root, { name: 'b', dropped: 'the test was deleted' });
    assert.deepEqual(readUnplaced(root), []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a dropped red is owed by no slice', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-drop-'));
  const dir = path.join(root, 'defence');
  mkdirSync(dir, { recursive: true });
  try {
    addCarried(dir, { name: 'depth', from: { slug: 'project', slice: null }, to: { slug: 'defence', slice: 'keeper-depth' }, reason: 'it rewrites the depth read' }, { now: '2026-12-01T09:00:00Z' });
    assert.deepEqual(carriedInto(dir, 'keeper-depth', []).map((e) => e.state), ['owed']);
    dropCarried(dir, { name: 'depth', to: 'keeper-depth', reason: 'the test was deleted' });
    assert.deepEqual(carriedInto(dir, 'keeper-depth', []), []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the audit flags restates, same-key, plugin and closed-scope, once each', () => {
  const live = {
    a: [
      { id: 'D-1', kind: 'steer', key: 'golden', answer: 'Regenerate the golden file in each slice.' },
      { id: 'D-2', kind: 'steer', key: 'golden', answer: 'This replaces D-1: regenerate only at the wave boundary.' },
      { id: 'D-3', kind: 'steer', key: 'guards', answer: 'A step that changes src also runs the guard set; a red is fixed in that step, not carried.' },
      { id: 'D-4', kind: 'steer', key: 'mood', answer: 'Mood reads the weather.', scope: { slice: 'mood' } },
      { id: 'D-5', kind: 'note', answer: 'Not a steer: replaces D-1.' },
    ],
    b: [{ id: 'D-9', kind: 'steer', key: 'golden', answer: 'Golden at the wave boundary only.' }],
  };
  const wfs = [
    { slug: 'a', dir: 'a', open: true, roster: [{ slug: 'mood', status: 'complete' }] },
    { slug: 'b', dir: 'b', open: true, roster: [] },
    { slug: 'c', dir: 'c', open: false, roster: [] },
  ];
  const rules = [{ key: 'golden', text: 'The golden file changes only at the wave boundary.' }];
  const a = auditRules(rules, wfs, { live: (dir) => live[dir] ?? [{ id: 'D-1', kind: 'steer', key: 'closed', answer: 'never read' }] });
  const kinds = a.flags.map((f) => f.flag).sort();
  assert.deepEqual(kinds, ['closed-scope', 'plugin', 'plugin', 'restates', 'same-key']);
  assert.deepEqual(a.flags.find((f) => f.flag === 'restates').entries, ['a D-2', 'a D-1']);
  assert.match(a.flags.find((f) => f.flag === 'restates').say, /D-2 says it replaces D-1/);
  assert.equal(a.flags.find((f) => f.flag === 'same-key').entries.length, 4);
  assert.deepEqual(a.flags.filter((f) => f.flag === 'plugin').map((f) => f.rule).sort(), ['red-never-carried', 'tests-at-each-step']);
  assert.equal(a.steers.length, 5, 'the closed workflow is left out');
  assert.equal(auditRules(rules, wfs, { all: true, live: (dir) => live[dir] ?? [{ id: 'D-1', kind: 'steer', key: 'x', answer: 'y' }] }).steers.length, 6);
  const text = auditText(a);
  assert.match(text, /^audit: 1 rule\(s\), 5 live steer\(s\) in 2 workflow\(s\), 5 flag\(s\)/);
  assert.match(text, /    a D-1: \[golden\] Regenerate the golden file/);
  assert.match(text, /## Steers by workflow/);
  const one = auditOf(a, 'b');
  assert.deepEqual([one.steers.length, one.flags.length], [1, 1]);
  assert.match(auditText(one, { full: true }), /## Steers of b\n- D-9 golden: Golden at the wave boundary only\./);
});
