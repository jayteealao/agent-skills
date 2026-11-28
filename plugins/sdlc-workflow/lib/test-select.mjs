// The tests of the changed files: the command that reruns only them, for the runner of the
// test profile. `wf.mjs profile affected` prints it; a fix loop and a partly covered suite
// (lib/suite-runs.mjs) rerun with it, never with the whole suite.
//
//   cargo     the crates that hold the files: `cargo test -p <crate> ...`
//   nextest   the same crates: `cargo nextest run --no-fail-fast -p <crate> ...`. `-p` limits
//             the build to those crates; a filter expression over every test binary builds the
//             whole workspace first
//   gradle    `:<module>:<task> --tests <class>` for the test classes of the files; a module
//             with a changed file and no matching test class runs its whole task
//   node      `node --test <the test files that import a changed file, and the changed tests>`
//   other     the `affected` command of the profile, with SDLC_BASE and SDLC_CHANGED_FILES set
//
// Every suite run gets SDLC_BASE, the commit before the first step of the slice, and
// SDLC_CHANGED_FILES, the files changed from it, one per line (`suiteEnv`).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { isProseFile, runningStage } from './suite-runs.mjs';
import { workflowDir } from './records-root.mjs';

const git = (root, args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
const slash = (p) => String(p ?? '').replace(/\\/g, '/').replace(/^\.\//, '');
const quote = (s) => (/^[A-Za-z0-9_./:@*-]+$/.test(s) ? s : `"${String(s).replace(/"/g, '\\"')}"`);

/** The runner that a suite command uses. */
export function runnerOf(command) {
  const c = String(command ?? '');
  if (/\bcargo\s+nextest\b/.test(c)) return 'nextest';
  if (/\bcargo\s+(?:\+\S+\s+)?test\b/.test(c)) return 'cargo';
  if (/(?:^|[\s/\\])(?:gradlew(?:\.bat)?|gradle)\b/.test(c)) return 'gradle';
  if (/\bnode\s+(?:\S+\s+)*--test\b/.test(c)) return 'node';
  return null;
}

// The tracked files of the repo: the test files and the manifests are found among them.
function trackedFiles(root) {
  const r = git(root, ['ls-files', '-z']);
  return r.status === 0 ? r.stdout.split('\0').filter(Boolean).map(slash) : [];
}

// The nearest folder above `file` (or the root) that holds one of `names`, relative to the root.
function nearestWith(root, file, names) {
  let dir = dirname(slash(file));
  for (;;) {
    for (const n of names) if (existsSync(join(root, dir === '.' ? '' : dir, n))) return dir === '.' ? '' : dir;
    if (dir === '.' || dir === '' || dir === '/') return null;
    const up = dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

// The package name of a Cargo.toml, or null for a virtual workspace manifest.
function crateName(root, dir) {
  try {
    const text = readFileSync(join(root, dir, 'Cargo.toml'), 'utf8');
    const pkg = /^\[package\]([^]*?)(?=^\[|(?![^]))/m.exec(text);
    return pkg ? /^\s*name\s*=\s*"([^"]+)"/m.exec(pkg[1])?.[1] ?? null : null;
  } catch { return null; }
}

function cargoCrates(root, files) {
  const crates = new Set();
  let unknown = false;
  for (const f of files) {
    const dir = nearestWith(root, f, ['Cargo.toml']);
    const name = dir == null ? null : crateName(root, dir);
    if (name) crates.add(name);
    else unknown = true;
  }
  return { crates: [...crates].sort(), unknown };
}

// The cargo command of the profile without the flags that select every package.
const cargoBase = (command, fallback) => {
  const first = String(command ?? '').split(/&&|;/)[0].trim();
  return (first && /\bcargo\b/.test(first) ? first : fallback).replace(/\s+(?:--workspace|--all)\b/g, '').replace(/\s+-p\s+\S+|\s+--package\s+\S+/g, '').trim();
};

function gradleModule(root, file) {
  const dir = nearestWith(root, file, ['build.gradle.kts', 'build.gradle']);
  if (dir == null) return null;
  return dir === '' ? '' : `:${dir.split('/').join(':')}`;
}

const SOURCE_EXT = /\.(kt|kts|java|groovy|scala)$/;

/**
 * The test filter of each runner for a list of changed files.
 *
 * @param {string} root the project
 * @param {string[]} files the changed files, relative to the root
 * @param {object} [o]
 * @param {object} [o.profile] the test profile: the command of `affected`, else `fast`, names the runner
 * @returns {{ runner: string|null, command: string|null, scope: string[], why: string }}
 */
export function affectedTests(root, files, { profile = {} } = {}) {
  const code = [...new Set((files ?? []).map(slash).filter(Boolean))].filter((f) => !isProseFile(f));
  const base = profile?.affected?.command ?? profile?.fast?.command ?? null;
  const runner = runnerOf(profile?.affected?.command) ?? runnerOf(profile?.fast?.command);
  const whole = (why) => ({ runner, command: profile?.affected?.command ?? null, scope: [], why });
  if (!code.length) return { runner, command: null, scope: [], why: 'no code file changed: no test to run' };

  if (runner === 'cargo' || runner === 'nextest') {
    const { crates, unknown } = cargoCrates(root, code);
    if (!crates.length) return whole('no changed file is in a crate: the affected command of the profile');
    const p = crates.map((c) => `-p ${quote(c)}`).join(' ');
    const cmd = runner === 'nextest'
      ? `${cargoBase(base, 'cargo nextest run').replace(/\s+--no-fail-fast\b/g, '')} --no-fail-fast ${p}`
      : `${cargoBase(base, 'cargo test')} ${p}`;
    return { runner, command: cmd, scope: crates, why: `the crates of the changed files${unknown ? '; a file outside every crate is left out' : ''}` };
  }

  if (runner === 'gradle') {
    const tracked = trackedFiles(root);
    const wrapper = /(?:^|\s)(\.\/gradlew(?:\.bat)?|gradlew(?:\.bat)?|gradle)\b/.exec(base ?? '')?.[1] ?? './gradlew';
    const task = /(?:^|\s|:)(test[A-Za-z]*)\b/.exec(base ?? '')?.[1] ?? 'test';
    const byModule = new Map();
    for (const f of code) {
      const mod = gradleModule(root, f);
      if (mod == null) continue;
      if (!byModule.has(mod)) byModule.set(mod, { classes: new Set(), all: false });
      const entry = byModule.get(mod);
      if (!SOURCE_EXT.test(f)) { entry.all = true; continue; }
      const name = basename(f, extname(f));
      if (/\/src\/[^/]*[Tt]est[^/]*\//.test(`/${f}`)) { entry.classes.add(name); continue; }
      // A main file: its test class, when the module has one.
      const prefix = mod === '' ? '' : `${mod.slice(1).split(':').join('/')}/`;
      const tests = tracked.filter((t) => t.startsWith(prefix) && /\/src\/[^/]*[Tt]est[^/]*\//.test(`/${t}`) && SOURCE_EXT.test(t) && new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(Test|Tests|Spec|IT)$`).test(basename(t, extname(t))));
      if (tests.length) for (const t of tests) entry.classes.add(basename(t, extname(t)));
      else entry.all = true;
    }
    if (!byModule.size) return whole('no changed file is in a gradle module: the affected command of the profile');
    const parts = [...byModule.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mod, e]) => `${mod}:${task}${e.all ? '' : [...e.classes].sort().map((c) => ` --tests ${quote(`*${c}`)}`).join('')}`);
    return { runner, command: `${wrapper} ${parts.join(' ')}`, scope: [...byModule.keys()].map((m) => m || ':'), why: 'the test classes of the changed files, per module' };
  }

  if (runner === 'node') {
    const tracked = trackedFiles(root);
    const isTest = (t) => /\.test\.[cm]?[jt]sx?$/.test(t) || /(^|\/)tests?\/.+\.[cm]?[jt]sx?$/.test(t);
    const tests = tracked.filter(isTest);
    const picked = new Set(code.filter((f) => isTest(f) && existsSync(join(root, f))));
    const stems = code.filter((f) => !isTest(f)).map((f) => basename(f).replace(/\.[cm]?[jt]sx?$/, '')).filter((s) => s && s !== 'index');
    if (stems.length) {
      const re = new RegExp(`(?:from\\s+|import\\s*\\(\\s*|require\\s*\\(\\s*)['"][^'"]*\\b(?:${stems.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?:\\.[cm]?[jt]sx?)?['"]`);
      for (const t of tests) {
        if (picked.has(t)) continue;
        try { if (re.test(readFileSync(join(root, t), 'utf8'))) picked.add(t); } catch { /* unreadable */ }
      }
    }
    if (!picked.size) return { runner, command: null, scope: [], why: 'no test file imports a changed file: no test to run' };
    const list = [...picked].sort();
    return { runner, command: `node --test ${list.map(quote).join(' ')}`, scope: list, why: 'the test files that import a changed file, and the changed test files' };
  }

  return whole(profile?.affected?.command ? 'the runner selects nothing itself: the affected command of the profile, with SDLC_BASE and SDLC_CHANGED_FILES set' : 'the profile has no affected command and no runner that selects');
}

// The first step commit of a slice: its first done row with a sha.
function firstStepSha(dir, slice) {
  const file = join(dir, 'steps.jsonl');
  if (!existsSync(file)) return null;
  const rows = [];
  for (const l of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!l.trim()) continue;
    try { const r = JSON.parse(l); if (r.slice === slice) rows.push(r); } catch { /* torn */ }
  }
  return rows.find((r) => r.event === 'done' && r.sha)?.sha ?? null;
}

/**
 * The base and the changed files of a suite run: SDLC_BASE is the parent of the first step
 * commit of the slice, and SDLC_CHANGED_FILES the files changed from it to the work tree, one
 * per line. With no slice known (or no step commit), the base is HEAD and the files are the
 * changes that HEAD lacks. `slug` and `slice` default to the stage that runs now.
 */
export function suiteEnv(root, { slug = null, slice = null, dir = null } = {}) {
  let s = slug;
  let x = slice;
  if (!s) {
    const stage = runningStage(root);
    s = stage?.slug ?? null;
    x = x ?? stage?.slice ?? null;
  }
  let base = null;
  if (s && x) {
    try {
      const first = firstStepSha(dir ?? workflowDir(root, s), x);
      const parent = first ? git(root, ['rev-parse', '--verify', '--quiet', `${first}^`]) : null;
      if (parent?.status === 0) base = parent.stdout.trim();
    } catch { base = null; }
  }
  if (!base) {
    const head = git(root, ['rev-parse', 'HEAD']);
    base = head.status === 0 ? head.stdout.trim() : '';
  }
  const d = base ? git(root, ['diff', '--name-only', '--relative', base, '--', '.', ':!.ai']) : null;
  const files = d?.status === 0 ? d.stdout.split(/\r?\n/).filter(Boolean) : [];
  return { SDLC_BASE: base, SDLC_CHANGED_FILES: files.join('\n') };
}
