// The shell of an agent's command: Git Bash on Windows when it is there, and the line of a shell
// that did not find a command.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname } from 'node:path';

import { gitBash, notFoundLine, posixLeadingPath, shellOf } from '../../../lib/agent-shell.mjs';

test('on Windows a command line runs in a login Git Bash in the folder of the call; with no Git Bash, in cmd.exe', () => {
  const env = { PATH: 'C:\\bin' };
  const b = shellOf('echo "a b" | tr a-z A-Z', { env, platform: 'win32', bash: 'C:\\Git\\bin\\bash.exe' });
  assert.deepEqual([b.file, b.args, b.shell, b.name], ['C:\\Git\\bin\\bash.exe', ['-lc', 'echo "a b" | tr a-z A-Z'], false, 'Git Bash (login)']);
  assert.equal(b.env.CHERE_INVOKING, '1');
  assert.equal(b.env.PATH.split(';')[0], dirname(process.execPath), 'the node of wf comes first');
  const c = shellOf('dir', { env, platform: 'win32', bash: null });
  assert.deepEqual([c.file, c.shell, c.name], ['dir', true, 'cmd.exe']);
  assert.equal(shellOf('ls', { env, platform: 'linux' }).name, '/bin/sh');
});

test('in Git Bash a command line that starts with a Windows path names it in the form of bash', () => {
  assert.equal(posixLeadingPath('C:\\work\\app\\gradlew.bat test --info'), '/c/work/app/gradlew.bat test --info');
  assert.equal(posixLeadingPath('"C:\\Program Files\\Tool\\run.exe" a\\b'), '"/c/Program Files/Tool/run.exe" a\\b', 'the rest of the line is kept');
  assert.equal(posixLeadingPath("  'D:/x/y.sh' z"), "  '/d/x/y.sh' z");
  for (const s of ['./gradlew test', 'npm test', 'echo C:\\x', '/c/x/y']) assert.equal(posixLeadingPath(s), s);
  const env = { PATH: 'C:\\bin' };
  assert.deepEqual(shellOf('C:\\a\\gradlew.bat build', { env, platform: 'win32', bash: 'C:\\Git\\bin\\bash.exe' }).args, ['-lc', '/c/a/gradlew.bat build']);
  assert.equal(shellOf('C:\\a\\gradlew.bat build', { env, platform: 'win32', bash: null }).file, 'C:\\a\\gradlew.bat build', 'cmd.exe takes the Windows form');
});

test('SDLC_SHELL names the bash, or cmd for cmd.exe; else Git Bash is found next to git', () => {
  assert.equal(gitBash({ env: { SDLC_SHELL: 'D:\\bash.exe' } }), 'D:\\bash.exe');
  assert.equal(gitBash({ env: { SDLC_SHELL: 'cmd' } }), null);
  const found = gitBash({ env: {}, where: () => 'C:\\Tools\\Git\\cmd\\git.exe\r\n', exists: (p) => p === 'C:\\Tools\\Git\\bin\\bash.exe' });
  assert.equal(found, 'C:\\Tools\\Git\\bin\\bash.exe');
  assert.equal(gitBash({ env: {}, where: () => '', exists: () => false }), null);
});

test('a command that the shell did not find is named; words of a test suite are not', () => {
  for (const line of ['/usr/bin/bash: line 1: rg: command not found', 'check.sh: line 3: fd: command not found', 'sh: 1: rg: not found', "'rg' is not recognized as an internal or external command,"]) {
    assert.equal(notFoundLine(0, `before\n${line}\nafter`), line);
  }
  for (const text of ['  ✖ says x: command not found when missing', 'ok 1 - command not found handled', '']) assert.equal(notFoundLine(0, text), null);
  assert.match(notFoundLine(127, ''), /exit 127/);
  assert.match(notFoundLine(9009, ''), /exit 9009/);
  assert.equal(notFoundLine(1, 'a test failed'), null);
});
