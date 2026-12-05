#!/usr/bin/env node
// The scenario runner: each scenario runs headless on one host, in a fresh fixture repo, with the
// scripted person (person.mjs) answering its questions. It measures the load of the person and
// the cost of the run (measure.mjs), and compares the pass with the baseline (report.mjs).
//
// WARNING: a run starts `claude -p` or `codex exec` and spends the usage limits of that host.
// Without --yes this prints the runs and starts nothing.
//
//   npm run scenarios -- --host claude|codex [--only <id>] [--baseline] [--yes]
//                        [--plugin-dir <dir>] [--out <dir>] [--json]
//
// --baseline writes the pass to tests/evals/scenarios/baseline.json (run it on the release the
// candidate is compared with); without it the pass is compared with that file. --plugin-dir loads
// the plugin from a folder on Claude (default: this tree); Codex runs its installed plugin.
// The exit code is 1 when the comparison fails or a run cannot start.
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { commandOf, killOrphans, onPath, promptOf, quote, removeFixture } from '../../../scripts/smoke-hosts.mjs';
import { envOf } from '../code-mode/run.mjs';
import { readAll as readReports } from '../../../lib/reports.mjs';
import { PLUGIN_ROOT, makeScenarioFixture, writeAnswerHook } from './fixtures.mjs';
import { answerOpenHeld } from './person.mjs';
import { assistantTexts, nextTurn, recordsState, scenarioMeasures } from './measure.mjs';
import { BASELINE_FILE, baselineOf, compare, readBaseline, table } from './report.mjs';
import { SCENARIOS, fillTurn } from './scenarios.mjs';

export const SCENARIO_HOSTS = Object.freeze(['claude', 'codex']);
const TURN_MS = 15 * 60_000;
const POLL_MS = 3000;
/** The tools of a Claude run: the smoke list, the question tool (so the headless policy of the question gate stays off), and the file tools. */
export const CLAUDE_TOOLS = Object.freeze(['AskUserQuestion', 'Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash(npm:*)', 'PowerShell(node:*)', 'PowerShell(git:*)']);

export function flags(argv) {
  const opt = { only: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--yes' || a === '--baseline' || a === '--json' || a === '--keep') opt[a.slice(2)] = true;
    else if (a === '--only') opt.only.push(argv[(i += 1)]);
    else if (a.startsWith('--')) opt[a.slice(2)] = argv[(i += 1)];
  }
  return opt;
}

/** The scenarios of a pass: all, or the ones `--only` names. Throws on a name that is no scenario. */
export function pick(only = []) {
  for (const id of only) if (!SCENARIOS.some((s) => s.id === id)) throw new Error(`no scenario ${id}; the scenarios are: ${SCENARIOS.map((s) => s.id).join(', ')}`);
  return only.length ? SCENARIOS.filter((s) => only.includes(s.id)) : [...SCENARIOS];
}

/** One host run, with the scripted person answering held questions while it works. */
function hostRun(cmd, args, { cwd, env, onTick }) {
  return new Promise((done) => {
    const shell = process.platform === 'win32' && cmd !== 'claude';
    const child = spawn(cmd, shell ? args.map(quote) : args, { cwd, env, shell, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (c) => { stdout += c; });
    child.stderr.on('data', (c) => { stderr += c; });
    const tick = setInterval(() => { try { onTick(); } catch { /* the next tick tries again */ } }, POLL_MS);
    const limit = setTimeout(() => { if (shell) killOrphans(child.pid); child.kill(); }, TURN_MS);
    child.on('error', (e) => { stderr += e.message; });
    child.on('close', (status) => { clearInterval(tick); clearTimeout(limit); done({ status, stdout, stderr }); });
  });
}

/** Run one scenario on one host: the fixture, the turns of the person, the measures. */
export async function runScenario(scenario, host, { out, pluginDir = PLUGIN_ROOT, keep = false } = {}) {
  const at = join(out, host, scenario.id);
  const repo = join(at, 'repo');
  mkdirSync(at, { recursive: true });
  makeScenarioFixture(scenario.fixture, repo);
  scenario.setup?.(repo);
  const answersFile = join(at, 'answers.json');
  const personLog = join(at, 'person.jsonl');
  writeFileSync(answersFile, `${JSON.stringify(scenario.answers, null, 2)}\n`);
  writeFileSync(personLog, '');
  if (host === 'claude') writeAnswerHook(repo, { answersFile, personLog });
  const env = envOf(null, at);
  const done = new Set();
  const turns = [];
  const transcripts = [];
  const queue = [...scenario.script];
  const t0 = Date.now();
  let state = recordsState(repo);
  let next = null;
  for (let i = 0; i < (scenario.maxTurns ?? 10); i += 1) {
    const scripted = queue.length > 0;
    const words = scripted ? fillTurn(queue.shift(), state) : next?.words;
    if (!words) break;
    const kind = scripted ? 'script' : next.kind;
    const [cmd, args] = commandOf(host, promptOf(host, words), { cwd: repo, json: true, pluginDir: host === 'claude' ? pluginDir : null, allowedTools: host === 'claude' ? CLAUDE_TOOLS : [], resume: i > 0 });
    const t = Date.now();
    const r = await hostRun(cmd, args, { cwd: repo, env, onTick: () => answerOpenHeld(repo, scenario.answers, { personLog, done }) });
    answerOpenHeld(repo, scenario.answers, { personLog, done });
    writeFileSync(join(at, `turn-${i + 1}.jsonl`), r.stdout);
    if (r.stderr) writeFileSync(join(at, `turn-${i + 1}.stderr.txt`), r.stderr);
    transcripts.push(r.stdout);
    turns.push({ kind, words, exit: r.status, ms: Date.now() - t });
    state = recordsState(repo);
    if (scenario.until(state)) break;
    if (!queue.length) next = nextTurn(assistantTexts(host, r.stdout).at(-1) ?? '', state, scenario);
  }
  const personRows = readFileSync(personLog, 'utf8').split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  const result = {
    id: scenario.id, host, ended: scenario.until(state), stagesEnded: state.stagesEnded,
    ...scenarioMeasures(host, { transcripts, personRows, turns }),
    reports: readReports(join(at, 'home')).reports.length,
    wallMs: Date.now() - t0, turns,
  };
  writeFileSync(join(at, 'result.json'), `${JSON.stringify(result, null, 2)}\n`);
  if (!keep) {
    const left = removeFixture(repo);
    if (left) result.leftover = left;
  }
  return result;
}

async function main() {
  const opt = flags(process.argv.slice(2));
  const host = opt.host;
  if (!SCENARIO_HOSTS.includes(host)) throw new Error(`--host is one of ${SCENARIO_HOSTS.join(', ')}`);
  const scenarios = pick(opt.only);
  const out = resolve(opt.out ?? join(PLUGIN_ROOT, '.scratch', 'evals', 'scenarios', new Date().toISOString().replace(/[:.]/g, '-')));
  process.stdout.write(`${scenarios.length} scenario(s) on ${host}: ${scenarios.map((s) => s.id).join(', ')}\nout: ${out}\n`);
  if (!opt.yes) { process.stdout.write('Nothing started. Add --yes after the person said yes to these runs and their usage.\n'); return 0; }
  if (!onPath(host)) throw new Error(`no ${host} CLI on PATH`);
  const results = [];
  for (const s of scenarios) {
    const r = await runScenario(s, host, { out, pluginDir: opt['plugin-dir'] ? resolve(opt['plugin-dir']) : PLUGIN_ROOT, keep: Boolean(opt.keep) });
    results.push(r);
    process.stdout.write(`${r.ended ? 'ended' : 'NOT ENDED'} ${host} ${r.id}: ${r.questions} questions, ${r.chores} chores, ${r.words} words, ${r.lines} lines, ${r.tokens} tokens, ${Math.round(r.wallMs / 1000)} s\n`);
  }
  if (opt.baseline) {
    const version = JSON.parse(readFileSync(join(opt['plugin-dir'] ? resolve(opt['plugin-dir']) : PLUGIN_ROOT, 'package.json'), 'utf8')).version ?? null;
    const prev = readBaseline();
    const keepRows = (prev?.results ?? []).filter((b) => !results.some((r) => r.id === b.id && r.host === b.host));
    const doc = baselineOf([...keepRows, ...results], { version });
    writeFileSync(BASELINE_FILE, `${JSON.stringify(doc, null, 2)}\n`);
    process.stdout.write(`${table(results)}\n\nbaseline written: ${BASELINE_FILE} (${version})\n`);
    return results.every((r) => r.ended) ? 0 : 1;
  }
  const verdict = compare(readBaseline(), results);
  if (opt.json) process.stdout.write(`${JSON.stringify({ results, verdict }, null, 2)}\n`);
  else process.stdout.write(`${table(results)}\n\n${verdict.pass ? 'PASS' : 'FAIL'}${verdict.why.length ? `: ${verdict.why.join('; ')}` : ''}\n`);
  return verdict.pass ? 0 : 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = await main().catch((e) => { process.stderr.write(`scenarios: ${e.message}\n`); return 1; });
}

