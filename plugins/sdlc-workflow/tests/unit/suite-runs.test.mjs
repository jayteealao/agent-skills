// lib/suite-runs.mjs, lib/test-select.mjs and the suite-count hook: the receipts cover code, a
// partly covered suite reruns what failed and what changed, the selector of each runner, and the
// count of the whole runs of a stage.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { coveredAt, failedTests, noteWholeRun, closeWholeRuns, wholeRunsOf, wholeSuiteOf, writeSuiteReceipt, runningStage } from '../../lib/suite-runs.mjs';
import { affectedTests, runnerOf, suiteEnv } from '../../lib/test-select.mjs';
import { bareSuiteChecks } from '../../lib/slice-checks.mjs';
import { STEPS_HISTORY_FILE } from '../../lib/steps.mjs';
import { suiteCountVerdict } from '../../hooks/suite-count.mjs';

function repo(files = { 'a.js': 'export const a = 1;\n' }, profile = { fast: { command: 'npm test', estimateSeconds: 1 } }) {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-suite-runs-'));
  const git = (...a) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...a], { encoding: 'utf8' }).trim();
  git('init', '-q');
  const write = (rel, text) => { mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); writeFileSync(path.join(root, rel), text); };
  for (const [rel, text] of Object.entries(files)) write(rel, text);
  write('.ai/sdlc-config.json', `${JSON.stringify({ testProfile: profile }, null, 2)}\n`);
  git('add', '-A');
  git('commit', '-q', '-m', 'init');
  const commit = (rel, text) => { write(rel, text); git('add', '-A'); git('commit', '-q', '-m', rel); return git('rev-parse', 'HEAD'); };
  return { root, git, write, commit, head: () => git('rev-parse', 'HEAD'), done: () => rmSync(root, { recursive: true, force: true }) };
}

test('coveredAt: a green receipt at HEAD covers; prose after it still covers; a code change makes it partly covered', () => {
  const r = repo();
  try {
    assert.equal(coveredAt(r.root, 'fast').state, 'not');
    writeSuiteReceipt(r.root, { suite: 'fast', command: 'npm test', sha: r.head(), result: 'pass', dirty: [] });
    assert.equal(coveredAt(r.root, 'fast').state, 'covered');
    assert.equal(coveredAt(r.root, 'fast', null, { command: 'npm run other' }).state, 'not', 'a receipt of another command covers nothing');
    r.commit('README.md', 'docs\n');
    assert.equal(coveredAt(r.root, 'fast').state, 'covered', 'an older commit with no code change since covers');
    r.commit('a.js', 'export const a = 2;\n');
    const c = coveredAt(r.root, 'fast');
    assert.equal(c.state, 'partly');
    assert.deepEqual(c.changed, ['a.js']);
    // An uncommitted change counts too.
    writeSuiteReceipt(r.root, { suite: 'fast', command: 'npm test', sha: r.head(), result: 'pass', dirty: [] });
    assert.equal(coveredAt(r.root, 'fast').state, 'covered');
    r.write('b.js', 'x\n');
    r.git('add', 'b.js');
    assert.deepEqual(coveredAt(r.root, 'fast').changed, ['b.js']);
  } finally { r.done(); }
});

test('coveredAt: a red receipt is partly covered with its failed tests', () => {
  const r = repo();
  try {
    writeSuiteReceipt(r.root, { suite: 'fast', command: 'npm test', sha: r.head(), result: 'fail', failed: ['adds two'], dirty: [] });
    const c = coveredAt(r.root, 'fast');
    assert.equal(c.state, 'partly');
    assert.deepEqual(c.failed, ['adds two']);
    assert.deepEqual(c.changed, []);
  } finally { r.done(); }
});

test('failedTests names the failed tests of each runner', () => {
  assert.deepEqual(failedTests('ok 1 - a\nnot ok 2 - adds two\n'), ['adds two']);
  assert.deepEqual(failedTests('test math::adds ... FAILED\ntest math::subs ... ok\n'), ['math::adds']);
  assert.deepEqual(failedTests('        FAIL [   0.004s] core tests::adds\n'), ['core tests::adds']);
  assert.deepEqual(failedTests('MathTest > adds() FAILED\n'), ['MathTest > adds()']);
  assert.deepEqual(failedTests('FAILED tests/test_a.py::test_adds - assert 1 == 2\n'), ['tests/test_a.py::test_adds']);
  assert.deepEqual(failedTests('--- FAIL: TestAdds (0.00s)\n'), ['TestAdds']);
  // bun, with the lines of a child run and its summary around it.
  assert.deepEqual(failedTests('(pass) opens [2.10ms]\r\n(fail) with the stand-in > Stop ends a turn [5004.30ms]\r\n 12 pass\n 1 fail\n'), ['with the stand-in > Stop ends a turn']);
  // A test that nextest ends at its time limit is a failed test of the run.
  assert.deepEqual(failedTests('     TIMEOUT [1200.034s] (3/9) engine::it measures::gap\n        PASS [   0.004s] core tests::adds\n        SLOW [> 60.000s] core tests::subs\n'), ['engine::it measures::gap']);
  // A launcher that lists its reds; the lines after the block are not reds.
  assert.deepEqual(failedTests('ran 40\nfailing (2):\n   engine::it unit::a\n   engine::it unit::b\n\n   total time\n'), ['engine::it unit::a', 'engine::it unit::b']);
  assert.deepEqual(failedTests('  core tests::adds\n  core tests::subs\n'), []);
});

test('wholeSuiteOf: the unfiltered suite command is a whole run; a filtered one is not', () => {
  const p = { fast: { command: 'npm test' }, full: { command: 'cargo test --workspace' }, affected: { command: 'npm run affected' } };
  assert.equal(wholeSuiteOf(p, 'npm test'), 'fast');
  assert.equal(wholeSuiteOf(p, 'cd x && npm test 2>&1 | tail -5'), 'fast');
  assert.equal(wholeSuiteOf(p, 'npm test -- a.test.js'), null);
  assert.equal(wholeSuiteOf(p, 'cargo test --workspace  # wf: reason the lockfile moved'), 'full');
  assert.equal(wholeSuiteOf(p, 'cargo test --workspace -p core'), null);
  assert.equal(wholeSuiteOf(p, 'npm run affected'), null, 'affected selects: never a whole run');
});

test('the suite-count hook warns at the third whole run of a stage and blocks the fourth without a reason', () => {
  const r = repo();
  try {
    assert.equal(suiteCountVerdict(r.root, 'npm test'), null, 'no stage runs: nothing is counted');
    r.write('.ai/workflows/demo/progress.json', JSON.stringify({ stage: 'verify', slice: 'api', status: 'running', updatedAt: new Date().toISOString() }));
    assert.deepEqual(runningStage(r.root), { slug: 'demo', stage: 'verify', slice: 'api', step: null, run: null });
    const go = (cmd) => { const v = suiteCountVerdict(r.root, cmd); if (v.allow) noteWholeRun(r.root, { suite: v.suite, command: cmd, via: 'shell', reason: v.reason, stage: v.stage }); return v; };
    assert.equal(go('npm test').warn, false);
    assert.equal(go('npm test').warn, false);
    const third = go('npm test');
    assert.equal(third.allow, true);
    assert.equal(third.warn, true);
    assert.match(third.message, /profile covered/);
    const fourth = suiteCountVerdict(r.root, 'npm test');
    assert.equal(fourth.allow, false);
    assert.match(fourth.message, /# wf: reason/);
    assert.equal(go('npm test  # wf: reason a new dependency').allow, true);
    assert.equal(suiteCountVerdict(r.root, 'npm test -- a.test.js'), null, 'a filtered run is not counted');
    // The end of the stage starts the count again.
    assert.equal(closeWholeRuns(r.root, 'demo', 'verify', 'api'), 4);
    assert.equal(wholeRunsOf(r.root, 'demo', 'verify', 'api').length, 0);
  } finally { r.done(); }
});

test('affectedTests: cargo and nextest select the crates of the files with -p', () => {
  const r = repo({
    'Cargo.toml': '[workspace]\nmembers = ["crates/*"]\n',
    'crates/core/Cargo.toml': '[package]\nname = "core"\nversion = "0.1.0"\n',
    'crates/core/src/lib.rs': '',
    'crates/cli/Cargo.toml': '[package]\nname = "app-cli"\n',
    'crates/cli/src/main.rs': '',
  });
  try {
    const files = ['crates/core/src/lib.rs', 'crates/cli/src/main.rs', 'README.md'];
    const cargo = affectedTests(r.root, files, { profile: { fast: { command: 'cargo test --workspace' } } });
    assert.equal(cargo.runner, 'cargo');
    assert.equal(cargo.command, 'cargo test -p app-cli -p core');
    const nextest = affectedTests(r.root, files, { profile: { affected: { command: 'cargo nextest run --workspace' } } });
    assert.equal(nextest.command, 'cargo nextest run --no-fail-fast -p app-cli -p core');
    assert.doesNotMatch(nextest.command, /-E/);
  } finally { r.done(); }
});

test('affectedTests: gradle runs the test classes of the files, per module', () => {
  const r = repo({
    'settings.gradle.kts': '',
    'app/build.gradle.kts': '',
    'app/src/main/kotlin/com/x/Cart.kt': '',
    'app/src/test/kotlin/com/x/CartTest.kt': '',
    'app/src/main/kotlin/com/x/Other.kt': '',
    'lib/build.gradle.kts': '',
    'lib/src/test/kotlin/com/x/PriceTest.kt': '',
  });
  try {
    const p = { profile: { fast: { command: './gradlew testDebugUnitTest' } } };
    assert.equal(runnerOf('./gradlew testDebugUnitTest'), 'gradle');
    const one = affectedTests(r.root, ['app/src/main/kotlin/com/x/Cart.kt', 'lib/src/test/kotlin/com/x/PriceTest.kt'], p);
    assert.equal(one.command, "./gradlew :app:testDebugUnitTest --tests *CartTest :lib:testDebugUnitTest --tests *PriceTest");
    const all = affectedTests(r.root, ['app/src/main/kotlin/com/x/Other.kt'], p);
    assert.equal(all.command, './gradlew :app:testDebugUnitTest', 'a file with no test class runs its module');
  } finally { r.done(); }
});

test('affectedTests: node --test runs the test files that import a changed file', () => {
  const r = repo({
    'lib/cart.mjs': 'export const c = 1;\n',
    'lib/price.mjs': 'export const p = 1;\n',
    'tests/cart.test.mjs': "import { c } from '../lib/cart.mjs';\n",
    'tests/price.test.mjs': "import { p } from '../lib/price.mjs';\n",
  });
  try {
    const sel = affectedTests(r.root, ['lib/cart.mjs'], { profile: { fast: { command: 'node --test tests/' } } });
    assert.equal(sel.runner, 'node');
    assert.equal(sel.command, 'node --test tests/cart.test.mjs');
    assert.equal(affectedTests(r.root, ['docs/a.md'], { profile: { fast: { command: 'node --test' } } }).command, null);
  } finally { r.done(); }
});

test('affectedTests: an affected command that reads SDLC_BASE runs as the profile gives it', () => {
  const sel = affectedTests('.', ['src/a.py'], { profile: { affected: { command: 'pytest $(git diff --name-only "$SDLC_BASE")' } } });
  assert.equal(sel.command, 'pytest $(git diff --name-only "$SDLC_BASE")');
});

test('affectedTests: another runner falls back to the affected command of the profile', () => {
  const sel = affectedTests('.', ['src/a.rb'], { profile: { affected: { command: 'bundle exec rspec spec/fast' } } });
  assert.equal(sel.runner, null);
  assert.equal(sel.command, 'bundle exec rspec spec/fast');
});

test('suiteEnv: the base is the commit before the first step of the slice, and the files changed from it', () => {
  const r = repo();
  try {
    const before = r.head();
    const step = r.commit('b.js', 'b\n');
    r.commit('c.js', 'c\n');
    r.write('.ai/workflows/demo/steps.jsonl', `${JSON.stringify({ slice: 'api', event: 'done', step: 1, sha: step })}\n`);
    const env = suiteEnv(r.root, { slug: 'demo', slice: 'api' });
    assert.equal(env.SDLC_BASE, before);
    assert.deepEqual(env.SDLC_CHANGED_FILES.split('\n'), ['b.js', 'c.js']);
    assert.equal(suiteEnv(r.root).SDLC_BASE, r.head(), 'no slice: the base is HEAD');
  } finally { r.done(); }
});

test('suiteEnv: a complete slice whose step rows moved to the history still finds its first step', () => {
  const r = repo();
  try {
    const before = r.head();
    const step = r.commit('b.js', 'b\n');
    r.write('.ai/workflows/demo/steps.jsonl', '');
    const rows = [{ slice: 'api', event: 'done', step: 1, sha: step }, { slice: 'api', event: 'complete' }];
    r.write(`.ai/workflows/demo/${STEPS_HISTORY_FILE}`, rows.map((x) => `${JSON.stringify(x)}\n`).join(''));
    const env = suiteEnv(r.root, { slug: 'demo', slice: 'api' });
    assert.equal(env.SDLC_BASE, before);
    assert.deepEqual(env.SDLC_CHANGED_FILES.split('\n'), ['b.js']);
  } finally { r.done(); }
});

test('bareSuiteChecks: a slice check that is a whole suite command is named; a filtered one is not', () => {
  const profile = { fast: { command: 'cargo test --workspace' }, budget: { slice: 60 } };
  const plan = (cmd) => `## Slice Checks\n\n- the tests: \`${cmd}\`\n\n## Packet Checks\n`;
  assert.equal(bareSuiteChecks(plan('cargo test --workspace'), profile).length, 1);
  assert.deepEqual(bareSuiteChecks(plan('cargo test -p core'), profile), []);
  assert.deepEqual(bareSuiteChecks(plan('cargo test --workspace -p core'), profile), []);
  assert.deepEqual(bareSuiteChecks('## Step-by-Step Plan\n\n1. x\n', profile), []);
});
