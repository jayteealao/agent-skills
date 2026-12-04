// The shell of a command that an agent wrote: a talk job and a step check run it. Every example of
// the docs is a POSIX command line (a pipe, &&, `timeout`, `bash`), and an agent's own shell on
// Windows is Git Bash. So on Windows the command runs in a login Git Bash, which reads the
// profile of the person (fnm, ~/.local/bin and the rest of the PATH of the agent's shell), and
// the result names the shell. With no Git Bash, cmd.exe runs it, and the result says so.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, win32 } from 'node:path';

/** The exit codes of a command that the shell did not find: 127 in a POSIX shell, 9009 in cmd.exe. */
export const NOT_FOUND_CODES = Object.freeze(new Set([127, 9009]));
/**
 * The whole line that a shell prints when it did not find a command, and only that line: bash
 * (`bash: line 1: rg: command not found`, `check.sh: line 3: rg: command not found`), sh
 * (`sh: 1: rg: not found`) and cmd.exe (`'rg' is not recognized as an internal or external
 * command,`). A test suite that prints those words inside its own lines does not match.
 */
export const NOT_FOUND_RE = /^(?:(?:[^\s:]|[A-Za-z]:[\\/])+: (?:line \d+: )?[^\s:]+: command not found|(?:[^\s:]+: )?\d+: [^\s:]+: not found|'[^'\r\n]+' is not recognized as an internal or external command,?)\r?$/m;

let cached;

/** The bash of Git for Windows, or null. `SDLC_SHELL` names another bash, or `cmd` for cmd.exe. */
export function gitBash({ env = process.env, exists = existsSync, where = () => spawnSync('where', ['git'], { encoding: 'utf8', windowsHide: true }).stdout ?? '' } = {}) {
  const own = String(env.SDLC_SHELL ?? '').trim();
  if (own) return own.toLowerCase() === 'cmd' ? null : own;
  if (cached !== undefined && env === process.env) return cached;
  const fromGit = where().split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    .map((g) => win32.join(win32.dirname(win32.dirname(g)), 'bin', 'bash.exe'));
  const roots = [env.ProgramFiles, env['ProgramFiles(x86)'], env.LOCALAPPDATA && win32.join(env.LOCALAPPDATA, 'Programs')].filter(Boolean);
  const found = [...fromGit, ...roots.map((r) => win32.join(r, 'Git', 'bin', 'bash.exe'))].find((p) => exists(p)) ?? null;
  if (env === process.env) cached = found;
  return found;
}

// A command line that starts with a Windows path: an optional quote, a drive, a separator, and the
// rest of the path up to the closing quote or, with no quote, the first space.
const LEADING_WIN_PATH = /^(\s*)(?:(["'])([A-Za-z]):[\\/]([^"']*)\2|([A-Za-z]):[\\/]([^\s"']*))/;

/**
 * The command line with a leading Windows path in the form of Git Bash: `C:\tools\gradlew.bat test`
 * becomes `/c/tools/gradlew.bat test`. bash reads a backslash as an escape, so the Windows form
 * names no file there (exit 127). The rest of the line is kept as it is.
 */
export function posixLeadingPath(command) {
  const s = String(command);
  const m = LEADING_WIN_PATH.exec(s);
  if (!m) return s;
  const [all, lead, quote, qDrive, qRest, drive, rest] = m;
  const posix = `/${(qDrive ?? drive).toLowerCase()}/${(qRest ?? rest).replace(/\\/g, '/')}`;
  return `${lead}${quote ? `${quote}${posix}${quote}` : posix}${s.slice(all.length)}`;
}

/** The PATH of the caller, for the login shell to add back after its profile. */
export const PARENT_PATH_ENV = 'WF_PARENT_PATH';
/** The line that adds the PATH of the caller after the PATH of the profile; it runs before the command. */
export const PARENT_PATH_LINE = `PATH="$PATH:$(cygpath -u -p "$${PARENT_PATH_ENV}" 2>/dev/null)"\n`;

/**
 * How to start one command line: `{ file, args, shell, env, name }` for spawn and spawnSync.
 * `name` is the shell that runs it. The node that runs wf comes first on the PATH, so `node` is
 * found where the agent's shell would find it. In Git Bash, a leading Windows path is written in
 * the form of bash (posixLeadingPath).
 */
export function shellOf(command, { env = process.env, platform = process.platform, bash = undefined } = {}) {
  const sep = platform === 'win32' ? ';' : ':';
  const key = Object.keys(env).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH';
  const withNode = { ...env, [key]: [dirname(process.execPath), env[key]].filter(Boolean).join(sep) };
  if (platform !== 'win32') return { file: String(command), args: [], shell: true, env: withNode, name: '/bin/sh' };
  const b = bash === undefined ? gitBash({ env }) : bash;
  // CHERE_INVOKING keeps the login shell in the folder of the call: without it, the profile goes home.
  // A profile can set the PATH again and drop the PATH of the caller (MSYS2_PATH_TYPE=minimal does):
  // the folders of the caller come back after the ones of the profile, so the profile still wins.
  if (b) return { file: b, args: ['-lc', `${PARENT_PATH_LINE}${posixLeadingPath(command)}`], shell: false, env: { ...withNode, CHERE_INVOKING: '1', [PARENT_PATH_ENV]: withNode[key] }, name: 'Git Bash (login)' };
  return { file: String(command), args: [], shell: true, env: withNode, name: 'cmd.exe' };
}

/** The line of an output that says a command was not found, or null. A check with one proves nothing. */
export function notFoundLine(status, text) {
  const m = NOT_FOUND_RE.exec(String(text ?? ''));
  if (m) return m[0].trim().slice(0, 200);
  return NOT_FOUND_CODES.has(status) ? `exit ${status}: the shell did not find a command` : null;
}
