#!/usr/bin/env node
// The words of each prompt that the yolo driver sends to a stage agent, for a fixture run of two
// slices. The whole driver (skills/wf/workflows/yolo.js) runs with a mock agent that answers by
// label, as tests/unit/skills/yolo-overlap.test.mjs does. Not a test.
//
//   node tests/evals/wf-prompts.mjs [--json]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'workflows', 'yolo.js'), 'utf8');
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const driver = new AsyncFunction('args', 'agent', 'log', 'phase', 'parallel', src.replace('export const meta', 'const meta'));
const words = (s) => (String(s).match(/\S+/g) ?? []).length;

const TODO = { plan: 'todo', implement: 'todo', verify: 'todo', review: 'n-a' };
const slice = (name) => ({ slice: name, status: 'defined', reverifyReason: 'none', stages: TODO, dependsOn: [], complexity: 'm' });
let n = 0;
const sha = () => (0xabc0000 + (n += 1)).toString(16).padStart(8, '0');
const PASS = { convergence: 'converged', result: 'pass', deferrals: [], substantiveResidual: false };

function answerOf(label) {
  const [stage, sl] = String(label).split(':');
  if (stage === 'plan') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: { statusField: 'complete' } };
  if (stage === 'implement') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: { statusField: 'complete' }, headStart: sha(), headEnd: sha() };
  if (stage === 'verify') return { stage, slice: sl, status: 'complete', artifactPath: 'x', terminal: PASS, sliceWriteBack: { ok: true, wrote: ['00-index.md'] } };
  if (label === 'select-rubrics') return { rubrics: [{ rubric: 'correctness', file: 'review/correctness.md', focus: '' }] };
  if (stage === 'scout') return { findings: [] };
  if (label === 'review') return { stage: 'review', status: 'complete', artifactPath: '/repo/07-review.md', terminal: { verdict: 'ship', blockerCount: 0 } };
  if (stage === 'writeback') return { ok: true, wrote: ['00-index.md'] };
  if (stage === 'roster') return { slices: [] };
  if (stage === 'merge') return { ok: true };
  return undefined;
}

/** The prompts of a fixture run: `[{ label, words }]`, in the order of the calls. */
export async function promptWords(args = {}) {
  const calls = [];
  const agent = async (prompt, opts = {}) => {
    calls.push({ label: opts.label, words: words(prompt), prompt });
    if (opts.label === 'orient') {
      return {
        ok: true, slug: 'demo', mode: 'slug', reviewScope: 'slug-wide', workflowType: 'feature', fileConvention: 'suffixed',
        runId: '20261124T100000Z-demo', charter: [], priorDeferrals: [],
        branch: { current: 'b', target: 'b', match: true, base: 'main', strategy: 'dedicated' },
        slices: [slice('a'), slice('b')],
      };
    }
    await new Promise((r) => setImmediate(r));
    return answerOf(opts.label);
  };
  await driver({ projectRoot: '/repo', referenceRoot: '/plugin/skills/wf/reference', slug: 'demo', ...args }, agent, () => {}, () => {}, async (fns) => Promise.all(fns.map((f) => f())));
  return calls;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const calls = await promptWords();
  const stage = calls.filter((c) => /^(plan|implement|verify|review)(:|$)/.test(c.label ?? ''));
  if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify(calls.map(({ label, words: w }) => ({ label, words: w })), null, 2)}\n`);
  else {
    for (const c of stage) console.log(`${String(c.label).padEnd(16)} ${String(c.words).padStart(6)} words`);
    const others = calls.filter((c) => !stage.includes(c));
    console.log(`other agents: ${others.length}, ${others.reduce((s, c) => s + c.words, 0)} words`);
  }
}
