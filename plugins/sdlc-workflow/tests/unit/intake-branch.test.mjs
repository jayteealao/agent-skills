// The branch of an intake call (lib/intake-branch.mjs): every form of the intake parse tree, and
// the branch line that the dispatch prints.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { dispatch } from '../../lib/dispatch.mjs';
import { STUDY_MODES, branchLine, intakeBranch } from '../../lib/intake-branch.mjs';
import { loadRegistry } from '../../lib/registry.mjs';

/** demo: a feature with brief and shape; small: the small path; fresh: no brief yet; briefed: a brief and no shape; held: a brief with open questions; done: a closed workflow. */
const RECORDS = {
  demo: { '00-index.md': { 'workflow-type': 'feature' }, '01-intake.md': { status: 'complete' }, '02-shape.md': { status: 'complete' } },
  small: { '00-index.md': { 'workflow-type': 'small' } },
  fresh: { '00-index.md': {} },
  briefed: { '00-index.md': { 'workflow-type': 'feature' }, '01-intake.md': { status: 'complete' } },
  held: { '00-index.md': {}, '01-intake.md': { status: 'awaiting-input' } },
  done: { '00-index.md': { status: 'closed' }, '01-intake.md': {}, '02-shape.md': {} },
};
const PACKETS = { 'notes/p1.md': { form: 'investigate', source: 'ideas' }, 'notes/build.md': { form: 'intake', source: 'ideas' } };
const disk = {
  hasWorkflow: (s) => s in RECORDS,
  hasWorkflowDir: (s) => s in RECORDS,
  slicesOf: () => [],
  hasBranch: () => false,
  recordOf: (s, name) => RECORDS[s]?.[name] ?? null,
  packetOf: (t) => PACKETS[t] ?? null,
  packetBySlug: (slug) => (slug === 'p2' ? { form: 'rca', source: 'ideas' } : null),
};
const b = (...tokens) => intakeBranch(tokens, disk);

test('a slug and a maintenance word is the maintenance branch; a maintenance word with no slug stops', () => {
  assert.deepEqual(b('demo', 'close', 'api'), { branch: 'maintenance', reference: 'reference/intake/close.md', slug: 'demo', mode: 'close', seed: 2 });
  assert.equal(b('demo', 'amend').reference, 'reference/intake/amend.md');
  assert.equal(b('amend').branch, 'stop');
  assert.match(b('modernize', 'x').stop, /acts on an existing workflow/);
  assert.match(b('close', 'demo').stop, /intake demo close/);
  assert.equal(b('close', 'the', 'dropdown').branch, 'default');
});

test('a slug and an entry mode is a compressed slice, except adopt and optimize', () => {
  assert.deepEqual(b('demo', 'fix', 'the', 'label'), { branch: 'slug-mode', reference: 'reference/intake/fix.md', slug: 'demo', mode: 'fix', seed: 2 });
  assert.equal(b('done', 'rca').closed, true, 'a closed workflow asks before it attaches');
  assert.equal(b('demo', 'adopt').branch, 'stop');
  assert.match(b('demo', 'optimize').stop, /loop optimize demo/);
});

test('a slug alone resumes what the intake of the workflow left', () => {
  assert.equal(b('small').branch, 'small');
  assert.deepEqual(b('fresh'), { branch: 'resume-brief', reference: 'reference/intake/default.md', slug: 'fresh', seed: 1 });
  assert.equal(b('held').branch, 'resume-brief', 'a brief with open questions finishes first');
  assert.equal(b('briefed').reference, 'reference/shape.md');
  assert.equal(b('demo').branch, 'extension', 'a finished intake extends');
  assert.equal(b('demo', 'shape', 'the', 'auth').reference, 'reference/shape.md');
  assert.deepEqual(b('demo', 'add', 'export'), { branch: 'extension', reference: 'reference/intake/extend.md', slug: 'demo', seed: 1 });
  assert.equal(b('done', 'more').closed, true);
});

test('a study workflow of every study mode is not extended: the extension stops and names the study form', () => {
  for (const mode of STUDY_MODES) {
    const slug = `s-${mode}`;
    const d = { ...disk, hasWorkflow: (s) => s === slug || s in RECORDS, recordOf: (s, name) => (s === slug ? (name === '00-index.md' ? { 'workflow-type': mode } : { status: 'complete' }) : disk.recordOf(s, name)) };
    for (const tokens of [[slug], [slug, 'more', 'scope']]) {
      const r = intakeBranch(tokens, d);
      assert.equal(r.branch, 'stop', `${mode}: ${tokens.join(' ')}`);
      assert.ok(r.stop.includes(`/wf study ${mode} ${slug}`), `${mode}: the stop names the study form`);
    }
  }
  assert.equal(b('demo', 'more').branch, 'extension', 'a feature still extends');
});

test('a mode word with no slug runs the mode; a description runs the default; nothing asks', () => {
  assert.deepEqual(b('fix', 'the', 'typo'), { branch: 'explicit', reference: 'reference/intake/fix.md', mode: 'fix', seed: 1 });
  assert.equal(b('add', 'dark', 'mode').branch, 'default');
  assert.equal(b('@').branch, 'default', 'a quoted description is one unsafe token');
  assert.equal(b('@', 'fix').branch, 'default');
  assert.equal(intakeBranch([], disk).branch, 'empty');
});

test('a work packet runs its mode standalone, and a build packet goes to the campaign', () => {
  assert.deepEqual(b('notes/p1.md'), { branch: 'packet', reference: 'reference/study/investigate.md', mode: 'investigate', source: 'ideas', seed: 1 });
  assert.match(b('notes/build.md').stop, /campaign ideas/);
  assert.equal(b('rca', 'p2').branch, 'packet');
  assert.equal(b('investigate', 'p2').branch, 'default', 'investigate is a study mode: intake reads it as a description (the dispatch moves it to study first)');
});

test('the dispatch of intake carries the branch, and the line names it', () => {
  const reg = loadRegistry();
  const r = dispatch(reg, ['intake', 'demo', 'fix', 'it'], disk);
  assert.equal(r.reference, 'reference/intake.md');
  assert.equal(r.branch.branch, 'slug-mode');
  assert.equal(branchLine(r.branch), 'branch: slug-mode · reference=reference/intake/fix.md · slug=demo · mode=fix');
  assert.equal(branchLine(b('amend')).split('\n')[1].slice(0, 6), 'stop: ');
  assert.equal(dispatch(reg, ['intake', 'fix', 'it'], disk).branch, undefined, 'the fast path needs no branch');
});
