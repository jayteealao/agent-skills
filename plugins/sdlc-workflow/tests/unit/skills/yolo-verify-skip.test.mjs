// Verify does not run again when nothing changed. A verify that a route back forced, after an
// implement that made no commit, keeps the clean result of the slice. A clean verify whose
// deferrals carry no probe receipt gets the short wall probe, not a second full verify.
//
// The functions come from the modules of the driver and run against stub agents.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { scope } from '../../helpers/yolo-scope.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const wf = (cli) => `\`${cli}\``;

const CLEAN = (stage) => ({ stage, status: 'complete', artifactPath: `x/${stage}.md`, terminal: { statusField: 'complete', convergence: 'converged', result: 'pass' } });

// driveChain with every dispatch stubbed. `heads` is [headStart, headEnd] that the implement
// agent returns: equal ids mean the implement made no commit.
function chainHarness(heads, { selfVerifyResult = CLEAN('verify') } = {}) {
  const calls = [];
  const verifyArgs = [];
  const logs = [];
  // No earlier run built a slice.
  const build = (stubs) => {
    const values = {
      projectRoot: '/r', WF_CMD: 'node "/p/scripts/wf.mjs"', wf, codeMoved: 0, PRIOR_BUILD: null, CARRIED_BRANCHES: new Map(), WF_BUGS: [],
      planOlderThanBuild: () => false, planFreshness: async () => ({ fresh: true }),
      implementSlice: (slice, idx, entry, answered, selfVerify) => stubs.runStage('implement', slice, idx, { stopCheck: true, answered, selfVerify }),
      ...stubs,
    };
    const { driveChain } = scope(values);
    return (...a) => { scope(values); return driveChain(...a); };
  };
  const [headStart, headEnd = headStart] = heads;
  const driveChain = build({
    slug: 'demo',
    ANSWERED: [],
    log: (m) => logs.push(m),
    runStage: async (stage, slice, idx, extra = {}) => {
      calls.push(extra.selfVerify ? `${stage}+verify` : stage);
      const res = stage === 'implement' ? { ...CLEAN(stage), headStart, headEnd } : CLEAN(stage);
      return extra.selfVerify && selfVerifyResult ? { ...res, verify: selfVerifyResult } : res;
    },
    driveVerify: async (slice, idx, extra) => { verifyArgs.push(extra); calls.push(extra.first ? 'verify-from-implement' : 'verify'); return CLEAN('verify'); },
    driveReview: async () => { calls.push('review'); return CLEAN('review'); },
    driveWallProbe: async () => null,
    classifyDecisions: async (r) => r,
    writeBackSliceStatus: async () => ({ ok: true, wrote: ['00-index.md'] }),
  });
  return { driveChain, calls, logs, verifyArgs };
}

const DONE = { slices: [{ slice: 'auth', stages: { plan: 'done', implement: 'done', verify: 'done' } }], priorDeferrals: [] };

test('a route back whose implement makes no commit skips the verify of a clean slice', async () => {
  const h = chainHarness(['abc1234', 'abc1234']);
  const chain = await h.driveChain(['plan', 'implement', 'verify'], 'auth', DONE, { forceFrom: 'plan', carried: { key: 'k', answer: 'a' } });
  assert.equal(chain.stopped, false);
  assert.deepEqual(h.calls, ['plan', 'implement']);
  const skipped = chain.ran.find((r) => r.stage === 'verify');
  assert.deepEqual([skipped.skipped, skipped.accepted], [true, true]);
  assert.match(skipped.decisions[0].decision, /the answer k is carried as accepted/);
  assert.ok(h.logs.includes('skip verify:auth (no code change since the clean verify at abc1234)'));
});

test('a route back whose implement commits runs verify', async () => {
  const h = chainHarness(['abc1234', 'def5678']);
  await h.driveChain(['plan', 'implement', 'verify'], 'auth', DONE, { forceFrom: 'plan', carried: { key: 'k', answer: 'a' } });
  assert.deepEqual(h.calls, ['plan', 'implement', 'verify']);
});

test('a route back to verify itself always runs verify', async () => {
  const h = chainHarness(['abc1234']);
  await h.driveChain(['plan', 'implement', 'verify'], 'auth', DONE, { forceFrom: 'verify', carried: { key: 'k', answer: 'a' } });
  assert.deepEqual(h.calls, ['verify']);
});

test('an implement that returns no HEAD ids runs verify after a route back', async () => {
  const h = chainHarness([undefined]);
  await h.driveChain(['plan', 'implement', 'verify'], 'auth', DONE, { forceFrom: 'plan', carried: { key: 'k', answer: 'a' } });
  assert.deepEqual(h.calls, ['plan', 'implement', 'verify']);
});

test('the implement clause carries the HEAD read and the step commands of the slice', () => {
  const { implementStepsClause: clause } = scope({ WF_CMD: 'node "/p/wf.mjs"', projectRoot: '/r', slug: 'demo', GIT: 'git -C "/r"', wf });
  const plain = clause('auth', false);
  for (const cmd of ['git -C "/r" rev-parse HEAD', 'node "/p/wf.mjs" step where "/r" demo auth', 'node "/p/wf.mjs" step complete "/r" demo auth --sha HEAD']) {
    assert.ok(plain.includes(cmd), cmd);
  }
  assert.ok(!plain.includes('step retry'), 'no retry without the split answer');
  assert.ok(clause('auth', true).includes('node "/p/wf.mjs" step retry "/r" demo auth'));
});

test('a slice that never verified clean runs verify after a route back with no commit', async () => {
  const notClean = { slices: [{ slice: 'auth', stages: { plan: 'done', implement: 'done' } }], priorDeferrals: [] };
  const h = chainHarness(['abc1234', 'abc1234']);
  await h.driveChain(['plan', 'implement', 'verify'], 'auth', notClean, { forceFrom: 'plan', carried: { key: 'k', answer: 'a' } });
  assert.deepEqual(h.calls, ['plan', 'implement', 'verify']);
});

// driveVerify with the verify stage and the wall probe stubbed.
function verifyHarness(rounds, wall) {
  const calls = { verify: 0, wall: [] };
  const build = (stubs) => {
    const values = { wf, ...stubs };
    const { driveVerify } = scope(values);
    return (...a) => { scope(values); return driveVerify(...a); };
  };
  const driveVerify = build({
    log: () => {},
    runStage: async () => { const r = rounds[Math.min(calls.verify, rounds.length - 1)]; calls.verify += 1; return r; },
    driveWallProbe: async (slice, idx, fresh) => { calls.wall.push(fresh); return wall; },
  });
  return { driveVerify, calls };
}

const PARTIAL = { stage: 'verify', status: 'complete', artifactPath: 'v.md', terminal: { convergence: 'converged', result: 'partial', substantiveResidual: false, deferrals: [{ ac: 'AC2', reason: 'no emulator' }] } };

test('a clean verify with a probe gap calls the wall probe, not a second verify', async () => {
  const h = verifyHarness([PARTIAL], { walls: [{ ac: 'AC2', stands: true, probe: 'adb devices → none' }] });
  const res = await h.driveVerify('auth', { priorDeferrals: [] });
  assert.equal(h.calls.verify, 1);
  assert.deepEqual(h.calls.wall, [[{ ac: 'AC2', reason: 'no emulator' }]]);
  assert.equal(res.terminal.deferrals[0].probe, 'adb devices → none');
  assert.equal(res.status, 'complete');
});

test('a wall that fell runs the full verify again, and a second gap still stops', async () => {
  const fell = verifyHarness([PARTIAL, CLEAN('verify')], { walls: [{ ac: 'AC2', stands: false }] });
  const ok = await fell.driveVerify('auth', { priorDeferrals: [] });
  assert.deepEqual([fell.calls.verify, ok.terminal.result], [2, 'pass']);
  const stuck = verifyHarness([PARTIAL, PARTIAL], null);
  const stop = await stuck.driveVerify('auth', { priorDeferrals: [] });
  assert.equal(stop.status, 'hard-stop');
  assert.match(stop.hardStopReason, /still carry no capability-probe receipt after a corrective re-run/);
});

test('the frontmatter schema declares verified-head as a string', () => {
  const schema = JSON.parse(readFileSync(path.join(pluginRoot, 'schemas', 'frontmatter.schema.json'), 'utf8'));
  const found = [];
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.properties?.['verified-head']) found.push(node.properties['verified-head'].type);
    for (const v of Object.values(node)) visit(v);
  };
  visit(schema);
  assert.ok(found.includes('string'), 'verified-head is a string field');
});

const NEW = (complexity) => ({ slices: [{ slice: 'auth', complexity, stages: { plan: 'todo', implement: 'todo', verify: 'todo' } }], priorDeferrals: [] });

test('an xs or s slice verifies in its implement agent: no verify agent runs', async () => {
  for (const size of ['xs', 's']) {
    const h = chainHarness(['abc1234']);
    const chain = await h.driveChain(['plan', 'implement', 'verify'], 'auth', NEW(size));
    assert.equal(chain.stopped, false);
    assert.deepEqual(h.calls, ['plan', 'implement+verify', 'verify-from-implement']);
    assert.deepEqual(h.verifyArgs[0].first, CLEAN('verify'));
    assert.ok(h.logs.some(l => l.includes('ran in the implement agent')));
  }
});

test('an m slice, or a slice without a complexity, keeps its verify agent', async () => {
  for (const size of ['m', 'l', undefined]) {
    const h = chainHarness(['abc1234']);
    await h.driveChain(['plan', 'implement', 'verify'], 'auth', NEW(size));
    assert.deepEqual(h.calls, ['plan', 'implement', 'verify']);
  }
});

test('an xs implement that returns no verify gets a verify agent', async () => {
  const h = chainHarness(['abc1234'], { selfVerifyResult: null });
  await h.driveChain(['plan', 'implement', 'verify'], 'auth', NEW('xs'));
  assert.deepEqual(h.calls, ['plan', 'implement+verify', 'verify']);
  assert.ok(h.logs.some(l => l.includes('returned no verify')));
});

test('driveVerify: a self-verify that did not converge stops without a verify agent', async () => {
  const runs = [];
  const build = (stubs) => {
    const { driveVerify } = scope({ wf, ...stubs });
    return driveVerify;
  };
  const driveVerify = build({
    runStage: async (...a) => { runs.push(a); return CLEAN('verify'); },
    log: () => {}, driveWallProbe: async () => null,
  });
  const failed = { status: 'complete', terminal: { convergence: 'escalated', result: 'fail', substantiveResidual: true } };
  const r = await driveVerify('auth', { priorDeferrals: [] }, { first: failed });
  assert.equal(r.status, 'hard-stop');
  assert.match(r.hardStopReason, /implement agent of 'auth' did not converge/);
  assert.equal(runs.length, 0);
  const ok = await driveVerify('auth', { priorDeferrals: [] }, { first: CLEAN('verify') });
  assert.equal(ok.status, 'complete');
  assert.equal(runs.length, 0);
});

// The person's accept is one shape: terminal.acceptedItems with by 'person', the same list that
// a live decision or a delegate accept fills, so the hand-back names the accepted items.
const PERSON_ACCEPT = { stage: 'verify', slice: 'auth', status: 'complete', artifactPath: 'v.md', terminal: { convergence: 'escalated', result: 'fail', substantiveResidual: true, acceptedItems: [{ item: 'AC-3 loads under 2 s', by: 'person' }] } };

test('an answered verify that lists items with by person passes on the answer, and the hand-back names them', async () => {
  const h = verifyHarness([PERSON_ACCEPT], null);
  const res = await h.driveVerify('auth', { priorDeferrals: [] }, { answered: { key: 'verify:auth', answer: 'accept it', by: 'person' } });
  assert.equal(res.accepted, true);
  assert.equal(h.calls.verify, 1, 'no fix round after the accept');
  const { acceptedResiduals } = scope();
  assert.deepEqual(acceptedResiduals({ ran: [res] }), [{ slice: 'auth', item: 'AC-3 loads under 2 s', by: 'person' }]);
});

test('without an answer, items with by person do not accept a failing verify', async () => {
  const h = verifyHarness([PERSON_ACCEPT, PERSON_ACCEPT], null);
  const res = await h.driveVerify('auth', { priorDeferrals: [] });
  assert.equal(res.accepted, undefined);
  assert.equal(res.status, 'hard-stop');
});

// The verify rounds of a slice: 2, then one more verify that fixes its reds, at most 3 in all.
const FAIL_VERIFY = (rounds) => ({ stage: 'verify', status: 'hard-stop', artifactPath: 'v.md', hardStopReason: 'AC-3 still fails', verifyRounds: rounds, terminal: { convergence: 'escalated', result: 'fail', substantiveResidual: true } });

function roundsHarness(results) {
  const asked = [];
  const values = {
    projectRoot: '/r', WF_CMD: 'node "/p/scripts/wf.mjs"', wf, codeMoved: 0, PRIOR_BUILD: null, CARRIED_BRANCHES: new Map(), WF_BUGS: [],
    slug: 'demo', ANSWERED: [], log: () => {},
    planOlderThanBuild: () => false, planFreshness: async () => ({ fresh: true }),
    driveVerify: async (slice, idx, extra) => { asked.push(extra.maxRounds); return results[Math.min(asked.length - 1, results.length - 1)]; },
    classifyDecisions: async (r) => r,
    writeBackSliceStatus: async () => ({ ok: true, wrote: ['00-index.md'] }),
  };
  const { driveChain } = scope(values);
  return { asked, driveChain: (...a) => { scope(values); return driveChain(...a); } };
}
const TODO = { slices: [{ slice: 'auth', stages: { plan: 'done', implement: 'done' } }], priorDeferrals: [] };

test('the verify rounds of a slice are capped at 3: the verify that runs once more gets the round that is left', async () => {
  const { VERIFY_ROUND_CAP, verifyRoundsLeft } = scope({});
  assert.equal(VERIFY_ROUND_CAP, 3);
  assert.deepEqual([0, 1, 2, 3, 4].map(verifyRoundsLeft), [3, 2, 1, 0, 0]);
  const h = roundsHarness([FAIL_VERIFY(2), FAIL_VERIFY(1)]);
  const chain = await h.driveChain(['verify'], 'auth', TODO);
  assert.deepEqual(h.asked, [2, 1]);
  assert.equal(chain.stopped, true);
});

test('a slice that used its 3 verify rounds gets no verify that runs once more', async () => {
  // A verify behind that did not pass, then 2 rounds at the tip: 3 rounds, and the run stops.
  const h = roundsHarness([FAIL_VERIFY(2)]);
  const chain = await h.driveChain(['verify'], 'auth', TODO, { verifyRoundsBefore: 1 });
  assert.deepEqual(h.asked, [2]);
  assert.equal(chain.stopped, true);
});

test('a verify given one round runs one agent and reports it', async () => {
  const one = verifyHarness([FAIL_VERIFY(undefined)], null);
  const res = await one.driveVerify('auth', { priorDeferrals: [] }, { maxRounds: 1 });
  assert.equal(one.calls.verify, 1);
  assert.equal(res.verifyRounds, 1);
  assert.equal(res.status, 'hard-stop');
  const two = verifyHarness([FAIL_VERIFY(undefined)], null);
  assert.equal((await two.driveVerify('auth', { priorDeferrals: [] })).verifyRounds, 2);
});

test('a verify on the last round of the cap, clean but for a probe receipt, still gets its corrective re-run', async () => {
  const fixed = verifyHarness([PARTIAL, CLEAN('verify')], null);
  const ok = await fixed.driveVerify('auth', { priorDeferrals: [] }, { maxRounds: 1 });
  assert.deepEqual([fixed.calls.verify, ok.status, ok.verifyRounds], [2, 'complete', 2]);
  const stuck = verifyHarness([PARTIAL, PARTIAL], null);
  const stop = await stuck.driveVerify('auth', { priorDeferrals: [] }, { maxRounds: 1 });
  assert.equal(stuck.calls.verify, 2, 'the stop follows a corrective re-run that ran');
  assert.match(stop.hardStopReason, /after a corrective re-run/);
});

test('the last verify round of a slice is marked, so a delegate run accepts there', async () => {
  const marks = async (maxRounds) => {
    const seen = [];
    const { driveVerify } = scope({ wf, log: () => {}, driveWallProbe: async () => null,
      runStage: async (stage, slice, idx, extra) => { seen.push(extra.lastRound); return FAIL_VERIFY(undefined); } });
    await driveVerify('auth', { priorDeferrals: [] }, { maxRounds });
    return seen;
  };
  assert.deepEqual(await marks(1), [true]);
  assert.deepEqual(await marks(2), [false, true]);
  const { lastVerifyRound } = scope({});
  assert.equal(lastVerifyRound({ round: 1, lastRound: false }), false, 'a first round with a round left does not accept');
  assert.equal(lastVerifyRound({ round: 1, lastRound: true }), true, 'the only round left accepts');
  assert.equal(lastVerifyRound({ round: 2 }), true);
  const stages = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'workflows', 'yolo', 'stages.mjs'), 'utf8');
  assert.ok(stages.includes('DELEGATE && lastVerifyRound(extra) ? delegateAcceptClause('));
});

test('a ledger-only review scans only its own fix commits, in the second pass', () => {
  const stages = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'workflows', 'yolo', 'stages.mjs'), 'utf8');
  assert.ok(stages.includes('scan nothing but the second pass over your own fix commits'));
  assert.ok(!stages.includes('review/_stage.md: scan nothing. Start'));
});

test('every verify behind that ran counts toward the cap of the slice, passed or not', () => {
  const main = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'workflows', 'yolo', 'main.js'), 'utf8');
  assert.ok(main.includes('const used = raw ? p.rounds : p.rounds - 1'));
  assert.ok(main.includes('...(used > 0 ? { verifyRoundsBefore: used } : {})'));
  assert.ok(!main.includes('raw && !passed ? { verifyRoundsBefore'));
});

test('each verify agent is told its round of the slice, out of the cap: the verify that runs once more is round 3 of 3', async () => {
  const extras = [];
  const values = { wf, log: () => {}, driveWallProbe: async () => null,
    runStage: async (stage, slice, idx, extra) => { extras.push(extra); return FAIL_VERIFY(undefined); } };
  const { driveVerify } = scope(values);
  await driveVerify('auth', { priorDeferrals: [] }, { maxRounds: 2 });
  assert.deepEqual(extras.map((e) => [e.round, e.sliceRound, e.roundsOf]), [[1, 1, 3], [2, 2, 3]]);
  extras.length = 0;
  await driveVerify('auth', { priorDeferrals: [] }, { maxRounds: 1, roundsBefore: 2 });
  assert.deepEqual(extras.map((e) => [e.round, e.sliceRound, e.roundsOf]), [[1, 3, 3]]);
});
