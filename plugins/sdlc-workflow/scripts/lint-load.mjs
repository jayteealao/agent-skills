#!/usr/bin/env node
// scripts/lint-load.mjs — the words that an agent loads for each /wf call, held to a budget.
//
// The load of a call: SKILL.md, the contracts that the dispatch names for it (lib/contracts.mjs:
// for the host contract only "Every host" and the section of Claude Code), its reference, and
// each procedure row of the `## Requires` table of that reference with `always` in the When
// column (only the named sections when the row names some). An intake is counted on its default
// branch (intake.md and intake/default.md), a ship with its PR phase (ship.md and handoff.md),
// and the yolo driver on yolo.md.
//
// The budget is scripts/load-budget.json:
//   targets      the most words of a row; over it is an error
//   ceilings     each other row: the words measured when it was set, plus 10%; over it is an error
//   alwaysRows   the always procedure rows of a row; one more is an error until the budget names it
//                with its reason (`reasons`)
//
//   node scripts/lint-load.mjs [--json] [--table]   exit 1 over the budget
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import { REFERENCE_ROOT, contractsFor } from '../lib/contracts.mjs';
import { isMainModule } from '../lib/proc.mjs';
import { PLUGIN_ROOT, loadRegistry } from '../lib/registry.mjs';
import { parseRequires } from '../lib/requires-tables.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
export const BUDGET_PATH = join(HERE, 'load-budget.json');
const SKILL = join(PLUGIN_ROOT, 'skills', 'wf', 'SKILL.md');

export const words = (s) => (s.match(/\S+/g) ?? []).length;
const tokens = (w) => Math.round(w * 1.35);

function readRef(rel, root) {
  const abs = join(root, rel);
  return existsSync(abs) ? readFileSync(abs, 'utf8').replace(/\r\n/g, '\n') : null;
}

/** The words of the named sections of a text: each from its heading to the next heading of its level or above. */
export function sectionWords(text, names) {
  const lines = text.split('\n');
  let total = 0;
  const missing = [];
  for (const name of names) {
    const at = lines.findIndex((l) => /^#+ /.test(l) && l.replace(/^#+ /, '').trim().toLowerCase().startsWith(name.toLowerCase()));
    if (at < 0) { missing.push(name); continue; }
    const level = /^#+/.exec(lines[at])[0].length;
    let end = at + 1;
    while (end < lines.length && !(/^#+ /.test(lines[end]) && /^#+/.exec(lines[end])[0].length <= level)) end += 1;
    total += words(lines.slice(at, end).join('\n'));
  }
  return { total, missing };
}

/** The rows that the budget holds: `[name, key, references]`. */
export function loadRows(reg = loadRegistry(PLUGIN_ROOT)) {
  const rows = [['base', null, []]];
  for (const k of reg.keys.filter((x) => x.stage)) {
    const ref = k.reference.replace(/^reference\//, '');
    if (k.name === 'intake') rows.push(['intake', 'intake', [ref, 'intake/default.md']]);
    else if (k.name === 'ship') rows.push(['ship + handoff', 'ship', [ref, 'handoff.md']]);
    else rows.push([k.name, k.name, [ref]]);
  }
  rows.push(['yolo driver', 'yolo', ['yolo.md']]);
  return rows;
}

/** The load of one call: `{ words, parts: [{ file, words }], alwaysRows, missing }`. */
export function measureCall(key, references, { root = REFERENCE_ROOT, skill = SKILL, host = 'claude', contracts = contractsFor } = {}) {
  const parts = [{ file: 'SKILL.md', words: words(readFileSync(skill, 'utf8')) }];
  const seen = new Set();
  const missing = [];
  const add = (file, sections) => {
    const id = `${file}#${sections.join(';')}`;
    if (seen.has(id) || seen.has(`${file}#`)) return;
    seen.add(id);
    const text = readRef(file, root);
    if (text == null) { missing.push(`${file}: the file`); return; }
    if (!sections.length) { parts.push({ file, words: words(text) }); return; }
    const s = sectionWords(text, sections);
    for (const m of s.missing) missing.push(`${file}: ${m}`);
    parts.push({ file, sections, words: s.total });
  };
  for (const c of contracts({ key, references, host })) add(c.file, c.sections);
  let alwaysRows = 0;
  for (const ref of references) {
    add(ref, []);
    const text = readRef(ref, root) ?? '';
    const { rows } = parseRequires(text);
    for (const row of rows ?? []) {
      if (row.kind !== 'procedure' || row.when !== 'always' || !row.file) continue;
      alwaysRows += 1;
      add(posix.normalize(row.input), row.sections);
    }
  }
  return { words: parts.reduce((s, p) => s + p.words, 0), parts, alwaysRows, missing };
}

export function measureAll(opts = {}) {
  return loadRows(opts.reg).map(([name, key, refs]) => ({ name, references: refs, ...measureCall(key, refs, opts) }));
}

/** The errors of a measure against a budget. */
export function budgetErrors(measured, budget) {
  const errors = [];
  for (const r of measured) {
    const target = budget.targets?.[r.name];
    const ceiling = budget.ceilings?.[r.name];
    if (target != null && r.words > target) errors.push(`${r.name}: ${r.words} words, over its target of ${target}`);
    else if (target == null && ceiling != null && r.words > ceiling) errors.push(`${r.name}: ${r.words} words, over its ceiling of ${ceiling} (the measure when the budget was set, plus 10%)`);
    else if (target == null && ceiling == null) errors.push(`${r.name}: no target and no ceiling in scripts/load-budget.json`);
    const rows = budget.alwaysRows?.[r.name];
    if (rows != null && r.alwaysRows > rows) errors.push(`${r.name}: ${r.alwaysRows} always rows in its ## Requires tables, ${rows} in the budget; name the new row with its reason in scripts/load-budget.json`);
    for (const m of r.missing) errors.push(`${r.name}: missing ${m}`);
  }
  return errors;
}

export function loadTable(measured, budget = {}) {
  const head = ['load', 'words', '~tokens', 'budget', 'always rows'];
  const lines = measured.map((r) => [r.name, String(r.words), String(tokens(r.words)), String(budget.targets?.[r.name] ?? (budget.ceilings?.[r.name] != null ? `${budget.ceilings[r.name]} (ceiling)` : '-')), String(r.alwaysRows)]);
  const width = head.map((h, i) => Math.max(h.length, ...lines.map((l) => l[i].length)));
  const fmt = (cells) => cells.map((c, i) => (i ? c.padStart(width[i]) : c.padEnd(width[i]))).join('  ');
  return [fmt(head), ...lines.map(fmt)].join('\n');
}

export function readBudget(path = BUDGET_PATH) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

if (isMainModule(import.meta.url)) {
  const measured = measureAll();
  const budget = readBudget();
  const errors = budgetErrors(measured, budget);
  if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify({ measured, errors }, null, 2)}\n`);
  else {
    console.log(loadTable(measured, budget));
    for (const e of errors) console.error(`[load] ${e}`);
    if (!errors.length) console.log('[load] OK — every load is within its budget');
  }
  process.exit(errors.length ? 1 : 0);
}

