// A red that a slice carries to a later slice with its own work in that code: refused when it
// goes back or to closed work, no unmet check and no fix round where it was found, owed where it went.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { REVIEW_TARGET, addCarried, addOwedPasses, sameOwedCommand, carriedInto, carriedLines, carriedNow, carryTarget, checkCarry, knownNames, moveCarriedInto, readCarried, retargetPasses, settleCommand } from '../../lib/carried-reds.mjs';
import { addCheck, checkLine, checkState, checksOf, fixRounds, readChecks, unmetLines } from '../../lib/slice-checks.mjs';

const A = 'a'.repeat(40);
const B = 'b'.repeat(40);
const git = { resolve: (n) => ({ HEAD: B, base: A })[n] ?? (/^[0-9a-f]{40}$/.test(n) ? n : null), isAncestor: () => true };
function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-carried-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  return { dir, done: () => rmSync(root, { recursive: true, force: true }) };
}
const roster = [{ slug: 'one', status: 'complete' }, { slug: 'two', status: 'in-progress' }, { slug: 'three', status: 'defined' }];

test('a red goes only forward, to an open slice, with the reason of the later work', () => {
  assert.deepEqual(carryTarget('three', 'demo'), { slug: 'demo', slice: 'three' });
  assert.deepEqual(carryTarget('defence:keeper-depth', 'demo'), { slug: 'defence', slice: 'keeper-depth' });
  assert.throws(() => carryTarget('', 'demo'), /--carry-to needs the slice/);
  const ok = { from: { slug: 'demo', slice: 'two' }, to: { slug: 'demo', slice: 'three' }, roster, reason: 'three rewrites the depth read', result: 'not-met' };
  assert.doesNotThrow(() => checkCarry(ok));
  assert.throws(() => checkCarry({ ...ok, result: 'met' }), /for a check that ran and is not met/);
  assert.throws(() => checkCarry({ ...ok, reason: ' ' }), /needs --reason/);
  assert.throws(() => checkCarry({ ...ok, to: { slug: 'demo', slice: 'two' } }), /cannot carry a red to itself/);
  assert.throws(() => checkCarry({ ...ok, to: { slug: 'demo', slice: 'nine' } }), /has no slice nine/);
  assert.throws(() => checkCarry({ ...ok, to: { slug: 'demo', slice: 'one' } }), /one is complete, so it takes no red/);
  // The place of a row says nothing of the order of the run: what counts is who depends on whom.
  const back = [{ slug: 'zero', status: 'defined' }, ...roster];
  assert.doesNotThrow(() => checkCarry({ ...ok, roster: back, to: { slug: 'demo', slice: 'zero' } }));
  const needs = back.map((s) => ({ ...s, dependsOn: { two: ['mid'], mid: ['zero'] }[s.slug] ?? [] })).concat({ slug: 'mid', status: 'defined', dependsOn: ['zero'] });
  assert.throws(() => checkCarry({ ...ok, roster: needs, to: { slug: 'demo', slice: 'zero' } }), /two depends on the slice zero: a red is never carried back/);
  // Another workflow has its own order: only an open slice is asked for.
  assert.doesNotThrow(() => checkCarry({ ...ok, roster: back, to: { slug: 'defence', slice: 'zero' } }));
});

test('a red carried out is no unmet check, no stale check and no fix round of the slice that found it', () => {
  const f = fixture();
  try {
    const red = { slice: 'two', name: 'depth claim', result: 'not-met', sha: 'HEAD' };
    assert.throws(() => addCheck(f.dir, { ...red, result: 'met', proof: { by: 'run', exit: 0 }, carryTo: 'three' }, git), /--carry-to is for a check that ran and is not met/);
    assert.throws(() => addCheck(f.dir, { ...red, carriedFrom: 'base', base: { id: 'J', head: A, exit: 1 }, carryTo: 'three' }, git), /not both/);
    addCheck(f.dir, { ...red, sha: A }, git);
    addCheck(f.dir, { ...red, sha: B }, git);
    assert.equal(fixRounds(f.dir, 'two'), 1, 'two reds at two commits are one round');
    const row = addCheck(f.dir, { ...red, carryTo: 'three', carryReason: 'three rewrites the depth read' }, git);
    assert.deepEqual(row.carried, { to: 'three', reason: 'three rewrites the depth read' });
    assert.match(checkLine(row), /carried to three: three rewrites the depth read/);
    assert.equal(fixRounds(f.dir, 'two'), 0);
    assert.deepEqual(unmetLines(f.dir, 'two'), []);
    // Code that changed after it does not make it stale: it stays red here.
    const st = checkState([row], { planned: true, head: 'c'.repeat(40), changedSince: () => ['src/keeper.rs'], count: 1 });
    assert.deepEqual([st.blocking, st.unmet, st.stale], [[], [], []]);
  } finally { f.done(); }
});

test('a red carried in is owed until the later slice records the same check met after the carry', () => {
  const f = fixture();
  try {
    addCheck(f.dir, { slice: 'three', name: 'depth claim', result: 'met', sha: 'HEAD', proof: { by: 'run', exit: 0 } }, { ...git, now: '2026-12-01T09:00:00Z' });
    addCarried(f.dir, { name: 'depth claim', command: 'cargo test keeper_set', from: { slug: 'demo', slice: 'two' }, to: { slug: 'demo', slice: 'three' }, reason: 'three rewrites the depth read', sha: B }, { now: '2026-12-01T10:00:00Z' });
    assert.equal(readCarried(f.dir).length, 1);
    // The green run before the carry does not clear it.
    assert.deepEqual(carriedInto(f.dir, 'three', readChecks(f.dir)).map((e) => e.state), ['owed']);
    addCheck(f.dir, { slice: 'three', name: 'depth claim', result: 'not-met', sha: 'HEAD' }, git);
    assert.deepEqual(carriedInto(f.dir, 'three', readChecks(f.dir)).map((e) => e.state), ['owed']);
    addCheck(f.dir, { slice: 'three', name: 'depth claim', result: 'met', sha: 'HEAD', proof: { by: 'run', exit: 0 } }, git);
    assert.deepEqual(carriedInto(f.dir, 'three', readChecks(f.dir)).map((e) => e.state), ['cleared']);
    assert.match(carriedLines(f.dir, 'three', readChecks(f.dir))[0], /carried in: depth claim: cleared — carried from demo:two .*three rewrites the depth read\); run: cargo test keeper_set/);
    assert.match(carriedLines(f.dir, null, readChecks(f.dir))[0], /^- three: carried in:/);
  } finally { f.done(); }
});

test('an owed pass is settled by the slice that owes it, or by the slice it came from, on a run of its command after it was owed', () => {
  const f = fixture();
  try {
    const checks = [{ name: 'parser tests', command: 'npm test -- parser' }, { name: 'guards', command: 'npm run guards' }];
    const owed = addOwedPasses(f.dir, { from: { slug: 'demo', slice: 'two', sha: A }, to: 'three', checks, reason: 'its fix commits joined other work', merge: B }, { now: '2026-12-01T10:00:00Z' });
    assert.deepEqual(owed.map((e) => [e.kind, e.name, e.of, e.to, e.from.sha]), [['pass', 'two: parser tests', 'parser tests', 'three', A], ['pass', 'two: guards', 'guards', 'three', A]]);
    // Written again for the same target: nothing new while it is owed.
    assert.equal(addOwedPasses(f.dir, { from: { slug: 'demo', slice: 'two', sha: A }, to: 'three', checks, reason: 'again' }, { rows: readChecks(f.dir) }).length, 0);
    const state = (to = 'three') => carriedInto(f.dir, to, readChecks(f.dir)).map((e) => `${e.name}=${e.state}`);
    assert.deepEqual(state(), ['two: parser tests=owed', 'two: guards=owed']);
    // A check of three with the same plain name and another command meets nothing.
    addCheck(f.dir, { slice: 'three', name: 'parser tests', result: 'met', sha: 'HEAD', proof: { by: 'run', exit: 0, command: 'npm test -- three' } }, git);
    addCheck(f.dir, { slice: 'three', name: 'two: parser tests', result: 'met', sha: 'HEAD', proof: { by: 'run', exit: 0, command: 'npm test -- other' } }, git);
    assert.deepEqual(state(), ['two: parser tests=owed', 'two: guards=owed']);
    // The slice that owes it runs it: settled. The slice it came from runs it again: settled too.
    addCheck(f.dir, { slice: 'three', name: 'two: parser tests', result: 'met', sha: 'HEAD', owes: 'two', proof: { by: 'receipt', exit: 0, command: 'npm test -- parser' } }, git);
    addCheck(f.dir, { slice: 'two', name: 'guards', result: 'met', sha: 'HEAD', proof: { by: 'unchanged', exit: 0, command: 'npm run guards', since: A } }, git);
    assert.deepEqual(state(), ['two: parser tests=cleared', 'two: guards=cleared']);
    assert.match(checkLine(checksOf(f.dir, 'two').find((r) => r.name === 'guards')), /no code change since aaaaaaaa, exit 0/);
    // The run of an owed pass is no check of the plan of the slice that owes it.
    const plan = [{ name: 'parser tests', command: 'npm test -- three', optional: false }];
    const st = checkState(checksOf(f.dir, 'three'), { planned: true, head: B, changedSince: () => [], plan, optionalOk: false });
    assert.deepEqual(st.blocking, []);
    // The lines say owed pass, not red; a launcher never leaves an owed pass out of its runs.
    assert.match(carriedLines(f.dir, 'three', readChecks(f.dir))[0], /^- owed pass: two: parser tests: cleared — owed pass of demo:two, verified at aaaaaaaa \(its fix commits joined other work\); run: npm test -- parser$/);
    assert.equal(knownNames(path.dirname(f.dir), [f.dir]).size, 0);
  } finally { f.done(); }
});

test('an owed pass takes any argument for a placeholder, and the recorded command for a bare file name', () => {
  assert.equal(sameOwedCommand('bash run.sh <commit> engine:scenario', 'bash  run.sh 0ab12 engine:scenario'), true);
  assert.equal(sameOwedCommand('bash run.sh <slice base>..HEAD', 'bash run.sh 0ab12..HEAD'), true);
  assert.equal(sameOwedCommand('bash run.sh <commit> engine:scenario', 'bash run.sh 0ab12 core'), false);
  assert.equal(sameOwedCommand('bash run.sh <commit> x', 'bash run.sh 0ab12 rm -rf x'), false, 'one argument, not several');
  const f = fixture();
  try {
    const check = (slice, name, command) => addCheck(f.dir, { slice, name, result: 'met', sha: 'HEAD', proof: { by: 'run', exit: 0, command } }, git);
    check('two', 'keys', 'node check-keys.js keys.json');
    addOwedPasses(f.dir, { from: { slug: 'demo', slice: 'two', sha: A }, to: 'three', checks: [{ name: 'keys', command: 'keys.json' }], reason: 'a merge' }, { rows: readChecks(f.dir) });
    const now = () => carriedInto(f.dir, 'three', readChecks(f.dir))[0];
    assert.deepEqual([now().state, now().command], ['owed', 'node check-keys.js keys.json']);
    check('three', 'two: keys', 'node other.js');
    assert.equal(now().state, 'owed', 'another command meets nothing');
    check('three', 'two: keys', 'node check-keys.js keys.json');
    assert.equal(now().state, 'cleared');
  } finally { f.done(); }
});

test('a pass owed to the packet review is settled by the slice it came from, and says so', () => {
  const f = fixture();
  try {
    const [e] = addOwedPasses(f.dir, { from: { slug: 'demo', slice: 'three', sha: A }, to: REVIEW_TARGET, checks: [{ name: 'guards', command: 'npm run guards' }], reason: 'the last slice' }, { now: '2026-12-01T10:00:00Z' });
    assert.equal(e.to, '@review');
    assert.equal(settleCommand({ ...e }, REVIEW_TARGET), 'step check three --name "guards" --run "npm run guards" (or --unchanged when no code changed since aaaaaaaa)');
    assert.deepEqual(carriedInto(f.dir, REVIEW_TARGET, readChecks(f.dir)).map((x) => x.state), ['owed']);
    assert.match(carriedLines(f.dir, null, readChecks(f.dir))[0], /^- @review: owed pass: three: guards: owed/);
    addCheck(f.dir, { slice: 'three', name: 'guards', result: 'met', sha: 'HEAD', proof: { by: 'run', exit: 0, command: 'npm run guards' } }, git);
    assert.deepEqual(carriedInto(f.dir, REVIEW_TARGET, readChecks(f.dir)).map((x) => x.state), ['cleared']);
  } finally { f.done(); }
});

test('a pass owed to a slice that leaves goes to the packet review, never away; a red moves with its slice and is found where it went', () => {
  const f = fixture();
  const other = path.join(path.dirname(f.dir), 'other');
  mkdirSync(other, { recursive: true });
  try {
    const checks = [{ name: 'guards', command: 'npm run guards' }, { name: 'parser tests', command: 'npm test' }];
    addOwedPasses(f.dir, { from: { slug: 'demo', slice: 'two', sha: A }, to: 'three', checks, reason: 'merged' }, { now: '2026-12-01T10:00:00Z' });
    addCheck(f.dir, { slice: 'three', name: 'two: parser tests', result: 'met', sha: 'HEAD', owes: 'two', proof: { by: 'run', exit: 0, command: 'npm test' } }, git);
    // three is dropped: the pass still owed goes to the review; the one met stays met.
    assert.deepEqual(retargetPasses(f.dir, 'three', { why: 'the slice three is dropped', rows: readChecks(f.dir) }, { now: '2026-12-01T11:00:00Z' }), ['two: guards']);
    assert.deepEqual(carriedInto(f.dir, 'three', readChecks(f.dir)).map((e) => `${e.name}=${e.state}`), ['two: parser tests=cleared']);
    const review = carriedInto(f.dir, REVIEW_TARGET, readChecks(f.dir));
    assert.deepEqual(review.map((e) => [e.name, e.state, e.moves.at(-1).from]), [['two: guards', 'owed', 'three']]);
    // A slice that moves to another workflow takes its reds; a pass owed to it stays, owed to the review.
    addOwedPasses(f.dir, { from: { slug: 'demo', slice: 'one', sha: A }, to: 'web', checks: [{ name: 'lint', command: 'npm run lint' }], reason: 'merged' }, { now: '2026-12-01T12:00:00Z' });
    addCarried(f.dir, { name: 'bin red_test', from: { slug: 'demo', slice: 'one' }, to: { slice: 'web' }, reason: 'web rewrites it' }, { now: '2026-12-01T12:00:00Z' });
    assert.deepEqual(moveCarriedInto(f.dir, other, 'web', { from: 'demo', to: 'other', why: 'it belongs there' }, { now: '2026-12-01T13:00:00Z', rows: readChecks(f.dir) }), ['bin red_test']);
    assert.deepEqual(readCarried(other).map((e) => [e.kind ?? 'red', e.name]), [['red', 'bin red_test']]);
    assert.ok(carriedInto(f.dir, REVIEW_TARGET, readChecks(f.dir)).some((e) => e.name === 'one: lint' && e.state === 'owed'));
    // The red is found where the slice went, by the moves its drop row names.
    const dirOf = (s) => path.join(path.dirname(f.dir), s);
    const now = carriedNow(dirOf, { slug: 'demo', slice: 'web' }, (e) => e.from?.slice === 'one');
    assert.deepEqual([now.slug, now.slice, now.entries.map((e) => e.name)], ['other', 'web', ['bin red_test']]);
    assert.deepEqual(carriedNow(dirOf, { slug: 'demo', slice: 'nowhere' }, () => true).entries, []);
  } finally { f.done(); }
});
