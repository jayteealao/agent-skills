#!/usr/bin/env node
/**
 * PreToolUse(Bash|PowerShell|mcp__plugin_sdlc-workflow_wf__*): an agent is the actor it first says it is.
 *
 * The host puts `agent_id` in the payload of a tool call that a sub-agent makes. A call of wf that
 * names an actor (`--as X` on the shell, `as: X` in a tool call) binds that `agent_id` to X
 * (lib/mcp-callers.mjs). A later call of the same agent that names another actor is refused, with
 * the bound actor in the message. An agent never names itself the session or the person, on the
 * shell as in a tool call. The main session has no `agent_id` and passes.
 *
 * Codex and pi have no such hook: there the name an agent gives is trusted, as before.
 * Exports `run(input)` for the folded `pre-tool-use-all` entry.
 */
import { namedActors } from '../lib/actor.mjs';
import { blockToolCall, isEntry, runStandalone } from '../lib/hook-runner.mjs';
import { bindActor } from '../lib/mcp-callers.mjs';

const WF_TOOL_PREFIX = 'mcp__plugin_sdlc-workflow_wf__';

/** The actors that a call names: the `--as` of its wf commands, or the `as` of a tool call. */
export function actorsOf(input) {
  const ti = input?.tool_input ?? {};
  if (typeof ti.command === 'string') return namedActors(ti.command);
  if (String(input?.tool_name ?? '').startsWith(WF_TOOL_PREFIX)) {
    if (typeof ti.as === 'string' && ti.as.trim()) return [ti.as.trim()];
    // A talk op of a tool call names its actor by stage and slice too.
    if (/^talk\b/.test(String(ti.op ?? '')) && typeof ti.stage === 'string' && ti.stage) {
      return [`${ti.stage}:${typeof ti.slice === 'string' && ti.slice && ti.slice !== 'slug-wide' ? ti.slice : 'slug-wide'}`];
    }
  }
  return [];
}

export async function run(input, env = process.env) {
  if (!input?.agent_id) return;
  const actors = actorsOf(input);
  if (!actors.length) return;
  const block = (why) => { process.stderr.write(`wf: blocked. ${why}\n`); blockToolCall(); };
  const own = actors.find((a) => a === 'session' || a === 'person');
  if (own) block(`A sub-agent does not call as "${own}": give its own name, <stage>:<slice> (verify:api), or driver.`);
  if (actors.length > 1) block(`One call names ${actors.join(' and ')}: an agent has one name in the talk of a run. Give the one that your prompt gives you.`);
  const r = bindActor(input.agent_id, actors[0], env);
  if (!r.ok) block(`This agent is ${r.bound} in the talk of this run, and this call names ${actors[0]}. Run it again with --as ${r.bound}.`);
}

if (isEntry('actor-bind')) runStandalone('actor-bind', run);
