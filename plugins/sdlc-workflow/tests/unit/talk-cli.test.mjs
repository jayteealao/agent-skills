// The forms of `wf.mjs talk` (lib/talk-cli.mjs): who posts, what an issue read gives, and where a job runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { runTalk } from '../../lib/talk-cli.mjs';
import { readTalk } from '../../lib/talk.mjs';
import { listJobs, stopJobs } from '../../lib/jobs.mjs';

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-talk-cli-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  const talk = (verb, opt = {}, arg = undefined, command = []) => {
    const lines = [];
    const code = runTalk([verb, root, 'demo', arg], opt, { out: (v) => lines.push(v), command });
    return { code, out: lines.length === 1 ? lines[0] : lines };
  };
  return {
    root, dir, talk,
    done: () => {
      // A job runs in its folder: Windows removes the folder only after the job ended.
      const until = Date.now() + 20_000;
      while (Date.now() < until && listJobs(root, 'demo').some((j) => j.state === 'running')) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
      try { stopJobs(root, 'demo'); } catch { /* none */ }
      rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    },
  };
}

test('talk post: the actor is --as, or --stage with --slice; the person and a malformed name are refused', () => {
  const f = fixture();
  try {
    f.talk('post', { as: 'session', to: 'api', text: 'the cache key moved' });
    f.talk('post', { stage: 'verify', slice: 'api', to: 'web', kind: 'handover', text: 'fix in abc123' });
    f.talk('post', { stage: 'review', to: 'all', text: 'slug-wide' });
    assert.deepEqual(readTalk(f.dir).map((e) => e.by), ['session', 'verify:api', 'review:slug-wide']);
    assert.throws(() => f.talk('post', { as: 'person', to: 'api', text: 'x' }), /the person does not post here/);
    assert.throws(() => f.talk('post', { as: 'verify api', to: 'api', text: 'x' }), /--as must be session, driver or <stage>:<slice>/);
    assert.throws(() => f.talk('post', { to: 'api', text: 'x' }), /--as must be/);
    assert.equal(readTalk(f.dir).length, 3, 'a refused post writes nothing');
  } finally { f.done(); }
});

test('talk read --issues lists the open issues for anyone, and leaves no receipt', () => {
  const f = fixture();
  try {
    f.talk('post', { as: 'implement:api', issue: true, text: 'npm test -- cache: stale key after logout', refs: 'src/cache.ts' });
    f.talk('post', { as: 'implement:api', to: 'web', text: 'not an issue' });
    const r = f.talk('read', { issues: true, json: true });
    assert.equal(r.code, 0);
    assert.equal(r.out.actor, 'session');
    assert.deepEqual(r.out.issues.map((i) => [i.id, i.by, i.text]), [['T-1', 'implement:api', 'npm test -- cache: stale key after logout']]);
    assert.match(f.talk('read', { issues: true }).out, /^T-1 \d\d:\d\d implement:api: npm test -- cache: stale key after logout \{src\/cache\.ts\}$/);
    assert.equal(readTalk(f.dir).filter((e) => e.ev === 'read').length, 0, 'an issue read writes no receipt');
    // A read of the inbox of an agent does write its receipt.
    assert.match(f.talk('read', { as: 'implement:web' }).out, /T-2 .* not an issue/);
    assert.equal(readTalk(f.dir).filter((e) => e.ev === 'read').length, 1);
    assert.match(f.talk('read', { as: 'implement:web' }).out, /^no new messages for implement:web$/);
  } finally { f.done(); }
});

test('talk job records the folder that --cwd names', () => {
  const f = fixture();
  try {
    const sub = path.join(f.root, 'copy');
    mkdirSync(sub);
    const r = f.talk('job', { as: 'verify:api', name: 'where', cwd: sub, json: true }, undefined, [process.execPath, '-e', '0']);
    assert.equal(r.code, 0);
    assert.equal(r.out.cwd, sub);
  } finally { f.done(); }
});

test('talk job with no --cwd runs in the folder of the call, not the project root, and talk jobs names it', () => {
  const f = fixture();
  const was = process.cwd();
  try {
    // An agent in a worktree calls with the project root as <root>.
    const copy = path.join(f.root, 'worktree');
    mkdirSync(copy);
    process.chdir(copy);
    const r = f.talk('job', { as: 'verify:api', name: 'where', json: true }, undefined, [process.execPath, '-e', '0']);
    assert.equal(r.out.cwd, copy);
    assert.match(f.talk('jobs').out, new RegExp(`in the folder ${copy.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}`));
  } finally { process.chdir(was); f.done(); }
});
