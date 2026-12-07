// A carried red is named after its test, so a launcher can leave it out of full runs: step check
// --red names the test and keeps the check name for the slice that owes it; carried list --names
// prints only names of the form <binary_id> <test>. And a check takes the commit of a job only
// when the job ran in the checkout of the call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { addCarried, carriedInto, carriedLine, readCarried, runOf, testOf } from '../../lib/carried-reds.mjs';
import { addCheck, readChecks } from '../../lib/slice-checks.mjs';
import { jobFile } from '../../lib/jobs.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');
const CHECK = 'functions changed (take-on, chip, keeper come)';
const RED = 'engine::it keeper_set::depth';

const git = (cwd, ...args) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-C', cwd, ...args], { encoding: 'utf8' });

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-red-names-'));
  git(root, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(root, '.gitignore'), '.ai/\n');
  git(root, 'add', '.gitignore');
  git(root, 'commit', '-q', '-m', 'init');
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\ncurrent-stage: implement\nbranch-strategy: none\n---\n');
  writeFileSync(path.join(dir, '03-slice.md'), '---\nschema: sdlc/v1\ntype: slice-index\nslug: demo\nslices:\n  - slug: two\n    status: in-progress\n  - slug: three\n    status: defined\n---\n');
  writeFileSync(path.join(dir, '04-plan-two.md'), '---\nfiles: [src/keeper.rs]\n---\n## Step-by-Step Plan\n\n1. **A** — x\n');
  const cli = (args, cwd = root) => spawnSync(process.execPath, [wf, ...args], { cwd, encoding: 'utf8', timeout: 90_000 });
  return { root, dir, cli, done: () => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}

test('a name of two words is a test; a check name of more words is not', () => {
  assert.deepEqual(testOf(RED), { binary: 'engine::it', test: 'keeper_set::depth' });
  assert.equal(testOf(CHECK), null);
  assert.equal(testOf(''), null);
  assert.equal(runOf(CHECK, { cargo: true }), null);
  assert.equal(runOf(RED, { cargo: true }), "cargo nextest run -E 'binary_id(=engine::it) & test(=keeper_set::depth)'");
});

test('a red carried under its test name is cleared by the check that found it', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-red-check-'));
  const dir = path.join(root, 'demo');
  mkdirSync(dir, { recursive: true });
  try {
    const e = addCarried(dir, { name: RED, check: CHECK, from: { slug: 'demo', slice: 'two' }, to: { slug: 'demo', slice: 'three' }, reason: 'three rewrites the depth read' }, { now: '2026-12-01T10:00:00Z' });
    assert.equal(e.name, RED);
    assert.equal(e.check, CHECK);
    assert.equal(addCarried(dir, { name: 'a b', check: 'a b', from: { slug: 'demo', slice: 'two' }, to: { slug: 'demo', slice: 'three' }, reason: 'r' }).check, undefined, 'a check of the same name is not kept twice');
    const git2 = { resolve: (n) => n, isAncestor: () => true };
    addCheck(dir, { slice: 'three', name: CHECK, result: 'met', sha: 'c'.repeat(40), proof: { by: 'run', exit: 0 } }, git2);
    const [mine] = carriedInto(dir, 'three', readChecks(dir)).filter((x) => x.name === RED);
    assert.equal(mine.state, 'cleared');
    assert.match(carriedLine(mine), new RegExp(`^${RED} \\(check "functions changed`));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('step check --red carries the test name, and carried list --names prints only tests', () => {
  const f = fixture();
  try {
    let r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', CHECK, '--run', 'exit 1', '--red', RED]);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /--red names the test of a red that --carry-to gives/);
    r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', CHECK, '--run', 'exit 1', '--carry-to', 'three', '--reason', 'three rewrites it', '--red', 'functions (take-on)']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /--red "functions \(take-on\)" is not "<binary_id> <test>"/);
    r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', CHECK, '--run', 'exit 1', '--carry-to', 'three', '--reason', 'three rewrites it', '--red', RED]);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, new RegExp(`carried the test ${RED} to demo:three`));
    const [entry] = readCarried(f.dir);
    assert.equal(entry.name, RED);
    assert.equal(entry.check, CHECK);
    // A carry with no --red keeps the check name, and says that --names leaves it out.
    r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'guard set holds', '--run', 'exit 1', '--carry-to', 'three', '--reason', 'three rewrites it']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /carried list --names leaves it out/);
    r = f.cli(['carried', 'list', f.root, '--names']);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.trim(), RED);
    assert.match(r.stderr, /left out 1 name\(s\) that are no "<binary_id> <test>": "guard set holds"/);
  } finally { f.done(); }
});

test('step check --job refuses a job that ran in another checkout than the one of the call', () => {
  const f = fixture();
  try {
    const wt = path.join(f.root, '..', `${path.basename(f.root)}-wt`);
    assert.equal(git(f.root, 'worktree', 'add', '-q', '-b', 'slice-two', wt).status, 0);
    git(wt, 'commit', '-q', '--allow-empty', '-m', 'slice work');
    const mainHead = git(f.root, 'rev-parse', 'HEAD').stdout.trim();
    const wtHead = git(wt, 'rev-parse', 'HEAD').stdout.trim();
    const job = (id, cwd, head, top) => {
      const file = jobFile(f.root, 'demo', id);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify({ id, state: 'done', exit: 0, head, cwd, ...(top ? { top } : {}), log: path.join(f.root, 'job.log'), command: 'cargo nextest run' }));
    };
    job('J-main', f.root, mainHead, f.root);
    job('J-old', f.root, mainHead, null);
    job('J-wt', wt, wtHead, wt);
    try {
      let r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'end run', '--job', 'J-main', '--checkout', wt]);
      assert.notEqual(r.status, 0);
      assert.match(r.stderr, /the job J-main ran in .*, and this check is of the checkout/);
      assert.match(r.stderr, /talk job --cwd/);
      r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'end run', '--job', 'J-old'], wt);
      assert.notEqual(r.status, 0, 'a job with no top folder is read from its folder; the call from the worktree is its checkout');
      r = f.cli(['step', 'check', f.root, 'demo', 'two', '--name', 'end run', '--job', 'J-wt', '--checkout', wt, '--json']);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(JSON.parse(r.stdout).sha, wtHead);
    } finally { git(f.root, 'worktree', 'remove', '--force', wt); rmSync(wt, { recursive: true, force: true }); }
  } finally { f.done(); }
});
