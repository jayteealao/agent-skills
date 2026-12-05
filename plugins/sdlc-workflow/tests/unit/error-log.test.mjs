// Where a hook error goes (lib/error-log.mjs): always the machine log, and the per-repo log only
// in a repository that runs workflows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { hasWorkflows, hookErrorLogPath, logError } from '../../lib/error-log.mjs';

const tmp = () => mkdtempSync(path.join(tmpdir(), 'sdlc-error-log-'));
const lines = (file) => readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l));

test('the per-repo log sits in the view folder of the repository', () => {
  assert.equal(hookErrorLogPath(path.join('x', 'repo')), path.join('x', 'repo', '.ai', '_view', '.hook-errors.log'));
});

test('a repository with no workflows gets no per-repo log and no .ai folder', async () => {
  const root = tmp();
  const machine = path.join(tmp(), 'errors.log');
  try {
    assert.equal(hasWorkflows(root), false);
    const rec = await logError('hook-x', new Error('boom'), { projectRoot: root, machineLogPath: machine, context: { tool: 'Bash' } });
    assert.equal(rec.label, 'hook-x');
    assert.equal(rec.message, 'boom');
    assert.equal(rec.repoRoot, root);
    assert.match(rec.stack, /boom/);
    assert.deepEqual(rec.context, { tool: 'Bash' });
    assert.ok(!Number.isNaN(Date.parse(rec.at)));
    assert.deepEqual(lines(machine), [rec]);
    assert.equal(existsSync(path.join(root, '.ai')), false, 'no litter in a repo that never used workflows');
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(path.dirname(machine), { recursive: true, force: true });
  }
});

test('a repository with workflows gets the record in both logs; a thrown string is a message', async () => {
  const root = tmp();
  const machine = path.join(tmp(), 'errors.log');
  try {
    mkdirSync(path.join(root, '.ai', 'workflows'), { recursive: true });
    assert.equal(hasWorkflows(root), true);
    const rec = await logError('hook-y', 'plain text', { projectRoot: root, machineLogPath: machine });
    assert.equal(rec.message, 'plain text');
    assert.equal(rec.stack, null);
    assert.deepEqual(lines(machine), [rec]);
    assert.deepEqual(lines(hookErrorLogPath(root)), [rec]);
    // perRepo given by the caller wins over the folder test.
    await logError('hook-z', new Error('again'), { projectRoot: root, machineLogPath: machine, perRepo: false });
    assert.equal(lines(machine).length, 2);
    assert.equal(lines(hookErrorLogPath(root)).length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
    rmSync(path.dirname(machine), { recursive: true, force: true });
  }
});
