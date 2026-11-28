// The stores that grow with a run move their old rows to a history file next to them when they
// pass their size, and a reader of the whole (`--all`, readSteps, readTalk) still reads every row.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { DECISIONS_HISTORY_FILE, DECISIONS_ROTATE_BYTES, addDecision, decisionsOf, readDecisions } from '../../lib/decisions.mjs';
import { HISTORY_ROTATE_BYTES } from '../../lib/history.mjs';
import { lastRunEndAt } from '../../lib/stop-request.mjs';
import { appendStep, readSteps } from '../../lib/steps.mjs';
import { close, post, readTalk, talkPath } from '../../lib/talk.mjs';
import { appendJournalLine, rotateCommentary } from '../../scripts/yolo-watch.mjs';

const words = (n) => 'the retry loop keeps the request id and the backoff grows '.repeat(Math.ceil(n / 58)).slice(0, n);
const size = (f) => (existsSync(f) ? statSync(f).size : 0);

function folder() {
  const dir = mkdtempSync(join(tmpdir(), 'wf-history-'));
  mkdirSync(dir, { recursive: true });
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}

test('decisions: a store over its size moves the superseded entries to the history, ids go on, and --all reads both', () => {
  const f = folder();
  try {
    for (let i = 0; i < 90; i += 1) addDecision(f.dir, { key: `k${i % 3}`, answer: `${i} ${words(400)}`, by: 'stage' });
    assert.ok(existsSync(join(f.dir, DECISIONS_HISTORY_FILE)), 'the history is written');
    assert.ok(size(join(f.dir, 'decisions.yaml')) < DECISIONS_ROTATE_BYTES + 2_000);
    assert.ok(readDecisions(f.dir).length < 90, 'the store keeps fewer entries');
    assert.deepEqual(decisionsOf(f.dir).filter((e) => !e['superseded-by']).map((e) => e.key).sort(), ['k0', 'k1', 'k2'], 'the live entries stay in the store');
    assert.equal(decisionsOf(f.dir, { all: true }).length, 90, 'the store and the history hold every entry');
    const next = addDecision(f.dir, { key: 'new', answer: 'yes', by: 'stage' });
    assert.equal(next.entry.id, 'D-091', 'an id is never given twice');
  } finally { f.done(); }
});

test('steps: the rows of a complete slice move to the history when the store is large, and readSteps reads them all', () => {
  const f = folder();
  try {
    let rows = 0;
    for (let n = 1; size(join(f.dir, 'steps.jsonl')) <= HISTORY_ROTATE_BYTES; n += 1) {
      appendStep(f.dir, { slice: 'a', event: 'start', step: n, title: words(300) });
      appendStep(f.dir, { slice: 'a', event: 'done', step: n, noChange: true });
      appendStep(f.dir, { slice: 'b', event: 'start', step: n, title: 'b' });
      rows += 3;
    }
    appendStep(f.dir, { slice: 'a', event: 'complete' });
    rows += 1;
    const store = readFileSync(join(f.dir, 'steps.jsonl'), 'utf8');
    assert.doesNotMatch(store, /"slice":"a"/, 'the rows of the complete slice left the store');
    assert.match(store, /"slice":"b"/, 'an open slice keeps its rows');
    assert.equal(readSteps(f.dir).length, rows, 'readSteps reads the history and the store');
  } finally { f.done(); }
});

test('talk: a close moves the closed threads of a large log to the history, and readTalk reads them all', () => {
  const f = folder();
  try {
    for (let i = 0; size(talkPath(f.dir)) <= HISTORY_ROTATE_BYTES; i += 1) {
      post(f.dir, { by: 'implement:a', to: ['b'], kind: 'info', text: words(400) }, { now: 1_000 + i });
    }
    const before = readTalk(f.dir).length;
    const msgs = readTalk(f.dir).filter((e) => e.ev === 'post').map((e) => e.id);
    close(f.dir, 'session', msgs[0], 'handled');
    close(f.dir, 'session', msgs[1], 'handled');
    assert.ok(existsSync(join(f.dir, 'talk-history.jsonl')), 'the closed threads moved');
    const log = readFileSync(talkPath(f.dir), 'utf8');
    assert.ok(!log.includes(`"id":"${msgs[0]}"`), 'a closed thread left the log');
    assert.ok(log.includes(`"id":"${msgs.at(-1)}"`), 'an open thread stays');
    assert.equal(readTalk(f.dir).length, before + 2, 'readTalk reads the history and the log');
  } finally { f.done(); }
});

test('journal and commentary: the first line of a new run moves the earlier runs to the history; the last run end is still found', () => {
  const f = folder();
  try {
    const file = join(f.dir, '.driver-journal.jsonl');
    let seq = 0;
    while (!existsSync(file) || size(file) <= HISTORY_ROTATE_BYTES) {
      appendJournalLine(file, null, { run: 'r1', seq: seq, event: 'agent-start', agent: 'plan:a', reason: words(300) }, 1_000 + seq);
      seq += 1;
    }
    appendJournalLine(file, null, { run: 'r1', seq, event: 'run-end' }, 5_000_000);
    writeFileSync(join(f.dir, 'commentary.md'), words(HISTORY_ROTATE_BYTES + 100));
    appendJournalLine(file, null, { run: 'r2', seq: 0, event: 'run-start' }, 6_000_000);
    const journal = readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.deepEqual(journal.map((l) => l.run), ['r2'], 'the journal holds the new run');
    const history = readFileSync(join(f.dir, '.driver-journal-history.jsonl'), 'utf8').trim().split('\n');
    assert.equal(history.length, seq + 1, 'the history holds every line of the earlier run');
    assert.equal(lastRunEndAt(file), 5_000_000, 'the end of the run before is read from the history');
    assert.ok(!existsSync(join(f.dir, 'commentary.md')) && existsSync(join(f.dir, 'commentary-history.md')), 'the large commentary moved');
    assert.equal(rotateCommentary(join(f.dir, 'commentary.md')), false, 'no commentary: nothing to move');
  } finally { f.done(); }
});
