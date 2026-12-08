// A verify that ran behind, at the last commit of its slice, while the next slice was built. When
// it settles, a clean result stands (when fix commits joined the tip, its checks are owed passes of
// the next verify), and anything else runs the whole verify again at the tip. A partial whose failing items
// a decision accepted is settled like a pass: the next slice moving the branch does not re-verify it.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { yoloModule } from '../../helpers/yolo-scope.mjs';

const { behindPassed } = yoloModule('gates');

const raw = (terminal, extra = {}) => ({ stage: 'verify', status: 'complete', artifactPath: 'v.md', terminal, ...extra });

test('a pass that ran behind is settled', () => {
  assert.equal(behindPassed(raw({ convergence: 'converged', result: 'pass', substantiveResidual: false }), []), true);
});

test('a partial whose failing items the verify accepted by a decision is settled like a pass', () => {
  const t = { convergence: 'escalated', result: 'partial', substantiveResidual: false, failingItems: ['AC-3'], acceptedItems: [{ item: 'AC-3', by: 'D-1199' }] }
  assert.equal(behindPassed(raw(t), []), true);
});

test('a partial that the verify record accepts on a held decision is settled like a pass', () => {
  const t = { convergence: 'escalated', result: 'partial', substantiveResidual: true,
    record: { status: 'complete', result: 'partial', acceptedBy: 'D-1199', acceptedItems: ['AC-3', 'AC-4'], acceptHeld: true } }
  assert.equal(behindPassed(raw(t, { status: 'hard-stop' }), []), true);
});

test('an accept that the decision store does not hold, or that misses a failing item, is not settled', () => {
  const unheld = { convergence: 'escalated', result: 'partial', substantiveResidual: true,
    record: { status: 'complete', result: 'partial', acceptedBy: 'D-1199', acceptedItems: ['AC-3'], acceptHeld: false } }
  assert.equal(behindPassed(raw(unheld), []), false);
  const short = { convergence: 'escalated', result: 'partial', substantiveResidual: false, failingItems: ['AC-3', 'AC-4'], acceptedItems: [{ item: 'AC-3', by: 'D-1199' }] }
  assert.equal(behindPassed(raw(short), []), false);
});

test('a failing verify, a stopped one and no result are not settled', () => {
  assert.equal(behindPassed(raw({ convergence: 'escalated', result: 'fail', substantiveResidual: true }), []), false);
  assert.equal(behindPassed(raw({ convergence: 'converged', result: 'pass', substantiveResidual: false }, { status: 'questions' }), []), false);
  assert.equal(behindPassed(null, []), false);
});

test('a clean partial whose deferral has no probe receipt is not settled behind', () => {
  const t = { convergence: 'converged', result: 'partial', substantiveResidual: false, deferrals: [{ ac: 'AC2', reason: 'no emulator' }] }
  assert.equal(behindPassed(raw(t), []), false);
  const probed = { ...t, deferrals: [{ ac: 'AC2', reason: 'no emulator', probe: 'adb devices -> none' }] }
  assert.equal(behindPassed(raw(probed), []), true);
});
