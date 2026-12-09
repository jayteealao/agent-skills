// The issues that a placement left with the person and that no held question carries
// (lib/issue-asks.mjs): a held question, an answer or a closed issue takes an ask off the list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { addDecision } from '../../lib/decisions.mjs';
import { unheldAsks } from '../../lib/issue-asks.mjs';
import { scanQuestions } from '../../lib/question-lint.mjs';
import { INDEX_NAME, writeDoc } from '../../lib/records.mjs';
import { close, post } from '../../lib/talk.mjs';

const tmp = () => mkdtempSync(path.join(tmpdir(), 'sdlc-issue-asks-'));
const issue = (dir, key, placement) => writeDoc(dir, `05i-issue-${key}.md`, { frontmatter: { schema: 'sdlc/v1', type: 'issue-investigation', slug: 'demo', placement } });

test('a folder with no issue records, or none that asks, has no unheld asks', () => {
  const dir = tmp();
  try {
    assert.deepEqual(unheldAsks(path.join(dir, 'missing')), []);
    assert.deepEqual(unheldAsks(dir), []);
    issue(dir, 't1', { rung: 3, target: 'b', status: 'applied' });
    issue(dir, 't2', null);
    assert.deepEqual(unheldAsks(dir), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('an ask with no held question is listed, with its own question or the default one', () => {
  const dir = tmp();
  try {
    issue(dir, 't4', { rung: 7, status: 'ask', why: 'outside the confirmed scope' });
    issue(dir, 't5', { rung: 7, status: 'ask', ask: { question: 'Add the export to this run?', options: ['Yes', 'No'], recommended: 'No' } });
    const asks = unheldAsks(dir);
    assert.deepEqual(asks.map((a) => [a.issue, a.key, a.record]), [['T-4', 'issue-t4', '05i-issue-t4.md'], ['T-5', 'issue-t5', '05i-issue-t5.md']]);
    assert.match(asks[0].question, /outside the confirmed scope\): T-4: investigation 05i-issue-t4\.md/);
    // The default question and its options pass the question lint of wf.
    assert.deepEqual(scanQuestions([asks[0].question, ...asks[0].options]), []);
    assert.equal(asks[0].options.length, 3);
    assert.equal(asks[0].recommended, 'Leave it to a later packet or workflow');
    assert.deepEqual([asks[1].question, asks[1].options, asks[1].recommended], ['Add the export to this run?', ['Yes', 'No'], 'No']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a held question or an answer takes the ask off the list', () => {
  const dir = tmp();
  try {
    for (const k of ['t6', 't7', 't8', 't9']) issue(dir, k, { rung: 7, status: 'ask' });
    // Held: the index lists the question, as a key or as an entry.
    writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug: 'demo', 'open-questions': [{ key: 'issue-t6', question: 'where?' }, 'issue-t7'] } });
    // Answered.
    addDecision(dir, { key: 'issue-t8', question: 'Where does it go?', answer: 'Park it', by: 'stage' });
    assert.deepEqual(unheldAsks(dir).map((a) => a.issue), ['T-9']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the ask of an issue that the talk closed is not listed', () => {
  const dir = tmp();
  try {
    const { entry: m } = post(dir, { by: 'implement:a', text: 'the cache key leaves out the user', issue: true });
    const key = `t${String(m.id).replace(/\D/g, '')}`;
    issue(dir, key, { rung: 7, status: 'ask' });
    assert.deepEqual(unheldAsks(dir).map((a) => a.issue), [`T-${key.slice(1)}`]);
    close(dir, 'session', m.id, 'not a defect');
    assert.deepEqual(unheldAsks(dir), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
