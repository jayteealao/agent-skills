// The small path by default (lib/small-path.mjs): the guard that keeps drivers and work packets on
// the full path, the branch its commits go on, a two-slice note built in order, its resume, the
// escalation rule of the reference, and the dispatch line that intake reads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  SMALL_MAX_SLICES, prefersDedicated, smallPathAt, smallPathLine, smallPathOf, smallPathSetting, smallResume, smallSlices, underDriver,
} from '../../lib/small-path.mjs';
import { branchLine, intakeBranch } from '../../lib/intake-branch.mjs';
import { statusOf } from '../../scripts/wf.mjs';
import { PROOF_SETTINGS, lintProofs } from '../../scripts/lint-drift.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const git = (cwd, ...args) => spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8', windowsHide: true });

/** A repo on `main` with one commit, and an optional project config. */
function repo(config = null) {
  const root = mkdtempSync(path.join(tmpdir(), 'small-path-'));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.email', 'test@example.com');
  git(root, 'config', 'user.name', 'Test');
  writeFileSync(path.join(root, 'a.txt'), 'a\n');
  git(root, 'add', 'a.txt');
  git(root, 'commit', '-q', '-m', 'first');
  if (config) {
    mkdirSync(path.join(root, '.ai'), { recursive: true });
    writeFileSync(path.join(root, '.ai', 'sdlc-config.json'), JSON.stringify(config));
  }
  return root;
}

test('the guard: a driver run and a work packet keep the full path', () => {
  assert.equal(smallPathOf({ branch: 'packet' }).mode, 'off');
  assert.equal(smallPathOf({ branch: 'extension' }).mode, 'off');
  assert.equal(smallPathOf({ env: { WF_ACTOR: 'builder:api' } }).mode, 'off', 'a sub-agent of yolo or campaign');
  assert.equal(smallPathOf({ env: { SDLC_DRIVER_PID: '4242' } }).mode, 'off', 'the driver process');
  assert.equal(smallPathOf({ env: { SDLC_DRIVE_CHILD: '1' } }).mode, 'off', 'a detached driver');
  assert.equal(underDriver({}), false);
  assert.equal(smallPathOf({ env: {} }).mode, 'auto', 'the person at the keyboard');
  assert.equal(smallPathOf({ branch: 'resume-brief' }).mode, 'auto');
  assert.equal(smallPathOf({ setting: 'ask' }).mode, 'ask', 'the project keeps the path question');
  assert.equal(SMALL_MAX_SLICES, 2);
});

test('the branch: on the base, a project that prefers dedicated branches commits on small/<slug>', () => {
  assert.equal(smallPathOf({ checkedOut: 'main', base: 'main', dedicated: true }).commitOn, 'small/<slug>');
  assert.equal(smallPathOf({ checkedOut: 'main', base: 'main', dedicated: false }).commitOn, 'main', 'no standing answer: the checked-out branch');
  assert.equal(smallPathOf({ checkedOut: 'feat/x', base: 'main', dedicated: true }).commitOn, 'feat/x', 'off the base: the checked-out branch');
  assert.equal(prefersDedicated('Dedicated (Recommended)'), true);
  assert.equal(prefersDedicated('Shared'), false);
  assert.equal(prefersDedicated(undefined), false);
  assert.match(smallPathLine(smallPathOf({ checkedOut: 'main', base: 'main', dedicated: true })), /^small-path: auto · commit-on=small\/<slug> · \(/);
  assert.match(smallPathLine(smallPathOf({ branch: 'packet' })), /^small-path: off · \(a work packet/);
});

test('the facts on disk: the setting, the base and the standing answer', () => {
  const plain = repo();
  const ded = repo({ standing: { rules: { 'intake-dedicated': { answer: 'Dedicated', question: 'q', by: 'person', at: '2026-12-01T00:00:00Z' } } } });
  const ask = repo({ intake: { smallPath: 'ask' } });
  try {
    assert.equal(smallPathSetting(plain), 'auto');
    assert.equal(smallPathSetting(ask), 'ask');
    assert.deepEqual([smallPathAt(plain, 'default', {}).mode, smallPathAt(plain, 'default', {}).commitOn], ['auto', 'main']);
    assert.equal(smallPathAt(ded, 'default', {}).commitOn, 'small/<slug>');
    git(ded, 'switch', '-q', '-c', 'feat/y');
    assert.equal(smallPathAt(ded, 'default', {}).commitOn, 'feat/y');
    assert.equal(smallPathAt(ask, 'default', {}).mode, 'ask');
    assert.equal(smallPathAt(plain, 'default', { WF_ACTOR: 'lead' }).mode, 'off');
  } finally {
    for (const r of [plain, ded, ask]) rmSync(r, { recursive: true, force: true });
  }
});

test('two slices are built in order, one commit each, and the note resumes at the open one', () => {
  const note = (slices, extra = {}) => ({ 'small-path': true, 'commit-sha': slices.filter((s) => s['commit-sha']).map((s) => s['commit-sha']), slices, 'pr-wanted': null, ...extra });
  const a = { slug: 'export', title: 'CSV export', status: 'defined' };
  const b = { slug: 'button', title: 'download button', status: 'defined' };
  assert.deepEqual(smallResume(null), { step: 'note' });
  assert.deepEqual(smallResume(note([a, b])), { step: 'implement', slice: 'export' });
  const aDone = { ...a, status: 'complete', 'commit-sha': 'aaa111' };
  assert.deepEqual(smallResume(note([aDone, b])), { step: 'implement', slice: 'button' }, 'after the first slice, the second');
  const bDone = { ...b, status: 'complete', 'commit-sha': 'bbb222' };
  const both = note([aDone, bDone]);
  assert.deepEqual(both['commit-sha'], ['aaa111', 'bbb222'], 'the commits, in the order of the slices');
  assert.deepEqual(smallResume(both), { step: 'verify' });
  assert.deepEqual(smallResume({ ...both, result: 'pass' }), { step: 'pr' });
  assert.deepEqual(smallResume({ ...both, result: 'pass', 'pr-wanted': false }), { step: 'done' });
  assert.deepEqual(smallSlices(both).map((s) => [s.slug, s.status, s.commit]), [['export', 'complete', 'aaa111'], ['button', 'complete', 'bbb222']]);
  // A note of an earlier release: one change, no slice list.
  assert.deepEqual(smallResume({ 'commit-sha': [] }), { step: 'implement' });
  assert.deepEqual(smallResume({ 'commit-sha': ['ccc'] }), { step: 'verify' });
});

test('the dispatch resumes a small workflow at its open slice', () => {
  const RECORDS = {
    s: { '00-index.md': { 'workflow-type': 'small' }, '01-small.md': { slices: [{ slug: 'one', status: 'complete', 'commit-sha': 'x' }, { slug: 'two', status: 'defined' }] } },
  };
  const disk = { hasWorkflow: (s) => s in RECORDS, recordOf: (s, n) => RECORDS[s]?.[n] ?? null };
  const b = intakeBranch(['s'], disk);
  assert.equal(b.branch, 'small');
  assert.equal(b.resume, 'implement two');
  assert.match(branchLine(b), /resume=implement two/);
});

test('status lists the slices of a small workflow from its note', async () => {
  const root = repo();
  try {
    const dir = path.join(root, '.ai', 'workflows', 's');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, '00-index.md'), '---\nslug: s\nstatus: active\nworkflow-type: small\ncurrent-stage: implement\nupdated-at: "2026-12-01T00:00:00Z"\n---\n');
    writeFileSync(path.join(dir, '01-small.md'), '---\nstatus: awaiting-input\nsmall-path: true\ncommit-sha: [aaa]\nslices:\n  - { slug: one, status: complete, commit-sha: aaa }\n  - { slug: two, status: defined }\n---\n');
    const one = await statusOf(root, 's', Date.parse('2026-12-02T00:00:00Z'));
    assert.deepEqual(one.slices.map((x) => [x.slice, x.roster, x.commit]), [['one', 'complete', 'aaa'], ['two', 'defined', null]]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the reference: at most two slices, escalation at a third, and the default named in the path step', () => {
  const small = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', 'intake', 'small.md'), 'utf8');
  assert.match(small, /At most two slices/);
  assert.match(small, /a third slice, a design, or a plan, stop/);
  assert.match(small, /never runs under a driver/);
  const questions = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', 'intake', 'default', '_questions.md'), 'utf8');
  assert.match(questions, /`small-path:` line of the dispatch/);
  assert.match(questions, /at most two slices/);
});

test('the reference: with no remote the small path offers the local finish, and a No says where the commits are', () => {
  const small = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', 'intake', 'small.md'), 'utf8');
  const step4 = /# Step 4[\s\S]*?(?=\n# Step 5)/.exec(small)?.[0] ?? '';
  assert.match(step4, /\*\*No remote\*\*[^\n]*"op": "ship merge"/, 'with no remote, ship merge finishes on the local base');
  assert.match(step4, /On the checked-out branch, ask nothing/, 'no PR question with no remote');
  assert.match(step4, /The commits are on `small\/<slug>`, not on `<base>`\. To merge them: `git switch <base>` and `git merge small\/<slug>`/);
  const handoff = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', 'handoff', '_small.md'), 'utf8');
  const noRemote = handoff.indexOf('With no remote');
  assert.ok(noRemote > -1 && noRemote < handoff.indexOf('git log origin/<base>'), 'the no-remote skip comes before the commands that need origin');
});

test('the changed default has its proof row, and the router corpus holds the path phrases', () => {
  assert.ok(PROOF_SETTINGS.includes('intake.smallPath'));
  assert.deepEqual(lintProofs(pluginRoot).filter((f) => f.message.includes('intake.smallPath')), []);
  const corpus = JSON.parse(readFileSync(path.join(pluginRoot, 'tests', 'fixtures', 'route-phrases.json'), 'utf8'));
  const withPath = corpus.filter((e) => e.path);
  assert.ok(withPath.filter((e) => e.path === 'small').length >= 2, 'a one-file job and a two-slice job');
  assert.ok(withPath.filter((e) => e.path === 'ask').length >= 2, 'a larger job and an open one keep the path question');
  for (const e of withPath) assert.equal(e.route, '/wf intake', `a path phrase is a new intake: ${e.phrase}`);
});

test('the dispatch prints the small-path line for a new intake, and none for a mode', () => {
  const root = repo();
  try {
    const wf = path.join(pluginRoot, 'skills', 'wf', 'scripts', 'wf.mjs');
    const env = { ...process.env, WF_ACTOR: '', SDLC_DRIVER_PID: '', SDLC_DRIVE_CHILD: '' };
    const r = spawnSync(process.execPath, [wf, 'dispatch', root, 'intake', 'add', 'a', 'footer', 'date'], { encoding: 'utf8', env, windowsHide: true });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^small-path: auto · commit-on=main/m);
    const d = spawnSync(process.execPath, [wf, 'dispatch', root, 'intake', 'add', 'a', 'footer', 'date'], { encoding: 'utf8', env: { ...env, WF_ACTOR: 'lead' }, windowsHide: true });
    assert.match(d.stdout, /^small-path: off/m);
    const m = spawnSync(process.execPath, [wf, 'dispatch', root, 'intake', 'fix', 'the', 'label'], { encoding: 'utf8', env, windowsHide: true });
    assert.doesNotMatch(m.stdout, /small-path:/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
