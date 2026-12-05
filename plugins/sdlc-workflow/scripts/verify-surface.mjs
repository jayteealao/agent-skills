#!/usr/bin/env node
// scripts/verify-surface.mjs — the surface freeze.
//
// `docs/internal/surface-policy.json` pins seven counts of the /wf surface. This
// gate counts each from the tree and fails when a count exceeds its pin:
//
//   keys              the keys of skills/wf/keys.json
//   intakeModes       the intake modes of skills/wf/keys.json
//   studyModes        the study modes of skills/wf/keys.json
//   reviewRubrics     skills/wf/reference/review/<rubric>.md (no underscore files)
//   aggregates        rows of the "| Aggregate | Rubrics |" table in review/_ad-hoc.md
//   artifactStems     distinct artifact names of the keys and intake modes in
//                     skills/wf/keys.json
//   frontmatterTypes  distinct `type` values the schema's oneOf branches accept
//
// Raising a pin is a one-line change to surface-policy.json in the same pull
// request as the new key, mode, rubric, aggregate, or artifact — a change a
// reviewer sees. docs/internal/SURFACE-POLICY.md states what earns that change.
//
// Usage:
//   node scripts/verify-surface.mjs            # gate (exit 1 on any count over its pin)
//   node scripts/verify-surface.mjs --json     # { counts, policy, failures, slack }
//   node scripts/verify-surface.mjs --root <dir>

import { isMainModule } from '../lib/proc.mjs';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PLUGIN_ROOT, loadRegistry } from '../lib/registry.mjs';

export const POLICY_REL = join('docs', 'internal', 'surface-policy.json');
export const POLICY_PATH = join(PLUGIN_ROOT, POLICY_REL);
export const DIMENSIONS = ['keys', 'intakeModes', 'studyModes', 'reviewRubrics', 'aggregates', 'artifactStems', 'frontmatterTypes'];

const read = (root, ...p) => readFileSync(join(root, ...p), 'utf-8');

/** Rows of every markdown table whose header row starts with `| <first> |`. */
export function tableRows(text, first) {
  const rows = [];
  let inTable = false;
  for (const line of text.split(/\r?\n/)) {
    if (new RegExp(`^\\| ${first} \\|`).test(line)) { inTable = true; continue; }
    if (!inTable) continue;
    if (/^\|[-| ]+\|$/.test(line)) continue; // the separator row
    if (!line.startsWith('|')) { inTable = false; continue; }
    rows.push(line);
  }
  return rows;
}

/** The key names of the registry. */
export function countKeys(root = PLUGIN_ROOT) {
  return loadRegistry(root).keys.map((k) => k.name);
}

/** The intake modes of the registry. */
export function countIntakeModes(root = PLUGIN_ROOT) {
  return (loadRegistry(root).keys.find((k) => k.name === 'intake')?.modes ?? []).map((m) => m.name);
}

/** The study modes of the registry. */
export function countStudyModes(root = PLUGIN_ROOT) {
  return (loadRegistry(root).keys.find((k) => k.name === 'study')?.modes ?? []).map((m) => m.name);
}

/** Rubric files under review/ (underscore files are shared procedure, not rubrics). */
export function countReviewRubrics(root = PLUGIN_ROOT) {
  return readdirSync(join(root, 'skills', 'wf', 'reference', 'review'))
    .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
    .map((f) => f.slice(0, -3))
    .sort();
}

/** Aggregate keys of the review/_ad-hoc.md aggregate table. */
export function countAggregates(root = PLUGIN_ROOT) {
  const rows = tableRows(read(root, 'skills', 'wf', 'reference', 'review', '_ad-hoc.md'), 'Aggregate');
  return rows.map((r) => /^\| `([a-z-]+)`/.exec(r)?.[1]).filter(Boolean);
}

/** Distinct artifact names of the registry's keys and intake modes. */
export function countArtifactStems(root = PLUGIN_ROOT) {
  const set = new Set();
  for (const k of loadRegistry(root).keys) {
    for (const a of k.artifacts ?? []) set.add(a);
    for (const m of k.modes ?? []) for (const a of m.artifacts ?? []) set.add(a);
  }
  return [...set].sort();
}

/** Distinct `type` values the frontmatter schema's oneOf branches accept. */
export function countFrontmatterTypes(root = PLUGIN_ROOT) {
  const schema = JSON.parse(read(root, 'schemas', 'frontmatter.schema.json'));
  const branches = (schema.allOf ?? []).flatMap((a) => a.oneOf ?? []);
  const types = new Set();
  for (const b of branches) {
    const name = b.$ref?.split('/').pop();
    const t = schema.$defs?.[name]?.properties?.type;
    if (t?.const) types.add(t.const);
    for (const e of t?.enum ?? []) types.add(e);
  }
  return [...types].sort();
}

/** Every dimension's members (arrays), so a failure can name what grew. */
export function surfaceMembers(root = PLUGIN_ROOT) {
  return {
    keys: countKeys(root),
    intakeModes: countIntakeModes(root),
    studyModes: countStudyModes(root),
    reviewRubrics: countReviewRubrics(root),
    aggregates: countAggregates(root),
    artifactStems: countArtifactStems(root),
    frontmatterTypes: countFrontmatterTypes(root),
  };
}

export function countSurface(root = PLUGIN_ROOT) {
  const members = surfaceMembers(root);
  return Object.fromEntries(DIMENSIONS.map((d) => [d, members[d].length]));
}

export function readPolicy(path = POLICY_PATH) {
  if (!existsSync(path)) throw new Error(`surface policy missing: ${path}`);
  const policy = JSON.parse(readFileSync(path, 'utf-8'));
  for (const d of DIMENSIONS) {
    if (!Number.isInteger(policy[d])) throw new Error(`surface policy: "${d}" must be an integer`);
  }
  return policy;
}

/**
 * Compare counts with the policy. A count over its pin is a failure. A count
 * under its pin is slack (reported, never a failure): the pin is a ceiling.
 */
export function checkSurface(counts, policy) {
  const failures = [];
  const slack = [];
  for (const d of DIMENSIONS) {
    if (counts[d] > policy[d]) failures.push(`${d}: ${counts[d]} exceeds the pin of ${policy[d]} — raise surface-policy.json in the same pull request, with the earn rule in SURFACE-POLICY.md met`);
    else if (counts[d] < policy[d]) slack.push(`${d}: ${counts[d]} of ${policy[d]}`);
  }
  return { failures, slack };
}

function arg(name) {
  const i = process.argv.indexOf(name);
  return i === -1 ? null : (process.argv[i + 1] ?? true);
}

function main() {
  const root = arg('--root') ? resolve(String(arg('--root'))) : PLUGIN_ROOT;
  const policy = readPolicy(join(root, POLICY_REL));
  const counts = countSurface(root);
  const { failures, slack } = checkSurface(counts, policy);
  if (arg('--json')) {
    process.stdout.write(`${JSON.stringify({ counts, policy, failures, slack }, null, 2)}\n`);
    process.exit(failures.length ? 1 : 0);
  }
  for (const f of failures) console.error(`[surface] FAIL ${f}`);
  for (const s of slack) console.log(`[surface] slack ${s}`);
  if (failures.length) {
    console.error(`[surface] ${failures.length} count(s) over the pin.`);
    process.exit(1);
  }
  console.log(`[surface] OK — ${DIMENSIONS.map((d) => `${d} ${counts[d]}/${policy[d]}`).join(', ')}`);
}

const isMain = isMainModule(import.meta.url);
if (isMain) main();
