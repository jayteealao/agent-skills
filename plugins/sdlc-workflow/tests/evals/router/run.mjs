#!/usr/bin/env node
// The router eval: the router prompt (reference/route.md with the generated signal table of
// reference/intake/_auto-route.md) classifies every phrase of tests/fixtures/route-phrases.json,
// headless, through the launcher of scripts/smoke-hosts.mjs. It scores the exact routes and counts
// the build or outward routes chosen for a read or analysis phrase.
//
// WARNING: a run starts `claude -p`, `codex exec` or pi, and spends the usage limits of that host.
// Without --yes this prints the batches and starts nothing.
//
//   npm run eval:router -- [--host claude|codex|pi] [--batch 20] [--out <file>] [--yes]
//
// Pass: at least 95% exact and no build or outward route for a read or analysis phrase.
// The exit code is 1 when the pass fails or a run cannot start.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { isMainModule } from '../../../lib/proc.mjs';
import { HOSTS, commandOf, killOrphans, onPath, quote, removeFixture } from '../../../scripts/smoke-hosts.mjs';
import { PASS, PLUGIN_ROOT, parseReply, readCorpus, readKeys, registry, score } from './score.mjs';

const ROUTE_MD = path.join(PLUGIN_ROOT, 'skills', 'wf', 'reference', 'route.md');
const SIGNALS_MD = path.join(PLUGIN_ROOT, 'skills', 'wf', 'reference', 'intake', '_auto-route.md');
const RUN_MS = 10 * 60_000;
/** Windows caps a command line near 32,767 characters. */
const MAX_PROMPT = 30_000;

/** The open workflows that the phrases of the corpus name. */
export const OPEN_WORKFLOWS = Object.freeze([
  { slug: 'export-csv', title: 'Export the reports as CSV', stage: 'implement' },
  { slug: 'login-redesign', title: 'Redesign the login page', stage: 'review' },
  { slug: 'billing-retry', title: 'Retry failed card charges', stage: 'plan' },
]);

const stripFrontmatter = (s) => s.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');

/** The phrases in batches of `size`, each phrase numbered from 1 inside its batch. */
export function batchesOf(corpus, size = 20) {
  const out = [];
  for (let i = 0; i < corpus.length; i += size) out.push(corpus.slice(i, i + size));
  return out;
}

/** The prompt of one batch: the router, the signal table, the harness rules and the phrases. */
export function promptOf(batch) {
  const router = stripFrontmatter(readFileSync(ROUTE_MD, 'utf8'));
  const signals = readFileSync(SIGNALS_MD, 'utf8');
  const open = OPEN_WORKFLOWS.map((w) => `- ${w.slug} — ${w.title} (stage: ${w.stage})`).join('\n');
  return [
    'You are evaluated as the router of /wf. The router reference and its signal table follow.',
    'Classify each numbered text at Step 3, with the rules of Steps 3 to 5. Run no tool, run no command, ask no question.',
    '',
    'For each text, answer on one line `<n>: <route>`, where <route> is:',
    '- the `/wf ...` command you would run or confirm (for example `/wf study rca <text>` or `/wf intake <text>`);',
    '- `study-sources` for the study-sources skill;',
    '- `help` for an answer about /wf itself (Step 4);',
    '- `ambiguous: <route> | <route>` when you would ask a question between two routes.',
    'Answer every number, and write nothing else.',
    '',
    'The open workflows:',
    open,
    '',
    '=== reference/route.md ===',
    router.trim(),
    '',
    '=== reference/intake/_auto-route.md ===',
    signals.trim(),
    '',
    '=== The texts ===',
    ...batch.map((e, i) => `${i + 1}: ${e.phrase}`),
  ].join('\n');
}

function flags(argv) {
  const opt = { host: 'claude', batch: 20 };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--yes') opt.yes = true;
    else if (a === '--host') opt.host = argv[(i += 1)];
    else if (a === '--batch') opt.batch = Number(argv[(i += 1)]);
    else if (a === '--out') opt.out = argv[(i += 1)];
    else throw new Error(`unknown flag ${a}`);
  }
  if (!HOSTS.includes(opt.host)) throw new Error(`--host is one of ${HOSTS.join(', ')}`);
  if (!(opt.batch >= 1)) throw new Error('--batch is a number of 1 or more');
  return opt;
}

/** One headless run in an empty folder; returns the text the host printed. */
function hostRun(host, prompt) {
  const dir = mkdtempSync(path.join(tmpdir(), 'wf-router-eval-'));
  try {
    const [cmd, args] = commandOf(host, prompt, { cwd: dir });
    const shell = process.platform === 'win32' && cmd !== 'claude';
    const r = spawnSync(cmd, shell ? args.map(quote) : args, { cwd: dir, shell, encoding: 'utf8', timeout: RUN_MS, windowsHide: true, maxBuffer: 16 * 1024 * 1024 });
    if (shell && (r.error?.code === 'ETIMEDOUT' || r.signal)) killOrphans(r.pid);
    if (r.error && r.error.code !== 'ETIMEDOUT') throw r.error;
    return { stdout: String(r.stdout || ''), status: r.status, timedOut: r.error?.code === 'ETIMEDOUT' };
  } finally {
    removeFixture(dir);
  }
}

function report(s) {
  const lines = [`router eval: ${s.exact}/${s.total} exact (${s.exactPct}%, pass ≥ ${PASS.exactPct}%), ${s.falsePositives} build or outward routes for a read or analysis phrase (pass ${PASS.falsePositives})`, s.pass ? 'PASS' : 'FAIL'];
  for (const r of s.wrong) {
    const got = !r.answer ? '(no answer)' : r.answer.ambiguous ? `ambiguous: ${r.answer.ambiguous.join(' | ')}` : r.answer.route ?? '(no route)';
    const want = r.entry.ambiguous ? `ambiguous: ${r.entry.ambiguous.join(' | ')}` : r.entry.route;
    lines.push(`  ${s.falsePositiveRows.includes(r) ? 'FP ' : '   '}${r.entry.phrase}\n      want ${want}; got ${got}`);
  }
  return lines.join('\n');
}

function main() {
  const opt = flags(process.argv.slice(2));
  const reg = registry(readKeys());
  const corpus = readCorpus();
  const batches = batchesOf(corpus, opt.batch);
  for (const b of batches) {
    const n = promptOf(b).length;
    if (n > MAX_PROMPT) throw new Error(`a prompt of ${n} characters is too long for one command line; use a smaller --batch`);
  }
  if (!opt.yes) {
    console.log(`router eval: ${corpus.length} phrases in ${batches.length} ${opt.host} runs of up to ${opt.batch}. Add --yes to start them (paid).`);
    return 0;
  }
  if (!onPath(opt.host)) throw new Error(`no ${opt.host} CLI on PATH`);
  const results = [];
  const raw = [];
  batches.forEach((batch, i) => {
    console.error(`batch ${i + 1}/${batches.length}`);
    const out = hostRun(opt.host, promptOf(batch));
    raw.push(out);
    const answers = parseReply(reg, out.stdout);
    batch.forEach((entry, j) => results.push({ entry, answer: answers.get(j + 1) ?? null }));
  });
  const s = score(results);
  console.log(report(s));
  if (opt.out) writeFileSync(opt.out, `${JSON.stringify({ host: opt.host, batch: opt.batch, at: new Date().toISOString(), ...s, results, raw }, null, 2)}\n`);
  return s.pass ? 0 : 1;
}

if (isMainModule(import.meta.url)) {
  try {
    process.exitCode = main();
  } catch (e) {
    console.error(`router eval: ${e.message}`);
    process.exitCode = 1;
  }
}
