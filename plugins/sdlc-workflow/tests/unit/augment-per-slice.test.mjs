// The benchmark and tune augmentations run per slice. When every slice is planned up front, the
// index entry and the record frontmatter hold only the latest slice: a stage of another slice
// keys on its own targets and its own loop section, never on that shared state.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REF = path.join(PLUGIN_ROOT, 'skills', 'wf', 'reference');
const read = (rel) => readFileSync(path.join(REF, rel), 'utf8');
const rowOf = (text, type) => text.split('\n').find((l) => l.startsWith(`| \`${type}\``)) || '';

test('verify compares the benchmark targets of its slice that have no comparison row, whatever the mode', () => {
  const row = rowOf(read('verify/_augmentation.md'), 'benchmark');
  assert.match(row, /a target of this slice has no row in `## Comparison Results`/);
  assert.ok(!row.startsWith('| `benchmark` (mode: baseline)'), 'the row is not keyed on the mode that an earlier slice set');
});

test('implement reads the benchmark targets and the tune loop of its own slice', () => {
  const text = read('implement/_augment.md');
  assert.ok(!rowOf(text, 'benchmark').startsWith('| `benchmark` (mode: baseline)'));
  assert.match(rowOf(text, 'tune'), /`## Loop: <slice>` section, not the frontmatter/);
});
