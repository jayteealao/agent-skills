// runShell of lib/proc.mjs starts its command through shellOf (lib/agent-shell.mjs): the system
// shell by default, the agent's shell or a recorded shell on request. And the drift rule that
// keeps `shell: true` inside lib/agent-shell.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { gitBash, notFoundLine, PARENT_PATH_LINE } from '../../../lib/agent-shell.mjs';
import { pidAlive, runShell, shellSpec } from '../../../lib/proc.mjs';
import { lintShellTrue } from '../../../scripts/lint-drift.mjs';

const env = { PATH: 'C:\\bin' };
const BASH = 'C:\\Git\\bin\\bash.exe';

test('with no shell named, a command runs in the system shell: cmd.exe on Windows, /bin/sh elsewhere', () => {
  const w = shellSpec('dir /b', { env, platform: 'win32', bash: BASH });
  assert.deepEqual([w.file, w.args, w.shell, w.name], ['dir /b', [], true, 'cmd.exe']);
  const p = shellSpec('ls | wc -l', { env: { PATH: '/usr/bin' }, platform: 'linux' });
  assert.deepEqual([p.file, p.args, p.shell, p.name], ['ls | wc -l', [], true, '/bin/sh']);
  assert.equal(shellSpec('ls', { env, platform: 'win32', shell: 'system' }).name, 'cmd.exe');
});

test('the agent shell is a login Git Bash on Windows, cmd.exe with no Git Bash, and /bin/sh elsewhere', () => {
  const b = shellSpec('echo a | tr a A', { env, platform: 'win32', bash: BASH, shell: 'agent' });
  assert.deepEqual([b.file, b.args, b.shell, b.name], [BASH, ['-lc', `${PARENT_PATH_LINE}echo a | tr a A`], false, 'Git Bash (login)']);
  assert.equal(shellSpec('ls', { env, platform: 'win32', bash: null, shell: 'agent' }).name, 'cmd.exe');
  assert.equal(shellSpec('ls', { env: { PATH: '/usr/bin' }, platform: 'darwin', shell: 'agent' }).name, '/bin/sh');
});

test('a recorded shell name picks the same shell again, and a path names the bash to use', () => {
  assert.equal(shellSpec('ls', { env, platform: 'win32', bash: BASH, shell: 'cmd.exe' }).name, 'cmd.exe');
  assert.equal(shellSpec('ls', { env, platform: 'win32', bash: BASH, shell: 'Git Bash (login)' }).name, 'Git Bash (login)');
  assert.equal(shellSpec('ls', { env, platform: 'win32', bash: BASH, shell: '/bin/sh' }).name, 'Git Bash (login)', 'a command recorded under /bin/sh was written for a POSIX shell');
  const own = shellSpec('ls', { env, platform: 'win32', shell: 'D:\\tools\\bash.exe' });
  assert.deepEqual([own.file, own.name], ['D:\\tools\\bash.exe', 'Git Bash (login)']);
  assert.equal(shellSpec('ls', { env: { PATH: '/usr/bin' }, platform: 'linux', shell: 'Git Bash (login)' }).name, '/bin/sh');
});

test('an empty or unknown shell name is refused', () => {
  assert.throws(() => shellSpec('ls', { env, platform: 'win32', shell: '' }), /the shell is empty/);
  assert.throws(() => shellSpec('ls', { env, platform: 'win32', shell: 'zsh' }), /unknown shell "zsh"/);
  assert.throws(() => runShell('echo hi', { shell: 'fish' }), /unknown shell "fish"/);
});

test('runShell names the shell that ran the command', () => {
  const r = runShell('node -e "process.stdout.write(\'ok\')"');
  assert.deepEqual([r.status, r.stdout, r.shell], [0, 'ok', process.platform === 'win32' ? 'cmd.exe' : '/bin/sh']);
});

test('in the agent shell a POSIX command line runs, with its input', (t) => {
  if (process.platform === 'win32' && !gitBash()) { t.skip('no Git Bash on this machine'); return; }
  const r = runShell('tr a-z A-Z && echo done', { shell: 'agent', input: 'abc\n', timeoutMs: 60_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.stdout.split(/\r?\n/).filter(Boolean), ['ABC', 'done']);
  assert.equal(r.shell, process.platform === 'win32' ? 'Git Bash (login)' : '/bin/sh');
});

test('a command that the shell does not find ends with the not-found code of that shell', (t) => {
  const sys = runShell('wf-no-such-command-4f2a --x');
  assert.ok(notFoundLine(sys.status, sys.stderr), `status ${sys.status}: ${sys.stderr}`);
  assert.equal(sys.timedOut, false);
  if (process.platform === 'win32' && !gitBash()) { t.skip('no Git Bash on this machine'); return; }
  const ag = runShell('wf-no-such-command-4f2a --x', { shell: 'agent', timeoutMs: 60_000 });
  assert.equal(ag.status, 127, ag.stderr);
  assert.ok(notFoundLine(ag.status, ag.stderr));
});

test('in the agent shell a timeout ends the whole tree of the command', async (t) => {
  if (process.platform === 'win32' && !gitBash()) { t.skip('no Git Bash on this machine'); return; }
  const dir = mkdtempSync(join(tmpdir(), 'run-shell-agent-'));
  try {
    const pidFile = join(dir, 'grandchild.pid');
    const script = `const c = require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'inherit' }); require('fs').writeFileSync(${JSON.stringify(pidFile)}, String(c.pid)); setTimeout(() => {}, 60000);`;
    writeFileSync(join(dir, 'tree.js'), script);
    const t0 = Date.now();
    const r = runShell(`node tree.js`, { cwd: dir, shell: 'agent', timeoutMs: 4000 });
    assert.deepEqual([r.timedOut, r.status, r.error?.code], [true, null, 'ETIMEDOUT']);
    assert.ok(Date.now() - t0 < 40_000, `returned after ${Date.now() - t0} ms`);
    const grandchild = Number(readFileSync(pidFile, 'utf8'));
    const until = Date.now() + 5000;
    while (pidAlive(grandchild) && Date.now() < until) await new Promise((res) => setTimeout(res, 50));
    assert.equal(pidAlive(grandchild), false, 'the grandchild was ended too');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the drift rule refuses shell: true outside its allowlist, and reads a backticked name as prose', () => {
  const root = mkdtempSync(join(tmpdir(), 'lint-shell-'));
  try {
    mkdirSync(join(root, 'lib'));
    mkdirSync(join(root, 'scripts'));
    writeFileSync(join(root, 'lib', 'agent-shell.mjs'), 'spawn(c, { shell: true });\n');
    writeFileSync(join(root, 'scripts', 'run.mjs'), '// a `shell: true` here is prose\nconst a = 1;\nspawnSync(cmd, { cwd, shell:true });\nspawnSync(argv[0], argv.slice(1), { shell: false });\n');
    const found = lintShellTrue(root, ['lib/agent-shell.mjs']);
    assert.deepEqual(found.map((f) => [f.check, f.file, f.line]), [['shell', 'scripts/run.mjs', 3]]);
    assert.equal(lintShellTrue(root, []).length, 2);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('in the plugin tree only the allowed files start a command line with shell: true', () => {
  assert.deepEqual(lintShellTrue(), []);
});
