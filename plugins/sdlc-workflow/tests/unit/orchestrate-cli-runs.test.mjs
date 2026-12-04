// scripts/orchestrate.mjs, the commands of a long run: the check of a result file, a validator
// that the machine stopped, a stopped builder widened with unit amend, a planned unit dropped,
// pause and resume, the limits that the person raises, the short state, and the baseline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { run } from '../../scripts/orchestrate.mjs';
import { decideAdd } from '../../lib/wf-ops.mjs';
import { readTalk } from '../../lib/talk.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();
process.env.SDLC_ORCH_NO_PRESSURE = '1';

const S = 'demo';
const B = 'host:claude-sonnet-5-5';
const A = 'host:claude-opus-5-5';
const PASS = 'node -e "process.exit(0)"';

function makeRoot() {
  const root = mkdtempSync(path.join(os.tmpdir(), 'orch-runs-'));
  const git = (...a) => execFileSync('git', ['-C', root, ...a], { stdio: 'ignore' });
  git('init', '-q');
  git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init');
  mkdirSync(path.join(root, '.ai', 'workflows', S), { recursive: true });
  process.env.SDLC_HOME = path.join(root, '.home');
  run(['agents', 'allow', root, S, '--ids', `${B},${A}`, '--words', 'these two']);
  return root;
}
const file = (root, name, value) => { const p = path.join(root, name); writeFileSync(p, typeof value === 'string' ? value : JSON.stringify(value)); return p; };
const o = (root, cmd, ...rest) => (['contract', 'change'].includes(cmd) ? run([cmd, rest[0], root, S, ...rest.slice(1)]) : run([cmd, root, S, ...rest]));
const ok = (r) => { assert.equal(r.ok, true, JSON.stringify(r)); return r; };
const refused = (r, re) => { assert.equal(r.ok, false, JSON.stringify(r)); assert.match(r.error, re); return r; };
const measure = (id, command = PASS) => ({ id, says: `${id} holds.`, kind: 'measure', proof: { command, judge: 'exit' }, source: 'interview' });
const behaviour = (id) => ({ id, says: `${id} holds.`, kind: 'behaviour', proof: { surface: 'the command line', evidence: 'the output' }, source: 'interview' });

function fullRun(root) {
  ok(o(root, 'contract', 'put', file(root, 'c.json', { source: { kind: 'instruction' }, commands: { tests: PASS, ci: 'none' }, outcomes: [behaviour('OUT-A-001'), measure('OUT-A-002'), measure('OUT-A-003')] })));
  ok(o(root, 'contract', 'approve', '--words', 'yes'));
  const r = ok(o(root, 'unit', file(root, 'ready.json', { role: 'readiness', title: 'readiness', serves: [], body: 'Check the machine.' }), '--dispatch', '--agent', B, '--host', 'claude'));
  ok(o(root, 'result', String(r.unit), file(root, 'rr.json', { status: 'done', did: 'checked', effects: [] })));
}
const dispatched = (root, spec, agent = B) => ok(o(root, 'unit', file(root, `u-${Math.random().toString(36).slice(2)}.json`, spec), '--dispatch', '--agent', agent, '--host', 'claude')).unit;

test('a result file is checked with no record; a validator that the machine stopped is unjudged, never a round', () => {
  const root = makeRoot();
  try {
    fullRun(root);
    const v = dispatched(root, { role: 'product-validator', title: 'v', serves: ['OUT-A-001'], body: 'Validate A.' }, A);
    const renamed = file(root, 'bad.json', { outcomes: [{ outcome: 'OUT-A-001', verdict: 'passed', observed: 'x' }] });
    const c = o(root, 'result', String(v), renamed, '--check');
    assert.equal(c.ok, false);
    assert.ok(c.errors.some((e) => /rename "outcomes" to "verdicts"/.test(e)), JSON.stringify(c.errors));
    refused(o(root, 'result', String(v), renamed), /error/);
    assert.equal(o(root, 'state').units.find((u) => u.n === v).state, 'running', 'a refused result records nothing');
    const r = ok(o(root, 'result', String(v), file(root, 'blocked.json', { status: 'blocked', did: 'the emulator did not boot' })));
    assert.equal(r.outcomes[0].unjudged, true);
    const st = o(root, 'state').outcomes.find((x) => x.id === 'OUT-A-001');
    assert.equal(st.state, 'open');
    assert.equal(st.rounds ?? 0, 0, 'an unjudged verdict is no round');
    refused(o(root, 'outcome', 'OUT-NOPE-1'), /not an outcome/);
    assert.equal(ok(o(root, 'outcome', 'OUT-A-001')).verdicts.at(-1).verdict, 'unjudged');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a blocked builder is stopped: unit amend widens it, unit drop removes a planned unit, pause holds each dispatch', () => {
  const root = makeRoot();
  try {
    fullRun(root);
    const b = dispatched(root, { role: 'builder', title: 'b', serves: ['OUT-A-002'], files: ['a.js'], body: 'Build A.' });
    const r = ok(o(root, 'result', String(b), file(root, 'r.json', { status: 'blocked', did: 'half', left: 'b.js needs a change', commands: [] })));
    assert.equal(r.state, 'stopped');
    assert.match(r.next, /unit amend/);
    refused(o(root, 'unit', 'amend', String(b), '--files', 'b.js'), /reason/);
    ok(o(root, 'unit', 'amend', String(b), '--files', 'b.js', '--reason', 'the change reaches b.js'));
    assert.deepEqual(o(root, 'state').units.find((u) => u.n === b).serves, ['OUT-A-002']);
    const p = ok(o(root, 'unit', file(root, 'p.json', { role: 'builder', title: 'p', serves: ['OUT-A-003'], files: ['c.js'], body: 'Build C.' }))).unit;
    ok(o(root, 'unit', 'drop', String(p), '--reason', 'not needed'));
    assert.equal(o(root, 'state').units.some((u) => u.n === p), false);
    const q = ok(o(root, 'unit', file(root, 'q.json', { role: 'builder', title: 'q', serves: ['OUT-A-003'], files: ['d.js'], body: 'Build D.' }))).unit;
    refused(o(root, 'pause'), /reason/);
    ok(o(root, 'pause', '--reason', 'the person needs the machine'));
    refused(o(root, 'unit', file(root, 'q2.json', { role: 'builder', title: 'q2', serves: ['OUT-A-003'], files: ['e.js'], body: 'Build E.' })), /paused/);
    refused(o(root, 'dispatch', String(q), '--agent', B, '--host', 'claude'), /paused/);
    assert.equal(ok(o(root, 'state', '--brief')).paused, 'the person needs the machine');
    ok(o(root, 'resume'));
    ok(o(root, 'dispatch', String(q), '--agent', B, '--host', 'claude'));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the short state stays small and names the next call; the baseline keeps what fails at the base', () => {
  const root = makeRoot();
  try {
    const FAILS = 'node -e "console.log(\'✖ old broken test\'); process.exit(1)"';
    ok(o(root, 'contract', 'put', file(root, 'c.json', { source: { kind: 'instruction' }, commands: { tests: FAILS, ci: 'none' }, outcomes: [measure('OUT-A-001')] })));
    ok(o(root, 'contract', 'approve', '--words', 'yes', '--one-unit', 'yes', '--reason', 'one file'));
    const base = ok(o(root, 'baseline'));
    assert.equal(base.baseline['OUT-STAND-TESTS'].failing, 1);
    assert.deepEqual(base['already-passes'], ['OUT-A-001'], 'an outcome that passes at the base proves nothing');
    const m = ok(o(root, 'measure', 'OUT-STAND-TESTS'));
    assert.equal(m.outcomes[0].state, 'passed', 'a check that fails only on what failed at the base passes');
    const brief = ok(o(root, 'state', '--brief'));
    assert.ok(JSON.stringify(brief).length < 2048, `the brief is ${JSON.stringify(brief).length} bytes`);
    assert.ok(brief.next?.call, 'the brief names the next call');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a decide add that repeats a live entry writes nothing, and a delegate never overrides a steer of the person', () => {
  const root = makeRoot();
  try {
    ok(o(root, 'contract', 'put', file(root, 'c.json', { source: { kind: 'instruction' }, commands: { tests: PASS, ci: 'none' }, outcomes: [{ ...measure('OUT-PERF-001'), proof: { command: PASS, field: 'p95', bar: '<= 250' } }] })));
    const dir = path.join(root, '.ai', 'workflows', S);
    const first = decideAdd(dir, { key: 'pick-agent', question: 'Which agent builds?', answer: 'sonnet' }, { by: 'delegate', stage: 'orchestrate' });
    const again = decideAdd(dir, { key: 'pick-agent', question: 'Which agent builds?', answer: 'sonnet' }, { by: 'delegate', stage: 'orchestrate' });
    assert.equal(again.already, true);
    assert.equal(again.entry.id, first.entry.id);
    assert.throws(() => decideAdd(dir, { key: 'perf', question: 'Bar?', answer: 'OUT-PERF-001 may be <= 400' }, { by: 'delegate', stage: 'orchestrate' }), /bar of OUT-PERF-001/);
    decideAdd(dir, { kind: 'steer', key: 'no-new-deps', question: 'Deps?', answer: 'add no dependency' }, { by: 'person', stage: 'orchestrate' });
    assert.throws(() => decideAdd(dir, { key: 'no-new-deps', question: 'Deps?', answer: 'one is fine' }, { by: 'delegate', stage: 'orchestrate' }), /live steer/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('send puts the text in the talk of the run for the agent of the unit, with or without a terminal', () => {
  const root = makeRoot();
  try {
    fullRun(root);
    const b = dispatched(root, { role: 'builder', title: 'b', serves: ['OUT-A-002'], files: ['a.js'], body: 'Build A.' });
    const r = ok(o(root, 'send', String(b), '--text', 'use the v2 endpoint'));
    assert.match(r.do, /next reading point/);
    const posts = readTalk(path.join(root, '.ai', 'workflows', S)).filter((e) => e.ev === 'post');
    assert.deepEqual(posts.map((e) => [e.id, e.by, e.to, e.text]), [[r.posted, 'session', [`builder:${b}`], 'use the v2 endpoint']]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
