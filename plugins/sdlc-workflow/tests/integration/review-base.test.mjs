// The slug-wide review diffs from a base that code finds: base-sha, then a base-branch that is
// not the branch itself, then the parent of the earliest step commit.

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { buildBrief } from '../../lib/brief.mjs';
import { reviewBase } from '../../lib/review-base.mjs';
import { appendStep } from '../../lib/steps.mjs';

const REFERENCE = fileURLToPath(new URL('../../skills/wf/reference/', import.meta.url));

function project(index) {
  const top = mkdtempSync(join(tmpdir(), 'review-base-'));
  const root = join(top, 'Shop');
  const dir = join(root, '.ai', 'workflows', 'w1');
  mkdirSync(dir, { recursive: true });
  const git = (...args) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'core.autocrlf=false', ...args], { encoding: 'utf8' }).trim();
  execFileSync('git', ['init', '-q', '-b', 'main', root]);
  writeFileSync(join(root, '.gitignore'), '.ai/\n');
  const commit = (file, text) => { writeFileSync(join(root, file), text); git('add', '--', file); git('commit', '-q', '-m', file); return git('rev-parse', 'HEAD'); };
  const start = commit('.gitignore', '.ai/\n');
  const write = (fm) => writeFileSync(join(dir, '00-index.md'), `---\nschema: sdlc/v1\ntype: index\nslug: w1\n${Object.entries(fm).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n`);
  write(index);
  return { root, dir, git, commit, start, write, done: () => rmSync(top, { recursive: true, force: true }) };
}

test('base-branch equal to the branch: the review diffs from the parent of the earliest step commit', () => {
  const p = project({ branch: 'main', 'base-branch': 'main' });
  try {
    const a = p.commit('a.txt', 'a\n');
    const b = p.commit('b.txt', 'b\n');
    appendStep(p.dir, { slice: 's2', event: 'done', step: 1, sha: b });
    appendStep(p.dir, { slice: 's1', event: 'done', step: 1, sha: a });
    appendStep(p.dir, { slice: 's1', event: 'done', step: 2, noChange: true });
    const r = reviewBase(p.root, p.dir);
    assert.equal(r.base, p.start, r.why);
    assert.equal(r.range, `${p.start} HEAD`);
    assert.match(r.why, /base-branch is the branch itself/);
    const brief = buildBrief({ projectRoot: p.root, referenceRoot: REFERENCE, slug: 'w1', stage: 'review' }).text;
    assert.match(brief, new RegExp(`## Diff\\n\\n\`git diff ${p.start} HEAD\``));
    const slice = buildBrief({ projectRoot: p.root, referenceRoot: REFERENCE, slug: 'w1', stage: 'review', slice: 's1' }).text;
    assert.doesNotMatch(slice, /## Diff/, 'a per-slice review diffs the commits of its slice');
  } finally { p.done(); }
});

test('base-sha wins; a base-branch with a change comes next; with nothing the brief says so', () => {
  const p = project({ branch: 'main', 'base-branch': 'main' });
  try {
    assert.equal(reviewBase(p.root, p.dir).base, null);
    assert.doesNotMatch(buildBrief({ projectRoot: p.root, referenceRoot: REFERENCE, slug: 'w1', stage: 'review' }).text, /## Diff/, 'no base: the review diffs the working tree, as its reference says');
    p.commit('a.txt', 'a\n');
    p.write({ branch: 'main', 'base-branch': 'main', 'base-sha': p.start });
    assert.deepEqual(reviewBase(p.root, p.dir), { base: p.start, range: `${p.start} HEAD`, why: 'base-sha of the index' });
    p.git('checkout', '-q', '-b', 'feat');
    p.commit('f.txt', 'f\n');
    p.write({ branch: 'feat', 'base-branch': 'main' });
    assert.equal(reviewBase(p.root, p.dir).range, 'main...HEAD');
  } finally { p.done(); }
});
