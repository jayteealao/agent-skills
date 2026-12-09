// lib/optimize.mjs: a change that the guard proves exact clears a lower bar. In paired mode an
// exact trial needs only min-gain, with the sign test and the confirm block; a lone run keeps the
// full bar, and a spec with no `results` keeps today's rule for every trial.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { exactAlways, keepThreshold, laneExact, mergeCandidates, newState, pairedDecision, parseSpec, pruneCandidate, thresholdNow } from '../../../lib/optimize.mjs';

const specOf = (metric = {}, over = {}) => {
  const { spec, errors } = parseSpec({
    objective: 'cut the time', 'confirmed-by': 'jayte', profile: 'agent',
    metric: { command: 'node m.js', direction: 'lower', repeat: 5, 'min-gain': '2%', unit: 'us', ...metric },
    guard: { command: 'npm test' }, 'allowed-paths': ['src/**'], ...over,
  });
  assert.deepEqual(errors, []);
  return spec;
};

test('keepThreshold with exact in paired mode is min-gain; not paired, it is unchanged', () => {
  const paired = specOf({ paired: true });
  assert.equal(keepThreshold(paired, 100, 4, { exact: true }), 2);
  assert.equal(keepThreshold(paired, 100, 4), 8);
  const lone = specOf();
  assert.equal(keepThreshold(lone, 100, 4, { exact: true }), 8, 'a lone run has no direction test');
});

test('a paired trial of 0.50 us on 15 us with every pair gaining is kept with results: unchanged, and reverted without it', () => {
  const gains = [0.5, 0.45, 0.55, 0.5, 0.6];
  const confirm = [0.5, 0.48, 0.52, 0.47, 0.55];
  const exactSpec = specOf({ paired: true }, { results: 'unchanged' });
  const plain = specOf({ paired: true });
  const noise = 1.376;
  const kept = pairedDecision({ spec: exactSpec, best: 15, noise, gains, confirm, exact: exactAlways(exactSpec) });
  assert.equal(kept.kept, true, JSON.stringify(kept));
  assert.ok(Math.abs(kept.threshold - 0.3) < 1e-9, 'the bar is min-gain, 2% of 15');
  const lost = pairedDecision({ spec: plain, best: 15, noise, gains, confirm, exact: exactAlways(plain) });
  assert.equal(lost.kept, false);
  assert.ok(Math.abs(lost.threshold - 2.752) < 1e-9);
  // The sign test still applies: two pairs that lose fail the exact bar too.
  assert.equal(pairedDecision({ spec: exactSpec, best: 15, noise, gains: [0.5, -0.1, 0.6, -0.2, 0.5], exact: true }).wins, false);
  // A trial that passes the guard but is not proven exact takes the full bar.
  assert.equal(pairedDecision({ spec: exactSpec, best: 15, noise, gains, confirm, exact: false }).kept, false);
});

test('a spec with no results field keeps the full threshold for every trial', () => {
  const spec = specOf({ paired: true });
  assert.equal(spec.results, null);
  assert.equal(exactAlways(spec), false);
  const state = newState({ slug: 's', worktree: '/wt', baseCommit: 'c0', values: [100, 96, 104], startedAt: new Date().toISOString(), pairedNoise: 3 });
  assert.deepEqual(thresholdNow(spec, state), { value: 6, share: 0.06 });
  assert.deepEqual(thresholdNow(specOf({ paired: true }, { results: 'unchanged' }), state), { value: 2, share: 0.02 }, 'an exact spec shows its own bar');
  assert.ok(parseSpec({ ...{ objective: 'o', metric: { command: 'm' }, guard: { command: 'g' }, 'allowed-paths': ['a'] }, results: 'maybe' }).errors.some((e) => /results must be unchanged or may-change/.test(e)));
});

test('the merge step and the prune use the exact bar for a branch whose keeps are exact', () => {
  const plain = specOf({ paired: true });
  const branch = (k, value, extra = {}) => ({ k, name: `b${k}`, worktree: `/w${k}`, best: { value, reachedAt: k }, keeps: 1, trials: 2, ...extra });
  const round = { branchTrials: 4, branches: [branch(1, 90), branch(2, 97, { exact: true }), branch(3, 97)] };
  // Noise 4: the full bar is 8, the exact bar is 2 (2% of 100).
  assert.deepEqual(mergeCandidates(round, round.branches[0], plain, 100, 4).map((b) => b.name), ['b2']);
  assert.equal(laneExact(plain, round.branches[2]), false);
  const exactSpec = specOf({ paired: true }, { results: 'unchanged' });
  assert.deepEqual(mergeCandidates(round, round.branches[0], exactSpec, 100, 4).map((b) => b.name), ['b2', 'b3']);
  // A branch with no keep that trails an exact leader by 3 is pruned at the exact bar, and not at the full one.
  const prune = { branchTrials: 4, branches: [branch(1, 97, { exact: true }), branch(2, 100, { keeps: 0 })] };
  assert.equal(pruneCandidate(prune, plain, 4)?.name, 'b2');
  prune.branches[0].exact = false;
  assert.equal(pruneCandidate(prune, plain, 4), null);
});
