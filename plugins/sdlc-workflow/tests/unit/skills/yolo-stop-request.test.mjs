// The stop request. The person says "stop after
// the current verify"; the main session writes .control.json; the agent that starts
// the next stage reads it, does no work, and returns status 'stopped'; the driver
// ends cleanly with stoppedAt 'stop-request' and the resume command as its route.
//
// The functions come from the modules of the driver and run against stub agents.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { scope } from '../../helpers/yolo-scope.mjs';

const wf = (cli) => `\`${cli}\``;

// driveChain with every dispatch stubbed: `answers` maps a stage to the result its
// agent returns. The stubs record each dispatch and the extra options it carried.
// An answer may be a function of the dispatch count of its stage, so a stage can answer
// differently when a route back runs it again. `answered` is the args.answered list of the run.
function chainHarness(answers, answered = [], state = {}) {
  const calls = [];
  const logs = [];
  const writeBacks = [];
  // No implement ran before this chain and no earlier run built a slice, so it runs no plan check.
  const build = (stubs) => {
    const values = {
      projectRoot: '/r', WF_CMD: 'node "/p/scripts/wf.mjs"', wf, codeMoved: 0, PRIOR_BUILD: null, CARRIED_BRANCHES: new Map(), WF_BUGS: [],
      planOlderThanBuild: () => false, planFreshness: async () => ({ fresh: true }),
      // Implement runs through implementSlice, which dispatches runStage with the stop check.
      implementSlice: (slice, idx, entry, answered, selfVerify) => stubs.runStage('implement', slice, idx, { stopCheck: true, answered, selfVerify }),
      ...state,
      ...stubs,
    };
    const { driveChain } = scope(values);
    return (...a) => { scope(values); return driveChain(...a); };
  };
  const count = {};
  const answer = (stage) => {
    count[stage] = (count[stage] || 0) + 1;
    const a = answers[stage];
    const r = typeof a === 'function' ? a(count[stage]) : a;
    return r || { stage, status: 'complete', artifactPath: `x/${stage}.md`, terminal: { statusField: 'complete', convergence: 'converged', result: 'pass', verdict: 'ship', blockerCount: 0 } };
  };
  const driveChain = build({
    slug: 'engine-modules',
    ANSWERED: answered,
    log: (m) => logs.push(m),
    runStage: async (stage, slice, idx, extra = {}) => { calls.push({ stage, extra }); return answer(stage); },
    driveVerify: async (slice, idx, extra = {}) => { calls.push({ stage: 'verify', extra }); return answer('verify'); },
    driveReview: async (slice, idx, extra = {}) => { calls.push({ stage: 'review', extra }); return answer('review'); },
    driveWallProbe: async () => null,
    classifyDecisions: async (r) => r,
    writeBackSliceStatus: async (slice, idx, stages) => { writeBacks.push(stages); return { ok: true, wrote: [] }; },
  });
  return { driveChain, calls, logs, writeBacks };
}

const IDX = { slices: [{ slice: 'auth', stages: {} }], priorDeferrals: [] };
const STOPPED = (stage) => ({ stage, slice: 'auth', status: 'stopped', stopReason: '{"action":"stop","after":"verify"}', artifactPath: '', terminal: {} });

test('a stopped stage agent ends the chain cleanly at stop-request, before the stage runs', async () => {
  const h = chainHarness({ review: STOPPED('review') });
  const chain = await h.driveChain(['plan', 'implement', 'verify', 'review'], 'auth', IDX);
  assert.equal(chain.stopped, true);
  assert.equal(chain.stoppedAt, 'stop-request');
  assert.equal(chain.stopRequest, true);
  assert.match(chain.reason, /stopped before review:auth/);
  assert.deepEqual(chain.ran.map((r) => r.stage), ['plan', 'implement', 'verify'], 'the stopped stage did not run, so it is not in ran');
  assert.deepEqual(h.writeBacks, [], 'an unfinished slice is not written back as complete');
});

test('plan and implement dispatch with the stop check; a chain with no request runs to the end', async () => {
  const h = chainHarness({});
  const chain = await h.driveChain(['plan', 'implement', 'verify', 'review'], 'auth', IDX);
  assert.equal(chain.stopped, false);
  for (const c of h.calls.filter((c) => c.stage === 'plan' || c.stage === 'implement')) {
    assert.equal(c.extra.stopCheck, true, `${c.stage} must read the control file`);
  }
  assert.equal(h.writeBacks.length, 1);
});

test('the stop check carries the stop-check command it is given', () => {
  const clause = scope().stopCheckClause('node "/p/scripts/yolo-watch.mjs" stop-check "/r" s');
  assert.ok(clause.includes('node "/p/scripts/yolo-watch.mjs" stop-check "/r" s'));
});

// A stage with an intent-bearing decision returns it as a question; the chain stops there.
const ASK = (stage) => ({
  stage, slice: 'auth', status: 'questions', artifactPath: '', terminal: {},
  questions: [{ key: 'finding:design-1', question: 'The list uses cards and the board shows rows. Keep the cards?', options: ['keep', 'fix'], recommended: 'fix', why: 'the board is confirmed' }],
});

test('a review that returns questions stops the chain at review with the questions', async () => {
  const h = chainHarness({ review: ASK('review') });
  const chain = await h.driveChain(['plan', 'implement', 'verify', 'review'], 'auth', IDX);
  assert.equal(chain.stopped, true);
  assert.equal(chain.stoppedAt, 'review');
  assert.deepEqual(chain.questions.map((q) => q.key), ['finding:design-1']);
  assert.equal(chain.questions[0].stage, 'review');
  assert.equal(chain.questions[0].slice, 'auth');
  assert.match(chain.reason, /finding:design-1: The list uses cards/);
  assert.match(chain.reason, /\(recommended: fix\)/);
  assert.match(chain.route, /answer the questions, then re-run \/wf yolo engine-modules/);
  assert.deepEqual(h.writeBacks, [], 'the slice does not clear');
});

test('an entry with no key or no question is not a question', async () => {
  const h = chainHarness({ plan: { ...ASK('plan'), questions: [{ key: '', question: 'x' }, { key: 'k', question: '' }] } });
  const chain = await h.driveChain(['plan', 'implement'], 'auth', IDX);
  assert.equal(chain.stopped, true, 'status questions still stops the chain');
  assert.deepEqual(chain.questions, []);
  assert.match(chain.reason, /plan returned status questions without a question/);
});

test('an answer reaches only the stage and slice that asked it', async () => {
  const a = { key: 'finding:design-1', stage: 'review', slice: 'auth', answer: 'fix', by: 'person' };
  const other = { key: 'k2', stage: 'review', slice: 'billing', answer: 'keep' };
  const h = chainHarness({}, [other, a]);
  await h.driveChain(['plan', 'implement', 'verify', 'review'], 'auth', IDX);
  const byStage = Object.fromEntries(h.calls.map((c) => [c.stage, c.extra.answered]));
  assert.equal(byStage.plan, null);
  assert.equal(byStage.implement, null);
  assert.equal(byStage.verify, null);
  assert.equal(byStage.review, a);
});

test('an answered verify that the person accepted passes the gate with its residual items', async () => {
  const failing = { stage: 'verify', slice: 'auth', status: 'complete', artifactPath: 'x/06.md', accepted: true, terminal: { statusField: 'complete', convergence: 'escalate', result: 'fail', substantiveResidual: true, acceptedItems: [{ item: 'AC-3', by: 'person' }] } };
  const h = chainHarness({ verify: failing }, [{ key: 'verify:auth', stage: 'verify', answer: 'accept it' }]);
  const chain = await h.driveChain(['verify'], 'auth', IDX);
  assert.equal(chain.stopped, false);
  const gated = chainHarness({ verify: { ...failing, accepted: false } });
  assert.equal((await gated.driveChain(['verify'], 'auth', IDX)).stopped, true, 'without the acceptance the gate stops it');
});

test('an answered verify that routes back to plan runs plan, implement and verify again with the answer', async () => {
  const a = { key: 'verify:auth', stage: 'verify', slice: 'auth', answer: 'the empty state shows a sign-up link' };
  const done = { slices: [{ slice: 'auth', stages: { plan: 'done', implement: 'done' } }], priorDeferrals: [] };
  const h = chainHarness({ verify: (n) => (n === 1 ? { stage: 'verify', slice: 'auth', status: 'complete', routeBack: 'plan', artifactPath: '', terminal: {} } : null) }, [a]);
  const chain = await h.driveChain(['plan', 'implement', 'verify'], 'auth', done);
  assert.equal(chain.stopped, false);
  assert.deepEqual(h.calls.map((c) => c.stage), ['verify', 'plan', 'implement', 'verify']);
  for (const c of h.calls.slice(1)) {
    assert.equal(c.extra.answered.key, 'verify:auth', `${c.stage} carries the answer`);
    assert.equal(c.extra.answered.routedBack, 'plan', `${c.stage} knows the walk routed back`);
  }
});

test('a route back without an answer is ignored, and a route back that repeats stops the chain', async () => {
  const back = { stage: 'verify', slice: 'auth', status: 'complete', routeBack: 'implement', artifactPath: '', terminal: { statusField: 'complete', convergence: 'converged', result: 'pass' } };
  const loose = chainHarness({ verify: back });
  assert.equal((await loose.driveChain(['implement', 'verify'], 'auth', IDX)).stopped, false);
  assert.deepEqual(loose.calls.map((c) => c.stage), ['implement', 'verify']);
  const loop = chainHarness({ verify: back }, [{ key: 'v', stage: 'verify', answer: 'redo it' }]);
  const chain = await loop.driveChain(['implement', 'verify'], 'auth', IDX);
  assert.equal(chain.stopped, true);
  assert.match(chain.reason, /routed back to implement 3 times on one answer/);
  assert.equal(loop.calls.filter((c) => c.stage === 'verify').length, 3);
});

const NO_PLAN = (stage) => ({ stage, slice: 'auth', status: 'hard-stop', routeBack: 'plan', hardStopReason: 'the plan predates the widened scope', artifactPath: '', terminal: {} });

test('an implement that stops because its plan does not hold gets one new plan in the same run', async () => {
  const h = chainHarness({ implement: (n) => (n === 1 ? NO_PLAN('implement') : null) });
  const chain = await h.driveChain(['plan', 'implement', 'verify'], 'auth', { slices: [{ slice: 'auth', stages: { plan: 'done' } }], priorDeferrals: [] });
  assert.equal(chain.stopped, false, chain.reason);
  assert.deepEqual(h.calls.map((c) => c.stage), ['implement', 'plan', 'implement', 'verify']);
  assert.match(h.calls[1].extra.refresh.reason, /routed back to plan: the plan predates the widened scope/);
  // A second route back stops the run: the same plan is never tried for ever.
  const loop = chainHarness({ implement: NO_PLAN('implement') });
  const stopped = await loop.driveChain(['plan', 'implement', 'verify'], 'auth', IDX);
  assert.equal(stopped.stopped, true);
  assert.equal(stopped.stoppedAt, 'implement');
  assert.match(stopped.reason, /routed back to plan again/);
  assert.deepEqual(loop.calls.map((c) => c.stage), ['plan', 'implement', 'plan', 'implement']);
});

test('a verify that asks for a new plan runs plan and implement again, also in a chain that holds the verify alone', async () => {
  const h = chainHarness({ verify: (n) => (n === 1 ? NO_PLAN('verify') : null) });
  const built = { slices: [{ slice: 'auth', stages: { plan: 'done', implement: 'done' } }], priorDeferrals: [] };
  const chain = await h.driveChain(['verify'], 'auth', built);
  assert.equal(chain.stopped, false, chain.reason);
  assert.equal(chain.replanned, true);
  assert.deepEqual(h.calls.map((c) => c.stage), ['verify', 'plan', 'implement', 'verify']);
  // The new plan of this slice was already used by the chain before it.
  const used = chainHarness({ verify: NO_PLAN('verify') });
  assert.match((await used.driveChain(['verify'], 'auth', built, { replanned: true })).reason, /routed back to plan again/);
  assert.deepEqual(used.calls.map((c) => c.stage), ['verify']);
});

// The slug-wide review with its dispatches stubbed: `reviews` is the list of the review results
// in order.
function slugWideHarness(reviews, { opt = {}, answered = [], state = {} } = {}) {
  const calls = { review: [], stage: [], chain: [], classify: [] };
  const build = (stubs) => {
    const values = { wf, codeMoved: 0, ...state, ...stubs };
    const { slugWideReview } = scope(values);
    return (...a) => { scope(values); return slugWideReview(...a); };
  };
  let n = 0;
  const next = () => { const r = reviews[n]; n += 1; return r === undefined ? CLEAN_REVIEW : r; };
  const fn = build({
    slug: 'demo',
    ANSWERED: answered,
    OPT: opt,
    log: () => {},
    driveReview: async (slice, idx, extra) => { calls.review.push(extra); return next(); },
    runStage: async (stage, slice, idx, extra) => { calls.stage.push({ stage, extra }); return next(); },
    driveChain: async (stages, slice) => { calls.chain.push({ stages, slice }); return { stopped: false, slice, ran: [] }; },
    classifyDecisions: async (r) => { calls.classify.push(r && r.stage); return r; },
  });
  return { slugWideReview: fn, calls };
}
const CLEAN_REVIEW = { stage: 'review', status: 'complete', artifactPath: '', terminal: { verdict: 'ship', blockerCount: 0, couldNotFixBlockers: 0 } };
const ROSTER = { slices: [{ slice: 'auth', stages: {} }, { slice: 'feed', stages: {} }], priorDeferrals: [] };

test('a slug-wide review runs one round: it fixes its findings, returns no stop and no route-back, and stops', async () => {
  const first = { ...CLEAN_REVIEW, artifactPath: 'first' };
  const h = slugWideHarness([first, CLEAN_REVIEW]);
  const out = await h.slugWideReview(ROSTER, []);
  assert.deepEqual([out.ok, out.stopped, out.route, h.calls.chain.length], [true, false, '/wf ship demo', 0]);
  assert.equal(h.calls.review.length, 1, 'no second round over the fix commits');
  assert.equal(out.slugWide.artifactPath, 'first');
});

test('the review stops only on a BLOCKER that it could not fix', async () => {
  const stuck = slugWideHarness([{ ...CLEAN_REVIEW, terminal: { verdict: 'dont-ship', blockerCount: 1, couldNotFixBlockers: 1 } }]);
  const s = await stuck.slugWideReview(ROSTER, []);
  assert.deepEqual([s.ok, s.stopped, s.stoppedAt], [false, true, 'review']);
  assert.match(s.reason, /could not fix 1 BLOCKER finding/);
  // A BLOCKER that waits on runtime evidence is a deferral, not a stop.
  const deferred = slugWideHarness([{ ...CLEAN_REVIEW, terminal: { verdict: 'dont-ship', blockerCount: 1, couldNotFixBlockers: 0 } }]);
  assert.equal((await deferred.slugWideReview(ROSTER, [])).ok, true);
});

test('with findings from the walk, the review fixes the ledger and runs no scan', async () => {
  const h = slugWideHarness([CLEAN_REVIEW, CLEAN_REVIEW], { opt: { reviewFindings: true } });
  const out = await h.slugWideReview(ROSTER, []);
  assert.equal(out.ok, true);
  assert.deepEqual(h.calls.review, [{ ledgerOnly: true, fidelityMissing: [] }], 'one ledger-only review: no scan of the whole packet and no scan of the fix commits');
  assert.deepEqual(h.calls.classify, [], 'driveReview classified the review; the slug-wide walk does not classify it again');
});

// A HEAD that an earlier review cleared: idx.slugReview done, and no slice built in this run.
const CLEARED = { ...ROSTER, slugReview: 'done' };

test('a cleared review is skipped only when the walk asks for nothing', async () => {
  const h = slugWideHarness([]);
  const out = await h.slugWideReview(CLEARED, []);
  assert.deepEqual([out.ok, out.slugWide.skipped, h.calls.review.length], [true, true, 0]);
});

test('missing fidelity rows on a cleared review run the ledger review that writes them', async () => {
  const h = slugWideHarness([CLEAN_REVIEW], { opt: { fidelityMissing: ['d-1', ' d-2 ', 'd-1', ''] } });
  const out = await h.slugWideReview(CLEARED, []);
  assert.equal(out.ok, true);
  assert.equal(out.slugWide.skipped, undefined, 'the review was not skipped');
  assert.deepEqual(h.calls.review, [{ ledgerOnly: true, fidelityMissing: ['d-1', 'd-2'] }]);
});

test('findings from the walk on a cleared review are not skipped either', async () => {
  const h = slugWideHarness([CLEAN_REVIEW], { opt: { reviewFindings: true } });
  await h.slugWideReview(CLEARED, []);
  assert.equal(h.calls.review.length, 1);
});

test('once an agent of the run found a stop request, driveChain starts no further stage', async () => {
  const h = chainHarness({}, [], { STOP_SEEN: { reason: 'stop after implement: the implement stage ended' } });
  const chain = await h.driveChain(['verify'], 'auth', IDX);
  assert.equal(chain.stoppedAt, 'stop-request');
  assert.match(chain.reason, /stop after implement.*stopped before verify:auth/);
  assert.deepEqual(h.calls, [], 'no agent started');
});

test('a stopped stage agent latches the stop for the rest of the run', async () => {
  const { settle } = scope();
  await settle({ status: 'stopped', stopReason: 'stop after the current agent' }, {}, []);
  assert.equal(globalThis.STOP_SEEN.reason, 'stop after the current agent');
  await settle({ status: 'stopped', stopReason: 'a later reason' }, {}, []);
  assert.equal(globalThis.STOP_SEEN.reason, 'stop after the current agent', 'the first reason stays');
});

test('the same stop request at two places is one stop', () => {
  const { bothStops, stopOut } = scope();
  const a = stopOut('stop-request', 'first', {});
  assert.equal(bothStops(a, stopOut('stop-request', 'second', {})), a);
  assert.match(bothStops(a, stopOut('merge', 'conflict', {})).reason, /ALSO, at 'merge'/);
});

test('a slug-wide review does not start after a stop request', async () => {
  const h = slugWideHarness([], { state: { STOP_SEEN: { reason: 'stop after verify: the verify stage ended' } } });
  const out = await h.slugWideReview(ROSTER, []);
  assert.equal(out.stoppedAt, 'stop-request');
  assert.equal(h.calls.review.length, 0);
});

test('an answered verify carries the small-change clause; the review and implement do not', () => {
  const build = () => scope({ referenceRoot: '/plugin/skills/wf/reference', WF_CMD: 'node "/p/scripts/wf.mjs"', projectRoot: '/repo', slug: 'demo', wf });
  const { answeredClause, smallChangeClause } = build();
  const a = { key: 'verify:auth', question: 'Rename the button?', answer: 'Cancel sign-in', by: 'person' };
  assert.ok(answeredClause(a, 'verify', 'auth').includes(smallChangeClause('verify')));
  assert.ok(!answeredClause(a, 'review', null).includes(smallChangeClause('review')));
  assert.ok(!answeredClause(a, 'implement', 'auth').includes(smallChangeClause('implement')), 'implement keeps its own rule');
  assert.equal(answeredClause(null, 'verify', 'auth'), '');
});

// driveReview with every agent stubbed: 'selection' is what the rubric selection returns, and
// 'found' the findings of each scout.
function reviewHarness(selection, found = [], opt = {}) {
  const calls = { agents: [], stages: [], classified: [], batches: [] };
  const build = (stubs) => {
    const values = {
      spawnAgent: stubs.agent, slug: 'demo', projectRoot: '/repo', GIT: 'git -C "/repo"', referenceRoot: '/plugin/skills/wf/reference',
      EOB: 'EOB', SONNET: {}, RUBRIC_SELECTION: {}, FINDINGS_SCHEMA: {}, REFUTE_GROUP: {}, phase: () => {}, heartbeatClause: () => '',
      steer: () => '', stopCheck: () => '', REC: (verb) => 'wf record ' + verb, wf, ...stubs,
    };
    const { driveReview } = scope(values);
    return (...a) => { scope(values); return driveReview(...a); };
  };
  const fn = build({
    log: () => {},
    OPT: opt,
    classifyDecisions: async (r) => { calls.classified.push(r); return { ...r, classified: true }; },
    // Each batch records the labels of the agents that start in it.
    parallel: async (fns) => {
      const before = calls.agents.length;
      const out = Promise.all(fns.map((f) => f()));
      calls.batches.push(calls.agents.slice(before).map((a) => a.label));
      return out;
    },
    agent: async (prompt, opts) => {
      calls.agents.push({ label: opts.label, prompt });
      if (opts.label === 'select-rubrics') return selection;
      if (opts.label.startsWith('scout:')) return { findings: found };
      return { verdicts: [] };
    },
    runStage: async (stage, slice, idx, extra) => { calls.stages.push(extra); return { stage, status: 'complete' }; },
  });
  return { driveReview: fn, calls };
}
const REVIEW_IDX = { branch: { base: 'main' }, slices: [] };

test('the steering scout starts in the same batch as the rubric scouts', async () => {
  const sel = { rubrics: [{ rubric: 'correctness', file: 'review/correctness.md', focus: '' }, { rubric: 'security', file: 'review/security.md', focus: '' }], steeringPresent: true, stopped: false };
  const h = reviewHarness(sel, [{ id: '1', severity: 'MED', file: 'a.js', issue: 'x', scenario: 'an empty list reaches a.js:1' }]);
  await h.driveReview(null, REVIEW_IDX, {});
  assert.deepEqual(h.calls.batches[0], ['scout:correctness', 'scout:security', 'scout:steering']);
  const scan = h.calls.stages[0].scan;
  assert.deepEqual(scan.dimensions, ['correctness', 'security', 'steering']);
  assert.deepEqual(scan.findings.map((f) => f.dimension), ['correctness', 'security', 'steering']);
  const none = reviewHarness({ ...sel, steeringPresent: false });
  await none.driveReview(null, REVIEW_IDX, {});
  assert.deepEqual(none.calls.batches[0], ['scout:correctness', 'scout:security']);
  assert.deepEqual(none.calls.stages[0].scan.dimensions, ['correctness', 'security']);
});

test('refuteGroups chunks the findings of each rubric by REFUTE_GROUP_SIZE', () => {
  const { refuteGroups } = scope();
  const f = (rubric, n) => Array.from({ length: n }, (_, i) => ({ id: `${rubric}${i}`, rubric }));
  const groups = refuteGroups([...f('a', 9), ...f('b', 2), { id: 'x' }]);
  assert.deepEqual(groups.map((g) => g.map((x) => x.id)), [
    ['a0', 'a1', 'a2', 'a3'], ['a4', 'a5', 'a6', 'a7'], ['a8'], ['b0', 'b1'], ['x'],
  ]);
  assert.deepEqual(refuteGroups([]), []);
});

test('every review path gives the decisions of the writer their classes', async () => {
  const sel = { rubrics: [{ rubric: 'correctness', file: 'review/correctness.md', focus: '' }], stopped: false };
  const cases = [
    ['fan-out', reviewHarness(sel), {}],
    ['answered', reviewHarness(sel), { answered: { key: 'k' } }],
    ['ledger only', reviewHarness(sel), { ledgerOnly: true }],
    ['single agent', reviewHarness(sel, [], { reviewFanout: false }), {}],
  ];
  for (const [name, h, extra] of cases) {
    const out = await h.driveReview(null, REVIEW_IDX, extra);
    assert.equal(out.classified, true, `${name}: the result comes back classified`);
    assert.equal(h.calls.classified.length, 1, `${name}: one classification round`);
  }
  const ledger = reviewHarness(sel);
  await ledger.driveReview(null, REVIEW_IDX, { ledgerOnly: true });
  assert.deepEqual([ledger.calls.agents.length, ledger.calls.stages[0].ledgerOnly], [0, true], 'a ledger-only review runs the writer only');
});

test('the slug-wide scan reads the whole packet diff, and an answered review runs no scan', async () => {
  const h = reviewHarness({ rubrics: [{ rubric: 'correctness', file: 'review/correctness.md', focus: '' }], stopped: false });
  await h.driveReview(null, REVIEW_IDX, {});
  assert.match(h.calls.agents.find((a) => a.label === 'scout:correctness').prompt, /git -C "\/repo" diff main\.\.\.HEAD/);
  assert.equal(h.calls.stages.length, 1);
  assert.deepEqual(Object.keys(h.calls.stages[0].scan).sort(), ['affectedFiles', 'cleared', 'coverage', 'dimensions', 'files', 'findings', 'noScenario']);
  const plain = reviewHarness({ rubrics: [], stopped: false });
  await plain.driveReview(null, REVIEW_IDX, { answered: { key: 'k' } });
  assert.equal(plain.calls.agents.length, 0, 'an answer runs the writer only');
});

test('the scouts look only in the work packet, and a finding outside it gets no refuter', async () => {
  const selection = { rubrics: [{ rubric: 'correctness', file: 'review/correctness.md', focus: '' }], affectedFiles: ['/repo/src/a.js', 'src\\b.js'], stopped: false };
  const found = [
    { id: '1', severity: 'HIGH', file: 'src/a.js', line: '3', issue: 'in the packet', scenario: 'a null id reaches src/a.js:3' },
    { id: '2', severity: 'MED', file: '/repo/src/c.js', line: '9', issue: 'old debt elsewhere', scenario: 'src/c.js:9' },
  ];
  const h = reviewHarness(selection, found);
  await h.driveReview(null, REVIEW_IDX, {});
  const select = h.calls.agents.find((a) => a.label === 'select-rubrics');
  assert.ok(select.prompt.includes('git -C "/repo" diff --name-only main...HEAD'));
  assert.ok(h.calls.agents.find((a) => a.label === 'scout:correctness').prompt.includes('["src/a.js","src/b.js"]'));
  const refuters = h.calls.agents.filter((a) => a.label.startsWith('refute:'));
  assert.equal(refuters.length, 2, 'a HIGH finding gets two refuters');
  for (const r of refuters) assert.doesNotMatch(r.prompt, /src\/c\.js/);
  assert.deepEqual(h.calls.stages[0].scan.affectedFiles, ['src/a.js', 'src/b.js']);
  assert.deepEqual(h.calls.stages[0].scan.findings.map((f) => f.file), ['src/a.js']);
});

test('a slug-wide review that returns nothing stops as a transient stop that a re-run retries', async () => {
  const h = slugWideHarness([null]);
  const out = await h.slugWideReview(ROSTER, []);
  assert.deepEqual([out.ok, out.stopped, out.transient, out.route], [false, true, true, '/wf yolo demo']);
});

test('driveChain with forceFrom runs the done stages from that stage, with the carried answer', async () => {
  const done = { slices: [{ slice: 'auth', stages: { plan: 'done', implement: 'done', verify: 'done' } }], priorDeferrals: [] };
  const h = chainHarness({});
  const chain = await h.driveChain(['plan', 'implement', 'verify'], 'auth', done, { forceFrom: 'implement', carried: { key: 'k', answer: 'a' } });
  assert.equal(chain.stopped, false);
  assert.deepEqual(h.calls.map((c) => c.stage), ['implement', 'verify']);
  for (const c of h.calls) assert.deepEqual([c.extra.answered.key, c.extra.answered.routedBack], ['k', 'implement']);
});
