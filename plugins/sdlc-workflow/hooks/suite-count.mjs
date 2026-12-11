#!/usr/bin/env node
/**
 * PreToolUse(Bash|PowerShell): count the whole runs of a test suite in the stage that runs now.
 *
 * A shell command that is the whole command of the `fast`, `full`, `heavy` or `golden` suite of
 * the test profile, while a stage runs (a running progress record of the project), is one whole
 * run of that stage, in .ai/run/<slug>/suite-runs.jsonl. The third one in a stage passes with a
 * note; a fourth is refused unless the command carries `# wf: reason <why>`. A whole run of the
 * `full`, `heavy` or `golden` suite (or one over the long budget) while the work of the stage is
 * not settled (a held question waits, a fix branch is not merged: lib/settled.mjs) needs the same
 * reason, and the reason is recorded. A filtered command
 * (a test path, `-p`, `--tests`, `-E` after the suite command) is no whole run.
 *
 * Codex reaches this check through hooks/pre-tool-use.mjs, which hands each shell command to the
 * folded pre-tool-use-all policy. Exports `run(input)` for that entry.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { blockToolCall, hookProjectRoot, isEntry, runStandalone } from '../lib/hook-runner.mjs';
import { noteBeforeToolCall } from '../lib/hook-utils.mjs';
import { workflowsRoot } from '../lib/records-root.mjs';
import { noteWholeRun, reasonOf, runningStage, wholeRunVerdict, wholeRunsOf, wholeSuiteOf } from '../lib/suite-runs.mjs';

function profileOf(root) {
  const file = join(root, '.ai', 'sdlc-config.json');
  if (!existsSync(file)) return null;
  try {
    const p = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')).testProfile;
    return p && typeof p === 'object' ? p : null;
  } catch { return null; }
}

/** The verdict on a shell command in a project: null when it is no whole run in a stage. */
export function suiteCountVerdict(root, command) {
  const profile = profileOf(root);
  if (!profile) return null;
  const suite = wholeSuiteOf(profile, command);
  if (!suite) return null;
  const stage = runningStage(root);
  if (!stage) return null;
  const reason = reasonOf(command);
  const v = wholeRunVerdict(wholeRunsOf(root, stage.slug, stage.stage, stage.slice).length, { reason, suite });
  return { ...v, suite, stage, reason };
}

export async function run(input) {
  const command = input?.tool_input?.command;
  if (typeof command !== 'string' || !command.trim()) return;
  const root = hookProjectRoot(input);
  if (!root) return;
  const v = suiteCountVerdict(root, command);
  if (!v) return;
  if (!v.allow) {
    process.stderr.write(`${v.message}\n`);
    blockToolCall();
  }
  // Loaded only for a whole run: the hook stays light for every other shell call.
  const settle = await import('../lib/settled.mjs');
  if (settle.provesSuite(profileOf(root), v.suite)) {
    const st = settle.settledState(join(workflowsRoot(root), v.stage.slug), { slug: v.stage.slug, slice: v.stage.slice, checkout: root });
    if (!st.settled && !v.reason) {
      process.stderr.write(`wf: ${settle.unsettledMessage(`the whole run of the ${v.suite} suite`, st, '`# wf: reason <why>` on the command')}.\n`);
      blockToolCall();
    }
    if (!st.settled) settle.noteUnsettled(root, v.stage.slug, { stage: v.stage.stage, slice: v.stage.slice, via: 'shell', command, reason: v.reason, state: st });
  }
  noteWholeRun(root, { suite: v.suite, command, via: 'shell', reason: v.reason, stage: v.stage });
  if (v.warn) noteBeforeToolCall(v.message);
}

if (isEntry('suite-count')) runStandalone('suite-count', run);
