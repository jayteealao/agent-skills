// The models block of .ai/sdlc-config.json names the model of each tier of the yolo driver:
// `opus`, `sonnet` and `haiku` move every agent of that tier, and a stage that names a tier
// alias follows it. The whole script runs with a mock `agent` that answers by label, as in
// yolo-roster-reread.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const yoloDir = path.join(pluginRoot, 'skills', 'wf', 'workflows');
const yoloSrc = readFileSync(path.join(yoloDir, 'yolo.js'), 'utf8');

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const driver = new AsyncFunction('args', 'agent', 'log', 'phase', 'parallel', yoloSrc.replace('export const meta', 'const meta'));

const PLANNED = { plan: 'todo', implement: 'todo', verify: 'todo', review: 'n-a' };
const slice = (name) => ({ slice: name, status: 'defined', reverifyReason: 'none', stages: PLANNED, dependsOn: [] });
const orientResult = (slices) => ({
  ok: true, slug: 'demo', mode: 'slug', reviewScope: 'slug-wide', workflowType: 'feature', fileConvention: 'suffixed',
  runId: '20260928T100000Z-demo', charter: [], priorDeferrals: [],
  branch: { current: 'b', target: 'b', match: true, base: 'main', strategy: 'none' },
  slices,
});

function answerOf(label) {
  const [stage, sl] = String(label).split(':');
  if (stage === 'plan' || stage === 'implement') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: { statusField: 'complete' } };
  if (stage === 'verify') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: { convergence: 'converged', result: 'pass', deferrals: [], substantiveResidual: false } };
  if (label === 'select-rubrics') return { rubrics: [{ rubric: 'correctness', file: 'review/correctness.md', focus: '' }] };
  if (stage === 'scout') return { findings: [] };
  if (label === 'review') return { stage: 'review', status: 'complete', artifactPath: '/repo/07-review.md', terminal: { verdict: 'ship', blockerCount: 0 } };
  if (stage === 'writeback') return { ok: true, wrote: [] };
  if (stage === 'roster') return { slices: [{ slice: 'a', roster: 'defined', dependsOn: [] }, { slice: 'b', roster: 'defined', dependsOn: [] }] };
  if (stage === 'plan-check') return { ok: true, pass: true, findings: [] };
  return undefined;
}

async function run(models) {
  const calls = [];
  const agent = async (prompt, opts = {}) => {
    calls.push({ label: String(opts.label), model: opts.model });
    if (opts.label === 'orient') return orientResult([slice('a'), slice('b')]);
    return answerOf(opts.label);
  };
  const outcome = await driver(
    { projectRoot: '/repo', referenceRoot: '/plugin/skills/wf/reference', slug: 'demo', ...(models ? { models } : {}) },
    agent, () => {}, () => {}, async (fns) => Promise.all(fns.map((f) => f())),
  );
  const modelOf = (re) => [...new Set(calls.filter((c) => re.test(c.label)).map((c) => c.model))];
  return { outcome, calls, modelOf };
}

test('with no models block each tier runs on its default id', async () => {
  const r = await run(null);
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.modelOf(/^orient$/), ['claude-opus-5-5']);
  assert.deepEqual(r.modelOf(/^plan:/), ['claude-opus-5-5']);
  assert.deepEqual(r.modelOf(/^roster:/), ['claude-haiku-5-5']);
  assert.deepEqual(r.modelOf(/^(select-rubrics|scout:)/), ['claude-sonnet-5-5']);
});

test('a sonnet key moves every sonnet agent, and the haiku agents stay on the haiku tier', async () => {
  const r = await run({ sonnet: 'claude-opus-5-5' });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  const sonnetAgents = r.calls.filter((c) => /^(select-rubrics|scout:|plan-check:|fidelity:|wall-probe:|classify:|checkpoint:|refute)/.test(c.label));
  assert.ok(sonnetAgents.length > 0, r.calls.map((c) => c.label).join(' '));
  assert.ok(sonnetAgents.every((c) => c.model === 'claude-opus-5-5'), JSON.stringify(sonnetAgents));
  assert.ok(!r.calls.some((c) => c.model === 'claude-sonnet-5-5'), 'no agent is left on the default sonnet id');
  assert.deepEqual(r.modelOf(/^roster:/), ['claude-haiku-5-5']);
  assert.deepEqual(r.modelOf(/^orient$/), ['claude-opus-5-5']);
});

test('a haiku key moves the roster, and the opus key moves orient and each stage that is not named', async () => {
  const r = await run({ haiku: 'claude-sonnet-5-5', opus: 'claude-fable-5-1', implement: 'sonnet', verify: 'claude-x-1' });
  assert.equal(r.outcome.ok, true, r.outcome.reason);
  assert.deepEqual(r.modelOf(/^roster:/), ['claude-sonnet-5-5']);
  assert.deepEqual(r.modelOf(/^orient$/), ['claude-fable-5-1']);
  assert.deepEqual(r.modelOf(/^plan:/), ['claude-fable-5-1']);
  assert.deepEqual(r.modelOf(/^implement:/), ['claude-sonnet-5-5'], 'a stage that names a tier alias follows that tier');
  assert.deepEqual(r.modelOf(/^verify:/), ['claude-x-1']);
});

test('a tier key that names a tier alias runs on that tier default', async () => {
  const r = await run({ sonnet: 'haiku' });
  assert.deepEqual(r.modelOf(/^(select-rubrics|scout:)/), ['claude-haiku-5-5']);
});

test('the roster, pair and place agents run on the haiku tier', () => {
  const src = (f) => readFileSync(path.join(yoloDir, 'yolo', f), 'utf8');
  const tierOfLabel = (text, label) => new RegExp(`label: \`${label}:[^\\n]*\\.\\.\\.(HAIKU|SONNET|OPUS)\\b`).exec(text)?.[1];
  assert.equal(tierOfLabel(src('stages.mjs'), 'roster'), 'HAIKU');
  assert.equal(tierOfLabel(src('merge.mjs'), 'pair'), 'HAIKU');
  assert.equal(tierOfLabel(src('issues.mjs'), 'place'), 'HAIKU');
});
