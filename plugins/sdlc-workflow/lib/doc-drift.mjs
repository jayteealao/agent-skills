// The docs that a change makes stale: a pass over the diff of a branch for the paths, symbols and
// flags it removes or renames, and over the tracked docs for the lines that still name them.
// - definite: a doc names a path the diff deletes or renames, or a symbol or a flag that the diff
//   removes and does not add back. The handoff fixes it on the docs path.
// - mentions: a doc names a path the diff changes. Listed for the reader only; never a block.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const DOC = /\.(md|mdx|markdown|rst|adoc|txt)$/i;
const SKIP = /^(\.ai|node_modules|vendor|dist|build)\//;
const MAX_DOCS = 2000;
const MAX_BYTES = 512 * 1024;

function git(root, args) {
  const r = spawnSync('git', args, { cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout : null;
}

// Names of exported or declared symbols on a diff line.
const SYMBOL = /^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|class|const|let|var|def|fn|func|interface|type|enum|struct)\s+([A-Za-z_$][\w$]{2,})/;
const FLAG = /(?<![\w-])(--[a-z][a-z0-9-]{1,40})\b/g;

/** What the diff of `base...HEAD` removes, renames and changes: `{ removedPaths, renamed, changedPaths, symbols, flags }`. */
export function diffTerms(root, base) {
  const status = git(root, ['diff', '--name-status', '-M', `${base}...HEAD`]);
  if (status === null) return null;
  const removedPaths = [];
  const renamed = [];
  const changedPaths = [];
  for (const line of status.split('\n').filter(Boolean)) {
    const [st, a, b] = line.split('\t');
    if (st.startsWith('D')) removedPaths.push(a);
    else if (st.startsWith('R')) renamed.push({ from: a, to: b });
    else if (!DOC.test(a)) changedPaths.push(a);
  }
  const patch = git(root, ['diff', '-U0', '--no-color', `${base}...HEAD`, '--', '.', ':(exclude)*.md', ':(exclude)*.mdx']) ?? '';
  const minus = { sym: new Set(), flag: new Set() };
  const plus = { sym: new Set(), flag: new Set() };
  for (const line of patch.split('\n')) {
    if (/^(---|\+\+\+)/.test(line)) continue;
    const side = line[0] === '-' ? minus : line[0] === '+' ? plus : null;
    if (!side) continue;
    const body = line.slice(1);
    const m = SYMBOL.exec(body);
    if (m) side.sym.add(m[1]);
    for (const f of body.matchAll(FLAG)) side.flag.add(f[1]);
  }
  const gone = (s) => [...minus[s]].filter((x) => !plus[s].has(x));
  return { removedPaths, renamed, changedPaths, symbols: gone('sym'), flags: gone('flag') };
}

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The drift of the docs against the diff of `base...HEAD`: `{ base, definite, mentions }`, each a
 * row `{ doc, line, term, kind, why }`. `null` when git cannot read the diff.
 */
export function docDrift(root, { base = 'origin/HEAD' } = {}) {
  const t = diffTerms(root, base);
  if (!t) return null;
  const docs = (git(root, ['ls-files']) ?? '').split('\n').filter((p) => DOC.test(p) && !SKIP.test(p)).slice(0, MAX_DOCS);
  const strong = [
    ...t.removedPaths.map((p) => ({ term: p, kind: 'path', why: 'the change deletes it' })),
    ...t.renamed.map((r) => ({ term: r.from, kind: 'path', why: `the change renames it to ${r.to}` })),
    ...t.symbols.map((s) => ({ term: s, kind: 'symbol', why: 'the change removes it' })),
    ...t.flags.map((f) => ({ term: f, kind: 'flag', why: 'the change removes it' })),
  ].map((x) => ({ ...x, re: new RegExp(`(?<![\\w/.-])${escape(x.term)}(?![\\w-])`) }));
  const weak = t.changedPaths.map((p) => ({ term: p, kind: 'path', why: 'the change edits it', re: new RegExp(`(?<![\\w/.-])${escape(p)}(?![\\w-])`) }));
  const definite = [];
  const mentions = [];
  for (const doc of docs) {
    let text;
    try { text = readFileSync(join(root, doc), 'utf8'); } catch { continue; }
    if (text.length > MAX_BYTES) continue;
    const lines = text.split(/\r?\n/);
    lines.forEach((l, i) => {
      for (const x of strong) if (x.re.test(l)) definite.push({ doc, line: i + 1, term: x.term, kind: x.kind, why: x.why });
      for (const x of weak) if (x.re.test(l)) mentions.push({ doc, line: i + 1, term: x.term, kind: x.kind, why: x.why });
    });
  }
  return { base, definite, mentions };
}

/** One line per row: `doc:line names term (why)`. */
export const driftLine = (r) => `${r.doc}:${r.line} names ${r.kind} ${r.term} (${r.why})`;
