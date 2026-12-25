// The compose sync on a local remote: the fence of the owners (a non-owner, a stale owner, a
// claim on an old copy, two computers that make one workflow, a hand-over, add-only messages),
// the guards (nothing that no commit may hold reaches the remote), and a kill at each step (no
// write that was on the disk is lost).
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { SNAPSHOT_CACHE, composeSync, gitFailure, mayChange, parseOwner } from '../../lib/records-compose.mjs';
import { keptOutOfCommits } from '../../lib/records-sync.mjs';

const ENGINE = join(import.meta.dirname, '..', '..', 'lib', 'records-compose.mjs');
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function world() {
  const top = mkdtempSync(join(tmpdir(), 'records-compose-'));
  const bare = join(top, 'h.git');
  git(top, 'init', '-q', '--bare', '-b', 'main', bare);
  const saved = { ...process.env };
  Object.assign(process.env, { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@x', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@x', SDLC_HOME: join(top, 'sdlc') });
  const clone = (name) => {
    const dir = join(top, name);
    git(top, 'clone', '-q', '-c', 'core.autocrlf=false', bare, dir);
    git(dir, 'symbolic-ref', 'HEAD', 'refs/heads/main');
    return dir;
  };
  const w = (dir, p, s) => { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), s); };
  const r = (dir, p) => (existsSync(join(dir, p)) ? readFileSync(join(dir, p), 'utf8') : null);
  const up = (p) => { try { return git(bare, 'show', `main:${p}`); } catch { return null; } };
  const sync = (dir, me) => composeSync(dir, { me, held: (p) => (keptOutOfCommits(p, dir) ? 'kept out of the commits' : null), kill: null });
  const done = () => {
    for (const k of Object.keys(process.env)) if (!(k in saved)) delete process.env[k];
    Object.assign(process.env, saved);
    rmSync(top, { recursive: true, force: true, maxRetries: 5 });
  };
  return { top, bare, clone, w, r, up, sync, done };
}

/** Computers c and d, with four workflows of project p that c owns, on the remote. */
function two(x) {
  const c = x.clone('C');
  x.w(c, '.gitignore', '*/INDEX.md\n.draft/\n');
  for (const u of ['x', 'y', 'z']) { x.w(c, `p/${u}/owner`, 'c 1\n'); x.w(c, `p/${u}/log`, '1\n'); }
  assert.equal(x.sync(c, 'c').pushed, true);
  const d = x.clone('D');
  x.sync(d, 'd');
  return { c, d };
}

test('the owner rules', () => {
  assert.deepEqual(parseOwner('dragon 3\n'), { machine: 'dragon', epoch: 3 });
  assert.equal(parseOwner('Dragon x'), null);
  const t = (m) => new Map(Object.entries(m));
  const text = (e) => e ?? '';
  const u = { kind: 'workflow', unit: 'p/x' };
  const B = t({ 'p/x/owner': 'c 1' });
  assert.equal(mayChange(u, ['p/x/log'], { B, U: B, L: B, text, me: 'c' }), true, 'the owner');
  assert.equal(mayChange(u, ['p/x/log'], { B, U: B, L: B, text, me: 'd' }), false, 'not the owner');
  assert.equal(mayChange(u, ['p/x/owner'], { B, U: B, L: t({ 'p/x/owner': 'd 2' }), text, me: 'd' }), true, 'a claim at n + 1');
  assert.equal(mayChange(u, ['p/x/owner'], { B, U: B, L: t({ 'p/x/owner': 'd 3' }), text, me: 'd' }), false, 'a claim that skips an epoch');
  assert.equal(mayChange({ kind: 'machine', unit: '.machines/c', machine: 'c' }, ['.machines/c.json'], { B, U: B, L: B, text, me: 'd' }), false);
});

test('the fence: a non-owner, a stale owner, a claim on an old copy, two makers, a hand-over, messages', () => {
  const x = world();
  try {
    const { c, d } = two(x);
    let a;
    x.w(d, 'p/x/log', 'intruder\n'); a = x.sync(d, 'd');
    assert.ok(x.up('p/x/log') === '1' && a.fenced.includes('p/x') && a.parked, 'a non-owner is parked');
    x.w(d, 'p/x/log', '1\n'); x.sync(d, 'd');

    x.w(d, 'p/x/owner', 'd 2\n'); x.w(d, 'p/x/log', 'd work\n');
    x.w(c, 'p/x/log', 'c late\n'); x.w(c, 'p/y/log', 'c y2\n');
    x.sync(d, 'd'); a = x.sync(c, 'c');
    assert.deepEqual(a.fenced, ['p/x'], 'only the taken unit stops');
    assert.equal(x.up('p/y/log'), 'c y2');
    assert.equal(x.up('p/x/log'), 'd work');
    assert.deepEqual(x.sync(c, 'c').fenced, ['p/x'], 'the stale owner stays fenced');
    assert.equal(x.r(c, 'p/x/log'), 'c late\n', 'its late work stays on its disk');

    x.w(c, 'p/y/inbox/c1', 'c'); x.w(d, 'p/y/inbox/d1', 'd');
    x.sync(c, 'c'); x.sync(d, 'd'); x.sync(c, 'c');
    assert.equal(x.r(c, 'p/y/inbox/d1'), 'd');
    assert.equal(x.r(d, 'p/y/inbox/c1'), 'c');
    x.w(d, 'p/y/inbox/c1', 'evil'); x.sync(d, 'd');
    assert.equal(x.up('p/y/inbox/c1'), 'c', 'a message is never changed');
    x.w(d, 'p/y/inbox/c1', 'c');

    x.w(c, 'p/z/log', 'c newest\n'); x.sync(c, 'c');
    x.w(d, 'p/z/owner', 'd 2\n'); x.sync(d, 'd');
    assert.equal(x.up('p/z/owner'), 'c 1', 'a claim on an old copy is refused');

    x.w(c, 'p/y/é ü.md', 'ok\n'); x.sync(c, 'c'); x.sync(d, 'd');
    assert.equal(x.r(d, 'p/y/é ü.md'), 'ok\n', 'a file name that is not ASCII');

    x.w(c, 'p/m/owner', 'c 1\n'); x.w(d, 'p/m/owner', 'd 1\n'); x.w(c, 'p/m/a', 'C'); x.w(d, 'p/m/a', 'D');
    x.sync(c, 'c'); a = x.sync(d, 'd');
    assert.ok(x.up('p/m/a') === 'C' && a.fenced.includes('p/m'), 'two computers make one workflow: the first wins');

    x.w(c, 'p/y/owner', 'd 2\n'); x.sync(c, 'c'); x.sync(d, 'd');
    x.w(d, 'p/y/log', 'd has it\n'); x.sync(d, 'd');
    assert.equal(x.up('p/y/log'), 'd has it', 'a hand-over');
  } finally { x.done(); }
});

test('the guards: nothing that no commit may hold reaches the remote', () => {
  const x = world();
  try {
    mkdirSync(process.env.SDLC_HOME, { recursive: true });
    writeFileSync(join(process.env.SDLC_HOME, 'config.json'), JSON.stringify({ records: { 'max-file-mb': 0.001 } }));
    const { c } = two(x);
    x.w(c, 'p/x/.draft/04-plan.md', 'draft');
    x.w(c, 'p/INDEX.md', 'generated');
    x.w(c, 'p/answers.jsonl', '{}\n');
    x.w(c, 'p/x/big.bin', 'x'.repeat(4096));
    x.w(c, 'README.md', 'no unit');
    x.w(c, 'p/x/log', 'sent\n');
    x.w(c, 'p/y/records.lock', JSON.stringify({ pid: process.pid, host: hostname(), at: new Date().toISOString(), id: 'a' }));
    x.w(c, 'p/y/log', 'held while written\n');
    const a = x.sync(c, 'c');
    assert.equal(x.up('p/x/log'), 'sent');
    for (const p of ['p/x/.draft/04-plan.md', 'p/INDEX.md', 'p/answers.jsonl', 'p/x/big.bin', 'README.md', 'p/y/records.lock']) assert.equal(x.up(p), null, p);
    assert.equal(x.up('p/y/log'), '1', 'a unit whose lock is held waits');
    assert.ok(a.held.some((h) => h.path === 'README.md' && /no unit/.test(h.why)));
    rmSync(join(c, 'p/y/records.lock'));
    x.sync(c, 'c');
    assert.equal(x.up('p/y/log'), 'held while written', 'it goes at the next sync');
    assert.equal(x.up('p/x/big.bin'), null);
  } finally { x.done(); }
});

test('a kill at each step loses no write that was on the disk', { timeout: 300_000 }, () => {
  const x = world();
  try {
    const { c, d } = two(x);
    const killed = (dir, me, step) => spawnSync(process.execPath, ['--input-type=module', '-e',
      `import { composeSync } from ${JSON.stringify(`file:///${ENGINE.replace(/\\/g, '/')}`)}; const r = composeSync(process.argv[1], { me: process.argv[2], kill: process.argv[3] }); console.log(JSON.stringify(r));`, dir, me, step], { encoding: 'utf8', env: process.env });
    const steps = ['snapshot', 'compose', 'push', 'apply'];
    let n = 0;
    for (let round = 0; round < 3; round += 1) {
      for (const step of steps) {
        n += 1;
        x.w(c, `p/x/l${n}`, `c${n}\n`);
        x.w(d, `p/inbox-of-d-${n}/owner`, 'd 1\n');
        x.w(d, `p/inbox-of-d-${n}/a`, `d${n}\n`);
        const kc = killed(c, 'c', step);
        assert.equal(kc.status, 9, `${step}: ${kc.stdout}${kc.stderr}`);
        const kd = killed(d, 'd', step);
        assert.equal(kd.status, 9, `${step}: ${kd.stdout}${kd.stderr}`);
        // Between the kills, the other computer pushes, so the next kill meets a remote that moved.
        if (step === 'push') x.sync(d, 'd');
      }
    }
    for (let i = 0; i < 3; i += 1) { x.sync(c, 'c'); x.sync(d, 'd'); }
    for (let i = 1; i <= n; i += 1) {
      assert.equal(x.up(`p/x/l${i}`), `c${i}`);
      assert.equal(x.up(`p/inbox-of-d-${i}/a`), `d${i}`);
      assert.equal(x.r(d, `p/x/l${i}`), `c${i}\n`);
      assert.equal(x.r(c, `p/inbox-of-d-${i}/a`), `d${i}\n`);
    }
    assert.equal(git(c, 'rev-parse', 'main'), git(d, 'rev-parse', 'main'));
  } finally { x.done(); }
});

test('a remote branch that is gone after a sync is not a remote with no files: the folder keeps them', () => {
  const x = world();
  try {
    const { d } = two(x);
    // With no tracking ref either, the remote tip reads as nothing: the sync used to take that as
    // a remote with no files, and removed every unchanged file of the folder.
    git(x.bare, 'update-ref', '-d', 'refs/heads/main');
    git(d, 'update-ref', '-d', 'refs/remotes/origin/main');
    assert.throws(() => x.sync(d, 'd'), /has no branch main, and this clone synced with it before/);
    for (const u of ['x', 'y', 'z']) assert.equal(x.r(d, `p/${u}/log`), '1\n', `p/${u}/log stays on the disk`);
  } finally { x.done(); }
});

test('one sync removes at most the ceiling of files, sent or applied, and a smaller removal goes through', () => {
  const x = world();
  try {
    const { c, d } = two(x);
    const files = Array.from({ length: 8 }, (_, i) => `p/x/f${i}`);
    for (const p of files) x.w(c, p, 'kept\n');
    assert.equal(x.sync(c, 'c').pushed, true);
    x.sync(d, 'd');
    assert.equal(x.r(d, 'p/x/f0'), 'kept\n');
    const run = (dir, me, maxRemovals) => composeSync(dir, { me, held: () => null, kill: null, maxRemovals });

    for (const p of files) rmSync(join(c, p));
    assert.throws(() => run(c, 'c', 3), /lost 8 of its \d+ files since the last sync .*one sync removes at most 3: nothing is sent/);
    assert.equal(x.up('p/x/f0'), 'kept', 'the remote keeps the files');
    assert.equal(run(c, 'c', 10).pushed, true, 'under the ceiling, the removal is sent');
    assert.equal(x.up('p/x/f0'), null);

    assert.throws(() => run(d, 'd', 3), /has 8 fewer files than the last sync .*nothing is sent or applied/);
    for (const p of files) assert.equal(x.r(d, p), 'kept\n', `${p} stays on the disk`);
    assert.ok(run(d, 'd', null).applied >= 8, 'the default ceiling applies a removal of one workflow');
    assert.equal(x.r(d, 'p/x/f0'), null);
  } finally { x.done(); }
});

test('a git failure says a timeout, and a warning before the error is not the error', () => {
  assert.equal(gitFailure({ status: null, err: "warning: in the working copy of 'a', CRLF will be replaced by LF" }, 120_000), 'stopped after 120 s with no answer');
  assert.equal(gitFailure({ status: 128, err: 'warning: CRLF will be replaced\nfatal: not a git repository\n' }, 1000), 'fatal: not a git repository');
  assert.equal(gitFailure({ status: 1, err: '' }, 1000), 'exit 1');
});

test('the snapshot cache: a later change is sent, the skipped files never enter a commit, a tracked one stays', () => {
  const x = world();
  try {
    const c = x.clone('C');
    x.w(c, 'p/x/owner', 'c 1\n'); x.w(c, 'p/x/log', '1\n'); x.w(c, 'p/x/old.png', 'tracked');
    assert.equal(x.sync(c, 'c').pushed, true);
    assert.equal(x.up('p/x/old.png'), 'tracked');
    assert.ok(existsSync(join(c, '.git', SNAPSHOT_CACHE)), 'the snapshot leaves its index');
    const skip = ['**/*.png'];
    const run = () => composeSync(c, { me: 'c', held: () => null, skip, kill: null });
    // An edit after the cache, of the same size: the stat data differs, so the snapshot reads it.
    x.w(c, 'p/x/log', '2\n'); x.w(c, 'p/x/new.png', 'skipped'); x.w(c, 'p/x/old.png', 'changed');
    assert.equal(run().pushed, true);
    assert.equal(x.up('p/x/log'), '2');
    assert.equal(x.up('p/x/new.png'), null, 'a skipped file never enters a commit');
    assert.equal(x.up('p/x/old.png'), 'tracked', 'a tracked skipped file stays at its base entry');
    x.w(c, 'p/x/log', '3\n');
    rmSync(join(c, '.git', SNAPSHOT_CACHE));
    assert.equal(run().pushed, true, 'with no cache, the snapshot starts from the base');
    assert.equal(x.up('p/x/log'), '3');
  } finally { x.done(); }
});

test('a sync keeps the file times in the index of the clone, so git status does not read each file again', () => {
  const x = world();
  try {
    const { c, d } = two(x);
    const unread = (dir) => git(dir, 'ls-files', '--debug').split('\n').filter((l) => l.includes('mtime: 0:0')).length;
    git(c, 'status', '--porcelain');
    assert.equal(unread(c), 0, 'git status saves the time of each file');
    // The file on the disk differs from the index: the normal state of a clone with a change to send.
    x.w(c, 'p/x/log', 'longer than before\n');
    assert.equal(x.sync(c, 'c').pushed, true);
    assert.equal(unread(c), 1, 'only the file that the sync sent has no time');
    assert.equal(git(c, 'status', '--porcelain'), '');
    x.sync(d, 'd');
    assert.equal(git(d, 'status', '--porcelain'), '', 'the computer that applied the change is clean too');
  } finally { x.done(); }
});

test('a writer of this clone that commits by itself is this computer: its changes are sent, and the sync names it', () => {
  const x = world();
  try {
    const c = x.clone('C');
    x.w(c, 'p/w/log', '1\n');
    assert.equal(x.sync(c, 'c').pushed, true);
    // A session on a wf from before the compose sync: it commits each change and pushes it itself.
    x.w(c, 'p/w/log', '2\n');
    git(c, 'add', '-A'); git(c, 'commit', '-q', '-m', 'w: record put'); git(c, 'push', '-q', 'origin', 'main');
    // A newer session of the same computer writes after it, and the committer sends.
    x.w(c, 'p/w/log', '3\n');
    const r = x.sync(c, 'c');
    assert.deepEqual(r.fenced, [], 'no fence: the remote holds what this clone committed');
    assert.equal(r.parked, null);
    assert.equal(x.up('p/w/log'), '3');
    assert.equal(r.directWriter?.commits, 1);
    assert.equal(r.directWriter?.last.subject, 'w: record put');
    // A second computer that changes the same unowned workflow is a race: the copy is parked, and
    // the unit is named as having no owner.
    const d = x.clone('D');
    x.w(d, 'p/w/log', '4\n');
    assert.equal(x.sync(d, 'd').pushed, true);
    x.w(c, 'p/w/log', '5\n');
    const raced = x.sync(c, 'c');
    assert.deepEqual(raced.fenced, ['p/w']);
    assert.deepEqual(raced.unowned, ['p/w']);
    assert.equal(raced.directWriter, undefined, 'the branch is where the last sync left it');
  } finally { x.done(); }
});

test('two references of one picture are one fact: no park, and the local copy becomes the remote one; another picture parks', () => {
  const x = world();
  try {
    const { c, d } = two(x);
    const sha = 'a'.repeat(64);
    const path = 'p/_design/approvals/v1/s.png.img.json';
    // Two computers write the reference of the same picture before either syncs, as a wf from
    // before the plain reference did: each names itself and its time.
    x.w(c, path, `${JSON.stringify({ sha256: sha, bytes: 5, machine: 'c', at: '2026-12-12T10:00:00Z' })}\n`);
    x.w(d, path, `${JSON.stringify({ sha256: sha, bytes: 5, machine: 'd', at: '2026-12-12T10:00:01Z' })}\n`);
    assert.equal(x.sync(c, 'c').pushed, true);
    const a = x.sync(d, 'd');
    assert.deepEqual(a.fenced, [], 'the same picture is not a conflict');
    assert.equal(a.parked, null);
    assert.equal(x.r(d, path), x.r(c, path), 'the local copy is the remote one');
    assert.deepEqual(x.sync(d, 'd').fenced, [], 'the next sync sees no change');

    // Another picture at the same path is a real conflict: it parks.
    const other = 'p/_design/approvals/v1/t.png.img.json';
    x.w(c, other, `${JSON.stringify({ sha256: sha, bytes: 5 })}\n`);
    x.w(d, other, `${JSON.stringify({ sha256: 'b'.repeat(64), bytes: 6 })}\n`);
    x.sync(c, 'c');
    const b = x.sync(d, 'd');
    assert.deepEqual(b.fenced, [other], 'an add-only path is fenced by itself');
    assert.ok(b.parked);
    assert.equal(JSON.parse(x.up(other)).sha256, sha, 'the remote keeps the first picture');
  } finally { x.done(); }
});
