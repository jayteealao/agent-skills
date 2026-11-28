// The suite receipts through the CLI: a suite that a green run covers does not run again in a
// later stage, implement leaves no red test behind, a fourth whole run of a stage needs a reason,
// a whole run inside a step is named, and a plan's slice check names its filter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');
const node = JSON.stringify(process.execPath);
// A suite that counts its runs in .ai/runs-<name>.txt, and passes or fails.
const suite = (name, code = 0, out = '') => `${node} -e "require('fs').appendFileSync('.ai/runs-${name}.txt','x');${out ? `console.log('${out}');` : ''}process.exit(${code})"`;

function fixture(profile, plan = '## Step-by-Step Plan\n\n1. **Add the key** — files: `src/a.js`. Done when: it parses.\n') {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-coverage-'));
  const git = (...args) => spawnSync('git', ['-C', root, '-c', 'user.email=t@example.com', '-c', 'user.name=T', ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(path.join(root, 'src'), { recursive: true });
  mkdirSync(dir, { recursive: true });
  const doc = (name, fm, body = '') => writeFileSync(path.join(dir, name), `---\n${fm}\n---\n${body}`);
  doc('00-index.md', 'schema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\ncurrent-stage: implement\nbranch-strategy: none');
  doc('03-slice.md', 'schema: sdlc/v1\ntype: slice-index\nslug: demo\nslices:\n  - slug: api\n    status: in-progress');
  doc('03-slice-api.md', 'schema: sdlc/v1\ntype: slice\nslug: demo\nslice-slug: api');
  doc('04-plan-api.md', 'schema: sdlc/v1\ntype: plan\nslug: demo\nslice-slug: api', plan);
  doc('05-implement-api.md', 'schema: sdlc/v1\ntype: implement\nslug: demo\nslice-slug: api\nstatus: complete');
  writeFileSync(path.join(root, '.ai', 'sdlc-config.json'), `${JSON.stringify({ testProfile: profile }, null, 2)}\n`);
  writeFileSync(path.join(root, 'src', 'a.js'), 'export const a = 1;\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'first');
  const cli = (...args) => spawnSync(process.execPath, [wf, ...args], { cwd: root, encoding: 'utf8', timeout: 90_000 });
  const runs = (name) => { const f = path.join(root, '.ai', `runs-${name}.txt`); return existsSync(f) ? readFileSync(f, 'utf8').length : 0; };
  const progress = (stage, extra = {}) => writeFileSync(path.join(dir, 'progress.json'), JSON.stringify({ stage, slice: 'api', status: 'running', updatedAt: new Date().toISOString(), ...extra }));
  return { root, dir, git, doc, cli, runs, progress, done: () => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}

test('implement leaves a green receipt, and a verify at the same commit runs no whole suite again', () => {
  const f = fixture({ fast: { command: suite('fast'), estimateSeconds: 1 } });
  try {
    f.progress('implement');
    let r = f.cli('receipt', f.root, 'demo', 'api', '--json');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(f.runs('fast'), 1);
    // The verify of the slice at the same code.
    f.progress('verify');
    r = f.cli('profile', 'covered', f.root, 'fast');
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /^fast: covered/);
    r = f.cli('profile', 'run', f.root, 'fast', '--json');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).covered, true);
    assert.equal(f.runs('fast'), 1, 'the covered suite did not run again');
    // A second receipt reuses it too; a code change makes the suite run.
    assert.equal(f.cli('receipt', f.root, 'demo', 'api').status, 0);
    assert.equal(f.runs('fast'), 1);
    writeFileSync(path.join(f.root, 'src', 'a.js'), 'export const a = 2;\n');
    f.git('commit', '-qam', 'fix');
    r = f.cli('profile', 'covered', f.root, 'fast', '--json');
    assert.equal(r.status, 1);
    assert.deepEqual(JSON.parse(r.stdout).changed, ['src/a.js']);
    assert.equal(f.cli('profile', 'run', f.root, 'fast').status, 0);
    assert.equal(f.runs('fast'), 2);
  } finally { f.done(); }
});

test('record stage-done implement refuses a red suite at HEAD until each red test is settled', () => {
  const f = fixture({ fast: { command: suite('fast', 1, 'not ok 1 - adds two'), estimateSeconds: 1 } });
  try {
    let r = f.cli('profile', 'run', f.root, 'fast', '--json');
    assert.equal(r.status, 1);
    assert.deepEqual(JSON.parse(r.stdout).failed, ['adds two']);
    r = f.cli('record', 'stage-done', f.root, 'demo', 'implement', 'api');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /leaves red tests: the fast suite is red at HEAD, and red-tests does not settle adds two/);
    f.doc('05-implement-api.md', 'schema: sdlc/v1\ntype: implement\nslug: demo\nslice-slug: api\nstatus: complete\nred-tests:\n  - test: adds two\n    outcome: deferred');
    r = f.cli('record', 'stage-done', f.root, 'demo', 'implement', 'api');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /deferred and names no fixed-by/);
    f.doc('05-implement-api.md', 'schema: sdlc/v1\ntype: implement\nslug: demo\nslice-slug: api\nstatus: complete\nred-tests:\n  - test: adds two\n    outcome: deferred\n    fixed-by: slice totals');
    r = f.cli('record', 'stage-done', f.root, 'demo', 'implement', 'api');
    assert.equal(r.status, 0, r.stderr);
  } finally { f.done(); }
});

test('profile run refuses a fourth whole run in one stage without a reason, and stage-done writes the count', async () => {
  const f = fixture({ full: { command: suite('full'), estimateSeconds: 1 } });
  try {
    f.progress('verify');
    const again = (...more) => f.cli('profile', 'run', f.root, 'full', ...more);
    // Each run is at new code, so no receipt covers it.
    for (let i = 0; i < 3; i++) {
      writeFileSync(path.join(f.root, 'src', 'a.js'), `export const a = ${i + 10};\n`);
      const r = again();
      assert.equal(r.status, 0, r.stderr);
      if (i === 2) assert.match(r.stderr, /whole run 3 of a suite in this stage/);
    }
    writeFileSync(path.join(f.root, 'src', 'a.js'), 'export const a = 99;\n');
    let r = again();
    assert.equal(r.status, 1);
    assert.match(r.stderr, /whole run 4 of a suite in this stage/);
    assert.equal(f.runs('full'), 3);
    r = again('--reason', 'the lockfile moved');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(f.runs('full'), 4);
    f.doc('06-verify-api.md', 'schema: sdlc/v1\ntype: verify\nslug: demo\nslice-slug: api\nresult: partial');
    r = f.cli('record', 'stage-done', f.root, 'demo', 'verify', 'api');
    assert.equal(r.status, 0, r.stderr);
    assert.match(f.cli('record', 'get', f.root, 'demo', '06-verify-api.md', '--fields', 'whole-runs').stdout, /whole-runs: 4/);
  } finally { f.done(); }
});

test('step done names a whole suite run inside the step', () => {
  const f = fixture({ full: { command: suite('full'), estimateSeconds: 1 } });
  try {
    assert.equal(f.cli('step', 'start', f.root, 'demo', 'api', '1', '--title', 'Add the key').status, 0);
    assert.equal(f.cli('profile', 'run', f.root, 'full').status, 0);
    writeFileSync(path.join(f.root, 'src', 'a.js'), 'export const a = 5;\n');
    f.git('commit', '-qam', 'step 1');
    const r = f.cli('step', 'done', f.root, 'demo', 'api', '1', '--sha', 'HEAD', '--json');
    assert.equal(r.status, 0, r.stderr);
    assert.match(JSON.parse(r.stdout).warning, /step 1 ran 1 whole suite run\(s\) \(full\): a step only writes/);
  } finally { f.done(); }
});

test('a plan put refuses a slice check that is a bare suite command; profile affected gives the filter', async () => {
  const { draftProblems } = await import('../../lib/record-put.mjs');
  const f = fixture({ fast: { command: 'node --test', estimateSeconds: 1 } });
  try {
    writeFileSync(path.join(f.root, 'src', 'a.test.js'), "import { a } from './a.js';\n");
    f.git('add', '-A');
    f.git('commit', '-qm', 'test');
    mkdirSync(path.join(f.dir, '.draft'), { recursive: true });
    const file = path.join(f.dir, '.draft', '04-plan-api.md');
    const draft = (check) => writeFileSync(file, `---\nschema: sdlc/v1\ntype: plan\nslug: demo\nslice-slug: api\nstatus: complete\n---\n## Step-by-Step Plan\n\n1. **Add the key** — files: \`src/a.js\`. Done when: it parses.\n\n## Slice Checks\n\n- the tests of the slice: \`${check}\`\n`);
    draft('node --test');
    assert.match(draftProblems(file, f.dir, { root: f.root }).join('\n'), /runs the whole fast suite/);
    const r = f.cli('profile', 'affected', f.root, '--files', 'src/a.js', '--json');
    assert.equal(r.status, 0, r.stderr);
    const cmd = JSON.parse(r.stdout).command;
    assert.equal(cmd, 'node --test src/a.test.js');
    draft(cmd);
    assert.deepEqual(draftProblems(file, f.dir, { root: f.root }), []);
  } finally { f.done(); }
});
