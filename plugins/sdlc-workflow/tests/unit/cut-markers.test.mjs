// Every text that wf cuts says so: the marker `[cut at <n> of <total> characters: <where>]`, or the
// count of the items left out of a list, names where the whole is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { briefLine } from '../../lib/brief.mjs';
import { addDecision, decisionShort, wholeAnswerAt } from '../../lib/decisions.mjs';
import { fidelityEvidence } from '../../lib/fidelity.mjs';
import { boardFacts } from '../../lib/design-cli.mjs';
import { auditPrompt } from '../../lib/design-audit.mjs';
import { addScreen, initSurface } from '../../lib/design-surface.mjs';
import { writeChecks } from '../../lib/design-records.mjs';
import { DIGEST_TRIALS, buildDigest, newState, parseSpec } from '../../lib/optimize.mjs';
import { jobFile, writeJob } from '../../lib/jobs.mjs';
import { workflowDir } from '../../lib/records-root.mjs';
import { writeDoc } from '../../lib/records.mjs';
import { callTool } from '../../mcp/tools.mjs';
import { answeredClause } from '../../skills/wf/workflows/yolo/prompts.mjs';
import { shellText } from '../../skills/wf/workflows/yolo/run-end.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const LONG = 'word '.repeat(300).trim();

function tmp(name) {
  const top = mkdtempSync(join(tmpdir(), `cut-${name}-`));
  const root = join(top, 'Shop');
  mkdirSync(root);
  execFileSync('git', ['init', '-q', root]);
  const saved = process.env.SDLC_HOME;
  process.env.SDLC_HOME = join(top, 'home');
  return { root, done: () => { if (saved === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = saved; rmSync(top, { recursive: true, force: true }); } };
}

test('a brief line cuts a long answer with the marker and the read of the whole answer', () => {
  const line = briefLine({ id: 'D-1', key: 'db', kind: 'steer', by: 'person', answer: LONG });
  assert.match(line, /\[cut at 160 of 1499 characters: decide answered --key db\]/);
  assert.doesNotMatch(line, /…/);
  assert.equal(briefLine({ id: 'D-2', key: 'db', kind: 'steer', by: 'person', answer: 'short' }).includes('[cut'), false);
  // Each pointer is a real command form of decide.
  assert.equal(wholeAnswerAt({ id: 'list-1:D-3', key: 'k', listOf: 'list-1' }), 'decide list list-1 --id D-3 --full');
  assert.equal(wholeAnswerAt({ id: 'D-4' }), 'decide list --id D-4 --full');
  assert.equal(wholeAnswerAt({ id: 'D-4' }, 'demo'), 'decide list demo --id D-4 --full');
  // A key of one slice names its slice: another slice's entry of the key does not answer it.
  assert.equal(wholeAnswerAt({ id: 'D-6', key: 'db', scope: { slice: 'api' } }, 'demo'), 'decide answered demo --key db --slice api');
  // A short line with no place keeps its ellipsis.
  assert.match(decisionShort({ id: 'D-5', kind: 'decision', by: 'person', answer: LONG }), /…/);
});

test('the fidelity evidence cuts a long steer at 400 with the marker', () => {
  const { root, done } = tmp('fidelity');
  try {
    const dir = workflowDir(root, 'demo');
    mkdirSync(dir, { recursive: true });
    addDecision(dir, { by: 'person', kind: 'steer', key: 'style', answer: LONG, scope: { slice: 'api' } });
    const e = fidelityEvidence(root, 'demo', 'api');
    assert.equal(e.binding.steers.length, 1);
    assert.match(e.binding.steers[0], /\[cut at 400 of 1499 characters: decide answered demo --key style --slice api]/);
  } finally { done(); }
});

test('the decision-not-applied line of the approval question marks its cuts', () => {
  const { root, done } = tmp('board');
  try {
    const dir = workflowDir(root, 'w1');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: w1\nstatus: in-progress\n---\n');
    const e = addDecision(dir, { by: 'person', stage: 'design', key: 'hero', question: `Which hero? ${LONG}`, answer: LONG });
    const lines = boardFacts(root, [{ key: 'home', workflows: ['w1'] }], null, null);
    const line = lines.find((l) => l.startsWith('decision not applied'));
    assert.ok(line, lines.join('\n'));
    const id = (e.entry ?? e).id;
    assert.ok(line.includes(`[cut at 120 of ${'Which hero? '.length + 1499} characters: decide list w1 --id ${id} --full]`), line);
    assert.ok(line.includes(`[cut at 160 of 1499 characters: decide list w1 --id ${id} --full]`), line);
  } finally { done(); }
});

test('the audit prompt counts the measured failures it left out and marks a cut contract', () => {
  const { root, done } = tmp('audit');
  try {
    initSurface(root);
    addScreen(root, 'basket', { title: 'Basket', workflow: 'w1' });
    const failures = Array.from({ length: 45 }, (_, i) => ({ screen: 'basket', check: 'token', viewport: 'phone', state: 'default', message: `The color #${i} of .x${i} is not a token`, rect: null }));
    writeChecks(root, { at: '2026-10-28T10:00:00Z', passed: false, failures });
    const dir = workflowDir(root, 'w1');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '02c-craft.md'), `---\ntype: craft\n---\n${'x'.repeat(30 * 1024)}\n`);
    const p = auditPrompt(root, { workflow: 'w1' });
    assert.match(p, /- \[5 of 45 left out: design check holds them all, in .*checks\.json\]/);
    assert.match(p, /\[cut at 24576 of \d+ characters: the whole contract is .*02c-craft\.md\]/);
  } finally { done(); }
});

test('the cut contract of a workflow of the YAML layout names its file and section', () => {
  const { root, done } = tmp('audit-yaml');
  try {
    initSurface(root);
    addScreen(root, 'basket', { title: 'Basket', workflow: 'w1' });
    const dir = workflowDir(root, 'w1');
    mkdirSync(dir, { recursive: true });
    writeDoc(dir, '02c-craft.md', { frontmatter: { type: 'craft' }, body: `${'x'.repeat(30 * 1024)}\n` });
    const p = auditPrompt(root, { workflow: 'w1' });
    assert.match(p, /\[cut at 24576 of \d+ characters: the whole contract is .*\/design\.yaml, section craft\]/);
    assert.doesNotMatch(p, /the whole contract is [^\]]*02c-craft\.md/);
  } finally { done(); }
});

test('the optimize digest marks the older trials it left out and keeps every failed idea of the lane', () => {
  const { spec } = parseSpec({ objective: 'cut the time', 'confirmed-by': 'p', metric: { command: 'node m.js', direction: 'lower', repeat: 3, 'min-gain': '2%' }, guard: { command: 'npm test' }, 'allowed-paths': ['src/**'] });
  const state = newState({ slug: 's', worktree: '/wt', baseCommit: 'c0', values: [100, 100, 100], startedAt: new Date().toISOString() });
  const results = Array.from({ length: DIGEST_TRIALS + 5 }, (_, i) => ({ event: 'trial', trial: i + 1, round: null, branch: null, hypothesis: { text: `idea ${i + 1}` }, verdict: 'reverted' }));
  const d = buildDigest({ spec, specProse: '', state, results, lane: 'trunk' });
  assert.equal(d.trials.length, DIGEST_TRIALS);
  assert.equal(d.trials[0].trial, 6, 'the newest trials stay');
  assert.match(d.trialsCut, /^\[5 of 25 left out: optimize\/results\.jsonl/);
  assert.equal(d.failed.length, 25, 'the failed list is not cut with the trials');
  assert.equal(d.failedCut, undefined);
  const few = buildDigest({ spec, specProse: '', state, results: results.slice(0, 3), lane: 'trunk' });
  assert.equal(few.trialsCut, undefined);
  // The ideas of the ledger: the newest stay, and a marker counts the older ones.
  const ideas = { next: 46, ideas: Array.from({ length: 45 }, (_, i) => ({ id: `I-${i + 1}`, target: `t${i}`, family: 'f', status: 'open', trials: [] })) };
  const withIdeas = buildDigest({ spec, specProse: '', state, results, lane: 'trunk', ideas });
  assert.equal(withIdeas.ideas.length, 40);
  assert.equal(withIdeas.ideas[0].id, 'I-6');
  assert.match(withIdeas.ideasCut, /^\[5 of 45 left out: optimize\/ideas\.json/);
  assert.equal(few.ideasCut, undefined);
});

test('a job log over the text limit starts with the marker and names the log file', async () => {
  const { root, done } = tmp('job');
  try {
    mkdirSync(workflowDir(root, 'demo'), { recursive: true });
    const file = jobFile(root, 'demo', 'J-1');
    mkdirSync(join(file, '..'), { recursive: true });
    const log = join(file, '..', 'J-1.log');
    writeFileSync(log, Array.from({ length: 150 }, (_, i) => `${i} ${'y'.repeat(400)}`).join('\n'));
    writeJob(file, { id: 'J-1', state: 'done', exit: 0, log, startedAt: new Date().toISOString() });
    const r = await callTool('wf_job', { op: 'logs', slug: 'demo', job: 'J-1', lines: 150 }, { root });
    assert.ok(r.ok, JSON.stringify(r).slice(0, 300));
    assert.match(r.data.tail, /^\[cut to the last 40000 of \d+ characters: the whole log is .*J-1\.log\]/);
    assert.match(r.data.tail, /149 y+$/);
  } finally { done(); }
});

test('the yolo answered clause and the wf-bug report body mark their cuts', () => {
  const c = answeredClause({ question: 'Which?', key: 'q1', id: 'D-9', answer: 'a'.repeat(700), by: 'person' }, 'review', null);
  assert.ok(c.includes('[cut at 600 of 700 characters: decide answered --key q1]'), c.slice(0, 400));
  assert.equal(shellText('b'.repeat(400), 'the outcome').startsWith(`"${'b'.repeat(300)} [cut at 300 of 400 characters: the outcome]`), true);
  assert.equal(shellText('b'.repeat(400)), `"${'b'.repeat(300)}"`, 'with no place the old cut stays');
});
