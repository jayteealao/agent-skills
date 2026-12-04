// The numbered events of the yolo watch: <root>/.ai/run/<slug>/watch-events.jsonl. The watch
// (scripts/yolo-watch.mjs) appends each event that it sends to the session, in every mode, with a
// `seq` that only grows. A reader keeps its place by `seq`, not by bytes, so a rotation of the file
// loses no place. `.watch-cursor` beside it holds the cursor of the last wait that the session
// made on the watch: a wait with no cursor starts there, so a session that lost its wait asks again
// and misses nothing.
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';

import { appendRecord, writeFileAtomic } from './atomic-write.mjs';
import { historyOf, readJsonLines, rotateJsonLines } from './history.mjs';
import { runDir } from './records-root.mjs';

export const WATCH_EVENTS_FILE = 'watch-events.jsonl';
export const WATCH_CURSOR_FILE = '.watch-cursor';
/** The size past which the old events move to watch-events-history.jsonl. */
export const WATCH_ROTATE_BYTES = 256 * 1024;
/** The newest events that a rotation keeps in the file. */
export const WATCH_KEEP = 200;
const TAIL_BYTES = 64 * 1024;

export const watchEventsPath = (root, slug) => join(runDir(root, slug), WATCH_EVENTS_FILE);
export const watchCursorPath = (root, slug) => join(runDir(root, slug), WATCH_CURSOR_FILE);

const seqOf = (row) => (row && Number.isInteger(row.seq) ? row.seq : null);

/** The rows of the last `len` bytes of a file; a first line cut by the window and a torn last line are left out. */
function tailRows(fd, size, len) {
  const buf = Buffer.alloc(len);
  readSync(fd, buf, 0, len, size - len);
  const text = buf.toString('utf8');
  const lines = text.split('\n');
  // The last piece has no newline: a line still being written, or nothing.
  lines.pop();
  if (len < size) lines.shift();
  const rows = [];
  for (const l of lines) {
    if (!l.trim()) continue;
    try { const r = JSON.parse(l); if (seqOf(r) !== null) rows.push(r); } catch { /* a torn line */ }
  }
  return rows;
}

/** The rows of the file from its end back to the first row at or below `afterSeq` (all of it for null). */
function rowsBack(file, afterSeq) {
  let fd;
  try { fd = openSync(file, 'r'); } catch { return { rows: [], whole: true }; }
  try {
    const size = fstatSync(fd).size;
    if (!size) return { rows: [], whole: true };
    for (let len = Math.min(size, TAIL_BYTES); ; len = Math.min(size, len * 4)) {
      const rows = tailRows(fd, size, len);
      const first = rows.length ? seqOf(rows[0]) : null;
      if (len >= size) return { rows, whole: true };
      if (afterSeq !== null && first !== null && first <= afterSeq + 1) return { rows, whole: false };
    }
  } finally { closeSync(fd); }
}

/** The highest `seq` of the file, or 0. */
export function lastWatchSeq(file) {
  let fd;
  try { fd = openSync(file, 'r'); } catch { return 0; }
  try {
    const size = fstatSync(fd).size;
    for (let len = Math.min(size, TAIL_BYTES); len > 0; len = Math.min(size, len * 4)) {
      const rows = tailRows(fd, size, len);
      if (rows.length) return Math.max(...rows.map(seqOf));
      if (len >= size) break;
    }
    return 0;
  } finally { closeSync(fd); }
}

/**
 * Append events with the next numbers. `from` is the last `seq` that the writer gave; a higher one
 * in the file (a watch that replaced it, or one that ran before) wins. Returns the last `seq` given.
 */
export function appendWatchEvents(file, events, from = 0, { keep = WATCH_KEEP, maxBytes = WATCH_ROTATE_BYTES } = {}) {
  if (!events.length) return from;
  let seq = Math.max(Number(from) || 0, lastWatchSeq(file));
  const top = seq + events.length;
  rotateJsonLines(file, (r) => (seqOf(r) ?? 0) <= top - keep, { maxBytes });
  const text = events.map((ev) => { seq += 1; return `${JSON.stringify({ seq, ...ev })}\n`; }).join('');
  appendRecord(file, text);
  return seq;
}

/**
 * The events with a `seq` above `afterSeq`, oldest first, and the newest `seq` read. A file whose
 * newest `seq` is below `afterSeq` was started again: it is read from its start. Events that a
 * rotation moved to the history are read from there.
 */
export function readWatchEventsAfter(file, afterSeq) {
  const after = Number(afterSeq) || 0;
  let { rows, whole } = rowsBack(file, after);
  const last = rows.length ? seqOf(rows.at(-1)) : 0;
  const from = last < after ? 0 : after;
  if (whole && rows.length && seqOf(rows[0]) > from + 1 && existsSync(historyOf(file))) {
    rows = [...readJsonLines(historyOf(file)).filter((r) => seqOf(r) !== null && seqOf(r) < seqOf(rows[0])), ...rows];
  }
  const events = rows.filter((r) => seqOf(r) > from);
  return { events, seq: Math.max(from, last, ...events.map(seqOf)) };
}

/** The cursor of the last wait of the session on the watch, or null. */
export function readWatchAck(root, slug) {
  try { return readFileSync(watchCursorPath(root, slug), 'utf8').trim() || null; } catch { return null; }
}

export function writeWatchAck(root, slug, cursor) {
  writeFileAtomic(watchCursorPath(root, slug), `${cursor}\n`);
}

export const WATCH_WAIT_FILE = '.watch-wait';
export const watchWaitPath = (root, slug) => join(runDir(root, slug), WATCH_WAIT_FILE);

/**
 * Start a wait of the session on the watch: its mark, which replaces the mark of the wait before.
 * The session has one watch wait. A wait that a host still holds after the session started a new
 * one (a reload of the server, a lost turn) is a stale wait: its Task ends as cancelled, so each
 * event reaches the session once.
 */
export function startWatchWait(root, slug, now = Date.now()) {
  const prev = readWatchWait(root, slug);
  const last = prev ? parseInt(prev, 36) : 0;
  const mark = (Number.isFinite(last) && now <= last ? last + 1 : now).toString(36);
  writeFileAtomic(watchWaitPath(root, slug), `${mark}\n`);
  return mark;
}

/** The mark of the newest wait of the session on the watch, or null. */
export function readWatchWait(root, slug) {
  try { return readFileSync(watchWaitPath(root, slug), 'utf8').trim() || null; } catch { return null; }
}
