#!/usr/bin/env node
/**
 * PreToolUse(Bash|PowerShell): count the whole runs of a test suite in the stage that runs now.
 *
 * A shell command that is the whole command of the `fast`, `full`, `heavy` or `golden` suite of
 * the test profile, while a stage runs (a running progress record of the project), is one whole
 * run of that stage, in .ai/run/<slug>/suite-runs.jsonl. The third one in a stage passes with a
 * note; a fourth is refused unless the command carries `# wf: reason <why>`. A filtered command
 * (a test path, `-p`, `--tests`, `-E` after the suite command) is no whole run.
 *
 * Codex reaches this check through hooks/pre-tool-use.mjs, which hands each shell command to the
 * folded pre-tool-use-all policy. Exports `run(input)` for that entry.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { blockToolCall, hookProjectRoot, isEntry, runStandalone } from '../lib/hook-runner.mjs';
import { noteBeforeToolCall } from '../lib/hook-utils.mjs';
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
  noteWholeRun(root, { suite: v.suite, command, via: 'shell', reason: v.reason, stage: v.stage });
  if (v.warn) noteBeforeToolCall(v.message);
}

if (isEntry('suite-count')) runStandalone('suite-count', run);
