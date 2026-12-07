// The whole driver script with a mock `agent`: a stop request holds at every stage the driver
// starts, the slug-wide review writes the missing rows of ## Decision Fidelity that the walk names,
// and the driver writes the end line of each agent that returned through the next agent it starts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const yoloSrc = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'workflows', 'yolo.js'), 'utf8');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const driver = new AsyncFunction('args', 'agent', 'log', 'phase', 'parallel', yoloSrc.replace('export const meta', 'const meta'));

const TODO = { plan: 'todo', implement: 'todo', verify: 'todo', review: 'n-a' };
const DONE = { plan: 'done', implement: 'done', verify: 'done', review: 'n-a' };
const slice = (name, extra = {}) => ({ slice: name, status: 'defined', reverifyReason: 'none', stages: TODO, dependsOn: [], complexity: 'm', ...extra });
const orientResult = (slices) => ({
  ok: true, slug: 'demo', mode: 'slug', reviewScope: 'slug-wide', workflowType: 'feature', fileConvention: 'suffixed',
  runId: '20261207T100000Z-demo', charter: [], priorDeferrals: [],
  branch: { current: 'b', target: 'b', match: true, base: 'main', strategy: 'dedicated', commits: true },
  slices,
});
const PASS = { convergence: 'converged', result: 'pass', deferrals: [], substantiveResidual: false };
let commit = 0;
const sha = () => (0xabc0000 + (commit += 1)).toString(16).padStart(8, '0');
const STOPPED = (stage, sl) => ({ stage, slice: sl, status: 'stopped', stopReason: 'stop after implement: the implement stage ended', artifactPath: '', terminal: {} });

function answerOf(label) {
  const [stage, sl] = String(label).split(':');
  if (stage === 'plan') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: { statusField: 'complete' } };
  if (stage === 'implement') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: { statusField: 'complete' }, headStart: sha(), headEnd: sha() };
  if (stage === 'verify') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: PASS, sliceWriteBack: { ok: true, wrote: ['00-index.md'] } };
  if (label === 'select-rubrics') return { rubrics: [{ rubric: 'correctness', file: 'review/correctness.md', focus: '' }] };
  if (stage === 'scout') return { findings: [] };
  if (label === 'review') return { stage: 'review', status: 'complete', artifactPath: '/repo/07-review.md', terminal: { verdict: 'ship', blockerCount: 0 } };
  if (stage === 'writeback') return { ok: true, wrote: ['00-index.md'] };
  if (stage === 'roster') return { slices: [] };
  if (stage === 'merge') return { ok: true };
  return undefined;
}

async function run(slices, { args = {}, answer = () => undefined, orient = {} } = {}) {
  const calls = [];
  const agent = async (prompt, opts = {}) => {
    const call = { label: opts.label, prompt, n: calls.filter((c) => c.label === opts.label).length + 1 };
    calls.push(call);
    if (opts.label === 'orient') return { ...orientResult(slices), ...orient };
    await new Promise((r) => setImmediate(r));
    const own = answer(call);
    return own !== undefined ? own : answerOf(opts.label);
  };
  const outcome = await driver(
    { projectRoot: '/repo', referenceRoot: '/plugin/skills/wf/reference', slug: 'demo', ...args },
    agent, () => {}, () => {}, async (fns) => Promise.all(fns.map((f) => f())),
  );
  const labels = calls.map((c) => c.label);
  const prompt = (l, n = 1) => (calls.find((c) => c.label === l && c.n === n) || {}).prompt || '';
  return { outcome, calls, labels, prompt, count: (l) => labels.filter((x) => x === l).length };
}

test('the stop-request check is the first clause of a stage prompt', async () => {
  const r = await run([slice('a')]);
  const p = r.prompt('plan:a');
  const at = p.indexOf('STOP-REQUEST CHECK');
  assert.ok(at > 0 && at < p.indexOf('1. Run '), 'the check comes before step 1');
  assert.equal(p.split('STOP-REQUEST CHECK').length, 2, 'once');
});

test('the verify behind checks the stop request; when it stops, nothing is merged and no verify runs at the tip', async () => {
  const r = await run([slice('a'), slice('b')], {
    answer: (c) => (c.label === 'verify:a' ? STOPPED('verify', 'a') : undefined),
  });
  assert.match(r.prompt('verify:a'), /VERIFY BEHIND/);
  assert.match(r.prompt('verify:a'), /STOP-REQUEST CHECK/);
  assert.equal(r.outcome.stoppedAt, 'stop-request', r.outcome.reason);
  assert.equal(r.count('verify:a'), 1, r.labels.join(' '));
  assert.equal(r.count('merge:a'), 0, 'a verify that did no work made no branch');
  assert.equal(r.count('verify:b'), 0);
  assert.equal(r.count('review'), 0);
});

test('a chain that stops on a stop request merges the verify behind and starts no verify at the tip', async () => {
  // The verify behind did not pass, and the plan of the next slice found the stop request.
  const r = await run([slice('a'), slice('b'), slice('c')], {
    args: { planAhead: false },
    answer: (c) => {
      if (c.label === 'verify:a') return { stage: 'verify', slice: 'a', status: 'hard-stop', hardStopReason: 'the person stopped the run', artifactPath: '', terminal: {}, headEnd: null };
      if (c.label === 'implement:b') return STOPPED('implement', 'b');
      return undefined;
    },
  });
  assert.equal(r.outcome.stoppedAt, 'stop-request', r.outcome.reason);
  assert.equal(r.count('merge:a'), 1, 'the side branch is merged');
  assert.equal(r.count('verify:a'), 1, `no verify at the tip: ${r.labels.join(' ')}`);
  assert.doesNotMatch(r.outcome.reason, /ALSO/, 'one stop request is one stop');
});

test('the roster read between slices checks the stop request, and the next slice does not start', async () => {
  const r = await run([slice('a'), slice('b')], {
    args: { verifyBehind: false, planAhead: false },
    answer: (c) => (c.label === 'roster:a' ? { slices: [], stop: true, stopReason: 'stop after verify: the verify stage ended' } : undefined),
  });
  assert.match(r.prompt('roster:a'), /stop-check "\/repo" demo/);
  assert.equal(r.outcome.stoppedAt, 'stop-request', r.outcome.reason);
  assert.match(r.outcome.reason, /stop after verify.*stopped before plan:b/);
  assert.equal(r.count('plan:b'), 0, r.labels.join(' '));
});

test('missing fidelity rows on a cleared HEAD run the ledger review, which names the rows and journals as Fidelity', async () => {
  const done = [slice('a', { stages: DONE, status: 'complete' })];
  const r = await run(done, { args: { fidelityMissing: ['d-1', 'd-2'] }, orient: { slugReview: 'done' } });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.notEqual(r.outcome.slugWide && r.outcome.slugWide.skipped, true, 'the review was not skipped');
  assert.equal(r.count('review'), 1);
  assert.equal(r.count('select-rubrics'), 0, 'no scan of the work packet');
  assert.match(r.prompt('review'), /MISSING FIDELITY ROWS\. .*no row for these carried decisions: d-1, d-2/s);
  assert.match(r.prompt('review'), /--phase "Fidelity"/);
  const skipped = await run(done, { orient: { slugReview: 'done' } });
  assert.equal(skipped.outcome.slugWide.skipped, true, 'with nothing asked, a cleared HEAD is not reviewed again');
});

test('the driver writes the end of each agent that returned through the next agent it starts', async () => {
  const r = await run([slice('a')], { args: { planAhead: false } });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  const after = r.prompt('implement:a');
  assert.match(after, /JOURNAL CATCH-UP/);
  assert.match(after, /line "\/repo" demo --run "[^"]+" --seq "\d+" --event "agent-end" --agent "plan:a" .*--status "complete" --if-missing/);
  // The catch-up comes before the stop-request check of the prompt.
  assert.ok(after.indexOf('JOURNAL CATCH-UP') < after.indexOf('STOP-REQUEST CHECK'));
  // Each end is handed over once.
  const ends = r.calls.filter((c) => /--agent "plan:a" [^`]*--if-missing/.test(c.prompt));
  assert.equal(ends.length, 1);
  assert.doesNotMatch(r.prompt('plan:a'), /JOURNAL CATCH-UP/, 'the first stage agent has no end to write');
});
