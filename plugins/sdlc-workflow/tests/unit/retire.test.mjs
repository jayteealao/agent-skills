import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { dueObligations, readObligations, triggerObligations } from '../../lib/project-records.mjs';
import { retireCheck, retireEvent, retireObligation } from '../../lib/retire.mjs';

test('retire-when: the event of one removal makes only that removal due', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'wf-retire-'));
  try {
    mkdirSync(path.join(root, '.ai'), { recursive: true });
    retireObligation(root, 'list', { key: 'p3', 'retire-when': { condition: 'no old calls' } });
    retireObligation(root, 'list', { key: 'p7', 'retire-when': { condition: 'the v1 clients are gone' } });
    assert.deepEqual(readObligations(root).map((e) => e.after), [retireEvent('list', 'p3'), retireEvent('list', 'p7')]);
    assert.deepEqual(triggerObligations(root, retireEvent('list', 'p3')).map((e) => e.source), ['list/work/p3']);
    assert.deepEqual(dueObligations(readObligations(root)).map((e) => e.source), ['list/work/p3']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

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
