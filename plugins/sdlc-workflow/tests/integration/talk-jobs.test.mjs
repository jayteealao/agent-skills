// The talk of a run with real processes: a long command as a job that keeps a claim, a wait that a
// message of another agent ends, and a question wait that a message ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { actAsPerson } from '../helpers/person.mjs';

// The answer to a held question is the person's: the calls run as the person.
actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-talk-jobs-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  const cli = (...args) => spawnSync(process.execPath, [wf, ...args], { encoding: 'utf8', timeout: 60_000 });
  const talk = (verb, ...args) => cli('talk', verb, root, 'demo', ...args);
  return {
    root, dir, cli, talk,
    done: () => { talk('jobs', '--stop'); rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); },
  };
}
const sleepJs = (ms, code = 0) => `setTimeout(()=>process.exit(${code}),${ms})`;
const jobId = (out) => /J-[0-9TZ]+-[0-9a-f]+/.exec(out)?.[0] ?? null;

test('a job keeps the claim of its starter while it runs, gives it back at its end, and the wait prints the exit', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), JSON.stringify({ resources: [{ key: 'box', about: 'the one test machine' }] }));
    assert.match(f.talk('resources').stdout, /^box — the one test machine: free/);
    let r = f.talk('job', '--as', 'verify:api', '--claim', 'box', '--', process.execPath, '-e', sleepJs(200));
    assert.match(r.stderr, /verify:api does not hold box/, 'a job cannot keep a claim that its starter does not hold');
    r = f.talk('wait', '--as', 'verify:api', '--claim', 'box', '--seconds', '5');
    assert.match(r.stdout, /^you hold box until \d\d:\d\d \(epoch 1\)/, r.stdout + r.stderr);
    assert.equal(f.talk('claim', 'box', '--as', 'implement:web').status, 1, 'the second agent does not get it');
    r = f.talk('job', '--as', 'verify:api', '--name', 'end-run', '--claim', 'box', '--', process.execPath, '-e', `console.log('ran');${sleepJs(1500, 3)}`);
    assert.equal(r.status, 0, r.stderr);
    const id = jobId(r.stdout);
    assert.ok(id, r.stdout);
    assert.match(f.talk('resources').stdout, /box — the one test machine: held by verify:api@demo until .*; waiting: implement:web@demo/);
    // The resource belongs to the project: an agent of another workflow sees the same holder and does not get it.
    mkdirSync(path.join(f.root, '.ai', 'workflows', 'other'), { recursive: true });
    const other = f.cli('talk', 'claim', f.root, 'other', 'box', '--as', 'verify:api');
    assert.equal(other.status, 1, 'the same agent name in another workflow is another holder');
    assert.match(other.stdout, /box is held by verify:api@demo/);
    r = f.talk('wait', '--as', 'verify:api', '--job', id, '--seconds', '30');
    assert.match(r.stdout, new RegExp(`^the job ${id} ended: exit 3\\. Output: `), r.stdout + r.stderr);
    assert.match(r.stdout, /--- the end of the output ---\nran/);
    // The runner gave the resource back: the agent that waited takes it.
    assert.match(f.talk('wait', '--as', 'implement:web', '--claim', 'box', '--seconds', '10').stdout, /^you hold box until .* \(epoch 2\)/);
    assert.match(f.talk('jobs').stdout, new RegExp(`^${id} end-run by verify:api: exit 3`));
    assert.match(f.talk('list').stdout, /resources:\n {2}box: held by implement:web@demo/);
  } finally { f.done(); }
});

test('jobs on two resources of the project run at once; a job on a held resource waits its turn', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), JSON.stringify({ resources: [{ key: 'mac', about: 'a host of the project' }, { key: 'vps', about: 'another host' }] }));
    for (const [as, key] of [['verify:api', 'mac'], ['verify:web', 'vps']]) {
      assert.match(f.talk('wait', '--as', as, '--claim', key, '--seconds', '5').stdout, new RegExp(`^you hold ${key}`));
    }
    const ids = [['verify:api', 'mac'], ['verify:web', 'vps']].map(([as, key]) => {
      const r = f.talk('job', '--as', as, '--name', `run-${key}`, '--claim', key, '--', process.execPath, '-e', sleepJs(3000));
      assert.equal(r.status, 0, r.stderr);
      return jobId(r.stdout);
    });
    const jobs = f.talk('jobs').stdout;
    for (const [i, key] of [[0, 'mac'], [1, 'vps']]) assert.match(jobs, new RegExp(`^${ids[i]} run-${key} by .*: running, .*holds ${key}`, 'm'), jobs);
    assert.equal(f.talk('claim', 'mac', '--as', 'review:api').status, 1, 'a third agent waits for mac');
  } finally { f.done(); }
});

test('a message ends a question wait too: the stage reads it, then waits on', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, 'state.yaml'), 'schema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\nupdated-at: "2026-11-25T10:00:00Z"\n');
    const decide = (...args) => f.cli('decide', ...args);
    assert.equal(decide('hold', f.root, 'demo', '--key', 'db', '--question', 'Which database?', '--stage', 'plan', '--slice', 'api').status, 0);
    f.talk('post', '--as', 'implement:web', '--to', 'api', '--text', 'the cache key moved to src/key.js');
    let r = decide('wait', f.root, 'demo', '--key', 'db', '--stage', 'plan', '--slice', 'api', '--seconds', '20');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^message: T-1 .* implement:web → api: the cache key moved to src\/key\.js\n/);
    assert.match(r.stdout, /still waiting for: db\. Run this command again now\./);
    // The same wait again blocks for its time: the message was read.
    r = decide('wait', f.root, 'demo', '--key', 'db', '--stage', 'plan', '--slice', 'api', '--seconds', '0.05');
    assert.match(r.stdout, /^still waiting for: db\. Run this command again now\./);
    // A wait of the talk for the same key returns the answer of the person.
    decide('add', f.root, 'demo', '--key', 'db', '--question', 'Which database?', '--answer', 'sqlite', '--by', 'person');
    assert.match(f.talk('wait', '--as', 'plan:api', '--key', 'db', '--seconds', '5').stdout, /^answered: .*sqlite/);
    const journal = readFileSync(path.join(f.dir, '.driver-journal.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.ok(journal.some((l) => l.event === 'waiting') && journal.some((l) => l.event === 'wait-end'), 'the watch reads that the agent waits');
  } finally { f.done(); }
});

test('a job started from a worktree folder runs there, not in the project root', () => {
  const f = fixture();
  try {
    const copy = path.join(f.root, 'worktree');
    mkdirSync(copy);
    const r = spawnSync(process.execPath, [wf, 'talk', 'job', f.root, 'demo', '--as', 'verify:api', '--name', 'where', '--', process.execPath, '-e', 'console.log(process.cwd())'], { cwd: copy, encoding: 'utf8', timeout: 60_000 });
    assert.equal(r.status, 0, r.stderr);
    const id = jobId(r.stdout);
    const w = f.talk('wait', '--as', 'verify:api', '--job', id, '--seconds', '30');
    assert.match(w.stdout, /ended: exit 0/, w.stdout + w.stderr);
    const log = /Output: (.+) \(\d+ bytes\)/.exec(w.stdout)?.[1];
    assert.equal(readFileSync(log, 'utf8').trim().toLowerCase(), copy.toLowerCase());
  } finally { f.done(); }
});
