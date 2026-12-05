#!/usr/bin/env node
// The answer hook of the scripted person: a PreToolUse hook on the host question tool, written
// into the settings of a scenario's fixture repo (fixtures.mjs writeAnswerHook), never into the
// plugin's hooks. It answers each question from the scenario's answers and logs it.
//
//   node answer-hook.mjs <answers.json> <person.jsonl>     (the hook payload on stdin)
//
// A question that no answer covers is left to the host. A failure never stops the tool call.
import { readFileSync } from 'node:fs';
import { hookOutput, logPerson } from './person.mjs';

async function stdinText() {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  return text;
}

try {
  const [answersFile, personLog] = process.argv.slice(2);
  const payload = JSON.parse((await stdinText()) || '{}');
  if (payload.tool_name === 'AskUserQuestion') {
    const spec = JSON.parse(readFileSync(answersFile, 'utf8'));
    const { output, rows } = hookOutput(payload, spec);
    if (personLog && rows.length) logPerson(personLog, rows);
    if (output) process.stdout.write(JSON.stringify(output));
  }
} catch {
  // The question goes to the host as it is.
}
process.exit(0);
