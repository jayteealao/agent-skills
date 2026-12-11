// The fan-out of fixes: a verify or review agent has no sub-agent tool, so it returns status
// 'fanout' with its causes. The driver groups the causes whose files overlap into one fixer, runs
// the fixers at most FIX_SLOTS at once, each on fix/<slug>/<slice>/<group> in its own copy, and the
// next agent of the stage merges the branches, removes the copies and branches, and checks once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { scope } from '../../helpers/yolo-scope.mjs';
import { FIX_SLOTS } from '../../../lib/enums.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ref = (p) => readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', p), 'utf8');

const wf = (cli) => `\`${cli}\``;
const base = {
  projectRoot: '/r', slug: 's', WF_CMD: 'node "/p/scripts/wf.mjs"', wf, referenceRoot: '/p/skills/wf/reference',
  WORK_RULES: '', SONNET: {}, heartbeatClause: () => '', log: () => {},
  REC: (verb, rest) => `node "/p/scripts/wf.mjs" record ${verb} "/r" s${rest ? ` ${rest}` : ''}`,
  parallel: async (fns) => Promise.all(fns.map((f) => f())),
};

const cause = (id, files, more = {}) => ({ id, why: `${id} fails`, files, ...more });
const fanout = (causes, more = {}) => ({ stage: 'verify', slice: 'a', status: 'fanout', fanoutHead: 'abc123', handoverNotes: 'triage done', causes, artifactPath: '', terminal: {}, ...more });

/** A spawnAgent stub that counts the fixers running at once and answers by label. */
function fixers(answer = () => undefined) {
  const seen = { calls: [], running: 0, peak: 0 };
  const spawnAgent = async (prompt, opts) => {
    seen.calls.push({ prompt, label: opts.label });
    seen.running++;
    seen.peak = Math.max(seen.peak, seen.running);
    await new Promise((r) => setTimeout(r, 5));
    seen.running--;
    const own = answer(opts.label, prompt);
    if (own !== undefined) return own;
    const branch = /git switch -c (\S+?)`/.exec(prompt)[1];
    const ids = [...prompt.matchAll(/^- (\S+?):/gm)].map((m) => m[1]);
    return { ok: true, branch, worktree: '/r/.scratch/x', head: 'def', fixed: ids.map((id) => ({ id, commit: `c-${id}`, method: 'as-prescribed' })), couldNotFix: [] };
  };
  return { seen, spawnAgent };
}

test('causes that share a file, directly or through another cause, are one group; a blocked cause and a cause with no file are no group', () => {
  const { fanoutGroups, fanoutCauses } = scope(base);
  const causes = fanoutCauses(fanout([
    cause('A', ['src/a.js']), cause('B', ['src/b.js']), cause('C', ['src/b.js', 'src/c.js']), cause('D', ['src/c.js']),
    cause('E', ['/r/src/e.js']), cause('F', ['src/f.js'], { blockedBy: 'q-1' }), cause('G', []),
  ]));
  const { groups, blocked, unknown } = fanoutGroups(causes);
  assert.deepEqual(groups.map((g) => g.map((c) => c.id)), [['A'], ['B', 'C', 'D'], ['E']]);
  assert.deepEqual(groups[2][0].files, ['src/e.js'], 'a path under the project root is made relative');
  assert.deepEqual(blocked.map((c) => c.id), ['F']);
  assert.deepEqual(unknown.map((c) => c.id), ['G']);
});

test('the fixers run at most FIX_SLOTS at once, each in its own copy on fix/<slug>/<slice>/<group>', async () => {
  const { seen, spawnAgent } = fixers();
  const { runFixers } = scope({ ...base, spawnAgent });
  const causes = ['a', 'b', 'c', 'd', 'e'].map((x) => cause(x.toUpperCase(), [`src/${x}.js`]));
  const join = await runFixers('verify', 'a', fanout(causes));
  assert.equal(FIX_SLOTS, 3);
  assert.equal(seen.calls.length, 5);
  assert.equal(seen.peak, FIX_SLOTS, 'never more than FIX_SLOTS fixers at once');
  const branches = join.groups.map((g) => g.branch);
  assert.equal(new Set(branches).size, 5);
  for (const b of branches) assert.match(b, /^fix\/s\/a\/verify\d+-\d$/);
  for (const g of join.groups) assert.equal(g.status, 'fixed');
  const p = seen.calls[0].prompt;
  assert.match(p, /worktree add "\/r" s fix-a-verify\d+-1 abc123/, 'the copy starts from the fanoutHead');
  assert.match(p, /never link node_modules/);
  assert.match(p, /Do not merge, and do not remove the copy/);
  assert.match(p, /no whole or long suite/);
  assert.match(seen.calls[0].label, /^fix:a:verify\d+-1$/);
});

test('causes that overlap in files stay serial in one fixer', async () => {
  const { seen, spawnAgent } = fixers();
  const { runFixers } = scope({ ...base, spawnAgent });
  const join = await runFixers('review', null, fanout([cause('F1', ['x.js']), cause('F2', ['x.js', 'y.js']), cause('F3', ['z.js'])], { stage: 'review' }));
  assert.equal(seen.calls.length, 2);
  assert.deepEqual(join.groups.map((g) => g.causes), [['F1', 'F2'], ['F3']]);
  assert.match(join.groups[0].branch, /^fix\/s\/packet\/review\d+-1$/, 'a slug-wide review names its fixes after the packet');
  assert.match(seen.calls[0].prompt, /- F1:[\s\S]*- F2:/, 'one fixer takes both, in order');
});

test('with only one group no fixer runs: the stage fixes the chain itself', async () => {
  const { seen, spawnAgent } = fixers();
  const { runFixers, joinClause } = scope({ ...base, spawnAgent });
  const join = await runFixers('verify', 'a', fanout([cause('A', ['x.js']), cause('B', ['x.js'])]));
  assert.equal(seen.calls.length, 0);
  assert.deepEqual(join.serial.map((x) => x.id), ['A', 'B']);
  const text = joinClause(join, 'verify', 'a');
  assert.match(text, /ran no fixer: the causes share files/);
  assert.match(text, /Fix these causes yourself, one after another.*A \(.*B \(/);
  assert.doesNotMatch(text, /merge --no-ff/);
});

test('a fixer that fails falls back to the stage, which fixes its causes itself; a blocked cause waits', async () => {
  const { spawnAgent } = fixers((label) => (/-2$/.test(label) ? null : undefined));
  const { runFixers, joinClause } = scope({ ...base, spawnAgent });
  const join = await runFixers('verify', 'a', fanout([cause('A', ['a.js']), cause('B', ['b.js']), cause('Q', ['q.js'], { blockedBy: 'speed-q' })]));
  assert.deepEqual(join.groups.map((g) => g.status), ['fixed', 'failed']);
  assert.deepEqual(join.blocked, [{ id: 'Q', blockedBy: 'speed-q' }]);
  const text = joinClause(join, 'verify', 'a');
  assert.match(text, /FAN-OUT JOIN/);
  assert.match(text, new RegExp(`merge --no-ff -m "merge: <what the fix does, in product words>" <branch>`));
  assert.match(text, /fix\/s\/a\/verify\d+-1 \(copy fix-a-verify\d+-1\): fixed; causes A; fixed A in c-A/);
  assert.match(text, /Fix these causes yourself, one after another[^\n]*B \(its fixer failed: the fixer did not return\)/);
  assert.match(text, /worktree remove "\/r" s <copy>/);
  assert.match(text, /branch -d <branch>.*-D.*No fix branch may stay/s);
  assert.match(text, /Q \(speed-q\)\. They wait for it/);
  assert.match(text, /do not return 'fanout' again/);
  assert.match(text, /every slice check once at HEAD/);
});

test('a fixer that could not fix a cause leaves it to the stage to decide', async () => {
  const { spawnAgent } = fixers((label) => (/-1$/.test(label) ? { ok: true, fixed: [], couldNotFix: [{ id: 'A', reason: 'the check stays red' }] } : undefined));
  const { runFixers, joinClause } = scope({ ...base, spawnAgent });
  const join = await runFixers('review', 'a', fanout([cause('A', ['a.js']), cause('B', ['b.js'])], { stage: 'review' }));
  assert.equal(join.groups[0].status, 'could-not-fix');
  const text = joinClause(join, 'review', 'a');
  assert.match(text, /could not fix A: try each once yourself, or record it could-not-fix/);
  assert.match(text, /findings set <id> fixed --commit/);
  assert.match(text, /item 4 of Step 4c/);
  assert.doesNotMatch(text, /slice add|routeBack/, 'a review fix never becomes a slice or a route back');
});

test('withHandovers runs the fixers of a fan-out once, then the stage gets the join; a second fan-out is fixed serially, a third hard-stops', async () => {
  const { withHandovers } = scope(base);
  const done = { stage: 'verify', status: 'complete', artifactPath: 'x', terminal: {} };
  const seen = [];
  let fixerRuns = 0;
  const handler = async (res) => { fixerRuns++; return { head: res.fanoutHead, groups: [], serial: [], blocked: [], why: 'stub' }; };
  const answers = [fanout([cause('A', ['a.js']), cause('B', ['b.js'])]), done];
  const res = await withHandovers(async (h) => { seen.push(h); return answers.shift(); }, 'verify:a', () => {}, handler);
  assert.equal(res.status, 'complete');
  assert.equal(fixerRuns, 1);
  assert.equal(seen[1].join.head, 'abc123');

  fixerRuns = 0;
  const again = [fanout([cause('A', ['a.js'])]), fanout([cause('A', ['a.js'])]), done];
  const seen2 = [];
  const res2 = await withHandovers(async (h) => { seen2.push(h); return again.shift(); }, 'verify:a', () => {}, handler);
  assert.equal(res2.status, 'complete');
  assert.equal(fixerRuns, 1, 'the second fan-out runs no fixer');
  assert.match(seen2[2].join.why, /fanned out once already/);
  assert.deepEqual(seen2[2].join.serial.map((x) => x.id), ['A']);

  let n = 0;
  const res3 = await withHandovers(async () => { n++; return fanout([cause('A', ['a.js'])]); }, 'verify:a', () => {}, handler);
  assert.equal(res3.status, 'hard-stop');
  assert.match(res3.hardStopReason, /returned 'fanout' again/);
  assert.equal(n, 3);
});

test('a stage that does not fan out gets a join with no fixer', async () => {
  const { withHandovers } = scope(base);
  const answers = [fanout([cause('A', ['a.js']), cause('B', ['b.js'])]), { stage: 'implement', status: 'complete', artifactPath: 'x', terminal: {} }];
  const seen = [];
  await withHandovers(async (h) => { seen.push(h); return answers.shift(); }, 'implement:a');
  assert.match(seen[1].join.why, /does not fan out/);
});

test('only verify and review may fan out, and the stage result schema takes a fan-out', () => {
  const { clauseIn, STAGE_RESULT, fanoutClause } = scope(base);
  assert.equal(clauseIn('fanout', 'verify'), true);
  assert.equal(clauseIn('fanout', 'review'), true);
  assert.equal(clauseIn('fanout', 'implement'), false);
  assert.ok(STAGE_RESULT.properties.status.enum.includes('fanout'));
  assert.equal(STAGE_RESULT.properties.causes.items.properties.files.type, 'array');
  assert.match(fanoutClause('review'), /Step 4c of review\/_stage\.md/);
  assert.match(fanoutClause('verify'), new RegExp(`at most ${FIX_SLOTS} at once, each in its own copy on fix/s/<slice>/<group>`));
});

test('the merge stage keeps its own words after the conflict steps were shared', () => {
  const { mergeConflictSteps } = scope(base);
  const merge = mergeConflictSteps('git -C "/r"', 'the slice', '/r');
  assert.match(merge, /^2\. A file/);
  assert.match(merge, /name it in regenerate\[\]/);
  assert.match(merge, /Name the files in resolved\[\]/);
  const stage = mergeConflictSteps('git', 'the slice', 'your checkout', true, ['(a1)', '(a2)']);
  assert.match(stage, /^\(a1\) A file/);
  assert.match(stage, /return status 'hard-stop'/);
  assert.doesNotMatch(stage, /regenerate\[\]|resolved\[\]/);
});

test('the prose says the same: fixes fan out in verify and review, and the review agent merges and checks', () => {
  for (const [file, text] of [['review.md', ref('review.md')], ['review/_stage.md', ref('review/_stage.md')], ['review/_dispatch.md', ref('review/_dispatch.md')]]) {
    assert.doesNotMatch(text, /[Dd]ispatch(es)? no fix sub-agent/, `${file} no longer forbids fix sub-agents`);
  }
  assert.match(ref('review.md'), /A finding never becomes a new slice or a route back\./);
  assert.match(ref('review/_stage.md'), /\*\*Parallel groups\.\*\*.*<!-- n:FIX_SLOTS -->3 at once/);
  const round = ref('verify/_fix-round.md');
  assert.doesNotMatch(round, /never in parallel/);
  assert.match(round, /returns the `Fix` issues whose files do not overlap as `fanout`/);
  assert.match(round, /Issues that share a file stay one chain/);
});

// The whole script, with a mock agent: a verify that fans out, two fixers, and the joined verify.
const yoloSrc = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'workflows', 'yolo.js'), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const driver = new AsyncFunction('args', 'agent', 'log', 'phase', 'parallel', yoloSrc.replace('export const meta', 'const meta'));

test('the driver runs the fixers of a verify fan-out in parallel, and a fresh verify merges and checks', async () => {
  const PASS = { convergence: 'converged', result: 'pass', deferrals: [], substantiveResidual: false };
  const calls = [];
  const agent = async (prompt, opts = {}) => {
    const label = opts.label;
    calls.push({ label, prompt });
    await new Promise((r) => setImmediate(r));
    if (label === 'orient') {
      return {
        ok: true, slug: 'demo', mode: 'slug', reviewScope: 'slug-wide', workflowType: 'feature', fileConvention: 'suffixed',
        runId: '20261211T100000Z-demo', charter: [], priorDeferrals: [],
        branch: { current: 'b', target: 'b', match: true, base: 'main', strategy: 'dedicated' },
        slices: [{ slice: 'a', status: 'in-progress', reverifyReason: 'new-work', stages: { plan: 'done', implement: 'done', verify: 'todo', review: 'n-a' }, dependsOn: [], complexity: 'm' }],
      };
    }
    if (label === 'verify:a') {
      const n = calls.filter((c) => c.label === 'verify:a').length;
      if (n === 1) return { stage: 'verify', slice: 'a', status: 'fanout', fanoutHead: 'abc123', handoverNotes: 'two causes', artifactPath: '', terminal: {}, causes: [{ id: 'AC-1', files: ['src/a.js'] }, { id: 'AC-2', files: ['src/b.js'] }] };
      return { stage: 'verify', slice: 'a', status: 'complete', artifactPath: 'x', terminal: PASS, sliceWriteBack: { ok: true, wrote: ['00-index.md'] } };
    }
    if (String(label).startsWith('fix:a:')) {
      const branch = /git switch -c (\S+?)`/.exec(prompt)[1];
      const id = /^- (\S+?):/m.exec(prompt)[1];
      return { ok: true, branch, head: 'def', fixed: [{ id, commit: 'c1', method: 'as-prescribed' }], couldNotFix: [] };
    }
    if (label === 'select-rubrics') return { rubrics: [{ rubric: 'correctness', file: 'review/correctness.md', focus: '' }] };
    if (String(label).startsWith('scout')) return { findings: [] };
    if (label === 'review') return { stage: 'review', status: 'complete', artifactPath: '/repo/07-review.md', terminal: { verdict: 'ship', blockerCount: 0 } };
    if (String(label).startsWith('writeback')) return { ok: true, wrote: ['00-index.md'] };
    if (String(label).startsWith('roster')) return { slices: [] };
    return undefined;
  };
  const logs = [];
  const outcome = await driver({ projectRoot: '/repo', referenceRoot: '/plugin/skills/wf/reference', slug: 'demo' }, agent, (m) => logs.push(m), () => {}, async (fns) => Promise.all(fns.map((f) => f())));
  assert.equal(outcome.ok, true, outcome.reason);
  const labels = calls.map((c) => c.label);
  const fixLabels = labels.filter((l) => String(l).startsWith('fix:a:'));
  assert.equal(fixLabels.length, 2, labels.join(' '));
  assert.equal(labels.filter((l) => l === 'verify:a').length, 2);
  assert.ok(labels.lastIndexOf('verify:a') > labels.lastIndexOf(fixLabels[1]), 'the join comes after the fixers');
  const [first, second] = calls.filter((c) => c.label === 'verify:a').map((c) => c.prompt);
  assert.match(first, /FAN-OUT OF FIXES\. You have no tool/);
  assert.doesNotMatch(first, /FAN-OUT JOIN\. You are/);
  assert.match(second, /FAN-OUT JOIN\. You are/);
  assert.doesNotMatch(second, /FAN-OUT OF FIXES\. You have no tool/);
  assert.match(second, /fix\/demo\/a\/verify1-1 .*fixed; causes AC-1/);
  assert.match(second, /fix\/demo\/a\/verify1-2 .*fixed; causes AC-2/);
  assert.match(second, /Its notes: two causes/);
  assert.ok(logs.some((m) => /verify:a: 2 fixer\(s\) ran at most 3 at once: 2 fixed/.test(m)), logs.join('\n'));
});

test('a fixer branch that an earlier run left behind is merged first, and its copy removed', async () => {
  const calls = [];
  const agent = async (prompt, opts = {}) => {
    calls.push({ label: opts.label, prompt });
    if (opts.label === 'orient') {
      return {
        ok: true, slug: 'demo', mode: 'slug', reviewScope: 'slug-wide', workflowType: 'feature', fileConvention: 'suffixed',
        runId: '20261211T100000Z-demo', charter: [], priorDeferrals: [], slugReview: 'done',
        leftoverBranches: [{ branch: 'fix/demo/a/verify1-2', kind: 'fix', slice: 'a/verify1-2', ahead: 1 }],
        branch: { current: 'b', target: 'b', match: true, base: 'main', strategy: 'dedicated' },
        slices: [{ slice: 'a', status: 'complete', reverifyReason: 'none', stages: { plan: 'done', implement: 'done', verify: 'done', review: 'n-a' }, dependsOn: [], complexity: 'm' }],
      };
    }
    if (opts.label === 'merge:a') return { ok: true, merged: true };
    return undefined;
  };
  await driver({ projectRoot: '/repo', referenceRoot: '/plugin/skills/wf/reference', slug: 'demo' }, agent, () => {}, () => {}, async (fns) => Promise.all(fns.map((f) => f())));
  const merge = calls.find((c) => c.label === 'merge:a');
  assert.ok(merge, calls.map((c) => c.label).join(' '));
  assert.match(merge.prompt, /merge --no-ff .* fix\/demo\/a\/verify1-2/);
  assert.match(merge.prompt, /worktree remove "\/repo" demo fix-a-verify1-2/);
});
