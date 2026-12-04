// An agent of a run is the actor that it first names in the talk: on the shell as in a tool call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { actorsOf, run } from '../../../hooks/actor-bind.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { namedActors } from '../../../lib/actor.mjs';
import { bindActor, boundActor } from '../../../lib/mcp-callers.mjs';
import { callTool } from '../../../mcp/tools.mjs';

const PRE = fileURLToPath(new URL('../../../hooks/pre-tool-use-all.mjs', import.meta.url));
const wf = 'node "/p/scripts/wf.mjs"';
const shell = (agent, command) => ({ tool_name: 'Bash', ...(agent ? { agent_id: agent } : {}), tool_input: { command } });

async function outcome(input, env) {
  const err = process.stderr.write;
  let said = '';
  process.stderr.write = (s) => { said += s; return true; };
  try { await run(input, env); return { blocked: false, said }; } catch { return { blocked: true, said }; } finally { process.stderr.write = err; }
}

function fixture() {
  const dir = mkdtempSync(path.join(tmpdir(), 'sdlc-actor-bind-'));
  return { env: { ...process.env, SDLC_MCP_CALLERS_DIR: dir }, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('the actors that a command names: --as of each wf call, or --stage with --slice of a talk call', () => {
  assert.deepEqual(namedActors(`${wf} talk post /r demo --as verify:api --to web --text "--as session"`), ['verify:api']);
  assert.deepEqual(namedActors(`${wf} talk read /r demo --stage review`), ['review:slug-wide']);
  assert.deepEqual(namedActors(`${wf} talk read /r demo --stage plan --slice api && ${wf} issue place /r demo T-1 --as driver`), ['plan:api', 'driver']);
  assert.deepEqual(namedActors('echo "wf.mjs talk post --as session"'), [], 'a command that only mentions the words names nobody');
  assert.deepEqual(actorsOf({ tool_name: 'mcp__plugin_sdlc-workflow_wf__wf_run', tool_input: { op: 'talk post', as: 'implement:api' } }), ['implement:api']);
  assert.deepEqual(actorsOf({ tool_name: 'mcp__plugin_sdlc-workflow_wf__wf_run', tool_input: { op: 'talk read', stage: 'verify', slice: 'web' } }), ['verify:web']);
});

test('a stage agent is named from its first call: the progress write, or the as of a read in items', () => {
  const run = (ti) => actorsOf({ tool_name: 'mcp__plugin_sdlc-workflow_wf__wf_run', tool_input: ti });
  assert.deepEqual(run({ op: 'progress set', slug: 'demo', stage: 'implement', slice: 'types' }), ['implement:types']);
  assert.deepEqual(run({ op: 'progress set', slug: 'demo', stage: 'review' }), ['review:slug-wide']);
  const read = (items) => actorsOf({ tool_name: 'mcp__plugin_sdlc-workflow_wf__wf_read', tool_input: { slug: 'demo', items } });
  assert.deepEqual(read([{ op: 'record get', name: 'index' }, { op: 'talk read', as: 'implement:csv' }]), ['implement:csv']);
  assert.deepEqual(read([{ op: 'talk read', as: 'implement:csv' }, { op: 'talk list', as: 'implement:csv' }]), ['implement:csv'], 'one name said twice is one actor');
  assert.deepEqual(read([{ op: 'record get', name: 'index' }]), []);
  assert.deepEqual(run({ op: 'record set', slug: 'demo', stage: 'implement', slice: 'types' }), [], 'only the progress write names the actor by stage');
});

test('an agent that posts as the session is refused; a second name is refused; the main session passes', async () => {
  const f = fixture();
  try {
    let r = await outcome(shell('a1', `${wf} talk post /r demo --as session --to api --text x`), f.env);
    assert.equal(r.blocked, true);
    assert.match(r.said, /A sub-agent does not call as "session"/);
    assert.equal((await outcome(shell('a1', `${wf} talk post /r demo --as person --to api --text x`), f.env)).blocked, true);
    // The first name binds the agent.
    assert.equal((await outcome(shell('a1', `${wf} talk read /r demo --as verify:api`), f.env)).blocked, false);
    assert.equal(boundActor('a1', f.env), 'verify:api');
    assert.equal((await outcome(shell('a1', `${wf} talk post /r demo --as verify:api --to web --text x`), f.env)).blocked, false);
    r = await outcome(shell('a1', `${wf} talk post /r demo --as implement:web --to api --text x`), f.env);
    assert.equal(r.blocked, true);
    assert.match(r.said, /This agent is verify:api .* names implement:web\. Run it again with --as verify:api/);
    // The same name in a tool call of the same agent agrees with the shell.
    const tool = (as) => ({ tool_name: 'mcp__plugin_sdlc-workflow_wf__wf_run', agent_id: 'a1', tool_input: { op: 'talk post', as } });
    assert.equal((await outcome(tool('verify:api'), f.env)).blocked, false);
    assert.equal((await outcome(tool('implement:web'), f.env)).blocked, true);
    // Another agent binds its own name, and the main session has none.
    assert.equal((await outcome(shell('a2', `${wf} talk read /r demo --as implement:web`), f.env)).blocked, false);
    assert.equal((await outcome(shell(null, `${wf} talk post /r demo --as session --to api --text x`), f.env)).blocked, false);
    assert.equal((await outcome(shell(null, `${wf} talk post /r demo --as implement:web --to api --text x`), f.env)).blocked, false);
  } finally { f.done(); }
});

test('the folded hook refuses an agent that posts as the session over the shell, and passes the main session', () => {
  const f = fixture();
  try {
    const hook = (input) => spawnSync(process.execPath, [PRE], { input: JSON.stringify({ cwd: tmpdir(), ...input }), encoding: 'utf8', env: { ...f.env, SDLC_HOME: path.join(f.env.SDLC_MCP_CALLERS_DIR, 'home') } });
    const command = `${wf} talk post /r demo --as session --to api --text x`;
    const r = hook(shell('a7', command));
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /A sub-agent does not call as "session"/);
    assert.equal(hook(shell(null, command)).status, 0);
  } finally { f.done(); }
});

test('the server refuses a tool call of an agent that names another actor than its binding', async () => {
  const f = fixture();
  const was = process.env.SDLC_MCP_CALLERS_DIR;
  process.env.SDLC_MCP_CALLERS_DIR = f.env.SDLC_MCP_CALLERS_DIR;
  try {
    assert.deepEqual(bindActor('a9', 'verify:api'), { ok: true, actor: 'verify:api' });
    assert.deepEqual(bindActor('a9', 'implement:web'), { ok: false, bound: 'verify:api' });
    const r = await callTool('wf_run', { op: 'talk post', slug: 'demo', as: 'implement:web', to: 'api', text: 'x' }, { root: process.cwd(), caller: 'agent:x', identity: { agent_id: 'a9' } });
    assert.equal(r.ok, false);
    assert.match(r.error.message, /this agent is verify:api in the talk of this run, and this call names implement:web/);
  } finally {
    if (was === undefined) delete process.env.SDLC_MCP_CALLERS_DIR; else process.env.SDLC_MCP_CALLERS_DIR = was;
    f.done();
  }
});
