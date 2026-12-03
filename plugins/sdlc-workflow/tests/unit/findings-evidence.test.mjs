// lib/findings-evidence.mjs: the hunks of a zero-context diff that meet the lines of a finding.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { hunksTouch } from '../../lib/findings-evidence.mjs';

const DIFF = [
  'diff --git a/src/db.js b/src/db.js',
  '--- a/src/db.js',
  '+++ b/src/db.js',
  '@@ -40 +40 @@ export function find(id) {',
  '-  return db.query(`SELECT * FROM t WHERE id = ${id}`);',
  '+  return db.query(\'SELECT * FROM t WHERE id = ?\', [id]);',
  '@@ -90,0 +91,2 @@',
  '+// a new line',
  '+// another',
].join('\n');

test('a hunk that changes the line of a finding, or a line within 3 of it, touches it', () => {
  assert.equal(hunksTouch(DIFF, 40), true);
  assert.equal(hunksTouch(DIFF, 43), true);
  assert.equal(hunksTouch(DIFF, 44), false);
  assert.equal(hunksTouch(DIFF, 12), false);
});

test('a hunk that only adds lines touches the place it adds them', () => {
  assert.equal(hunksTouch(DIFF, 92), true);
  assert.equal(hunksTouch(DIFF, 95), false);
});

test('no diff touches nothing', () => {
  assert.equal(hunksTouch('', 40), false);
});
