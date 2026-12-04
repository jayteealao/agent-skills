#!/usr/bin/env node
/**
 * hooks/post-tool-use-all.mjs — the ONE PostToolUse process: one process per tool event.
 *
 * hooks.json wires this file for the writes, the shell and the wf MCP tools. A write
 * (`Write|Edit|MultiEdit|NotebookEdit`) runs auto-stage, then verify, in that order, on one
 * parsed payload; a verify block exits 2 with verify's stderr reason. A call of a sub-agent
 * also runs talk-push, which tells the agent that a message waits for it (off unless the
 * project sets `talkPush`).
 */

import { isEntry, runFolded } from '../lib/hook-runner.mjs';

const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit']);
// Each check loads when the payload selects it: a shell call of the main session loads nothing.
const lazy = (file) => async (input) => (await import(file)).run(input);

export function planPostToolUse(input) {
  const stages = [];
  if (!input?.tool_name || WRITE_TOOLS.has(input.tool_name)) {
    stages.push(['post-write-auto-stage', lazy('./post-write-auto-stage.mjs')]);
    stages.push(['post-write-verify', lazy('./post-write-verify.mjs'), { failClosed: true }]);
  }
  if (input?.agent_id) stages.push(['talk-push', lazy('./talk-push.mjs')]);
  return stages;
}

if (isEntry('post-tool-use-all')) runFolded('post-tool-use-all', planPostToolUse, { stopOnBlock: false });
