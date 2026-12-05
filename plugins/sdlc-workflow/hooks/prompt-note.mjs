#!/usr/bin/env node
// hooks/prompt-note.mjs — UserPromptSubmit on Claude Code. It records that the person typed in
// the session: the time and the session id in <root>/.ai/run/last-prompt.json (lib/presence.mjs),
// and the words of a prompt that starts with `wf` or `/wf`, and nothing else of the prompt.
// The record ends an away window, starts the since-away view of `/wf status`, and lets a typed
// `wf <key>` count as the person's request in the same session (lib/consent.mjs). A project with
// no workflows gets no file. Never blocks and prints nothing.

import { projectRootFromInput } from '../lib/hook-utils.mjs';
import { hasWorkflows } from '../lib/error-log.mjs';
import { notePrompt } from '../lib/presence.mjs';
import { readStdinJson } from '../lib/stdin.mjs';

/** Record one prompt. Returns the row written, or null. */
export function run(input, { now = Date.now() } = {}) {
  const root = projectRootFromInput(input);
  if (!hasWorkflows(root)) return null;
  return notePrompt(root, { session: input.session_id ?? null, prompt: input.prompt ?? '', now });
}

try {
  run((await readStdinJson()) ?? {});
} catch {
  // A note that cannot be written never stops the prompt.
}
process.exit(0);
