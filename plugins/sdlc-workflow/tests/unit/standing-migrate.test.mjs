// The per-workflow answers of a project migrate to standing answers once: the migration shows each
// answer side by side with its workflows, the mark survives every write of the standing setting,
// and the binding answer of a key is the workflow's live entry first, then the standing answer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { addDecision } from '../../lib/decisions.mjs';
import { boundAnswer, clearStanding, declineStanding, listStanding, readStanding, setStanding, standingMigration, standingOffer } from '../../lib/standing.mjs';
import { lintStanding } from '../../scripts/lint-drift.mjs';
import { personEnv } from '../helpers/person.mjs';

function asPerson(fn) {
  const old = process.env.WF_PERSON_PROOF;
  process.env.WF_PERSON_PROOF = personEnv().WF_PERSON_PROOF;
  try { return fn(); } finally { if (old === undefined) delete process.env.WF_PERSON_PROOF; else process.env.WF_PERSON_PROOF = old; }
}

const STATE = 'schema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\nupdated-at: "2026-11-01T10:00:00Z"\n';

function project() {
  const root = mkdtempSync(path.join(tmpdir(), 'wf-standing-migrate-'));
  mkdirSync(path.join(root, '.ai', 'workflows'), { recursive: true });
  writeFileSync(path.join(root, '.ai', 'sdlc-config.json'), '{}\n');
  const wfDir = (slug) => {
    const dir = path.join(root, '.ai', 'workflows', slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'state.yaml'), STATE.replace('demo', slug));
    return dir;
  };
  let n = 0;
  const answer = (slug, key, value, kind = 'answer') => {
    n += 1;
    return addDecision(wfDir(slug), { kind, by: 'person', key, question: `the ${key} question`, answer: value, at: `2026-11-${String(n).padStart(2, '0')}T00:00:00Z` }, { env: personEnv() }).entry;
  };
  const config = () => JSON.parse(readFileSync(path.join(root, '.ai', 'sdlc-config.json'), 'utf8'));
  return { root, wfDir, answer, config, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('the migration shows the answers of the workflows side by side, and none when nothing was answered', () => {
  const p = project();
  try {
    assert.equal(standingMigration(p.root), null);
    p.answer('a', 'next-step', 'The next stage');
    p.answer('b', 'next-step', 'Stop');
    p.answer('c', 'next-step', 'the next stage');
    const m = standingMigration(p.root);
    assert.equal(m.keys.length, 1);
    const k = m.keys[0];
    assert.equal(k.key, 'next-step');
    assert.equal(k.conflict, true);
    assert.deepEqual(k.variants.map((v) => v.workflows), [['a', 'c'], ['b']]);
    assert.match(listStanding(p.root).migration.keys[0].key, /next-step/);
  } finally { p.done(); }
});

test('set, decline and clear keep the migrated mark; the mark ends the migration', () => {
  const p = project();
  try {
    p.answer('a', 'next-step', 'The next stage');
    p.answer('a', 'pr-wanted', 'Yes');
    asPerson(() => setStanding(p.root, 'next-step', { answer: 'The next stage', question: 'q', by: 'person' }));
    assert.equal(readStanding(p.root).migrated, null, 'one key is still to migrate');
    assert.ok(standingMigration(p.root));
    asPerson(() => declineStanding(p.root, 'pr-wanted'));
    const mark = readStanding(p.root).migrated;
    assert.ok(mark?.at, 'every key answered: the project is marked');
    assert.equal(standingMigration(p.root), null);
    asPerson(() => clearStanding(p.root, 'next-step'));
    asPerson(() => clearStanding(p.root, 'pr-wanted'));
    assert.deepEqual(p.config().standing.migrated, mark, 'clear keeps the mark, and the setting with it');
    asPerson(() => setStanding(p.root, 'ship-merge', { answer: 'squash', question: 'q', by: 'person' }));
    asPerson(() => declineStanding(p.root, 'ship-merge'));
    assert.deepEqual(readStanding(p.root).migrated, mark);
    assert.equal(standingMigration(p.root), null, 'a cleared key is not migrated again');
  } finally { p.done(); }
});

test('the binding answer: the live entry of the workflow first, then the standing answer', () => {
  const p = project();
  try {
    const dir = p.wfDir('a');
    assert.equal(boundAnswer(p.root, dir, 'run-decisions'), null);
    asPerson(() => setStanding(p.root, 'run-decisions', { answer: 'Take the recommended option and show me each one at the end', question: 'q', by: 'person' }));
    assert.equal(boundAnswer(p.root, dir, 'run-decisions').source, 'standing');
    p.answer('a', 'run-decisions', 'Stop and wait for me', 'steer');
    const b = boundAnswer(p.root, dir, 'run-decisions');
    assert.equal(b.source, 'workflow');
    assert.equal(b.answer, 'Stop and wait for me');
    assert.equal(boundAnswer(p.root, dir, 'not-a-key'), null);
  } finally { p.done(); }
});

test('the offer after the third equal answer names the calls for yes and no', () => {
  const p = project();
  try {
    p.answer('a', 'pr-wanted', 'Yes');
    p.answer('b', 'pr-wanted', 'Yes');
    assert.equal(standingOffer(p.root, 'pr-wanted'), null);
    p.answer('c', 'pr-wanted', 'yes');
    const o = standingOffer(p.root, 'pr-wanted');
    assert.equal(o.key, 'pr-wanted');
    assert.deepEqual(o.next.map((c) => c.arguments.op), ['standing set', 'standing decline']);
    assert.equal(standingOffer(p.root, 'not-a-key'), null);
  } finally { p.done(); }
});

test('the references that answer a standing key apply the precedence', () => {
  assert.deepEqual(lintStanding(), []);
});
