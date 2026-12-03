// The shell of an agent's command: Git Bash on Windows when it is there, and the line of a shell
// that did not find a command.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';

import { PARENT_PATH_ENV, PARENT_PATH_LINE, gitBash, notFoundLine, posixLeadingPath, shellOf } from '../../../lib/agent-shell.mjs';

test('on Windows a command line runs in a login Git Bash in the folder of the call; with no Git Bash, in cmd.exe', () => {
  const env = { PATH: 'C:\\bin' };
  const b = shellOf('echo "a b" | tr a-z A-Z', { env, platform: 'win32', bash: 'C:\\Git\\bin\\bash.exe' });
  assert.deepEqual([b.file, b.args, b.shell, b.name], ['C:\\Git\\bin\\bash.exe', ['-lc', `${PARENT_PATH_LINE}echo "a b" | tr a-z A-Z`], false, 'Git Bash (login)']);
  assert.equal(b.env.CHERE_INVOKING, '1');
  assert.equal(b.env[PARENT_PATH_ENV], b.env.PATH, 'the login shell gets the PATH of the caller to add back');
  assert.equal(b.env.PATH.split(';')[0], dirname(process.execPath), 'the node of wf comes first');
  const c = shellOf('dir', { env, platform: 'win32', bash: null });
  assert.deepEqual([c.file, c.shell, c.name], ['dir', true, 'cmd.exe']);
  assert.equal(shellOf('ls', { env, platform: 'linux' }).name, '/bin/sh');
});

test('a tool on the PATH of the caller is found in the login shell too', (t) => {
  const bash = process.platform === 'win32' ? gitBash() : '/bin/sh';
  if (!bash) { t.skip('no Git Bash on this machine'); return; }
  const dir = mkdtempSync(join(tmpdir(), 'sdlc-fake-tool-'));
  try {
    const tool = join(dir, 'wf-fake-tool');
    writeFileSync(tool, '#!/bin/sh\necho fake-tool-ran\n');
    chmodSync(tool, 0o755);
    const key = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
    // A profile that sets the PATH again (MSYS2_PATH_TYPE=minimal does) drops the PATH of the caller.
    const sh = shellOf('wf-fake-tool', { env: { ...process.env, MSYS2_PATH_TYPE: 'minimal', [key]: `${dir}${delimiter}${process.env[key]}` } });
    const r = spawnSync(sh.file, sh.args, { shell: sh.shell, env: sh.env, encoding: 'utf8', windowsHide: true, timeout: 60_000 });
    assert.equal(r.stdout.trim(), 'fake-tool-ran', r.stderr);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('in Git Bash a command line that starts with a Windows path names it in the form of bash', () => {
  assert.equal(posixLeadingPath('C:\\work\\app\\gradlew.bat test --info'), '/c/work/app/gradlew.bat test --info');
  assert.equal(posixLeadingPath('"C:\\Program Files\\Tool\\run.exe" a\\b'), '"/c/Program Files/Tool/run.exe" a\\b', 'the rest of the line is kept');
  assert.equal(posixLeadingPath("  'D:/x/y.sh' z"), "  '/d/x/y.sh' z");
  for (const s of ['./gradlew test', 'npm test', 'echo C:\\x', '/c/x/y']) assert.equal(posixLeadingPath(s), s);
  const env = { PATH: 'C:\\bin' };
  assert.deepEqual(shellOf('C:\\a\\gradlew.bat build', { env, platform: 'win32', bash: 'C:\\Git\\bin\\bash.exe' }).args, ['-lc', `${PARENT_PATH_LINE}/c/a/gradlew.bat build`]);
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
