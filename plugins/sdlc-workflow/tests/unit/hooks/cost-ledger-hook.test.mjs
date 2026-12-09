// tests/unit/hooks/cost-ledger-hook.test.mjs
//
// The Stop hook end to end: spawn
// hooks/cost-ledger.mjs against a temp repo + temp transcript, read the row
// it appends, and check the cursor, the disable toggle, the pi shape, and the
// Codex wiring (`--plugin-data`, rollout located by session id).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, appendFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { costFiles, readCostRows } from '../../../lib/cost-ledger.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = join(here, '..', '..', '..');
const HOOK = join(PLUGIN_ROOT, 'hooks', 'cost-ledger.mjs');
const CODEX_ADAPTER = join(PLUGIN_ROOT, 'hooks', 'stop-cost.mjs');
const J = (o) => `${JSON.stringify(o)}\n`;

function runHook(input, { env = {}, args = [], script = HOOK } = {}) {
  const r = spawnSync(process.execPath, [script, ...args], {
    input: JSON.stringify(input),
    encoding: 'utf-8',
    env: { ...process.env, CLAUDE_PLUGIN_INSTALL: '', SDLC_DISPATCH_ACTIVE: '', ...env },
    timeout: 20_000,
  });
  assert.equal(r.status, 0, `hook must exit 0; stderr: ${r.stderr}`);
  return r;
}

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'sdlc-cost-hook-'));
  const repo = join(dir, 'repo');
  const home = join(dir, 'home');
  mkdirSync(join(repo, '.ai', 'workflows', 'demo'), { recursive: true });
  mkdirSync(home, { recursive: true });
  spawnSync('git', ['init', '-q'], { cwd: repo });
  return { dir, repo, home };
}

const claudeAssistant = (requestId, usage, content) => J({
  type: 'assistant', requestId, timestamp: '2026-09-07T10:00:00Z', isSidechain: false, sessionId: 'sess-claude',
  message: { model: 'claude-fable-5-1', usage, content },
});

test('claude Stop: appends one attributed row, keeps a cursor under SDLC_HOME, and writes nothing on a quiet second Stop', () => {
  const { dir, repo, home } = setup();
  try {
    const transcript = join(dir, 'sess-claude.jsonl');
    const usage = { input_tokens: 2, output_tokens: 406, cache_read_input_tokens: 38614, cache_creation_input_tokens: 36574 };
    writeFileSync(transcript, claudeAssistant('r1', usage, [{ type: 'tool_use', name: 'Write', input: { file_path: join(repo, '.ai', 'workflows', 'demo', '04-plan-cli.md'), content: '' } }]));
    const input = { session_id: 'sess-claude', transcript_path: transcript, cwd: repo, hook_event_name: 'Stop' };
    runHook(input, { env: { SDLC_HOME: home } });

    const ledger = join(repo, '.ai', 'workflows', 'demo');
    assert.equal(costFiles(ledger).length, 1, 'the monthly ledger is written');
    const rows = readCostRows(ledger);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].host, 'claude');
    assert.equal(rows[0].key, 'plan');
    assert.equal(rows[0].slice, 'cli');
    assert.equal(rows[0].turn, 1);
    assert.deepEqual(rows[0].main, { model: 'claude-fable-5-1', ...usage });
    assert.deepEqual(rows[0].subagents, []);
    assert.ok(existsSync(join(home, 'cost-cursor', 'sess-claude.json')), 'cursor under SDLC_HOME/cost-cursor');
    assert.ok(!existsSync(join(repo, '.ai', 'workflows', 'demo', '00-index.md')), 'the hook never writes 00-index.md');

    runHook(input, { env: { SDLC_HOME: home } });
    assert.equal(readCostRows(ledger).length, 1, 'no usage → no row');

    // A gate-question turn: usage, no artifact write → inherits demo/plan.
    appendFileSync(transcript, claudeAssistant('r2', { input_tokens: 5, output_tokens: 7, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, [{ type: 'text', text: 'ok?' }]));
    runHook(input, { env: { SDLC_HOME: home } });
    const rows2 = readCostRows(ledger);
    assert.equal(rows2.length, 2);
    assert.equal(rows2[1].key, 'plan');
    assert.equal(rows2[1].turn, 3, 'turn counter counts every Stop, including the quiet one');
    assert.equal(rows2[1].main.output_tokens, 7);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('claude Stop: a Workflow agent\'s tokens go to its slug in the main checkout, never into its worktree', () => {
  const { dir, repo, home } = setup();
  try {
    mkdirSync(join(repo, '.ai', 'workflows', 'brain'), { recursive: true });
    mkdirSync(join(repo, '.ai', 'workflows', 'drive'), { recursive: true });
    const wt = join(repo, '.scratch', 'wt', 'drive');
    mkdirSync(join(wt, '.ai', 'workflows', 'drive'), { recursive: true });
    mkdirSync(join(wt, '.ai', 'workflows', 'gone'), { recursive: true });
    const sid = 'sess-wf';
    const transcript = join(dir, `${sid}.jsonl`);
    const wfDir = join(dir, sid, 'subagents', 'workflows', 'wf_1');
    mkdirSync(wfDir, { recursive: true });
    const use = (out) => ({ input_tokens: 1, output_tokens: out, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 });
    const write = (p) => [{ type: 'tool_use', name: 'Write', input: { file_path: p, content: '' } }];
    writeFileSync(transcript, claudeAssistant('m1', use(10), write(join(repo, '.ai', 'workflows', 'brain', 'notes.md'))));
    writeFileSync(join(wfDir, 'agent-a1.jsonl'), claudeAssistant('w1', use(40), write(join(wt, '.ai', 'workflows', 'drive', '06-verify-core.md'))));
    // A slug that exists only in the worktree: its tokens stay with the turn.
    writeFileSync(join(dir, sid, 'subagents', 'agent-b1.jsonl'), claudeAssistant('s1', use(7), write(join(wt, '.ai', 'workflows', 'gone', '04-plan.md'))));
    runHook({ session_id: sid, transcript_path: transcript, cwd: repo, hook_event_name: 'Stop' }, { env: { SDLC_HOME: home } });

    const rows = (slug) => readCostRows(join(repo, '.ai', 'workflows', slug));
    const brain = rows('brain');
    assert.equal(brain.length, 1);
    assert.equal(brain[0].main.output_tokens, 10);
    assert.deepEqual(brain[0].subagents.map((s) => s.agent_id), ['b1']);
    const drive = rows('drive');
    assert.equal(drive.length, 1);
    assert.equal(drive[0].slug, 'drive');
    assert.equal(drive[0].key, 'verify');
    assert.equal(drive[0].turn, brain[0].turn, 'one turn, one turn number');
    assert.equal(drive[0].main, null);
    assert.deepEqual(drive[0].subagents.map((s) => [s.agent_id, s.output_tokens]), [['a1', 40]]);
    assert.equal(costFiles(join(wt, '.ai', 'workflows', 'drive')).length, 0, 'nothing written in the worktree: git would refuse to remove it');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the ledger has no switch; a payload without session_id writes nothing', () => {
  const { dir, repo, home } = setup();
  try {
    writeFileSync(join(repo, '.ai', 'sdlc-config.json'), JSON.stringify({ checks: 'off' }));
    const transcript = join(dir, 't.jsonl');
    writeFileSync(transcript, claudeAssistant('r1', { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, [{ type: 'tool_use', name: 'Write', input: { file_path: join(repo, '.ai', 'workflows', 'demo', '04-plan.md') } }]));
    runHook({ session_id: 's', transcript_path: transcript, cwd: repo }, { env: { SDLC_HOME: home } });
    assert.equal(costFiles(join(repo, '.ai', 'workflows', 'demo')).length, 1, 'checks: off does not stop the ledger');
    rmSync(join(home, 'cost-cursor'), { recursive: true, force: true });
    runHook({ transcript_path: transcript, cwd: repo }, { env: { SDLC_HOME: home } });
    assert.ok(!existsSync(join(home, 'cost-cursor')), 'no session → no cursor');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('pi Stop: the session file is detected by its header; usage names are mapped; error rows are skipped', () => {
  const { dir, repo, home } = setup();
  try {
    const transcript = join(dir, 'pi-session.jsonl');
    writeFileSync(transcript,
      J({ type: 'session', version: 3, id: 'pi-1', cwd: repo })
      + J({ type: 'message', id: 'e', message: { role: 'assistant', model: 'gpt-5.6-sol', stopReason: 'error', usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, content: [] } })
      + J({ type: 'message', id: 'm', message: { role: 'assistant', model: 'gpt-5.6-sol', provider: 'openai-codex', usage: { input: 120, output: 30, cacheRead: 900, cacheWrite: 40 }, content: [{ type: 'toolCall', name: 'write', arguments: { path: join(repo, '.ai', 'workflows', 'demo', '06-verify.md') } }] } })
      + J({ type: 'custom', customType: 'sdlc:subagent-usage', data: { id: 'ag1', type: 'explorer', usage: { input: 10, output: 20, cacheRead: 0, cacheWrite: 0 } } }));
    runHook({ session_id: 'pi-1', transcript_path: transcript, cwd: repo }, { env: { SDLC_HOME: home } });
    const rows = readCostRows(join(repo, '.ai', 'workflows', 'demo'));
    assert.equal(rows.length, 1);
    assert.equal(rows[0].host, 'pi');
    assert.equal(rows[0].key, 'verify');
    assert.deepEqual(rows[0].main, { model: 'gpt-5.6-sol', input_tokens: 120, output_tokens: 30, cache_read_input_tokens: 900, cache_creation_input_tokens: 40 });
    assert.equal(rows[0].subagents.length, 1);
    assert.equal(rows[0].subagents[0].agent_id, 'ag1');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Runs the thin Codex adapter (hooks/stop-cost.mjs), which spawns dist/cost-ledger.mjs —
// so this case needs a built dist/ (npm run build), like the other adapter tests.
test('codex Stop via the adapter: --plugin-data hosts the cursor, the rollout is found by session id, the row is a cumulative delta with codex field names', () => {
  const { dir, repo } = setup();
  try {
    const pluginData = join(dir, 'plugin-data');
    const codexHome = join(dir, 'codex-home');
    const day = join(codexHome, 'sessions', '2026', '09', '07');
    mkdirSync(day, { recursive: true });
    const sid = '019a1b2c-0000-7000-8000-abcdefabcdef';
    const rollout = join(day, `rollout-2026-09-07T10-00-00-${sid}.jsonl`);
    const tc = (n, total) => J({ type: 'event_msg', ordinal: n, payload: { type: 'token_count', info: { total_token_usage: total, last_token_usage: total } } });
    writeFileSync(rollout,
      J({ type: 'session_meta', payload: { session_id: sid, cwd: repo } })
      + J({ type: 'turn_context', payload: { model: 'gpt-5.6', cwd: repo } })
      + J({ type: 'response_item', payload: { type: 'function_call', name: 'apply_patch', arguments: JSON.stringify({ input: '*** Begin Patch\n*** Add File: .ai/workflows/demo/05-implement-cli.md\n*** End Patch' }) } })
      + tc(1, { input_tokens: 1000, cached_input_tokens: 900, cache_write_input_tokens: 0, output_tokens: 50, reasoning_output_tokens: 10, total_tokens: 1050 }));
    const input = { session_id: sid, cwd: repo, hook_event_name: 'Stop' };
    const args = ['--plugin-root', PLUGIN_ROOT, '--plugin-data', pluginData];
    runHook(input, { env: { CODEX_HOME: codexHome }, args, script: CODEX_ADAPTER });
    const ledger = join(repo, '.ai', 'workflows', 'demo');
    let rows = readCostRows(ledger);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].host, 'codex');
    assert.equal(rows[0].key, 'implement');
    assert.equal(rows[0].slice, 'cli');
    assert.deepEqual(rows[0].main, { model: 'gpt-5.6', fields: 'codex', input_tokens: 1000, cached_input_tokens: 900, cache_write_input_tokens: 0, output_tokens: 50, reasoning_output_tokens: 10 });
    assert.ok(existsSync(join(pluginData, 'cost-cursor', `${sid}.json`)), 'cursor under PLUGIN_DATA/cost-cursor');

    appendFileSync(rollout, tc(2, { input_tokens: 1300, cached_input_tokens: 1100, cache_write_input_tokens: 4, output_tokens: 80, reasoning_output_tokens: 12, total_tokens: 1380 }));
    runHook(input, { env: { CODEX_HOME: codexHome }, args, script: CODEX_ADAPTER });
    rows = readCostRows(ledger);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows[1].main, { model: 'gpt-5.6', fields: 'codex', input_tokens: 300, cached_input_tokens: 200, cache_write_input_tokens: 4, output_tokens: 30, reasoning_output_tokens: 2 }, 'the second row is the exact delta');
    assert.equal(rows[1].key, 'implement', 'no write this turn → inherits');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('claude Stop: the row records the prompt of the turn (first, peak, and the session base), and wf cost reports the stage contexts', () => {
  const { dir, repo, home } = setup();
  try {
    const transcript = join(dir, 'sess-claude.jsonl');
    const ws = join(repo, '.ai', 'workflows', 'demo');
    const u = (read) => ({ input_tokens: 10, output_tokens: 5, cache_read_input_tokens: read, cache_creation_input_tokens: 0 });
    const write = (name) => [{ type: 'tool_use', name: 'Write', input: { file_path: join(ws, name), content: '' } }];
    writeFileSync(transcript, claudeAssistant('r1', u(70000), write('01-quick.md')) + claudeAssistant('r2', u(90000), []));
    const input = { session_id: 'sess-claude', transcript_path: transcript, cwd: repo, hook_event_name: 'Stop' };
    runHook(input, { env: { SDLC_HOME: home } });
    appendFileSync(transcript, claudeAssistant('r3', u(120000), write('04-plan-cli.md')) + claudeAssistant('r4', u(200000), []));
    runHook(input, { env: { SDLC_HOME: home } });
    const rows = readCostRows(ws);
    assert.deepEqual(rows.map((r) => [r.key, r.prompt]), [
      ['intake', { first: 70010, peak: 90010, base: 70010 }],
      ['plan', { first: 120010, peak: 200010, base: 70010 }],
    ]);
    const r = spawnSync(process.execPath, [join(PLUGIN_ROOT, 'scripts', 'wf.mjs'), 'cost', repo, 'demo', '--json'], { encoding: 'utf-8', timeout: 20_000 });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.deepEqual(out.contexts.byKey.plan, { runs: 1, start: 120010, peak: 200010, carryIn: 50000, maxPeak: 200010 });
    assert.deepEqual(out.contexts.byKey.intake, { runs: 1, start: 70010, peak: 90010, carryIn: 0, maxPeak: 90010 });
    const text = spawnSync(process.execPath, [join(PLUGIN_ROOT, 'scripts', 'wf.mjs'), 'cost', repo, 'demo'], { encoding: 'utf-8', timeout: 20_000 }).stdout;
    assert.match(text, /stage context/);
    assert.match(text, /plan\t1\t120010\t200010\t50000\t200010/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('claude Stop of a resumed session books only its own responses, not the repeated ones of the session it resumed', () => {
  const { dir, repo, home } = setup();
  try {
    const transcript = join(dir, 'sess-new.jsonl');
    const write = [{ type: 'tool_use', name: 'Write', input: { file_path: join(repo, '.ai', 'workflows', 'demo', '04-plan-cli.md'), content: '' } }];
    const old = J({ type: 'assistant', requestId: 'r-old', timestamp: '2026-09-07T09:00:00Z', sessionId: 'sess-old', message: { model: 'claude-fable-5-1', usage: { input_tokens: 1000, output_tokens: 1000 }, content: write } });
    const mine = J({ type: 'assistant', requestId: 'r-new', timestamp: '2026-09-07T10:00:00Z', sessionId: 'sess-new', message: { model: 'claude-fable-5-1', usage: { input_tokens: 3, output_tokens: 4 }, content: [] } });
    writeFileSync(transcript, old + mine);
    runHook({ session_id: 'sess-new', transcript_path: transcript, cwd: repo, hook_event_name: 'Stop' }, { env: { SDLC_HOME: home } });
    const rows = readCostRows(join(repo, '.ai', 'workflows', 'demo'));
    assert.equal(rows.length, 1, 'the earlier write still names the slug');
    assert.deepEqual([rows[0].main.input_tokens, rows[0].main.output_tokens], [3, 4]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('claude Stop: a write into a fixture folder or a path with .. books no row there and keeps the slug before it', () => {
  const { dir, repo, home } = setup();
  try {
    const transcript = join(dir, 'sess-claude.jsonl');
    const input = { session_id: 'sess-claude', transcript_path: transcript, cwd: repo, hook_event_name: 'Stop' };
    const usage = { input_tokens: 1, output_tokens: 1 };
    writeFileSync(transcript, claudeAssistant('r1', usage, [{ type: 'tool_use', name: 'Write', input: { file_path: join(repo, '.ai', 'workflows', 'demo', '04-plan-cli.md'), content: '' } }]));
    runHook(input, { env: { SDLC_HOME: home } });
    const fixture = join(repo, 'tests', 'fixtures', 'proj', '.ai', 'workflows', 'fake');
    appendFileSync(transcript, claudeAssistant('r2', usage, [
      { type: 'tool_use', name: 'Write', input: { file_path: join(fixture, '05-implement-x.md'), content: '' } },
    ]));
    runHook(input, { env: { SDLC_HOME: home } });
    appendFileSync(transcript, claudeAssistant('r3', usage, [{ type: 'tool_use', name: 'Write', input: { file_path: `${repo}/.ai/workflows/../x/05-implement-x.md`, content: '' } }]));
    runHook(input, { env: { SDLC_HOME: home } });
    assert.equal(existsSync(fixture), false, 'no fixture folder is made');
    assert.equal(readCostRows(join(repo, '.ai', 'workflows', 'demo')).length, 3, 'each turn stays on the slug before it');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
