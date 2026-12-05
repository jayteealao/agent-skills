// An issue carries its kind and the stage that it blocks; a session reaches the session that
// watches the run with no --to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { issuesOf, post, readTalk } from '../../lib/talk.mjs';

function fixture() {
  const dir = mkdtempSync(path.join(tmpdir(), 'sdlc-talk-kind-'));
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('an issue keeps its kind and the stage that it blocks, and issuesOf returns them', () => {
  const f = fixture();
  try {
    post(f.dir, { by: 'verify:a', issue: true, text: 'the cache test fails', refs: 'src/cache.ts', issueKind: 'Regression', blockingStage: 'verify:a' });
    post(f.dir, { by: 'verify:b', issue: true, text: 'a typo in the docs', refs: 'README.md' });
    const [one, two] = issuesOf(readTalk(f.dir));
    assert.equal(one.issueKind, 'regression');
    assert.equal(one.blockingStage, 'verify:a');
    assert.equal(two.issueKind, undefined);
    assert.equal(two.blockingStage, undefined);
  } finally { f.done(); }
});

test('an issue kind that is not one is refused', () => {
  const f = fixture();
  try {
    assert.throws(() => post(f.dir, { by: 'verify:a', issue: true, text: 'x', issueKind: 'urgent' }), /--issue-kind must be one of/);
  } finally { f.done(); }
});

test('a post as session with no --to goes to session; an agent still needs --to', () => {
  const f = fixture();
  try {
    const r = post(f.dir, { by: 'session', text: 'the person changed the plan of slice a' });
    assert.deepEqual(r.entry.to, ['session']);
    assert.throws(() => post(f.dir, { by: 'implement:a', text: 'hello' }), /--to is required/);
  } finally { f.done(); }
});
