// The verify of a slice always runs behind while a later slice is open: with its per-slice
// review, with an answer, and again after it failed behind. It runs alone, at the tip, only when no
// slice is open. The whole driver runs with a mock `agent` that answers by label.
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
const slice = (name, extra = {}) => ({ slice: name, status: 'defined', reverifyReason: 'none', stages: TODO, dependsOn: [], complexity: 'm', ...extra });
const orientResult = (slices, strategy) => ({
  ok: true, slug: 'demo', mode: 'slug', reviewScope: 'slug-wide', workflowType: 'feature', fileConvention: 'suffixed',
  runId: '20261124T100000Z-demo', charter: [], priorDeferrals: [],
  branch: { current: 'b', target: 'b', match: true, base: 'main', strategy },
  slices,
});

const PASS = { convergence: 'converged', result: 'pass', deferrals: [], substantiveResidual: false };
const FAIL = { convergence: 'escalated', result: 'fail', deferrals: [], substantiveResidual: true };
let commit = 0;
const sha = () => (0xabc0000 + (commit += 1)).toString(16).padStart(8, '0');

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

async function run(slices, { args = {}, answer = () => undefined, strategy = 'dedicated', orient = {} } = {}) {
  const calls = [];
  const logs = [];
  const agent = async (prompt, opts = {}) => {
    const call = { label: opts.label, prompt, n: calls.filter((c) => c.label === opts.label).length + 1 };
    calls.push(call);
    if (opts.label === 'orient') return { ...orientResult(slices, strategy), ...orient };
    // One turn of the event loop, so that work started together can overlap.
    await new Promise((r) => setImmediate(r));
    const own = answer(call);
    return own !== undefined ? own : answerOf(opts.label);
  };
  const outcome = await driver(
    { projectRoot: '/repo', referenceRoot: '/plugin/skills/wf/reference', slug: 'demo', ...args },
    agent, (m) => logs.push(m), () => {}, async (fns) => Promise.all(fns.map((f) => f())),
  );
  const labels = calls.map((c) => c.label);
  const at = (l, n = 1) => labels.reduce((found, x, i) => (x === l && (n -= 1) === 0 ? i : found), -1);
  const prompt = (l, n = 1) => (calls.find((c) => c.label === l && c.n === n) || {}).prompt || '';
  return { outcome, calls, labels, logs, at, prompt, count: (l) => labels.filter((x) => x === l).length };
}

const REVIEWED = (sl) => ({ stage: 'review', slice: sl, status: 'complete', artifactPath: `/repo/07-review-${sl}.md`, terminal: { verdict: 'ship', blockerCount: 0 } });
const perSlice = { orient: { reviewScope: 'per-slice' } };
const reviewOf = (c) => (/^review:/.test(c.label) ? REVIEWED(c.label.split(':')[1]) : undefined);
const FAILED = { stage: 'verify', slice: 'a', status: 'hard-stop', artifactPath: '/repo/06-verify-a.md', terminal: FAIL, residual: [{ ac: 'AC-2', reason: 'the total is off by one' }], hardStopReason: 'AC-2 fails' };

test('with a per-slice review, the verify and then the review of a slice run behind, and both join at the boundary', async () => {
  const r = await run([slice('a'), slice('b'), slice('c')], { ...perSlice, answer: reviewOf });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.match(r.prompt('verify:a'), /VERIFY BEHIND\./);
  assert.match(r.prompt('review:a'), /REVIEW BEHIND\. .*Its verify made the copy on the branch verify\/demo\/a/s);
  assert.match(r.prompt('review:a'), /--as review:a --to b --kind handover/);
  // The readers of the review read the branch, not the checkout where b is built.
  assert.match(r.prompt('select-rubrics'), /\.\.verify\/demo\/a/);
  assert.match(r.prompt('select-rubrics'), /git -C "\/repo" show verify\/demo\/a:<path>/);
  // Both run during the implement of b, and join before the verify of b.
  assert.ok(r.at('verify:a') < r.at('implement:b') && r.at('review:a') < r.at('merge:a'), r.labels.join(' '));
  assert.ok(r.at('merge:a') < r.at('verify:b'), r.labels.join(' '));
  assert.match(r.prompt('implement:b'), /The verify of slice 'a', then its review, runs now/);
  assert.match(r.prompt('implement:b'), /handover from verify:a or review:a/);
  assert.ok(r.logs.some((m) => /review:a passed behind, after its verify/.test(m)), r.logs.join('\n'));
  assert.equal(r.count('review:a'), 1, 'the review is not run again at the tip');
  // The last slice has no slice open after it: its verify and review run at the tip.
  assert.doesNotMatch(r.prompt('verify:c'), /VERIFY BEHIND/);
  assert.doesNotMatch(r.prompt('review:c'), /REVIEW BEHIND/);
});

test('a review behind that does not clear runs again at the tip', async () => {
  const r = await run([slice('a'), slice('b')], { ...perSlice, answer: (c) => (c.label === 'review:a' && c.n === 1 ? { stage: 'review', slice: 'a', status: 'hard-stop', artifactPath: 'x', terminal: {}, hardStopReason: 'the copy is gone' } : reviewOf(c)) });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('review:a'), 2);
  assert.doesNotMatch(r.prompt('review:a', 2), /REVIEW BEHIND/);
  assert.ok(r.logs.some((m) => /the review of 'a' that ran behind did not clear \(the copy is gone\)/.test(m)), r.logs.join('\n'));
});

test('a verify that carries an answer still runs behind, with the answer', async () => {
  const answered = [{ key: 'k1', stage: 'verify', slice: 'a', question: 'Accept the flaky AC-4?', answer: 'yes, accept it', by: 'person' }];
  const r = await run([slice('a'), slice('b')], { args: { answered } });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('verify:a'), 1);
  assert.match(r.prompt('verify:a'), /VERIFY BEHIND\./);
  assert.match(r.prompt('verify:a'), /ANSWERED/);
  assert.match(r.prompt('verify:a'), /yes, accept it/);
  assert.ok(r.at('verify:a') < r.at('implement:b'));
  // The person accepted the failing item on the answer: the verify behind settles on it.
  const acc = await run([slice('a'), slice('b')], { args: { answered }, answer: (c) => (c.label === 'verify:a' ? { stage: 'verify', slice: 'a', status: 'hard-stop', artifactPath: 'x', terminal: { ...FAIL, acceptedItems: [{ item: 'AC-4', by: 'person' }] } } : undefined) });
  assert.equal(acc.outcome.ok, true, acc.outcome.reason);
  assert.equal(acc.count('verify:a'), 1);
  assert.ok(acc.logs.some((m) => /verify:a settled behind, .* with its failing items accepted \(AC-4\)/.test(m)), acc.logs.join('\n'));
});

test('a verify that fails behind runs behind the next implement again, and fixes its reds there', async () => {
  const r = await run([slice('a'), slice('b'), slice('c')], { answer: (c) => (c.label === 'verify:a' && c.n === 1 ? FAILED : undefined) });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('verify:a'), 2);
  assert.equal(r.count('implement:a'), 1);
  const again = r.prompt('verify:a', 2);
  assert.match(again, /VERIFY BEHIND\./);
  assert.match(again, /THE STAGE THAT FINDS A RED FIXES IT/);
  assert.match(again, /AC-2: the total is off by one/);
  assert.match(again, /verify ROUND 2 of 3/);
  assert.match(again, /--to c --kind handover/);
  // It runs beside the implement of c, never alone at the tip.
  assert.ok(r.at('verify:a', 2) < r.at('implement:c'), r.labels.join(' '));
  assert.ok(r.logs.some((m) => /the verify of 'a' that ran behind did not pass .* it runs behind the implement of 'c' again, and fixes its reds/.test(m)), r.logs.join('\n'));
  assert.ok(!r.logs.some((m) => /at the tip/.test(m) && /'a'/.test(m)), r.logs.join('\n'));
});

test('a verify runs alone at the tip only when no slice is open, and the rounds of the slice still cap it', async () => {
  // Two slices: after the implement of b no slice is open, so the verify of a runs again at the tip.
  const two = await run([slice('a'), slice('b')], { answer: (c) => (c.label === 'verify:a' && c.n === 1 ? FAILED : undefined) });
  assert.equal(two.outcome.ok, true, two.outcome.reason);
  assert.doesNotMatch(two.prompt('verify:a', 2), /VERIFY BEHIND/);
  assert.ok(two.logs.some((m) => /no slice is open, so a verify at the tip fixes its reds/.test(m)), two.logs.join('\n'));
  // Always failing: behind during b, behind again during c, then at the tip: three rounds, then the stop.
  const stuck = await run([slice('a'), slice('b'), slice('c')], { answer: (c) => (c.label === 'verify:a' ? FAILED : undefined) });
  assert.equal(stuck.outcome.stopped, true);
  assert.equal(stuck.count('verify:a'), 3);
  assert.match(stuck.prompt('verify:a', 2), /VERIFY BEHIND/);
  assert.doesNotMatch(stuck.prompt('verify:a', 3), /VERIFY BEHIND/);
  assert.match(stuck.prompt('verify:a', 3), /ROUND 3 of 3/);
  // With a slice still open after the rounds are used, the run stops: no fourth verify.
  const four = await run([slice('a'), slice('b'), slice('c'), slice('d'), slice('e')], { answer: (c) => (c.label === 'verify:a' ? FAILED : undefined) });
  assert.equal(four.outcome.stopped, true);
  assert.equal(four.count('verify:a'), 3);
  assert.match(four.outcome.reason, /the verify of 'a' did not pass after 3 verify rounds/);
});
