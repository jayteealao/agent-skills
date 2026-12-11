// Settle, then prove once: a run that proves (a whole full, heavy or golden run, a job of the
// command of a measure) is refused while a held question of the slice waits or a fix branch of it
// is not merged, unless the call gives a reason, which is recorded. Known reds: a red test named
// once does not fail a check again. Several measure checks of one job are judged in one call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { carriedInto, carriedLines, knownRedsOf, readCarried } from '../../lib/carried-reds.mjs';
import { readChecks } from '../../lib/slice-checks.mjs';
import { jobFile } from '../../lib/jobs.mjs';
import { storeFile } from '../../lib/measures.mjs';
import { settledState, provesSuite } from '../../lib/settled.mjs';
import { run as suiteCountHook } from '../../hooks/suite-count.mjs';
import { HookBlock } from '../../lib/hook-runner.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'skills', 'wf', 'scripts', 'wf.mjs');
const MEASURE = 'node -e "console.log(\'speed: 4\'); console.log(\'goals: 2.7\')"';
const FULL = 'node -e "process.exit(0)"';

const git = (cwd, ...args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', cwd, ...args], { encoding: 'utf8' });

function fixture() {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'sdlc-settle-')));
  git(root, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(root, '.gitignore'), '.ai/\n*.log\n');
  git(root, 'add', '.gitignore');
  git(root, 'commit', '-q', '-m', 'init');
  const head = git(root, 'rev-parse', 'HEAD').stdout.trim();
  mkdirSync(path.join(root, '.ai'), { recursive: true });
  writeFileSync(path.join(root, '.ai', 'sdlc-config.json'), JSON.stringify({ testProfile: { fast: { command: 'node -e "1"', estimateSeconds: 1 }, full: { command: FULL, estimateSeconds: 1 } } }));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  const index = (held = []) => writeFileSync(path.join(dir, '00-index.md'), `---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\ncurrent-stage: verify\nbranch-strategy: none\n${held.length ? `open-questions:\n${held.map((q) => `  - key: ${q.key}\n    question: Which way?\n    stage: verify\n${q.slice ? `    slice: ${q.slice}\n` : ''}`).join('')}` : ''}---\n`);
  index();
  writeFileSync(path.join(dir, '03-slice.md'), '---\nschema: sdlc/v1\ntype: slice-index\nslug: demo\nslices:\n  - slug: two\n    status: in-progress\n    affects:\n      - measure: speed\n        role: attack\n      - measure: goals\n        role: attack\n  - slug: three\n    status: defined\n---\n');
  writeFileSync(storeFile(dir), JSON.stringify({ schema: 'sdlc/v1', type: 'measures', measures: [
    { id: 'speed', says: 'A match runs at a real speed.', proof: { command: MEASURE, field: 'speed' }, band: [3, 5], roles: ['attack'] },
    { id: 'goals', says: 'A match ends with a real number of goals.', proof: { command: MEASURE, field: 'goals' }, band: [2.6, 2.8], roles: ['attack'] },
  ] }));
  const running = () => writeFileSync(path.join(dir, 'progress.json'), JSON.stringify({ status: 'running', stage: 'verify', slice: 'two', updatedAt: new Date().toISOString() }));
  const job = (id, { exit = 0, log = '', command = 'npm run guards', startedAt = null, endedAt = null }) => {
    const file = jobFile(root, 'demo', id);
    mkdirSync(path.dirname(file), { recursive: true });
    const logFile = path.join(root, `${id}.log`);
    writeFileSync(logFile, log);
    writeFileSync(file, JSON.stringify({ id, state: 'done', exit, head, cwd: root, top: root, log: logFile, command, ...(startedAt ? { startedAt, endedAt } : {}) }));
  };
  const cli = (args) => spawnSync(process.execPath, [wf, ...args], { cwd: root, encoding: 'utf8', timeout: 90_000 });
  const counted = () => {
    const file = path.join(root, '.ai', 'run', 'demo', 'suite-runs.jsonl');
    return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  };
  return { root, dir, head, index, running, job, cli, counted, done: () => { cli(['talk', 'jobs', root, 'demo', '--stop']); rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); } };
}

test('settled: a held question of the slice or of the workflow, or a fix branch HEAD lacks, keeps the work open', () => {
  const f = fixture();
  try {
    assert.deepEqual(settledState(f.dir, { slug: 'demo', slice: 'two', checkout: f.root }), { settled: true, held: [], branches: [] });
    f.index([{ key: 'pace', slice: 'three' }]);
    assert.equal(settledState(f.dir, { slug: 'demo', slice: 'two', checkout: f.root }).settled, true, 'a question of another slice does not block this one');
    f.index([{ key: 'pace' }]);
    assert.deepEqual(settledState(f.dir, { slug: 'demo', slice: 'two', checkout: f.root }).held, ['pace'], 'a question of the whole workflow blocks every slice');
    f.index();
    git(f.root, 'branch', 'fix/demo/two/a');
    assert.equal(settledState(f.dir, { slug: 'demo', slice: 'two', checkout: f.root }).settled, true, 'a fix branch that HEAD holds is merged');
    git(f.root, 'checkout', '-q', 'fix/demo/two/a');
    git(f.root, 'commit', '-q', '--allow-empty', '-m', 'fix');
    git(f.root, 'checkout', '-q', 'main');
    assert.deepEqual(settledState(f.dir, { slug: 'demo', slice: 'two', checkout: f.root }).branches, ['fix/demo/two/a']);
    assert.equal(settledState(f.dir, { slug: 'demo', slice: 'three', checkout: f.root }).settled, true);
    // The fast suite is a screen; full, heavy and golden prove, and so does a fast suite over the long budget.
    assert.equal(provesSuite({}, 'fast'), false);
    assert.equal(provesSuite({}, 'full'), true);
    assert.equal(provesSuite({ fast: { command: 'x', estimateSeconds: 900 }, budget: { long: 600 } }, 'fast'), true);
  } finally { f.done(); }
});

test('profile run: a whole full run is refused while a question waits, runs with a reason that is recorded, and runs freely once settled', () => {
  const f = fixture();
  try {
    f.running();
    f.index([{ key: 'pace', slice: 'two' }]);
    let r = f.cli(['profile', 'run', f.root, 'full']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /the whole run of the full suite proves the work of the stage, and the work is not settled: the held question pace still waits/);
    assert.equal(f.counted().length, 0, 'a refused run is not counted');
    // A screen runs while the work settles.
    r = f.cli(['profile', 'run', f.root, 'fast']);
    assert.equal(r.status, 0, r.stderr);
    r = f.cli(['profile', 'run', f.root, 'full', '--reason', 'the person asked for the figure now']);
    assert.equal(r.status, 0, r.stderr);
    const line = f.counted().find((l) => l.event === 'unsettled');
    assert.deepEqual([line.via, line.reason, line.held, line.slice], ['profile run', 'the person asked for the figure now', ['pace'], 'two']);
    // Settled: the next run needs no reason (a code change keeps the receipt from covering it).
    f.index();
    writeFileSync(path.join(f.root, 'a.js'), 'x\n');
    git(f.root, 'add', 'a.js');
    git(f.root, 'commit', '-q', '-m', 'fix');
    r = f.cli(['profile', 'run', f.root, 'full']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(f.counted().filter((l) => l.event === 'unsettled').length, 1);
  } finally { f.done(); }
});

test('the shell hook refuses a whole full run on unsettled work without `# wf: reason`', async () => {
  const f = fixture();
  try {
    f.running();
    f.index([{ key: 'pace', slice: 'two' }]);
    const input = (command) => ({ tool_name: 'Bash', tool_input: { command }, cwd: f.root });
    await assert.rejects(suiteCountHook(input(FULL)), HookBlock);
    await suiteCountHook(input(`${FULL}  # wf: reason the person asked`));
    assert.equal(f.counted().filter((l) => l.event === 'unsettled' && l.via === 'shell').length, 1);
    await suiteCountHook(input('node -e "1"'));
  } finally { f.done(); }
});

test('talk job: a job of a measure command on unsettled work needs a reason, which the job keeps', () => {
  const f = fixture();
  try {
    f.index([{ key: 'pace', slice: 'two' }]);
    let r = f.cli(['talk', 'job', f.root, 'demo', '--as', 'verify:two', '--name', 'calib', '--json', '--', MEASURE]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /the run of the measure speed proves the work of the stage/);
    r = f.cli(['talk', 'job', f.root, 'demo', '--as', 'verify:two', '--name', 'calib', '--reason', 'a pilot for the timing', '--json', '--', MEASURE]);
    assert.equal(r.status, 0, r.stderr);
    const job = JSON.parse(r.stdout);
    f.cli(['talk', 'wait', f.root, 'demo', '--as', 'verify:two', '--job', job.id, '--seconds', '60']);
    assert.deepEqual(job.unsettled, { reason: 'a pilot for the timing', held: ['pace'] });
    assert.equal(f.counted().find((l) => l.event === 'unsettled').via, 'talk job');
    // Another slice is settled, and a command that proves nothing never asks.
    r = f.cli(['talk', 'job', f.root, 'demo', '--as', 'verify:three', '--name', 'calib', '--json', '--', MEASURE]);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).unsettled, undefined);
    f.cli(['talk', 'wait', f.root, 'demo', '--as', 'verify:three', '--job', JSON.parse(r.stdout).id, '--seconds', '60']);
    r = f.cli(['talk', 'job', f.root, 'demo', '--as', 'verify:two', '--name', 'lint', '--json', '--', 'node -e "1"']);
    assert.equal(r.status, 0, r.stderr);
    f.cli(['talk', 'wait', f.root, 'demo', '--as', 'verify:two', '--job', JSON.parse(r.stdout).id, '--seconds', '60']);
  } finally { f.done(); }
});

test('known reds: named once, a run whose only reds are known meets its check; another red does not', () => {
  const f = fixture();
  try {
    f.job('J-1', { exit: 1, log: 'ok 1 - parser\nnot ok 2 - net retries\n' });
    const check = (job, ...more) => f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'guard set', '--job', job, '--json', ...more]);
    let r = check('J-1');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).result, 'not-met');
    r = check('J-1', '--known', 'net retries');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /--known needs --reason/);
    r = check('J-1', '--known', 'parser', '--reason', 'flaky');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /parser is no red test of this run \(its red tests: net retries\)/);
    // The same ended job, with the red named known: met, and no run is made again.
    r = check('J-1', '--known', 'net retries', '--reason', 'flaky on the shared runner');
    assert.equal(r.status, 0, r.stderr);
    let row = JSON.parse(r.stdout);
    assert.deepEqual([row.result, row.proof.exit, row.proof.known], ['met', 1, ['net retries']]);
    assert.deepEqual(knownRedsOf(f.dir, 'two').map((e) => [e.name, e.reason, e.check]), [['net retries', 'flaky on the shared runner', 'guard set']]);
    assert.deepEqual(carriedInto(f.dir, 'two', readChecks(f.dir)), [], 'a known red is never owed');
    assert.match(carriedLines(f.dir, 'two', readChecks(f.dir)).join('\n'), /known red: net retries \(flaky on the shared runner\)/);
    // A later run with the same red: met without --known.
    f.job('J-2', { exit: 1, log: 'not ok 1 - net retries\n' });
    row = JSON.parse(check('J-2').stdout);
    assert.deepEqual([row.result, row.proof.known], ['met', ['net retries']]);
    // A run with another red is not met.
    f.job('J-3', { exit: 1, log: 'not ok 1 - net retries\nnot ok 2 - real bug\n' });
    assert.equal(JSON.parse(check('J-3').stdout).result, 'not-met');
    // Named once: a second --known of the same test writes nothing.
    check('J-1', '--known', 'net retries', '--reason', 'again');
    assert.equal(readCarried(f.dir).filter((e) => e.kind === 'known').length, 1);
    const st = f.cli(['status', f.root, 'demo']);
    assert.match(st.stdout, /known red of two: net retries/);
  } finally { f.done(); }
});

test('several measure checks of one job are judged in one call; a measure command that ran long is a job again', () => {
  const f = fixture();
  try {
    f.job('J-m', { log: 'speed: 4\ngoals: 3.1\n', command: MEASURE });
    let r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'measure:speed', '--name', 'measure:goals', '--json']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /several --name record the checks of one job: give --job <id>/);
    r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'measure:speed', '--name', 'measure:goals', '--job', 'J-m', '--json']);
    assert.equal(r.status, 0, r.stderr);
    const rows = JSON.parse(r.stdout);
    assert.deepEqual(rows.map((x) => [x.name, x.result, x.proof.value]), [['measure:speed', 'met', 4], ['measure:goals', 'not-met', 3.1]]);
    // The last job of the command took 20 minutes: --run would only hit the cap, so it is refused.
    f.job('J-long', { log: 'speed: 4\n', command: MEASURE, startedAt: '2026-12-11T10:00:00Z', endedAt: '2026-12-11T10:20:00Z' });
    r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'measure:speed']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /ran 20 minutes as the job J-long/);
  } finally { f.done(); }
});
