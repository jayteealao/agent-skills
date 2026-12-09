#!/usr/bin/env node
/**
 * PreToolUse(mcp__plugin_sdlc-workflow_wf__*): the guards of the wf MCP server.
 *
 * - A sub-agent does not call wf_person. wf_person runs as the person: the host asks the person
 *   before each call (`anthropic/requiresUserInteraction`), and this check refuses a call whose
 *   payload carries `agent_id`, so an agent of a run holds the question and waits.
 * - A sub-agent does not name itself the session or the person (`as`), and records no entry
 *   `by: person`.
 * - `checkout` is a checkout of the repo of the project: the same git common dir as `cwd`.
 * - The effects that cannot be taken back ask the person, because a permission rule cannot name
 *   an argument of wf_act: a merge, a push or a post to GitHub, a migration, a server install.
 *   One exception: the ship agent of a yolo run runs ship merge and ship finish with no prompt
 *   while the person's ship-unattended yes of this run is live for the slug (the person said yes
 *   at the start of the run) and the Ship phase of the run is open in its journal.
 *
 * - A call that passes writes its caller row (lib/mcp-callers.mjs): the server reads from it who
 *   calls, the main session or an agent, in place of what the arguments say.
 *
 * The check fails closed. It never rewrites the input of a call: a rewritten call can be denied.
 * Exports `run(input)` for the folded `pre-tool-use-all` entry.
 */
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { blockToolCall, isEntry, runStandalone } from '../lib/hook-runner.mjs';
import { askBeforeToolCall } from '../lib/hook-utils.mjs';
import { writeCaller } from '../lib/mcp-callers.mjs';

export const WF_TOOL_PREFIX = 'mcp__plugin_sdlc-workflow_wf__';

// The operations of wf_act that ask the person, and the flag with which one only reads or stays local.
export const ASK_OPS = {
  'ship merge': null, 'ship finish': null, 'gh flush': null, 'gh backfill': null, 'design publish': null,
  'campaign built': 'no-push', 'campaign done': 'no-push', 'campaign merge': 'no-push', 'campaign migrate': 'dry-run', 'records migrate': null,
  'design server install': null, 'design server uninstall': null, modernize: 'check',
};

// The operations that the ship agent of a yolo run may run with no prompt, under the person's yes.
export const UNATTENDED_SHIP_OPS = Object.freeze(['ship merge', 'ship finish']);

/**
 * True when every asking operation of the call is a ship operation, the caller is an agent, the
 * person's ship-unattended yes of the current run is live for the slug of the call (the same
 * steer that the driver read at its start), and the Ship phase of that run is open in its driver
 * journal. Anything else asks.
 */
export async function unattendedShip(input, asking) {
  const ti = input?.tool_input ?? {};
  if (!input?.agent_id || !asking.length || !asking.every((op) => UNATTENDED_SHIP_OPS.includes(op))) return false;
  const slug = typeof ti.slug === 'string' ? ti.slug.trim() : '';
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(slug)) return false;
  try {
    const [{ resolveProjectRoot }, { workflowsRoot }, { shipUnattendedIn }, { shipPhaseOpen }] = await Promise.all([
      import('../lib/project-root.mjs'), import('../lib/records-root.mjs'), import('../lib/decisions.mjs'), import('../lib/stop-request.mjs'),
    ]);
    const root = resolveProjectRoot(resolve(input?.cwd ?? process.cwd()));
    const dir = join(workflowsRoot(root), slug);
    // Only the ship agent of the run: the yes alone would let any agent of the run, or of a later run, merge.
    return Boolean(shipUnattendedIn(dir)) && shipPhaseOpen(join(dir, '.driver-journal.jsonl'));
  } catch { return false; }
}

const block = (why) => { process.stderr.write(`wf: blocked. ${why}\n`); blockToolCall(); };
const hasPerson = (v) => v === 'person' || (Array.isArray(v) && v.some((e) => e && typeof e === 'object' && e.by === 'person'));

function commonDir(dir) {
  const r = spawnSync('git', ['-C', dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8', windowsHide: true, timeout: 10_000 });
  return r.status === 0 ? resolve(r.stdout.trim()).toLowerCase() : null;
}

export async function run(input) {
  const tool = String(input?.tool_name ?? '');
  if (!tool.startsWith(WF_TOOL_PREFIX)) return;
  const name = tool.slice(WF_TOOL_PREFIX.length);
  const ti = input?.tool_input ?? {};
  const agent = Boolean(input?.agent_id);

  if (agent && name === 'wf_person') {
    block('A sub-agent does not call wf_person: it acts in the name of the person. Hold the question with wf_decide { "op": "hold" } and wait for the answer with wf_wait { "op": "decide wait" }.');
  }
  if (agent && (ti.as === 'person' || ti.as === 'session')) {
    block(`A sub-agent does not call as "${ti.as}": give its own name, <stage>:<slice> (verify:api), or driver.`);
  }
  if (agent && (hasPerson(ti.by) || hasPerson(ti.entries))) {
    block('A sub-agent records no entry by the person. Hold the question with wf_decide { "op": "hold" }.');
  }
  if (typeof ti.checkout === 'string' && ti.checkout) {
    const cwd = input?.cwd ?? process.cwd();
    const mine = commonDir(cwd);
    const theirs = commonDir(resolve(cwd, ti.checkout));
    if (!theirs || (mine && theirs !== mine)) {
      block(`checkout ${ti.checkout} is no checkout of the repo of this project. Give the folder of a worktree of this repo, or leave checkout out.`);
    }
  }
  if (name === 'wf_act' && typeof ti.op === 'string') {
    // A short name that can mean several operations asks when any of them asks: the check fails closed.
    const { opCandidates } = await import('../mcp/tools.mjs');
    const asking = opCandidates('wf_act', ti.op).filter((op) => op in ASK_OPS && !(ASK_OPS[op] && ti[ASK_OPS[op]]));
    if (asking.length && !(await unattendedShip(input, asking))) {
      askBeforeToolCall(`wf_act ${asking.join(' or ')} cannot be taken back: it changes what other people see (a merge, a push, GitHub, a migration or a server install).`);
    }
  }
  writeCaller(input);
}

if (isEntry('mcp-guard')) runStandalone('mcp-guard', run);
