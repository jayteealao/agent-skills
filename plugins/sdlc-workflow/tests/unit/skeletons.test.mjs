// The skeleton of a stage record (`record draft` of a record that does not exist yet) and the size
// limits of a record body (lib/skeletons.mjs, the put of lib/record-put.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { INDEX_NAME, writeDoc } from '../../lib/records.mjs';
import { putChecked } from '../../lib/record-put.mjs';
import { BODY_LIMIT, SECTION_LIMIT, sizeProblems, skeletonBody, skeletonFor, skeletons } from '../../lib/skeletons.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');
const home = path.join(tmpdir(), 'sdlc-skeleton-home');
const run = (args) => spawnSync(process.execPath, [wf, ...args], { encoding: 'utf8', env: { ...process.env, SDLC_HOME: home } });

test('each skeleton names its type, its record names and its sections, each with a purpose', () => {
  const all = skeletons();
  for (const type of ['intake', 'shape', 'slice', 'plan', 'implement', 'verify']) {
    const s = all[type];
    assert.ok(s, `a skeleton of ${type}`);
    assert.ok(s.records.length && s.sections.length, `${type} has records and sections`);
    for (const sec of s.sections) assert.ok(sec.heading && sec.purpose, `${type}: ${sec.heading} has a purpose`);
  }
  assert.equal(skeletonFor('05-implement-api.md').skeleton.type, 'implement');
  assert.equal(skeletonFor('04-plan-api').slice, 'api');
  assert.equal(skeletonFor('02-shape.md').slice, null);
  assert.equal(skeletonFor('09-ship-run-x.md'), null, 'a record with no skeleton');
});

test('the skeleton body holds each heading in order, the purpose as a comment and the limits', () => {
  const s = skeletons().plan;
  const body = skeletonBody(s, { slice: 'api' });
  assert.ok(body.startsWith('# Plan: api'));
  let at = 0;
  for (const sec of s.sections) {
    const i = body.indexOf(`## ${sec.heading}\n`, at);
    assert.ok(i >= at, `## ${sec.heading} in order`);
    at = i;
  }
  assert.ok(body.includes(String(SECTION_LIMIT)) && body.includes(String(BODY_LIMIT)));
});

test('a body over the limit is refused when it grows; a section over its limit is a warning', () => {
  const big = `# Verify\n\n## Automated Checks Run\n\n${'x'.repeat(BODY_LIMIT + 10)}\n`;
  const grown = sizeProblems('06-verify-api.md', big, { stored: 'small' });
  assert.equal(grown.refusals.length, 1);
  assert.match(grown.refusals[0], /Automated Checks Run/, 'the refusal names the largest section');
  assert.equal(sizeProblems('06-verify-api.md', big, { stored: big }).refusals.length, 0, 'a record already over the limit takes a put that does not grow it');
  const wide = `## Files Changed\n\n${'y'.repeat(SECTION_LIMIT + 1)}\n`;
  const w = sizeProblems('05-implement-api.md', wide);
  assert.equal(w.refusals.length, 0);
  assert.equal(w.warnings.length, 1);
  assert.equal(sizeProblems('05-implement-api.md', '## A\n\nshort\n').warnings.length, 0);
});

test('record put refuses an oversize draft and names the limit', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-skeleton-'));
  try {
    const dir = path.join(root, '.ai', 'workflows', 'demo');
    mkdirSync(path.join(dir, '.draft'), { recursive: true });
    const draft = path.join(dir, '.draft', '05-implement-api.md');
    writeFileSync(draft, `---\nschema: sdlc/v1\ntype: implement\nslug: demo\n---\n# Implement\n\n## Steps\n\n${'z'.repeat(BODY_LIMIT + 1)}\n`);
    const r = putChecked(dir, draft, { root });
    assert.equal(r.file, null);
    assert.ok(r.errors.some((e) => e.includes(`over the limit of ${BODY_LIMIT}`)), r.errors.join('; '));
    assert.ok(existsSync(draft), 'the draft stays');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('record draft of a record that does not exist writes the stamp and the skeleton, and the draft parses', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-skeleton-'));
  try {
    const dir = path.join(root, '.ai', 'workflows', 'demo');
    mkdirSync(dir, { recursive: true });
    writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug: 'demo', status: 'active', 'current-stage': 'plan', 'workflow-files': ['00-index.md'] } });
    const r = run(['record', 'draft', root, 'demo', '04-plan-api', '--json']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.skeleton, 'plan');
    const text = readFileSync(out.draft, 'utf8');
    assert.match(text, /^---\n[\s\S]*?type: plan[\s\S]*?slice-slug: api[\s\S]*?\n---\n# Plan: api\n/);
    assert.ok(text.includes('## Step-by-Step Plan'));
    const again = run(['record', 'draft', root, 'demo', '04-plan-api']);
    assert.notEqual(again.status, 0, 'a second draft does not overwrite the first');
    const none = run(['record', 'draft', root, 'demo', '09-ship-run-x']);
    assert.equal(none.status, 1, 'a record with no skeleton and no record exits 1');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
