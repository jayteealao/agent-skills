// The time of a check is known before it starts: the expected time against the limit of the
// budget, the standing answer of check-budget, and the warning of step complete for a step done
// with no change whose planned files stayed untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { budgetLine, budgetPolicy, expectedLine, expectedRun, overrunVerdict, readBudget, readProfile, runLimit, setBudget } from '../../lib/test-profile.mjs';
import { untouchedNoChangeLine, untouchedNoChangeSteps } from '../../lib/fidelity.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = (...a) => spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), ...a], { encoding: 'utf8' });

function project(cfg) {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-budget-gate-'));
  mkdirSync(path.join(root, '.ai'), { recursive: true });
  writeFileSync(path.join(root, '.ai', 'sdlc-config.json'), `${JSON.stringify(cfg, null, 2)}\n`);
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('runLimit: slice in a slice stage, end (else long) at the packet end, long elsewhere, none with no budget', () => {
  const p = { budget: { slice: 120, long: 3600, end: 1800 } };
  assert.deepEqual(runLimit(p, { stage: 'implement' }), { seconds: 120, from: 'budget.slice' });
  assert.deepEqual(runLimit(p, { stage: 'review' }), { seconds: 1800, from: 'budget.end' });
  assert.deepEqual(runLimit(p, { suite: 'full' }), { seconds: 1800, from: 'budget.end' });
  assert.deepEqual(runLimit({ budget: { slice: 120, long: 3600 } }, { stage: 'review' }), { seconds: 3600, from: 'budget.long' });
  assert.deepEqual(runLimit(p, { suite: 'fast' }), { seconds: 3600, from: 'budget.long' });
  assert.equal(runLimit({}, { stage: 'implement' }), null, 'the time box is never a limit that refuses');
  assert.equal(runLimit({ budget: { slice: null, long: null } }, { stage: 'verify' }), null);
});

test('expectedRun and expectedLine: the measured time, else the estimate, against the limit', () => {
  const p = { fast: { command: 'x', estimateSeconds: 90, measuredSeconds: 200 }, full: { command: 'y' }, budget: { slice: 120, long: 600 } };
  const e = expectedRun(p, 'fast', { stage: 'implement' });
  assert.deepEqual(e, { suite: 'fast', seconds: 200, source: 'measured', limit: { seconds: 120, from: 'budget.slice' }, over: true });
  assert.equal(expectedLine(e), 'fast: expected 200s (measured); the limit is 120s (budget.slice): over the limit');
  const none = expectedRun(p, 'full', { stage: 'review' });
  assert.equal(none.over, false, 'an unknown time is never over');
  assert.match(expectedLine(none), /expected time not known/);
});

test('budgetPolicy and overrunVerdict: a run over its limit starts with a reason or a go-on answer', () => {
  assert.equal(budgetPolicy('Go on'), 'go-on');
  assert.equal(budgetPolicy('Stop and ask me'), 'ask');
  assert.equal(budgetPolicy("Don't go on"), 'ask');
  assert.equal(budgetPolicy(null), 'ask');
  const over = { suite: 'full', seconds: 900, source: 'estimate', limit: { seconds: 600, from: 'budget.long' }, over: true };
  assert.equal(overrunVerdict(over).allow, false);
  assert.match(overrunVerdict(over).message, /No standing answer of check-budget/);
  assert.match(overrunVerdict(over, { standingAnswer: 'stop and ask' }).message, /\("stop and ask"\) stops/);
  assert.equal(overrunVerdict(over, { standingAnswer: 'go on' }).allow, true);
  assert.equal(overrunVerdict(over, { reason: 'the packet end' }).allow, true);
  assert.equal(overrunVerdict({ ...over, over: false }).allow, true);
});

test('setBudget: end is optional, none removes it, and the budget line names it', () => {
  const f = project({});
  try {
    setBudget(f.root, { preset: 'fast-loop' });
    assert.equal(readBudget(readProfile(f.root)).end, undefined);
    assert.equal(setBudget(f.root, { end: '1800' }).end, 1800);
    assert.equal(setBudget(f.root, {}).preset, 'fast-loop', 'end does not drop the preset label');
    assert.match(budgetLine(readProfile(f.root)), /a packet-end run up to 1800s/);
    assert.equal(setBudget(f.root, { end: 'none' }).end, undefined);
  } finally { f.done(); }
});

test('profile run refuses a suite over its limit before it starts; a reason or a go-on answer lets it run', () => {
  const cfg = { testProfile: { fast: { command: 'node -e ""', estimateSeconds: 300 }, budget: { slice: 60, long: 120, machines: [] } } };
  const f = project(cfg);
  try {
    const refused = wf('profile', 'run', f.root, 'fast');
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /fast: expected 300s \(estimated\); the limit is 120s \(budget\.long\): over the limit/);
    assert.match(refused.stderr, /No standing answer of check-budget/);
    assert.match(refused.stderr, /--reason/);

    const why = wf('profile', 'run', f.root, 'fast', '--reason', 'the packet end', '--json');
    assert.equal(why.status, 0, why.stderr);
    const out = JSON.parse(why.stdout);
    assert.match(out.expected, /fast: expected 300s .*it runs for the reason given: the packet end/);
    assert.equal(out.expectedSeconds, 300);

    const g = project({ ...cfg, standing: { rules: { 'check-budget': { answer: 'Go on', question: 'q', by: 'person', at: '2026-12-05T00:00:00Z' } } } });
    try {
      const go = wf('profile', 'run', g.root, 'fast');
      assert.equal(go.status, 0, go.stderr);
      assert.match(go.stderr, /by the standing answer of check-budget/);
    } finally { g.done(); }
  } finally { f.done(); }
});

test('untouchedNoChangeSteps: a no-change step whose planned files no commit touched', () => {
  const e = {
    base: 'abc',
    files: { untouched: ['b.js', 'c.js'] },
    steps: [
      { n: 1, title: 'Route', state: 'done', files: ['a.js'] },
      { n: 2, title: 'Store', state: 'done, no change', files: ['b.js', 'a.js'] },
      { n: 3, title: 'Docs', state: 'done, no change', files: [] },
      { n: 4, title: 'Read', state: 'done, no change', files: ['a.js'] },
    ],
  };
  assert.deepEqual(untouchedNoChangeSteps(e), [{ n: 2, title: 'Store', files: ['b.js'] }]);
  assert.match(untouchedNoChangeLine(untouchedNoChangeSteps(e)), /step 2 \(b\.js\)/);
  assert.deepEqual(untouchedNoChangeSteps({ ...e, base: null }), [], 'no base: nothing is known');
  assert.equal(untouchedNoChangeLine([]), null);
});

test('step complete warns when a no-change step left its planned files untouched', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-untouched-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' }).trim();
  const step = (...a) => wf('step', a[0], root, 'demo', 'api', ...a.slice(1));
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, '04-plan-api.md'), '---\ntype: plan\n---\n# Plan: api\n\n## Step-by-Step Plan\n\n1. **Route** — files: `a.js`.\n2. **Store** — files: `b.js`.\n');
    git('init', '-q');
    git('config', 'user.email', 't@t');
    git('config', 'user.name', 't');
    writeFileSync(path.join(root, 'a.js'), '1\n');
    writeFileSync(path.join(root, 'b.js'), '1\n');
    git('add', 'a.js', 'b.js');
    git('commit', '-qm', 'one');
    assert.equal(step('start', '1').status, 0);
    writeFileSync(path.join(root, 'a.js'), '2\n');
    git('commit', '-qam', 'step 1');
    assert.equal(step('done', '1', '--sha', 'HEAD').status, 0);
    assert.equal(step('start', '2').status, 0);
    assert.equal(step('done', '2', '--no-change').status, 0);
    const c = step('complete');
    assert.equal(c.status, 0, c.stderr);
    assert.match(c.stdout, /^warning: done with no change, and no commit of the slice touched the files that the plan names for it: step 2 \(b\.js\)/m);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
