// The work that the slug walk overlaps: the plan of the next slice (planAhead), the verify of
// the slice before (verifyBehind), a second slice with no shared file (pairSlices), and the one
// further verify of a slice whose verify still fails after its fix rounds (it fixes its own reds). The whole script runs with a
// mock `agent` that answers by label.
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

test('the plan of the next slice starts when this implement starts, runs once, and is checked against the code', async () => {
  const r = await run([slice('a'), slice('b')], { args: { verifyBehind: false } });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('plan:b'), 1);
  // It starts with the implement of a: after the plan of a, before the verify of a.
  assert.ok(r.at('plan:b') > r.at('plan:a') && r.at('plan:b') < r.at('verify:a'), r.labels.join(' '));
  assert.equal(Math.abs(r.at('plan:b') - r.at('implement:a')), 1, r.labels.join(' '));
  assert.match(r.prompt('plan:b'), /PLAN AHEAD: slice 'a' is being built/);
  assert.doesNotMatch(r.prompt('plan:a'), /PLAN AHEAD/);
  // The code of a moved after the plan of b was started: one plan check, which knows which slice was built.
  assert.equal(r.count('plan-check:b'), 1);
  assert.match(r.prompt('plan-check:b'), /slice-files "\/repo" demo b a --json/);
  assert.ok(r.at('plan-check:b') < r.at('implement:b'));
  assert.ok(r.logs.some((m) => /plan:b was written ahead, during the implement of 'a'/.test(m)), r.logs.join('\n'));
});

test('a plan written ahead that is out of date is refreshed before its implement', async () => {
  const r = await run([slice('a'), slice('b')], { answer: (c) => (c.label === 'plan-check:b' ? { stale: [{ slice: 'b', reason: 'a moved the store' }] } : undefined) });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('plan:b'), 2);
  assert.match(r.prompt('plan:b', 2), /PLAN REFRESH: .*a moved the store/);
  assert.ok(r.at('plan:b', 2) < r.at('implement:b'));
});

test('no plan is written ahead with planAhead false, or for a slice that needs the code of this one', async () => {
  const off = await run([slice('a'), slice('b')], { args: { planAhead: false, verifyBehind: false } });
  assert.equal(off.outcome.ok, true, off.outcome.reason);
  assert.doesNotMatch(off.prompt('plan:b'), /PLAN AHEAD/);
  assert.ok(off.at('plan:b') > off.at('verify:a'));
  const dep = await run([slice('a'), slice('b', { dependsOn: ['a'] })], { args: { verifyBehind: false } });
  assert.doesNotMatch(dep.prompt('plan:b'), /PLAN AHEAD/);
  assert.ok(dep.at('plan:b') > dep.at('verify:a'));
});

test('the verify of a slice runs behind by default, fixes code on its own branch, and is merged at the next slice boundary', async () => {
  const r = await run([slice('a'), slice('b')]);
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('verify:a'), 1);
  assert.match(r.prompt('verify:a'), /VERIFY BEHIND\. .*at commit [0-9a-f]{8}, in its own copy of the repo:/s);
  assert.match(r.prompt('verify:a'), /worktree add "\/repo" demo verify-a [0-9a-f]{8}/);
  assert.doesNotMatch(r.prompt('verify:a'), /Change no code/);
  assert.ok(r.at('verify:a') < r.at('implement:b'), 'the verify of a starts before the implement of b');
  // The fix commits join the tip after the implement of b, before the verify of b.
  assert.ok(r.at('merge:a') > r.at('implement:b') && r.at('merge:a') < r.at('verify:b'), r.labels.join(' '));
  assert.match(r.prompt('merge:a'), /merge --no-ff .* verify\/demo\/a/);
  // The last slice has no slice after it: its verify runs in the main checkout.
  assert.doesNotMatch(r.prompt('verify:b'), /VERIFY BEHIND/);
  assert.ok(r.logs.some((m) => /verify:a passed behind/.test(m)), r.logs.join('\n'));
});

test('verifyBehind false, or a branch that takes no commit, verifies each slice before the next one starts', async () => {
  for (const o of [{ args: { verifyBehind: false } }, { strategy: 'none' }]) {
    const r = await run([slice('a'), slice('b')], o);
    assert.equal(r.outcome.ok, true, r.outcome.reason);
    assert.doesNotMatch(r.prompt('verify:a'), /VERIFY BEHIND/);
    assert.ok(r.at('verify:a') < r.at('implement:b'));
    assert.equal(r.count('merge:a'), 0);
  }
});

test('a verify branch that the merge stage cannot merge is carried into the next implement, and the run goes on', async () => {
  const conflict = (c) => (c.label === 'merge:a' ? { ok: false, conflicts: ['src/x.js'], note: 'both sides rewrote the parser' } : undefined);
  const go = await run([slice('a'), slice('b'), slice('c')], { answer: conflict });
  assert.equal(go.outcome.ok, true, go.outcome.reason);
  assert.equal(go.count('implement:c'), 1);
  assert.match(go.prompt('implement:c'), /CARRIED FIX BRANCH\. The fix commits of the verify of slice 'a' are on the branch verify\/demo\/a.*a conflict in src\/x\.js/s);
  assert.doesNotMatch(go.prompt('implement:b'), /CARRIED FIX BRANCH/);
  assert.ok(go.logs.some((m) => /verify\/demo\/a is not merged .* carried into the implement of 'c'/.test(m)), go.logs.join('\n'));
  assert.equal(go.count('verify:a'), 2, 'its verify runs again once its fixes are in');
  assert.ok(go.labels.lastIndexOf('verify:a') < go.labels.indexOf('review'), go.labels.join(' '));
  // With no slice left to take the branch, the run stops with the branch kept: its fixes are never left behind.
  const r = await run([slice('a'), slice('b')], { answer: conflict });
  assert.equal(r.outcome.ok, false);
  assert.equal(r.outcome.stoppedAt, 'merge');
  assert.match(r.outcome.reason, /the fix branch verify\/demo\/a of the verify of 'a' is not merged: a conflict in src\/x\.js \(both sides rewrote the parser\)\. Its fixes are on that branch/);
  assert.equal(r.count('verify:a'), 1, 'no second verify runs without the fixes');
  assert.equal(r.count('verify:b'), 0);
});

test('a fix branch that an earlier run left is merged before any other work, and a run stops when it cannot be', async () => {
  const left = { leftoverBranches: [{ branch: 'verify/demo/a', kind: 'verify', slice: 'a', ahead: 2 }] };
  const done = [slice('a', { status: 'in-progress', stages: { plan: 'done', implement: 'done', verify: 'todo', review: 'n-a' } }), slice('b')];
  const r = await run(done, { orient: left });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.labels[r.at('orient') + 1], 'merge:a', 'the merge is the first work of the run');
  assert.ok(r.logs.some((l) => /the branch verify\/demo\/a holds 2 commits of an earlier run that HEAD does not have/.test(l)));
  assert.match(r.prompt('orient'), /worktree leftovers "\/repo" demo --json/);
  // The merge cannot be made: no stage runs on code that lacks the fixes.
  const stop = await run(done, { orient: left, answer: (c) => (c.label === 'merge:a' ? { ok: false, conflicts: ['src/x.js'] } : undefined) });
  assert.equal(stop.outcome.stoppedAt, 'merge');
  assert.match(stop.outcome.reason, /holds 2 commits of an earlier run that HEAD does not have, and they could not be merged: a conflict in src\/x\.js/);
  assert.equal(stop.count('verify:a') + stop.count('plan:b'), 0);
  // The steps of a slice that was built in a scratch copy: the run does not build that slice again without them.
  const side = await run(done, { orient: { leftoverBranches: [{ branch: 'side/demo/b', kind: 'side', slice: 'b', ahead: 4 }] } });
  assert.equal(side.outcome.stoppedAt, 'merge');
  assert.match(side.outcome.route, /merge side\/demo\/b with a merge commit/);
  assert.equal(side.count('implement:b'), 0);
});

test('the merge stage resolves a conflict, and does not refuse over a changed file that the merge does not touch', async () => {
  const r = await run([slice('a'), slice('b')]);
  const p = r.prompt('merge:a');
  assert.match(p, /MERGE STAGE: the side branch verify\/demo\/a of slice 'a'/);
  assert.match(p, /04-plan-a\.md.*04-plan-b\.md/s, 'the plans of both slices');
  assert.match(p, /run `git -C "\/repo" merge --abort` and return \{ ok: false, conflicts/);
});

test('the verify behind hands each fix over in the talk, and the implement beside it merges at a safe step', async () => {
  const r = await run([slice('a'), slice('b'), slice('c')]);
  const v = r.prompt('verify:a');
  assert.match(v, /talk post "\/repo" demo --as verify:a --to b --kind handover/);
  assert.match(v, /--kind done --to b/);
  const i = r.prompt('implement:b');
  assert.ok(i.includes('verify/demo/a'), 'the implement of b names the branch of the verify beside it');
  assert.match(i, /--to verify:a --wants-reply --fallback "go on with the step"/);
  assert.doesNotMatch(r.prompt('implement:a'), /VERIFY BESIDE YOU/, 'the first slice has no verify beside it');
});

test('a verify behind that made fix commits owes its slice checks to the next verify, which starts at the merge commit', async () => {
  const fixed = (c) => (c.label === 'verify:a' && c.n === 1 ? { stage: 'verify', slice: 'a', status: 'complete', artifactPath: 'x', terminal: PASS, headEnd: 'fff00001', sliceWriteBack: { ok: true, wrote: ['00-index.md'] } } : undefined);
  const merged = (c) => (c.label === 'merge:a' ? { ok: true, merged: true, head: 'abcd1234', owed: ['a: the tests of the slice'] } : undefined);
  const ok = await run([slice('a'), slice('b'), slice('c')], { answer: (c) => fixed(c) ?? merged(c) });
  assert.equal(ok.outcome.ok, true, ok.outcome.reason);
  // No re-check stage: the merge stage writes the owed passes, and the verify of b runs them.
  assert.equal(ok.labels.filter((l) => /^recheck:/.test(l)).length, 0, ok.labels.join(' '));
  assert.equal(ok.count('verify:a'), 1);
  assert.match(ok.prompt('merge:a'), /passed at fff00001\. When you made a merge commit or resolved a conflict, or there was nothing to merge/);
  assert.match(ok.prompt('merge:a'), /step check "\/repo" demo a --owe b --sha fff00001 --json/);
  assert.match(ok.prompt('merge:a'), /return its names as owed, or owedNone: true when its none is true/);
  assert.match(ok.prompt('merge:a'), /head: <the output of `git -C "\/repo" rev-parse HEAD`>/);
  assert.ok(ok.logs.some((m) => /owed: 1 check\(s\) of 'a' \(verified at fff00001\) are owed passes of b, on the merged code at abcd1234/.test(m)), ok.logs.join('\n'));
  // The verify of b runs behind at the merge commit, which holds b and the fixes of a.
  assert.match(ok.prompt('verify:b'), /VERIFY BEHIND\. .*at commit abcd1234/s);
  assert.match(ok.prompt('verify:b'), /worktree add "\/repo" demo verify-b abcd1234/);
  // The last slice verifies at the tip, after the merge: it takes what the slice before it owes.
  const last = await run([slice('a'), slice('b')], { answer: (c) => fixed(c) ?? merged(c) });
  assert.equal(last.outcome.ok, true, last.outcome.reason);
  assert.match(last.prompt('merge:a'), /--owe b --sha fff00001/);
  // A verify that did not pass owes nothing: it runs again at the tip.
  const failed = await run([slice('a'), slice('b')], { answer: (c) => (c.label === 'verify:a' && c.n === 1 ? { stage: 'verify', slice: 'a', status: 'hard-stop', artifactPath: 'x', terminal: FAIL, hardStopReason: 'AC-2 fails' } : undefined) });
  assert.doesNotMatch(failed.prompt('merge:a'), /--owe/);
  // No fix commit: the merge stage owes only after a merge commit or a resolved conflict.
  const plain = await run([slice('a'), slice('b')]);
  assert.doesNotMatch(plain.prompt('merge:a'), /nothing to merge because its fix commits are in HEAD/);
  assert.match(plain.prompt('merge:a'), /--owe b/);
  // Generated files to make again: the verify of the slice runs again in full, at the tip.
  const regen = await run([slice('a'), slice('b')], { answer: (c) => fixed(c) ?? (c.label === 'merge:a' ? { ok: true, merged: true, resolved: ['src/x.js'], regenerate: ['snap.json'] } : undefined) });
  assert.equal(regen.outcome.ok, true, regen.outcome.reason);
  assert.equal(regen.count('verify:a'), 2);
  assert.doesNotMatch(regen.prompt('verify:a', 2), /VERIFY BEHIND/);
  assert.ok(regen.logs.some((m) => /generated files to make again: snap\.json/.test(m)), regen.logs.join('\n'));
  assert.ok(regen.logs.some((m) => /a conflict was resolved in src\/x\.js/.test(m)));
  // A merge that does not prove its owe (no owed names, no owedNone) stands for nothing: the verify runs again at the tip.
  const unproved = await run([slice('a'), slice('b')], { answer: (c) => fixed(c) ?? (c.label === 'merge:a' ? { ok: true, merged: true, head: 'abcd1234' } : undefined) });
  assert.equal(unproved.outcome.ok, true, unproved.outcome.reason);
  assert.equal(unproved.count('verify:a'), 2);
  assert.ok(unproved.logs.some((m) => /the merge returned no owed passes of its checks/.test(m)), unproved.logs.join('\n'));
  // A slice with no check owes nothing, and says so: the result stands.
  const none = await run([slice('a'), slice('b')], { answer: (c) => fixed(c) ?? (c.label === 'merge:a' ? { ok: true, merged: true, head: 'abcd1234', owedNone: true } : undefined) });
  assert.equal(none.count('verify:a'), 1);
  assert.ok(none.logs.some((m) => /'a' has no slice checks, so nothing is owed/.test(m)), none.logs.join('\n'));
});

test('a slice verified again while a slice is open runs behind again, beside the verify of the next slice, both at the merge commit', async () => {
  const r = await run([slice('a'), slice('b'), slice('c')], { answer: (c) => {
    if (c.label === 'verify:a' && c.n === 1) return { stage: 'verify', slice: 'a', status: 'complete', artifactPath: 'x', terminal: PASS, headEnd: 'fff00001', sliceWriteBack: { ok: true, wrote: ['00-index.md'] } };
    if (c.label === 'merge:a' && c.n === 1) return { ok: true, merged: true, head: 'abcd1234', regenerate: ['snap.json'] };
    return undefined;
  } });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('verify:a'), 2);
  assert.match(r.prompt('verify:a', 2), /VERIFY BEHIND\. .*at commit abcd1234/s);
  assert.match(r.prompt('verify:b'), /VERIFY BEHIND\. .*at commit abcd1234/s);
  assert.ok(r.at('verify:a', 2) < r.at('implement:c') && r.at('verify:b') < r.at('implement:c'), r.labels.join(' '));
  const i = r.prompt('implement:c');
  assert.match(i, /The verify of slice 'a' runs now, .* on the branch verify\/demo\/a\. The verify of slice 'b' runs now, .* on the branch verify\/demo\/b\./s);
  assert.match(i, /handover from verify:a or verify:b/);
  assert.equal(r.count('merge:a'), 2, 'the second verify behind is merged at the next boundary too');
});

test('a verify that fails behind for a code reason is fixed by a verify at the tip, never sent back to implement', async () => {
  const failed = { stage: 'verify', slice: 'a', status: 'hard-stop', artifactPath: 'x', terminal: FAIL, hardStopReason: 'AC-2 fails' };
  const r = await run([slice('a'), slice('b')], { answer: (c) => (c.label === 'verify:a' && c.n === 1 ? failed : undefined) });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('verify:a'), 2);
  assert.equal(r.count('implement:a'), 1);
  assert.match(r.prompt('verify:a', 2), /THE STAGE THAT FINDS A RED FIXES IT/);
  assert.doesNotMatch(r.prompt('verify:a', 2), /VERIFY BEHIND/);
  // The verify at the tip is the last: when it still fails after its own two rounds, the run stops.
  const stuck = await run([slice('a'), slice('b')], { answer: (c) => (c.label === 'verify:a' ? failed : undefined) });
  assert.equal(stuck.outcome.stopped, true);
  assert.equal(stuck.count('verify:a'), 3);
  assert.equal(stuck.count('implement:a'), 1);
  // A verify behind that did not pass for another reason (no evidence) runs again at the tip.
  const blocked = await run([slice('a'), slice('b')], {
    answer: (c) => (c.label === 'verify:a' && c.n === 1 ? { stage: 'verify', slice: 'a', status: 'hard-stop', artifactPath: 'x', terminal: { ...FAIL, result: 'blocked-runtime-evidence-missing' }, hardStopReason: 'no device' } : undefined),
  });
  assert.equal(blocked.count('implement:a'), 1);
  assert.equal(blocked.count('verify:a'), 2);
});

test('an xs slice is not verified behind: its implement agent verifies it', async () => {
  const r = await run([slice('a', { complexity: 'xs' }), slice('b')], {
    answer: (c) => (c.label === 'implement:a' ? { stage: 'implement', slice: 'a', status: 'complete', artifactPath: 'x', terminal: { statusField: 'complete' }, headStart: sha(), headEnd: sha(), verify: { status: 'complete', terminal: PASS, sliceWriteBack: { ok: true, wrote: ['00-index.md'] } } } : undefined),
  });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('verify:a'), 0);
});

test('a verify that still fails after its fix rounds runs once more as a verify that fixes its reds, never back to implement', async () => {
  const fail = { stage: 'verify', slice: 'a', status: 'hard-stop', artifactPath: 'x', terminal: FAIL, hardStopReason: 'AC-3 still fails' };
  const r = await run([slice('a')], { answer: (c) => (c.label === 'verify:a' && c.n <= 2 ? fail : undefined) });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('implement:a'), 1);
  assert.equal(r.count('verify:a'), 3);
  assert.match(r.prompt('verify:a', 3), /THE STAGE THAT FINDS A RED FIXES IT/);
  assert.match(r.prompt('verify:a', 3), /AC-3 still fails/);
  assert.doesNotMatch(r.prompt('verify:a', 1), /THE STAGE THAT FINDS A RED/);
  // Still failing after that verify: the run stops at the cap of 3 verify rounds of the slice.
  const twice = await run([slice('a')], { answer: (c) => (c.label === 'verify:a' ? fail : undefined) });
  assert.equal(twice.outcome.stopped, true);
  assert.equal(twice.outcome.stoppedAt, 'verify');
  assert.equal(twice.count('implement:a'), 1);
  assert.equal(twice.count('verify:a'), 3);
});

test('two slices with no shared file are built together, and the side branch is merged before its verify', async () => {
  const r = await run([slice('a'), slice('b'), slice('c')], {
    args: { pairSlices: true },
    answer: (c) => (c.label === 'pair:a+b' ? { known: true, shared: [] } : c.label === 'merge:b' ? { ok: true } : undefined),
  });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.ok(r.at('plan:a') < r.at('pair:a+b') && r.at('plan:b') < r.at('pair:a+b'), 'both plans are written before the file lists are compared');
  assert.match(r.prompt('pair:a+b'), /slice-files "\/repo" demo a b --json/);
  assert.match(r.prompt('implement:b'), /git switch -c side\/demo\/b/);
  assert.doesNotMatch(r.prompt('implement:a'), /SIDE CHECKOUT/);
  assert.ok(r.at('implement:b') < r.at('verify:a'), 'b is built while a is built and verified');
  assert.ok(r.at('merge:b') > r.at('implement:b') && r.at('merge:b') < r.at('verify:b'));
  assert.match(r.prompt('merge:b'), /merge --no-ff .* side\/demo\/b/);
  // The third slice has no mate left: it runs alone.
  assert.equal(r.count('implement:c'), 1);
  assert.doesNotMatch(r.prompt('implement:c'), /SIDE CHECKOUT/);
});

test('two slices that share a file are planned once each and built one after the other', async () => {
  const r = await run([slice('a'), slice('b')], {
    args: { pairSlices: true, verifyBehind: false },
    answer: (c) => (String(c.label).startsWith('pair:') ? { known: true, shared: ['src/store.js'] } : undefined),
  });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('plan:a'), 1);
  assert.equal(r.count('plan:b'), 1);
  assert.doesNotMatch(r.prompt('implement:b'), /SIDE CHECKOUT/);
  assert.ok(r.at('implement:b') > r.at('verify:a'));
  assert.equal(r.count('merge:b'), 0);
});

test('a merge conflict of the side branch stops the run and names the branch', async () => {
  const r = await run([slice('a'), slice('b')], {
    args: { pairSlices: true },
    answer: (c) => (c.label === 'pair:a+b' ? { known: true, shared: [] } : c.label === 'merge:b' ? { ok: false, conflicts: ['src/x.js'] } : undefined),
  });
  assert.equal(r.outcome.stopped, true);
  assert.equal(r.outcome.stoppedAt, 'merge');
  assert.match(r.outcome.reason, /side\/demo\/b .* a conflict in src\/x\.js/);
  assert.equal(r.count('verify:b'), 0);
});

test('the verify at the tip after a verify that failed behind starts from its evidence, and every verify reads the suite coverage', async () => {
  const r = await run([slice('a'), slice('b')], {
    answer: (c) => (c.label === 'verify:a' && c.n === 1 ? { stage: 'verify', slice: 'a', status: 'hard-stop', artifactPath: '/repo/06-verify-a.md', terminal: FAIL, residual: [{ ac: 'AC-2', reason: 'the total is off by one' }], hardStopReason: 'AC-2 fails' } : undefined),
  });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  const second = r.prompt('verify:a', 2);
  assert.match(second, /[0-9a-f]{8} and wrote \/repo\/06-verify-a\.md \(result fail\)/);
  assert.match(second, /AC-2: the total is off by one/);
  assert.match(second, /profile affected/);
  assert.doesNotMatch(r.prompt('verify:a', 1), /CARRIED EVIDENCE/);
});

test('a slice whose next slice is already implemented (a resumed run) is verified at the tip, not behind', async () => {
  const BUILT = { plan: 'done', implement: 'done', verify: 'todo', review: 'n-a' };
  // a is built in this run; b was built by the run before, so nothing would build beside a's verify.
  const r = await run([slice('a'), slice('b', { stages: BUILT })]);
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('verify:a'), 1);
  assert.doesNotMatch(r.prompt('verify:a'), /VERIFY BEHIND/);
  assert.equal(r.count('merge:a'), 0);
});

test('the further verify starts from the verify that did not converge', async () => {
  const fail = { stage: 'verify', slice: 'a', status: 'hard-stop', artifactPath: '/repo/06-verify-a.md', terminal: FAIL, residual: [{ ac: 'AC-3', reason: 'the sum is wrong' }], hardStopReason: 'AC-3 still fails' };
  const r = await run([slice('a')], { answer: (c) => (c.label === 'verify:a' && c.n <= 2 ? fail : undefined) });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.count('verify:a'), 3);
  const after = r.prompt('verify:a', 3);
  assert.match(after, /[0-9a-f]{8} and wrote \/repo\/06-verify-a\.md \(result fail\)/);
  assert.match(after, /AC-3: the sum is wrong/);
  assert.doesNotMatch(r.prompt('verify:a', 1), /CARRIED EVIDENCE/);
  assert.doesNotMatch(r.prompt('verify:a', 2), /CARRIED EVIDENCE/);
});

test('a question that a standing answer settled is listed at the end of the run with the command that asks it again', async () => {
  const r = await run([slice('a')], {
    args: { verifyBehind: false },
    answer: (c) => (c.label === 'plan:a' ? { stage: 'plan', slice: 'a', status: 'complete', artifactPath: 'x', terminal: { statusField: 'complete' }, decisions: [{ decision: 'next-step settled by standing rule: go on to implement', class: 'implementation-detail', standingKey: 'next-step' }] } : undefined),
  });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.equal(r.outcome.standingSettled.length, 1);
  assert.equal(r.outcome.standingSettled[0].key, 'next-step');
  assert.match(r.outcome.standingSettled[0].revoke, /^\/wf project standing, then ask about next-step again$/);
  assert.match(r.prompt('plan:a'), /--class intent/);
});

test('the agents that run at once never exceed the slots of the host, and every agent still runs', async () => {
  for (const slots of [1, 2]) {
    let running = 0;
    let most = 0;
    const r = await run([slice('a'), slice('b'), slice('c')], {
      args: { agentSlots: slots },
      answer: (c) => {
        running += 1;
        most = Math.max(most, running);
        // The agent works for a few turns of the event loop, so that work started together overlaps.
        return new Promise((done) => setTimeout(() => { running -= 1; done(answerOf(c.label)); }, 2));
      },
    });
    assert.equal(r.outcome.ok, true, r.outcome.reason);
    assert.ok(most <= slots, `at most ${slots} at once, saw ${most}`);
    assert.equal(r.count('implement:c'), 1);
  }
  // The default lets the plan ahead and the verify behind run beside an implement.
  let running = 0;
  let most = 0;
  await run([slice('a'), slice('b'), slice('c')], { answer: (c) => { running += 1; most = Math.max(most, running); return new Promise((done) => setTimeout(() => { running -= 1; done(answerOf(c.label)); }, 2)); } });
  assert.ok(most >= 2, `work overlaps by default, saw ${most}`);
});

test('a stop on a fault of wf has its class, files a report at the run end, and asks one resume question', async () => {
  const bug = { title: 'step done refuses a sha', body: 'step done exits 2 on --sha HEAD' };
  const r = await run([slice('a'), slice('b')], { answer: (c) => (c.label === 'implement:a' ? { stage: 'implement', slice: 'a', status: 'hard-stop', artifactPath: 'x', terminal: {}, hardStopReason: 'step done failed', wfBug: bug } : undefined) });
  assert.equal(r.outcome.stopped, true);
  assert.equal(r.outcome.stopClass, 'wf-bug');
  assert.equal(r.outcome.wfBugs[0].title, bug.title);
  assert.deepEqual(r.outcome.resumeQuestion.options, ['Resume the run', 'Stop here']);
  assert.ok(r.prompt('run-end').includes('report add'), 'the run end files the report');
  // A stop with no fault of wf is a safety stop, and files nothing.
  const safe = await run([slice('a')], { answer: (c) => (c.label === 'implement:a' ? { stage: 'implement', slice: 'a', status: 'hard-stop', artifactPath: 'x', terminal: {}, hardStopReason: 'the tests fail' } : undefined) });
  assert.equal(safe.outcome.stopClass, 'safety');
  assert.ok(!safe.prompt('run-end').includes('report add'));
});

test('a steering veto that an earlier stop showed the person does not stop the run again', async () => {
  const four = () => [slice('a'), slice('b'), slice('c'), slice('d')];
  const veto = (c) => (c.label.startsWith('checkpoint:') ? { commitments: [], steeringViolations: [{ entry: 'never add a dependency', kind: 'veto' }] } : undefined);
  const first = await run(four(), { answer: veto });
  assert.equal(first.outcome.stoppedAt, 'steering-checkpoint');
  assert.equal(first.outcome.stopClass, 'intent');
  assert.deepEqual(first.outcome.steeringShown, ['never add a dependency']);
  const again = await run(four(), { answer: veto, args: { steeringShown: first.outcome.steeringShown } });
  assert.notEqual(again.outcome.stoppedAt, 'steering-checkpoint', again.outcome.reason);
});

test('a reference root that is not the absolute path of the reference folder stops the run before any agent', async () => {
  for (const referenceRoot of ['skills/wf/reference', '/plugin', '/plugin/skills/wf']) {
    const r = await run([slice('a')], { args: { referenceRoot } });
    assert.equal(r.outcome.stopped, true, referenceRoot);
    assert.equal(r.calls.length, 0, referenceRoot);
  }
  const ok = await run([slice('a')], { args: { referenceRoot: 'C:\\plugin\\skills\\wf\\reference' } });
  assert.equal(ok.outcome.ok, true, ok.outcome.reason);
});
