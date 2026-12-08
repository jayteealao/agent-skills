import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WRAPPER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../skills/wf/scripts/campaign.mjs');

test('the skill campaign script ends with the exit code of the command, not a crash', () => {
  const r = spawnSync(process.execPath, [WRAPPER, 'check', path.join(path.dirname(WRAPPER), 'no-such-list')], { encoding: 'utf8' });
  assert.doesNotMatch(r.stderr, /ERR_INVALID_ARG_TYPE|must be of type number/);
  assert.equal(typeof r.status, 'number');
  assert.notEqual(r.status, null);
});
