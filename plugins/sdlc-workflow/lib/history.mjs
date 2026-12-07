// The history files of the stores that grow with a run. A store over its size keeps what is still
// worked on, and the rest moves to a history file next to it (steps-history.jsonl,
// talk-history.jsonl, ...), in the same folder, so a records commit and a sync carry it as they
// carry the store. A reader with `--all` reads the history and the store together.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { appendRecord, writeFileAtomic } from './atomic-write.mjs';
import { withFileLock } from './file-lock.mjs';

/** The size of a JSON-lines store past which its old rows move to its history. */
export const HISTORY_ROTATE_BYTES = 32 * 1024;

/** The history file of a store: `steps.jsonl` → `steps-history.jsonl`. */
export const historyOf = (file) => String(file).replace(/(\.[a-z]+)$/i, '-history$1');

const sizeOf = (file) => { try { return statSync(file).size; } catch { return 0; } };

/** The rows of a JSON-lines file; a torn line is skipped. */
export function readJsonLines(file) {
  if (!existsSync(file)) return [];
  const rows = [];
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { rows.push(JSON.parse(line)); } catch { /* torn */ }
  }
  return rows;
}

/**
 * Move the old rows of a JSON-lines store to its history when the store is over `maxBytes`.
 * `isOld(row, rows)` says which rows go. The store keeps its other lines as they are, and a line
 * that a writer appended while the move ran stays in the store. Returns the count of rows moved.
 */
export function rotateJsonLines(file, isOld, { maxBytes = HISTORY_ROTATE_BYTES, history = historyOf(file) } = {}) {
  if (sizeOf(file) <= maxBytes) return 0;
  try {
    return withFileLock(file, () => {
      const text = readFileSync(file, 'utf8');
      const lines = text.split(/\r?\n/).filter((l) => l.trim());
      const rows = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } });
      const keep = [];
      const old = [];
      lines.forEach((l, i) => ((rows[i] && isOld(rows[i], rows)) ? old : keep).push(l));
      if (!old.length) return 0;
      appendRecord(history, `${old.join('\n')}\n`);
      // A line appended after the read stays in the store.
      const now = readFileSync(file, 'utf8');
      const tail = now.length > text.length ? now.slice(text.length) : '';
      writeFileAtomic(file, `${keep.length ? `${keep.join('\n')}\n` : ''}${tail.replace(/^\r?\n/, '')}`);
      return old.length;
    }, { waitMs: 2_000 });
  } catch { return 0; } // a store that another writer holds rotates on a later write
}

/** The history of a workflow's index: one note line in `index-history.jsonl` of `dir`. */
export const INDEX_HISTORY_FILE = 'index-history.jsonl';

export function appendHistoryNote(dir, text, stage, { now = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') } = {}) {
  appendRecord(join(dir, INDEX_HISTORY_FILE), `${JSON.stringify({ at: now, kind: 'note', text, stage })}\n`);
}
