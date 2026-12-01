// The moves of a roster status, the limits at each roster write, and the end of a stage with a
// status: the commands refuse what the records must never hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { INDEX_NAME, frontmatterOfDoc, writeDoc } from '../../lib/records.mjs';
import { addDecision, decisionsOf } from '../../lib/decisions.mjs';
import { canMove, complexityOf } from '../../lib/roster.mjs';
import { addSlice, dropSlice } from '../../lib/slice-ops.mjs';
import { stageDone } from '../../lib/stage-done.mjs';
import { putChecked } from '../../lib/record-put.mjs';
import { actAsPerson } from '../helpers/person.mjs';

// The answers of the person in these tests run as the person.
actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');
const run = (args) => spawnSync(process.execPath, [wf, ...args], { encoding: 'utf8', env: { ...process.env, SDLC_HOME: path.join(tmpdir(), 'sdlc-moves-home') } });

function fixture(slices = [{ slug: 'api', status: 'defined' }, { slug: 'ui', status: 'in-progress' }, { slug: 'docs', status: 'complete' }]) {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-moves-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug: 'demo', status: 'active', 'current-stage': 'implement', 'updated-at': '2026-11-28T10:00:00Z' } });
  writeDoc(dir, '03-slice.md', { frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug: 'demo', status: 'complete', slices } });
  return { root, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}
const statuses = (dir) => Object.fromEntries(frontmatterOfDoc(dir, '03-slice.md').slices.map((s) => [s.slug, s.status]));
const personAnswer = (dir, key) => addDecision(dir, { kind: 'answer', key, question: 'q?', answer: 'yes', by: 'person' }).entry.id;

test('a roster status moves only along its transitions; a reopen of a complete slice names its reason', () => {
  assert.equal(canMove('defined', 'complete'), false);
  assert.equal(canMove('in-progress', 'complete'), true);
  assert.equal(canMove('complete', 'in-progress'), false);
  assert.equal(canMove('complete', 'in-progress', { reopen: 'the fix broke login' }), true);
  const f = fixture();
  try {
    const skip = run(['record', 'set', f.root, 'demo', '03-slice', 'slices[api].status=complete']);
    assert.equal(skip.status, 1);
    assert.equal(statuses(f.dir).api, 'defined');
    assert.equal(run(['record', 'set', f.root, 'demo', '03-slice', 'slices[ui].status=complete']).status, 0);
    assert.equal(run(['record', 'set', f.root, 'demo', '03-slice', 'slices[docs].status=in-progress']).status, 1);
    const reopen = run(['record', 'set', f.root, 'demo', '03-slice', 'slices[docs].status=in-progress', '--reopen', 'the fix broke login']);
    assert.equal(reopen.status, 0, reopen.stderr);
    const docs = frontmatterOfDoc(f.dir, '03-slice.md').slices.find((s) => s.slug === 'docs');
    assert.equal(docs.status, 'in-progress');
    assert.equal(docs['reopen-reason'], 'the fix broke login');
  } finally { f.done(); }
});

test('a put of the roster moves each status as record set does', () => {
  const f = fixture();
  try {
    const draft = path.join(f.root, '03-slice.md');
    writeFileSync(draft, '---\nschema: sdlc/v1\ntype: slice-index\nslug: demo\nstatus: complete\nslices:\n  - slug: api\n    status: complete\n  - slug: ui\n    status: in-progress\n  - slug: docs\n    status: complete\n---\n# Slices\n');
    const r = putChecked(f.dir, draft, { root: f.root });
    assert.equal(r.file, null);
    assert.ok(r.errors.some((e) => e.includes('api')));
    assert.equal(statuses(f.dir).api, 'defined');
  } finally { f.done(); }
});

test('the complexity of a slice follows its estimated steps', () => {
  assert.deepEqual([1, 2, 3, 5, 6, 10, 11, 15, 16].map(complexityOf), ['xs', 'xs', 's', 's', 'm', 'm', 'l', 'l', 'xl']);
});

test('record set of an estimate past the step limit, and a slice add past it, are refused', () => {
  const f = fixture();
  try {
    assert.equal(run(['record', 'set', f.root, 'demo', '03-slice', 'slices[api].estimated-steps=8']).status, 0);
    const over = run(['record', 'set', f.root, 'demo', '03-slice', 'slices[api].estimated-steps=40']);
    assert.equal(over.status, 1);
    assert.equal(frontmatterOfDoc(f.dir, '03-slice.md').slices.find((s) => s.slug === 'api')['estimated-steps'], 8);
    assert.throws(() => addSlice(f.dir, { slug: 'huge', title: 'Huge', scope: 'all of it', steps: 40, reason: 'found', limits: { maxSteps: 20, maxSlices: 14, budgetSteps: 280 } }));
  } finally { f.done(); }
});

test('a drop of a slice with commits needs a live decision of the person', () => {
  const f = fixture();
  try {
    assert.throws(() => dropSlice(f.dir, 'docs', { reason: 'not needed' }), /decision/);
    const id = personAnswer(f.dir, 'drop:docs');
    dropSlice(f.dir, 'docs', { reason: 'not needed', decision: id, decisions: decisionsOf(f.dir) });
    assert.equal(statuses(f.dir).docs, 'dropped');
    dropSlice(f.dir, 'api', { reason: 'merged into ui' });
    assert.equal(statuses(f.dir).api, 'dropped');
  } finally { f.done(); }
});

test('stage-done takes only a progress value; a skip names its reason, and a gated stage the word of the person', () => {
  const f = fixture();
  try {
    assert.throws(() => stageDone(f.dir, 'demo', 'plan', null, { status: 'done' }), /progress value/);
    assert.throws(() => stageDone(f.dir, 'demo', 'retro', null, { status: 'skipped' }), /--reason/);
    stageDone(f.dir, 'demo', 'retro', null, { status: 'skipped', reason: 'a one-line fix' });
    assert.throws(() => stageDone(f.dir, 'demo', 'review', null, { status: 'skipped', reason: 'small' }), /decision/);
    const id = personAnswer(f.dir, 'skip:review');
    stageDone(f.dir, 'demo', 'review', null, { status: 'skipped', reason: 'small', decision: id });
    assert.equal(frontmatterOfDoc(f.dir, INDEX_NAME).progress.review, 'skipped');
  } finally { f.done(); }
});

test('a cleared deferral names its evidence', () => {
  const f = fixture();
  try {
    writeDoc(f.dir, INDEX_NAME, { frontmatter: { ...frontmatterOfDoc(f.dir, INDEX_NAME), 'runtime-evidence-deferrals': [{ slice: 'ui', ac: 'AC-1', reason: 'needs a device' }] } });
    assert.equal(run(['record', 'set', f.root, 'demo', 'index', "runtime-evidence-deferrals[0].cleared-by=trust me"]).status, 1);
    const ok = run(['record', 'set', f.root, 'demo', 'index', 'runtime-evidence-deferrals[0].cleared-by=probe:device-login']);
    assert.equal(ok.status, 0, ok.stderr);
  } finally { f.done(); }
});

test('an older deferral with a cleared-by of an earlier form does not block a write of another entry', () => {
  const f = fixture();
  try {
    writeDoc(f.dir, INDEX_NAME, { frontmatter: { ...frontmatterOfDoc(f.dir, INDEX_NAME), 'runtime-evidence-deferrals': [{ slice: 'docs', ac: 'AC-1', reason: 'old', 'cleared-by': 'partial: accepted at the time' }, { slice: 'ui', ac: 'AC-2', reason: 'needs a device' }] } });
    const add = run(['record', 'set', f.root, 'demo', 'index', 'runtime-evidence-deferrals+={"slice":"api","ac":"AC-3","reason":"needs a device"}']);
    assert.equal(add.status, 0, add.stderr);
    const clear = run(['record', 'set', f.root, 'demo', 'index', 'runtime-evidence-deferrals[1].cleared-by=probe:device-login']);
    assert.equal(clear.status, 0, clear.stderr);
    const list = frontmatterOfDoc(f.dir, INDEX_NAME)['runtime-evidence-deferrals'];
    assert.equal(list.length, 3);
    assert.equal(list[0]['cleared-by'], 'partial: accepted at the time', 'the old entry is kept as it was');
    assert.equal(run(['record', 'set', f.root, 'demo', 'index', 'runtime-evidence-deferrals[2].cleared-by=trust me']).status, 1, 'a changed cleared-by is still checked');
  } finally { f.done(); }
});
