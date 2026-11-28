#!/usr/bin/env node
// The size of what each wf read and write returns. It builds the fixture workflow of the
// code-mode eval in a temporary folder, enlarges it (45 decisions, 50 findings, 30 talk messages,
// steps and a progress journal), runs each operation through the command line (scripts/wf.mjs)
// and through the MCP tools (mcp/tools.mjs callTool, then the toolResult of the server), and
// prints the characters of each output. Not a test.
//
//   node tests/evals/wf-cost.mjs [--json] [--keep]
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { PLUGIN_ROOT, SLUG, makeFixture } from './code-mode/fixture.mjs';

const WF = join(PLUGIN_ROOT, 'scripts', 'wf.mjs');
const asJson = process.argv.includes('--json');
const keep = process.argv.includes('--keep');

const top = mkdtempSync(join(tmpdir(), 'wf-cost-'));
const root = join(top, 'project');
const home = join(top, 'home');
const bin = join(top, 'bin');
mkdirSync(home, { recursive: true });
mkdirSync(bin, { recursive: true });
// No GitHub: a gh that always fails.
writeFileSync(join(bin, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
writeFileSync(join(bin, 'gh.cmd'), '@exit /b 1\r\n');

// The environment of a session with no host: no host variables and no actor.
for (const k of Object.keys(process.env)) if (/^(CLAUDE|CODEX|PI_|WF_)/i.test(k)) delete process.env[k];
const pathVar = process.env.PATH ?? process.env.Path ?? '';
delete process.env.Path;
Object.assign(process.env, { SDLC_HOME: home, SDLC_RECORDS_PUSH: 'off', PATH: `${bin}${process.platform === 'win32' ? ';' : ':'}${pathVar}` });

const cli = (args) => {
  const r = spawnSync(process.execPath, [WF, ...args], { cwd: root, env: process.env, encoding: 'utf8', input: '', windowsHide: true, timeout: 120_000 });
  return { exit: r.status, out: r.stdout ?? '', err: r.stderr ?? '' };
};
const must = (args) => {
  const r = cli(args);
  if (r.exit) throw new Error(`wf.mjs ${args.slice(0, 3).join(' ')} failed: ${r.err.slice(0, 400)}`);
  return r;
};

const WORDS = 'the retry loop keeps the request id and the backoff grows with a cap so a timeout never retries forever while the store writes each row once and the route answers with the status of the job'.split(' ');
const lorem = (n, seed) => {
  let s = '';
  for (let i = seed; s.length < n; i += 1) s += `${WORDS[i % WORDS.length]} `;
  return `${s.trim()}.`;
};

// ---------------------------------------------------------------- the workflow

makeFixture(root, { findings: true, suite: true });
const P = SLUG;
const decisions = Array.from({ length: 45 }, (_, i) => ({
  key: `k${i}`, question: `Question ${i}: ${lorem(110, i)}`, answer: lorem(180, i + 3),
  // A third are notes to a slice; of the answers, half are for a slice.
  ...(i % 3 === 0 ? { kind: 'note', slice: 's4' } : { kind: 'answer', ...(i % 2 ? { slice: ['s3', 's4', 's5'][i % 3] } : {}) }),
}));
writeFileSync(join(root, 'answers.json'), JSON.stringify(decisions));
const addDecisions = must(['decide', 'add', '.', P, '--file', 'answers.json', '--by', 'stage']);
// The fixture holds 10 findings: 40 more make 50.
const found = Array.from({ length: 40 }, (_, i) => ({
  title: `Finding ${i}`, dimension: ['correctness', 'security', 'perf', 'style'][i % 4], severity: ['HIGH', 'MED', 'LOW', 'NIT'][i % 4],
  file: `src/f${i % 7}.js`, line: i * 3 + 1, text: lorem(220, i),
}));
writeFileSync(join(root, 'found.json'), JSON.stringify(found.slice(0, 20)));
must(['findings', 'add', '.', P, 'found.json', '--source', 'review', '--slice', 's3']);
writeFileSync(join(root, 'found.json'), JSON.stringify(found.slice(20)));
must(['findings', 'add', '.', P, 'found.json', '--source', 'audit', '--slice', 's4']);
for (let i = 0; i < 30; i += 1) {
  must(['talk', 'post', '.', P, '--as', `implement:s${(i % 3) + 3}`, '--to', ['s3', 's4', 's5', 'driver'][i % 4], '--kind', ['info', 'request', 'handover', 'done'][i % 4], '--text', lorem(200, i)]);
}
for (const s of ['s4', 's5']) {
  for (let n = 1; n <= 6; n += 1) {
    must(['step', 'start', '.', P, s, String(n), '--title', `Step ${n} ${lorem(30, n)}`]);
    must(['step', 'done', '.', P, s, String(n), '--no-change']);
  }
}
for (let i = 0; i < 20; i += 1) must(['progress', 'set', '.', P, '--stage', 'implement', '--slice', 's4', '--status', 'running', '--note', lorem(80, i)]);

// ---------------------------------------------------------------- the operations

/**
 * Each row: the name, the command line, and the MCP call. A write runs on the command line and
 * then through MCP, so each runs once on a store that holds the other's write.
 */
const tenDecisions = Array.from({ length: 10 }, (_, i) => ({ kind: 'answer', key: `mm${i}`, question: `Q ${lorem(100, i)}`, answer: lorem(150, i), by: 'stage' }));
const OPS = [
  ['brief implement s4', ['brief', '.', P, 'implement', 's4'], ['wf_context', { slug: P, stage: 'implement', slice: 's4' }]],
  ['brief review', ['brief', '.', P, 'review'], ['wf_context', { slug: P, stage: 'review' }]],
  ['decide list', ['decide', 'list', '.', P], ['wf_read', { slug: P, items: [{ decisions: true }] }]],
  ['decide list --slice s4', ['decide', 'list', '.', P, '--slice', 's4'], ['wf_read', { slug: P, items: [{ decisions: { slice: 's4' } }] }]],
  ['findings list', ['findings', 'list', '.', P], ['wf_read', { slug: P, items: [{ findings: true }] }]],
  ['findings list --json', ['findings', 'list', '.', P, '--json'], null],
  ['talk read', ['talk', 'read', '.', P, '--as', 'implement:s4'], ['wf_read', { slug: P, items: [{ op: 'talk read', as: 'implement:s4' }] }]],
  ['talk list', ['talk', 'list', '.', P], ['wf_read', { slug: P, items: [{ op: 'talk list' }] }]],
  ['talk list --json', ['talk', 'list', '.', P, '--json'], null],
  ['requires implement s4', ['requires', '.', P, 'implement', '--slice', 's4'], ['wf_context', { op: 'requires', slug: P, stage: 'implement', slice: 's4' }]],
  ['record get index', ['record', 'get', '.', P, 'index'], ['wf_read', { slug: P, items: [{ record: 'index' }] }]],
  ['record get 03-slice', ['record', 'get', '.', P, '03-slice'], ['wf_read', { slug: P, items: [{ record: '03-slice' }] }]],
  ['record get 04-plan-s3', ['record', 'get', '.', P, '04-plan-s3'], ['wf_read', { slug: P, items: [{ record: '04-plan-s3' }] }]],
  ['status', ['status', '.', P], ['wf_context', { op: 'status', slug: P }]],
  ['status --json', ['status', '.', P, '--json'], null],
  ['progress show', ['progress', 'show', '.', P], ['wf_query', { op: 'progress show', slug: P }]],
  ['design status', ['design', 'status', '.', P], ['wf_query', { op: 'design status', slug: P }]],
  ['board digest', ['board', 'digest', '.', P], ['wf_query', { op: 'board digest', slug: P }]],
  ['describe', ['describe'], ['wf_query', { op: 'describe' }]],
  ['help record', ['help', 'record'], ['wf_query', { op: 'help', command: 'record' }]],
  ['help decide', ['help', 'decide'], ['wf_query', { op: 'help', command: 'decide' }]],
  // writes
  ['progress set', ['progress', 'set', '.', P, '--stage', 'implement', '--slice', 's4', '--status', 'running'], ['wf_run', { op: 'progress set', slug: P, stage: 'implement', slice: 's4', status: 'running' }]],
  ['record set', ['record', 'set', '.', P, '03-slice', 'slices[s4].status=in-progress', '--json'], ['wf_run', { op: 'record set', slug: P, name: '03-slice', path: 'slices[s4].status=in-progress' }]],
  ['findings set', ['findings', 'set', '.', P, 'COR-1', 'fixed', '--commit', 'HEAD'], ['wf_run', { op: 'findings set', slug: P, id: 'COR-2', status: 'fixed', commit: 'HEAD' }]],
  ['talk post', ['talk', 'post', '.', P, '--as', 'implement:s4', '--to', 's5', '--text', 'hello'], ['wf_run', { op: 'talk post', slug: P, as: 'implement:s4', to: 's5', text: 'hello' }]],
  ['decide add', ['decide', 'add', '.', P, '--key', 'zz1', '--question', 'One more?', '--answer', 'yes'], ['wf_decide', { op: 'add', slug: P, key: 'zz2', question: 'One more?', answer: 'yes', by: 'stage' }]],
  ['decide add 10 (add_many)', null, ['wf_decide', { op: 'add_many', slug: P, entries: tenDecisions }]],
  ['step start + done', ['step', 'start', '.', P, 's4', '7', '--title', 'More'], ['wf_step', { slug: P, slice: 's4', steps: [{ op: 'done', n: 7, 'no-change': true }, { op: 'start', n: 8, title: 'More' }] }]],
  ['setup', ['setup', '.'], ['wf_act', { op: 'setup' }]],
];

const { callTool } = await import(pathToFileURL(join(PLUGIN_ROOT, 'mcp', 'tools.mjs')).href);
const { toolResult } = await import(pathToFileURL(join(PLUGIN_ROOT, 'mcp', 'server.mjs')).href);
process.env.CLAUDE_PROJECT_DIR = root;
process.chdir(root);

const rows = [{ op: 'decide add --file (45)', cli: addDecisions.out.length, cliExit: 0, mcp: null }];
for (const [name, args, call] of OPS) {
  const row = { op: name, cli: null, cliExit: null, mcp: null, mcpOk: null };
  if (args) {
    const r = cli(args);
    row.cli = r.out.length;
    row.cliExit = r.exit;
  }
  if (call) {
    let r;
    try { r = await callTool(call[0], call[1], { root, caller: 'session' }); } catch (e) { r = { ok: false, error: { message: String(e) } }; }
    row.mcp = toolResult(r).content[0].text.length;
    row.mcpOk = r.ok !== false;
  }
  rows.push(row);
}

if (asJson) process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
else {
  const cell = (n, bad) => (n == null ? '-' : `${n}${bad ? ' (error)' : ''}`);
  const width = Math.max(...rows.map((r) => r.op.length));
  console.log(`${'op'.padEnd(width)}  ${'cli chars'.padStart(14)}  ${'mcp chars'.padStart(14)}`);
  for (const r of rows) console.log(`${r.op.padEnd(width)}  ${cell(r.cli, r.cliExit).padStart(14)}  ${cell(r.mcp, r.mcpOk === false).padStart(14)}`);
}
process.chdir(tmpdir());
if (keep) console.error(`kept ${top}`);
else rmSync(top, { recursive: true, force: true, maxRetries: 5 });
process.exit(0);
