// The push of the talk: after a tool call of a sub-agent, a pointer to the messages that wait for
// its actor, once per message, with no text, and only when the project turned it on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { bindActor } from '../../../lib/mcp-callers.mjs';
import { post } from '../../../lib/talk.mjs';
import { planPostToolUse } from '../../../hooks/post-tool-use-all.mjs';

const POST = fileURLToPath(new URL('../../../hooks/post-tool-use-all.mjs', import.meta.url));

function fixture({ on = true } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-talk-push-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  spawnSync('git', ['init', '-q', root]);
  if (on) writeFileSync(path.join(root, '.ai', 'sdlc-config.json'), JSON.stringify({ talkPush: true }));
  const env = { ...process.env, SDLC_MCP_CALLERS_DIR: path.join(root, '.callers') };
  const hook = (agent) => {
    const input = { hook_event_name: 'PostToolUse', tool_name: 'Bash', cwd: root, tool_input: { command: 'ls' }, ...(agent ? { agent_id: agent } : {}) };
    const r = spawnSync(process.execPath, [POST], { input: JSON.stringify(input), encoding: 'utf8', cwd: root, env });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout.trim() ? JSON.parse(r.stdout.trim()).hookSpecificOutput?.additionalContext ?? null : null;
  };
  return { root, dir, env, hook, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('a bound agent gets one pointer per message, with ids and kinds and no text', () => {
  const f = fixture();
  try {
    bindActor('agent-1', 'implement:api', f.env);
    assert.equal(f.hook('agent-1'), null, 'no message, no notice');
    post(f.dir, { by: 'session', to: ['implement:api'], kind: 'redirect', text: 'use the v2 endpoint' });
    const said = f.hook('agent-1');
    assert.equal(said, 'T-1 (redirect, from session) waits in the talk of demo: run talk read --as implement:api before your next edit.');
    assert.doesNotMatch(said, /v2 endpoint/);
    assert.equal(f.hook('agent-1'), null, 'a message is announced once');
    post(f.dir, { by: 'verify:api', to: ['api'], text: 'fixture moved' });
    assert.match(f.hook('agent-1'), /^T-2 \(from verify:api\) waits/);
    assert.equal(f.hook(null), null, 'the main session gets none');
    assert.equal(f.hook('agent-unbound'), null, 'an agent with no actor gets none');
  } finally { f.done(); }
});

test('the push is off unless the project turns it on', () => {
  const f = fixture({ on: false });
  try {
    bindActor('agent-1', 'implement:api', f.env);
    post(f.dir, { by: 'session', to: ['implement:api'], text: 'x' });
    assert.equal(f.hook('agent-1'), null);
  } finally { f.done(); }
});

test('the folded PostToolUse runs the write checks for writes only, and the push for an agent', () => {
  const names = (input) => planPostToolUse(input).map(([n]) => n);
  assert.deepEqual(names({ tool_name: 'Write' }), ['post-write-auto-stage', 'post-write-verify']);
  assert.deepEqual(names({ tool_name: 'Bash' }), []);
  assert.deepEqual(names({ tool_name: 'Bash', agent_id: 'a' }), ['talk-push']);
  assert.deepEqual(names({ tool_name: 'Edit', agent_id: 'a' }), ['post-write-auto-stage', 'post-write-verify', 'talk-push']);
});
