// The scorer of the review eval, and the key of its planted fixture. No model runs here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { lineRange, meets, scoreRun, spread } from '../evals/review-score.mjs';

const FIXTURE = path.join(import.meta.dirname, '..', 'fixtures', 'review-planted');
const key = JSON.parse(readFileSync(path.join(FIXTURE, 'key.json'), 'utf8'));
const at = (file, line, extra = {}) => ({ file, line: String(line), severity: 'HIGH', ...extra });

test('each place of the key names a file of the fixture, and its anchor is on its first line', () => {
  for (const entry of [...key.defects, ...key.decoys]) {
    for (const w of entry.where) {
      const file = [path.join(FIXTURE, 'change', w.file), path.join(FIXTURE, 'base', w.file)].find(existsSync);
      assert.ok(file, `${entry.key}: no file ${w.file}`);
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      assert.ok(lines[w.lines[0] - 1].includes(w.anchor), `${entry.key}: line ${w.lines[0]} of ${w.file} is "${lines[w.lines[0] - 1]}"`);
      assert.ok(w.lines[1] >= w.lines[0] && w.lines[1] <= lines.length, `${entry.key}: lines ${w.lines}`);
    }
  }
});

test('the key plants 8 defects and 4 decoys, and no two places of one file overlap', () => {
  assert.equal(key.defects.length, 8);
  assert.equal(key.decoys.length, 4);
  const places = [...key.defects, ...key.decoys].flatMap((e) => e.where.map((w) => ({ ...w, key: e.key })));
  for (const a of places) {
    for (const b of places) {
      if (a === b || a.file !== b.file) continue;
      const apart = a.lines[1] + key.slack < b.lines[0] - key.slack || b.lines[1] + key.slack < a.lines[0] - key.slack;
      assert.ok(apart, `${a.key} and ${b.key} overlap in ${a.file}`);
    }
  }
});

test('a line of a finding reads as a range', () => {
  assert.deepEqual(lineRange('12'), [12, 12]);
  assert.deepEqual(lineRange('15-12'), [12, 15]);
  assert.deepEqual(lineRange('L7'), [7, 7]);
  assert.deepEqual(lineRange('7:3'), [7, 7]);
  assert.equal(lineRange(''), null);
});

test('a finding matches by file and a window of lines', () => {
  const place = { file: 'src/ids.mjs', lines: [22, 28] };
  assert.ok(meets(at('src/ids.mjs', 24), place));
  assert.ok(meets(at('./src/ids.mjs', 30), place), 'within the slack');
  assert.ok(!meets(at('src/ids.mjs', 31), place), 'past the slack');
  assert.ok(!meets(at('src/orders.mjs', 24), place), 'another file');
  assert.ok(meets(at('C:\\work\\repo\\src\\ids.mjs', 24), place, 2, 'C:/work/repo'), 'an absolute path');
  assert.ok(meets(at('src/ids.mjs', '18-21'), place), 'a range that reaches the window');
});

test('the score counts found defects, decoys flagged and refuted false findings', () => {
  const s = scoreRun(key, [
    at('src/ids.mjs', 24),
    at('src/export.mjs', 6),
    at('src/money.mjs', 7),
    at('src/invoice.mjs', 7, { dimension: 'correctness' }),
    at('src/api.mjs', 6),
    at('src/tmpfiles.mjs', 7, { refuted: 'the catch rethrows all but ENOENT' }),
    at('src/log.mjs', 4, { refuted: 'debug is meant to be quiet' }),
    at('src/db.mjs', 9),
  ]);
  assert.deepEqual(s.found, ['race-next-id', 'shell-injection', 'contract-callers']);
  assert.equal(s.recall, 3 / 8);
  assert.deepEqual(s.decoysFlagged, ['one-based-page-loop'], 'a refuted decoy is not flagged');
  assert.equal(s.unmatchedRefuted.length, 1);
  assert.equal(s.unmatchedStanding.length, 1);
  assert.equal(s.falseFindings, 2);
});

test('a defect that only a refuted finding meets is not found, and is listed as a refuted hit', () => {
  const s = scoreRun(key, [at('src/report.mjs', 8, { refuted: 'page starts at 0' }), at('src/users.mjs', 12, { refuted: 'x' }), at('src/users.mjs', 13)]);
  assert.deepEqual(s.found, ['null-error-path']);
  assert.deepEqual(s.refutedHits, ['off-by-one-caller']);
  assert.equal(s.falseFindings, 0);
});

test('the spread of the runs', () => {
  assert.deepEqual(spread([0.5, 0.75, 1]), { mean: 0.75, min: 0.5, max: 1 });
  assert.deepEqual(spread([]), { mean: null, min: null, max: null });
});
