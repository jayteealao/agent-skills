// The old carried list of a project moves into wf: a line that names one open slice is carried to
// it, every other line waits for the person, and a red that was dropped is owed nowhere.
// The rules audit reports only the issues that code can see, grouped, with the ids to end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { addCarried, carriedInto, dropCarried, runOf, parseCarriedList, planImport, readUnplaced, writeUnplaced } from '../../lib/carried-reds.mjs';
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

test('a red of the form <binary_id> <test> gets the command that runs it', () => {
  assert.equal(runOf('engine::it gate::golden', { cargo: true }), "cargo nextest run -E 'binary_id(=engine::it) & test(=gate::golden)'");
  assert.equal(runOf('engine::it gate::golden'), null, 'no cargo project and no template');
  assert.equal(runOf('engine::it gate::golden', { template: 'bash check.sh HEAD -E "{filter}"' }), 'bash check.sh HEAD -E "binary_id(=engine::it) & test(=gate::golden)"');
  assert.equal(runOf('one name only', { template: 'run {binary}' }), null);
  assert.equal(runOf('a b c', { template: 'npm test -- -t "{name}"' }), 'npm test -- -t "a b c"');
});

test('the audit reports only issues, grouped, each with the ids to end', () => {
  const entries = {
    a: [
      { id: 'D-1', kind: 'steer', key: 'golden', answer: 'Regenerate the golden file in each slice.' },
      { id: 'D-2', kind: 'steer', key: 'golden', answer: 'This replaces D-1: regenerate only at the wave boundary.' },
      { id: 'D-3', kind: 'steer', key: 'guards', answer: 'A step that changes src also runs the guard set; a red is fixed in that step, not carried.' },
      { id: 'D-4', kind: 'steer', key: 'mood', answer: 'Mood reads the weather.', scope: { slice: 'mood' } },
      { id: 'D-5', kind: 'steer', key: 'old', answer: 'Gone.', 'superseded-by': 'ended', 'ended-at': '2026-11-01', 'ended-why': 'the rule holds it' },
      { id: 'D-6', kind: 'steer', key: 'leans', answer: 'As D-5 says, and see `src/gone.rs` and `lib/here.rs`; after the slice keeper-old.' },
      { id: 'D-7', kind: 'steer', key: 'fine', answer: 'Nothing wrong here.' },
    ],
    b: [{ id: 'D-9', kind: 'steer', key: 'guards', answer: 'Guards run at the end of the stage.' }],
  };
  const wfs = [
    { slug: 'a', dir: 'a', open: true, roster: [{ slug: 'mood', status: 'complete' }, { slug: 'keeper-old', status: 'dropped' }] },
    { slug: 'b', dir: 'b', open: true, roster: [] },
    { slug: 'c', dir: 'c', open: false, roster: [] },
  ];
  const rules = [{ key: 'golden', text: 'The golden file changes only at the wave boundary.' }];
  const exists = (rel) => (rel.startsWith('src/') ? rel === 'src/here.rs' : null);
  const a = auditRules(rules, wfs, { entries: (dir) => entries[dir] ?? [{ id: 'D-1', kind: 'steer', key: 'x', answer: 'never read' }], exists });
  assert.deepEqual(a.issues.map((x) => x.kind), ['plugin', 'plugin', 'rule-copy', 'restates', 'drift', 'dead-ref', 'gone-file', 'dropped-slice', 'closed-scope']);
  assert.deepEqual(a.issues.map((x) => x.id).slice(0, 2), ['I1', 'I2']);
  const by = (k) => a.issues.find((x) => x.kind === k);
  assert.deepEqual(by('rule-copy').end, ['a:D-1', 'a:D-2']);
  assert.deepEqual(by('restates').end, ['a:D-1']);
  assert.match(by('restates').say, /D-2 says it replaces D-1/);
  assert.deepEqual(by('drift').entries, ['a:D-3', 'b:D-9']);
  assert.match(by('dead-ref').quotes[0], /^D-5 \(ended: the rule holds it; "Gone\."\) ← D-6$/);
  assert.match(by('gone-file').say, /src\/gone\.rs$/, 'lib/ is not a folder of the project, so lib/here.rs is not judged');
  assert.match(by('dropped-slice').say, /keeper-old ← D-6/);
  assert.deepEqual(by('closed-scope').end, ['a:D-4']);
  assert.equal(a.steers.length, 7, 'the closed workflow is left out; the ended entry is not live');
  const text = auditText(a);
  assert.match(text, /^audit: 1 rule\(s\), 7 live steer\(s\) in 2 workflow\(s\): 9 issue\(s\)/);
  assert.match(text, /to end \(the id of decide end\): a:D-1,a:D-2/);
  assert.doesNotMatch(text, /Nothing wrong here/, 'an entry that is fine is not printed');
  const one = auditOf(a, 'b');
  assert.deepEqual([one.steers.length, one.issues.map((x) => x.kind)], [1, ['drift']]);
  assert.match(auditText(one, { steers: true }), /## Steers of b .*\n- D-9 guards: Guards run at the end of the stage\./);
});
