// The question tool on every host: the answer log takes the Codex question tools of both modes
// and pi's session, each logged answer gets a witness id that the hooks give back to the agent,
// the proofs of the person accept that id, and the question check runs before a question is shown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { answerEventById, answerEventOf, answersPath, findAnswer, logAnswerEvent, readAnswerEvents } from '../../lib/answers.mjs';
import { witnessedEntry } from '../../lib/answer-witness.mjs';
import { answerSession } from '../../lib/person-proof.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const HOOKS = path.join(pluginRoot, 'hooks');

function project() {
  const root = mkdtempSync(path.join(tmpdir(), 'question-hooks-'));
  mkdirSync(path.join(root, '.ai', 'workflows', 'demo'), { recursive: true });
  mkdirSync(path.join(root, '.git'));
  return { root, home: path.join(root, '.home'), done: () => rmSync(root, { recursive: true, force: true }) };
}

// Codex keys each answer by the id of its question.
const codexPayload = (tool, cwd, { question = 'Which database?', answer = 'Postgres', session = 'codex-1' } = {}) => ({
  hook_event_name: 'PostToolUse', session_id: session, cwd, tool_name: tool,
  tool_input: { questions: [{ id: 'db', header: 'DB', question, options: [{ label: 'Postgres' }, { label: 'SQLite' }] }] },
  tool_response: { answers: { db: { answers: [answer] } } },
});

const hookEnv = (f, more = {}) => {
  const env = { ...process.env, SDLC_HOME: f.home, ...more };
  delete env.SDLC_HOST;
  return env;
};

const contextOf = (stdout) => String(stdout).split(/\r?\n/).filter((l) => l.trim().startsWith('{')).map((l) => JSON.parse(l)?.hookSpecificOutput).filter(Boolean);

test('the answer log takes request_user_input and request_user_input_async, and nothing else', () => {
  for (const tool of ['request_user_input', 'request_user_input_async']) {
    assert.deepEqual(answerEventOf(codexPayload(tool, '.')), { tool, questions: [{ question: 'Which database?', header: 'DB', answer: 'Postgres', options: ['Postgres', 'SQLite'] }] });
  }
  assert.equal(answerEventOf(codexPayload('request_user_input_later', '.')), null);
  assert.equal(answerEventOf({ ...codexPayload('Bash', '.') }), null);
});

test('each logged answer gets the next witness id; an old row with no id does not stop the count', () => {
  const f = project();
  try {
    mkdirSync(path.dirname(answersPath(f.root)), { recursive: true });
    writeFileSync(answersPath(f.root), `${JSON.stringify({ at: '2026-10-01T00:00:00Z', tool: 'AskUserQuestion', questions: [{ question: 'Old?', answer: 'Yes' }] })}\n`);
    const ev = { tool: 'AskUserQuestion', questions: [{ question: 'Go?', answer: 'Yes' }] };
    assert.equal(logAnswerEvent(f.root, ev, { session: 's1' }), 'A-1');
    assert.equal(logAnswerEvent(f.root, ev, { session: 's1' }), 'A-2');
    assert.equal(answerEventById(f.root, 'A-2').id, 'A-2');
    assert.equal(answerEventById(f.root, 'A-9'), null);
    assert.equal(answerEventById(f.root, 'D-1'), null);
    const bare = mkdtempSync(path.join(tmpdir(), 'question-hooks-bare-'));
    try { assert.equal(logAnswerEvent(bare, ev), null, 'no records folder, no log'); } finally { rmSync(bare, { recursive: true, force: true }); }
  } finally { f.done(); }
});

test('hooks that log at the same time never mint one witness id twice', async () => {
  const f = project();
  try {
    const mod = pathToFileURL(path.join(pluginRoot, 'lib', 'answers.mjs')).href;
    const body = `const { logAnswerEvent } = await import(${JSON.stringify(mod)}); for (let i = 0; i < 5; i++) logAnswerEvent(${JSON.stringify(f.root)}, { tool: 'AskUserQuestion', questions: [{ question: 'Go?', answer: 'Yes' }] }, { session: 's' });`;
    await Promise.all(Array.from({ length: 4 }, () => new Promise((resolve, reject) => {
      const c = spawn(process.execPath, ['--input-type=module', '-e', body], { stdio: 'ignore' });
      c.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}`))));
    })));
    const ids = readAnswerEvents(f.root).map((e) => e.id);
    assert.equal(ids.length, 20);
    assert.equal(new Set(ids).size, 20);
  } finally { f.done(); }
});

test('the answer hook logs a Codex default-mode answer as codex, and gives the agent its witness id', () => {
  const f = project();
  try {
    const run = (payload) => spawnSync(process.execPath, [path.join(HOOKS, 'answer-event.mjs')], { input: JSON.stringify(payload), encoding: 'utf8', env: hookEnv(f) });
    const r = run(codexPayload('request_user_input_async', f.root));
    assert.equal(r.status, 0, r.stderr);
    assert.match(contextOf(r.stdout)[0].additionalContext, /answer log as A-1\b/);
    assert.equal(contextOf(r.stdout)[0].hookEventName, 'PostToolUse');
    const [row] = readAnswerEvents(f.root);
    assert.deepEqual([row.id, row.host, row.session, row.tool], ['A-1', 'codex', 'codex-1', 'request_user_input_async']);
    // A payload that is not an answer prints nothing.
    const none = run({ cwd: f.root, tool_name: 'Bash', tool_input: { command: 'ls' } });
    assert.equal(none.stdout.trim(), '');
  } finally { f.done(); }
});

test('the Codex answer adapter forwards the witness id as PostToolUse additionalContext', () => {
  const f = project();
  const data = mkdtempSync(path.join(tmpdir(), 'question-hooks-data-'));
  try {
    const r = spawnSync(process.execPath, [path.join(HOOKS, 'answer-codex.mjs'), '--plugin-root', pluginRoot, '--plugin-data', data], { input: JSON.stringify(codexPayload('request_user_input', f.root)), cwd: f.root, encoding: 'utf8', env: hookEnv(f) });
    assert.equal(r.status, 0, r.stderr);
    const [out] = contextOf(r.stdout);
    assert.equal(out.hookEventName, 'PostToolUse');
    assert.match(out.additionalContext, /A-1/);
    assert.equal(readAnswerEvents(f.root)[0].host, 'codex');
  } finally { f.done(); rmSync(data, { recursive: true, force: true }); }
});

test('findAnswer reads the event of a witness id first; the text match stays the fallback', () => {
  const f = project();
  try {
    const a1 = logAnswerEvent(f.root, { tool: 'AskUserQuestion', questions: [{ question: 'Approve the screens of demo?', answer: 'Approve' }] }, { session: 's1' });
    const a2 = logAnswerEvent(f.root, { tool: 'AskUserQuestion', questions: [{ question: 'Shall the screens of demo be approved now?', answer: 'Approve' }] }, { session: 's1' });
    const q = 'Approve the screens of demo?';
    // Asked in other words: only the witness id finds it.
    assert.equal(findAnswer(f.root, 'Approve demo?', { session: 's1' }), null);
    assert.equal(findAnswer(f.root, 'Approve demo?', { session: 's1', witness: a2 }).id, a2);
    // The witness of another session does not count, and the text match takes over.
    assert.equal(findAnswer(f.root, q, { session: 's2', witness: a1 }), null);
    assert.equal(findAnswer(f.root, q, { session: 's1', witness: 'A-77' }).id, a1);
    // answerSession carries the witness id to findAnswer.
    assert.deepEqual(answerSession('record an approval', { WF_SESSION_ID: 's1' }, { witness: a2 }), { session: 's1', witness: a2 });
    assert.deepEqual(answerSession('record an approval', { WF_SESSION_ID: 's1' }, { witness: 'D-3' }), { session: 's1' });
  } finally { f.done(); }
});

test('an entry by the person is witnessed by its witness id when the question was written in other words', () => {
  const f = project();
  try {
    const id = logAnswerEvent(f.root, { tool: 'AskUserQuestion', questions: [{ question: 'Which database should the service use?', answer: 'Postgres' }] }, { session: 's1' });
    const entry = { key: 'db', question: 'Which database?', answer: 'Postgres — the team knows it', by: 'person' };
    assert.equal(witnessedEntry(f.root, entry, { session: 's1' }), false, 'the text does not match');
    assert.equal(witnessedEntry(f.root, { ...entry, witness: id }, { session: 's1' }), true);
    assert.equal(witnessedEntry(f.root, { ...entry, witness: id }, { session: 's2' }), false, 'another session');
    assert.equal(witnessedEntry(f.root, { ...entry, answer: 'SQLite', witness: id }, { session: 's1' }), false, 'another answer');
    assert.equal(witnessedEntry(f.root, { ...entry, kind: 'approval', witness: id }, { session: 's1' }), false);
  } finally { f.done(); }
});

test('the question check on Claude Code: a note before the question, never a block', () => {
  const f = project();
  try {
    const run = (question) => spawnSync(process.execPath, [path.join(HOOKS, 'pre-tool-use-all.mjs')], {
      input: JSON.stringify({ cwd: f.root, hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion', tool_input: { questions: [{ question, header: 'Pick', options: [{ label: 'Yes' }, { label: 'No' }] }] } }),
      encoding: 'utf8', env: hookEnv(f),
    });
    const bare = run('Accept D-12?');
    assert.equal(bare.status, 0, bare.stderr);
    const [out] = contextOf(bare.stdout);
    assert.equal(out.hookEventName, 'PreToolUse');
    assert.match(out.additionalContext, /D-12/);
    assert.equal(out.permissionDecision, undefined);
    const plain = run('Which database should the service use?');
    assert.equal(plain.status, 0, plain.stderr);
    assert.equal(plain.stdout.trim(), '');
    const wiring = JSON.parse(readFileSync(path.join(HOOKS, 'hooks.json'), 'utf8')).hooks.PreToolUse;
    assert.ok(wiring.some((g) => new RegExp(`^(?:${g.matcher})$`).test('AskUserQuestion') && /pre-tool-use-all/.test(g.hooks[0].command)));
  } finally { f.done(); }
});

test('the question check on Codex: both question tools are wired, and the note comes back as additionalContext', () => {
  const f = project();
  const data = mkdtempSync(path.join(tmpdir(), 'question-hooks-data-'));
  try {
    const hooks = JSON.parse(readFileSync(path.join(HOOKS, 'codex.hooks.json'), 'utf8')).hooks;
    for (const tool of ['request_user_input', 'request_user_input_async']) {
      const wired = (event, script) => hooks[event].some((g) => g.matcher && new RegExp(`^(?:${g.matcher})$`).test(tool) && g.hooks.some((h) => h.command.includes(script)));
      assert.ok(wired('PreToolUse', 'pre-tool-use.mjs'), `PreToolUse ${tool}`);
      assert.ok(wired('PostToolUse', 'answer-codex.mjs'), `PostToolUse ${tool}`);
      const event = { session_id: 'codex-1', cwd: f.root, hook_event_name: 'PreToolUse', tool_name: tool, tool_input: { questions: [{ id: 'q', header: 'Pick', question: 'Repin the run and accept T-4?', options: [{ label: 'Yes' }] }] } };
      const r = spawnSync(process.execPath, [path.join(HOOKS, 'pre-tool-use.mjs'), '--plugin-root', pluginRoot, '--plugin-data', data], { input: JSON.stringify(event), cwd: f.root, encoding: 'utf8', env: hookEnv(f) });
      assert.equal(r.status, 0, r.stderr);
      const [out] = contextOf(r.stdout);
      assert.equal(out.hookEventName, 'PreToolUse');
      assert.match(out.additionalContext, /T-4/);
      assert.match(out.additionalContext, /Repin/);
    }
  } finally { f.done(); rmSync(data, { recursive: true, force: true }); }
});

test('decide hold holds a question with an id that has no words, and returns the warning', () => {
  const f = project();
  try {
    writeFileSync(path.join(f.root, '.ai', 'workflows', 'demo', '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\n---\n');
    const hold = (question, ...more) => spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'decide', 'hold', f.root, 'demo', '--key', `k${more.length}`, '--question', question, '--class', 'intent', ...more], { encoding: 'utf8', env: { ...process.env, SDLC_HOME: f.home } });
    const bare = hold('Accept D-12?');
    assert.equal(bare.status, 0, bare.stderr);
    assert.match(bare.stdout, /^held k0: Accept D-12\?/);
    assert.match(bare.stdout, /warning: .*D-12/);
    const json = hold('Keep the database choice (D-12)?', '--json');
    assert.equal(json.status, 0, json.stderr);
    assert.equal(JSON.parse(json.stdout).warning, undefined);
  } finally { f.done(); }
});

test('the pi bridge passes the session of pi, checks the question first, and puts the notes into the result', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'question-hooks-pi-'));
  try {
    const log = path.join(dir, 'payloads.jsonl');
    const hook = path.join(dir, 'hook.mjs');
    writeFileSync(hook, `import { appendFileSync } from 'node:fs'; let s=''; process.stdin.on('data', d => s += d); process.stdin.on('end', () => { const p = JSON.parse(s); appendFileSync(${JSON.stringify(log)}, s + '\\n'); process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: p.hook_event_name, additionalContext: 'note of ' + p.hook_event_name } }) + '\\n'); });`);
    const root = path.join(dir, 'plugin');
    mkdirSync(path.join(root, 'hooks'), { recursive: true });
    const group = [{ matcher: 'AskUserQuestion', hooks: [{ type: 'command', command: `node "${hook}"` }] }];
    writeFileSync(path.join(root, 'hooks', 'hooks.json'), JSON.stringify({ hooks: { PreToolUse: group, PostToolUse: group } }));
    const ext = pathToFileURL(path.join(pluginRoot, 'pi', 'extensions', 'bridges.ts')).href;
    const body = `
      import { installBridges } from ${JSON.stringify(ext)};
      const handlers = {};
      const pi = { on: (e, h) => { (handlers[e] ||= []).push(h) } };
      const ctx = { cwd: process.cwd(), sessionManager: { getSessionId: () => 'pi-session-7' }, ui: { notify: () => {} } };
      const fire = async (e, ev) => { let r; for (const h of handlers[e] || []) r = (await h(ev, ctx)) ?? r; return r; };
      installBridges(pi, ${JSON.stringify(root)});
      const input = { questions: [{ question: 'Proceed?' }] };
      await fire('tool_call', { toolName: 'ask_user_question', toolCallId: 'c1', input });
      const r = await fire('tool_result', { toolName: 'ask_user_question', toolCallId: 'c1', isError: false, input, content: [{ type: 'text', text: 'Yes' }], details: { cancelled: false, answers: [{ question: 'Proceed?', kind: 'option', answer: 'Yes' }] } });
      console.log(JSON.stringify(r));
    `;
    const out = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--input-type=module', '-e', body], { encoding: 'utf8' });
    assert.equal(out.status, 0, out.stderr);
    const result = JSON.parse(out.stdout.trim().split('\n').pop());
    assert.deepEqual(result.content, [{ type: 'text', text: 'Yes' }, { type: 'text', text: 'note of PreToolUse\n\nnote of PostToolUse' }]);
    const payloads = readFileSync(log, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.deepEqual(payloads.map((p) => [p.hook_event_name, p.tool_name, p.session_id]), [['PreToolUse', 'AskUserQuestion', 'pi-session-7'], ['PostToolUse', 'AskUserQuestion', 'pi-session-7']]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
