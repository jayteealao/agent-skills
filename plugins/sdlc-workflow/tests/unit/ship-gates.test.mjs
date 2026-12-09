// The gates of ship and of the end of a review: one list of stops for ship merge and ship
// finish, one override of the person, and findings that only the person keeps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { INDEX_NAME, frontmatterOfDoc, writeDoc } from '../../lib/records.mjs';
import { addDecision } from '../../lib/decisions.mjs';
import { isOpenDeferral, openDeferrals, shipOverrideKey, shipStops } from '../../lib/deferrals.mjs';
import { setStatus, writeLedger } from '../../lib/findings.mjs';
import { actAsPerson } from '../helpers/person.mjs';

// The answers of the person in these tests run as the person.
actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');
const run = (args) => spawnSync(process.execPath, [wf, ...args], { encoding: 'utf8', env: { ...process.env, SDLC_HOME: path.join(tmpdir(), 'sdlc-ship-gates-home') } });

function fixture(index = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-ship-gates-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug: 'demo', status: 'active', 'current-stage': 'ship', 'updated-at': '2026-11-28T10:00:00Z', ...index } });
  return { root, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}
const finding = (over = {}) => ({ id: 'F-1', source: 'review', slice: null, severity: 'BLOCKER', status: 'open', title: 'leak', ...over });
const answer = (dir, key, by = 'person') => addDecision(dir, { kind: 'answer', key, question: 'q?', answer: 'yes', by }).entry.id;

test('a deferral with a blank cleared-by is open, the same in every reader', () => {
  assert.equal(isOpenDeferral({ slice: 'a' }), true);
  assert.equal(isOpenDeferral({ slice: 'a', 'cleared-by': '' }), true);
  assert.equal(isOpenDeferral({ slice: 'a', 'cleared-by': '  ' }), true);
  assert.equal(isOpenDeferral({ slice: 'a', 'cleared-by': 'probe:login' }), false);
  assert.equal(isOpenDeferral(null), false);
});

test('ship stops on an open deferral until an answer of the person under ship-override:<slug> names it', () => {
  const f = fixture({ 'runtime-evidence-deferrals': [{ slice: 'a', ac: 'AC-1', reason: 'device', 'cleared-by': null }] });
  try {
    assert.equal(openDeferrals(f.dir).length, 1);
    assert.equal(shipStops(f.dir, 'demo').length, 1);
    const other = answer(f.dir, 'some-other-key');
    assert.equal(shipStops(f.dir, 'demo', { override: other }).length, 1);
    const byStage = answer(f.dir, shipOverrideKey('demo'), 'stage');
    assert.equal(shipStops(f.dir, 'demo', { override: byStage }).length, 1);
    const ok = answer(f.dir, shipOverrideKey('demo'));
    assert.deepEqual(shipStops(f.dir, 'demo', { override: ok }), []);
  } finally { f.done(); }
});

test('a handoff of a repo with no remote (local-ready) passes the readiness stop; blocked still stops', () => {
  const f = fixture();
  try {
    for (const [verdict, stops] of [['local-ready', 0], ['ready', 0], ['not-applicable', 0], ['blocked', 1], ['awaiting-input', 1]]) {
      writeDoc(f.dir, '08-handoff.md', { frontmatter: { schema: 'sdlc/v1', type: 'handoff', slug: 'demo', 'pr-readiness-verdict': verdict } });
      assert.equal(shipStops(f.dir, 'demo').length, stops, verdict);
    }
  } finally { f.done(); }
});

test('ship finish refuses on the stops of ship merge, and leaves the workflow unshipped', () => {
  const f = fixture();
  try {
    writeLedger(f.dir, { findings: [finding({ status: 'could-not-fix', reason: 'no time' })], runs: [] });
    assert.equal(shipStops(f.dir, 'demo').length, 1);
    const r = run(['ship', 'finish', f.root, 'demo']);
    assert.equal(r.status, 1);
    assert.equal(frontmatterOfDoc(f.dir, INDEX_NAME).status, 'active');
  } finally { f.done(); }
});

test('a review does not end complete while its verdict is dont-ship', () => {
  const f = fixture({ 'current-stage': 'review' });
  try {
    writeLedger(f.dir, { findings: [finding({ status: 'deferred', reason: 'later' })], runs: [] });
    const r = run(['record', 'stage-done', f.root, 'demo', 'review']);
    assert.equal(r.status, 1);
    assert.notEqual(frontmatterOfDoc(f.dir, INDEX_NAME).progress?.review, 'complete');
    assert.equal(run(['record', 'stage-done', f.root, 'demo', 'review', '--status', 'in-progress']).status, 0);
  } finally { f.done(); }
});

test('findings set: dismissed and kept-by-person need a decision; resolved and refuted come only from a review run', () => {
  const ledger = () => ({ findings: [finding()], runs: [] });
  assert.throws(() => setStatus(ledger(), 'F-1', 'kept-by-person', 'we like it'));
  assert.throws(() => setStatus(ledger(), 'F-1', 'dismissed', 'not real'));
  assert.throws(() => setStatus(ledger(), 'F-1', 'resolved', 'gone'));
  assert.throws(() => setStatus(ledger(), 'F-1', 'refuted', 'wrong'));
  assert.throws(() => setStatus(ledger(), 'F-1', 'deferred', 'later', { decision: 'D-1' }));
  assert.equal(setStatus(ledger(), 'F-1', 'kept-by-person', 'we like it', { decision: 'D-1' }).status, 'kept-by-person');
  const f = fixture();
  try {
    writeLedger(f.dir, { findings: [finding()], runs: [] });
    const byStage = answer(f.dir, 'keep-f1', 'stage');
    assert.equal(run(['findings', 'set', f.root, 'demo', 'F-1', 'kept-by-person', '--reason', 'r', '--decision', byStage]).status, 1);
    const ok = answer(f.dir, 'keep-f1-person');
    const r = run(['findings', 'set', f.root, 'demo', 'F-1', 'kept-by-person', '--reason', 'r', '--decision', ok]);
    assert.equal(r.status, 0, r.stderr);
  } finally { f.done(); }
});

test('with no remote, ship runs no remote step and Step 6 runs ship merge for every branch strategy', async () => {
  const { readFileSync } = await import('node:fs');
  const ref = (p) => readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', ...p.split('/')), 'utf8');
  const release = ref('ship/_release.md');
  const rule = /## No remote \(`local-ready`\)\n\n([^\n]+)/.exec(release)?.[1] ?? '';
  for (const skip of ['1.4', '1.6', 'Step 2', 'Steps 8 and 9', '10.3']) assert.ok(rule.includes(skip), `the rule skips ${skip}`);
  assert.match(rule, /no `git fetch`, `git push` or `gh` command/);
  const step6 = /## Step 6 [^\n]*\n\n([^\n]+)/.exec(release)?.[1] ?? '';
  assert.ok(step6.indexOf('whatever the `branch-strategy`') > -1 && step6.indexOf('whatever the `branch-strategy`') < step6.indexOf('skip this step when `branch-strategy` is not `dedicated`'),
    'the no-remote merge comes before the skip of a branch strategy that is not dedicated');
  assert.match(release, /With `local-ready`, run only `git tag v<version> <merge-sha>`/);
  assert.match(ref('ship.md'), /\| `local-ready` \| No remote\. Go on by "No remote" of \[ship\/_release\.md\]/);
});

test('ship merge and ship finish take --keep-branch as a tool field, and the help says which merge keeps the branch', async () => {
  const { allOps } = await import('../../lib/ops/forms.mjs');
  for (const op of ['ship merge', 'ship finish']) {
    const flags = allOps().get(op).flags.map((f) => f.name);
    assert.ok(flags.includes('keep-branch'), `${op} takes keep-branch`);
    assert.ok(!flags.includes('no-ff'), `${op} names no git flag as its own`);
  }
  const about = allOps().get('ship merge').about.replace(/\s+/g, ' ');
  assert.match(about, /a PR merge never deletes the branch/);
  assert.doesNotMatch(about, /; never deletes the branch/);
});
