// The decision logic of the rollout watch (scripts/rollout-watch.mjs). No command runs for real:
// the analysis, the rollback and its verification are fakes, and the receipt lives in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  authority, autoAllowed, decide, judge, parseReading, stageConfig, startWatch, triggerId, watchStage,
} from '../../scripts/rollout-watch.mjs';

const T0 = Date.parse('2026-12-05T10:00:00Z');
const at = (ms) => new Date(ms).toISOString();

function planOf({ auto = true, reversible = ['redeploy the prior image'], threshold = { above: 0.05 }, rollbackCmd = 'deploy prior', verifyCmd = 'curl health' } = {}) {
  return {
    'ship-environments': [{ name: 'production', ...(auto ? { 'auto-rollback': 'allowed' } : {}) }, { name: 'staging' }],
    'rollback-cmd': rollbackCmd,
    'rollback-verify-cmd': verifyCmd,
    'rollout-stage-checks': {
      '10%': {
        artifact: 'api:1.4.0', environment: 'production',
        analysis: { cmd: 'analyse', 'window-minutes': 10, 'cadence-seconds': 60, 'freshness-seconds': 300, 'min-observations': 100, threshold },
        'reversible-steps': reversible,
      },
    },
  };
}

/** A clock that moves one cadence per sleep, a receipt in memory, and fake commands. */
function harness({ plan = planOf(), readings, rollbackExit = 0, verifyExit = 0, prior = null } = {}) {
  let now = T0;
  let entry = prior ? structuredClone(prior) : null;
  const ran = [];
  let i = 0;
  const exec = (cmd) => {
    ran.push(cmd);
    if (cmd === 'analyse') {
      const r = readings[Math.min(i, readings.length - 1)];
      i += 1;
      if (r === null) return { status: 1, stdout: '' };
      return { status: 0, stdout: `noise\n${JSON.stringify({ value: r.value, observations: r.obs ?? 500, 'observed-at': at(now - (r.ageS ?? 10) * 1000) })}\n` };
    }
    if (cmd === 'deploy prior') return { status: rollbackExit, stdout: '' };
    if (cmd === 'curl health') return { status: verifyExit, stdout: '' };
    return { status: 127, stdout: '' };
  };
  const record = {
    read: () => entry,
    write: (change) => { entry = entry ?? { stage: '10%' }; change(entry); return true; },
  };
  const run = () => watchStage({ root: '/repo', slug: 'demo', runId: 'R1', stage: '10%', plan, exec, record, sleep: async (ms) => { now += ms; }, clock: () => now, log: () => {} });
  return { run, ran, receipt: () => entry };
}

test('stageConfig: reads the stage, falls back to the plan-wide rollback commands, and names what is missing', () => {
  const { cfg, missing } = stageConfig(planOf(), '10%');
  assert.deepEqual(missing, []);
  assert.equal(cfg.rollbackCmd, 'deploy prior');
  assert.equal(cfg.analysis.minObservations, 100);
  assert.deepEqual(stageConfig(planOf(), '50%').missing, ['rollout-stage-checks.50%']);
  const p = planOf();
  delete p['rollout-stage-checks']['10%'].analysis['freshness-seconds'];
  p['rollout-stage-checks']['10%'].analysis.threshold = {};
  assert.deepEqual(stageConfig(p, '10%').missing, ['analysis.freshness-seconds', 'analysis.threshold.above or .below']);
});

test('authority: rollback only with auto-rollback: allowed, both commands and reversible steps', () => {
  const cfg = (p) => stageConfig(p, '10%').cfg;
  assert.equal(authority(planOf(), cfg(planOf())).mode, 'rollback');
  assert.equal(autoAllowed(planOf({ auto: false }), 'production'), false);
  assert.match(authority(planOf({ auto: false }), cfg(planOf({ auto: false }))).reason, /auto-rollback: allowed/);
  assert.match(authority(planOf({ reversible: [] }), cfg(planOf({ reversible: [] }))).reason, /reversible-steps/);
  assert.match(authority(planOf({ verifyCmd: '' }), cfg(planOf({ verifyCmd: '' }))).reason, /rollback-verify-cmd/);
});

test('parseReading takes the last JSON line with a numeric value', () => {
  assert.deepEqual(parseReading('x\n{"value":0.1,"observations":7,"observed-at":"2026-12-05T10:00:00Z"}\n'), { value: 0.1, observations: 7, observedAt: '2026-12-05T10:00:00Z' });
  assert.equal(parseReading('{"value":"n/a"}\nnot json'), null);
  assert.equal(parseReading(''), null);
});

test('judge: no data, stale data and too few observations are never a breach', () => {
  const { cfg } = stageConfig(planOf(), '10%');
  assert.equal(judge(cfg, null, T0).verdict, 'no-data');
  assert.equal(judge(cfg, { value: 9, observations: 500, observedAt: at(T0 - 600_000) }, T0).verdict, 'stale');
  assert.equal(judge(cfg, { value: 9, observations: 500, observedAt: null }, T0).verdict, 'stale');
  assert.equal(judge(cfg, { value: 9, observations: 50, observedAt: at(T0) }, T0).verdict, 'too-few');
  assert.equal(judge(cfg, { value: 9, observations: 500, observedAt: at(T0) }, T0).verdict, 'breach');
  assert.equal(judge(cfg, { value: 0.01, observations: 500, observedAt: at(T0) }, T0).verdict, 'ok');
  const below = stageConfig(planOf({ threshold: { below: 0.99 } }), '10%').cfg;
  assert.equal(judge(below, { value: 0.95, observations: 500, observedAt: at(T0) }, T0).verdict, 'breach');
});

test('decide: a breach rolls back once, holds without authority, and a window ends in pass or hold', () => {
  const base = { now: T0, endsAt: T0 + 1000 };
  assert.equal(decide({ ...base, verdict: 'breach', mode: 'rollback' }).action, 'rollback');
  assert.equal(decide({ ...base, verdict: 'breach', mode: 'watch-only' }).action, 'hold');
  assert.equal(decide({ ...base, verdict: 'breach', mode: 'rollback', trigger: { id: 'x' } }).action, 'hold');
  assert.equal(decide({ verdict: 'breach', mode: 'rollback', now: T0 + 2000, endsAt: T0 + 1000 }).action, 'hold');
  assert.equal(decide({ ...base, verdict: 'stale', mode: 'rollback' }).action, 'continue');
  const end = { now: T0 + 2000, endsAt: T0 + 1000, mode: 'rollback' };
  assert.equal(decide({ ...end, verdict: 'ok', sufficient: 3 }).action, 'pass');
  assert.equal(decide({ ...end, verdict: 'stale', sufficient: 0 }).action, 'hold');
  assert.equal(decide({ ...end, verdict: 'too-few', sufficient: 4 }).action, 'hold');
});

test('the watch passes a window whose readings hold', async () => {
  const h = harness({ readings: [{ value: 0.01 }] });
  const r = await h.run();
  assert.equal(r.outcome, 'pass');
  assert.ok(!h.ran.includes('deploy prior'));
  assert.equal(h.receipt().outcome, 'pass');
  assert.ok(h.receipt()['reading-count'] >= 10);
  assert.ok(h.receipt().readings.length <= 20);
});

test('a breach with authority records the trigger before the rollback, then verifies', async () => {
  const h = harness({ readings: [{ value: 0.01 }, { value: 0.2 }] });
  const r = await h.run();
  assert.equal(r.outcome, 'rolled-back');
  assert.deepEqual(h.ran.filter((c) => c !== 'analyse'), ['deploy prior', 'curl health']);
  const t = h.receipt().trigger;
  assert.equal(t.id, triggerId('R1', '10%'));
  assert.equal(t.state, 'done');
});

test('a breach without auto-rollback: allowed holds the stage and runs no rollback', async () => {
  const h = harness({ plan: planOf({ auto: false }), readings: [{ value: 0.2 }] });
  const r = await h.run();
  assert.equal(r.outcome, 'hold');
  assert.ok(!h.ran.includes('deploy prior'));
  assert.equal(h.receipt().mode, 'watch-only');
});

test('stale data or too few observations for the whole window holds, never rolls back', async () => {
  for (const reading of [{ value: 0.9, ageS: 3600 }, { value: 0.9, obs: 3 }, null]) {
    const h = harness({ readings: [reading] });
    const r = await h.run();
    assert.equal(r.outcome, 'hold');
    assert.ok(!h.ran.includes('deploy prior'));
  }
});

test('a restart after a trigger does not roll back twice: a cut-off rollback is only verified', async () => {
  const prior = { stage: '10%', 'started-at': at(T0), outcome: 'watching', trigger: { id: triggerId('R1', '10%'), state: 'started' } };
  const h = harness({ readings: [{ value: 0.9 }], prior });
  const r = await h.run();
  assert.equal(r.outcome, 'rolled-back');
  assert.deepEqual(h.ran, ['curl health']);
});

test('a failed verification escalates to the person', async () => {
  const h = harness({ readings: [{ value: 0.9 }], verifyExit: 1 });
  const r = await h.run();
  assert.equal(r.outcome, 'escalated');
  assert.equal(h.receipt().trigger.state, 'verify-failed');
  assert.match(r.reason, /rollback demo R1|\/wf ship demo rollback R1/);
});

test('a failed rollback command escalates and runs no verification', async () => {
  const h = harness({ readings: [{ value: 0.9 }], rollbackExit: 2 });
  const r = await h.run();
  assert.equal(r.outcome, 'escalated');
  assert.ok(!h.ran.includes('curl health'));
});

test('a trigger that cannot be recorded rolls nothing back', async () => {
  let n = 0;
  const plan = planOf();
  const record = { read: () => null, write: () => { n += 1; return n < 3; } };
  const ran = [];
  const r = await watchStage({ root: '/repo', slug: 'demo', runId: 'R1', stage: '10%', plan, record, log: () => {}, sleep: async () => {}, clock: () => T0,
    exec: (c) => { ran.push(c); return { status: 0, stdout: JSON.stringify({ value: 0.9, observations: 500, 'observed-at': at(T0) }) }; } });
  assert.equal(r.outcome, 'hold');
  assert.ok(!ran.includes('deploy prior'));
});

test('startWatch keys the job by ship run and stage and refuses a stage the plan does not describe', () => {
  const started = [];
  const r = startWatch('/no/such/repo', 'demo', 'R1', '50%', { plan: planOf(), start: (...a) => { started.push(a); return {}; } });
  assert.equal(r.ok, false);
  assert.match(r.error, /rollout-stage-checks\.50%/);
  assert.equal(started.length, 0);
});
