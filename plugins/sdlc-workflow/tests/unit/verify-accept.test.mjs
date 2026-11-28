// The accept of failing items in a verify record holds only when the decision store holds an
// accept of each item, by the one that the record names (lib/stage-gates.mjs acceptHeld).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { acceptHeld } from '../../lib/stage-gates.mjs';

const entry = (o) => ({ id: 'D-1', kind: 'answer', by: 'person', key: 'q', answer: 'yes', ...o });

test('acceptHeld: an accept of the person names each item, by key or in one answer of the slice', () => {
  const unrelated = [entry({ key: 'db-choice', answer: 'postgres', scope: { slice: 'api' } })];
  assert.equal(acceptHeld(unrelated, 'api', 'person', ['AC-3']).ok, false, 'an unrelated answer for the slice does not hold the accept');
  const keyed = [entry({ key: 'verify-accept:api:AC-3' })];
  assert.equal(acceptHeld(keyed, 'api', 'person', ['AC-3']).ok, true);
  assert.deepEqual(acceptHeld(keyed, 'api', 'person', ['AC-3', 'AC-4']).missing, ['AC-4']);
  const whole = [entry({ key: 'verify-accept:api', answer: 'Accept AC-3 and AC-4 as they are' })];
  assert.equal(acceptHeld(whole, 'api', 'person', ['AC-3', 'AC-4']).ok, true);
  assert.equal(acceptHeld(whole, 'api', 'person', ['AC-3', 'AC-5']).ok, false);
  assert.equal(acceptHeld([entry({ key: 'verify-accept:api:AC-3', by: 'stage' })], 'api', 'person', ['AC-3']).ok, false);
});

test('acceptHeld: a delegate accepts each item with an entry of its own, by a delegate', () => {
  const one = [entry({ by: 'delegate', key: 'verify-accept:api:AC-3' })];
  assert.equal(acceptHeld(one, 'api', 'delegate', ['AC-3']).ok, true);
  assert.equal(acceptHeld(one, 'api', 'delegate', ['AC-3', 'AC-4']).ok, false, 'one key does not hold another item');
  assert.equal(acceptHeld([entry({ by: 'stage', key: 'verify-accept:api:AC-3' })], 'api', 'delegate', ['AC-3']).ok, false);
});

test('acceptHeld: a decision id holds only an answer by the person, a delegate or a standing rule, in scope of the slice', () => {
  assert.equal(acceptHeld([entry({ id: 'D-7' })], 'api', 'D-7', ['AC-3']).ok, true);
  assert.equal(acceptHeld([entry({ id: 'D-7', by: 'standing rule' })], 'api', 'D-7', ['AC-3']).ok, true);
  assert.equal(acceptHeld([entry({ id: 'D-7', by: 'stage' })], 'api', 'D-7', ['AC-3']).ok, false);
  assert.equal(acceptHeld([entry({ id: 'D-7', kind: 'steer' })], 'api', 'D-7', ['AC-3']).ok, false);
  assert.equal(acceptHeld([entry({ id: 'D-7', scope: { slice: 'ui' } })], 'api', 'D-7', ['AC-3']).ok, false);
});
