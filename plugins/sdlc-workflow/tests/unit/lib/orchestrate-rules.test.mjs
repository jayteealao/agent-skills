// The rules of an orchestrate run that need no checkout: the lint of an outcome, the judges of a
// measure, the limits of a run, the class of a finding, the verdict "unjudged", the vendor note,
// and the task that the script writes for each role.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  barCheck, budgetBlock, choreTooLarge, decide, failingItems, findingClass, measureJudge, outcomeErrors,
  outcomeWarnings, ranNoTest, standInOnly, steerTouchesBar, unvalidatedBefore, vendorView, verdictView,
} from '../../../lib/orchestrate.mjs';
import { renderTask, templates } from '../../../lib/orchestrate-tasks.mjs';

const measure = (id, proof) => ({ id, says: `${id} holds.`, kind: 'measure', proof, source: 'interview' });

test('an outcome that joins several results is warned about, and keep silences it', () => {
  assert.ok(outcomeWarnings({ id: 'OUT-A-1', says: 'The page opens in Chrome, Firefox and Safari.' }).length);
  assert.ok(outcomeWarnings({ id: 'OUT-A-2', says: 'Every command works.' }).length);
  assert.deepEqual(outcomeWarnings({ id: 'OUT-A-3', says: 'The sign-in screen shows the error.' }), []);
  assert.deepEqual(outcomeWarnings({ id: 'OUT-A-4', says: 'Every command works.', keep: 'one result: the exit code of the whole tool' }), []);
});

test('a measure names its judge: the exit code, a text, or a field with a bar', () => {
  assert.ok(outcomeErrors(measure('OUT-A-001', { command: 'npm test' })).some((e) => /judge/.test(e)));
  assert.deepEqual(outcomeErrors(measure('OUT-A-001', { command: 'npm test', judge: 'exit' })), []);
  assert.deepEqual(outcomeErrors(measure('OUT-A-001', { command: 'npm test', expect: 'ok' })), []);
  assert.deepEqual(outcomeErrors(measure('OUT-A-001', { command: 'bench', field: 'p95', bar: '<= 250' })), []);
  assert.ok(outcomeErrors(measure('OUT-A-001', { command: 'bench', field: 'p95', bar: 'fast' })).length, 'a bar is a comparison with a number');
  assert.equal(measureJudge({ command: 'x', field: 'p95', bar: '<= 1' }), 'bar');
  assert.equal(measureJudge({ command: 'x', expect: 'ok' }), 'expect');
});

test('the bar reads the last value of its field, and no value is no judgement', () => {
  assert.deepEqual(barCheck('p95: 300\np95: 240', 'p95', '<= 250'), { pass: true, value: 240 });
  assert.equal(barCheck('"p95": 260', 'p95', '<= 250').pass, false);
  assert.equal(barCheck('nothing here', 'p95', '<= 250').pass, null);
});

test('a run that matched no test proves nothing, and the failing items are read from the output', () => {
  assert.equal(ranNoTest('No tests found, exiting with code 1'), true);
  assert.equal(ranNoTest('ℹ tests 0\nℹ pass 0'), true);
  assert.equal(ranNoTest('ℹ tests 12\nℹ pass 12'), false);
  const items = failingItems('✖ the sum adds negatives (2ms)\n✔ max\nFAIL src/a.test.js');
  assert.ok(items.length >= 1, JSON.stringify(items));
});

test('unjudged is no round: it leaves the decision where it was', () => {
  assert.equal(decide([{ verdict: 'unjudged' }]).decision, null);
  assert.equal(decide([{ verdict: 'pass' }, { verdict: 'unjudged' }]).decision, 'pass');
  const o = { id: 'OUT-A-001', state: 'open' };
  const v = verdictView(o, [{ outcome: 'OUT-A-001', verdict: 'unjudged', commit: 'c1', why: 'environment: no emulator' }]);
  assert.equal(v.rounds, 0);
  assert.equal(v.unjudged, 1);
});

test('the limits: builder units per outcome since its pass, three times the plan of a milestone, and reviews', () => {
  const contract = { outcomes: [{ id: 'OUT-A-001', kind: 'behaviour' }] };
  const units = Array.from({ length: 6 }, (_, i) => ({ n: i + 1, role: 'builder', serves: ['OUT-A-001'], milestone: 'm1', state: 'done', 'added-at': `2026-11-29T10:0${i}:00Z` }));
  const run = { units, verdicts: [], milestones: [{ key: 'm1', outcomes: ['OUT-A-001'], 'planned-units': 4 }] };
  const b = budgetBlock({ contract, run, unit: { role: 'builder', serves: ['OUT-A-001'], milestone: 'm1' } });
  assert.equal(b.kind, 'outcome');
  assert.equal(b.limit, 6);
  assert.equal(budgetBlock({ contract, run: { ...run, limits: { outcomes: { 'OUT-A-001': 10 } } }, unit: { role: 'builder', serves: ['OUT-A-001'], milestone: 'm1' } }), null, 'the person raised the limit');
  const reviews = { units: [{ n: 1, role: 'code-validator', milestone: 'm1', state: 'done' }, { n: 2, role: 'code-validator', milestone: 'm1', state: 'done' }], verdicts: [], milestones: run.milestones };
  assert.equal(budgetBlock({ contract, run: reviews, unit: { role: 'code-validator', milestone: 'm1' } }).kind, 'reviews');
  assert.equal(budgetBlock({ contract, run: reviews, unit: { role: 'code-validator', milestone: 'm1', end: true } }), null, 'the end review has its own count');
});

test('a later milestone waits for the validation of an earlier one that built', () => {
  const run = { milestones: [{ key: 'm1', outcomes: ['OUT-A-001'] }, { key: 'm2', outcomes: ['OUT-A-002'] }], units: [{ n: 1, role: 'builder', milestone: 'm1', state: 'done', 'ended-at': '2026-11-29T10:00:00Z' }], verdicts: [] };
  assert.equal(unvalidatedBefore(run, 'm2'), 'm1');
  run.verdicts.push({ outcome: 'OUT-A-001', verdict: 'fail', unit: 2, at: '2026-11-29T10:05:00Z' });
  assert.equal(unvalidatedBefore(run, 'm2'), null);
});

test('a finding is a rule break only at MED or higher; one that names an outcome fails it; the rest are known issues', () => {
  assert.equal(findingClass({ rule: true, severity: 'HIGH' }), 'rule-break');
  assert.equal(findingClass({ rule: true, severity: 'LOW' }), 'other');
  assert.equal(findingClass({ severity: 'LOW', outcome: 'OUT-A-001' }), 'outcome-fail');
  assert.equal(findingClass({ severity: 'HIGH' }), 'other');
});

test('a chore is small, and a steer that moves the bar of a measure is the person\'s', () => {
  assert.equal(choreTooLarge({ files: ['a', 'b'], lines: 12 }), null);
  assert.ok(choreTooLarge({ files: ['a', 'b', 'c', 'd'], lines: 12 }));
  assert.ok(choreTooLarge({ files: ['a'], lines: 41 }));
  const contract = { outcomes: [measure('OUT-PERF-001', { command: 'bench', field: 'p95', bar: '<= 250' })] };
  assert.equal(steerTouchesBar(contract, 'OUT-PERF-001 may be <= 400 for now'), 'OUT-PERF-001');
  assert.equal(steerTouchesBar(contract, 'use the cache for OUT-PERF-001'), null);
});

test('the evidence says when every validator came from one vendor, and when a pass was only on a stand-in', () => {
  const units = [
    { role: 'builder', state: 'done', agent: { vendor: 'anthropic' } },
    { role: 'product-validator', state: 'done', agent: { vendor: 'anthropic' } },
  ];
  assert.ok(vendorView(units).note);
  assert.equal(vendorView([...units, { role: 'product-validator', state: 'done', agent: { vendor: 'openai' } }]).note, undefined);
  const o = { id: 'OUT-A-001', state: 'passed' };
  assert.equal(standInOnly(o, [{ outcome: 'OUT-A-001', verdict: 'pass', 'stand-in': true }]), true);
  assert.equal(standInOnly(o, [{ outcome: 'OUT-A-001', verdict: 'pass', 'stand-in': true }, { outcome: 'OUT-A-001', verdict: 'pass' }]), false);
});

test('the task of each role: the script writes the frame, and only a holdout role gets the holdout', () => {
  const tpl = templates();
  for (const role of ['builder', 'chore', 'readiness', 'product-validator', 'code-validator', 'measure-runner', 'investigate', 'study']) assert.ok(tpl[role], `${role} has a template`);
  const ctx = (role) => ({
    skillDir: 'S', root: 'R', slug: 'demo', branch: 'b', resultFile: 'R/result-1.json', checkCommand: 'check-cmd', steers: '', trailer: 'Orchestrate-Unit: 1',
    outcomes: [{ id: 'OUT-A-001', says: 'A holds.', kind: 'behaviour', proof: { surface: 's', evidence: 'e' } }], holdout: 'H/holdout', holdoutSets: { working: 'H/holdout/working', reserve: 'H/holdout/reserve' }, checkout: 'R',
  });
  const builder = renderTask({ n: 1, role: 'builder', title: 'do it', files: ['a.js'], body: 'Make A hold.', serves: ['OUT-A-001'] }, ctx('builder'));
  assert.match(builder, /Make A hold\./);
  assert.match(builder, /a\.js/);
  assert.match(builder, /check-cmd/, 'the task ends with the check of its result');
  assert.doesNotMatch(builder, /H\/holdout/, 'a builder never gets the path of the holdout');
  assert.match(builder, /talk read "R" demo --as builder:1`/, 'each task names its reading points in the talk');
  const validator = renderTask({ n: 2, role: 'product-validator', title: 'v', body: 'Validate A.', serves: ['OUT-A-001'] }, ctx('product-validator'));
  assert.match(validator, /The scenarios: H\/holdout\./);
  assert.match(validator, /unjudged/);
});
