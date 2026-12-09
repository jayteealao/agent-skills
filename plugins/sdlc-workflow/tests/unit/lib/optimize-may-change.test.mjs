// lib/optimize.mjs: results may change. The spec needs a compare command, the compare table marks
// a statistic that moved by more than 3 standard errors, a trial that the exact command does not
// prove exact takes the full bar, and the person's answer reads as accept or refuse.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ACCEPT_CHANGE_KEY, acceptChangeOf, compareTable, pairedDecision, parseCompare, parseSpec } from '../../../lib/optimize.mjs';

const fm = (over = {}) => ({
  objective: 'cut the time', 'confirmed-by': 'jayte',
  metric: { command: 'node m.js', direction: 'lower', repeat: 5, 'min-gain': '2%', paired: true },
  guard: { command: 'npm test' }, 'allowed-paths': ['src/**'], ...over,
});

test('a may-change spec needs compare.command; exact.command is optional', () => {
  const missing = parseSpec(fm({ results: 'may-change' }));
  assert.ok(missing.errors.some((e) => /compare\.command is empty/.test(e)), JSON.stringify(missing.errors));
  const ok = parseSpec(fm({ results: 'may-change', compare: { command: 'node stats.js' }, exact: { command: 'node gate.js' } }));
  assert.deepEqual(ok.errors, []);
  assert.deepEqual([ok.spec.compare, ok.spec.exact], [{ command: 'node stats.js' }, { command: 'node gate.js' }]);
  assert.deepEqual(parseSpec(fm({ results: 'may-change', compare: { command: 'c' } })).spec.exact, null);
});

test('compareTable marks a statistic that moved by more than 3 standard errors, and leaves one without se unmarked', () => {
  const before = { goals: { mean: 2.6, se: 0.05 }, shots: { mean: 20, se: 0.5 }, fouls: 11 };
  const after = { goals: { mean: 2.2, se: 0.05 }, shots: { mean: 20.3, se: 0.5 }, fouls: 30 };
  const t = compareTable(before, after);
  assert.deepEqual(t.moved, ['goals']);
  assert.deepEqual(t.rows.map((r) => [r.name, r.moved]), [['goals', true], ['shots', false], ['fouls', false]]);
  assert.match(t.markdown, /^\| Statistic \| Before \| After \| Change \| Moved \|/);
  assert.match(t.markdown, /\| goals \| 2\.6 ± 0\.05 \| 2\.2 ± 0\.05 \| -0\.4 \| yes \|/);
  assert.match(t.markdown, /\| fouls \| 11 \| 30 \| 19 \| — \|/);
});

test('the compare line is the last stdout line: one JSON object of numbers or { mean, se }', () => {
  assert.deepEqual(parseCompare('running\n{"a": 1, "b": {"mean": 2, "se": 0.1}}\n'), { a: 1, b: { mean: 2, se: 0.1 } });
  assert.equal(parseCompare('[1, 2]'), null);
  assert.equal(parseCompare('{"a": "x"}'), null);
  assert.equal(parseCompare(''), null);
});

test('a trial that passes the guard and fails the exact command uses the full bar', () => {
  const { spec } = parseSpec(fm({ results: 'may-change', compare: { command: 'c' } }));
  const gains = [0.5, 0.45, 0.55, 0.5, 0.6];
  assert.equal(pairedDecision({ spec, best: 15, noise: 1.376, gains, confirm: gains, exact: false }).kept, false);
  assert.equal(pairedDecision({ spec, best: 15, noise: 1.376, gains, confirm: gains, exact: true }).kept, true);
});

test('the answer of the person reads as accept or refuse', () => {
  assert.equal(ACCEPT_CHANGE_KEY, 'optimize-accept-change');
  assert.equal(acceptChangeOf('Accept the changed results'), 'accept');
  assert.equal(acceptChangeOf('Keep the exact changes only'), 'refuse');
  assert.equal(acceptChangeOf('refuse'), 'refuse');
  assert.equal(acceptChangeOf('maybe later'), null);
  // An option label counts as itself, with its case and end punctuation loose.
  assert.equal(acceptChangeOf('keep the exact changes only.'), 'refuse');
  assert.equal(acceptChangeOf('Accept the changed results!'), 'accept');
  // Other text counts by its first word: the word "exact" alone is no refusal.
  assert.equal(acceptChangeOf('Yes, accept them, not only the exact ones'), 'accept');
  assert.equal(acceptChangeOf('No, keep only the exact ones'), 'refuse');
  assert.equal(acceptChangeOf('only the exact ones, I think'), null);
  assert.equal(acceptChangeOf('Keep them all'), null, 'keep alone is not a clear no');
});
