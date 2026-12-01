// A red that a slice carries to a later slice with its own work in that code: refused when it
// goes back or to closed work, no unmet check and no fix round where it was found, owed where it went.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { addCarried, carriedInto, carriedLines, carryTarget, checkCarry, readCarried } from '../../lib/carried-reds.mjs';
import { addCheck, checkLine, checkState, fixRounds, readChecks, unmetLines } from '../../lib/slice-checks.mjs';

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
  const back = [{ slug: 'zero', status: 'defined' }, ...roster];
  assert.throws(() => checkCarry({ ...ok, roster: back, to: { slug: 'demo', slice: 'zero' } }), /comes before two: a red is never carried back/);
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
