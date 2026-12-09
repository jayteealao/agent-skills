// lib/optimize.mjs: the noise floor follows the run as the machine gets quieter, a busy
// baseline gives a warning, and status shows the keep bar now.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { keepThreshold, newState, noiseFor, parseSpec, pushNoise, thresholdNow, warningsOf } from '../../../lib/optimize.mjs';

const specOf = (metric = {}, over = {}) => {
  const { spec, errors } = parseSpec({
    objective: 'cut the time', 'confirmed-by': 'jayte', profile: 'agent',
    metric: { command: 'node m.js', direction: 'lower', repeat: 5, 'min-gain': '2%', unit: 'us', ...metric },
    guard: { command: 'npm test' }, 'allowed-paths': ['src/**'], ...over,
  });
  assert.deepEqual(errors, []);
  return spec;
};
const stateOf = (values, over = {}) => ({ ...newState({ slug: 's', worktree: '/wt', baseCommit: 'c0', values, startedAt: new Date().toISOString() }), ...over });

test('noiseFor: with 3 blocks under the baseline it returns their median; with 2 it returns the baseline', () => {
  const spec = specOf();
  const state = stateOf([100, 96, 104]);
  assert.equal(state.baseline.noise, 4);
  pushNoise(state, [100, 101]);
  pushNoise(state, [100, 102]);
  assert.equal(noiseFor(spec, state), 4, 'two blocks do not move the floor');
  pushNoise(state, [100, 103]);
  assert.equal(noiseFor(spec, state), 1, 'three quiet blocks bring the floor down to their median');
});

test('warningsOf: a baseline keep bar of 6 x min-gain warns that the machine was busy; 2 x does not', () => {
  const spec = specOf();
  const busy = stateOf([100, 94, 106]);           // noise 6: bar 12, min-gain 2
  const warn = warningsOf(spec, busy);
  assert.equal(warn.length, 1, JSON.stringify(warn));
  assert.match(warn[0], /^The machine was busy at the baseline: the keep bar is 12% where min-gain is 2%\. Gains under 12% are lost until the machine is quieter; the bar follows the run and falls with it\.$/);
  assert.deepEqual(warningsOf(spec, stateOf([100, 98, 102])), [], 'a bar of 2 x min-gain gives no warning');
  assert.deepEqual(warningsOf(specOf({ 'min-gain': 0 }), busy), [], 'with no min-gain there is no ratio to warn on');
});

test('the blocks of a run whose baseline was busy bring the paired keep bar down from 2.75', () => {
  const spec = specOf({ paired: true });
  const state = stateOf([21.8, 21.84, 21.9]);
  state.baseline.pairedNoise = 1.376;
  assert.ok(Math.abs(keepThreshold(spec, state.best.value, noiseFor(spec, state)) - 2.752) < 1e-9, 'the bar at the baseline');
  assert.match(warningsOf(spec, state)[0], /keep bar is 12\.6% where min-gain is 2%/);
  // Later blocks on a quiet machine: pair gains spread about 0.6.
  for (const g of [[0.2, 0.8, 0.5], [0.1, 0.7, 0.4], [0.3, 0.9, 0.6], [0.2, 0.75, 0.5]]) pushNoise(state, g);
  const now = thresholdNow(spec, state);
  assert.ok(now.value < 0.7, JSON.stringify(now));
  assert.ok(now.share < 0.035, JSON.stringify(now));
});

test('thresholdNow is the keep bar in metric units and as a share of the best', () => {
  const spec = specOf();
  const state = stateOf([100, 96, 104]);
  assert.deepEqual(thresholdNow(spec, state), { value: 8, share: 0.08 });
});
