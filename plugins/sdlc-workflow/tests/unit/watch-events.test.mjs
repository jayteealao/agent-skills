// The numbered events of the yolo watch (lib/watch-events.mjs): seq grows across writers, a torn
// last line waits for its end, a rotation keeps every place, and a restarted file reads from its start.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { appendWatchEvents, lastWatchSeq, readWatchAck, readWatchEventsAfter, writeWatchAck } from '../../lib/watch-events.mjs';
import { historyOf } from '../../lib/history.mjs';

const tmp = () => mkdtempSync(path.join(tmpdir(), 'sdlc-watch-events-'));

test('seq goes on from the higher of the writer and the file', () => {
  const dir = tmp();
  try {
    const file = path.join(dir, 'watch-events.jsonl');
    assert.equal(lastWatchSeq(file), 0);
    let mine = appendWatchEvents(file, [{ event: 'a' }, { event: 'b' }]);
    assert.equal(mine, 2);
    // Another watch (a replaced one, or the next one) writes in between.
    assert.equal(appendWatchEvents(file, [{ event: 'c' }], 0), 3);
    mine = appendWatchEvents(file, [{ event: 'd' }], mine);
    assert.equal(mine, 4);
    assert.deepEqual(readWatchEventsAfter(file, 0).events.map((e) => [e.seq, e.event]), [[1, 'a'], [2, 'b'], [3, 'c'], [4, 'd']]);
    assert.deepEqual(readWatchEventsAfter(file, 2).events.map((e) => e.seq), [3, 4]);
    assert.equal(readWatchEventsAfter(file, 4).seq, 4);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a torn last line is read once it ends', () => {
  const dir = tmp();
  try {
    const file = path.join(dir, 'watch-events.jsonl');
    appendWatchEvents(file, [{ event: 'a' }]);
    appendFileSync(file, '{"seq":2,"event":"st');
    let r = readWatchEventsAfter(file, 1);
    assert.deepEqual(r.events, []);
    assert.equal(r.seq, 1);
    appendFileSync(file, 'ale"}\n');
    r = readWatchEventsAfter(file, 1);
    assert.deepEqual(r.events.map((e) => e.event), ['stale']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a rotation moves old events to the history, and a reader behind it reads them from there', () => {
  const dir = tmp();
  try {
    const file = path.join(dir, 'watch-events.jsonl');
    const big = 'x'.repeat(1000);
    let seq = 0;
    for (let i = 0; i < 60; i++) seq = appendWatchEvents(file, [{ event: 'look-in', i, big }], seq, { keep: 10, maxBytes: 20 * 1024 });
    assert.equal(seq, 60);
    assert.ok(readWatchEventsAfter(historyOf(file), 0).events.length > 0, 'the old events moved to the history');
    const r = readWatchEventsAfter(file, 10);
    assert.equal(r.events.length, 50, 'no place is lost to the rotation');
    assert.equal(r.events[0].seq, 11);
    assert.deepEqual(readWatchEventsAfter(file, 55).events.map((e) => e.seq), [56, 57, 58, 59, 60]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a file that started again reads from its start', () => {
  const dir = tmp();
  try {
    const file = path.join(dir, 'watch-events.jsonl');
    writeFileSync(file, '{"seq":1,"event":"run-end"}\n');
    assert.deepEqual(readWatchEventsAfter(file, 40).events.map((e) => e.event), ['run-end']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the acknowledged cursor', () => {
  const root = tmp();
  try {
    assert.equal(readWatchAck(root, 'demo'), null);
    writeWatchAck(root, 'demo', 'E-1-2-3-4');
    assert.equal(readWatchAck(root, 'demo'), 'E-1-2-3-4');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
