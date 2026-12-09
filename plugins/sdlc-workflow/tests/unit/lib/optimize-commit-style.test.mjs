// lib/optimize.mjs: the loop's commits follow the commit convention of the project, and a
// commit that a hook refuses is not the fault of the idea.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  claimIdea, commitStyleFor, commitStyleOf, emptyIdeas, ideaStatusOf, keepMessage, newState, nextAction, parseSpec, personNext,
  settleIdea, trialSubject, typedSubject,
} from '../../../lib/optimize.mjs';

const fm = (over = {}) => ({
  objective: 'cut the time', 'confirmed-by': 'jayte',
  metric: { command: 'node m.js', direction: 'lower', repeat: 3, 'min-gain': '2%', unit: 'us' },
  guard: { command: 'npm test' }, 'allowed-paths': ['src/**'], ...over,
});

test('commitStyleOf: 90% typed subjects are typed, with the longest subject as the limit; 40% typed are not', () => {
  const typed = [...Array.from({ length: 9 }, (_, i) => `perf(sim): hoist the loft computation out of the tick loop ${i}`), 'Merge the release'];
  const s = commitStyleOf(typed);
  assert.equal(s.typed, true);
  assert.equal(s.share, 0.9);
  assert.equal(s.limit, Math.max(...typed.map((x) => x.length)));
  const mixed = [...Array.from({ length: 4 }, () => 'fix: a bug'), ...Array.from({ length: 6 }, () => 'Fix a bug')];
  assert.equal(commitStyleOf(mixed).typed, false);
  assert.equal(commitStyleOf(mixed).share, 0.4);
  assert.equal(commitStyleOf(['feat!: x', 'chore(deps): y']).limit, 72, 'a short history keeps the limit of 72');
  assert.equal(commitStyleOf(Array.from({ length: 20 }, () => 'x'.repeat(90))).limit, 72, 'the limit is at most 72');
  assert.equal(commitStyleOf(Array.from({ length: 20 }, () => 'fix: x')).limit, 50, 'the limit is at least 50');
  assert.equal(commitStyleOf([]).typed, false);
});

test('a spec with commit-type perf gives perf: subjects for a trial and for a kept change within the limit', () => {
  const { spec, errors } = parseSpec(fm({ 'commit-type': 'perf' }));
  assert.deepEqual(errors, []);
  assert.equal(spec.commitType, 'perf');
  assert.deepEqual(parseSpec(fm({ 'commit-type': 'Perf work' })).errors, ['commit-type must be one lower-case word, for example perf']);
  assert.equal(parseSpec(fm()).spec.commitType, null);

  const style = commitStyleFor(spec, { commitStyle: { typed: true, limit: 50 } });
  assert.deepEqual(style, { type: 'perf', limit: 50 });
  assert.equal(trialSubject(style, { id: 'h3', n: 7, text: 'Hoist the loft' }), 'perf: try trial 7');
  assert.equal(trialSubject({ type: null }, { id: 'h3', n: 7, text: 'Hoist the loft' }), 'experiment h3: Hoist the loft', 'an untyped repo keeps the experiment form');

  const row = { trial: 7, delta: 0.5, hypothesis: { id: 'h3', text: 'Hoist the loft computation out of the tick loop so each tick reads it once.' } };
  const msg = keepMessage(row, { before: 15, after: 14.5, spec, style });
  assert.match(msg.subject, /^perf: hoist the loft computation/);
  assert.ok(msg.subject.length <= 50, msg.subject);
  const plain = keepMessage(row, { before: 15, after: 14.5, spec });
  assert.match(plain.subject, /^Hoist the loft/, 'with no style the subject is as before');
  assert.equal(typedSubject('perf', 'HTTP pool reuse', 72), 'perf: HTTP pool reuse', 'an acronym keeps its capitals');
});

test('a hook refusal leaves the idea open: a later claim needs no new reason', () => {
  assert.equal(ideaStatusOf('rejected', null, { cause: 'hook' }), 'open');
  assert.equal(ideaStatusOf('rejected', null), 'failed', 'another rejection still fails the idea');
  const book = emptyIdeas();
  claimIdea(book, { lane: 'trunk', target: 'sim::loft' });
  settleIdea(book, 'i1', { trial: 1, verdict: 'rejected', gain: null, cause: 'hook' });
  assert.equal(book.ideas[0].status, 'open');
  assert.deepEqual(book.ideas[0].trials, [], 'the refused commit measured nothing');
  assert.deepEqual(book.ideas[0].refused, [1]);
  const again = claimIdea(book, { lane: 'optimize/s--r1b1', target: 'sim::loft' });
  assert.equal(again.ok, true, JSON.stringify(again));
});

test('a stop for two hook refusals names the person as the next step', () => {
  const { spec } = parseSpec(fm());
  const state = { ...newState({ slug: 's', worktree: '/wt', baseCommit: 'c0', values: [100, 100, 100], startedAt: new Date().toISOString() }), stopped: { reason: 'hook', detail: 'a commit hook refused 2 trial commits in a row' } };
  const st = nextAction({ state, spec });
  assert.equal(st.state, 'stopped');
  assert.equal(st.reason, 'hook');
  assert.equal(st.next.action, 'person');
  assert.match(personNext('hook'), /git refused two trial commits in a row/);
  assert.match(personNext('hook'), /identity, signing/);
});
