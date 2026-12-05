import { existsSync } from 'node:fs';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { promisify } from 'node:util';

import { resolveProjectRoot } from './project-root.mjs';
import { linkedProject, ownsRecords, parseWorkflowPath } from './records-root.mjs';

const execFileAsync = promisify(execFile);

// Hook input `cwd` tracks the session's working directory, which can sit in a
// repo subfolder. Resolving it through resolveProjectRoot keeps every consumer
// (config loading, hookLogPath under .ai/_view, bootstrap spawn cwd) anchored
// at the real project root instead of minting stray `.ai/` dirs at the cwd.
export function projectRootFromInput(input = {}, { env = process.env } = {}) {
  const host = env.CLAUDE_PROJECT_DIR;
  const root = resolveProjectRoot(input.cwd ?? host ?? process.cwd());
  // A cwd inside a nested checkout (a library cloned into .scratch/ to read it) resolves to that
  // checkout, which has no records. The project of the host is the project when the cwd is in it.
  if (!input.cwd || !host || hasRecords(root) || !isInside(input.cwd, host)) return root;
  const own = resolveProjectRoot(host);
  return hasRecords(own) ? own : root;
}

const hasRecords = (dir) => ownsRecords(dir) || Boolean(linkedProject(dir));
const slashed = (p) => {
  const r = resolve(p).replace(/\\/g, '/').replace(/\/+$/, '');
  return process.platform === 'win32' ? r.toLowerCase() : r;
};
const isInside = (child, parent) => { const c = slashed(child); const p = slashed(parent); return c === p || c.startsWith(`${p}/`); };

// A host parses hook stdout as ONE JSON object. Between beginSystemMessages()
// and flushSystemMessages() every message is collected and written as a single
// line at the end (lib/hook-runner.mjs); outside that window each call writes
// its own line, as before.
let systemMessageBuffer = null;

export function beginSystemMessages() {
  systemMessageBuffer = [];
}

export function outputSystemMessage(message) {
  if (systemMessageBuffer) {
    systemMessageBuffer.push(message);
    return;
  }
  process.stdout.write(`${JSON.stringify({ systemMessage: message })}\n`);
}

let toolDecision = null;
/**
 * Ask the person before a tool call runs (PreToolUse `permissionDecision: ask`). The answer goes
 * out with the system messages of the event, in its one line of JSON.
 */
export function askBeforeToolCall(reason) {
  toolDecision = { ...(toolDecision ?? {}), hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: reason };
  if (!systemMessageBuffer) flushSystemMessages(true);
}

/**
 * Give the model a note before a tool call, and let the call run (PreToolUse `additionalContext`).
 * The person does not see it: a system message is for the person.
 */
export function noteBeforeToolCall(text) {
  toolDecision = { ...(toolDecision ?? {}), hookEventName: 'PreToolUse', additionalContext: toolDecision?.additionalContext ? `${toolDecision.additionalContext}\n\n${text}` : text };
  if (!systemMessageBuffer) flushSystemMessages(true);
}

/**
 * Give the model a note after a tool call (PostToolUse `additionalContext`). The person does not
 * see it.
 */
export function noteAfterToolCall(text) {
  toolDecision = { ...(toolDecision ?? {}), hookEventName: 'PostToolUse', additionalContext: toolDecision?.additionalContext ? `${toolDecision.additionalContext}

${text}` : text };
  if (!systemMessageBuffer) flushSystemMessages(true);
}

/**
 * The output of a SessionStart hook in one line of JSON: `systemMessage` for the person, and
 * `additionalContext` for the model. Either may be left out; with neither, nothing is written.
 */
export function outputSessionStart({ systemMessage = null, additionalContext = null } = {}, write = (s) => process.stdout.write(s)) {
  if (!systemMessage && !additionalContext) return null;
  const out = {
    ...(systemMessage ? { systemMessage } : {}),
    ...(additionalContext ? { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext } } : {}),
  };
  write(`${JSON.stringify(out)}\n`);
  return out;
}

export function flushSystemMessages(force = false) {
  if (!systemMessageBuffer && !force) return;
  const messages = systemMessageBuffer ?? [];
  systemMessageBuffer = null;
  const decision = toolDecision;
  toolDecision = null;
  if (!messages.length && !decision) return;
  process.stdout.write(`${JSON.stringify({ ...(messages.length ? { systemMessage: messages.join('\n\n') } : {}), ...(decision ? { hookSpecificOutput: decision } : {}) })}\n`);
}

export function collectToolInputPaths(input = {}) {
  const toolInput = input.tool_input ?? {};
  const out = [];
  if (typeof toolInput.file_path === 'string') out.push(toolInput.file_path);
  if (typeof toolInput.notebook_path === 'string') out.push(toolInput.notebook_path);
  if (Array.isArray(toolInput.edits)) {
    for (const edit of toolInput.edits) {
      if (typeof edit?.file_path === 'string') out.push(edit.file_path);
    }
  }
  return [...new Set(out)];
}

export function normalizePathForMatch(path) {
  return String(path ?? '').replace(/\\/g, '/');
}

export function resolveProjectPath(projectRoot, path) {
  if (!path) return null;
  return resolve(projectRoot, path);
}

export function workflowPathInfo(filePath) {
  const info = parseWorkflowPath(filePath);
  if (!info) return null;
  return { slug: info.slug, storageRel: info.storageRel, filename: info.filename, workflowsRoot: info.root };
}

export function isWorkflowMarkdownPath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/.+\.md$/.test(normalized);
}

// po-answers.md is the cumulative product-owner Q/A log and steer.md is the
// user-owned standing-steering file: both are frontmatter-less prose that live
// beside a workflow's artifacts. Neither has an sdlc/v1 schema type, so every
// enforcement point must exempt them — the pre-write filename + frontmatter gates
// AND the post-write schema verifier. Centralised here so the carve-out can't
// drift between the two hooks (that exact drift shipped a broken post-write check
// in 9.34.1). steer.md (the standing steering) added in 9.120.0.
// commentary.md is the yolo run commentary, appended by
// scripts/yolo-watch.mjs note: prose, newest last, no frontmatter.
export function isProseLogPath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/(?:po-answers|steer|commentary)\.md$/.test(normalized);
}

// probe-evidence/ holds raw runtime evidence captured by /wf probe (command
// output, logs, parsed device state) under
// .ai/workflows/<slug>/probe-evidence/<descriptor>/. Evidence files are
// free-form (no NN- filename convention, no frontmatter, any extension), so
// both write hooks must exempt the subtree — otherwise textual evidence gets
// smuggled through .txt to dodge the .md contract (seen in the 2026-07-18
// handoff/ship audit). Centralised here like isProseLogPath so the carve-out
// can't drift between hooks. Added in 9.138.0.
export function isProbeEvidencePath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/probe-evidence\//.test(normalized);
}

// Evidence folders directly under a workflow directory. probe-evidence/ holds
// /wf probe runtime evidence; verify-evidence/<slice>/checks.md holds the raw
// verify check output. Files there are free-form: no
// NN- name, no frontmatter, no schema check, no sibling check, not a page, and
// not counted by the workflow stale check.
export const EVIDENCE_DIRS = Object.freeze(['probe-evidence', 'verify-evidence']);

export function isEvidencePath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/(?:probe-evidence|verify-evidence)\//.test(normalized);
}

// A brainstorm's sources: research
// notes in research/ and copied references in references/. Free-form like the
// evidence folders: no NN- name, no sdlc/v1 type, no schema check, no page, and
// not counted by the stale check.
export const SOURCE_DIRS = Object.freeze(['research', 'references']);

export function isBrainstormSourcePath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/(?:research|references)\//.test(normalized);
}

// A list: work/<packet-slug>.md packets (type packet) and
// work/index.md (type list), written by campaign.mjs write. Both carry a schema
// type but no NN- name. work/changes.md, work/migration.md (prose) and anything in a
// subfolder of work/ (work/archive/) are free-form.
export const WORK_DIR = 'work';

export function isWorkSetPath(filePath) {
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/work\//.test(normalizePathForMatch(filePath));
}

export function isPacketPath(filePath) {
  const m = normalizePathForMatch(filePath).match(/(?:^|\/)\.ai\/workflows\/[^/]+\/work\/([^/]+\.md)$/);
  return Boolean(m) && !['index.md', 'changes.md', 'migration.md'].includes(m[1]);
}

export function isWorkSetFreeFormPath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/work\/(?:changes\.md$|migration\.md$|[^/]+\/)/.test(normalized);
}

// history/ holds snapshots: copies of stage artifacts, and the documents a
// write-now packet changed, copied before the change. A snapshot is a copy,
// so the write hooks do not hold it to the NN- name or the frontmatter rules.
export function isHistorySnapshotPath(filePath) {
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/history\//.test(normalizePathForMatch(filePath));
}

/**
 * The design boards folder of a workflow (`.ai/workflows/<slug>/design/`): board
 * HTML and PNG files, the boards.json manifest, sources, sketches and captures
 * Free-form like design-notes/: no filename rule,
 * no schema check, and no page render.
 */
export function isDesignBoardsPath(filePath) {
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/design\//.test(normalizePathForMatch(filePath));
}

/** A workflow file that the write hooks never schema-check. */
export function isFreeFormWorkflowPath(filePath) {
  return isEvidencePath(filePath) || isBrainstormSourcePath(filePath) || isWorkSetFreeFormPath(filePath) || isHistorySnapshotPath(filePath) || isDesignBoardsPath(filePath);
}

export function isProjectContextMarkdownPath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return (
    /(?:^|\/)(PRODUCT|DESIGN)\.md$/.test(normalized) ||
    /(?:^|\/)\.ai\/ship-plan\.md$/.test(normalized) ||
    // Project-root observability artifacts: .ai/observability.md (type:
    // observability-plan) and .ai/observability-build.md (type:
    // observability-build), authored/realized by /wf project observability. The optional
    // -build keeps .ai/observability-audit.md OUT — that ledger is kind-keyed
    // (kind: observability-audit, no sdlc/v1 type) and must not be schema-gated.
    // Added in v9.132.0.
    /(?:^|\/)\.ai\/observability(?:-build)?\.md$/.test(normalized) ||
    // The design record (design/record.md): .ai/design/current.md (type:
    // design-current) and .ai/design/direction.md (type: design-direction).
    /(?:^|\/)\.ai\/design\/(?:current|direction)\.md$/.test(normalized)
  );
}

// The ship-plan audit ledger (.ai/ship-plan-audit.md) is kind-keyed (kind:
// ship-plan-audit, no sdlc/v1 type), so it is NOT a schema-gated managed
// artifact. It has its own write-time gate in post-write-verify
// (enforceShipPlanAuditTriage): a ledger may not be finalized while an open
// BLOCKER/HIGH finding has no triage decision (ship-plan/audit.md Step 5).
export function isShipPlanAuditPath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return /(?:^|\/)\.ai\/ship-plan-audit\.md$/.test(normalized);
}

// A brainstorm's agent board (brainstorm-board.json, or brainstorm-board-<descriptor>.json
// beside a compressed brainstorm slice) is JSON, not a frontmatter artifact. It has its own
// write-time validation in post-write-verify (validateBrainstormBoards). An ideate run's
// work board (ideate-work.json) has the same shape, so the same validation runs on it.
export function isBrainstormBoardPath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/(?:brainstorm-board(?:-[a-z0-9-]+)?|ideate-work)\.json$/.test(normalized);
}

// A prototype's proof ledger (prototype-ledger.json) is JSON, not a frontmatter artifact.
// post-write-verify validates it on every write (validatePrototypeLedgers).
export function isPrototypeLedgerPath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return /(?:^|\/)\.ai\/workflows\/[^/]+\/prototype-ledger\.json$/.test(normalized);
}

export function isDocsIndexMarkdownPath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return /(?:^|\/)\.ai\/docs\/[^/]+\/08b-docs-index\.md$/.test(normalized);
}

export function projectContextPathInfo(filePath) {
  const normalized = normalizePathForMatch(filePath);
  if (/(?:^|\/)PRODUCT\.md$/.test(normalized)) {
    return { filename: 'PRODUCT.md', expectedType: 'project-context' };
  }
  if (/(?:^|\/)DESIGN\.md$/.test(normalized)) {
    return { filename: 'DESIGN.md', expectedType: 'project-context' };
  }
  if (/(?:^|\/)\.ai\/ship-plan\.md$/.test(normalized)) {
    return { filename: 'ship-plan.md', expectedType: 'ship-plan' };
  }
  if (/(?:^|\/)\.ai\/observability\.md$/.test(normalized)) {
    return { filename: 'observability.md', expectedType: 'observability-plan' };
  }
  if (/(?:^|\/)\.ai\/observability-build\.md$/.test(normalized)) {
    return { filename: 'observability-build.md', expectedType: 'observability-build' };
  }
  if (/(?:^|\/)\.ai\/design\/current\.md$/.test(normalized)) {
    return { filename: 'current.md', expectedType: 'design-current' };
  }
  if (/(?:^|\/)\.ai\/design\/direction\.md$/.test(normalized)) {
    return { filename: 'direction.md', expectedType: 'design-direction' };
  }
  return null;
}

export function isManagedArtifactMarkdownPath(filePath) {
  const normalized = normalizePathForMatch(filePath);
  return (
    /(?:^|\/)\.ai\/workflows\/[^/]+\/.+\.md$/.test(normalized) ||
    /(?:^|\/)\.ai\/simplify\/.+\.md$/.test(normalized) ||
    /(?:^|\/)\.ai\/profiles\/.+\/.+\.md$/.test(normalized) ||
    /(?:^|\/)\.ai\/docs\/[^/]+\/.+\.md$/.test(normalized) ||
    // Solutions corpus: category files only (type: solution). The category
    // subdir requirement keeps the frontmatter-less .ai/solutions/INDEX.md
    // exempt, same as the workflows registry INDEX.md.
    /(?:^|\/)\.ai\/solutions\/[^/]+\/.+\.md$/.test(normalized) ||
    isProjectContextMarkdownPath(normalized)
  );
}

export function isInsideWorkflowArtifacts(filePath) {
  return /(?:^|\/)\.ai\/workflows\//.test(normalizePathForMatch(filePath));
}

export function hasFrontmatterFence(content) {
  // A leading BOM is skipped, as the frontmatter parser skips it.
  return /^---\r?\n/.test(String(content ?? '').replace(/^﻿/, ''));
}

export function formatList(items) {
  return items.map((item, index) => `  ${index + 1}. ${item}`).join('\n');
}

export async function gitAdd(projectRoot, filePath) {
  try {
    await execFileAsync('git', ['-C', projectRoot, 'add', filePath], {
      windowsHide: true,
      timeout: 5000,
    });
    return true;
  } catch {
    return false;
  }
}

export async function readTextIfExists(filePath) {
  if (!existsSync(filePath)) return null;
  try {
    return await readFile(filePath, 'utf-8');
  } catch {
    return null;
  }
}

export async function appendLine(filePath, line) {
  await mkdir(dirname(filePath), { recursive: true });
  await appendFile(filePath, `${line}\n`, 'utf-8');
}

export function hookLogPath(projectRoot, filename) {
  return join(projectRoot, '.ai', '_view', filename);
}
