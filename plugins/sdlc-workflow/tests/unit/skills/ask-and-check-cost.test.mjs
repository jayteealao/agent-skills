// The verify gate of the driver: an item that a live decision accepts is cleared, and the hand-back
// lists the accepted verify items and the contested decisions.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { extractFn } from '../../helpers/extract-fn.mjs';
import { driverSource } from '../../helpers/driver-source.mjs';

const yolo = driverSource('yolo.js');

// yolo.js is a Workflow script, not a module: take each pure function by its braces.
const { verifyClean, decisionDigest, acceptedResiduals } = new Function(
  ['stageResults', 'personAccepted', 'acKey', 'verifyClean', 'decisionDigest', 'acceptedResiduals'].map((n) => extractFn(yolo, n)).join('\n') +
  '\nreturn { verifyClean, decisionDigest, acceptedResiduals };',
)();

test('verifyClean: an item that a live decision accepts is cleared, whatever its kind', () => {
  const missed = { convergence: 'escalated', result: 'partial', substantiveResidual: true };
  assert.equal(verifyClean(missed, []), false, 'a missed timing criterion stops without an accept');
  const accepted = { convergence: 'escalated', result: 'partial', substantiveResidual: false, acceptedItems: [{ item: 'AC-41', by: 'D-100' }], failingItems: ['AC-41'] };
  assert.equal(verifyClean(accepted, []), true, 'a decision of the person accepts it');
  assert.equal(verifyClean({ ...accepted, acceptedItems: [{ item: 'AC-41', by: 'delegate' }] }, []), true, 'a delegate accept');
  assert.equal(verifyClean({ ...accepted, result: 'fail' }, []), true);
  assert.equal(verifyClean({ ...accepted, substantiveResidual: true }, []), false, 'an item outside the accepted list still stops');
  assert.equal(verifyClean({ ...accepted, result: 'blocked-runtime-evidence-missing' }, []), false, 'missing evidence is never accepted');
  assert.equal(verifyClean({ ...accepted, acceptedItems: [] }, []), false);
});

test('verifyClean: accepted items, no item outside them, and evidence that is not missing', () => {
  // The same three conditions in the gate: accepted items, no item outside them, and evidence that is not missing.
  const t = { convergence: 'escalated', result: 'fail', substantiveResidual: false, acceptedItems: [{ item: 'AC-3', by: 'D-067' }], failingItems: ['AC-3'] };
  assert.equal(verifyClean(t, []), true);
  assert.equal(verifyClean({ ...t, substantiveResidual: true }, []), false);
  assert.equal(verifyClean({ ...t, result: 'blocked-runtime-evidence-missing' }, []), false);
});

test('the hand-back lists the accepted verify items and the contested decisions', () => {
  const o = { results: [{ ran: [
    { stage: 'verify', slice: 'speed', terminal: { acceptedItems: [{ item: 'AC-41', by: 'D-100' }] }, decisions: [{ class: 'implementation-detail', decision: 'cache the table', contested: true }] },
    { stage: 'plan', slice: 'ui', decisions: [{ class: 'implementation-detail', decision: 'name the file' }] },
  ] }] };
  assert.deepEqual(acceptedResiduals(o), [{ slice: 'speed', item: 'AC-41', by: 'D-100' }]);
  assert.deepEqual(decisionDigest(o).contested, [{ slice: 'speed', stage: 'verify', decision: 'cache the table' }]);
});
