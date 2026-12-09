// The last mile of ship in code: the base check, the merge facts, the readiness gaps, and the
// finish after the merge. git runs for real against a bare remote; gh is a fake.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { baseCheck, finishShip, isLocalRepo, localFinish, mergeCommand, readyGaps, shipFacts } from '../../lib/last-mile.mjs';
import { frontmatterOfDoc } from '../../lib/records.mjs';

const PLUGIN_ROOT = path.resolve(import.meta.dirname, '..', '..');
const FAKE_GH = path.join(PLUGIN_ROOT, 'tests', 'fixtures', 'fake-gh.mjs');
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const tmp = (label) => realpathSync(mkdtempSync(path.join(os.tmpdir(), label)));

function commit(root, file, text) {
  writeFileSync(path.join(root, file), text);
  git(root, 'add', file);
  git(root, 'commit', '-q', '-m', file);
}

/** A repo with a bare remote, and a second clone that can move the remote. */
function repoPair() {
  const bare = tmp('lm-remote-');
  git(bare, 'init', '-q', '--bare', '-b', 'main');
  const root = tmp('lm-root-');
  git(root, 'init', '-q', '-b', 'main');
  for (const r of [root]) { git(r, 'config', 'user.email', 't@t'); git(r, 'config', 'user.name', 't'); }
  commit(root, 'a.txt', 'a\n');
  git(root, 'remote', 'add', 'origin', bare);
  git(root, 'push', '-q', '-u', 'origin', 'main');
  const other = tmp('lm-other-');
  git(other, 'clone', '-q', bare, '.');
  git(other, 'config', 'user.email', 'o@t');
  git(other, 'config', 'user.name', 'o');
  return { bare, root, other, done: () => [bare, root, other].forEach((d) => rmSync(d, { recursive: true, force: true })) };
}

/** A runner whose gh is the fake, with its answers set by the env of the call. */
const fakeRun = (env = {}) => (cmd, args, { cwd } = {}) => {
  const r = cmd === 'gh'
    ? spawnSync(process.execPath, [FAKE_GH, ...args], { cwd, encoding: 'utf8', env: { ...process.env, ...env } })
    : spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  return { status: r.status ?? 1, stdout: (r.stdout ?? '').trim(), stderr: (r.stderr ?? '').trim() };
};

test('base check: even, behind (fast-forwarded, checked out or not), ahead, diverged', () => {
  const p = repoPair();
  try {
    assert.equal(baseCheck(p.root, 'main').state, 'even');
    commit(p.other, 'b.txt', 'b\n');
    git(p.other, 'push', '-q', 'origin', 'main');
    const behind = baseCheck(p.root, 'main');
    assert.deepEqual([behind.state, behind.fastForwarded, behind.stop], ['behind', true, false]);
    assert.equal(git(p.root, 'rev-parse', 'main'), git(p.other, 'rev-parse', 'main'));
    // Not checked out: the fast-forward moves the ref only.
    git(p.root, 'switch', '-q', '-c', 'work');
    commit(p.other, 'c.txt', 'c\n');
    git(p.other, 'push', '-q', 'origin', 'main');
    assert.equal(baseCheck(p.root, 'main').fastForwarded, true);
    assert.equal(git(p.root, 'rev-parse', 'main'), git(p.other, 'rev-parse', 'main'));
    git(p.root, 'switch', '-q', 'main');
    commit(p.root, 'd.txt', 'd\n');
    assert.deepEqual([baseCheck(p.root, 'main').state, baseCheck(p.root, 'main').stop], ['ahead', false]);
    commit(p.other, 'e.txt', 'e\n');
    git(p.other, 'push', '-q', 'origin', 'main');
    const div = baseCheck(p.root, 'main');
    assert.deepEqual([div.state, div.ahead, div.behind, div.stop], ['diverged', 1, 1, true]);
  } finally { p.done(); }
});

test('ship facts: the plan method when the repo allows it, the rulesets narrow it, a review stops a direct merge', () => {
  const root = tmp('lm-facts-');
  try {
    mkdirSync(path.join(root, '.ai'));
    writeFileSync(path.join(root, '.ai', 'ship-plan.md'), '---\ntype: ship-plan\ngovernance:\n  merge:\n    method: merge\n---\n');
    let f = shipFacts(root, 'main', { run: fakeRun() });
    assert.deepEqual([f.method, f.allowed, f.direct], ['merge', ['merge', 'squash'], true]);
    // The merge never deletes the branch: finish does, unless the person keeps it.
    assert.equal(mergeCommand(f, 7), 'gh pr merge 7 --merge');
    assert.equal(mergeCommand(f, 7, { method: 'squash' }), 'gh pr merge 7 --squash');
    assert.equal(mergeCommand(f, 7, { method: 'rebase' }), null, 'a method the repo refuses gives no command');
    const rules = JSON.stringify([
      { type: 'pull_request', parameters: { required_approving_review_count: 1, allowed_merge_methods: ['squash'] } },
      { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'ci' }] } },
    ]);
    f = shipFacts(root, 'main', { run: fakeRun({ FAKE_GH_RULES: rules }) });
    assert.deepEqual([f.method, f.planMethodAllowed, f.requiredReviews, f.requiredChecks, f.direct], ['squash', false, 1, ['ci'], false]);
    const gaps = readyGaps(root, { run: fakeRun({ FAKE_GH_RULES: rules }) });
    assert.deepEqual(gaps.map((g) => g.code), ['plan-method-forbidden']);
    rmSync(path.join(root, '.ai', 'ship-plan.md'));
    assert.deepEqual(readyGaps(root, { run: fakeRun() }).map((g) => g.code), ['no-plan']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('ready gaps: allowNoPlan drops the no-plan gap and keeps every other gap', () => {
  const root = tmp('lm-noplan-');
  try {
    assert.deepEqual(readyGaps(root, { run: fakeRun(), allowNoPlan: true }), []);
    // gh is not logged in: that gap stays, with or without a plan.
    const run = fakeRun();
    const noLogin = (cmd, args, opts) => (cmd === 'gh' && args[0] === 'auth' ? { status: 1, stdout: '', stderr: 'not logged in' } : run(cmd, args, opts));
    assert.deepEqual(readyGaps(root, { run: noLogin }).map((g) => g.code), ['no-plan', 'no-gh-login']);
    assert.deepEqual(readyGaps(root, { run: noLogin, allowNoPlan: true }).map((g) => g.code), ['no-gh-login']);
    // With a plan, the option changes nothing.
    mkdirSync(path.join(root, '.ai'));
    writeFileSync(path.join(root, '.ai', 'ship-plan.md'), '---\ntype: ship-plan\ngovernance:\n  merge:\n    method: merge\n---\n');
    const rules = JSON.stringify([{ type: 'pull_request', parameters: { allowed_merge_methods: ['squash'] } }]);
    assert.deepEqual(readyGaps(root, { run: fakeRun({ FAKE_GH_RULES: rules }), allowNoPlan: true }).map((g) => g.code), ['plan-method-forbidden']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('finish: a merged PR fast-forwards the base, switches to it, and deletes the branch here and there', () => {
  const p = repoPair();
  try {
    git(p.root, 'switch', '-q', '-c', 'feat/x');
    commit(p.root, 'x.txt', 'x\n');
    git(p.root, 'push', '-q', '-u', 'origin', 'feat/x');
    // The squash merge happens on the remote, as GitHub does it.
    git(p.other, 'pull', '-q', 'origin', 'main');
    commit(p.other, 'x.txt', 'x\n');
    git(p.other, 'push', '-q', 'origin', 'main');
    const notMerged = finishShip(p.root, { branch: 'feat/x', base: 'main', pr: 7, run: fakeRun({ FAKE_GH_PR: '{"state":"OPEN"}' }) });
    assert.match(notMerged.reason, /OPEN, not merged/);
    const r = finishShip(p.root, { branch: 'feat/x', base: 'main', pr: 7, run: fakeRun() });
    assert.equal(r.ok, true, r.reason);
    assert.equal(git(p.root, 'branch', '--show-current'), 'main');
    assert.equal(git(p.root, 'rev-parse', 'main'), git(p.other, 'rev-parse', 'main'));
    assert.equal(git(p.root, 'branch', '--list', 'feat/x'), '');
    assert.equal(git(p.bare, 'branch', '--list', 'feat/x'), '', 'the remote branch is gone too');
  } finally { p.done(); }
});

test('finish: keepBranch fast-forwards and switches to the base, and keeps the branch here and there', () => {
  const p = repoPair();
  try {
    git(p.root, 'switch', '-q', '-c', 'feat/x');
    commit(p.root, 'x.txt', 'x\n');
    git(p.root, 'push', '-q', '-u', 'origin', 'feat/x');
    git(p.other, 'pull', '-q', 'origin', 'main');
    commit(p.other, 'x.txt', 'x\n');
    git(p.other, 'push', '-q', 'origin', 'main');
    const r = finishShip(p.root, { branch: 'feat/x', base: 'main', pr: 7, run: fakeRun(), keepBranch: true });
    assert.equal(r.ok, true, r.reason);
    assert.equal(r.kept, true);
    assert.equal(git(p.root, 'branch', '--show-current'), 'main');
    assert.equal(git(p.root, 'rev-parse', 'main'), git(p.other, 'rev-parse', 'main'));
    assert.notEqual(git(p.root, 'branch', '--list', 'feat/x'), '', 'the local branch stays');
    assert.notEqual(git(p.bare, 'branch', '--list', 'feat/x'), '', 'the remote branch stays');
  } finally { p.done(); }
});

test('wf.mjs ship finish marks the workflow shipped and names retro next', () => {
  const p = repoPair();
  try {
    const dir = path.join(p.root, '.ai', 'workflows', 'demo');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(p.root, '.gitignore'), '.ai/\n');
    writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\nbranch: feat/x\nbase-branch: main\npr-number: 7\n---\n');
    git(p.root, 'switch', '-q', '-c', 'feat/x');
    const r = spawnSync(process.execPath, [path.join(PLUGIN_ROOT, 'scripts', 'wf.mjs'), 'ship', 'finish', p.root, 'demo'], { encoding: 'utf8', env: { ...process.env, SDLC_GH_BIN: FAKE_GH } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const index = frontmatterOfDoc(dir, '00-index.md');
    assert.deepEqual([index.status, index['close-reason'], index['next-invocation']], ['shipped', 'shipped', '/wf retro demo']);
  } finally { p.done(); }
});

test('finish: a PR of another branch finishes nothing, and the branch stays', () => {
  const p = repoPair();
  try {
    git(p.root, 'switch', '-q', '-c', 'feat/x');
    commit(p.root, 'x.txt', 'x\n');
    git(p.root, 'push', '-q', '-u', 'origin', 'feat/x');
    const r = finishShip(p.root, { branch: 'feat/x', base: 'main', pr: 9, run: fakeRun({ FAKE_GH_PR: '{"state":"MERGED","headRefName":"feat/other"}' }) });
    assert.equal(r.ok, false);
    assert.match(r.reason, /PR 9 is for feat\/other, not feat\/x/);
    assert.notEqual(git(p.root, 'branch', '--list', 'feat/x'), '');
    assert.notEqual(git(p.bare, 'branch', '--list', 'feat/x'), '');
  } finally { p.done(); }
});

test('finish: a commit made after the last push keeps the branch and finishes nothing, even with keepBranch', () => {
  const p = repoPair();
  try {
    git(p.root, 'switch', '-q', '-c', 'feat/x');
    commit(p.root, 'x.txt', 'x\n');
    git(p.root, 'push', '-q', '-u', 'origin', 'feat/x');
    const pushed = git(p.root, 'rev-parse', 'HEAD');
    // The squash merge of the pushed head happens on the remote; then a version bump is committed here only.
    git(p.other, 'pull', '-q', 'origin', 'main');
    commit(p.other, 'x.txt', 'x\n');
    git(p.other, 'push', '-q', 'origin', 'main');
    commit(p.root, 'VERSION', '2.0.0\n');
    const pr = JSON.stringify({ state: 'MERGED', headRefName: 'feat/x', headRefOid: pushed });
    for (const keepBranch of [false, true]) {
      const r = finishShip(p.root, { branch: 'feat/x', base: 'main', pr: 7, run: fakeRun({ FAKE_GH_PR: pr }), keepBranch });
      assert.equal(r.ok, false, `keepBranch ${keepBranch}`);
      assert.match(r.reason, /holds commits that PR 7 did not merge/);
      assert.equal(git(p.root, 'branch', '--show-current'), 'feat/x', 'the checkout stays on the branch');
    }
    assert.notEqual(git(p.root, 'branch', '--list', 'feat/x'), '');
    assert.notEqual(git(p.bare, 'branch', '--list', 'feat/x'), '');
    // Once pushed, the PR head is the local tip again and finish goes through.
    git(p.root, 'push', '-q', 'origin', 'feat/x');
    const head = git(p.root, 'rev-parse', 'HEAD');
    const r = finishShip(p.root, { branch: 'feat/x', base: 'main', pr: 7, run: fakeRun({ FAKE_GH_PR: JSON.stringify({ state: 'MERGED', headRefName: 'feat/x', headRefOid: head }) }) });
    assert.equal(r.ok, true, r.reason);
  } finally { p.done(); }
});

test('finish: with no PR, an unmerged branch finishes nothing and nothing is deleted, even with keepBranch', () => {
  const p = repoPair();
  try {
    git(p.root, 'switch', '-q', '-c', 'feat/x');
    commit(p.root, 'x.txt', 'x\n');
    git(p.root, 'push', '-q', '-u', 'origin', 'feat/x');
    for (const keepBranch of [false, true]) {
      const r = finishShip(p.root, { branch: 'feat/x', base: 'main', run: fakeRun(), keepBranch });
      assert.equal(r.ok, false, `keepBranch ${keepBranch}`);
      assert.match(r.reason, /not merged into origin\/main/);
    }
    assert.notEqual(git(p.root, 'branch', '--list', 'feat/x'), '');
    assert.notEqual(git(p.bare, 'branch', '--list', 'feat/x'), '', 'the remote branch stays');
    // Merged into the remote base by a real merge: finish deletes it here and there.
    git(p.other, 'fetch', '-q', 'origin');
    git(p.other, 'merge', '-q', '--ff-only', 'origin/feat/x');
    git(p.other, 'push', '-q', 'origin', 'main');
    const r = finishShip(p.root, { branch: 'feat/x', base: 'main', run: fakeRun() });
    assert.equal(r.ok, true, r.reason);
    assert.equal(git(p.root, 'branch', '--list', 'feat/x'), '');
    assert.equal(git(p.bare, 'branch', '--list', 'feat/x'), '');
  } finally { p.done(); }
});

test('wf.mjs ship finish of a batch marks every roster slug on the branch shipped, each with its own retro', () => {
  const p = repoPair();
  try {
    writeFileSync(path.join(p.root, '.gitignore'), '.ai/\n');
    const index = (slug, branch) => {
      const dir = path.join(p.root, '.ai', 'workflows', slug);
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, '00-index.md'), `---\nschema: sdlc/v1\ntype: index\nslug: ${slug}\nstatus: active\nbranch: ${branch}\nbase-branch: main\npr-number: 7\n---\n`);
      return dir;
    };
    const lead = index('demo', 'feat/x');
    index('demo-two', 'feat/x');
    index('elsewhere', 'feat/y');
    writeFileSync(path.join(lead, '08-handoff.md'), '---\nschema: sdlc/v1\ntype: handoff\nslug: demo\nbranch-slugs: [demo, demo-two, elsewhere]\n---\n');
    git(p.root, 'switch', '-q', '-c', 'feat/x');
    const r = spawnSync(process.execPath, [path.join(PLUGIN_ROOT, 'scripts', 'wf.mjs'), 'ship', 'finish', p.root, 'demo'], { encoding: 'utf8', env: { ...process.env, SDLC_GH_BIN: FAKE_GH } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const fm = (slug) => frontmatterOfDoc(path.join(p.root, '.ai', 'workflows', slug), '00-index.md');
    assert.deepEqual([fm('demo').status, fm('demo')['next-invocation']], ['shipped', '/wf retro demo']);
    assert.deepEqual([fm('demo-two').status, fm('demo-two')['next-invocation']], ['shipped', '/wf retro demo-two']);
    assert.equal(fm('elsewhere').status, 'active', 'a slug on another branch is not shipped');
  } finally { p.done(); }
});

/** A repo with no remote, with a branch feat/x of one commit cut from main. */
function localRepo() {
  const root = tmp('lm-local-');
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.email', 't@t');
  git(root, 'config', 'user.name', 't');
  writeFileSync(path.join(root, '.gitignore'), '.ai/\n');
  commit(root, 'a.txt', 'a\n');
  git(root, 'add', '.gitignore');
  git(root, 'commit', '-q', '-m', 'ignore');
  git(root, 'switch', '-q', '-c', 'feat/x');
  commit(root, 'x.txt', 'x\n');
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}

const wfCli = (...args) => spawnSync(process.execPath, [path.join(PLUGIN_ROOT, 'scripts', 'wf.mjs'), ...args], { encoding: 'utf8', env: { ...process.env, SDLC_GH_BIN: FAKE_GH } });

function localWorkflow(root, verdict) {
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\nbranch: feat/x\nbase-branch: main\n---\n');
  writeFileSync(path.join(dir, '08-handoff.md'), `---\nschema: sdlc/v1\ntype: handoff\nslug: demo\npr-readiness-verdict: ${verdict}\n---\n`);
  return dir;
}

test('ready gaps: a repo with no remote has no GitHub gap, and gh is never called', () => {
  const p = localRepo();
  try {
    assert.equal(isLocalRepo(p.root), true);
    const run = fakeRun();
    const noGh = (cmd, args, opts) => { assert.notEqual(cmd, 'gh', `gh ${args.join(' ')} ran`); return run(cmd, args, opts); };
    assert.deepEqual(readyGaps(p.root, { run: noGh, allowNoPlan: true }), []);
    assert.deepEqual(readyGaps(p.root, { run: noGh }).map((g) => g.code), ['no-plan']);
  } finally { p.done(); }
});

test('local finish: a clean merge makes a merge commit on the base and deletes the branch', () => {
  const p = localRepo();
  try {
    const tip = git(p.root, 'rev-parse', 'feat/x');
    const r = localFinish(p.root, { branch: 'feat/x', base: 'main' });
    assert.equal(r.ok, true, r.reason);
    assert.equal(git(p.root, 'branch', '--show-current'), 'main');
    assert.equal(r.mergeSha, git(p.root, 'rev-parse', 'main'));
    assert.equal(git(p.root, 'rev-parse', 'main^2'), tip, 'a --no-ff merge commit holds the branch');
    assert.equal(git(p.root, 'branch', '--list', 'feat/x'), '');
  } finally { p.done(); }
});

test('local finish: a conflict aborts, goes back to the branch, and changes nothing', () => {
  const p = localRepo();
  try {
    git(p.root, 'switch', '-q', 'main');
    commit(p.root, 'x.txt', 'other\n');
    const base = git(p.root, 'rev-parse', 'main');
    git(p.root, 'switch', '-q', 'feat/x');
    const r = localFinish(p.root, { branch: 'feat/x', base: 'main' });
    assert.equal(r.ok, false);
    assert.equal(r.conflict, true);
    assert.match(r.reason, /conflicts with main in x\.txt/);
    assert.equal(git(p.root, 'branch', '--show-current'), 'feat/x');
    assert.equal(git(p.root, 'rev-parse', 'main'), base, 'the base did not move');
    assert.equal(git(p.root, 'status', '--porcelain'), '', 'no merge is left half done');
  } finally { p.done(); }
});

test('local finish: a dirty tree refuses before anything moves', () => {
  const p = localRepo();
  try {
    writeFileSync(path.join(p.root, 'x.txt'), 'changed\n');
    const r = localFinish(p.root, { branch: 'feat/x', base: 'main' });
    assert.equal(r.ok, false);
    assert.match(r.reason, /uncommitted changes/);
    assert.equal(git(p.root, 'branch', '--show-current'), 'feat/x');
    assert.notEqual(git(p.root, 'branch', '--list', 'feat/x'), '');
  } finally { p.done(); }
});

test('local finish: squash and rebase land the work; a workflow on the base only records', () => {
  for (const method of ['squash', 'rebase']) {
    const p = localRepo();
    try {
      const r = localFinish(p.root, { branch: 'feat/x', base: 'main', method });
      assert.equal(r.ok, true, `${method}: ${r.reason}`);
      assert.equal(git(p.root, 'show', 'main:x.txt'), 'x', method);
      assert.equal(git(p.root, 'branch', '--list', 'feat/x'), '', method);
    } finally { p.done(); }
  }
  const p = localRepo();
  try {
    git(p.root, 'switch', '-q', 'main');
    const r = localFinish(p.root, { branch: 'main', base: 'main' });
    assert.deepEqual([r.ok, r.onBase, r.mergeSha], [true, true, git(p.root, 'rev-parse', 'main')]);
  } finally { p.done(); }
});

test('wf.mjs ship merge with no remote merges on the local base and records merge-sha; ship finish then stands', () => {
  const p = localRepo();
  try {
    const dir = localWorkflow(p.root, 'local-ready');
    const ready = wfCli('ship', 'ready', p.root, '--allow-no-plan', '--json');
    assert.equal(ready.status, 0, ready.stdout + ready.stderr);
    assert.equal(JSON.parse(ready.stdout).local, true);
    const r = wfCli('ship', 'merge', p.root, 'demo');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const index = frontmatterOfDoc(dir, '00-index.md');
    assert.deepEqual([index.status, index.progress?.ship, index['merge-sha']], ['shipped', 'complete', git(p.root, 'rev-parse', 'main')]);
    assert.equal(git(p.root, 'branch', '--list', 'feat/x'), '');
    const again = wfCli('ship', 'finish', p.root, 'demo');
    assert.equal(again.status, 0, again.stdout + again.stderr);
  } finally { p.done(); }
});

test('wf.mjs ship merge with no remote keeps the stops: a handoff that is not ready merges nothing', () => {
  const p = localRepo();
  try {
    localWorkflow(p.root, 'blocked');
    const r = wfCli('ship', 'merge', p.root, 'demo');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /no handoff verdict local-ready \(it is blocked\)/);
    assert.notEqual(git(p.root, 'branch', '--list', 'feat/x'), '');
  } finally { p.done(); }
});

test('wf.mjs ship merge with no remote and no handoff record merges nothing', () => {
  const p = localRepo();
  try {
    const dir = localWorkflow(p.root, 'local-ready');
    rmSync(path.join(dir, '08-handoff.md'));
    const r = wfCli('ship', 'merge', p.root, 'demo');
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /no 08-handoff\.md/);
    assert.notEqual(git(p.root, 'branch', '--list', 'feat/x'), '', 'the branch is not merged');
    assert.equal(frontmatterOfDoc(dir, '00-index.md').status, 'active');
  } finally { p.done(); }
});

test('wf.mjs ship merge with no remote marks a workflow on its base shipped (branch-strategy shared or none)', () => {
  const p = localRepo();
  try {
    git(p.root, 'switch', '-q', 'main');
    const dir = localWorkflow(p.root, 'local-ready');
    writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\nbranch-strategy: shared\nbranch: main\nbase-branch: main\n---\n');
    const r = wfCli('ship', 'merge', p.root, 'demo');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const index = frontmatterOfDoc(dir, '00-index.md');
    assert.deepEqual([index.status, index['merge-sha'], index['next-invocation']], ['shipped', git(p.root, 'rev-parse', 'main'), '/wf retro demo']);
  } finally { p.done(); }
});

test('wf.mjs ship merge with no remote takes the passed note of the small path in place of a handoff', () => {
  const p = localRepo();
  try {
    const dir = localWorkflow(p.root, 'local-ready');
    rmSync(path.join(dir, '08-handoff.md'));
    writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\nworkflow-type: small\nbranch-strategy: dedicated\nbranch: feat/x\nbase-branch: main\n---\n');
    const note = (result) => writeFileSync(path.join(dir, '01-small.md'), `---\nschema: sdlc/v1\ntype: intake\nslug: demo\nsmall-path: true\nstatus: complete\nresult: ${result}\n---\n`);
    note('partial');
    assert.notEqual(wfCli('ship', 'merge', p.root, 'demo').status, 0, 'a partial result is not ready');
    note('pass');
    const r = wfCli('ship', 'merge', p.root, 'demo');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(git(p.root, 'show', 'main:x.txt'), 'x');
    assert.equal(frontmatterOfDoc(dir, '00-index.md').status, 'shipped');
  } finally { p.done(); }
});

test('offline is not the same as no remote: an unreachable remote stays a remote', () => {
  const p = repoPair();
  try {
    rmSync(p.bare, { recursive: true, force: true });
    assert.equal(baseCheck(p.root, 'main').state, 'offline');
    assert.equal(isLocalRepo(p.root), false);
    const run = fakeRun();
    const noLogin = (cmd, args, opts) => (cmd === 'gh' && args[0] === 'auth' ? { status: 1, stdout: '', stderr: 'not logged in' } : run(cmd, args, opts));
    assert.deepEqual(readyGaps(p.root, { run: noLogin, allowNoPlan: true }).map((g) => g.code), ['no-gh-login'], 'the GitHub gaps still count');
  } finally { p.done(); }
});
