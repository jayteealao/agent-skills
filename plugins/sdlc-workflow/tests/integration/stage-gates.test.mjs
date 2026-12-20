// The end of an implement and of a verify against a real repo: a check is met by an exit code
// that wf saw, and a verify passes only on the code that its checks ran on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { addDecision } from '../../lib/decisions.mjs';
import { addCarried } from '../../lib/carried-reds.mjs';
import { owedAtReviewGate, verifyGate } from '../../lib/stage-gates.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');
const PLAN = '## Step-by-Step Plan\n\n1. **Add the key** — files: `src/a.js`. Done when: it parses.\n\n## Slice Checks\n\n- the tests of the slice: `node check.js`\n';

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-gates-'));
  const git = (...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('config', 'user.email', 't@example.com');
  git('config', 'user.name', 'T');
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(path.join(root, 'src'), { recursive: true });
  mkdirSync(dir, { recursive: true });
  const doc = (name, fm, body = '') => writeFileSync(path.join(dir, name), `---\n${fm}\n---\n${body}`);
  doc('00-index.md', 'schema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\ncurrent-stage: implement\nbranch-strategy: none');
  doc('03-slice.md', 'schema: sdlc/v1\ntype: slice-index\nslug: demo\nslices:\n  - slug: api\n    status: in-progress');
  doc('03-slice-api.md', 'schema: sdlc/v1\ntype: slice\nslug: demo\nslice-slug: api');
  doc('04-plan-api.md', 'schema: sdlc/v1\ntype: plan\nslug: demo\nslice-slug: api', PLAN);
  const commit = (file, text, msg) => { writeFileSync(path.join(root, file), text); git('add', '-A'); git('commit', '-q', '-m', msg); return git('rev-parse', 'HEAD').stdout.trim(); };
  const first = commit('src/a.js', 'export const a = 1;\n', 'first');
  const cli = (...args) => spawnSync(process.execPath, [wf, ...args], { encoding: 'utf8', timeout: 90_000 });
  const verify = (fm) => doc('06-verify-api.md', `schema: sdlc/v1\ntype: verify\nslug: demo\nslice-slug: api\n${fm}`);
  return { root, dir, git, commit, cli, first, verify, gate: () => verifyGate(dir, 'api', { checkout: root, planBody: PLAN }), done: () => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}
const check = (f, ...args) => f.cli('step', 'check', f.root, 'demo', 'api', ...args);

test('step check: wf runs the command and takes the result from its exit code', () => {
  const f = fixture();
  try {
    let r = check(f, '--name', 'tests', '--result', 'met', '--sha', 'HEAD');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /a check is met by its exit code, not by your word/);
    r = check(f, '--name', 'tests', '--run', `"${process.execPath}" -e "console.log('2 red');process.exit(3)"`);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^tests: not-met at [0-9a-f]{8} \(run by wf, exit 3\)\noutput: .*check-tests-\d+\.log/);
    assert.equal(check(f).status, 0, 'a check that is not met does not block the end of an implement');
    r = check(f, '--name', 'tests', '--run', `"${process.execPath}" -e "process.exit(0)"`);
    assert.match(r.stdout, /^tests: met at [0-9a-f]{8} \(run by wf, exit 0\)/);
    // Code after the check makes it stale.
    f.commit('src/a.js', 'export const a = 2;\n', 'more');
    r = check(f);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /blocks the end of the stage: the check "tests" ran on [0-9a-f]{8}, and code changed after it/);
  } finally { f.done(); }
});

test('step check: a check whose shell did not find a command is not met, though it exited 0', () => {
  const f = fixture();
  try {
    // The form of the report: a guard that fails on a hit of rg passes when rg is missing.
    const r = check(f, '--name', 'guard', '--run', 'if no-such-tool-xyz src; then exit 1; fi');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^guard: not-met at [0-9a-f]{8} \(run by wf, exit 0\)\nnot met: the shell \(.+\) did not find a command: .*no-such-tool-xyz.*not found/);
    // The stored row keeps the shell and the missing command.
    const row = JSON.parse(check(f, '--name', 'guard', '--run', 'if no-such-tool-xyz src; then exit 1; fi', '--json').stdout);
    assert.ok(row.proof.shell);
    assert.match(row.proof.notFound, /no-such-tool-xyz/);
    // POSIX forms run on every platform: a pipe, && and a quoted word.
    assert.match(check(f, '--name', 'posix', '--run', `echo "a b" | tr a-z A-Z | grep -q "A B" && exit 0`).stdout, /^posix: met at/);
  } finally { f.done(); }
});

test('step check: a change outside the planned files is named in the proof; a change to a planned file refuses', () => {
  const f = fixture();
  try {
    const ok = `"${process.execPath}" -e "process.exit(0)"`;
    mkdirSync(path.join(f.root, '.idea'), { recursive: true });
    f.commit('.idea/workspace.xml', '<a/>\n', 'ide');
    writeFileSync(path.join(f.root, '.idea', 'workspace.xml'), '<b/>\n');
    // A plan with no files cannot tell the work of the slice from other changes.
    let r = check(f, '--name', 'tests', '--run', ok);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /code of the slice that is not committed \(\.idea\/workspace\.xml\)/);
    writeFileSync(path.join(f.dir, '04-plan-api.md'), `---\nschema: sdlc/v1\ntype: plan\nslug: demo\nslice-slug: api\nfiles:\n  - src/a.js\n---\n${PLAN}`);
    r = check(f, '--name', 'tests', '--run', ok, '--json');
    assert.equal(r.status, 0, r.stderr);
    const row = JSON.parse(r.stdout);
    assert.equal(row.result, 'met');
    assert.deepEqual(row.proof.dirty.map((d) => d.path), ['.idea/workspace.xml']);
    assert.ok(row.proof.dirty[0].hash);
    writeFileSync(path.join(f.root, 'src', 'a.js'), 'export const a = 3;\n');
    r = check(f, '--name', 'tests', '--run', ok);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /code of the slice that is not committed \(src\/a\.js\)/);
  } finally { f.done(); }
});

test('a verify passes only on the code that its checks ran on', () => {
  const f = fixture();
  try {
    const run0 = () => check(f, '--name', 'tests', '--run', `"${process.execPath}" -e "process.exit(0)"`);
    f.verify('result: pass');
    assert.deepEqual(f.gate().blocking.slice(0, 1), ['the record says pass and names no verified-head']);
    f.verify(`result: pass\nverified-head: ${f.first}`);
    assert.deepEqual(f.gate().blocking, ['the plan has slice checks, and no result of a check is recorded']);
    run0();
    assert.deepEqual(f.gate().blocking, []);
    // A check that failed: the result is not pass.
    check(f, '--name', 'tests', '--run', `"${process.execPath}" -e "process.exit(1)"`);
    assert.deepEqual(f.gate().blocking, ['the check "tests" is not met']);
    run0();
    // A fix commit after the checks: the pass is of older code.
    f.commit('src/a.js', 'export const a = 3;\n', 'fix');
    const b = f.gate().blocking;
    assert.match(b[0], /^code changed after verified-head [0-9a-f]{8} \(src\/a\.js\)$/);
    assert.match(b[1], /the check "tests" ran on [0-9a-f]{8}, and code changed after it/);
    // A commit of prose changes nothing.
    const head = f.git('rev-parse', 'HEAD').stdout.trim();
    f.verify(`result: pass\nverified-head: ${head}`);
    run0();
    f.commit('README.md', 'notes\n', 'docs');
    assert.deepEqual(f.gate().blocking, []);
    f.verify('result: pass\nverified-head: 0123456789abcdef0123456789abcdef01234567');
    assert.match(f.gate().blocking[0], /is not a commit that git finds here/);
    // The command refuses the end of the stage.
    const r = f.cli('record', 'stage-done', f.root, 'demo', 'verify', 'api');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /the verify of api cannot end as it is: verified-head 01234567 is not a commit that git finds here/);
  } finally { f.done(); }
});

test('a rewritten commit with the same code keeps the pass; a rebase that brings in code does not', () => {
  const f = fixture();
  try {
    const run0 = () => check(f, '--name', 'tests', '--run', `"${process.execPath}" -e "process.exit(0)"`);
    const head = () => f.git('rev-parse', 'HEAD').stdout.trim();
    f.commit('src/b.js', 'export const b = 1;\n', 'work');
    run0();
    const verified = head();
    f.verify(`result: pass\nverified-head: ${verified}`);
    assert.deepEqual(f.gate().blocking, []);
    // An amend of the message: a new sha that HEAD's history does not hold, with the same code.
    f.git('commit', '-q', '--amend', '-m', 'work, reworded');
    assert.notEqual(head(), verified);
    assert.notEqual(f.git('merge-base', '--is-ancestor', verified, 'HEAD').status, 0);
    assert.deepEqual(f.gate().blocking, []);
    // A rebase onto a base that did not move rewrites the commits and keeps the code.
    f.git('rebase', '-q', '--force-rebase', f.first);
    assert.deepEqual(f.gate().blocking, []);
    // A rebase onto a base with new code: the pass is of other code.
    f.git('checkout', '-q', '-b', 'base', f.first);
    f.commit('src/c.js', 'export const c = 1;\n', 'base moved');
    f.git('checkout', '-q', 'main');
    f.git('rebase', '-q', 'base');
    const b = f.gate().blocking;
    assert.match(b[0], /^the code differs from verified-head [0-9a-f]{8}, which this branch does not hold \(src\/c\.js\)$/);
    assert.match(b[1], /the check "tests" ran on [0-9a-f]{8}, and code changed after it/);
  } finally { f.done(); }
});

test('an accept of failing items is in the decision store, under the name that the record gives', () => {
  const f = fixture();
  try {
    f.verify('result: partial\naccepted-items:\n  - AC3 fails');
    assert.deepEqual(f.gate().blocking, ['the record lists accepted items and does not say who accepted them']);
    f.verify('result: partial\naccepted-by: person\naccepted-items:\n  - AC3 fails');
    assert.match(f.gate().blocking[0], /the person accepted failing items, and the decision store holds no such accept for api/);
    addDecision(f.dir, { kind: 'answer', key: 'verify-accept:api:ac3', answer: 'accept, carried to the review', by: 'delegate', scope: { slice: 'api' } });
    assert.equal(f.gate().blocking.length, 1, 'an accept of a delegate is not an accept of the person');
    f.verify('result: partial\naccepted-by: delegate\naccepted-items:\n  - AC3 fails');
    assert.deepEqual(f.gate().blocking, []);
    f.verify('result: partial\naccepted-by: D-099\naccepted-items:\n  - AC3 fails');
    assert.equal(f.gate().blocking.length, 1, 'an id that the store does not hold');
    f.verify('result: partial\naccepted-by: person\naccepted-items:\n  - AC3 fails');
    // An answer of the person under another key holds no accept of the item.
    addDecision(f.dir, { kind: 'answer', key: 'ac3', question: 'AC3 fails. Accept it?', answer: 'accept it', by: 'person', scope: { slice: 'api' } });
    assert.equal(f.gate().blocking.length, 1);
    addDecision(f.dir, { kind: 'answer', key: 'verify-accept:api', question: 'Accept the failing items?', answer: 'accept AC3 as it is', by: 'person', scope: { slice: 'api' } });
    assert.deepEqual(f.gate().blocking, []);
  } finally { f.done(); }
});

const red = (f) => check(f, '--name', 'tests', '--run', `"${process.execPath}" -e "process.exit(1)"`);

// Three fix rounds: a red at four commits.
const threeRounds = (f, from = 2) => {
  assert.equal(red(f).status, 0, 'the first red is the finding');
  for (const n of [from, from + 1]) {
    f.commit('src/a.js', `export const a = ${n};\n`, `fix ${n}`);
    assert.equal(red(f).status, 0, `round ${n - from + 1}`);
  }
  f.commit('src/a.js', `export const a = ${from + 2};\n`, `fix ${from + 2}`);
  return check(f, '--name', 'tests', '--run', `"${process.execPath}" -e "process.exit(1)"`, '--json');
};

test('fix rounds count from the first red; the red after the third round is kept and sends the reds forward to verify', () => {
  const f = fixture();
  try {
    assert.equal(f.cli('step', 'start', f.root, 'demo', 'api', '1').status, 0);
    const r = threeRounds(f);
    assert.equal(r.status, 0, 'the row is written, so the call succeeds');
    const out = JSON.parse(r.stdout);
    assert.equal(out.result, 'not-met');
    assert.match(out.warning, /^rounds out: 3 fix rounds of api left a slice check failing \(the limit is 3\)/);
    assert.match(out.next, /reds go forward to the verify of the slice: record each check that is still red as not met/);
    assert.match(out.next, /undo no step of the plan/);
    assert.equal(f.cli('step', 'check', f.root, 'demo', 'api', '--json').stdout.includes('"sha"'), true, 'the red is recorded');
    assert.match(f.cli('step', 'done', f.root, 'demo', 'api', '1', '--sha', 'HEAD').stderr, /step done: no fourth fix round: 3 fix rounds/);
  } finally { f.done(); }
});

test('a replan after a stop starts the count of fix rounds again', () => {
  const f = fixture();
  try {
    assert.equal(f.cli('step', 'start', f.root, 'demo', 'api', '1').status, 0);
    assert.ok(JSON.parse(threeRounds(f).stdout).warning);
    assert.equal(f.cli('step', 'stop', f.root, 'demo', 'api', '--reason', '3 fix rounds failed').status, 0);
    // The plan is revised: the steps start again on it.
    writeFileSync(path.join(f.dir, '04-plan-api.md'), `---\nschema: sdlc/v1\ntype: plan\nslug: demo\nslice-slug: api\n---\n${PLAN.replace('it parses', 'it parses with the new key')}`);
    const r = f.cli('step', 'start', f.root, 'demo', 'api', '1');
    assert.equal(r.status, 0, r.stderr);
    f.commit('src/a.js', 'export const a = 10;\n', 'new plan');
    const again = JSON.parse(check(f, '--name', 'tests', '--run', `"${process.execPath}" -e "process.exit(1)"`, '--json').stdout);
    assert.equal(again.warning, undefined, 'the first red on the new plan is a finding, not a fourth round');
  } finally { f.done(); }
});

test('step check --env-fault records a check that did not run, and never a fix round', () => {
  const f = fixture();
  try {
    assert.equal(f.cli('step', 'start', f.root, 'demo', 'api', '1').status, 0);
    let r = check(f, '--name', 'tests', '--env-fault', 'the emulator did not boot', '--run', 'true');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--env-fault records a check that did not run/);
    for (const n of [2, 3, 4, 5]) {
      r = check(f, '--name', 'tests', '--env-fault', 'the emulator did not boot', '--json');
      assert.equal(r.status, 0, r.stderr);
      const row = JSON.parse(r.stdout);
      assert.equal(row.result, 'not-run');
      assert.equal(row.envFault, 'the emulator did not boot');
      assert.equal(row.warning, undefined);
      f.commit('src/a.js', `export const a = ${n};\n`, `try ${n}`);
    }
    assert.match(check(f).stdout, /tests: not-run \(environment fault: the emulator did not boot\)\nblocks the end of the stage: the check "tests" did not run/);
  } finally { f.done(); }
});

test('step check --job: a change of a dotted file outside the plan is named in the proof, a change of a planned file refuses', () => {
  const f = fixture();
  const talk = (verb, ...args) => f.cli('talk', verb, f.root, 'demo', ...args);
  const job = () => {
    // The job runs in the folder of the call; this test calls from the plugin folder, so it names the checkout.
    const r = talk('job', '--as', 'implement:api', '--cwd', f.root, '--', process.execPath, '-e', 'process.exit(0)');
    const id = /J-[0-9TZ]+-[0-9a-f]+/.exec(r.stdout)?.[0];
    assert.ok(id, r.stdout + r.stderr);
    assert.match(talk('wait', '--as', 'implement:api', '--job', id, '--seconds', '30').stdout, /ended: exit 0/);
    return id;
  };
  try {
    writeFileSync(path.join(f.dir, '04-plan-api.md'), `---\nschema: sdlc/v1\ntype: plan\nslug: demo\nslice-slug: api\nfiles:\n  - src/a.js\n---\n${PLAN}`);
    mkdirSync(path.join(f.root, '.idea'), { recursive: true });
    f.commit('.idea/workspace.xml', '<a/>\n', 'ide');
    // The first line of git status starts with a space: its path keeps its leading dot.
    writeFileSync(path.join(f.root, '.idea', 'workspace.xml'), '<b/>\n');
    let r = check(f, '--name', 'tests', '--job', job(), '--json');
    assert.equal(r.status, 0, r.stderr);
    const row = JSON.parse(r.stdout);
    assert.equal(row.result, 'met');
    assert.deepEqual(row.proof.dirty.map((d) => d.path), ['.idea/workspace.xml']);
    assert.ok(row.proof.dirty[0].hash);
    writeFileSync(path.join(f.root, 'src', 'a.js'), 'export const a = 3;\n');
    r = check(f, '--name', 'tests', '--job', job());
    assert.equal(r.status, 1);
    assert.match(r.stderr, /the job J-\S+ ran on code of the slice that is not committed \(src\/a\.js\)/);
  } finally { f.cli('talk', 'jobs', f.root, 'demo', '--stop'); f.done(); }
});
test('step check --run refuses code that is not committed', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.root, 'src', 'a.js'), 'export const a = 9;\n');
    const r = check(f, '--name', 'tests', '--run', `"${process.execPath}" -e "process.exit(0)"`);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /the checkout has code of the slice that is not committed \(src\/a\.js\)/);
  } finally { f.done(); }
});

test('a step is a step of the plan, a done follows its start, and two hard-stops wait for the person', () => {
  const f = fixture();
  try {
    assert.match(f.cli('step', 'start', f.root, 'demo', 'api', '7').stderr, /7 is not a step of the plan of api; its steps are 1/);
    assert.match(f.cli('step', 'done', f.root, 'demo', 'api', '1', '--no-change').stderr, /step done: step 1 of api has no start/);
    assert.equal(f.cli('step', 'done', f.root, 'demo', 'api', '1', '--no-change', '--no-start').status, 0);
    for (let i = 0; i < 2; i += 1) {
      assert.equal(f.cli('step', 'start', f.root, 'demo', 'api', '1').status, 0);
      assert.equal(f.cli('step', 'stop', f.root, 'demo', 'api', '--reason', 'the build breaks').status, 0);
    }
    const r = f.cli('step', 'start', f.root, 'demo', 'api', '1');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /hard-stopped 2 times: the person decides whether to split the slice/);
    assert.equal(f.cli('step', 'retry', f.root, 'demo', 'api').status, 0);
    assert.equal(f.cli('step', 'start', f.root, 'demo', 'api', '1').status, 0);
  } finally { f.done(); }
});

test('step check --carry-to gives a red to a later open slice: no unmet check here, owed there until it is met', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, '03-slice.md'), '---\nschema: sdlc/v1\ntype: slice-index\nslug: demo\nslices:\n  - slug: api\n    status: in-progress\n  - slug: web\n    status: defined\n    depends-on: [api]\n  - slug: docs\n    status: defined\n---\n');
    const red = `"${process.execPath}" -e "process.exit(1)"`;
    const green = `"${process.execPath}" -e "process.exit(0)"`;
    let r = check(f, '--name', 'depth', '--run', red, '--carry-to', 'web');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--carry-to needs --reason/);
    r = check(f, '--name', 'depth', '--run', red, '--carry-to', 'nowhere', '--reason', 'x');
    assert.match(r.stderr, /has no slice nowhere/);
    r = check(f, '--name', 'depth', '--run', red, '--carry-to', 'web', '--reason', 'web rewrites the depth read');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^depth: not-met at [0-9a-f]{8} .*\(carried to web: web rewrites the depth read\)\ncarried to demo:web: owed there until that slice records "depth" met/);
    // The verify of api passes with the red carried out.
    check(f, '--name', 'tests', '--run', green);
    f.verify(`result: pass\nverified-head: ${f.first}`);
    assert.deepEqual(f.gate().blocking, []);
    // web is told, and its verify does not pass while the red is owed.
    const notes = f.cli('decide', 'list', f.root, 'demo', '--slice', 'web', '--kind', 'note');
    assert.match(notes.stdout, /carried-red:api:depth/);
    writeFileSync(path.join(f.dir, '06-verify-web.md'), `---\nschema: sdlc/v1\ntype: verify\nslug: demo\nslice-slug: web\nresult: pass\nverified-head: ${f.first}\n---\n`);
    const web = () => verifyGate(f.dir, 'web', { checkout: f.root, planBody: '' });
    assert.deepEqual(web().blocking, ['the red "depth" that demo:api carried to this slice is not met here']);
    assert.match(web().fix, /step check --name "depth" --run ".*process\.exit\(1\)"/);
    const into = f.cli('step', 'check', f.root, 'demo', 'web');
    assert.match(into.stdout, /carried in: depth: owed — carried from demo:api/);
    assert.match(f.cli('status', f.root, 'demo').stdout, /carried red owed by web: depth \(from demo:api: web rewrites the depth read\)\n.*carried red out of api: depth to web/);
    f.cli('step', 'check', f.root, 'demo', 'web', '--name', 'depth', '--run', green);
    assert.deepEqual(web().blocking, []);
    // A red never goes back to a slice that this one builds on.
    r = f.cli('step', 'check', f.root, 'demo', 'web', '--name', 'other', '--run', red, '--carry-to', 'api', '--reason', 'x');
    assert.match(r.stderr, /web depends on the slice api: a red is never carried back/);
    // The place in the list alone refuses nothing: docs is listed last, and does not build on web.
    r = f.cli('step', 'check', f.root, 'demo', 'docs', '--name', 'other', '--run', red, '--carry-to', 'web', '--reason', 'web rewrites it');
    assert.match(r.stdout, /carried to demo:web/, r.stderr);
  } finally { f.done(); }
});

test('step check --owe writes the owed passes of a slice; the next slice settles them, and its verify does not pass before', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, '03-slice.md'), '---\nschema: sdlc/v1\ntype: slice-index\nslug: demo\nslices:\n  - slug: api\n    status: in-progress\n  - slug: web\n    status: in-progress\n---\n');
    // Through the entry that agents use: the skill wrapper.
    const skill = (...args) => spawnSync(process.execPath, [path.join(pluginRoot, 'skills', 'wf', 'scripts', 'wf.mjs'), ...args], { encoding: 'utf8', timeout: 90_000 });
    let r = skill('step', 'check', f.root, 'demo', 'api', '--owe', 'web');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--owe needs the verified head of api: its verify record names no verified-head/);
    assert.match(skill('step', 'check', f.root, 'demo', 'api', '--owe', 'nowhere', '--sha', f.first).stderr, /--owe nowhere is no other slice of demo/);
    f.verify(`result: pass\nverified-head: ${f.first}`);
    r = skill('step', 'check', f.root, 'demo', 'api', '--owe', 'web');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^1 owed pass\(es\) of api to web\n- api: the tests of the slice: owed — owed pass of demo:api, verified at [0-9a-f]{8} \(its fix commits joined other work in a merge\); run: node check\.js\n$/);
    assert.match(skill('step', 'check', f.root, 'demo', 'api', '--owe', 'web').stdout, /^0 owed pass\(es\) of api to web \(1 already owed\)/);
    writeFileSync(path.join(f.dir, '06-verify-web.md'), `---\nschema: sdlc/v1\ntype: verify\nslug: demo\nslice-slug: web\nresult: pass\nverified-head: ${f.first}\n---\n`);
    const web = () => verifyGate(f.dir, 'web', { checkout: f.root, planBody: '' });
    assert.deepEqual(web().blocking, ['the owed pass "api: the tests of the slice" of demo:api is not met here']);
    assert.match(web().fix, /step check --name "api: the tests of the slice" --run "node check\.js" \(or --unchanged when no code changed since [0-9a-f]{8}\)/);
    assert.match(f.cli('step', 'check', f.root, 'demo', 'web').stdout, /carried in: api: the tests of the slice: owed — owed pass of demo:api/);
    // No code changed since the verified head of api: the pass still holds, with no run.
    r = f.cli('step', 'check', f.root, 'demo', 'web', '--name', 'api: the tests of the slice', '--unchanged');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^api: the tests of the slice: met at [0-9a-f]{8} \(no code change since [0-9a-f]{8}, exit 0\)/);
    assert.deepEqual(web().blocking, []);
    // --unchanged is for an owed pass only, and refuses when code changed since the verified head.
    assert.match(f.cli('step', 'check', f.root, 'demo', 'web', '--name', 'other', '--unchanged').stderr, /--unchanged settles only an owed pass, and web owes no pass "other"/);
    // A file that git does not track yet is a change too, and so is prose.
    f.cli('step', 'check', f.root, 'demo', 'api', '--owe', 'web');
    mkdirSync(path.join(f.root, 'docs'), { recursive: true });
    writeFileSync(path.join(f.root, 'docs', 'notes.md'), 'new\n');
    r = f.cli('step', 'check', f.root, 'demo', 'web', '--name', 'api: the tests of the slice', '--unchanged');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /code changed since [0-9a-f]{8}, the verified head of api \(docs\/notes\.md\)/);
    rmSync(path.join(f.root, 'docs'), { recursive: true, force: true });
    f.commit('src/a.js', 'export const a = 5;\n', 'a fix');
    f.cli('step', 'check', f.root, 'demo', 'api', '--owe', 'web');
    r = f.cli('step', 'check', f.root, 'demo', 'web', '--name', 'api: the tests of the slice', '--unchanged');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /code changed since [0-9a-f]{8}, the verified head of api \(src\/a\.js\), so the pass is not unchanged/);
    assert.match(r.stderr, /--run "node check\.js"/);
  } finally { f.done(); }
});

test('the packet review does not end while a pass is owed; a red keeps the gate of its slice', () => {
  const f = fixture();
  try {
    f.verify(`result: pass\nverified-head: ${f.first}`);
    writeFileSync(path.join(f.root, 'check.js'), 'process.exit(0)\n');
    let r = f.cli('step', 'check', f.root, 'demo', 'api', '--owe', '@review');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^1 owed pass\(es\) of api to @review/);
    const g = owedAtReviewGate(f.dir);
    assert.deepEqual(g.blocking, ['the owed pass "api: the tests of the slice" of demo:api is owed by this review']);
    assert.match(g.fix, /step check api --name "the tests of the slice" --run "node check\.js"/);
    r = f.cli('record', 'stage-done', f.root, 'demo', 'review');
    assert.equal(r.status, 1);
    assert.match(r.stderr, /the review cannot end while 1 pass\(es\) are owed/);
    // The review runs the check on the slice it came from: nothing is owed.
    r = f.cli('step', 'check', f.root, 'demo', 'api', '--name', 'the tests of the slice', '--run', 'node check.js');
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(owedAtReviewGate(f.dir).blocking, []);
    // An old red owed to a slice is that slice's gate, not the review's.
    addCarried(f.dir, { name: 'bin old_red', from: { slug: 'demo', slice: 'api' }, to: { slice: 'web' }, reason: 'web rewrites it' });
    assert.deepEqual(owedAtReviewGate(f.dir).blocking, []);
    assert.doesNotMatch(f.cli('record', 'stage-done', f.root, 'demo', 'review').stderr, /owed/);
  } finally { f.done(); }
});

test('step check --run and --job of the command of a profile suite write its receipt, and a later check at the same code reuses it', () => {
  const f = fixture();
  const talk = (verb, ...args) => f.cli('talk', verb, f.root, 'demo', ...args);
  try {
    const profile = (command) => writeFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), JSON.stringify({ testProfile: { fast: { command } } }));
    const cmd = `"${process.execPath}" -e "process.exit(0)"`;
    profile(cmd);
    let r = check(f, '--name', 'tests', '--run', cmd);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^tests: met at [0-9a-f]{8} \(run by wf, exit 0\)/);
    const receipts = () => readFileSync(path.join(f.root, '.ai', 'run', 'suite-receipts.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.deepEqual(receipts().map((x) => [x.suite, x.result, x.via, x.sha]), [['fast', 'pass', 'step check', f.first]]);
    // The same code: the receipt is the proof, and nothing runs again.
    r = check(f, '--name', 'tests again', '--run', cmd, '--json');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(JSON.parse(r.stdout).proof.by, 'receipt');
    assert.equal(receipts().length, 1);
    // A job of the command of the suite writes its receipt too, at the commit of the job.
    const second = f.commit('src/a.js', 'export const a = 9;\n', 'more');
    const started = talk('job', '--as', 'implement:api', '--cwd', f.root, '--', process.execPath, '-e', 'process.exit(0)');
    const id = /J-[0-9TZ]+-[0-9a-f]+/.exec(started.stdout)?.[0];
    assert.ok(id, started.stdout + started.stderr);
    assert.match(talk('wait', '--as', 'implement:api', '--job', id, '--seconds', '30').stdout, /ended: exit 0/);
    r = check(f, '--name', 'tests by job', '--job', id, '--json');
    assert.equal(r.status, 0, r.stderr);
    profile(JSON.parse(r.stdout).proof.command);
    r = check(f, '--name', 'tests by job', '--job', id);
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual([receipts().at(-1).suite, receipts().at(-1).sha, receipts().at(-1).result], ['fast', second, 'pass']);
    // The affected suite selects its tests from SDLC_BASE and SDLC_CHANGED_FILES, which a job may not
    // have had: its job writes no receipt.
    const command = JSON.parse(check(f, '--name', 'tests by job', '--job', id, '--json').stdout).proof.command;
    writeFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), JSON.stringify({ testProfile: { affected: { command } } }));
    const before = receipts().length;
    r = check(f, '--name', 'affected by job', '--job', id);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(receipts().length, before);
  } finally { f.cli('talk', 'jobs', f.root, 'demo', '--stop'); f.done(); }
});

test('a measure that the slice affects is owed too, and its pass is judged by its band', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, '03-slice.md'), '---\nschema: sdlc/v1\ntype: slice-index\nslug: demo\nslices:\n  - slug: api\n    status: in-progress\n    affects: [{ measure: speed }]\n  - slug: web\n    status: in-progress\n---\n');
    writeFileSync(path.join(f.dir, 'measures.json'), JSON.stringify({ schema: 'sdlc/v1', type: 'measures', measures: [{ id: 'speed', says: 'the frame time', proof: { command: 'node m.js' }, band: [0, 10] }] }));
    const head = f.commit('m.js', 'console.log(5)\n', 'the measure');
    let r = check(f, '--name', 'measure:speed');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^measure:speed: met .*value 5 for the band \[0, 10\]/);
    f.verify(`result: pass\nverified-head: ${head}`);
    r = check(f, '--owe', 'web', '--json');
    assert.equal(r.status, 0, r.stderr);
    const o = JSON.parse(r.stdout);
    assert.deepEqual([o.names.sort(), o.none], [['api: measure:speed', 'api: the tests of the slice'], false]);
    // No code changed: the pass holds, judged against the band as it is now.
    r = f.cli('step', 'check', f.root, 'demo', 'web', '--name', 'api: measure:speed', '--unchanged');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^api: measure:speed: met .*no code change since [0-9a-f]{8}, exit 0, value 5 for the band \[0, 10\]/);
    // The merged code is out of the band: its own command runs, and the pass is not met.
    f.commit('m.js', 'console.log(50)\n', 'slower');
    assert.equal(check(f, '--owe', 'web', '--json').status, 0);
    r = f.cli('step', 'check', f.root, 'demo', 'web', '--name', 'api: measure:speed');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^api: measure:speed: not-met .*value 50/);
    assert.match(r.stdout, /not met: speed: 50 is outside the band \[0, 10\]/);
    // A slice with no check owes nothing, and says so.
    r = f.cli('step', 'check', f.root, 'demo', 'web', '--owe', '@review', '--sha', head, '--json');
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual([JSON.parse(r.stdout).names, JSON.parse(r.stdout).none], [[], true]);
  } finally { f.done(); }
});

test('a pass owed to a slice that is dropped is owed to the packet review', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, '03-slice.md'), '---\nschema: sdlc/v1\ntype: slice-index\nslug: demo\nslices:\n  - slug: api\n    status: in-progress\n  - slug: web\n    status: defined\n---\n');
    f.verify(`result: pass\nverified-head: ${f.first}`);
    assert.equal(check(f, '--owe', 'web').status, 0);
    const r = f.cli('slice', 'drop', f.root, 'demo', 'web', '--reason', 'not wanted');
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(owedAtReviewGate(f.dir).blocking, ['the owed pass "api: the tests of the slice" of demo:api is owed by this review']);
  } finally { f.done(); }
});
