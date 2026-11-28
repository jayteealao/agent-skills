#!/usr/bin/env node
// The words that an agent loads to run each stage: SKILL.md, the contracts that the Role section
// of SKILL.md names, the stage reference, and each procedure row of its `## Requires` table with
// `always` in the When column (only the named sections when the row names some). The default
// intake mode is counted as a stage of its own, since an intake loads it. Not a test.
//
//   node tests/evals/wf-load.mjs [--json]
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

import { PLUGIN_ROOT, loadRegistry } from '../../lib/registry.mjs';
import { parseRequires } from '../../lib/requires-tables.mjs';

const SKILL_DIR = join(PLUGIN_ROOT, 'skills', 'wf');
const REF = join(SKILL_DIR, 'reference');
const words = (s) => (s.match(/\S+/g) ?? []).length;
const read = (rel) => readFileSync(join(REF, rel), 'utf8').replace(/\r\n/g, '\n');
// About 1.35 tokens for each word of this prose.
const tokens = (w) => Math.round(w * 1.35);

/** The words of the named sections of a file: each from its heading to the next heading of its level or above. */
function sectionWords(rel, names) {
  const lines = read(rel).split('\n');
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

/** The contracts that the Role section of SKILL.md names: each `reference/_*.md` link before the next heading. */
function contracts() {
  const skill = readFileSync(join(SKILL_DIR, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  const at = skill.indexOf('\n# Role\n');
  const end = skill.indexOf('\n# ', at + 1);
  const role = skill.slice(at, end < 0 ? skill.length : end);
  return { skill, files: [...new Set([...role.matchAll(/\]\(reference\/(_[^)#\s]+\.md)\)/g)].map((m) => m[1]))] };
}

/** The always procedure rows of a stage reference, as `{ file, sections, words }`. */
function alwaysRows(rel) {
  const { rows } = parseRequires(read(rel));
  const out = [];
  for (const row of rows ?? []) {
    if (row.kind !== 'procedure' || row.when !== 'always' || !row.file) continue;
    const file = posix.normalize(row.input.replace(/`/g, ''));
    if (!existsSync(join(REF, file))) { out.push({ file, sections: row.sections, words: 0, missing: ['the file'] }); continue; }
    if (row.sections.length) {
      const { total, missing } = sectionWords(file, row.sections);
      out.push({ file, sections: row.sections, words: total, missing });
    } else out.push({ file, sections: [], words: words(read(file)), missing: [] });
  }
  return out;
}

const { skill, files } = contracts();
const base = words(skill) + files.reduce((sum, f) => sum + words(read(f)), 0);
const stages = loadRegistry().keys.filter((k) => k.stage).map((k) => [k.name, k.reference.replace(/^reference\//, '')]);
const intakeAt = stages.findIndex(([name]) => name === 'intake');
if (intakeAt >= 0 && existsSync(join(REF, 'intake', 'default.md'))) stages.splice(intakeAt + 1, 0, ['intake default', 'intake/default.md']);

const rows = stages.map(([name, rel]) => {
  const ref = words(read(rel));
  const always = alwaysRows(rel);
  const req = always.reduce((sum, r) => sum + r.words, 0);
  const total = base + ref + req;
  return { stage: name, reference: rel, base, ref, requires: req, rows: always.length, total, tokens: tokens(total), missing: always.filter((r) => r.missing.length).map((r) => `${r.file}: ${r.missing.join(', ')}`) };
});

if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify({ contracts: files, base, rows }, null, 2)}\n`);
else {
  console.log(`base: SKILL.md + ${files.length} contracts (${files.join(', ')}) = ${base} words`);
  const head = ['stage', 'reference', 'requires always (rows)', 'total words', '~tokens'];
  const lines = rows.map((r) => [r.stage, String(r.ref), `${r.requires} (${r.rows})`, String(r.total), String(r.tokens)]);
  const width = head.map((h, i) => Math.max(h.length, ...lines.map((l) => l[i].length)));
  const fmt = (cells) => cells.map((c, i) => (i ? c.padStart(width[i]) : c.padEnd(width[i]))).join('  ');
  console.log(fmt(head));
  for (const l of lines) console.log(fmt(l));
  for (const r of rows) for (const m of r.missing) console.error(`missing section: ${r.stage} ${m}`);
}
