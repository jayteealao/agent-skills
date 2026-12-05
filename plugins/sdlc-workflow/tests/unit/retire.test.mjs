import { test } from 'node:test';
import assert from 'node:assert/strict';
import { retireCheck } from '../../lib/retire.mjs';

const ran = (stdout, status = 0) => () => ({ status, stdout, stderr: '' });

test('retire-when: the consumers the check lists are left, the accepted ones do not count', () => {
  const r = retireCheck('.', { condition: 'no old calls', check: 'x', accepted: ['batch-job'] }, { run: ran('web\nbatch-job\n') });
  assert.deepEqual(r.left, ['web']);
  assert.equal(r.met, false);
  assert.equal(retireCheck('.', { condition: 'c', check: 'x', accepted: ['web'] }, { run: ran('web\n') }).met, true);
});

test('retire-when: with no check, or a failing one, zero traffic is never assumed', () => {
  assert.equal(retireCheck('.', { condition: 'c' }).met, false);
  assert.equal(retireCheck('.', { condition: 'c', held: 'the person says the logs are empty' }).met, true);
  const failed = retireCheck('.', { condition: 'c', check: 'x' }, { run: ran('', 2) });
  assert.equal(failed.met, false);
  assert.equal(failed.known, false);
  assert.match(failed.error, /exited 2/);
});
