#!/usr/bin/env node
/**
 * PreToolUse (a shell or wf call of a sub-agent): tell the agent that a message of the talk waits for it.
 *
 * A running agent reads the talk only at its reading points. Before a tool call of a sub-agent,
 * this hook maps its `agent_id` to the actor that it is bound to (lib/mcp-callers.mjs), and when
 * that actor has unread messages newer than the last notice, it adds a pointer to the context of
 * the agent: ids, senders and kinds, never the text. Each message is announced once per agent.
 *
 * Off unless the project sets `"talkPush": true` in .ai/sdlc-config.json: whether the host
 * gives this context to a Workflow agent is not proven yet. The main session (no `agent_id`),
 * Codex and pi never run it. It rides the PreToolUse process that already runs for these calls,
 * so it starts no process of its own. Exports `run(input)` for the folded `pre-tool-use-all` entry.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { writeFileAtomic } from '../lib/atomic-write.mjs';
import { hookProjectRoot, isEntry, runStandalone } from '../lib/hook-runner.mjs';
import { noteBeforeToolCall } from '../lib/hook-utils.mjs';
import { boundActor, callersDir } from '../lib/mcp-callers.mjs';
import { projectConfigPath, workflowsRoot } from '../lib/records-root.mjs';
import { readTalk, talkPath, unreadFor } from '../lib/talk.mjs';

/** A talk not written for this long belongs to no live run. */
const LIVE_MS = 24 * 3600_000;
const num = (id) => Number(String(id ?? '').replace(/\D/g, '')) || 0;
const stateFile = (agentId, env) => join(callersDir(env), 'push', `${String(agentId).replace(/[^A-Za-z0-9_-]/g, '')}.json`);

function readState(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')) ?? {}; } catch { return {}; }
}

/** The talks of the project that a live run writes: `[slug, dir]`. */
function liveTalks(root, now) {
  const base = workflowsRoot(root);
  if (!existsSync(base)) return [];
  const out = [];
  for (const slug of readdirSync(base)) {
    const dir = join(base, slug);
    try { if (now - statSync(talkPath(dir)).mtimeMs < LIVE_MS) out.push([slug, dir]); } catch { /* no talk */ }
  }
  return out;
}

/**
 * The pointer for an agent, or null, and the newest id that it names per workflow. Pure but for
 * the files that it reads.
 */
export function pushNotice(root, actor, seen = {}, now = Date.now()) {
  const parts = [];
  const newest = { ...seen };
  for (const [slug, dir] of liveTalks(root, now)) {
    const { messages } = unreadFor(readTalk(dir), actor);
    const fresh = messages.filter((m) => num(m.id) > num(seen[slug]));
    if (!fresh.length) continue;
    newest[slug] = fresh.at(-1).id;
    const ids = fresh.map((m) => `${m.id} (${m.kind && m.kind !== 'info' ? `${m.kind}, ` : ''}from ${m.by})`).join(', ');
    parts.push(`${ids} ${fresh.length > 1 ? 'wait' : 'waits'} in the talk of ${slug}`);
  }
  if (!parts.length) return { text: null, newest };
  return { text: `${parts.join('; ')}: run talk read --as ${actor} before your next edit.`, newest };
}

/** True when the project turned the hook on: `"talkPush": true`. Read alone, with no schema check, to stay quick. */
export function pushEnabled(root) {
  try { return JSON.parse(readFileSync(projectConfigPath(root), 'utf8').trim())?.talkPush === true; } catch { return false; }
}

export async function run(input, env = process.env) {
  if (!input?.agent_id) return;
  const root = hookProjectRoot(input);
  if (!root || !pushEnabled(root)) return;
  const actor = boundActor(input.agent_id, env);
  if (!actor) return;
  const file = stateFile(input.agent_id, env);
  const { text, newest } = pushNotice(root, actor, readState(file));
  if (!text) return;
  try {
    mkdirSync(join(callersDir(env), 'push'), { recursive: true });
    writeFileAtomic(file, `${JSON.stringify(newest)}\n`);
  } catch { /* a notice that cannot be marked may come again; it never blocks */ }
  noteBeforeToolCall(text);
}

if (isEntry('talk-push')) runStandalone('talk-push', run);
