// A held question that a standing answer covers is recorded by standing rule, not asked; a
// question of intent is always asked; an entry by standing rule that nothing covers is refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { addDecision, decisionsOf } from '../../lib/decisions.mjs';
import { parse } from '../../lib/yaml.mjs';
import { declineStanding, setStanding, standingCover, standingKeyOf } from '../../lib/standing.mjs';
import { personEnv } from '../helpers/person.mjs';

/** Run `fn` with the proof of the person in the env of this process. */
function asPerson(fn) {
  const old = process.env.WF_PERSON_PROOF;
  process.env.WF_PERSON_PROOF = personEnv().WF_PERSON_PROOF;
  try { return fn(); } finally { if (old === undefined) delete process.env.WF_PERSON_PROOF; else process.env.WF_PERSON_PROOF = old; }
}

const WF = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), 'scripts', 'wf.mjs');
const STATE = 'schema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\nupdated-at: "2026-11-01T10:00:00Z"\n';

function project() {
  const root = mkdtempSync(path.join(tmpdir(), 'wf-standing-cover-'));
  mkdirSync(path.join(root, '.ai', 'workflows'), { recursive: true });
  writeFileSync(path.join(root, '.ai', 'sdlc-config.json'), '{}\n');
  const wfDir = (slug) => {
    const dir = path.join(root, '.ai', 'workflows', slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'state.yaml'), STATE.replace('demo', slug));
    return dir;
  };
  let n = 0;
  const answer = (slug, key, value) => {
    n += 1;
    const env = personEnv();
    return addDecision(wfDir(slug), { by: 'person', key, question: `the ${key} question`, answer: value, at: `2026-11-0${n}T00:00:00Z` }, { env }).entry;
  };
  return { root, wfDir, answer, done: () => rmSync(root, { recursive: true, force: true }) };
}

// An agent of a run makes the calls: it has no proof of the person.
const asAgent = (...args) => spawnSync(process.execPath, [WF, 'decide', ...args], { encoding: 'utf8', env: { ...process.env, WF_ACTOR: 'implement:api', WF_PERSON_PROOF: '' } });

test('the class of a held question: intent is always asked, default:<key> names a standing key, a standing key names itself', () => {
  assert.equal(standingKeyOf('next-step'), 'next-step');
  assert.equal(standingKeyOf('next-step:api'), 'next-step');
  assert.equal(standingKeyOf('next-step', 'intent'), null);
  assert.equal(standingKeyOf('after-plan', 'default:next-step'), 'next-step');
  assert.equal(standingKeyOf('db'), null);
  assert.throws(() => standingKeyOf('db', 'default:nope'), /is not a class/);
});

test('the fourth hold of a question that the person answered the same three times is recorded, not asked', () => {
  const p = project();
  try {
    for (const slug of ['one', 'two']) p.answer(slug, 'next-step', 'Go on to verify (Recommended)');
    assert.equal(standingCover(p.root, 'next-step', 'Go on to verify'), null, 'two answers do not settle it');
    p.answer('three', 'next-step', 'go on to verify');
    const dir = p.wfDir('four');
    const r = asAgent('hold', p.root, 'four', '--key', 'next-step', '--question', 'What runs next?', '--stage', 'implement', '--options', 'Go on to verify|Stop', '--recommended', 'Go on to verify', '--json');
    assert.equal(r.status, 0, r.stderr);
    const v = JSON.parse(r.stdout);
    assert.equal(v.settled, true);
    assert.equal(v.source, 'repeat');
    assert.match(v.revoke, /^\/wf project standing, then ask about next-step again$/);
    const [e] = decisionsOf(dir);
    assert.equal(e.by, 'standing rule');
    assert.equal(e.key, 'next-step');
    assert.equal(parse(readFileSync(path.join(dir, 'state.yaml'), 'utf8'))['open-questions'], undefined, 'nothing is held');
    // A question of intent with the same key is held.
    const held = asAgent('hold', p.root, 'four', '--key', 'next-step', '--question', 'What runs next?', '--stage', 'implement', '--recommended', 'Go on to verify', '--class', 'intent');
    assert.match(held.stdout, /^held next-step/);
    // Another recommended option is asked.
    assert.equal(standingCover(p.root, 'next-step', 'Stop'), null);
    // The person declines the key: it is asked again.
    asPerson(() => declineStanding(p.root, 'next-step'));
    assert.equal(standingCover(p.root, 'next-step', 'Go on to verify'), null);
  } finally { p.done(); }
});

test('a standing answer settles the hold when it is the recommended option', () => {
  const p = project();
  try {
    asPerson(() => setStanding(p.root, 'probe-branch', { answer: 'Its own branch', question: 'Where does the probe run?', by: 'person' }));
    p.wfDir('demo');
    assert.equal(standingCover(p.root, 'probe-branch', 'its own branch').source, 'rule');
    const r = asAgent('hold', p.root, 'demo', '--key', 'where', '--class', 'default:probe-branch', '--question', 'Where?', '--stage', 'probe', '--recommended', 'Its own branch');
    assert.match(r.stdout, /^settled where by standing rule/);
  } finally { p.done(); }
});

test('an entry by standing rule that no standing answer covers is refused, so a question of intent never takes one', () => {
  const p = project();
  try {
    p.wfDir('demo');
    const r = asAgent('add', p.root, 'demo', '--key', 'db', '--question', 'Which store?', '--answer', 'sqlite', '--by', 'standing rule', '--stage', 'plan');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /no standing answer of the project covers db/);
    const s = asAgent('add', p.root, 'demo', '--key', 'next-step', '--question', 'What next?', '--answer', 'Stop', '--by', 'standing rule', '--stage', 'plan');
    assert.match(s.stderr, /no standing answer of the project covers next-step/);
  } finally { p.done(); }
});
