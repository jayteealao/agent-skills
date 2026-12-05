#!/usr/bin/env node
// hooks/answer-event.mjs — PostToolUse on the host question tool: AskUserQuestion on Claude
// Code (and on pi, through the bridge), request_user_input and request_user_input_async on
// Codex. It appends the answer event to answers.jsonl in the records folder of the project
// (lib/answers.mjs), and gives the agent the witness id of the event (`A-<n>`) as
// additionalContext: a write that records the answer can name it. Never blocks.

import { answerEventOf, isCodexQuestionTool, logAnswerEvent } from '../lib/answers.mjs';
import { projectRootFromInput } from '../lib/hook-utils.mjs';
import { readStdinJson } from '../lib/stdin.mjs';

/** The note for the agent that names the witness id of a logged answer. */
export const witnessNote = (id) => `The person's answer is in the answer log as ${id}. A write that records this answer can name ${id} as its witness.`;

/** Log the answer event of one payload. Returns the witness id, or null when nothing is logged. */
export function run(input) {
  const event = answerEventOf(input);
  if (!event) return null;
  const host = process.env.SDLC_HOST || (isCodexQuestionTool(event.tool) ? 'codex' : 'claude');
  return logAnswerEvent(projectRootFromInput(input), event, { host, session: input.session_id ?? null });
}

try {
  const id = run((await readStdinJson()) ?? {});
  if (id) process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: witnessNote(id) } })}\n`);
} catch {
  // A log that cannot be written never stops the tool call.
}
process.exit(0);
