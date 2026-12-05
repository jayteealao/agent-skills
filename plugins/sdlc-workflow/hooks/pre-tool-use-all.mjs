#!/usr/bin/env node
/**
 * hooks/pre-tool-use-all.mjs — the ONE PreToolUse process: one process per tool event.
 *
 * hooks.json wires this file for `Write|Edit|MultiEdit|Bash|PowerShell|AskUserQuestion` and the
 * calls of the wf MCP server. The payload shape
 * selects the checks, in the order the three separate hooks used to run:
 *   - a file write (`tool_input.file_path`) → pre-write-validate (needs full
 *     `content`, so it acts on Write only), then leak-guard-write;
 *   - a shell command (`tool_input.command`) → person-guard (a call of a sub-agent only),
 *     shell-write-guard, leak-guard-bash, suite-count (the whole suite runs of a stage), then
 *     shell-wf-note (a note, on a call of a wf script);
 *   - a call of the wf MCP server → mcp-guard;
 *   - a shell call or a wf MCP call of a sub-agent → actor-bind first (the agent is the actor
 *     that it first names in the talk of a run), and talk-push last (a pointer to the messages that
 *     wait for the agent; on unless the project sets `talkPush: false`);
 *   - a call of the question tool (`AskUserQuestion`) → question-lint, a note to the agent when
 *     the question names an id with no words beside it or a workflow word. It never blocks.
 * The first blocking check ends the process with exit 2 and its stderr reason.
 *
 * pre-write-validate fails closed: when it throws, the write is refused with a message that
 * names the error log. A payload this process cannot read is refused the same way, since no
 * check can run on it. The other checks stay advisory on an error: it is logged and the call passes.
 */

import { isEntry, runFolded } from '../lib/hook-runner.mjs';

// Each check loads when the payload selects it, so a shell command does not load the write
// checks, and a write does not load the shell checks. The start of a Node process dominates the
// time of this hook on Windows, and every module that it reads adds to it.
const lazy = (file) => async (input) => (await import(file)).run(input);

export function planPreToolUse(input) {
  const ti = input?.tool_input ?? {};
  const stages = [];
  if (typeof ti.file_path === 'string') {
    stages.push(['pre-write-validate', lazy('./pre-write-validate.mjs'), { failClosed: true }]);
    stages.push(['leak-guard-write', lazy('./leak-guard-write.mjs')]);
  }
  if (typeof ti.command === 'string') {
    // Only a call of a sub-agent can be refused here, so the check loads for no other call.
    if (input?.agent_id) stages.push(['person-guard', lazy('./person-guard.mjs')]);
    stages.push(['shell-write-guard', lazy('./shell-write-guard.mjs')]);
    stages.push(['leak-guard-bash', lazy('./leak-guard-bash.mjs')]);
    // The whole runs of a test suite in a stage: a fourth needs a reason.
    stages.push(['suite-count', lazy('./suite-count.mjs')]);
    // A shell call of a wf script on Claude: a note with the matching tool call. It never blocks.
    if ((input?.tool_name === 'Bash' || input?.tool_name === 'PowerShell') && /\.mjs\b/.test(ti.command)) stages.push(['shell-wf-note', lazy('./shell-wf-note.mjs')]);
  }
  const wfTool = String(input?.tool_name ?? '').startsWith('mcp__plugin_sdlc-workflow_wf__');
  // A sub-agent is the actor that it first names in the talk of a run, on the shell and in a tool call.
  if (input?.agent_id && (typeof ti.command === 'string' || wfTool)) stages.unshift(['actor-bind', lazy('./actor-bind.mjs')]);
  // A call of the wf MCP server: a sub-agent does not call wf_person.
  if (wfTool) stages.push(['mcp-guard', lazy('./mcp-guard.mjs'), { failClosed: true }]);
  // A message that waits for the agent: a note before its call. It never blocks, so it runs last.
  if (input?.agent_id && (typeof ti.command === 'string' || wfTool)) stages.push(['talk-push', lazy('./talk-push.mjs')]);
  // The question tool: a note to the agent when the question names an id with no words, or a
  // workflow word. It never blocks the question.
  if (input?.tool_name === 'AskUserQuestion') stages.push(['question-lint', questionNote]);
  return stages;
}

/** The note of the question check, as PreToolUse additionalContext. */
async function questionNote(input) {
  const [{ questionTextsOf, questionWarning }, { noteBeforeToolCall }] = await Promise.all([import('../lib/question-lint.mjs'), import('../lib/hook-utils.mjs')]);
  const warning = questionWarning(questionTextsOf(input?.tool_input));
  if (warning) noteBeforeToolCall(warning);
}

if (isEntry('pre-tool-use-all')) runFolded('pre-tool-use-all', planPreToolUse, { stopOnBlock: true, inputFailClosed: true });
