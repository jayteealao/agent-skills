// The learnings of past work that a stage should read: a match of the words and the paths of the
// work against the solutions corpus (`.ai/solutions/INDEX.md`, and the `INDEX.md` of
// `solutions.globalDir` when the project sets one). Retro writes the corpus; plan, rca, hotfix and
// the review scouts read it through this one match, so a scout gets the matches and does not read
// the index again.
//
// An index line is `- [title](<category>/<file>.md) — <hook>`. Each learning file has `tags:` in
// its frontmatter. A learning matches when a word of the work, or a segment of a path it touches,
// is in its title, hook or tags. The repo corpus wins over the global one on the same file name.
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

import { safeParseFrontmatter } from './frontmatter.mjs';

const LINE = /^\s*[-*]\s*\[([^\]]+)\]\(([^)]+)\)\s*(?:[—–-]+\s*(.*))?$/;
// Words that match everything carry no signal.
const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'when', 'what', 'src', 'lib', 'test', 'tests', 'index', 'main', 'app', 'md', 'js', 'ts', 'mjs']);

const norm = (s) => String(s ?? '').toLowerCase();

/** The words of a text and the segments of paths, lower case, three letters or more, with no stop word. */
export function termsOf({ words = '', paths = [] } = {}) {
  const out = new Set();
  for (const w of norm(words).split(/[^a-z0-9_-]+/)) if (w.length >= 3 && !STOP.has(w)) out.add(w);
  for (const p of paths) {
    for (const seg of norm(p).split(/[\\/.]+/)) if (seg.length >= 3 && !STOP.has(seg)) out.add(seg);
  }
  return [...out];
}

/** The entries of one INDEX.md: `[{ title, file, hook, tags, corpus }]`; none when it is missing. */
export function readIndex(dir, corpus = 'repo') {
  const file = join(dir, 'INDEX.md');
  if (!existsSync(file)) return [];
  const out = [];
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = LINE.exec(line);
    if (!m) continue;
    const rel = m[2].trim();
    const path = isAbsolute(rel) ? rel : join(dir, rel);
    let tags = [];
    try { const fm = safeParseFrontmatter(readFileSync(path, 'utf8')).data; tags = Array.isArray(fm?.tags) ? fm.tags.map(String) : []; } catch { tags = []; }
    out.push({ title: m[1].trim(), file: path, hook: (m[3] ?? '').trim(), tags, corpus });
  }
  return out;
}

function globalDirOf(root) {
  try {
    const cfg = JSON.parse(readFileSync(join(root, '.ai', 'sdlc-config.json'), 'utf8').replace(/^﻿/, ''));
    const g = cfg?.solutions?.globalDir;
    return typeof g === 'string' && g.trim() ? resolve(root, g.replace(/^~(?=[\\/])/, process.env.HOME ?? process.env.USERPROFILE ?? '~')) : null;
  } catch { return null; }
}

/**
 * The learnings that match the work, best first: `[{ title, file, hook, tags, corpus, hits }]`.
 * A first pass matches the terms against title, hook and tags; the tags of the matches then add a
 * second pass. `limit` caps the list (8).
 */
export function matchSolutions(root, { words = '', paths = [], limit = 8 } = {}) {
  const repo = readIndex(join(root, '.ai', 'solutions'), 'repo');
  const g = globalDirOf(root);
  const names = new Set(repo.map((e) => basename(e.file)));
  const all = [...repo, ...(g ? readIndex(g, 'global').filter((e) => !names.has(basename(e.file))) : [])];
  const terms = termsOf({ words, paths });
  if (!terms.length || !all.length) return [];
  const textOf = (e) => norm(`${e.title} ${e.hook} ${e.tags.join(' ')} ${basename(dirname(e.file))}`);
  const hitsOf = (e, list) => list.filter((t) => textOf(e).includes(t));
  const first = all.map((e) => ({ ...e, hits: hitsOf(e, terms) })).filter((e) => e.hits.length);
  // The second pass: the tags of the first matches find the learnings that name them.
  const tags = [...new Set(first.flatMap((e) => e.tags.map(norm)))].filter((t) => !terms.includes(t));
  const seen = new Set(first.map((e) => e.file));
  const second = tags.length ? all.filter((e) => !seen.has(e.file)).map((e) => ({ ...e, hits: e.tags.map(norm).filter((t) => tags.includes(t)) })).filter((e) => e.hits.length) : [];
  return [...first, ...second]
    .sort((a, b) => b.hits.length - a.hits.length || (a.corpus === b.corpus ? 0 : a.corpus === 'repo' ? -1 : 1) || a.title.localeCompare(b.title))
    .slice(0, limit);
}

/** One line per match, for a reader or a scout prompt. */
export const solutionLine = (m) => `${m.file} — ${m.title}${m.hook ? `: ${m.hook}` : ''} [${m.hits.join(', ')}]`;
