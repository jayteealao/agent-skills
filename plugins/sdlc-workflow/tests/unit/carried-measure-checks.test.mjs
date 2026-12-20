// A carried check through the skill wrapper that agents run: a carry of a measure never runs its
// command by default; a base where the measure is out of its band proves a red carried from the
// base; re-pointing a carried red moves it out of the slice that took it before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { carriedInto, carriedOutOf, readCarried } from '../../lib/carried-reds.mjs';
import { readChecks } from '../../lib/slice-checks.mjs';
import { jobFile } from '../../lib/jobs.mjs';
import { storeFile } from '../../lib/measures.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'skills', 'wf', 'scripts', 'wf.mjs');
const COMMAND = 'node -e "require(\'fs\').writeFileSync(\'ran.txt\', \'x\'); console.log(3.4)"';
const GOALS = { id: 'goals-per-match', says: 'A match ends with a real number of goals.', proof: { command: COMMAND }, band: [2.6, 2.8], roles: ['attack'] };

const git = (cwd, ...args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', cwd, ...args], { encoding: 'utf8' });

function fixture() {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'sdlc-carried-measure-')));
  git(root, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(root, '.gitignore'), '.ai/\nran.txt\n*.log\n');
  git(root, 'add', '.gitignore');
  git(root, 'commit', '-q', '-m', 'init');
  const base = git(root, 'rev-parse', 'HEAD').stdout.trim();
  git(root, 'commit', '-q', '--allow-empty', '-m', 'slice work');
  const head = git(root, 'rev-parse', 'HEAD').stdout.trim();
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\ncurrent-stage: implement\nbranch-strategy: none\n---\n');
  writeFileSync(path.join(dir, '03-slice.md'), '---\nschema: sdlc/v1\ntype: slice-index\nslug: demo\nslices:\n  - slug: two\n    status: in-progress\n    affects:\n      - measure: goals-per-match\n        role: attack\n  - slug: three\n    status: defined\n  - slug: four\n    status: defined\n---\n');
  writeFileSync(storeFile(dir), JSON.stringify({ schema: 'sdlc/v1', type: 'measures', measures: [GOALS] }));
  const job = (id, { at, exit = 0, value, command = COMMAND }) => {
    const file = jobFile(root, 'demo', id);
    mkdirSync(path.dirname(file), { recursive: true });
    const log = path.join(root, `${id}.log`);
    writeFileSync(log, `goals ${value}\n`);
    writeFileSync(file, JSON.stringify({ id, state: 'done', exit, head: at, cwd: root, top: root, log, command }));
  };
  const cli = (args) => spawnSync(process.execPath, [wf, ...args], { cwd: root, encoding: 'utf8', timeout: 90_000 });
  return { root, dir, base, head, job, cli, done: () => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}

test('a carried measure with no proof is refused, and its command does not run', () => {
  const f = fixture();
  try {
    for (const carry of [['--carry-to', 'three', '--reason', 'three retunes the shots'], ['--carried-from', f.base]]) {
      const r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'measure:goals-per-match', ...carry]);
      assert.notEqual(r.status, 0);
      assert.match(r.stderr, /give --job <id> or --result not-met --sha <sha>/);
    }
    assert.equal(existsSync(path.join(f.root, 'ran.txt')), false, 'the command of the measure did not run');
    assert.deepEqual(readChecks(f.dir), []);
    // With no carry, the check runs its command (in the shell of the agent, with a time box).
    const r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'measure:goals-per-match', '--json']);
    assert.equal(r.status, 0, r.stderr);
    const row = JSON.parse(r.stdout);
    assert.deepEqual([row.result, row.proof.by, row.proof.value], ['not-met', 'run', 3.4]);
    assert.equal(typeof row.proof.shell, 'string');
    assert.equal(existsSync(path.join(f.root, 'ran.txt')), true);
  } finally { f.done(); }
});

test('a measure out of its band at the base is a red carried from the base, though its command exits 0', () => {
  const f = fixture();
  try {
    f.job('J-head', { at: f.head, value: 3.4 });
    f.job('J-in-band', { at: f.base, value: 2.7 });
    f.job('J-other', { at: f.base, value: 3.4, command: 'node other.js' });
    f.job('J-red', { at: f.base, value: 3.4 });
    const check = (baseJob) => f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'measure:goals-per-match', '--job', 'J-head', '--carried-from', f.base, '--base-job', baseJob, '--json']);
    let r = check('J-in-band');
    assert.notEqual(r.status, 0, 'a base inside the band is no red at the base');
    assert.match(r.stderr, /needs --base-job, a job that ran the same check at the base commit and failed there/);
    r = check('J-other');
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /the base job J-other ran node other\.js/);
    r = check('J-red');
    assert.equal(r.status, 0, r.stderr);
    const row = JSON.parse(r.stdout);
    assert.equal(row.result, 'not-met');
    assert.equal(row.carried.base, f.base);
    assert.equal(row.carried.job, 'J-red');
  } finally { f.done(); }
});

test('each red test of one check goes to its own slice; the same test carried again moves alone', () => {
  const f = fixture();
  try {
    const carry = (red, to, ...more) => { const r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'guards', '--carry-to', to, '--red', red, '--reason', `${to} owns it`, '--json', ...more]); assert.equal(r.status, 0, r.stdout + r.stderr); return JSON.parse(r.stdout); };
    const into = (s) => carriedInto(f.dir, s, readChecks(f.dir)).map((e) => e.name);
    carry('core gap', 'three', '--run', 'exit 1');
    const row = carry('core depth', 'four', '--run', 'exit 1');
    assert.deepEqual(row.carried.tests.map((t) => [t.test, t.to]), [['core gap', 'three'], ['core depth', 'four']]);
    assert.deepEqual([into('three'), into('four')], [['core gap'], ['core depth']]);
    assert.deepEqual(carriedOutOf(readChecks(f.dir), 'two').map((r) => [r.name, r.to]), [['core gap', 'three'], ['core depth', 'four']]);
    carry('core gap', 'four');
    assert.deepEqual([into('three'), into('four')], [[], ['core depth', 'core gap']]);
    // A row of an older release holds one slice and no test: the entry of that slice names the test.
    const file = path.join(f.dir, 'slice-checks.jsonl');
    writeFileSync(file, `${JSON.stringify({ ...readChecks(f.dir).at(-1), carried: { to: 'four', reason: 'x' } })}\n`);
    const after = carry('core press', 'three');
    assert.deepEqual(after.carried.tests.map((t) => [t.test, t.to]), [['core depth', 'four'], ['core gap', 'four'], ['core press', 'three']]);
    assert.deepEqual([into('three'), into('four')], [['core press'], ['core depth', 'core gap']]);
  } finally { f.done(); }
});

test('carrying a red on to another slice moves it; the change of owner needs no new run', () => {
  const f = fixture();
  try {
    const name = 'guard set holds';
    let r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', name, '--run', 'exit 1', '--carry-to', 'three', '--reason', 'three rewrites the guard']);
    assert.equal(r.status, 0, r.stderr);
    const first = readChecks(f.dir).at(-1);
    assert.equal(carriedInto(f.dir, 'three', readChecks(f.dir)).length, 1);
    // No --run, --job or --result: the carried row keeps its result and commit.
    r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', name, '--carry-to', 'four', '--reason', 'four owns the guard now', '--json']);
    assert.equal(r.status, 0, r.stderr);
    const row = JSON.parse(r.stdout);
    assert.deepEqual([row.result, row.sha, row.carried.to], ['not-met', first.sha, 'four']);
    assert.deepEqual(carriedInto(f.dir, 'three', readChecks(f.dir)), [], 'the red left the slice that took it before');
    const [moved] = carriedInto(f.dir, 'four', readChecks(f.dir));
    assert.equal(moved.name, name);
    assert.deepEqual(moved.moves.map((m) => [m.from, m.to, m.why]), [['demo/three', 'demo/four', 'four owns the guard now']]);
    assert.ok(readCarried(f.dir).some((e) => e.dropped === 'carried on to demo:four' && e.to === 'three'));
    // A check that was never carried still needs its run.
    r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'another', '--carry-to', 'four', '--reason', 'x']);
    assert.notEqual(r.status, 0);
  } finally { f.done(); }
});
