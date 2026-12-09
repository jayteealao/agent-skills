// lib/optimize.mjs: the loop profiles again before a trunk trial when a keep moved the metric
// more than REPROFILE_SHIFT since the last profile. A state from before the profile kept its
// value profiles only before a round.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { REPROFILE_SHIFT, newState, nextAction, parseSpec } from '../../../lib/optimize.mjs';

const { spec } = parseSpec({
  objective: 'cut the time', 'confirmed-by': 'jayte', profile: 'agent',
  metric: { command: 'node m.js', direction: 'lower', repeat: 3, 'min-gain': '2%' },
  guard: { command: 'npm test' }, 'allowed-paths': ['src/**'], 'branch-rounds': { at: [] },
});
// The trunk after one keep: the profile was taken at the baseline value 100.
const after = (value, profile = { commit: 'c0', value: 100 }) => ({
  ...newState({ slug: 's', worktree: '/wt', baseCommit: 'c0', values: [100, 100, 100], startedAt: new Date().toISOString() }),
  best: { commit: 'c1', value, trial: 1, reachedAt: 1 },
  counters: { trials: 1, trunkTrials: 1, streak: 0, sinceCheckpoint: 1, keeps: 1 },
  profile,
});

test('the shift that profiles again is 10%', () => {
  assert.equal(REPROFILE_SHIFT, 0.1);
});

test('the next action is a profile after a keep of 12%, and a trial after a keep of 5%', () => {
  const big = nextAction({ state: after(88), spec });
  assert.equal(big.next.action, 'profile', JSON.stringify(big));
  assert.equal(big.next.why, 'a keep moved the metric 12% since the last profile');
  assert.equal(nextAction({ state: after(95), spec }).next.action, 'trial');
  // The profile of the new best clears it.
  assert.equal(nextAction({ state: after(88, { commit: 'c1', value: 88 }), spec }).next.action, 'trial');
});

test('a state whose profile has no value, from before the value was kept, profiles only before a round', () => {
  assert.equal(nextAction({ state: after(50, { commit: 'c0' }), spec }).next.action, 'trial');
});
