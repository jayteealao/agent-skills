// A slice that is built and verified, except the runtime evidence that a recorded wall blocks,
// has the roster status `deferred`. The campaign counts it as built; ship still blocks on the
// open deferral, which it reads from the index, not from the roster status.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { openSlices } from '../../scripts/campaign.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function workflow(slices) {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-deferred-slice-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  const rows = slices.map(([slug, status]) => `  - slug: ${slug}\n    status: ${status}`).join('\n');
  writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\n---\n');
  // The roster is the one copy of the slice statuses that the campaign reads.
  writeFileSync(path.join(dir, '03-slice.md'), `---\nschema: sdlc/v1\ntype: slice-index\nslug: demo\nslices:\n${rows}\n---\n`);
  return root;
}

test('a workflow with no roster is not built: openSlices says so with null, never an empty list', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-deferred-slice-'));
  try {
    const dir = path.join(root, '.ai', 'workflows', 'demo');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nslices:\n  - slug: api\n    status: in-progress\n---\n');
    assert.equal(openSlices(root, 'demo'), null);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a work packet whose slices are complete and deferred passes the built check', () => {
  const root = workflow([['api', 'complete'], ['screen', 'deferred']]);
  try {
    assert.deepEqual(openSlices(root, 'demo'), []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a slice in progress still holds the work packet open', () => {
  const root = workflow([['api', 'deferred'], ['screen', 'in-progress']]);
  try {
    assert.deepEqual(openSlices(root, 'demo'), ['screen']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the roster schema knows the deferred status', () => {
  const schema = readFileSync(path.join(pluginRoot, 'schemas', 'frontmatter.schema.json'), 'utf8');
  assert.equal((schema.match(/"defined", "in-progress", "complete", "deferred", "skipped", "dropped"/g) || []).length, 3);
});
