// Where a run stands for a session that starts or comes back (lib/progress.mjs runState and
// runNotices, hooks/run-notice.mjs), the launch claim and the pre-flight of the staging
// (scripts/stage-yolo-driver.mjs), the host of pi, and the runs notice of the wf server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { DEAD_AFTER_MS, readSessionFile, runNotices, runOwner, runState, writeProgress, writeSessionFile } from '../../lib/progress.mjs';
import { hostProcess } from '../../lib/proc.mjs';
import { outputSessionStart } from '../../lib/hook-utils.mjs';
import { detachDefaultOf } from '../../lib/drive-detach.mjs';
import { CLAIM_STALE_MS, launchClaimPath, preflight, readLaunchClaim, releaseLaunchClaim, runnerOf, stageYoloDriver, takeLaunchClaim } from '../../scripts/stage-yolo-driver.mjs';
import { resetRunsCheck, withRunsNotice } from '../../mcp/server.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const T0 = Date.parse('2026-12-05T10:00:00Z');
const at = (min) => new Date(T0 + min * 60000).toISOString();
const HOST = 'this-machine';
const dead = () => false;
const living = () => true;

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-run-resume-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  const journal = (lines) => appendFileSync(path.join(dir, '.driver-journal.jsonl'), lines.map((l) => `${JSON.stringify(l)}\n`).join(''));
  const readJournal = () => readFileSync(path.join(dir, '.driver-journal.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  // A shell on Windows can hold the folder for a moment after it ends.
  return { root, dir, journal, readJournal, done: () => rmSync(root, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }) };
}

// The opening of a run as a driver writes it: the orientation agent, then a stage agent.
const opening = (run = 'r1') => [
  { at: at(0), run, seq: 1, event: 'agent-start', agent: 'orient', phase: 'Orient' },
  { at: at(1), run, seq: 2, event: 'agent-end', agent: 'orient', phase: 'Orient', status: 'complete' },
  { at: at(2), run, seq: 3, event: 'agent-start', agent: 'implement:api', phase: 'Drive', stage: 'implement', slice: 'api' },
];

test('runState classes the runs of real journal shapes into four outcomes', () => {
  const rows = [
    { name: 'a host that lives is live through silence', progress: { status: 'running', host: HOST, hostPid: 7 }, lines: opening(), alive: living, now: 3 * 60, want: 'live' },
    { name: 'a journal that still moves is live with no host', progress: { status: 'running' }, lines: opening(), alive: dead, now: 10, want: 'live' },
    { name: 'a host that is gone, with no run-end, is dead', progress: { status: 'running', host: HOST, hostPid: 7 }, lines: opening(), alive: dead, now: 10, want: 'dead' },
    { name: 'silence past the limit with no host and no run-end is dead', progress: { status: 'running' }, lines: opening(), alive: dead, now: 2 + DEAD_AFTER_MS / 60000 + 1, want: 'dead' },
    { name: 'a run that waits on the person is awaiting', progress: { status: 'waiting', reason: 'two questions' }, lines: opening(), alive: dead, now: 10, want: 'awaiting' },
    { name: 'a record that says stopped is stopped on purpose', progress: { status: 'stopped', reason: 'a hard stop at verify' }, lines: opening(), alive: dead, now: 10, want: 'stopped' },
    { name: 'a driver that wrote its own end and died before its last record stopped', progress: { status: 'running', host: HOST, hostPid: 7 }, lines: [...opening(), { at: at(3), run: 'r1', event: 'run-end', agent: 'main-session', stoppedAt: 'verify' }], alive: dead, now: 10, want: 'stopped' },
    { name: 'an inferred end does not make a dead run stopped', progress: { status: 'running', host: HOST, hostPid: 7 }, lines: [...opening(), { at: at(3), run: 'r1', event: 'run-end', agent: 'watch', inferred: true }], alive: dead, now: 10, want: 'dead' },
    { name: 'a run that ended done tells nothing', progress: { status: 'done' }, lines: opening(), alive: dead, now: 10, want: null },
  ];
  for (const r of rows) {
    const f = fixture();
    try {
      f.journal(r.lines);
      writeProgress(f.dir, { run: 'r1', driver: 'yolo', stage: 'implement', slice: 'api', ...r.progress }, { now: at(2) });
      const s = runState(f.dir, 'demo', { root: f.root, now: T0 + r.now * 60000, alive: r.alive, host: HOST });
      assert.equal(s?.outcome ?? null, r.want, r.name);
    } finally { f.done(); }
  }
});

test('a stop request that waits for the run makes a dead run stopped on purpose', () => {
  const f = fixture();
  try {
    f.journal(opening());
    writeProgress(f.dir, { run: 'r1', driver: 'yolo', status: 'running', host: HOST, hostPid: 7 }, { now: at(2) });
    const run = path.join(f.root, '.ai', 'run', 'demo');
    mkdirSync(run, { recursive: true });
    writeFileSync(path.join(run, '.control.json'), JSON.stringify({ action: 'stop', after: 'current', requestedAt: at(3) }));
    const s = runState(f.dir, 'demo', { root: f.root, now: T0 + 10 * 60000, alive: dead, host: HOST });
    assert.deepEqual([s.outcome, s.why], ['stopped', 'stop-request']);
    const n = runNotices(f.root, { now: T0 + 10 * 60000, alive: dead, host: HOST, sessionId: 's1' });
    assert.deepEqual(n.resume, [], 'a run stopped on purpose is never resumed on its own');
    assert.match(n.text, /A stop request ended it: resume it only when the person asks/);
  } finally { f.done(); }
});

test('a compaction with a live driver of this session restores the watch and starts nothing', () => {
  const f = fixture();
  try {
    f.journal(opening());
    writeProgress(f.dir, { run: 'r1', driver: 'yolo', stage: 'implement', slice: 'api', status: 'running', host: HOST, hostPid: 7, sessionId: 's1' }, { now: at(2) });
    const n = runNotices(f.root, { own: true, sessionId: 's1', now: T0 + 5 * 60000, alive: living, host: HOST });
    assert.deepEqual(n.resume, []);
    assert.match(n.text, /restore the watch with wf_wait \{ "for": "run", "slug": "demo", "source": "watch" \} and start no new driver/);
    assert.equal(f.readJournal().some((l) => l.event === 'run-end'), false, 'a live run gets no end');
    // Another session hears of it in one line, and only at its start.
    const other = runNotices(f.root, { sessionId: 's2', now: T0 + 5 * 60000, alive: living, host: HOST });
    assert.match(other.text, /- demo: running .*It runs in another session: leave it to that session\./);
    assert.equal(runNotices(f.root, { own: true, sessionId: 's2', now: T0 + 5 * 60000, alive: living, host: HOST }).text, null);
  } finally { f.done(); }
});

test('a waiting question stays pending: the notice names it and resumes nothing', () => {
  const f = fixture();
  try {
    f.journal(opening());
    writeProgress(f.dir, { run: 'r1', driver: 'yolo', stage: 'verify', slice: 'api', status: 'waiting', reason: 'which database to seed', sessionId: 's1' }, { now: at(2) });
    const n = runNotices(f.root, { sessionId: 's1', now: T0 + 5 * 60000, alive: dead, host: HOST });
    assert.deepEqual(n.resume, []);
    assert.match(n.text, /waiting on the person at verify api: which database to seed\. Ask the person that question/);
  } finally { f.done(); }
});

test('a dead run is resumed only by the session that launched it, and its end is written once', () => {
  const f = fixture();
  try {
    f.journal(opening());
    writeProgress(f.dir, { run: 'r1', driver: 'yolo', stage: 'implement', slice: 'api', status: 'running', host: HOST, hostPid: 7, sessionId: 's1' }, { now: at(2) });
    const opts = { now: T0 + 10 * 60000, alive: dead, host: HOST, git: () => ({ status: 1 }) };
    const other = runNotices(f.root, { ...opts, sessionId: 's2' });
    assert.deepEqual(other.resume, []);
    assert.match(other.text, /Another session launched it: do not resume it unless the person asks/);
    const ends = f.readJournal().filter((l) => l.event === 'run-end');
    assert.equal(ends.length, 1);
    assert.deepEqual([ends[0].inferred, ends[0].agent, ends[0].run], [true, 'run-notice', 'r1']);
    const own = runNotices(f.root, { ...opts, sessionId: 's1' });
    assert.deepEqual(own.resume, ['demo']);
    assert.match(own.text, /This session launched it: resume it now/);
    assert.equal(f.readJournal().filter((l) => l.event === 'run-end').length, 1, 'the end is not written twice');
  } finally { f.done(); }
});

test('a pinned older run with no session gets a notice at compaction and is not resumed', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\norigin-packet: list/p1\nplugin-version: 10.0.0-next.40\n---\n');
    f.journal(opening());
    writeProgress(f.dir, { run: 'r1', driver: 'yolo', status: 'running', host: HOST, hostPid: 7 }, { now: at(2) });
    const n = runNotices(f.root, { own: true, sessionId: 's1', now: T0 + 10 * 60000, alive: dead, host: HOST, git: () => ({ status: 1 }) });
    assert.deepEqual(n.resume, []);
    assert.match(n.text, /It records no session: do not resume it unless the person asks\. It runs the pinned version 10\.0\.0-next\.40, which records no session\./);
  } finally { f.done(); }
});

test('hooks/run-notice.mjs gives the notice to the person and to the model', () => {
  const f = fixture();
  try {
    writeProgress(f.dir, { run: 'r1', stage: 'review', status: 'stopped', reason: 'dont-ship' });
    const r = spawnSync(process.execPath, [path.join(pluginRoot, 'hooks', 'run-notice.mjs')], { input: JSON.stringify({ cwd: f.root, source: 'startup' }), encoding: 'utf8' });
    assert.equal(r.status, 0);
    const out = JSON.parse(r.stdout);
    assert.match(out.systemMessage, /- demo: stopped at review: dont-ship/);
    assert.equal(out.hookSpecificOutput.hookEventName, 'SessionStart');
    assert.equal(out.hookSpecificOutput.additionalContext, out.systemMessage);
  } finally { f.done(); }
});

test('outputSessionStart writes one line, and nothing with no text', () => {
  const lines = [];
  assert.equal(outputSessionStart({}, (s) => lines.push(s)), null);
  outputSessionStart({ additionalContext: 'x' }, (s) => lines.push(s));
  assert.deepEqual(lines.map((l) => JSON.parse(l)), [{ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: 'x' } }]);
});

test('the session file of a host process names the session of a run that has no session variable', () => {
  const f = fixture();
  try {
    writeSessionFile(f.root, { hostPid: process.pid, sessionId: 'sess-1', agentHost: 'claude', alive: living });
    assert.equal(readSessionFile(f.root, process.pid).sessionId, 'sess-1');
    assert.ok(existsSync(path.join(f.root, '.ai', 'run', '.gitignore')), 'the run folder ignores itself');
    assert.deepEqual(runOwner(f.root, { hostPid: process.pid, env: {} }), { agentHost: 'claude', sessionId: 'sess-1' });
    assert.deepEqual(runOwner(f.root, { hostPid: process.pid, env: { SDLC_HOST: 'pi', PI_SESSION_ID: 'pi-1' } }), { agentHost: 'pi', sessionId: 'pi-1' });
    assert.deepEqual(runOwner(f.root, { hostPid: 1, thread: 'thread-9', env: { SDLC_HOST: 'codex' } }), { agentHost: 'codex', sessionId: 'thread-9' }, 'a detached driver takes the launching thread');
    // A file of a host process that is gone is removed by the next write.
    writeSessionFile(f.root, { hostPid: 999999, sessionId: 'sess-2', alive: (pid) => pid !== process.pid });
    assert.equal(readSessionFile(f.root, process.pid), null);
  } finally { f.done(); }
});

test('hostProcess takes the process that SDLC_HOST_PID names first', () => {
  assert.deepEqual(hostProcess({ env: { SDLC_HOST_PID: String(process.pid), SDLC_HOST: 'pi' } }), { pid: process.pid, name: 'pi' });
});

test('a pi run says that it ends with its session', () => {
  const f = fixture();
  try {
    f.journal(opening());
    writeProgress(f.dir, { run: 'r1', driver: 'yolo', stage: 'implement', status: 'running', agentHost: 'pi', host: HOST, hostPid: 7 }, { now: at(2) });
    assert.match(runState(f.dir, 'demo', { now: T0 + 3 * 60000, alive: living, host: HOST }).line, /a pi run ends with its session/);
  } finally { f.done(); }
});

// ---------------------------------------------------------------- the launch claim

function stagingFixture() {
  const f = fixture();
  const source = path.join(f.root, 'driver.js');
  writeFileSync(source, '// driver\n');
  return { ...f, stage: (opts = {}) => stageYoloDriver(f.root, { slug: 'demo', source, progressOf: () => null, log: () => {}, ...opts }) };
}

test('two simultaneous resumes of two sessions give one launch', () => {
  const f = stagingFixture();
  try {
    const first = f.stage({ sessionId: 'a' });
    assert.ok(first.claim.at);
    assert.throws(() => f.stage({ sessionId: 'b' }), /resumed by another session/);
    assert.equal(readLaunchClaim(f.root, 'demo').sessionId, 'a');
    // The same session stages again (a relaunch after a hand-back) and keeps its claim.
    assert.ok(f.stage({ sessionId: 'a' }).scriptPath);
  } finally { f.done(); }
});

test('a claim is honoured inside its window after the staging exited, and a stale one is taken over', () => {
  const f = fixture();
  try {
    const t = Date.now();
    takeLaunchClaim(f.root, 'demo', { sessionId: 'a', now: t });
    assert.throws(() => takeLaunchClaim(f.root, 'demo', { sessionId: 'b', now: t + CLAIM_STALE_MS - 1000 }), /resumed by another session/);
    const taken = takeLaunchClaim(f.root, 'demo', { sessionId: 'b', now: t + CLAIM_STALE_MS + 1000 });
    assert.equal(taken.tookOver.sessionId, 'a');
    assert.equal(readLaunchClaim(f.root, 'demo').sessionId, 'b');
  } finally { f.done(); }
});

test('a failed launch frees its claim, and the first progress set of the driver removes it', () => {
  const f = fixture();
  try {
    takeLaunchClaim(f.root, 'demo', { sessionId: 'a' });
    assert.equal(releaseLaunchClaim(f.root, 'demo', { owner: 'b' }), false, 'another session does not free it');
    const cli = spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'stage-yolo-driver.mjs'), f.root, '--slug', 'demo', '--release'], { encoding: 'utf8', env: { ...process.env, CLAUDE_CODE_SESSION_ID: 'a', WF_SESSION_ID: '' } });
    assert.equal(cli.status, 0, cli.stderr);
    assert.deepEqual(JSON.parse(cli.stdout), { released: true });
    assert.equal(existsSync(launchClaimPath(f.root, 'demo')), false);
    takeLaunchClaim(f.root, 'demo', { sessionId: 'a' });
    const wf = spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'progress', 'set', f.root, 'demo', '--run', 'r1', '--driver', 'yolo', '--status', 'running'], { encoding: 'utf8', env: { ...process.env, SDLC_DRIVER_PID: String(process.pid), SDLC_RUN_THREAD: 'thread-a' } });
    assert.equal(wf.status, 0, wf.stderr);
    assert.equal(existsSync(launchClaimPath(f.root, 'demo')), false);
    const p = JSON.parse(readFileSync(path.join(f.dir, 'progress.json'), 'utf8'));
    assert.deepEqual([p.hostPid, p.sessionId], [process.pid, 'thread-a']);
  } finally { f.done(); }
});

test('a staging that fails after its claim frees the claim', () => {
  const f = stagingFixture();
  try {
    assert.throws(() => f.stage({ sessionId: 'a', source: path.join(f.root, 'no-such-driver.js') }));
    assert.equal(existsSync(launchClaimPath(f.root, 'demo')), false);
  } finally { f.done(); }
});

// ---------------------------------------------------------------- the pre-flight

test('runnerOf names the program of a suite command', () => {
  assert.equal(runnerOf('npm test'), 'npm');
  assert.equal(runnerOf('CI=1 FOO=bar ./gradlew test'), './gradlew');
  assert.equal(runnerOf('env NODE_ENV=test "node" x.js'), 'node');
  assert.equal(runnerOf(''), null);
});

test('the pre-flight refuses a runner that is not found and the project check that fails, each with its fix', () => {
  const f = fixture();
  try {
    const cfg = (testProfile) => writeFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), JSON.stringify({ testProfile }));
    // The probe runs in the shell of an agent's command and prints the runners that it did not find.
    const probes = [];
    const run = (file, args, o) => { const script = [file, ...args].join(' '); probes.push(script); return { status: 0, stdout: script.includes('no-such-runner-xyz') ? 'missing: no-such-runner-xyz\n' : '' }; };
    cfg({ fast: { command: 'npm test' } });
    assert.equal(preflight(f.root, { slug: 'demo', git: false, run }), null, 'npm is found');
    assert.match(probes[0], /npm/);
    cfg({ fast: { command: 'no-such-runner-xyz test' }, full: { command: './missing-gradlew build' } });
    const p = preflight(f.root, { slug: 'demo', git: false, run });
    assert.equal(p.item, 'test runner');
    assert.match(p.problem, /no-such-runner-xyz/);
    assert.match(p.problem, /\.\/missing-gradlew/);
    assert.equal(p.fix.who, 'person');
    // The project's own check: a failure refuses with its output, a pass lets the run go.
    const shells = [];
    const shell = (command, o) => { shells.push([command, o.timeoutMs, o.shell]); return command.includes('down') ? { status: 3, stdout: 'the database is down\n', stderr: '' } : { status: 0, stdout: '', stderr: '' }; };
    cfg({ preflight: 'check-db down' });
    const own = preflight(f.root, { slug: 'demo', git: false, run, shell });
    assert.equal(own.item, 'testProfile.preflight');
    assert.match(own.problem, /failed \(exit 3\): check-db down — the database is down/);
    assert.deepEqual(shells[0], ['check-db down', 5000, 'agent']);
    cfg({ preflight: 'check-db up' });
    assert.equal(preflight(f.root, { slug: 'demo', git: false, run, shell }), null);
  } finally { f.done(); }
});

test('the pre-flight refuses a move to the branch of the workflow that would carry changes', () => {
  const f = fixture();
  try {
    const git = (...a) => spawnSync('git', ['-C', f.root, ...a], { encoding: 'utf8' });
    git('init', '-q', '-b', 'main');
    git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init');
    writeFileSync(path.join(f.dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nbranch: feat/demo\nbase-branch: main\n---\n');
    assert.equal(preflight(f.root, { slug: 'demo' }), null, 'a clean checkout moves');
    writeFileSync(path.join(f.root, 'work.txt'), 'x\n');
    const p = preflight(f.root, { slug: 'demo' });
    assert.equal(p.item, 'git');
    assert.match(p.problem, /on main, not on feat\/demo, and holds 1 changed file \(work\.txt\)/);
    writeFileSync(path.join(f.dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nbase-branch: gone\n---\n');
    assert.match(preflight(f.root, { slug: 'demo' }).problem, /the base branch gone of demo is not reachable/);
  } finally { f.done(); }
});

test('the pre-flight refuses gh that is not logged in only for a run that reaches a pull request', () => {
  const f = fixture();
  try {
    const run = (cmd, args, o) => (cmd === 'gh' ? { status: 1, stdout: '', stderr: 'not logged in' } : spawnSync(cmd, args, o));
    assert.equal(preflight(f.root, { git: false, run }), null);
    assert.equal(preflight(f.root, { git: false, gh: true, run }).item, 'gh');
  } finally { f.done(); }
});

// ---------------------------------------------------------------- hosts and the server

test('drive.detachDefault detaches on Codex only', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), JSON.stringify({ drive: { detachDefault: true } }));
    assert.equal(detachDefaultOf(f.root, { SDLC_HOST: 'codex' }), true);
    assert.equal(detachDefaultOf(f.root, { CODEX_THREAD_ID: 't1' }), true);
    assert.equal(detachDefaultOf(f.root, {}), false, 'Claude Code keeps the attached driver');
    writeFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), '{}');
    assert.equal(detachDefaultOf(f.root, { SDLC_HOST: 'codex' }), false, 'off by default');
  } finally { f.done(); }
});

test('the wf server tells the runs once, on the first call of the session, never of a sub-agent', () => {
  resetRunsCheck();
  const seen = [];
  const notice = (root, o) => { seen.push(o.sessionId); return 'Workflow runs:\n- demo: x'; };
  const r = { ok: true, data: 1 };
  assert.deepEqual(withRunsNotice(r, { agent_id: 'a1', agent_type: 'implement' }, { rootDir: '.', notice }), r, 'a sub-agent call');
  assert.deepEqual(withRunsNotice(r, { session_id: 's1' }, { rootDir: '.', notice }).warnings, ['Workflow runs:\n- demo: x']);
  assert.deepEqual(withRunsNotice(r, { session_id: 's1' }, { rootDir: '.', notice }), r, 'once per server start');
  assert.deepEqual(seen, ['s1']);
  resetRunsCheck();
});
