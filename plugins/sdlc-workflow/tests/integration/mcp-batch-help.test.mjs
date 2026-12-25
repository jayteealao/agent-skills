// What the eval of the wf tools found: several steps go in one call, help names the tool call and
// the fields of an operation, and a job of no workflow is waited for by its id.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { SLUG, makeFixture } from '../evals/code-mode/fixture.mjs';
import { readSteps } from '../../lib/steps.mjs';
import { startJob } from '../../lib/jobs.mjs';
import { SERVER_JOBS, callTool } from '../../mcp/tools.mjs';

function project(opts) {
  const top = mkdtempSync(join(tmpdir(), 'mcp-batch-'));
  const f = makeFixture(join(top, 'repo'), opts);
  return { ...f, done: () => rmSync(top, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) };
}

test('wf_step steps: several steps of a slice in one call, in order; the first failure stops it', async () => {
  const p = project({ suite: false });
  try {
    const ok = await callTool('wf_step', { slug: SLUG, slice: 's3', steps: [{ op: 'done', n: 3, sha: 'HEAD' }, { op: 'start', n: 4, title: 'Docs' }, { op: 'done', n: 4, 'no-change': true }] }, { root: p.root });
    assert.equal(ok.ok, true, JSON.stringify(ok.error));
    assert.equal(ok.data.length, 3);
    const rows = readSteps(p.dir).filter((r) => r.slice === 's3');
    assert.ok(rows.some((r) => r.event === 'done' && r.step === 4 && r.noChange), 'step 4 is done with no change');
    // The plan of s3 has steps 1 to 4: the batch starts step 4 again, fails on its second step, and stops.
    const starts = () => readSteps(p.dir).filter((r) => r.slice === 's3' && r.event === 'start' && r.step === 4).length;
    const before = starts();
    const bad = await callTool('wf_step', { slug: SLUG, slice: 's3', steps: [{ op: 'start', n: 4, title: 'Docs again' }, { op: 'nosuch', n: 4 }, { op: 'start', n: 4 }] }, { root: p.root });
    assert.equal(bad.ok, false);
    assert.match(bad.error.message, /^step 2 of steps/);
    assert.equal(bad.done.length, 1, 'the step before the failure is kept');
    assert.equal(starts(), before + 1, 'no step runs after the failure');
  } finally { p.done(); }
});

test('wf_query help: the tool, the fields and the call of each operation that the words name', async () => {
  const p = project({ findings: false, suite: false });
  try {
    const one = await callTool('wf_query', { op: 'help', command: 'profile run' }, { root: p.root });
    assert.equal(one.ok, true, JSON.stringify(one.error));
    assert.deepEqual(one.calls, [{ op: 'profile run', tool: 'wf_job', required: ['suite'], optional: ['reason'], call: 'wf_job { "op": "profile run", "suite": "<suite>" }' }]);
    const step = await callTool('wf_query', { op: 'help', command: 'step' }, { root: p.root });
    const done = step.calls.find((c) => c.op === 'step done');
    assert.equal(done.tool, 'wf_step');
    assert.deepEqual(done.required, ['slug', 'slice', 'n']);
    assert.ok(done.optional.includes('no-change (true)'));
    assert.equal(typeof step.data, 'string', 'the CLI help is still there');
  } finally { p.done(); }
});

test('code mode: board.move takes the key of a new thread as `to` too', async () => {
  const p = project({ findings: false, suite: false });
  try {
    const r = await callTool('wf_run', { slug: SLUG, code: "wf.board.move(['i1', 'i2'], 'sync', { newThread: { name: 'Sync engine' } }); return wf.board.items({ thread: 'sync' }).map((i) => i.key);" }, { root: p.root });
    assert.equal(r.ok, true, JSON.stringify(r.error));
    assert.deepEqual(r.data, ['i1', 'i2']);
  } finally { p.done(); }
});

test('code mode: the code may declare a name of the sandbox (open, process, module)', async () => {
  const p = project({ findings: false, suite: false });
  try {
    const r = await callTool('wf_query', { slug: SLUG, code: "const open = wf.status.summary(); const process = 1; const module = 2; return [typeof open, process + module];" }, { root: p.root });
    assert.equal(r.ok, true, JSON.stringify(r.error));
    assert.deepEqual(r.data, ['object', 3]);
  } finally { p.done(); }
});

test('with an op, code is the field of the op (design component link --code), not code mode', async () => {
  const p = project({ findings: false, suite: false });
  const saved = process.env.SDLC_HOME;
  process.env.SDLC_HOME = join(p.root, '..', 'home');
  try {
    mkdirSync(join(p.root, 'src'), { recursive: true });
    writeFileSync(join(p.root, 'src', 'Row.tsx'), 'export function Row() { return null; }\n');
    for (const args of [{ op: 'design init' }, { op: 'design component add', key: 'row' }]) {
      const r = await callTool('wf_run', args, { root: p.root });
      assert.equal(r.ok, true, JSON.stringify(r.error));
    }
    const link = await callTool('wf_run', { op: 'design component link', key: 'row', code: 'src/Row.tsx', name: 'Row' }, { root: p.root });
    assert.equal(link.ok, true, JSON.stringify(link.error));
    assert.match(link.data, /Row in src\/Row\.tsx/);
  } finally {
    if (saved === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = saved;
    p.done();
  }
});

test('describe of one command is its help, with the calls', async () => {
  const p = project({ findings: false, suite: false });
  try {
    const r = await callTool('wf_query', { op: 'describe', command: 'slice drop' }, { root: p.root });
    assert.equal(r.ok, true, JSON.stringify(r.error));
    assert.equal(r.calls[0].tool, 'wf_run');
    assert.match(r.warnings[0], /describe takes no command/);
  } finally { p.done(); }
});

test('a write returns the state it changed, and status names the stop of the last run', async () => {
  const p = project({ suite: false });
  try {
    const set = await callTool('wf_run', { op: 'record set', slug: SLUG, name: '03-slice', path: ['slices[s4].status=in-progress', 'slices[s5].status=in-progress'] }, { root: p.root });
    assert.deepEqual(set.after, { 'slices[s4].status': 'in-progress', 'slices[s5].status': 'in-progress' });
    const drop = await callTool('wf_run', { op: 'slice drop', slug: SLUG, slice: 's6', reason: 'merged into s5' }, { root: p.root });
    assert.equal(drop.after.status, 'dropped');
    const fixed = await callTool('wf_run', { op: 'findings set', slug: SLUG, id: 'COR-1', status: 'fixed', commit: 'HEAD' }, { root: p.root });
    assert.equal(fixed.after.status, 'fixed');
    const steps = await callTool('wf_step', { slug: SLUG, slice: 's3', steps: [{ op: 'done', n: 3, sha: 'HEAD' }, { op: 'start', n: 4, title: 'Docs' }] }, { root: p.root });
    assert.deepEqual([steps.after.done, steps.after.current?.n], [[1, 2, 3], 4]);
    const read = await callTool('wf_read', { slug: SLUG, items: [{ op: 'decide list' }] }, { root: p.root });
    assert.equal(read.after, undefined, 'a read has no after');
    const status = await callTool('wf_context', { op: 'status', slug: SLUG }, { root: p.root });
    assert.deepEqual([status.data.lastRun.status, status.data.lastRun.stoppedAt], ['stopped', 'implement s3 step 3']);
  } finally { p.done(); }
});

test('a job of no workflow points to its wait, and the wait gives its end', async () => {
  const p = project({ findings: false });
  try {
    const j = await callTool('wf_job', { op: 'profile run', suite: 'fast' }, { root: p.root });
    assert.equal(j.ok, true, JSON.stringify(j.error));
    assert.deepEqual(j.next[0].arguments, { for: 'job', job: j.data.job });
    assert.ok(!j.next.some((n) => n.arguments.op === 'talk wait'), 'no talk wait on the folder of the server');
    const w = await callTool('wf_wait', j.next[0].arguments, { root: p.root });
    assert.equal(w.ok, true, JSON.stringify(w.error));
    assert.equal(w.data.state, 'done');
    assert.equal(w.data.exit, 0);
    // The JSON output of profile run is the result of the job, with what went into the profile.
    assert.equal(w.data.result.suite, 'fast');
    assert.equal(typeof w.data.result.recorded.measuredSeconds, 'number');
    const none = await callTool('wf_wait', { for: 'job', job: 'J-nosuch' }, { root: p.root });
    assert.equal(none.ok, false);
    // Several jobs in one call: it ends as one ends, gives that one, and next waits for the rest.
    const go = join(p.root, 'go');
    const slow = startJob(p.root, SERVER_JOBS, { argv: [process.execPath, '-e', `const t = setInterval(() => { if (require("fs").existsSync(${JSON.stringify(go)})) clearInterval(t); }, 50)`], key: 'slow', by: 'test', name: 'slow', maxMs: 60_000 });
    try {
      const both = await callTool('wf_wait', { for: 'job', job: [slow.id, j.data.job] }, { root: p.root });
      assert.deepEqual([both.data.ended.map((x) => x.job), both.data.running], [[j.data.job], [slow.id]]);
      assert.deepEqual(both.next[0].arguments, { for: 'job', job: [slow.id] });
      const listed = await callTool('wf_wait', { for: 'job', job: `${slow.id}, ${j.data.job}` }, { root: p.root });
      assert.deepEqual(listed.data.running, [slow.id], 'a list with commas is the same call');
      const lost = await callTool('wf_wait', { for: 'job', job: [slow.id, 'J-nosuch'] }, { root: p.root });
      assert.equal(lost.ok, false);
    } finally {
      // The job ends by itself, so nothing holds the folder of the test.
      writeFileSync(go, '');
      await callTool('wf_wait', { for: 'job', job: slow.id }, { root: p.root });
    }
  } finally { p.done(); }
});
