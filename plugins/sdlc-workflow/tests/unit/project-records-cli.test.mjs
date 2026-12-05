// tests/unit/project-records-cli.test.mjs
//
// The CLI of the project's records: `wf.mjs obligation` (add, link, satisfy, extend, trigger,
// list; cancel only by the person) and `wf.mjs flaky` (list; quarantine only on the person's answer
// to the CI-red question, with an expiry in the future).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { readFlaky, readObligations, runFlaky, runObligation } from '../../lib/project-records.mjs';
import { PERSON_OPS } from '../../lib/actor.mjs';
import { registry } from '../../lib/ops/registry.mjs';

const project = async (fn) => {
  const root = mkdtempSync(join(tmpdir(), 'project-records-cli-'));
  mkdirSync(join(root, '.ai', 'workflows'), { recursive: true });
  try { return await fn(root); } finally { rmSync(root, { recursive: true, force: true }); }
};
const agent = { WF_ACTOR: 'implement:api' };

test('obligation: add once, link, satisfy by the ship, extend and trigger', () => project(async (root) => {
  const add = (kind, extra) => runObligation(['add', root], { source: 'demo/04c-experiment', kind, what: `the ${kind}`, owner: 'team', ...extra }, { env: agent });
  const r1 = await add('experiment-readout', { due: '2026-01-01' });
  assert.equal(r1.value.added, true);
  assert.equal(r1.value.entry.writer, 'implement:api');
  assert.equal((await add('experiment-readout', { due: '2027-01-01' })).value.added, false, 'a second add of the same source and kind adds nothing');
  const r2 = await add('flag-removal', { after: 'readout done: demo' });

  const listed = await runObligation(['list', root], { open: true });
  assert.equal(listed.value.length, 2);
  assert.equal(listed.value.find((e) => e.id === r1.value.entry.id).isDue, true);
  assert.equal(listed.value.find((e) => e.id === r2.value.entry.id).isDue, false);

  assert.equal((await runObligation(['trigger', root], { event: 'readout done: demo' })).value.length, 1);
  assert.equal((await runObligation(['satisfy', root, r1.value.entry.id], { evidence: 'demo/04c-experiment' })).value[0].state, 'satisfied');
  await runObligation(['extend', root, r2.value.entry.id], { due: '2027-03-01' });
  await runObligation(['link', root, r2.value.entry.id], { workflow: 'demo' });
  const done = await runObligation(['satisfy', root], { workflow: 'demo', commit: 'abc123' });
  assert.deepEqual(done.value.map((e) => e.state), ['satisfied']);
  assert.equal(readObligations(root).every((e) => e.state === 'satisfied'), true);
  await assert.rejects(runObligation(['satisfy', root], {}), /give <id>/);
}));

test('obligation cancel is the person\'s: an agent of a run is refused, and it is a wf_person op', () => project(async (root) => {
  const r = await runObligation(['add', root], { source: 'demo/10-retro', kind: 'follow-up: alert', what: 'add the alert', owner: 'ops', due: '2027-01-01' }, { env: {} });
  await assert.rejects(runObligation(['cancel', root, r.value.entry.id], { reason: 'not needed' }, { env: agent }), /agent of a run/);
  assert.equal(readObligations(root)[0].state, 'pending');
  assert.equal(registry().get('obligation cancel').tool, 'wf_person');
  assert.ok(PERSON_OPS.some(([op]) => op === 'obligation cancel'));
  for (const op of ['obligation add', 'obligation link', 'obligation satisfy', 'obligation extend', 'obligation trigger', 'flaky quarantine']) assert.equal(registry().get(op).tool, 'wf_run', op);
  for (const op of ['obligation list', 'flaky list']) assert.equal(registry().get(op).tool, 'wf_query', op);
}));

test('flaky quarantine needs the person\'s answer under the given key and an expiry in the future', () => project(async (root) => {
  const dir = join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  const args = (key, until) => [['quarantine', root, 'demo', 'cart rounds'], { decision: key, until }];
  await assert.rejects(runFlaky(...args('ci-red:cart', '2099-01-01')), /no answer of the person/);
  writeFileSync(join(dir, 'decisions.yaml'), [
    'decisions:',
    '  - { id: D-001, kind: answer, by: person, key: "ci-red:cart", question: "CI failed", answer: "Quarantine cart rounds for 14 days", at: "2026-12-01T00:00:00Z" }',
    '  - { id: D-002, kind: answer, by: stage, key: "ci-red:other", question: "CI failed", answer: "Quarantine", at: "2026-12-01T00:00:00Z" }',
    '',
  ].join('\n'));
  await assert.rejects(runFlaky(...args('ci-red:other', '2099-01-01')), /no answer of the person/, 'a stage answer is not the person\'s');
  await assert.rejects(runFlaky(...args('ci-red:cart', '2001-01-01')), /in the future/);
  const r = await runFlaky(...args('ci-red:cart', '2099-01-01'));
  assert.equal(r.value['approved-in'], 'demo:ci-red:cart');
  assert.equal(readFlaky(root).quarantine.length, 1);
  const list = await runFlaky(['list', root], {});
  assert.equal(list.value.quarantine.length, 1);
  assert.deepEqual(list.value.expired, []);
}));
