// The shared values of lib/enums.mjs: a shipped workflow is done everywhere, and a closed slice
// reads no note.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { INDEX_NAME, writeDoc } from '../../lib/records.mjs';
import { TERMINAL_WORKFLOW_STATUSES } from '../../lib/workflow-index.mjs';
import { SLICE_CLOSED, SLICE_DONE, WORKFLOW_STATUSES } from '../../lib/enums.mjs';
import { refuseNoteToDoneSlice } from '../../lib/wf-ops.mjs';

test('a shipped workflow is terminal, and the index schema takes the status', () => {
  assert.ok(TERMINAL_WORKFLOW_STATUSES.has('shipped'));
  assert.ok(WORKFLOW_STATUSES.includes('shipped'));
  assert.ok(SLICE_DONE.has('deferred'));
  assert.equal(SLICE_CLOSED.has('deferred'), false);
});

test('a note to a dropped or skipped slice is refused, as one to a complete slice is', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-enums-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  try {
    writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug: 'demo', status: 'active' } });
    writeDoc(dir, '03-slice.md', { frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug: 'demo', status: 'complete', slices: [{ slug: 'a', status: 'dropped' }, { slug: 'b', status: 'skipped' }, { slug: 'c', status: 'deferred' }] } });
    assert.throws(() => refuseNoteToDoneSlice(dir, { kind: 'note', slice: 'a' }));
    assert.throws(() => refuseNoteToDoneSlice(dir, { kind: 'note', slice: 'b' }));
    refuseNoteToDoneSlice(dir, { kind: 'note', slice: 'c' });
  } finally { rmSync(root, { recursive: true, force: true }); }
});
