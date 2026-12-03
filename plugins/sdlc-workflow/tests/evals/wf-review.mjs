#!/usr/bin/env node
// The review-quality eval. Each run builds the planted fixture (tests/fixtures/review-planted/) as
// a git repo with a branch, runs the review fan-out of the yolo driver (skills/wf/workflows/yolo.js)
// on it, and scores what the scouts and the refuters return against key.json: recall of the planted
// defects, decoys flagged, refuted findings that meet nothing, tokens and minutes.
//
// The driver runs whole, with its real prompts. Only the agents around the review are answered
// here: orient, the rubric selection (the rubrics and the callers of key.json) and the review
// writer, which gets the scan and ends the run. The scouts and the refuters run as real agents.
//
// WARNING: a run with --yes starts `claude -p` for each scout and each refuter, and spends the usage
// limits of the account. Get the yes of the person for the number of runs first. It is not a test.
//
//   node tests/evals/wf-review.mjs [--runs 3] [--model sonnet] [--out <dir>] [--baseline] [--yes]
//   node tests/evals/wf-review.mjs --mock      wiring check: a mock model, no cost
//
// --baseline writes the runs and their spread to tests/evals/results/review-baseline.json.
import { spawn, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { scoreRun, spread } from './review-score.mjs';
import { stampOf } from '../../scripts/wf.mjs';
import { INDEX_NAME, writeDoc } from '../../lib/records.mjs';
import { parse } from '../../lib/yaml.mjs';

export const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const FIXTURE = join(PLUGIN_ROOT, 'tests', 'fixtures', 'review-planted');
const REFERENCE = join(PLUGIN_ROOT, 'skills', 'wf', 'reference');
const SLUG = 'review-eval';
const AGENT_TIMEOUT_MS = 20 * 60_000;
const AT = '2026-12-01T10:00:00Z';

export const readKey = () => JSON.parse(readFileSync(join(FIXTURE, 'key.json'), 'utf8'));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/**
 * The fixture as a repo in the empty folder `root`: base/ committed on the base branch, then
 * change/ committed on the branch of the key. A workflow of one slice, so the wf commands of the
 * prompts find a folder. Returns { root, head }.
 */
export function makeRepo(root, key = readKey()) {
  mkdirSync(root, { recursive: true });
  git(root, 'init', '-q', '-b', key.base);
  for (const [k, v] of [['user.name', 'eval'], ['user.email', 'eval@example.com'], ['commit.gpgsign', 'false']]) git(root, 'config', k, v);
  cpSync(join(FIXTURE, 'base'), root, { recursive: true });
  writeFileSync(join(root, '.gitignore'), '.ai/\nnode_modules/\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'feat: orders, money and paging');
  git(root, 'checkout', '-q', '-b', key.branch);
  cpSync(join(FIXTURE, 'change'), root, { recursive: true });
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'feat: order ids, exports, currencies and pages from 1');
  const dir = join(root, '.ai', 'workflows', SLUG);
  mkdirSync(dir, { recursive: true });
  const stamp = parse(stampOf('index', { slug: SLUG, slice: null, now: AT }).replace(/^---\n/, '').replace(/\n---$/, ''));
  writeDoc(dir, INDEX_NAME, { frontmatter: { ...stamp, title: 'Orders', status: 'active', 'current-stage': 'review', 'workflow-type': 'feature', 'review-scope': 'slug-wide', 'base-branch': key.base, branch: key.branch, 'workflow-files': ['00-index.md'] } });
  return { root, head: git(root, 'rev-parse', 'HEAD') };
}

/** The first JSON value that starts at `from` in `text` (an object or an array), or null. */
export function jsonAt(text, from) {
  return valueAt(text, from)?.value ?? null;
}

// The JSON value at `from` and the index of its last character, or null.
function valueAt(text, from) {
  const open = text[from];
  if (open !== '{' && open !== '[') return null;
  let depth = 0;
  let inString = false;
  for (let i = from; i < text.length; i += 1) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i += 1;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{' || c === '[') depth += 1;
    else if (c === '}' || c === ']') {
      depth -= 1;
      if (depth === 0) {
        try { return { value: JSON.parse(text.slice(from, i + 1)), end: i }; } catch { return null; }
      }
    }
  }
  return null;
}

/** The JSON object of an agent's final answer: the last fenced block, else the last object that parses. */
export function answerJson(text) {
  const s = String(text ?? '');
  const fences = [...s.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/g)];
  for (const m of fences.reverse()) {
    try { return JSON.parse(m[1]); } catch { /* the next block */ }
  }
  // The objects at the top level of the text, in order: the last one is the answer.
  let last = null;
  for (let i = s.indexOf('{'); i >= 0; i = s.indexOf('{', i + 1)) {
    const v = valueAt(s, i);
    if (v && !Array.isArray(v.value)) {
      last = v.value;
      i = v.end;
    }
  }
  return last;
}

/** The findings that the driver handed to the review writer: the list after `Findings: ` in its prompt. */
export function scanOf(prompt) {
  const at = String(prompt).indexOf(' Findings: [');
  return at < 0 ? null : jsonAt(prompt, at + ' Findings: '.length);
}

// One real agent: `claude -p` in the repo, read-only tools, its answer as JSON of the schema.
function claudeAgent({ model, root, out }) {
  let n = 0;
  return (prompt, opts) => new Promise((done) => {
    n += 1;
    const id = `${String(n).padStart(3, '0')}-${String(opts.label).replace(/[^\w.-]+/g, '_')}`;
    const full = `${prompt}\n\nReturn only one JSON object that fits this JSON schema, with no other text:\n${JSON.stringify(opts.schema ?? {})}`;
    const env = { ...process.env };
    for (const k of Object.keys(env)) if (k === 'CLAUDECODE' || k.startsWith('CLAUDE_')) delete env[k];
    const args = ['-p', full, '--model', model, '--output-format', 'json', '--max-turns', '60', '--strict-mcp-config',
      '--allowedTools', 'Read,Glob,Grep,Bash(git:*),Bash(rg:*),Bash(node:*)'];
    const t0 = Date.now();
    const child = spawn('claude', args, { cwd: root, env, windowsHide: true });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill(), AGENT_TIMEOUT_MS);
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => {
      clearTimeout(timer);
      writeFileSync(join(out, `${id}.json`), stdout);
      if (stderr) writeFileSync(join(out, `${id}.stderr.txt`), stderr);
      let res = null;
      try { res = JSON.parse(stdout); } catch { /* no result */ }
      const u = res?.usage ?? {};
      const tokens = ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'].reduce((s, k) => s + (Number(u[k]) || 0), 0);
      const meter = { label: opts.label, effort: opts.effort ?? null, exit: code, tokens, costUsd: res?.total_cost_usd ?? null, ms: Date.now() - t0 };
      if (res && /limit|rate|overloaded|credit/i.test(String(res.result ?? '')) && res.is_error) meter.error = String(res.result).slice(0, 200);
      done({ answer: res && !res.is_error ? answerJson(res.result) : null, meter });
    });
  });
}

// A mock model for the wiring check: each scout reports the first planted place of its rubric's
// share, and each refuter refutes nothing.
function mockAgent(key) {
  return async (prompt, opts) => {
    const label = String(opts.label);
    if (label.startsWith('scout:')) {
      const d = key.defects[key.rubrics.findIndex((r) => label === `scout:${r.rubric}${r.focus ? `:${r.focus}` : ''}`) % key.defects.length];
      const w = d.where[0];
      return { answer: { findings: [{ id: '1', severity: 'HIGH', file: w.file, line: String(w.lines[0]), issue: d.how, scenario: d.how, evidence: w.anchor }], checked: ['all'], notChecked: [] }, meter: { label, tokens: 0, ms: 0 } };
    }
    if (label.startsWith('refute:')) {
      const ids = [...String(prompt).matchAll(/"id":"([^"]+)"/g)].map((m) => m[1]);
      return { answer: { verdicts: [...new Set(ids)].map((id) => ({ id, refuted: false, reason: 'mock' })) }, meter: { label, tokens: 0, ms: 0 } };
    }
    return { answer: null, meter: { label, tokens: 0, ms: 0 } };
  };
}

const TODO_DONE = { plan: 'done', implement: 'done', verify: 'done', review: 'n-a' };

/** One run of the review fan-out on a fresh repo. Returns { score, meters, scan, minutes }. */
export async function runOnce({ at, key = readKey(), model = 'sonnet', mock = false }) {
  mkdirSync(at, { recursive: true });
  const { root } = makeRepo(join(at, 'repo'), key);
  const changed = git(root, 'diff', '--name-only', `${key.base}...HEAD`).split(/\r?\n/).filter(Boolean);
  const affected = [...new Set([...changed, ...key.callers])];
  const real = mock ? mockAgent(key) : claudeAgent({ model, root, out: at });
  const meters = [];
  let scan = null;
  let reviewPrompt = null;
  const agent = async (prompt, opts = {}) => {
    const label = String(opts.label ?? '');
    if (label === 'orient') {
      return {
        ok: true, slug: SLUG, mode: 'slug', reviewScope: 'slug-wide', workflowType: 'feature', fileConvention: 'suffixed',
        runId: '20261201T100000Z-review-eval', charter: [], priorDeferrals: [],
        branch: { current: key.branch, target: key.branch, match: true, base: key.base, strategy: 'dedicated' },
        slices: [{ slice: 'orders', status: 'complete', reverifyReason: 'none', stages: TODO_DONE, dependsOn: [], complexity: 'm' }],
      };
    }
    if (label === 'select-rubrics') return { rubrics: key.rubrics, affectedFiles: affected, steeringPresent: false, stopped: false };
    if (/^(scout|refute|rescan)[:-]/.test(label)) {
      const r = await real(prompt, opts);
      meters.push(r.meter);
      if (r.meter.error) throw new Error(`${label}: ${r.meter.error}; nothing more runs`);
      return r.answer;
    }
    if (label === 'review') {
      reviewPrompt = prompt;
      scan = scanOf(prompt) ?? [];
      return { stage: 'review', status: 'complete', artifactPath: join(root, '07-review.md'), terminal: { verdict: 'ship', blockerCount: 0, couldNotFixBlockers: 0 } };
    }
    if (label === 'run-end') return { present: false };
    if (label.startsWith('writeback')) return { ok: true, wrote: ['00-index.md'] };
    return undefined;
  };
  const src = readFileSync(join(PLUGIN_ROOT, 'skills', 'wf', 'workflows', 'yolo.js'), 'utf8');
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  const driver = new AsyncFunction('args', 'agent', 'log', 'phase', 'parallel', src.replace('export const meta', 'const meta'));
  const logs = [];
  const t0 = Date.now();
  await driver({ projectRoot: root.replace(/\\/g, '/'), referenceRoot: REFERENCE.replace(/\\/g, '/'), slug: SLUG, host: 'claude' }, agent,
    (line) => logs.push(String(line)), () => {}, async (fns) => Promise.all(fns.map((f) => f())));
  const minutes = (Date.now() - t0) / 60_000;
  if (!scan) throw new Error(`the driver never reached the review writer; see ${join(at, 'driver-log.txt')}`);
  writeFileSync(join(at, 'driver-log.txt'), logs.join('\n'));
  writeFileSync(join(at, 'review-prompt.txt'), reviewPrompt);
  const score = scoreRun(key, scan, { root });
  const tokens = meters.reduce((s, m) => s + (m.tokens || 0), 0);
  const result = { score, tokens, minutes, agents: meters.length, meters, scan };
  writeFileSync(join(at, 'result.json'), `${JSON.stringify(result, null, 2)}\n`);
  return result;
}

function flags(argv) {
  const opt = {};
  for (let i = 0; i < argv.length; i += 1) {
    const name = argv[i].replace(/^--/, '');
    if (['yes', 'baseline', 'mock'].includes(name)) opt[name] = true;
    else opt[name] = argv[(i += 1)];
  }
  return opt;
}

async function main() {
  const opt = flags(process.argv.slice(2));
  const runs = Number(opt.runs ?? 3);
  const model = opt.model ?? 'sonnet';
  const out = resolve(opt.out ?? join(PLUGIN_ROOT, '.scratch', 'evals', 'review', new Date().toISOString().replace(/[:.]/g, '-')));
  const key = readKey();
  process.stdout.write(`${opt.mock ? 1 : runs} run(s) of the review fan-out on ${key.defects.length} planted defects and ${key.decoys.length} decoys, ${key.rubrics.length} rubrics, model ${opt.mock ? 'mock' : model}\nout: ${out}\n`);
  if (!opt.yes && !opt.mock) { process.stdout.write('Nothing started. Add --yes after the person said yes to these runs and their usage.\n'); return 0; }
  if (existsSync(join(out, 'summary.json'))) throw new Error(`${out} holds an earlier pass; give a new folder with --out`);
  mkdirSync(out, { recursive: true });
  const rows = [];
  for (let n = 1; n <= (opt.mock ? 1 : runs); n += 1) {
    const r = await runOnce({ at: join(out, String(n)), key, model, mock: Boolean(opt.mock) });
    rows.push({ run: n, recall: r.score.recall, found: r.score.found, missed: r.score.missed, refutedHits: r.score.refutedHits, decoysFlagged: r.score.decoysFlagged, falseFindings: r.score.falseFindings, unmatchedStanding: r.score.unmatchedStanding.length, findings: r.score.total, tokens: r.tokens, minutes: Number(r.minutes.toFixed(2)), agents: r.agents });
    process.stdout.write(`run ${n}: recall ${(r.score.recall * 100).toFixed(0)}% (${r.score.found.length}/${key.defects.length}), false ${r.score.falseFindings}, other ${r.score.unmatchedStanding.length}, ${r.tokens} tokens, ${r.minutes.toFixed(1)} min\n`);
  }
  const summary = {
    at: new Date().toISOString(), model: opt.mock ? 'mock' : model, runs: rows,
    recall: spread(rows.map((r) => r.recall)), falseFindings: spread(rows.map((r) => r.falseFindings)),
    tokens: spread(rows.map((r) => r.tokens)), minutes: spread(rows.map((r) => r.minutes)),
  };
  writeFileSync(join(out, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`);
  if (opt.baseline && !opt.mock) {
    const file = join(PLUGIN_ROOT, 'tests', 'evals', 'results', 'review-baseline.json');
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify(summary, null, 2)}\n`);
    process.stdout.write(`baseline: ${file}\n`);
  }
  process.stdout.write(`recall ${JSON.stringify(summary.recall)}; false findings ${JSON.stringify(summary.falseFindings)}\n`);
  return 0;
}

// Run only as a script: the tests import the functions.
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = await main().catch((e) => { process.stderr.write(`wf-review: ${e.message}\n`); return 1; });
}
