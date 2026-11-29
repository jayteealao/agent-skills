// `--args -` and `--args-file` give the fields of a call as JSON, so a free text reaches the
// record exactly, with no shell escape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { decisionsOf } from '../../lib/decisions.mjs';

const WF = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), 'scripts', 'wf.mjs');
const STATE = 'schema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\nupdated-at: "2026-11-01T10:00:00Z"\n';
const TEXT = "It's $HOME and `ls` -- don't stop! \"quoted\"";

function project() {
  const root = mkdtempSync(path.join(tmpdir(), 'wf-args-file-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(root, '.ai', 'sdlc-config.json'), '{}\n');
  writeFileSync(path.join(dir, 'state.yaml'), STATE);
  return { root, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}

const run = (args, input) => spawnSync(process.execPath, [WF, ...args], { input, encoding: 'utf8', env: { ...process.env, WF_ACTOR: 'implement:api' } });

test('a text with a quote, $, a backtick and ! goes through --args - and --args-file unchanged', () => {
  const p = project();
  try {
    let r = run(['decide', 'add', p.root, 'demo', '--args', '-'], JSON.stringify({ key: 'one', question: TEXT, answer: TEXT }));
    assert.equal(r.status, 0, r.stderr);
    const file = path.join(p.root, 'fields.json');
    writeFileSync(file, JSON.stringify({ key: 'two', question: TEXT, answer: 'from the line wins' }));
    r = run(['decide', 'add', p.root, 'demo', '--answer', TEXT, '--args-file', file]);
    assert.equal(r.status, 0, r.stderr);
    const got = Object.fromEntries(decisionsOf(p.dir).map((d) => [d.key, d]));
    assert.equal(got.one.question, TEXT);
    assert.equal(got.one.answer, TEXT);
    assert.equal(got.two.answer, TEXT, 'a field of the line wins over the JSON');
    assert.equal(run(['decide', 'add', p.root, 'demo', '--args', '-'], 'not json').status, 2);
  } finally { p.done(); }
});
