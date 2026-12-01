// A test suite runs in the shell of a job and a step check: a login Git Bash on Windows, so a
// command such as `./gradlew test` works as it does in the agent's own shell. The result names
// the shell, and a failed suite whose shell did not find a command says so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { gitBash } from '../../lib/agent-shell.mjs';
import { runSuiteLogged } from '../../lib/run-files.mjs';

const bash = process.platform !== 'win32' || Boolean(gitBash());

function project() {
  const root = mkdtempSync(path.join(tmpdir(), 'suite-shell-'));
  // A wrapper script in the form of gradlew: a POSIX script with no extension.
  writeFileSync(path.join(root, 'gradlew'), '#!/bin/sh\necho "wrapper ran $1"\n', { mode: 0o755 });
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('a suite runs ./gradlew in the POSIX shell, and the result names the shell', { skip: !bash && 'no Git Bash on this machine' }, () => {
  const p = project();
  try {
    const r = runSuiteLogged(p.root, 'fast', './gradlew test');
    assert.equal(r.status, 0, r.tail);
    assert.equal(r.shell, process.platform === 'win32' ? 'Git Bash (login)' : '/bin/sh');
    assert.equal(r.notFound, undefined);
  } finally { p.done(); }
});

test('a suite whose shell did not find its command names the missing command', () => {
  const p = project();
  try {
    const r = runSuiteLogged(p.root, 'fast', 'no-such-tool-for-a-suite-xyz --run');
    assert.notEqual(r.status, 0);
    assert.ok(r.shell);
    assert.match(r.notFound ?? '', /no-such-tool-for-a-suite-xyz|exit (127|9009)/);
  } finally { p.done(); }
});

test('in Git Bash a suite command that starts with a Windows path runs', { skip: (process.platform !== 'win32' || !bash) && 'Windows with Git Bash only' }, () => {
  const p = project();
  try {
    const r = runSuiteLogged(p.root, 'fast', `${path.join(p.root, 'gradlew')} check`);
    assert.equal(r.status, 0, r.tail);
    assert.equal(r.notFound, undefined);
  } finally { p.done(); }
});
