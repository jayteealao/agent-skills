// The slug walk reads the roster again between slices, so an order change (campaign
// slice-order) or a skip made while a slice runs takes effect at the next slice.
// A slice added during the run is driven when nothing of it exists yet, and the issues
// of the talk are investigated and placed at the same boundary.
// The whole script runs with a mock `agent` that answers by label, as in
// yolo-artifact-split.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { rewalk } from '../../../skills/wf/workflows/yolo/roster.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const yoloSrc = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'workflows', 'yolo.js'), 'utf8');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const driver = new AsyncFunction('args', 'agent', 'log', 'phase', 'parallel', yoloSrc.replace('export const meta', 'const meta'));

const PLANNED = { plan: 'done', implement: 'todo', verify: 'todo', review: 'n-a' };
const DONE = { plan: 'done', implement: 'done', verify: 'done', review: 'n-a' };
const slice = (name, stages, extra = {}) => ({ slice: name, status: 'defined', reverifyReason: 'none', stages, dependsOn: [], ...extra });
const orientResult = (slices) => ({
  ok: true, slug: 'demo', mode: 'slug', reviewScope: 'slug-wide', workflowType: 'feature', fileConvention: 'suffixed',
  runId: '20260928T100000Z-demo', charter: [], priorDeferrals: [],
  branch: { current: 'b', target: 'b', match: true, base: 'main', strategy: 'none' },
  slices,
});

function answerOf(label) {
  const [stage, sl] = String(label).split(':');
  if (stage === 'plan') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: { statusField: 'complete' } };
  if (stage === 'implement') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: { statusField: 'complete' } };
  if (stage === 'verify') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: { convergence: 'converged', result: 'pass', deferrals: [], substantiveResidual: false } };
  if (label === 'select-rubrics') return { rubrics: [{ rubric: 'correctness', file: 'review/correctness.md', focus: '' }] };
  if (stage === 'scout') return { findings: [] };
  if (label === 'review') return { stage: 'review', status: 'complete', artifactPath: '/repo/07-review.md', terminal: { verdict: 'ship', blockerCount: 0 } };
  if (stage === 'writeback') return { ok: true, wrote: [] };
  return undefined;
}

async function run(slices, roster, more = () => undefined, branch = null) {
  const calls = [];
  const logs = [];
  const agent = async (prompt, opts = {}) => {
    calls.push({ label: opts.label, prompt });
    if (opts.label === 'orient') return { ...orientResult(slices), ...(branch ? { branch } : {}) };
    if (String(opts.label).startsWith('roster:')) return roster(opts.label, calls);
    return more(opts.label, calls) ?? answerOf(opts.label);
  };
  const outcome = await driver(
    { projectRoot: '/repo', referenceRoot: '/plugin/skills/wf/reference', slug: 'demo' },
    agent, (m) => logs.push(m), () => {}, async (fns) => Promise.all(fns.map((f) => f())),
  );
  const labels = calls.map((c) => c.label);
  return { outcome, calls, labels, logs, implemented: labels.filter((l) => /^implement:/.test(l)).map((l) => l.split(':')[1]) };
}

const row = (slice, dependsOn = [], roster = 'defined') => ({ slice, roster, dependsOn });

test('an order changed during a slice takes effect at the next slice', async () => {
  // orient saw a → b → c; while a ran, slice-order put b after c.
  const r = await run([slice('a', PLANNED), slice('b', PLANNED), slice('c', PLANNED)],
    () => ({ slices: [row('a'), row('b', ['c']), row('c')] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.implemented, ['a', 'c', 'b']);
  assert.ok(r.labels.includes('roster:a'), 'the roster is read after the first slice');
  assert.ok(r.logs.some((m) => /roster changed during 'a': .*'b' now runs after c.*the walk is now c → b/.test(m)), r.logs.join('\n'));
  const prompt = r.calls.find((c) => c.label === 'roster:a').prompt;
  assert.match(prompt, /wf\.mjs" status "\/repo" demo --full --json/);
});

test('a slice skipped during the run is not driven', async () => {
  const r = await run([slice('a', PLANNED), slice('b', PLANNED), slice('c', PLANNED)],
    () => ({ slices: [row('a'), row('b', [], 'skipped'), row('c')] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.implemented, ['a', 'c']);
  assert.ok(r.logs.some((m) => /'b' is now skipped/.test(m)));
});

test('a failed read keeps the order orient saw', async () => {
  const r = await run([slice('a', PLANNED), slice('b', PLANNED), slice('c', PLANNED)], () => undefined);
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.implemented, ['a', 'b', 'c']);
});

test('a slice added during the run is reported once and not driven', async () => {
  const r = await run([slice('a', PLANNED), slice('b', PLANNED), slice('c', PLANNED)],
    () => ({ slices: [row('a'), row('b'), row('c'), row('d')] }));
  assert.deepEqual(r.implemented, ['a', 'b', 'c']);
  assert.equal(r.logs.filter((m) => /added to the roster after this run started: d/.test(m)).length, 1);
  // The review never reads a packet that lacks a slice: the run stops and names it.
  assert.equal(r.outcome.stoppedAt, 'open-slice');
  assert.match(r.outcome.reason, /'d' \(it has stage records that orient did not judge\)/);
  assert.ok(!r.labels.includes('review'), r.labels.join(' '));
});

test('a read with fewer rows than the roster has slices is not used, so the slice it left out is built', async () => {
  const r = await run([slice('a', PLANNED), slice('b', PLANNED), slice('c', PLANNED)],
    () => ({ total: 3, slices: [row('a'), row('c')] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.implemented, ['a', 'b', 'c']);
  assert.ok(r.logs.some((m) => /gave 2 of 3 slices and is not used/.test(m)), r.logs.join('\n'));
});

test('a slice that one read did not list and the last one lists is built before the review', async () => {
  let reads = 0;
  const r = await run([slice('a', PLANNED), slice('b', PLANNED), slice('c', PLANNED)],
    () => (reads++ < 2 ? { slices: [row('a'), row('c')] } : { slices: [row('a'), row('b'), row('c')] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.implemented, ['a', 'c', 'b']);
  assert.ok(r.labels.indexOf('verify:b') < r.labels.indexOf('review'), r.labels.join(' '));
  // A slice that really left the roster holds nothing up.
  const gone = await run([slice('a', PLANNED), slice('b', PLANNED)], () => ({ total: 1, slices: [row('a')] }));
  assert.equal(gone.outcome.ok, true, gone.outcome.reason);
  assert.deepEqual(gone.implemented, ['a']);
  assert.ok(gone.labels.includes('review'));
});

test('no read follows a slice that ran no stage; the last slice is followed by one', async () => {
  const r = await run([slice('a', DONE), slice('b', PLANNED)], () => ({ slices: [row('a'), row('b')] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.labels.filter((l) => /^roster:/.test(l)), ['roster:b'], 'a slice added during the last slice is still seen');
});

const added = (name, extra = {}) => ({ ...row(name, extra.dependsOn || []), fresh: true, uxImpact: 'none', ...extra });

test('a fresh slice added during the run is driven in the same run', async () => {
  const r = await run([slice('a', PLANNED), slice('b', PLANNED)],
    () => ({ slices: [row('a'), row('b'), added('d', { dependsOn: ['a'] })] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.implemented, ['a', 'b', 'd']);
  assert.ok(r.labels.includes('plan:d'), 'its plan is written: nothing of it existed');
  assert.ok(r.logs.some((m) => /slice 'd' was added to the roster during this run — driven/.test(m)), r.logs.join('\n'));
});

test('an added slice with records, or one that waits for the design, is reported and not driven', async () => {
  const r = await run([slice('a', PLANNED), slice('b', PLANNED)],
    () => ({ slices: [row('a'), row('b'), added('d', { uxImpact: 'visual' }), added('e', { fresh: false })] }));
  assert.deepEqual(r.implemented, ['a', 'b']);
  assert.ok(r.logs.some((m) => /d \(its ux-impact is not none and the design is not settled\)/.test(m)), r.logs.join('\n'));
  assert.ok(r.logs.some((m) => /e \(it has stage records that orient did not judge\)/.test(m)));
});

test('an issue is investigated alongside the next slice and placed at the boundary after it', async () => {
  const issue = { id: 'T-1', by: 'implement:a', text: 'the parser drops a field', refs: ['src/p.js:4'], placed: null, refused: [] };
  const r = await run([slice('a', PLANNED), slice('b', PLANNED)],
    (label, calls) => {
      const placed = calls.some((c) => /^place:/.test(c.label));
      return { slices: [row('a'), row('b'), ...(placed ? [added('t1-fix', { dependsOn: ['a'] })] : [])], issues: placed ? [] : [issue] };
    },
    (label) => {
      if (label === 'investigate:T-1') return { ok: true, record: '05i-issue-t1.md' };
      if (/^place:/.test(label)) return { results: [{ id: 'T-1', status: 'placed', rung: 5, target: 't1-fix', action: 'add', why: 'reproduced, no slice covers it' }] };
      return undefined;
    });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  const at = (l) => r.labels.indexOf(l);
  assert.ok(at('investigate:T-1') > at('roster:a') && at('investigate:T-1') < at('place:b'), r.labels.join(', '));
  assert.deepEqual(r.implemented, ['a', 'b', 't1-fix']);
  const place = r.calls.find((c) => c.label === 'place:b').prompt;
  assert.match(place, /issue place "\/repo" demo T-1 --apply --review-open --json/);
  const inv = r.calls.find((c) => c.label === 'investigate:T-1').prompt;
  assert.match(inv, /_issue-investigate\.md/);
  assert.deepEqual(r.outcome.issues.placed, [{ id: 'T-1', rung: 5, target: 't1-fix', action: 'add' }]);
});

test('an issue held for the person does not stop the run', async () => {
  const issue = { id: 'T-2', by: 'verify:a', text: 'a change of the public API', refs: [], placed: null, refused: [] };
  const r = await run([slice('a', PLANNED), slice('b', PLANNED)],
    () => ({ slices: [row('a'), row('b')], issues: [issue] }),
    (label) => label === 'investigate:T-2' ? { ok: true } : /^place:/.test(label) ? { results: [{ id: 'T-2', status: 'ask', why: 'outside the confirmed scope' }] } : undefined);
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.implemented, ['a', 'b']);
  assert.deepEqual(r.outcome.issues.held, ['T-2']);
});

test('a slice whose issues were carried in after its plan gets its plan written again', async () => {
  const r = await run([slice('a', PLANNED), slice('b', PLANNED)],
    () => ({ slices: [row('a'), { ...row('b'), carriedAt: '2026-11-27T10:00:00Z', planAt: '2026-11-27T09:00:00Z' }] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  const plan = r.calls.find((c) => c.label === 'plan:b');
  assert.ok(plan, r.labels.join(', '));
});

test('a slice whose implement routed back to plan gets its plan written again from the notes, then its implement, even after its stops', async () => {
  const r = await run([slice('a', PLANNED, { routeBack: 'plan', routeBackWhy: 'three fix rounds left 17 reds', implementStops: 3 }), slice('b', PLANNED)],
    () => ({ slices: [row('a'), row('b')] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  const iPlan = r.labels.indexOf('plan:a');
  const iImpl = r.labels.indexOf('implement:a');
  assert.ok(iPlan >= 0 && iImpl > iPlan, r.labels.join(', '));
  assert.match(r.calls[iPlan].prompt, /routed back to plan: three fix rounds left 17 reds/);
  assert.ok(r.logs.some((m) => /written again: the slice routed back to plan/.test(m)), r.logs.join('\n'));
  assert.deepEqual(r.implemented, ['a', 'b'], 'the revised plan is a new plan: no split stop on the old stops');
});

test('a verify that routed back to plan in an earlier run gets plan, implement and verify again, though its implement was done', async () => {
  const r = await run([slice('a', { ...DONE, verify: 'todo' }, { routeBack: 'plan', routeBackWhy: 'the mechanism does not reach the goal', reverifyReason: 'deferral-rechallenge' }), slice('b', PLANNED)],
    () => ({ slices: [row('a'), row('b')] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.labels.filter((l) => /^(plan|implement|verify):a$/.test(l)), ['plan:a', 'implement:a', 'verify:a']);
  assert.match(r.calls.find((c) => c.label === 'plan:a').prompt, /routed back to plan: the mechanism does not reach the goal/);
});

test('a verify that ran behind and asks for a new plan gets one, at the tip; its next one stops the run', async () => {
  const shared = { current: 'b', target: 'b', match: true, base: 'main', strategy: 'shared' };
  const noPlan = { stage: 'verify', slice: 'a', status: 'hard-stop', routeBack: 'plan', hardStopReason: 'the mechanism does not reach the goal', artifactPath: 'x', terminal: { result: 'fail', convergence: 'escalated', substantiveResidual: true } };
  const go = (times) => {
    let n = 0;
    return run([slice('a', PLANNED), slice('b', PLANNED)], () => ({ slices: [row('a'), row('b')] }), (label) => {
      if (label === 'verify:a' && n++ < times) return noPlan;
      if (/^implement:/.test(label)) return { ...answerOf(label), headStart: 'aaaaaaa', headEnd: 'bbbbbbb' };
      if (/^merge:/.test(label)) return { ok: true, merged: false, head: 'ccccccc' };
      return undefined;
    }, shared);
  };
  const once = await go(1);
  assert.equal(once.outcome.ok, true, once.outcome.reason);
  assert.ok(once.logs.some((m) => /verify demo a \(behind/.test(m)), once.logs.join('\n'));
  assert.deepEqual(once.labels.filter((l) => /^(plan|implement|verify):a$/.test(l)), ['implement:a', 'verify:a', 'plan:a', 'implement:a', 'verify:a']);
  const twice = await go(9);
  assert.equal(twice.outcome.stopped, true);
  assert.match(twice.outcome.reason, /routed back to plan again/);
});

test('a verify that the status calls accepted is not run again; one whose accept left an item out is', async () => {
  const OPEN = { ...DONE, verify: 'todo' };
  const r = await run([slice('a', OPEN, { reverifyReason: 'new-work', verifyAccepted: true }), slice('b', DONE, { verifyAccepted: false })],
    () => ({ slices: [row('a'), row('b')] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.labels.filter((l) => /^verify:/.test(l)), ['verify:b']);
  assert.match(r.calls[0].prompt, /verifyAccepted, that value decides/);
});

test('a slice that an approved change set moved in is driven in this run, records and all; one it moved out is retired naming the set', async () => {
  const r = await run([slice('a', PLANNED), slice('b', PLANNED), slice('c', PLANNED)],
    () => ({ slices: [row('a'), row('b'), { ...row('c', [], 'dropped'), changedBy: 'change set 2' }, added('m', { fresh: false, dependsOn: ['a'], changedBy: 'change set 2' })] }));
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.implemented, ['a', 'b', 'm'], 'no restart: the moved slice runs, the removed one does not');
  assert.ok(r.logs.some((m) => /slice 'm' was added to the roster during this run by change set 2 — driven in this run/.test(m)), r.logs.join('\n'));
  assert.ok(r.logs.some((m) => /'c' is now dropped by change set 2/.test(m)), r.logs.join('\n'));
  assert.ok(!r.logs.some((m) => /the next \/wf yolo/.test(m)), 'nothing waits for a next run');
});

test('a slice the person added is driven in this run; a change-set slice that started, or waits for the design, is not', async () => {
  const r = await run([slice('a', PLANNED), slice('b', PLANNED)],
    () => ({ slices: [row('a'), row('b'), added('p', { changedBy: 'the person (D-7)' }), added('s', { fresh: false, roster: 'in-progress', changedBy: 'change set 1' }), added('v', { fresh: false, uxImpact: 'visual', changedBy: 'change set 1' })] }));
  assert.equal(r.outcome.stoppedAt, 'open-slice', 'the review waits for the slices that this run could not build');
  assert.match(r.outcome.reason, /2 slices are still open.*'s'.*'v'/);
  assert.deepEqual(r.implemented, ['a', 'b', 'p']);
  assert.ok(r.logs.some((m) => /slice 'p' was added .* by the person \(D-7\)/.test(m)), r.logs.join('\n'));
  assert.ok(r.logs.some((m) => /s \(it has stage records that orient did not judge\)/.test(m) && /v \(its ux-impact is not none/.test(m)), r.logs.join('\n'));
});

test('rewalk: a slice the roster no longer lists is retired', () => {
  const left = [{ slice: 'b', status: 'defined', dependsOn: [] }, { slice: 'c', status: 'defined', dependsOn: [] }];
  const r = rewalk(left, { slices: [row('a'), row('c')] }, new Set(['a', 'b', 'c']));
  assert.deepEqual(r.list.map((s) => [s.slice, s.status]), [['c', 'defined'], ['b', 'dropped']], 'an unlisted slice sorts last');
  assert.ok(r.changes.includes("'b' left the roster"));
  assert.deepEqual(rewalk(left, { slices: [] }, new Set()).list, left, 'an empty read keeps the walk');
});
