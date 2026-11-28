// Who settles what: a held question ends on an answer of the person, a delegate or a standing
// rule; an issue is placed only by the driver or the session, and closed only once placed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { INDEX_NAME, frontmatterOfDoc, writeDoc } from '../../lib/records.mjs';
import { addDecision } from '../../lib/decisions.mjs';
import { decideAdd, holdQuestion } from '../../lib/wf-ops.mjs';
import { waitForAnswers } from '../../lib/decide-wait.mjs';
import { close, issuesOf, post, readTalk } from '../../lib/talk.mjs';

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-answer-gates-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug: 'demo', status: 'active', 'current-stage': 'implement', 'updated-at': '2026-11-28T10:00:00Z' } });
  return { root, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('a stage answer does not settle a question held for the person, and a wait does not end on one', () => {
  const f = fixture();
  try {
    holdQuestion(f.dir, { key: 'db', question: 'Which database?', stage: 'implement' });
    assert.throws(() => decideAdd(f.dir, { key: 'db', question: 'Which database?', answer: 'sqlite' }, { by: 'stage' }));
    assert.equal(frontmatterOfDoc(f.dir, INDEX_NAME)['open-questions'].length, 1);
    // An entry by the stage written past the gate still does not end the wait.
    addDecision(f.dir, { kind: 'answer', key: 'db', question: 'Which database?', answer: 'sqlite', by: 'stage' });
    assert.equal(waitForAnswers(f.dir, { keys: ['db'], callMs: 0, pollMs: 0, sleep: () => {} }).state, 'waiting');
    decideAdd(f.dir, { key: 'db', question: 'Which database?', answer: 'postgres' }, { by: 'delegate' });
    assert.equal(waitForAnswers(f.dir, { keys: ['db'], callMs: 0, pollMs: 0, sleep: () => {} }).state, 'answered');
    // Under another key, the stage records its own choice.
    decideAdd(f.dir, { key: 'db-driver', question: 'Which driver?', answer: 'pg' }, { by: 'stage' });
  } finally { f.done(); }
});

test('an issue is placed only by a reply of the driver or the session, and its reporter cannot close it unplaced', () => {
  const f = fixture();
  try {
    const id = post(f.dir, { by: 'implement:a', to: ['driver'], issue: true, text: 'stale page after logout' }).entry.id;
    post(f.dir, { by: 'implement:a', to: ['driver'], re: id, kind: 'info', text: 'placed: by me' });
    assert.equal(issuesOf(readTalk(f.dir))[0].placed, null);
    assert.throws(() => close(f.dir, 'implement:a', id, 'done'));
    post(f.dir, { by: 'driver', to: ['implement:a'], re: id, kind: 'info', text: 'placed: rung 1 → a — same file' });
    assert.notEqual(issuesOf(readTalk(f.dir))[0].placed, null);
    close(f.dir, 'implement:a', id, 'placed');
    assert.ok(issuesOf(readTalk(f.dir))[0].closed);
  } finally { f.done(); }
});
