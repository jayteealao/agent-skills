#!/usr/bin/env node
// scripts/lint-drift.mjs — finds text that disagrees with the file or the code it names.
//
//   forms     every `/wf …` or `$wf …` form in the prose and the code strings fits a form of
//             skills/wf/keys.json; a command word that is not a key (a sub-key or a mode
//             typed as a key, or a near miss of a key) is an error
//   links     every relative markdown link names a file that exists, and its #anchor a
//             heading of that file; every "<file>.md Step N" pointer names a heading of that file
//   pointers  every `"Heading" of [file.md](…)`, `[file.md](…) → Heading` and `file.md L<n>` names a
//             heading, a bold lead or a table row of that file
//   paths     every `<skill-dir>/…` and `${referenceRoot}/…` path names a file that exists
//   ops       every wf.mjs operation that the prose and the drivers name is an operation of wf.mjs
//   escalate  every escalate route of a change-mode intake card carries `from <slug>`
//   letters   lettered sections read by letter (an init decision and its contract block) agree
//   config    every backticked dotted setting whose first part is a setting of
//             schemas/sdlc-config.schema.json resolves in the schema; a retired setting is an error
//   fields    every frontmatter field that the code reads by name (`fm['current-stage']`)
//             is a property of schemas/frontmatter.schema.json, the contract every writer follows
//   hosts     every gap of the registry names its reason (lib/registry.mjs checks the shape)
//   generated every file that npm run generate writes matches the registry
//   cards     every stage reference has a ## Card section, which the brief of the stage reads
//   public    the comments of the drivers, lib, scripts and hooks, and the comments, test titles
//             and file names of the tests, name no internal plan or review id (AGENTS.md "Public text")
//   wfdir     the cards and the drivers name the folder of a workflow `<wf-dir>/`, never
//             `.ai/workflows/<slug>/` (only _records.md defines the local folder)
//   records   every record name (`NN-<name>.md`) that the prose names has a place on disk
//             (lib/records.mjs locate), so a name with no mapping is caught
//   reads     no card or driver tells an agent to read a store that grows with a run
//             (decisions.yaml, findings.yaml, talk.jsonl, ...) whole; it names the wf read
//   named     every operation of the registry is named in a reference, the skill or a driver, or
//             is marked internal with its reason (lib/ops/named.mjs)
//   drivers   each driver script that is built from modules (scripts/build-drivers.mjs) is the
//             build of its modules, and the build has no impure import
//   copies    each function and constant that a driver that is not built from modules copies
//             from lib/ has the same body or value as the lib export
//   load      the words that each /wf call loads stay within scripts/load-budget.json
//             (scripts/lint-load.mjs measures them)
//   holds     every `decide hold` command that a card, a driver or a script writes names the class
//             of its question: `--class intent` (always asked) or `--class default:<key>`
//   calls     no tool call of a card or a driver has a placeholder that a word split cut
//   climbs    no card or driver names <pluginRoot> or climbs out of the reference folder
//             (`"as": "<your"`): the placeholder is one word of the call
//   imports   every relative static import of lib, scripts, mcp, hooks and the drivers names a
//             file that git tracks
//   proofs    every setting whose default the release changes has a row in docs/proofs.md that
//             names its proof
//
//   node scripts/lint-drift.mjs [--json]     exit 1 when it finds any drift
import { isMainModule } from '../lib/proc.mjs';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { RETIRED_CONFIG_KEYS } from '../lib/config.mjs';
import { locate } from '../lib/records.mjs';
import { parseForm } from '../lib/dispatch.mjs';
import { cardOf } from '../lib/brief.mjs';
import { PLUGIN_ROOT, loadRegistry, registryErrors, reservedWords } from '../lib/registry.mjs';
import { allOps } from '../lib/ops/forms.mjs';
import { namingProblems } from '../lib/ops/named.mjs';
import { questionTextsIn, scanQuestion } from '../lib/question-lint.mjs';
import { STANDING_KEYS } from '../lib/standing.mjs';
import { generate } from './generate.mjs';
import { DRIVER_BUILDS, buildDrivers } from './build-drivers.mjs';
import { BUDGET_PATH, budgetErrors, measureAll, readBudget } from './lint-load.mjs';

const toPosix = (p) => p.split(sep).join('/');
const PROSE_DIRS = ['skills', 'reference'];
const PROSE_FILES = ['README.md'];
const CODE_DIRS = ['hooks', 'lib', 'scripts', 'skills'];
const SKIP_DIRS = new Set(['node_modules', 'dist', 'archived', '.git', 'fixtures']);

function walk(root, dir, exts, out = []) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return out;
  for (const e of readdirSync(abs, { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(root, rel, exts, out); }
    else if (exts.some((x) => e.name.endsWith(x))) out.push(rel);
  }
  return out;
}

export function proseFiles(root = PLUGIN_ROOT) {
  return [...PROSE_FILES.filter((f) => existsSync(join(root, f))), ...PROSE_DIRS.flatMap((d) => walk(root, d, ['.md']))].sort();
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

// ---------------------------------------------------------------- forms

function levenshtein(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j += 1) d[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}

/** A token of a written form fits an atom of a registry form, without a disk. */
function tokenFits(atom, t, modes) {
  if (/<[^>]+>/.test(t) || t.includes('|') || /^(\.\.\.|…)$/.test(t)) return true;
  if (atom.text) return true;
  if (atom.word) return t === atom.word;
  if (atom.pr) return /^pr#(\d+|N|<[^>]+>)$/.test(t);
  if (atom.slot === 'mode') return modes.has(t);
  if (['slug', 'slice', 'branch'].includes(atom.slot)) return /^[a-z0-9][a-z0-9._/-]*$/.test(t);
  return true;
}

function fitsSyntax(items, tokens, i, modes) {
  if (!items.length) return i === tokens.length;
  const [head, ...rest] = items;
  if (head.group) return fitsSyntax([...head.group, ...rest], tokens, i, modes) || fitsSyntax(rest, tokens, i, modes);
  if (i >= tokens.length) return false;
  return head.alts.some((a) => (a.text
    ? Array.from({ length: tokens.length - i }, (_, n) => i + n + 1).some((j) => fitsSyntax(rest, tokens, j, modes))
    : tokenFits(a, tokens[i], modes) && fitsSyntax(rest, tokens, i + 1, modes)));
}

/**
 * Check one written form. Returns null when it fits, or the reason. With `keyOnly`, only the
 * command word is checked: a code string carries prose after the form.
 */
export function checkForm(reg, form, { keyOnly = false } = {}) {
  const tokens = form.replace(/\[[^\]]*\]/g, ' ').trim().split(/\s+/).filter((t) => t && t !== '…' && t !== '...');
  if (!tokens.length) return null;
  const [word, ...rest] = tokens;
  if (/<[^>]+>/.test(word)) return null;
  const key = reg.keys.find((k) => k.name === word);
  if (!key) {
    const reserved = reservedWords(reg);
    if (reserved.has(word)) return `\`${word}\` is not a key`;
    const near = reg.keys.find((k) => levenshtein(k.name, word) <= 1 && word.length > 3);
    return near ? `\`${word}\` is not a key (near \`${near.name}\`)` : null;
  }
  if (keyOnly) return null;
  const modes = new Set((reg.keys.find((k) => k.name === 'intake')?.modes ?? []).map((m) => m.name));
  if (!rest.length && key.subkeys?.length && key.needs === 'sub-key') return null;
  // A sub-key on its own names the sub-key.
  if (rest.length === 1 && key.subkeys?.some((s) => s.name === rest[0])) return null;
  if (key.modes?.length && modes.has(rest[0])) return null;
  const forms = key.args.map(parseForm);
  if (!rest.length && forms.every((f) => !fitsSyntax(f, [], 0, modes))) return null; // a bare key names the key
  if (forms.some((f) => fitsSyntax(f, rest, 0, modes))) return null;
  return `\`/wf ${tokens.join(' ')}\` fits no form of \`${key.name}\``;
}

const FORM_RE = /(?:^|[\s`"'(])(?:\/wf|\$wf|\/sdlc-workflow:wf)((?: +[^\s`"')]+)*)/g;

/** The /wf forms written in a text: inside backticks, in code lines, and in quoted strings. */
export function formsIn(text) {
  const out = [];
  for (const m of text.matchAll(/`([^`\n]*)`/g)) {
    const inner = m[1];
    const f = /^(?:\/wf|\$wf|\/sdlc-workflow:wf)(\s+.*)?$/.exec(inner.trim());
    if (f) out.push({ form: (f[1] ?? '').trim(), index: m.index });
  }
  let inFence = false;
  let offset = 0;
  for (const line of text.split('\n')) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    else if (inFence) {
      const f = /^\s*(?:\/wf|\$wf)(\s+[^#→]*?)?\s*(?:→.*|#.*)?$/.exec(line);
      if (f) out.push({ form: (f[1] ?? '').trim(), index: offset });
    }
    offset += line.length + 1;
  }
  return out;
}

function lintForms(root, reg) {
  const findings = [];
  for (const rel of proseFiles(root)) {
    const text = readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');
    for (const { form, index } of formsIn(text)) {
      const why = checkForm(reg, form);
      if (why) findings.push({ check: 'forms', file: rel, line: lineOf(text, index), message: why });
    }
  }
  for (const rel of CODE_DIRS.flatMap((d) => walk(root, d, ['.mjs', '.js', '.ts']))) {
    const text = readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');
    for (const m of text.matchAll(/(?:^|[\s'"`(])\/wf ([a-z][a-z-]*)/gm)) {
      const why = checkForm(reg, m[1], { keyOnly: true });
      if (why) findings.push({ check: 'forms', file: rel, line: lineOf(text, m.index), message: why });
    }
  }
  return findings;
}

// ---------------------------------------------------------------- links

export function headingSlugs(text) {
  const slugs = new Set();
  const seen = new Map();
  let inFence = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const m = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!m) continue;
    const base = m[1].toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    slugs.add(n ? `${base}-${n}` : base);
  }
  return slugs;
}

/**
 * A file has Step N when a heading holds `Step N`, a `Steps A–B` heading covers N, a bold
 * `**Step N` starts a line, or a numbered bold item `N. **` / `N **` starts a line.
 */
export function hasStep(text, step) {
  const s = step.replace(/\./g, '\\.');
  const end = '(?![0-9]|\\.[0-9])';
  if (new RegExp(`^#{1,6}\\s.*\\bStep ${s}${end}`, 'm').test(text)) return true;
  if (new RegExp(`^\\s*(?:-\\s+)?\\*\\*Step ${s}${end}`, 'm').test(text)) return true;
  if (new RegExp(`^\\s*${s}\\.?\\s+\\*\\*`, 'm').test(text)) return true;
  // `Step 0.3` also names item 3 of Step 0.
  const item = /^(\d+)\.(\d+)$/.exec(step);
  if (item && hasStep(text, item[1]) && new RegExp(`^\\s*${item[2]}\\.\\s`, 'm').test(text)) return true;
  const n = Number.parseFloat(step);
  for (const m of text.matchAll(/^#{1,6}\s.*\bSteps (\d+)\s*[–-]\s*(\d+)\b/gm)) {
    if (n >= Number(m[1]) && n <= Number(m[2]) + 0.999) return true;
  }
  return false;
}

function lintLinks(root) {
  const findings = [];
  const cache = new Map();
  const textOf = (rel) => {
    if (!cache.has(rel)) cache.set(rel, readFileSync(join(root, rel), 'utf8'));
    return cache.get(rel);
  };
  for (const rel of proseFiles(root)) {
    const text = textOf(rel).replace(/\r\n/g, '\n');
    const prose = text.replace(/```[\s\S]*?```/g, (b) => b.replace(/[^\n]/g, ' '));
    for (const m of prose.matchAll(/\[[^\]\n]*\]\(([^)\s]+)\)/g)) {
      const target = m[1];
      if (/^(https?:|mailto:|#$)/.test(target) || target.includes('<')) continue;
      const [path, anchor] = target.split('#');
      const file = path ? toPosix(relative(root, resolve(root, dirname(rel), path))) : rel;
      if (path && (!existsSync(join(root, file)) || file.startsWith('../../..'))) {
        findings.push({ check: 'links', file: rel, line: lineOf(text, m.index), message: `link target ${target} does not exist` });
        continue;
      }
      if (anchor && file.endsWith('.md') && statSync(join(root, file)).isFile() && !headingSlugs(textOf(file)).has(anchor.toLowerCase())) {
        findings.push({ check: 'links', file: rel, line: lineOf(text, m.index), message: `${file} has no heading #${anchor}` });
      }
    }
    for (const m of prose.matchAll(/\[?`?([A-Za-z0-9_./-]+\.md)`?\]?(?:\([^)]*\))? Step (\d+(?:\.\d+)?[a-z]?)\b/g)) {
      const name = m[1];
      const candidates = [resolve(root, dirname(rel), name), resolve(root, 'skills', 'wf', 'reference', name), resolve(root, 'skills', 'wf', name), resolve(root, 'skills', name)];
      const hit = candidates.find((c) => existsSync(c) && statSync(c).isFile());
      if (!hit) continue;
      if (!hasStep(readFileSync(hit, 'utf8'), m[2])) {
        findings.push({ check: 'links', file: rel, line: lineOf(text, m.index), message: `${name} has no Step ${m[2]}` });
      }
    }
  }
  return findings;
}

// ---------------------------------------------------------------- pointers

const normName = (s) => s.toLowerCase().replace(/[`*"“”]/g, '').replace(/\s+/g, ' ').trim().replace(/[.:]$/, '');

/**
 * The names a pointer can name in a file: its headings (also without a label such as `Step 5 — `),
 * the bold lead of a paragraph or an item, and the first cell of a table row.
 */
export function anchorNames(text) {
  const out = [];
  let inFence = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const h = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) {
      out.push(normName(h[1]));
      const label = /^[^—]{1,20} — (.+)$/.exec(h[1]);
      if (label) out.push(normName(label[1]));
      continue;
    }
    const cell = /^\|\s*([^|]+?)\s*\|/.exec(line);
    if (cell) { out.push(normName(cell[1])); continue; }
    const b = /^\s*(?:[-*]\s+|\d+\.\s+)?\*\*([^*\n]+?)\*\*/.exec(line);
    if (b) out.push(normName(b[1]));
  }
  return out;
}

/** True when a pointer names an anchor: the same words, or the anchor followed by more words of the sentence. */
export function namesAnchor(anchors, pointer) {
  const p = normName(pointer);
  return anchors.some((a) => a === p || p.startsWith(`${a} `) || a.startsWith(`${p} `) || a.startsWith(`${p}.`));
}

/**
 * A pointer into a section of another file names a section that the file has:
 * `"Heading" of [file.md](path)`, `[file.md](path) → Heading` and `` `file.md` L<n> ``.
 */
function lintPointers(root) {
  const findings = [];
  const cache = new Map();
  const anchorsOf = (abs) => {
    if (!cache.has(abs)) cache.set(abs, anchorNames(readFileSync(abs, 'utf8')));
    return cache.get(abs);
  };
  const fileOf = (rel, target) => {
    const name = target.split('#')[0];
    const candidates = [resolve(root, dirname(rel), name), resolve(root, 'skills', 'wf', 'reference', name), resolve(root, 'skills', 'wf', name)];
    return candidates.find((c) => existsSync(c) && statSync(c).isFile()) ?? null;
  };
  const LINK = String.raw`(?:\[[^\]\n]*\]\(([^)\s]+\.md)\)|\x60([A-Za-z0-9_./-]+\.md)\x60)`;
  const QUOTED = new RegExp(String.raw`"([^"\n]{2,80})" of ${LINK}`, 'g');
  const ARROW = new RegExp(String.raw`\]\(([^)\s]+\.md)\) → ([A-Z][^.,;:)\x60|\n]{1,80})`, 'g');
  const RULE = new RegExp(String.raw`${LINK} (L\d+)\b`, 'g');
  for (const rel of proseFiles(root)) {
    const text = readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');
    const prose = text.replace(/```[\s\S]*?```/g, (b) => b.replace(/[^\n]/g, ' '));
    const check = (index, target, pointer) => {
      if (target.includes('<')) return;
      const abs = fileOf(rel, target);
      if (!abs) return; // the links check names a missing file
      if (!namesAnchor(anchorsOf(abs), pointer)) {
        findings.push({ check: 'pointers', file: rel, line: lineOf(text, index), message: `${target} has no section "${pointer.trim()}"` });
      }
    };
    for (const m of prose.matchAll(QUOTED)) check(m.index, m[2] ?? m[3], m[1]);
    for (const m of prose.matchAll(ARROW)) check(m.index, m[1], m[2]);
    for (const m of prose.matchAll(RULE)) check(m.index, m[1] ?? m[2], m[3]);
  }
  return findings;
}

// ---------------------------------------------------------------- paths

/** The roots of a named path in the prose and the drivers, and the folder each names. */
const PATH_ROOTS = [
  ['<skill-dir>/', null], // the folder of the skill of the file
  ['${skillDir}/', 'skills/wf'],
  ['${referenceRoot}/', 'skills/wf/reference'],
];

/** Every named path under the skill folder (`<skill-dir>/reference/x.md`, `${referenceRoot}/x.md`) names a file that exists. */
function lintPaths(root) {
  const findings = [];
  const files = [...proseFiles(root), ...walk(root, 'skills', ['.js', '.mjs'])];
  for (const rel of files) {
    const text = readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');
    for (const [prefix, dir] of PATH_ROOTS) {
      let at = text.indexOf(prefix);
      while (at >= 0) {
        const m = /^[A-Za-z0-9_./-]+/.exec(text.slice(at + prefix.length));
        const tail = m ? m[0].replace(/\.+$/, '') : '';
        const next = text[at + prefix.length + (m ? m[0].length : 0)];
        const base = dir ?? (/^skills\/[^/]+\//.test(rel) ? rel.split('/').slice(0, 2).join('/') : 'skills/wf');
        if (tail && !tail.endsWith('/') && next !== '<' && next !== '$' && /\.[a-z]+$/.test(tail) && !existsSync(join(root, base, tail))) {
          findings.push({ check: 'paths', file: rel, line: lineOf(text, at), message: `${prefix}${tail} names no file` });
        }
        at = text.indexOf(prefix, at + 1);
      }
    }
  }
  return findings;
}

// ---------------------------------------------------------------- ops

/** Operations that the drivers call and that `wf.mjs help` does not list. */
export const UNLISTED_OPS = new Set(['worktree leftovers']);

/**
 * Every operation that the prose and the drivers name (`wf.mjs record get`, `${WF_CMD} decide add`,
 * `"op": "talk post"`) is an operation of wf.mjs or of a sibling script. A first word that is no
 * operation and no group of operations is a sentence, unless it is one letter from one.
 */
function lintOps(root) {
  const ops = new Set([...allOps().keys(), ...UNLISTED_OPS]);
  const groups = new Set([...ops].filter((k) => k.includes(' ')).map((k) => k.split(' ')[0]));
  const firsts = new Set([...ops].map((k) => k.split(' ')[0]));
  const known = (name) => ops.has(name) || [...ops].some((k) => k.startsWith(`${name} `));
  const findings = [];
  const files = [...proseFiles(root), ...walk(root, 'skills/wf/workflows', ['.js'])];
  for (const rel of files) {
    const text = readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');
    const report = (index, what) => findings.push({ check: 'ops', file: rel, line: lineOf(text, index), message: `${what} is not an operation of wf.mjs (wf.mjs help lists them)` });
    for (const m of text.matchAll(/(?:wf\.mjs|\$\{WF_CMD\}) ([a-z][a-z-]*)(?: ([a-z][a-z-]*))?/g)) {
      const [, w, next] = m;
      if (groups.has(w)) { if (next && !known(`${w} ${next}`) && !ops.has(w)) report(m.index, `\`${w} ${next}\``); continue; }
      if (ops.has(w)) continue;
      if ([...firsts].some((f) => levenshtein(f, w) === 1 && w.length > 3)) report(m.index, `\`${w}\``);
    }
    for (const m of text.matchAll(/"op": "([a-z][a-z -]*?)"/g)) if (!ops.has(m[1])) report(m.index, `the op \`${m[1]}\``);
  }
  return findings;
}

// ---------------------------------------------------------------- escalate

/**
 * A change-mode run that escalates closes its slug and starts a full intake: each escalate route
 * of a change-mode card carries `from <slug>`, so the new run reads the evidence of the closed one.
 */
function lintEscalate(root) {
  const dir = join(root, 'skills', 'wf', 'reference', 'intake');
  if (!existsSync(dir)) return [];
  const findings = [];
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.md'))) {
    const text = readFileSync(join(dir, name), 'utf8');
    if (name !== '_change-mode-tail.md' && !text.includes('_change-mode-tail.md')) continue;
    text.split(/\r?\n/).forEach((line, i) => {
      if (!/escalat/i.test(line)) return;
      for (const cmd of line.match(/`[^`]*\/wf intake [^`]*`/g) || []) {
        if (cmd.includes('<description>') && !/ from <slug>/.test(cmd)) {
          findings.push({ check: 'escalate', file: `skills/wf/reference/intake/${name}`, line: i + 1, message: `the escalate route ${cmd} does not carry \`from <slug>\`` });
        }
      }
    });
  }
  return findings;
}

// ---------------------------------------------------------------- letters

/**
 * Lettered sections that another file reads by letter: each letter of the first file is a letter
 * of the second, and the two titles of a letter share a word.
 */
export const LETTER_PAIRS = [
  { a: 'skills/wf/reference/observability/init.md', aRe: /^## Decision ([A-Z]) — (.+)$/gm, b: 'skills/wf/reference/observability/init/_artifact.md', bRe: /^# Block ([A-Z]) — (.+)$/gm },
];

function lintLetters(root) {
  const findings = [];
  const words = (s) => new Set(s.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  for (const { a, aRe, b, bRe } of LETTER_PAIRS) {
    if (!existsSync(join(root, a)) || !existsSync(join(root, b))) continue;
    const titles = (file, re) => new Map([...readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n').matchAll(re)].map((m) => [m[1], m[2]]));
    const left = titles(a, aRe);
    const right = titles(b, bRe);
    for (const [letter, title] of left) {
      const other = right.get(letter);
      if (other == null) findings.push({ check: 'letters', file: a, line: 1, message: `${letter} (${title}) has no section of the same letter in ${b}` });
      else if (![...words(title)].some((w) => words(other).has(w))) findings.push({ check: 'letters', file: a, line: 1, message: `${letter} names "${title}", but ${letter} of ${b} is "${other}"` });
    }
    for (const letter of right.keys()) if (!left.has(letter)) findings.push({ check: 'letters', file: b, line: 1, message: `${letter} has no section of the same letter in ${a}` });
  }
  return findings;
}

// ---------------------------------------------------------------- config

function lintConfig(root) {
  const schema = JSON.parse(readFileSync(join(root, 'schemas', 'sdlc-config.schema.json'), 'utf8'));
  const top = new Set(Object.keys(schema.properties ?? {}).filter((k) => !k.startsWith('$')));
  const retiredRoots = new Set(RETIRED_CONFIG_KEYS.map((k) => k.split('.')[0]));
  const resolvePath = (parts) => {
    let node = schema;
    for (const p of parts) {
      node = node?.properties?.[p] ?? (node?.additionalProperties && typeof node.additionalProperties === 'object' ? node.additionalProperties : undefined);
      if (!node) return false;
    }
    return true;
  };
  const findings = [];
  for (const rel of proseFiles(root)) {
    const text = readFileSync(join(root, rel), 'utf8').replace(/\r\n/g, '\n');
    for (const m of text.matchAll(/`([a-z][A-Za-z]*(?:\.[a-zA-Z][A-Za-z0-9]*)+)(?:\s*:\s*[^`]*)?`/g)) {
      const parts = m[1].split('.');
      if (/\.(md|mjs|js|json|ya?ml|ts|html|css|txt|sh|py)$/.test(m[1])) continue;
      const retired = RETIRED_CONFIG_KEYS.some((k) => m[1] === k || m[1].startsWith(`${k}.`));
      if (retired) findings.push({ check: 'config', file: rel, line: lineOf(text, m.index), message: `\`${m[1]}\` is a retired setting` });
      else if (top.has(parts[0]) && !resolvePath(parts)) findings.push({ check: 'config', file: rel, line: lineOf(text, m.index), message: `\`${m[1]}\` is not a setting of the config schema` });
      else if (!top.has(parts[0]) && retiredRoots.has(parts[0]) && /sdlc-config|setting|config/.test(text.slice(Math.max(0, m.index - 200), m.index + 200))) {
        findings.push({ check: 'config', file: rel, line: lineOf(text, m.index), message: `\`${m[1]}\` is a retired setting` });
      }
    }
  }
  return findings;
}

// ---------------------------------------------------------------- fields

/** The fields a writer writes: the properties of the frontmatter schema, and the keys of the templates in the references. */
function writtenFields(root) {
  const schema = JSON.parse(readFileSync(join(root, 'schemas', 'frontmatter.schema.json'), 'utf8'));
  const fields = new Set();
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.properties) for (const k of Object.keys(node.properties)) fields.add(k);
    for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v);
  };
  visit(schema);
  for (const rel of proseFiles(root)) {
    for (const block of readFileSync(join(root, rel), 'utf8').matchAll(/```[a-z]*\r?\n([\s\S]*?)```/g)) {
      for (const m of block[1].matchAll(/^\s*(?:-\s+)?([a-z][a-z0-9]*(?:-[a-z0-9]+)+):/gm)) fields.add(m[1]);
    }
  }
  return fields;
}

const FM_READ = /\b(?:fm|frontmatter|data|index|idx|meta)\??\.?\[\s*['"]([a-z][a-z0-9]*(?:-[a-z0-9]+)+)['"]\s*\]/g;

function lintFields(root) {
  const fields = writtenFields(root);
  const findings = [];
  for (const rel of ['hooks', 'lib', 'scripts'].flatMap((d) => walk(root, d, ['.mjs', '.js']))) {
    const text = readFileSync(join(root, rel), 'utf8');
    for (const m of text.matchAll(FM_READ)) {
      if (!fields.has(m[1])) findings.push({ check: 'fields', file: rel, line: lineOf(text, m.index), message: `reads frontmatter field ${m[1]}, which no schema type or reference template writes` });
    }
  }
  return findings;
}

// ---------------------------------------------------------------- main

// ---------------------------------------------------------------- cards

/** Every stage key of the registry has a `## Card` section in its reference: the brief reads it. */
export function lintCards(root, reg) {
  const out = [];
  for (const k of reg.keys.filter((x) => x.stage)) {
    const file = `skills/wf/${k.reference}`;
    const text = existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : null;
    if (text == null) continue; // the links check names a missing reference
    if (cardOf(dirname(join(root, file)), k.name) == null) out.push({ check: 'cards', file, line: 1, message: `the stage ${k.name} has no ## Card section` });
  }
  return out;
}

// ---------------------------------------------------------------- public

/**
 * The ids of internal plans and reviews: the name of a plan or a review, a section mark, a part,
 * a wave, a lettered item, and a letter-number item id. An acceptance criterion id (AC and a
 * number), a heading tag, an ECMAScript edition, the V8 engine and the MP4 format are product words, not ids.
 */
export const PLAN_ID_RE = new RegExp([
  String.raw`\b[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)*-(?:PLAN|AUDIT|REVIEW|FINDINGS|CONSENT|HARDENING|LIFECYCLE|INTEROP|SEMANTIC|FIDELITY|REMEDIATION)\b`,
  String.raw`\bWIDE-VIEW\b`,
  String.raw`§\s?\d+(?:\.\d+)*`,
  String.raw`\bPart [A-Z]\b`,
  String.raw`\bwaves? [A-Z]\d*\b`,
  String.raw`\b(?!AC-)[A-Z]{1,2}-[A-Z]{1,2}-?\d+\b`,
  String.raw`(?<![\w.-])(?!AC\d|ES\d|H[1-6]\b|V8\b|MP4\b)[A-Z]{1,2}\d+(?:\.\d+)*[a-z]?\b`,
].join('|'), 'g');

/**
 * Files that another change rewrites now. Each entry is TEMPORARY: remove it when that change
 * lands and its comments are clean.
 */
export const PUBLIC_SKIP = new Set([]);

/** The comments of a script, one entry for each line: `//` comments and block comments. */
export function commentsOf(text) {
  const out = [];
  let inBlock = false;
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\r$/, '');
    if (inBlock) {
      out.push({ line: i + 1, text: line.trim() });
      if (line.includes('*/')) inBlock = false;
      return;
    }
    const block = /(?:^|\s)\/\*(.*)$/.exec(line);
    if (block) {
      out.push({ line: i + 1, text: block[1] });
      if (!block[1].includes('*/')) inBlock = true;
      return;
    }
    const lineComment = /(?:^|[\s;,(){}[\]])\/\/(.*)$/.exec(line);
    if (lineComment) out.push({ line: i + 1, text: lineComment[1] });
  });
  return out;
}

const TEST_TITLE_RE = /\b(?:test|it|describe|suite)(?:\.(?:skip|only|todo))?\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;

/** The titles of the tests of a test file: the first string of each test(), it(), describe() and suite(). */
export function testTitlesOf(text) {
  return [...text.matchAll(TEST_TITLE_RE)].map((m) => ({ line: lineOf(text, m.index), text: m[2] }));
}

/** The plan ids in one piece of text. */
export const planIdsIn = (text) => [...String(text).matchAll(PLAN_ID_RE)].map((m) => m[0]);

/** The files of the public-text check. */
export function publicFiles(root = PLUGIN_ROOT) {
  const dir = join(root, 'skills/wf/workflows');
  const drivers = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => `skills/wf/workflows/${f}`) : [];
  return [...drivers, ...['lib', 'scripts', 'hooks'].flatMap((d) => walk(root, d, ['.mjs'])), ...walk(root, 'tests', ['.mjs', '.js'])]
    .filter((rel) => !PUBLIC_SKIP.has(rel)).sort();
}

/** No comment, test title or test file name names an internal plan or review id. */
export function lintPublic(root = PLUGIN_ROOT) {
  const findings = [];
  for (const rel of publicFiles(root)) {
    const text = readFileSync(join(root, rel), 'utf8');
    const parts = commentsOf(text).map((c) => ({ ...c, what: 'comment' }));
    if (rel.startsWith('tests/')) {
      parts.push(...testTitlesOf(text).map((c) => ({ ...c, what: 'test title' })));
      parts.push({ line: 1, text: rel.split('/').pop(), what: 'file name' });
    }
    for (const p of parts) {
      const ids = [...new Set(planIdsIn(p.text))];
      if (ids.length) findings.push({ check: 'public', file: rel, line: p.line, message: `the ${p.what} names the internal id ${ids.join(', ')}; say the reason in plain words` });
    }
  }
  return findings;
}

// ---------------------------------------------------------------- wfdir

/** The card that defines the local folder of a workflow (`<root>/.ai/workflows/<slug>/`). */
export const WFDIR_SKIP = new Set([
  'skills/wf/reference/_records.md',
]);

/**
 * The cards and the drivers name the folder of a workflow as `<wf-dir>/`, the absolute folder
 * that the dispatch and the brief print. A path `.ai/workflows/<...>` is the old form: in a
 * linked project it names the wrong folder.
 */
export function lintWfDir(root = PLUGIN_ROOT) {
  const out = [];
  for (const rel of walk(root, 'skills', ['.md', '.js', '.mjs'])) {
    if (WFDIR_SKIP.has(rel)) continue;
    const text = readFileSync(join(root, rel), 'utf8');
    for (const m of text.matchAll(/\.ai\/workflows\/(?:<|\$\{)/g)) {
      out.push({ check: 'wfdir', file: rel, line: lineOf(text, m.index), message: 'names the workflow folder as `.ai/workflows/<slug>/`; write `<wf-dir>/` (the dispatch prints `wf-dir:`)' });
    }
  }
  return out;
}

// ---------------------------------------------------------------- record names

// A record name of the prose: two digits, an optional letter, a dash, and a name. A glob
// (`04-plan*.md`) names several records and is not checked.
const RECORD_NAME_RE = /(?<![\w/.-])(\d{2}[a-z]?-[A-Za-z0-9<>{}_.-]+?\.md)\b/g;

/** Every record name of the prose and the drivers maps to a file and a section (locate). */
export function lintRecordNames(root = PLUGIN_ROOT) {
  const out = [];
  for (const rel of [...proseFiles(root), ...walk(root, 'skills/wf/workflows', ['.js', '.mjs'])]) {
    const text = readFileSync(join(root, rel), 'utf8');
    for (const m of text.matchAll(RECORD_NAME_RE)) {
      if (locate(m[1], { slices: ['<slice>', '<s>'] })) continue;
      out.push({ check: 'records', file: rel, line: lineOf(text, m.index), message: `${m[1]} is no record name: no file and section of the records holds it (lib/records.mjs locate)` });
    }
  }
  return out;
}

// ---------------------------------------------------------------- whole reads

/** The stores that grow with a run: each has a wf read, and none is read whole. */
export const GROWING_STORES = ['decisions.yaml', 'decisions-history.yaml', 'findings.yaml', 'talk.jsonl', 'steps.jsonl',
  'brainstorm-board.json', 'ideate-work.json', '.driver-journal.jsonl', 'commentary.md', 'records-log.jsonl'];

const STORE_RE = new RegExp(`(${GROWING_STORES.map((s) => s.replace(/[.]/g, '\\.')).join('|')})`);
const READ_RE = /\b(?:[Rr]ead|[Ll]oad|cat)\b/;
// A sentence that bounds the read, or says not to read the file whole, is not a whole read.
const BOUNDED_RE = /\b(?:never|not|no|without|last|offset|limit|lines|section|outline|wf_read|wf_query|digest|decide|findings list|talk read|talk list|step where|progress show|watch)\b/i;

/**
 * No card or driver tells an agent to read a growing store whole: each sentence that reads one
 * names its wf read, or bounds the read (the last lines, an offset), or says never.
 */
export function lintWholeReads(root = PLUGIN_ROOT) {
  const out = [];
  for (const rel of walk(root, 'skills', ['.md', '.js'])) {
    readFileSync(join(root, rel), 'utf8').split('\n').forEach((line, n) => {
      for (const sentence of line.split(/(?<=[.!?;])\s+/)) {
        const store = STORE_RE.exec(sentence);
        if (!store || !READ_RE.test(sentence.slice(0, store.index + store[0].length))) continue;
        if (BOUNDED_RE.test(sentence)) continue;
        out.push({ check: 'reads', file: rel, line: n + 1, message: `tells the agent to read \`${store[1]}\` whole; name its wf read, or bound the read (the last lines, a section)` });
      }
    });
  }
  return out;
}

// ---------------------------------------------------------------- copies

/**
 * A driver that is not built from modules (scripts/build-drivers.mjs) cannot import, so it keeps
 * copies of lib functions and constants. Each entry names the lib module, the driver, the
 * functions whose bodies must be the same text, the constants whose values must be equal (an
 * export name, or a function of the module that gives the value), the one-line arrows
 * (`const f = (x) => ...`) whose text must be the same, and the lists that the driver spells out
 * inline (`['a', 'b'].includes(x)`). The yolo driver imports lib instead: its build inlines the modules.
 */
export const DRIVER_COPY_TABLE = [
  { lib: 'lib/env-rules.mjs', driver: 'skills/wf/workflows/optimize.js', constants: { ENV_RULES: 'ENV_RULES' } },
  {
    lib: 'lib/optimize.mjs', driver: 'skills/wf/workflows/optimize.js',
    constants: {
      DEFAULT_TRIALS: (m) => m.DEFAULT_SPEC.budget.trials,
      DEFAULT_ROUNDS: (m) => m.DEFAULT_SPEC['branch-rounds'].at.length + m.DEFAULT_SPEC['branch-rounds']['max-extra'],
      DEFAULT_BRANCHES: (m) => m.DEFAULT_SPEC['branch-rounds'].branches,
    },
  },
];

/** The source of top-level function `name` in `src`, from `function` to its closing brace, or null. */
export function functionSource(src, name) {
  const m = new RegExp(`(?:^|\\n)(?:export\\s+)?((?:async\\s+)?function\\s+${name}\\s*\\()`).exec(src);
  if (!m) return null;
  const start = m.index + m[0].length - m[1].length;
  let at = m.index + m[0].length - 1;
  for (let paren = 0; at < src.length; at++) {
    if (src[at] === '(') paren++;
    else if (src[at] === ')' && --paren === 0) break;
  }
  for (let depth = 0, j = src.indexOf('{', at); j >= 0 && j < src.length; j++) {
    if (src[j] === '{') depth++;
    else if (src[j] === '}' && --depth === 0) return src.slice(start, j + 1);
  }
  return null;
}

/** The value of `const NAME = <literal>` in a driver, evaluated, or undefined. */
export function constantValue(src, name) {
  const m = new RegExp(`(?:^|\n)const ${name} = ([^\n]+)`).exec(src);
  if (!m) return undefined;
  try { return new Function(`return (${m[1].replace(/;\s*$/, '')})`)(); } catch { return undefined; }
}

const norm = (v) => JSON.stringify(v instanceof Set ? [...v] : v);

/** The text of a one-line `const NAME = ...` (export and a closing semicolon left out), or null. */
export function arrowSource(src, name) {
  const m = new RegExp(`(?:^|\\n)(?:export\\s+)?const ${name} = ([^\\n]+)`).exec(src);
  return m ? m[1].replace(/;\s*$/, '').trim() : null;
}

export async function lintCopies(root = PLUGIN_ROOT, table = DRIVER_COPY_TABLE) {
  const out = [];
  for (const row of table) {
    const libSrc = readFileSync(join(root, row.lib), 'utf8');
    const drvSrc = readFileSync(join(root, row.driver), 'utf8');
    const mod = await import(pathToFileURL(join(root, row.lib)).href);
    const fns = typeof row.functions === 'string' ? mod[row.functions] : row.functions ?? [];
    for (const name of fns) {
      const a = functionSource(libSrc, name);
      const b = functionSource(drvSrc, name);
      if (!a) out.push({ check: 'copies', file: row.lib, line: 1, message: `has no function ${name}` });
      else if (!b) out.push({ check: 'copies', file: row.driver, line: 1, message: `has no copy of ${name} from ${row.lib}` });
      else if (a !== b) out.push({ check: 'copies', file: row.driver, line: lineOf(drvSrc, drvSrc.indexOf(b)), message: `the copy of ${name} differs from ${row.lib}: copy the lib body` });
    }
    for (const [name, exported] of Object.entries(row.constants ?? {})) {
      const got = constantValue(drvSrc, name);
      const what = typeof exported === 'function' ? 'its value' : exported;
      const want = typeof exported === 'function' ? exported(mod) : mod[exported];
      if (got === undefined) out.push({ check: 'copies', file: row.driver, line: 1, message: `has no constant ${name} (a copy of ${what} of ${row.lib})` });
      else if (norm(got) !== norm(want)) out.push({ check: 'copies', file: row.driver, line: lineOf(drvSrc, drvSrc.indexOf(`const ${name} =`)), message: `${name} differs from ${what} of ${row.lib}` });
    }
    for (const name of row.spelled ?? []) {
      const list = `[${[...mod[name]].map((v) => `'${v}'`).join(', ')}]`;
      if (!drvSrc.includes(`${list}.includes(`)) out.push({ check: 'copies', file: row.driver, line: 1, message: `does not spell ${name} of ${row.lib} as ${list}` });
    }
    for (const name of row.arrows ?? []) {
      const a = arrowSource(libSrc, name);
      const b = arrowSource(drvSrc, name);
      if (!a) out.push({ check: 'copies', file: row.lib, line: 1, message: `has no const ${name}` });
      else if (!b) out.push({ check: 'copies', file: row.driver, line: 1, message: `has no copy of ${name} from ${row.lib}` });
      else if (a !== b) out.push({ check: 'copies', file: row.driver, line: lineOf(drvSrc, drvSrc.indexOf(`const ${name} =`)), message: `the copy of ${name} differs from ${row.lib}: copy the lib text` });
    }
  }
  return out;
}

// ---------------------------------------------------------------- enums

/** The enums of lib/enums.mjs that the schema holds: an enum of the schema that has the marks is that enum. */
const SCHEMA_ENUMS = [
  { name: 'ROSTER_STATUSES', marks: ['defined', 'deferred'] },
  { name: 'PROGRESS_VALUES', marks: ['not-started'] },
  { name: 'WORKFLOW_STATUSES', marks: ['active', 'closed'] },
  { name: 'COMPLEXITY', marks: ['xs', 'xl'] },
  { name: 'UX_IMPACT', marks: ['visual', 'new-surface'] },
];

/** Each enum array of a JSON schema value, with its JSON pointer. */
function schemaEnums(node, at = '', out = []) {
  if (Array.isArray(node)) node.forEach((v, i) => schemaEnums(v, `${at}/${i}`, out));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) {
      if (k === 'enum' && Array.isArray(v)) out.push({ at, values: v });
      else schemaEnums(v, `${at}/${k}`, out);
    }
  }
  return out;
}

/** A literal list of three or more roster statuses: a copy of a set of lib/enums.mjs. */
const STATUS_LIST = /(?:new Set\(|Set\(|\b)\[((?:\s*'(?:defined|in-progress|complete|deferred|skipped|dropped)'\s*,){2,}\s*'(?:defined|in-progress|complete|deferred|skipped|dropped)'\s*,?\s*)\]/g;

/**
 * The schema enums equal the lists of lib/enums.mjs, and no module of lib or scripts spells out a
 * set of roster statuses again: it imports SLICE_DONE, SLICE_CLOSED or ROSTER_STATUSES.
 */
export async function lintEnums(root = PLUGIN_ROOT) {
  const out = [];
  const enumsFile = join(root, 'lib', 'enums.mjs');
  const schemaFile = join(root, 'schemas', 'frontmatter.schema.json');
  if (!existsSync(enumsFile) || !existsSync(schemaFile)) return out;
  const enums = await import(pathToFileURL(enumsFile).href);
  const schema = JSON.parse(readFileSync(schemaFile, 'utf8'));
  for (const e of schemaEnums(schema)) {
    const own = SCHEMA_ENUMS.find((x) => x.marks.every((m) => e.values.includes(m)));
    if (own && JSON.stringify(e.values) !== JSON.stringify([...enums[own.name]])) {
      out.push({ check: 'enums', file: 'schemas/frontmatter.schema.json', line: 1, message: `the enum at ${e.at} is not ${own.name} of lib/enums.mjs (${[...enums[own.name]].join(', ')})` });
    }
  }
  for (const dir of ['lib', 'scripts']) {
    if (!existsSync(join(root, dir))) continue;
    for (const f of readdirSync(join(root, dir)).filter((n) => n.endsWith('.mjs') && n !== 'enums.mjs')) {
      const src = readFileSync(join(root, dir, f), 'utf8');
      for (const m of src.matchAll(STATUS_LIST)) {
        out.push({ check: 'enums', file: `${dir}/${f}`, line: lineOf(src, m.index), message: 'a list of roster statuses: import SLICE_DONE, SLICE_CLOSED or ROSTER_STATUSES from lib/enums.mjs' });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- prose numbers

/** The modules whose exported numbers the prose may state. A marker names one export of one of them. */
export const PROSE_NUMBER_SOURCES = [
  'lib/enums.mjs',
  'lib/suite-runs.mjs',
  'lib/slice-checks.mjs',
  'skills/wf/workflows/yolo/chain.mjs',
];

const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const ORDINAL_WORDS = ['zeroth', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const MARKER_RE = /<!--\s*n:([A-Za-z_$][\w$]*)\s*-->([0-9]+|[A-Za-z]+)?/g;

/** The value of a number as the prose writes it: digits, a number word or an ordinal word; else null. */
export function proseNumber(word) {
  if (word == null) return null;
  if (/^[0-9]+$/.test(word)) return Number(word);
  const w = word.toLowerCase();
  const i = NUMBER_WORDS.indexOf(w);
  return i >= 0 ? i : ORDINAL_WORDS.includes(w) ? ORDINAL_WORDS.indexOf(w) : null;
}

/** Each `<!-- n:NAME -->` marker of a text: { name, written, line }; `written` is the word right after it. */
export function numberMarkers(text) {
  return [...String(text).matchAll(MARKER_RE)].map((m) => ({ name: m[1], written: m[2] ?? null, line: lineOf(text, m.index) }));
}

/** The problems of the markers of one text against the exported numbers `values` ({ NAME: number }). */
export function proseNumberErrors(text, values) {
  const out = [];
  for (const m of numberMarkers(text)) {
    const want = values[m.name];
    const got = proseNumber(m.written);
    if (typeof want !== 'number') out.push({ line: m.line, message: `the marker n:${m.name} names no exported number of ${PROSE_NUMBER_SOURCES.join(', ')}` });
    else if (got == null) out.push({ line: m.line, message: `the marker n:${m.name} is not followed by a number (write it right after the marker: <!-- n:${m.name} -->${want})` });
    else if (got !== want) out.push({ line: m.line, message: `the prose says ${m.written} where ${m.name} is ${want}` });
  }
  return out;
}

/** The numbers that the prose of skills/wf/reference states after a marker equal the numbers that the code exports. */
export async function lintProseNumbers(root = PLUGIN_ROOT) {
  const values = {};
  for (const rel of PROSE_NUMBER_SOURCES) {
    if (!existsSync(join(root, rel))) continue;
    const mod = await import(pathToFileURL(join(root, rel)).href);
    for (const [k, v] of Object.entries(mod)) if (typeof v === 'number') values[k] = v;
  }
  const out = [];
  const dir = 'skills/wf/reference';
  if (!existsSync(join(root, dir))) return out;
  for (const rel of walk(root, dir, ['.md'])) {
    const text = readFileSync(join(root, rel), 'utf8');
    for (const e of proseNumberErrors(text, values)) out.push({ check: 'prose-numbers', file: rel, ...e });
  }
  return out;
}

/** The load of each /wf call against its budget; only the plugin tree has a budget. */
function lintLoad(root) {
  if (resolve(root) !== resolve(PLUGIN_ROOT) || !existsSync(BUDGET_PATH)) return [];
  return budgetErrors(measureAll(), readBudget()).map((message) => ({ check: 'load', file: 'scripts/load-budget.json', line: 1, message }));
}

// ---------------------------------------------------------------- holds and calls

/** The files whose command lines and tool calls an agent copies: the cards, the drivers, the scripts that print commands. */
function commandFiles(root) {
  return [...walk(root, 'skills', ['.md', '.js']), ...['scripts/orchestrate.mjs'].filter((rel) => existsSync(join(root, rel)))];
}

/**
 * A held question names its class, so a standing answer settles only a default question and a
 * question of intent is always asked: each `decide hold` command with a --question carries --class.
 */
export function lintHolds(root = PLUGIN_ROOT) {
  const out = [];
  for (const rel of commandFiles(root)) {
    const text = readFileSync(join(root, rel), 'utf8');
    for (const m of text.matchAll(/decide hold\b[^`\n]*?--question[^`\n]*/g)) {
      if (!/--class\b/.test(m[0])) out.push({ check: 'holds', file: rel, line: lineOf(text, m.index), message: 'a decide hold command names no class of its question: add --class intent, or --class default:<key> of a standing key' });
    }
  }
  return out;
}

/**
 * A reference that records an answer to a standing key (`decide add|hold … --key <key>`, or
 * `--class default:<key>`) applies the precedence of the standing answers: the live entry of the
 * workflow first, then the project's standing answer. It cites "Standing answers" of
 * _gate-question.md, runs `standing check`, or reads the `runDecisions` that the staging resolved.
 */
export function lintStanding(root = PLUGIN_ROOT) {
  const out = [];
  const keys = Object.keys(STANDING_KEYS).join('|');
  const cites = new RegExp(`decide (?:add|hold)\\b[^\`\\n]*?(?:--key|--class default:)\\s*(${keys})\\b`, 'g');
  for (const rel of walk(root, 'skills/wf/reference', ['.md'])) {
    if (rel.endsWith('_gate-question.md')) continue;
    const text = readFileSync(join(root, rel), 'utf8');
    if (/Standing answers|standing check|runDecisions/.test(text)) continue;
    for (const m of text.matchAll(cites)) {
      out.push({ check: 'standing', file: rel, line: lineOf(text, m.index), message: `the answer to the standing key ${m[1]} skips the precedence: follow "Standing answers" of _gate-question.md (the workflow's live entry, then the project's standing answer)` });
    }
  }
  return out;
}

/**
 * The static question texts of the references are plain (lib/question-lint.mjs): an id with no
 * words beside it is a finding; a workflow word with no gloss is a heuristic, so it is only a
 * warning on stderr and never fails the lint.
 */
export function lintQuestions(root = PLUGIN_ROOT, { warn = (m) => process.stderr.write(`[drift] warning ${m}\n`) } = {}) {
  const out = [];
  for (const rel of walk(root, 'skills/wf/reference', ['.md'])) {
    for (const { text, line } of questionTextsIn(readFileSync(join(root, rel), 'utf8'))) {
      for (const f of scanQuestion(text)) {
        const message = `the question "${text}" names \`${f.match}\` with no words beside it: ${f.fix}`;
        if (f.kind === 'bare-id') out.push({ check: 'questions', file: rel, line, message });
        else warn(`questions ${rel}:${line} ${message}`);
      }
    }
  }
  return out;
}

/**
 * A placeholder of a tool call is one word: a value that opens `<` and ends before its `>` was cut
 * by a word split (`"as": "<your"`), and the call it shows cannot be sent.
 */
export function lintCalls(root = PLUGIN_ROOT) {
  const out = [];
  for (const rel of commandFiles(root)) {
    const text = readFileSync(join(root, rel), 'utf8');
    for (const m of text.matchAll(/"[a-z][a-z0-9-]*": "<[^">]*"/g)) {
      out.push({ check: 'calls', file: rel, line: lineOf(text, m.index), message: `the call has a cut placeholder ${m[0]}: write the whole placeholder as one word` });
    }
  }
  return out;
}

/**
 * Every script of a card or a driver runs from `<skill-dir>/scripts/`: a `<pluginRoot>` that the
 * agent must work out, or a path that climbs out of the reference folder, sends it to a wrong folder.
 */
export function lintClimbs(root = PLUGIN_ROOT) {
  const out = [];
  for (const rel of commandFiles(root)) {
    const text = readFileSync(join(root, rel), 'utf8');
    for (const m of text.matchAll(/<pluginRoot>|referenceRoot\}\/\.\.\//g)) {
      out.push({ check: 'climbs', file: rel, line: lineOf(text, m.index), message: `${m[0]} names a folder the agent must work out: run the script from <skill-dir>/scripts/ (SKILL_DIR in a driver)` });
    }
  }
  return out;
}

// ---------------------------------------------------------------- driver pointers

/** The driver scripts whose prompts point into the references. */
export const driverFiles = (root = PLUGIN_ROOT) => walk(root, 'skills/wf/workflows', ['.js', '.mjs']).sort();

/** The step numbers of a list such as `4b and 4c`, `6–9`, `1 to 4`, `2, 3 and 3b`, `0, item 11`. */
export function stepList(s) {
  const item = /^(\d+), items? (\d+)/.exec(s);
  if (item) return [`${item[1]}.${item[2]}`];
  const out = [];
  for (const part of s.split(/,\s*|\s+and\s+|\//)) {
    const range = /^(\d+)\s*(?:–|-|to)\s*(\d+)$/.exec(part.trim());
    if (range) { for (let n = Number(range[1]); n <= Number(range[2]); n += 1) out.push(String(n)); continue; }
    const one = /^(\d+(?:\.\d+)?[a-z]?)$/.exec(part.trim());
    if (one) out.push(one[1]);
  }
  return out;
}

const STEPS = String.raw`Steps? (\d+(?:\.\d+)?[a-z]?(?:, items? \d+|(?:\s*(?:,|and|to|–|-|/)\s*\d+(?:\.\d+)?[a-z]?)*))`;
const MD = String.raw`(?:\$\{referenceRoot\}\/)?([A-Za-z0-9_./-]+\.md)`;

/**
 * The pointers of a driver prompt into a reference: `<file>.md Step <n>` (also `<file>.md says
 * (Step <n>)`), `Steps <list> of <file>.md`, and `<file>.md "# <heading>"`.
 * @returns {{ index: number, file: string, steps?: string[], heading?: string }[]}
 */
export function driverPointers(text) {
  const out = [];
  for (const m of text.matchAll(new RegExp(String.raw`${MD}\)?(?: says \(| )${STEPS}`, 'g'))) out.push({ index: m.index, file: m[1], steps: stepList(m[2]) });
  for (const m of text.matchAll(new RegExp(String.raw`${STEPS} of ${MD}`, 'g'))) out.push({ index: m.index, file: m[2], steps: stepList(m[1]) });
  for (const m of text.matchAll(new RegExp(String.raw`${MD} "(#+ [^"\n]+)"`, 'g'))) out.push({ index: m.index, file: m[1], heading: m[2].replace(/^#+\s+/, '') });
  return out;
}

/** Each pointer of a driver prompt names a reference file, and a step or heading that the file has. */
export function lintDriverPointers(root = PLUGIN_ROOT) {
  const out = [];
  const refRoot = join(root, 'skills', 'wf', 'reference');
  const refFiles = walk(root, 'skills/wf/reference', ['.md']);
  for (const rel of driverFiles(root)) {
    const text = readFileSync(join(root, rel), 'utf8');
    for (const p of driverPointers(text)) {
      const named = [join(refRoot, p.file), join(root, 'skills', 'wf', p.file)].find((c) => existsSync(c) && statSync(c).isFile());
      const byName = refFiles.filter((f) => f.endsWith(`/${p.file}`));
      const abs = named ?? (byName.length === 1 ? join(root, byName[0]) : null);
      const at = { check: 'driver-pointers', file: rel, line: lineOf(text, p.index) };
      if (!abs) { out.push({ ...at, message: `the prompt points into ${p.file}, which is not a reference file` }); continue; }
      const target = readFileSync(abs, 'utf8');
      for (const s of p.steps ?? []) if (!hasStep(target, s)) out.push({ ...at, message: `${p.file} has no Step ${s.replace(/^(\d+)\.(\d+)$/, '$1, item $2')}` });
      if (p.heading && !namesAnchor(anchorNames(target), p.heading)) out.push({ ...at, message: `${p.file} has no heading "${p.heading}"` });
    }
  }
  return out;
}

/** No reference and no driver prompt points into the internal docs: an agent in a user project cannot read them. */
export function lintInternalPointers(root = PLUGIN_ROOT) {
  const dir = join(root, 'docs', 'internal');
  const names = existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith('.md')) : [];
  const out = [];
  for (const rel of [...proseFiles(root).filter((f) => f.startsWith('skills/')), ...driverFiles(root)]) {
    const text = readFileSync(join(root, rel), 'utf8');
    for (const m of text.matchAll(/docs\/internal\/|\b[A-Z][A-Z0-9-]+\.md\b/g)) {
      if (m[0] !== 'docs/internal/' && !names.includes(m[0])) continue;
      out.push({ check: 'internal-pointers', file: rel, line: lineOf(text, m.index), message: `${m[0]} is an internal doc that an agent in a user project cannot read: say the rule in place` });
    }
  }
  return out;
}

// ---------------------------------------------------------------- numbering

/**
 * The numbered step headings of a text, in order: `{ line, n, sub, letter, end }` for `Step 4b`,
 * `Step 2.3`, `Steps 1–10` or `Steps 7 to 7b`. A heading whose step starts with a letter (a
 * scheme of its own) or that has a mode before it (`## Baseline Step 1`) is not in the sequence.
 */
export function stepHeadings(text) {
  const out = [];
  let inFence = false;
  text.split(/\r?\n/).forEach((line, i) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return; }
    if (inFence) return;
    const m = /^#{1,6}\s+Steps? (\d+)(?:\.(\d+))?([a-z]?)(?:\s*(?:–|-|to)\s*(\d+)[a-z]?)?(?![\w.])/.exec(line);
    if (m) out.push({ line: i + 1, n: Number(m[1]), sub: m[2] == null ? null : Number(m[2]), letter: m[3], end: m[4] == null ? null : Number(m[4]) });
  });
  return out;
}

/** The step numbers that the prose of a text says live elsewhere: `Steps 1 to 10`, `Steps 1–10`. */
function namedRanges(text) {
  const covered = new Set();
  for (const m of text.matchAll(/\bSteps (\d+)(?: to |\s*[–-]\s*)(\d+)\b/g)) for (let n = Number(m[1]); n <= Number(m[2]); n += 1) covered.add(n);
  return covered;
}

/**
 * The step headings of a reference run in order with no gap: each heading number is the one
 * before it, or one more. A range heading (`Steps 1–10`) holds the headings of its items after
 * it, in order. A gap that the prose names as a range (`Steps 1 to 10` live in another file) is
 * no gap.
 */
export function numberingErrors(text) {
  const errors = [];
  const covered = namedRanges(text);
  const key = (h) => h.n * 10000 + (h.sub ?? 0) * 100 + (h.letter ? h.letter.charCodeAt(0) - 96 : 0);
  let prev = null;
  let range = null;
  for (const h of stepHeadings(text)) {
    if (prev) {
      const inRange = range && h.n >= range.from && h.n <= range.to && key(h) > range.last;
      if (inRange) range.last = key(h);
      else {
        const top = Math.max(prev.n, prev.end ?? prev.n, range?.to ?? 0);
        if (key(h) < key(prev) && !(range && h.n > range.to)) errors.push({ line: h.line, message: `Step ${h.n}${h.sub != null ? `.${h.sub}` : ''}${h.letter} comes after Step ${prev.n}${prev.sub != null ? `.${prev.sub}` : ''}${prev.letter}: number the steps in the order they run` });
        else if (h.n > top + 1 && ![...Array(h.n - top - 1).keys()].every((k) => covered.has(top + 1 + k))) errors.push({ line: h.line, message: `Step ${h.n} follows Step ${top}: no step ${top + 1}` });
        range = null;
      }
    }
    if (h.end != null) range = { from: h.n, to: h.end, last: key(h) };
    prev = h;
  }
  return errors;
}

export function lintNumbering(root = PLUGIN_ROOT) {
  const out = [];
  for (const rel of proseFiles(root).filter((f) => f.startsWith('skills/wf/'))) {
    for (const e of numberingErrors(readFileSync(join(root, rel), 'utf8'))) out.push({ check: 'numbering', file: rel, ...e });
  }
  return out;
}

// ---------------------------------------------------------------- blocked commands

/** A command that a host blocks or lacks: `grep`, `find <path>`, `sleep <n>`, `tail -f`, a recursive `Get-ChildItem`. */
const BLOCKED = /(?:^|[|;&(]\s*|\$\(\s*)(grep|egrep|sleep|tail -f|find(?=\s+[.~/"'<$-]))\b(?=\s+\S)|Get-ChildItem\b[^`|\n]*-Recurse/;
const EXAMPLE_FENCE = /^#\s*example, do not run\b/;
// A block of a file that the stage writes for CI (YAML), not a command that the agent runs.
const FILE_FENCE = /^\s*```\s*(?:ya?ml|json|toml|dockerfile)\b/i;

/** The command texts of a reference: its code spans and the lines of its code blocks, except a block whose first line is `# example, do not run`. */
export function commandTexts(text) {
  const out = [];
  const lines = text.split(/\r?\n/);
  let fence = null;
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) { fence = fence ? null : { skip: FILE_FENCE.test(line) || EXAMPLE_FENCE.test((lines[i + 1] ?? '').trim()) }; return; }
    if (fence) { if (!fence.skip) out.push({ line: i + 1, text: line.trim() }); return; }
    for (const m of line.matchAll(/`([^`\n]+)`/g)) {
      // A span that the prose forbids ("no `find`", "never `sleep 5`") is not a command to run.
      if (/\b(?:no|not|never|nor)\s*$/i.test(line.slice(0, m.index))) continue;
      out.push({ line: i + 1, text: m[1] });
    }
  });
  return out;
}

/** The blocked command in a command text, or null. */
export function blockedCommand(s) {
  const m = BLOCKED.exec(s);
  return m ? (m[1] ?? 'Get-ChildItem -Recurse') : null;
}

/**
 * No reference and no driver prompt gives an agent a command that the hosts block or lack: search
 * with the host search tool or `rg`, wait with `wf_wait` or a job. A driver prompt is checked in its
 * code spans (`` \` ``-quoted in the script).
 */
export function lintBlockedCommands(root = PLUGIN_ROOT) {
  const out = [];
  const advice = 'search with the host search tool or rg, and wait with wf_wait or a job';
  for (const rel of proseFiles(root).filter((f) => f.startsWith('skills/wf/') && !f.includes('/ship-plan-templates/'))) {
    for (const c of commandTexts(readFileSync(join(root, rel), 'utf8'))) {
      const cmd = blockedCommand(c.text);
      if (cmd) out.push({ check: 'commands', file: rel, line: c.line, message: `\`${c.text.slice(0, 60)}\` runs ${cmd}: ${advice}` });
    }
  }
  for (const rel of driverFiles(root)) {
    const text = readFileSync(join(root, rel), 'utf8');
    for (const m of text.matchAll(/\\`([^`\n]+?)\\`/g)) {
      const cmd = blockedCommand(m[1]);
      if (cmd) out.push({ check: 'commands', file: rel, line: lineOf(text, m.index), message: `\`${m[1].slice(0, 60)}\` runs ${cmd}: ${advice}` });
    }
  }
  return out;
}

// ---------------------------------------------------------------- messages

/** The places in a line where a quoted message to the person says "Run `/wf …`" (it says "Type"). */
export function runWfInMessage(line) {
  const plain = line.replace(/`[^`\n]*`/g, (s) => s.replace(/["“”]/g, ' '));
  const out = [];
  for (const m of line.matchAll(/\b[Rr]un `\/wf/g)) {
    const before = plain.slice(0, m.index);
    const open = (before.match(/"/g) ?? []).length % 2 === 1 || (before.match(/“/g) ?? []).length > (before.match(/”/g) ?? []).length;
    if (open) out.push(m.index);
  }
  return out;
}

/** A message that a reference gives the person names the next command as one to type ([_chat-return.md]). */
export function lintRunWf(root = PLUGIN_ROOT) {
  const out = [];
  for (const rel of proseFiles(root).filter((f) => f.startsWith('skills/wf/'))) {
    readFileSync(join(root, rel), 'utf8').split(/\r?\n/).forEach((line, i) => {
      if (runWfInMessage(line).length) out.push({ check: 'messages', file: rel, line: i + 1, message: 'a message to the person says "Run `/wf …`": write "Type `/wf …`" (_chat-return.md)' });
    });
  }
  return out;
}

// ---------------------------------------------------------------- imports

/** The folders whose relative static imports must name a tracked file. */
export const IMPORT_DIRS = ['lib', 'scripts', 'mcp', 'hooks', 'skills/wf/workflows'];

// `import … from './x'`, `export … from './x'` (the list may span lines) and `import './x'`.
const IMPORT_RE = /^[ \t]*(?:(?:import|export)\b[^;'"`]*?\bfrom[ \t]*|import[ \t]*)['"](\.{1,2}\/[^'"\n]+)['"]/gm;

/** The relative static import specifiers of one module's text, with their lines. */
export function relativeImports(text) {
  return [...String(text).matchAll(IMPORT_RE)].map((m) => ({ spec: m[1], line: lineOf(text, m.index) }));
}

// The files that may start a command line with `shell: true`: the module that picks the shell of a
// command, and the pi bridge, which runs a hook command line the way the host of the hooks does.
export const SHELL_TRUE_ALLOWED = Object.freeze(['lib/agent-shell.mjs', 'pi/extensions/bridges.ts']);
const SHELL_DIRS = ['hooks', 'lib', 'mcp', 'pi', 'scripts', 'skills'];

/**
 * A command line runs in the shell that lib/agent-shell.mjs picks (`shellOf`, or `runShell` of
 * lib/proc.mjs): a `shell: true` of its own runs it in cmd.exe on Windows, where the POSIX command
 * lines of the docs fail.
 */
export function lintShellTrue(root = PLUGIN_ROOT, allowed = SHELL_TRUE_ALLOWED) {
  const out = [];
  for (const rel of SHELL_DIRS.flatMap((d) => walk(root, d, ['.mjs', '.js', '.cjs', '.ts']))) {
    if (allowed.includes(rel)) continue;
    const text = readFileSync(join(root, rel), 'utf8');
    // A name in backticks is prose (a comment or a message), not an option of a call.
    for (const m of text.matchAll(/(?<!`)\bshell\s*:\s*true\b(?!`)/g)) {
      out.push({ check: 'shell', file: rel, line: lineOf(text, m.index), message: 'starts a command line with `shell: true`: run it through shellOf (lib/agent-shell.mjs) or runShell (lib/proc.mjs), or pass argv with no shell' });
    }
  }
  return out;
}

/** The files that git tracks under root, as root-relative posix paths; null when root is not in a git work tree. */
export function trackedFiles(root) {
  const r = spawnSync('git', ['-C', root, 'ls-files', '-z', '--cached'], { encoding: 'utf8', windowsHide: true, timeout: 20000, maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 || r.error) return null;
  return new Set(r.stdout.split('\0').filter(Boolean));
}

/**
 * Every relative static import of the code resolves to a file that git tracks. A module that
 * imports a file that exists only in one checkout works there and fails in every installed copy.
 */
export function lintImports(root = PLUGIN_ROOT, tracked = trackedFiles(root)) {
  if (!tracked) return [];
  const out = [];
  for (const rel of IMPORT_DIRS.flatMap((d) => walk(root, d, ['.mjs', '.js', '.cjs']))) {
    if (!tracked.has(rel)) continue;
    const text = readFileSync(join(root, rel), 'utf8');
    for (const { spec, line } of relativeImports(text)) {
      const target = posix.normalize(posix.join(posix.dirname(rel), spec.replace(/[?#].*$/, '')));
      if (tracked.has(target)) continue;
      const why = existsSync(join(root, target)) ? 'a file that git does not track' : 'a file that does not exist';
      out.push({ check: 'imports', file: rel, line, message: `imports \`${spec}\` (${target}), ${why}: commit it or change the import` });
    }
  }
  return out;
}

/** The settings whose default the coming release changes: each has a row in docs/proofs.md. */
/**
 * The project contracts that follow the ship-plan's layout use its shared parts by a link, never
 * by a copy: each file links each part it names. The ship-plan keeps the router steps
 * (ship-plan.md), the edit-one-block flow (ship-plan/edit.md) and the audit report shape
 * (ship-plan/audit.md, _audit-ledger.md).
 */
export const CONTRACT_SHARED_PARTS = Object.freeze({
  'skills/wf/reference/architecture.md': ['skills/wf/reference/ship-plan.md', 'skills/wf/reference/ship-plan/edit.md', 'skills/wf/reference/ship-plan/audit.md', 'skills/wf/reference/_audit-ledger.md'],
  'skills/wf/reference/health.md': ['skills/wf/reference/ship-plan.md', 'skills/wf/reference/ship-plan/edit.md', 'skills/wf/reference/ship-plan/audit.md', 'skills/wf/reference/_audit-ledger.md'],
  'skills/wf/reference/observability/edit.md': ['skills/wf/reference/ship-plan/edit.md'],
});

export function lintContractParts(root = PLUGIN_ROOT, parts = CONTRACT_SHARED_PARTS) {
  const out = [];
  for (const [rel, wants] of Object.entries(parts)) {
    let text;
    try { text = readFileSync(join(root, rel), 'utf8'); } catch {
      out.push({ check: 'contract-parts', file: rel, line: 1, message: 'is missing: the project contract that follows the ship-plan layout' });
      continue;
    }
    const linked = new Set([...text.matchAll(/\]\(([^)#\s]+)(?:#[^)\s]*)?\)/g)].map((m) => toPosix(relative(root, resolve(root, dirname(rel), m[1])))));
    for (const want of wants) {
      if (!linked.has(want)) out.push({ check: 'contract-parts', file: rel, line: 1, message: `does not link ${want}: link the shared part instead of copying it` });
    }
  }
  return out;
}

export const PROOF_SETTINGS = Object.freeze(['route.confirm', 'drive.detachDefault', 'contracts.offer', 'intake.smallPath']);
export const PROOFS_REL = 'docs/proofs.md';

/**
 * A changed default is proven before it ships: each setting of PROOF_SETTINGS has a row in
 * docs/proofs.md (`| \`<setting>\` … | … | … | <proof> | <status> |`), and the row names its proof.
 */
export function lintProofs(root = PLUGIN_ROOT, settings = PROOF_SETTINGS) {
  if (!settings.length) return [];
  let text = '';
  try { text = readFileSync(join(root, PROOFS_REL), 'utf8'); } catch {
    return [{ check: 'proofs', file: PROOFS_REL, line: 1, message: `is missing: write a row for each changed default (${settings.join(', ')})` }];
  }
  const rows = new Map();
  text.split(/\r?\n/).forEach((line, i) => {
    const cells = line.split('|').map((c) => c.trim());
    const m = /^`([^`]+)`/.exec(cells[1] ?? '');
    if (line.trim().startsWith('|') && m && !rows.has(m[1])) rows.set(m[1], { line: i + 1, proof: cells[4] ?? '' });
  });
  const out = [];
  for (const s of settings) {
    const row = rows.get(s);
    if (!row) out.push({ check: 'proofs', file: PROOFS_REL, line: 1, message: `has no row for \`${s}\`, a default that this release changes: add one that names its proof` });
    else if (!row.proof || /^[-—]$/.test(row.proof)) out.push({ check: 'proofs', file: PROOFS_REL, line: row.line, message: `the row of \`${s}\` names no proof: name the scenario or test that proves the new default` });
  }
  return out;
}

/** Each built driver is the build of its modules: the modules build, and the committed script is their output. */
export function lintDrivers(root = PLUGIN_ROOT) {
  const specs = DRIVER_BUILDS.filter((s) => existsSync(join(root, s.dir)));
  const { changed, errors } = buildDrivers({ root, write: false, specs });
  return [
    ...errors.map((message) => ({ check: 'drivers', file: specs[0]?.dir ?? 'skills/wf/workflows', line: 1, message })),
    ...changed.map((file) => ({ check: 'drivers', file, line: 1, message: 'is not the build of its modules: edit the modules, then run npm run generate' })),
  ];
}

export async function lintDrift(root = PLUGIN_ROOT) {
  const reg = loadRegistry(root);
  const findings = [
    ...registryErrors(reg, root).map((message) => ({ check: 'hosts', file: 'skills/wf/keys.json', line: 1, message })),
    ...generate({ root, write: false }).map((file) => ({ check: 'generated', file, line: 1, message: 'out of date; run npm run generate' })),
    ...lintDrivers(root),
    ...lintImports(root),
    ...namingProblems(root).map((message) => ({ check: 'named', file: 'lib/ops/registry.mjs', line: 1, message })),
    ...lintForms(root, reg),
    ...lintLinks(root),
    ...lintPointers(root),
    ...lintPaths(root),
    ...lintOps(root),
    ...lintEscalate(root),
    ...lintLetters(root),
    ...lintConfig(root),
    ...lintFields(root),
    ...lintCards(root, reg),
    ...lintPublic(root),
    ...lintWfDir(root),
    ...lintRecordNames(root),
    ...lintWholeReads(root),
    ...lintHolds(root),
    ...lintStanding(root),
    ...lintQuestions(root),
    ...lintCalls(root),
    ...lintClimbs(root),
    ...lintDriverPointers(root),
    ...lintInternalPointers(root),
    ...lintNumbering(root),
    ...lintBlockedCommands(root),
    ...lintRunWf(root),
    ...lintShellTrue(root),
    ...lintProofs(root),
    ...lintContractParts(root),
    ...(await lintCopies(root)),
    ...(await lintEnums(root)),
    ...(await lintProseNumbers(root)),
    ...lintLoad(root),
  ];
  return findings;
}

const isMain = isMainModule(import.meta.url);
if (isMain) {
  const root = process.argv.includes('--root') ? resolve(process.argv[process.argv.indexOf('--root') + 1]) : PLUGIN_ROOT;
  const findings = await lintDrift(root);
  if (process.argv.includes('--json')) process.stdout.write(`${JSON.stringify(findings, null, 2)}\n`);
  else {
    for (const f of findings) console.error(`[drift] ${f.check} ${f.file}:${f.line} ${f.message}`);
    console.log(findings.length ? `[drift] ${findings.length} finding(s)` : '[drift] OK — no drift');
  }
  process.exit(findings.length ? 1 : 0);
}
