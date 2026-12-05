#!/usr/bin/env node
/**
 * scripts/release.mjs — `npm run release <patch|minor|major|next>`, the one way to release.
 *
 * Six steps, in order. Each step checks whether its work is already done, so a second run
 * after a failure resumes at the step that stopped. The run stops at the first failure.
 *
 *   preflight  on master, not behind origin/master, the paths the release writes are clean,
 *              every gate passes, and the last CI run on master is green; then a warning,
 *              which never stops the release, names each changed area of the code that no
 *              driven run has run since its last change (SDLC_RELEASE_PROJECTS names the
 *              project roots to read, beside the records home)
 *   prepare    the CHANGELOG section, the version in package.json and every carrier it
 *              stamps, the catalog line, the generated files, BUILD_SHA, and the move of
 *              each shipped plan to docs/internal/archived/
 *   publish    one commit of those paths only, an annotated tag, a push of master and the tag
 *   delivered  origin/master and the remote tags carry the release
 *   install    a reinstall on each host of this machine, then doctor must say OK and the
 *              smoke flow must pass on each host (scripts/smoke-hosts.mjs); the wf.mjs
 *              shim points at the installed copy, and a running design server starts
 *              again from it
 *   report     the artifact needs a republish when docs/commands.html changed
 *
 * Two flags, when the person asks for them: `--no-ci` does not wait for or read the last CI run
 * of master, and `--no-smoke` skips the smoke flow of the install step (the reinstall and doctor
 * still run). The gates of preflight always run. `--scenarios` adds a step to preflight: the
 * scenario replay of tests/evals/scenarios/ on each host CLI on PATH, against its baseline. It
 * starts paid host runs, so it runs only when the person asks; it replaces no other check.
 *
 * `next` is the channel for daily work: 9.x.y → 10.0.0-next.0 → 10.0.0-next.1 … and
 * `major` ships 10.0.0 from the last next. A file another session changed is never staged.
 * The target version is kept in .release.json between runs; the last step deletes it.
 */
import { isMainModule } from '../lib/proc.mjs';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, delimiter, dirname, join, posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { recordsHome, workflowsRoot } from '../lib/records-root.mjs';
import { lastRunEndAt } from '../lib/stop-request.mjs';
import { readProgress } from '../lib/progress.mjs';
import { BUILD_SHA_FILE, PI_PACKAGE, readClaudeInstalls, readCodexInstalls, readPiPackages, runDoctor, formatDoctorTable, versionVerdict, MARKETPLACE, PLUGIN_NAME } from '../lib/doctor.mjs';
import { serverStatus } from '../lib/design-server.mjs';
import { stampVersion } from './stamp-version.mjs';
import { generate } from './generate.mjs';
import { COMMAND_PAGE } from './verify-docs.mjs';
import { HOSTS, smokeHost, smokeLine } from './smoke-hosts.mjs';
import { fixLines, personFix } from '../lib/fix.mjs';
import { compareVersions, readShimCurrent, shimFixCommand, writeShim } from '../lib/wf-shim.mjs';

const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const LEVELS = ['patch', 'minor', 'major', 'next'];
export const STEPS = ['preflight', 'prepare', 'publish', 'delivered', 'install', 'report'];
export const STATE_FILE = '.release.json';
export const SUBJECT = (v) => `release(sdlc-workflow): v${v}`;
export const CI_WORKFLOW = 'sdlc-gates.yml';
export const PLANS_DIR = 'docs/internal';

/** The paths the release writes, relative to the plugin root. */
export const OWNED = [
  'package.json', 'package-lock.json', 'CHANGELOG.md', BUILD_SHA_FILE,
  '.claude-plugin/plugin.json', '.codex-plugin/plugin.json', 'pi/package.json',
  '../../.claude-plugin/marketplace.json',
];

/** The gates, as node scripts relative to the plugin root. */
export const GATES = [
  ['tests', ['tests/run-all.mjs', 'tests/unit/']],
  ['generated', ['scripts/generate.mjs', '--check']],
  ['drift', ['scripts/lint-drift.mjs']],
  ['versions', ['scripts/verify-release-versions.mjs']],
  ['neutrality', ['scripts/verify-host-neutrality.mjs']],
  ['surface', ['scripts/verify-surface.mjs']],
  ['docs', ['scripts/verify-docs.mjs']],
  ['pi-package', ['pi/scripts/check.mjs']],
];

// Every stop names its fix. The release pushes to a public remote, so each fix is the person's:
// the agent asks the person before it runs the release again.
export class ReleaseStop extends Error {
  constructor(message, fix) {
    super(message);
    this.fix = fix ?? personFix('Read the stop above, settle what it names, then the person runs the release again; it resumes at this step.');
  }
}
const stop = (message, fix) => { throw new ReleaseStop(message, fix); };

// ---------------------------------------------------------------- versions

const VERSION = /^(\d+)\.(\d+)\.(\d+)(?:-next\.(\d+))?$/;

/** The version a release of `level` makes from `current`. */
export function nextVersion(current, level) {
  const m = VERSION.exec(current);
  if (!m) stop(`package.json version ${current} is not X.Y.Z or X.Y.Z-next.N`, personFix(`The person sets the version in package.json to X.Y.Z or X.Y.Z-next.N (git log shows the last release), then runs the release again.`));
  const [major, minor, patch] = m.slice(1, 4).map(Number);
  const pre = m[4] === undefined ? null : Number(m[4]);
  if (level === 'next') return pre === null ? `${major + 1}.0.0-next.0` : `${major}.${minor}.${patch}-next.${pre + 1}`;
  if (pre !== null) {
    if (level !== 'major') stop(`${current} is on the next channel: run release next, or release major to ship ${major}.${minor}.${patch}`, personFix(`${current} is a prerelease: the person picks release next (one more prerelease) or release major (ships ${major}.${minor}.${patch}).`));
    return `${major}.${minor}.${patch}`;
  }
  if (level === 'major') return `${major + 1}.0.0`;
  if (level === 'minor') return `${major}.${minor + 1}.0`;
  if (level === 'patch') return `${major}.${minor}.${patch + 1}`;
  return stop(`unknown level ${level}: use one of ${LEVELS.join(', ')}`, personFix(`The person picks the level of the release: one of ${LEVELS.join(', ')}.`));
}

/** The catalog release line moves with the plugin: a minor for a minor or a major, a patch otherwise. */
export function nextCatalogVersion(current, level) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(current);
  if (!m) stop(`the catalog version ${current} is not X.Y.Z`, personFix(`The person sets the version of .claude-plugin/marketplace.json to X.Y.Z, then runs the release again.`));
  const [a, b, c] = m.slice(1, 4).map(Number);
  return level === 'minor' || level === 'major' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
}

// ---------------------------------------------------------------- CHANGELOG

/**
 * The CHANGELOG with a section for `version`. An `## [Unreleased]` section with text becomes
 * the version section. With no such text, the section lists `lines` (the commit subjects).
 * A CHANGELOG that has the section already comes back unchanged.
 */
export function changelogFor(text, version, date, lines = []) {
  if (text.includes(`## [${version}]`)) return text;
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lf = text.replace(/\r\n/g, '\n');
  const heading = `## [${version}] - ${date}`;
  const un = /^## \[Unreleased\][^\n]*\n/m.exec(lf);
  let out;
  if (un) {
    const rest = lf.slice(un.index + un[0].length);
    const next = rest.search(/^## \[/m);
    const body = next < 0 ? rest : rest.slice(0, next);
    if (body.trim()) out = `${lf.slice(0, un.index)}${heading}\n${rest}`;
    else out = `${lf.slice(0, un.index)}${sectionOf(heading, lines)}${next < 0 ? '' : rest.slice(next)}`;
  } else {
    const first = lf.search(/^## \[/m);
    const at = first < 0 ? lf.length : first;
    out = `${lf.slice(0, at)}${first < 0 && !lf.endsWith('\n\n') ? '\n' : ''}${sectionOf(heading, lines)}${lf.slice(at)}`;
  }
  return eol === '\n' ? out : out.replace(/\n/g, '\r\n');
}

function sectionOf(heading, lines) {
  if (!lines.length) stop('the CHANGELOG has no Unreleased text and no commit names a change', personFix(`There is nothing to release: the person writes an ## [Unreleased] section in the CHANGELOG, or commits the change first, then runs the release again.`));
  return `${heading}\n\n${lines.map((l) => `- ${l}`).join('\n')}\n\n`;
}

// ---------------------------------------------------------------- plans

/** The shipped version that a plan's Status line names, or null. */
export function shippedVersionOf(text) {
  const head = text.split(/\r?\n/).slice(0, 8).join('\n');
  const m = /Status\W{0,4}(?:SHIPPED|BUILT)[^\n]{0,24}?\bv?(\d+\.\d+\.\d+)\b/i.exec(head);
  return m ? m[1] : null;
}

/** The plan files that ship with `version`: a Status line names SHIPPED or BUILT at a version ≤ it. */
export function shippedPlans(root, version, isClean) {
  const dir = join(root, PLANS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.md') && !f.startsWith('WF-V10-'))
    .filter((f) => {
      const v = shippedVersionOf(readFileSync(join(dir, f), 'utf8'));
      return v && ['behind', 'ok'].includes(versionVerdict(v, version));
    })
    .map((f) => `${PLANS_DIR}/${f}`)
    .filter((rel) => isClean(rel));
}

const LINK = /\]\(([^)\s#]+)(#[^)\s]*)?\)/g;

/**
 * Rewrite the relative links of `text` (a file that moves from `fromDir` to `toDir`) so that
 * each still names its target, where `moved` maps an old path to its new path. Paths are posix
 * and relative to the plugin root.
 */
export function relink(text, fromDir, toDir, moved) {
  return text.replace(LINK, (all, target, anchor = '') => {
    if (/^[a-z]+:/i.test(target) || target.startsWith('/')) return all;
    const old = posix.normalize(posix.join(fromDir, target));
    const now = moved.get(old) ?? old;
    if (now === old && fromDir === toDir) return all;
    let rel = posix.relative(toDir, now);
    if (!rel) return all;
    if (!rel.startsWith('.') && target.startsWith('./')) rel = `./${rel}`;
    return rel === target ? all : `](${rel}${anchor})`;
  });
}

// ---------------------------------------------------------------- process

function defaultRun(cmd, args, { cwd, input, shell = false } = {}) {
  const r = spawnSync(cmd, args, { cwd, input, encoding: 'utf8', shell, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  return { status: r.error ? 127 : r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? (r.error ? String(r.error.message) : '') };
}

function context(opts = {}) {
  const root = resolve(opts.root ?? PLUGIN_ROOT);
  const run = opts.run ?? defaultRun;
  const ctx = {
    root,
    repoRoot: resolve(root, '..', '..'),
    run,
    log: opts.log ?? ((line) => process.stdout.write(`${line}\n`)),
    now: opts.now ?? (() => new Date()),
    gates: opts.gates ?? GATES,
    checkCi: opts.checkCi ?? checkCi,
    liveRuns: opts.liveRuns ?? liveRunCheck,
    install: opts.install ?? installHosts,
    doctor: opts.doctor ?? ((c) => runDoctor({ pluginRoot: c.root })),
    smoke: opts.smoke ?? smokeHosts,
    scenarios: opts.scenarios ?? null,
    restartDesign: opts.restartDesign ?? restartDesignServer,
    pointShim: opts.pointShim ?? pointShimAtInstall,
    generate: opts.generate ?? ((c) => generate({ root: c.root, write: true })),
    remote: opts.remote ?? 'origin',
    branch: opts.branch ?? 'master',
  };
  ctx.git = (...args) => {
    const r = run('git', ['-C', ctx.root, ...args]);
    return { ok: r.status === 0, out: r.stdout.trim(), err: r.stderr.trim() };
  };
  ctx.mustGit = (...args) => {
    const r = ctx.git(...args);
    if (!r.ok) stop(`git ${args.join(' ')} failed: ${r.err || r.out}`, personFix(`git ${args[0]} failed: the person reads what git says and settles it (a sign-in, the network, a lock), then runs the release again; it resumes at this step.`));
    return r.out;
  };
  return ctx;
}

/** A path relative to the plugin root has no uncommitted change. */
function cleanPath(ctx, rel) {
  return ctx.git('status', '--porcelain', '--', rel).out === '';
}

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

function replaceFirstVersion(text, version) {
  return text.replace(/"version":\s*"[^"]*"/, `"version": "${version}"`);
}

// ---------------------------------------------------------------- steps

function runGates(ctx, when = '') {
  for (const [name, args] of ctx.gates) {
    const r = ctx.run(process.execPath, args, { cwd: ctx.root });
    if (r.status !== 0) stop(`the ${name} gate failed${when}:\n${(r.stderr || r.stdout).trim().split('\n').slice(-15).join('\n')}`, personFix(`The ${name} gate fails: its failure is fixed and committed first (node ${args.join(' ')} shows it), then the person runs the release again; it resumes at this step.`));
    ctx.log(`[release]   gate ${name}${when}: OK`);
  }
}

/**
 * HEAD is on the release branch and not behind its upstream. Every step that writes checks it,
 * also on a resumed run: a resume while another branch is checked out must not commit, tag or
 * push from there.
 */
function onReleaseBranch(ctx) {
  const head = ctx.mustGit('rev-parse', '--abbrev-ref', 'HEAD');
  if (head !== ctx.branch) stop(`HEAD is on ${head}: release only from ${ctx.branch}`, personFix(`The release runs only from ${ctx.branch}: the person moves the checkout to ${ctx.branch} with the work merged into it, then runs the release again.`));
  ctx.mustGit('fetch', '--quiet', ctx.remote, ctx.branch);
  const upstream = `${ctx.remote}/${ctx.branch}`;
  if (!ctx.git('merge-base', '--is-ancestor', upstream, 'HEAD').ok) stop(`HEAD is behind ${upstream}: merge it first`, personFix(`${ctx.branch} is behind ${upstream}: the person merges ${upstream} into it (look at the incoming commits first), then runs the release again.`));
}

function preflight(ctx, state) {
  onReleaseBranch(ctx);
  const dirty = OWNED.filter((rel) => existsSync(join(ctx.root, rel)) && !cleanPath(ctx, rel));
  if (dirty.length) stop(`the release writes these paths, and they have uncommitted changes: ${dirty.join(', ')}`, personFix(`The person commits or sets aside the changes to ${dirty.join(', ')} (check which session made them first), then runs the release again.`));
  runGates(ctx);
  const ci = ctx.checkCi(ctx);
  if (!ci.ok) stop(ci.reason, ci.fix);
  ctx.log(`[release]   CI: ${ci.reason}`);
  if (ctx.scenarios) {
    const results = ctx.scenarios(ctx);
    for (const r of results) ctx.log(`[release]   scenarios ${r.host}: ${r.skipped ? `skipped (${r.reason})` : r.ok ? 'OK' : 'FAIL'}`);
    const failed = results.filter((r) => !r.skipped && !r.ok);
    if (failed.length) stop(`the scenarios failed on ${failed.map((r) => r.host).join(', ')}:\n${failed.map((r) => r.tail).join('\n')}`, personFix('The scenario replay rose above its baseline or a scenario did not end: the person reads the run folders it names, fixes the cause, then runs the release again with --scenarios; it resumes at this step.'));
  }
  ctx.liveRuns(ctx);
  state.sourceSha = ctx.mustGit('rev-parse', 'HEAD');
}

/** The last run of the gates workflow on master must be green; no run yet is a note, not a stop. */
export function checkCi(ctx) {
  const r = ctx.run('gh', ['run', 'list', '--workflow', CI_WORKFLOW, '--branch', ctx.branch, '--limit', '1', '--json', 'status,conclusion,headSha,url'], { cwd: ctx.repoRoot, shell: process.platform === 'win32' });
  const said = (r.stderr || r.stdout || '').trim();
  // A workflow that is not on the remote yet (a new or renamed file in this release) has no run to be red.
  if (r.status !== 0 && /HTTP 404: workflow .* not found/.test(said)) return { ok: true, reason: `${CI_WORKFLOW} is not on the remote yet` };
  if (r.status !== 0) return { ok: false, reason: `gh cannot read CI: ${said || 'gh is not installed'}`, fix: personFix(`gh cannot read the CI runs: the person installs gh or signs in (gh auth login), then runs the release again.`) };
  let runs;
  try { runs = JSON.parse(r.stdout || '[]'); } catch { return { ok: false, reason: 'gh returned no JSON for the CI runs', fix: personFix(`gh gave no list of CI runs: the person checks gh run list for the gates workflow, then runs the release again.`) }; }
  if (!runs.length) return { ok: true, reason: `no run of ${CI_WORKFLOW} on ${ctx.branch} yet` };
  const [last] = runs;
  if (last.status !== 'completed') return { ok: false, reason: `CI is still running on ${last.headSha.slice(0, 8)} (${last.url}); run the release again when it ends`, fix: personFix(`CI still runs on ${last.headSha.slice(0, 8)}: when it ends green, the person runs the release again.`) };
  if (last.conclusion !== 'success') return { ok: false, reason: `CI is ${last.conclusion} on ${last.headSha.slice(0, 8)} (${last.url})`, fix: personFix(`CI is ${last.conclusion} on ${last.headSha.slice(0, 8)}: its failure (${last.url}) is fixed and pushed first, then the person runs the release again when CI is green.`) };
  return { ok: true, reason: `green on ${last.headSha.slice(0, 8)}` };
}

// ---------------------------------------------------------------- live runs

/** The areas of the plugin that a driven run loads: a change there wants a live run before it ships. */
export const LIVE_RUN_AREAS = ['hooks', 'lib', 'mcp', 'reference', 'schemas', 'scripts', 'skills'];
/** The project roots whose workflows the live-run check reads, joined by the path delimiter (`;` on Windows, `:` elsewhere). */
export const LIVE_RUN_ENV = 'SDLC_RELEASE_PROJECTS';
const JOURNAL = '.driver-journal.jsonl';

/**
 * The live-run areas that changed since the last release tag, each with the time (ms) of its
 * newest commit: `git log --name-only --relative` from the plugin root, one `@<time>` line per commit.
 */
export function changedAreas(ctx) {
  const tag = ctx.git('describe', '--tags', '--abbrev=0', '--match', 'v*').out;
  const log = ctx.git('log', '--format=@%ct', '--name-only', '--relative', tag ? `${tag}..HEAD` : 'HEAD', '--', '.').out;
  return { tag, areas: areasOfLog(log) };
}

/** The areas of a `--format=@%ct --name-only` log, newest change first per area. */
export function areasOfLog(log) {
  const newest = new Map();
  let at = 0;
  for (const line of String(log).split(/\r?\n/)) {
    if (line.startsWith('@')) { at = Number(line.slice(1)) * 1000; continue; }
    const area = line.includes('/') ? line.split('/')[0] : null;
    if (area && LIVE_RUN_AREAS.includes(area) && at > (newest.get(area) ?? 0)) newest.set(area, at);
  }
  return [...newest].map(([area, changedAt]) => ({ area, changedAt })).sort((a, b) => a.area.localeCompare(b.area));
}

const subdirs = (dir) => { try { return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => join(dir, e.name)); } catch { return []; } };

/**
 * The workflow folders where driven runs of this machine leave their journal: the workflows of
 * each project root that `SDLC_RELEASE_PROJECTS` names, and every project of the records home
 * (the workflows of linked projects). `looked` is false when there was no folder to read.
 */
export function runFolders({ env = process.env, recordsDir = recordsHome() } = {}) {
  const roots = String(env[LIVE_RUN_ENV] ?? '').split(delimiter).map((s) => s.trim()).filter(Boolean);
  const homes = [...roots.map((r) => workflowsRoot(resolve(r))), ...subdirs(recordsDir)].filter((d) => existsSync(d));
  const unique = [...new Set(homes.map((d) => resolve(d)))];
  return { looked: unique.length > 0, homes: unique.length, dirs: unique.flatMap(subdirs) };
}

/** The newest end of a driven run in each workflow folder: the run-end line of its driver journal, or a driver's ended progress record. */
export function drivenRuns(dirs) {
  const out = [];
  for (const dir of dirs) {
    const ends = [lastRunEndAt(join(dir, JOURNAL))];
    const p = readProgress(dir);
    if (p?.driver && ['done', 'stopped'].includes(p.status)) ends.push(Date.parse(p.updatedAt ?? ''));
    const endedAt = Math.max(...ends.filter(Number.isFinite), -Infinity);
    if (Number.isFinite(endedAt)) out.push({ slug: basename(dir), endedAt });
  }
  return out;
}

const day = (ms) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');

/**
 * The lines the live-run check prints. An area is covered when a driven run ended after its
 * newest change. It is a warning only: whether to ship without a live run is the person's call.
 */
export function liveRunWarning({ areas, runs, looked, tag = '' }) {
  const since = tag ? ` since ${tag}` : '';
  if (!areas.length) return [`live runs: no area that a driven run loads changed${since}`];
  const names = areas.map((a) => a.area).join(', ');
  if (!looked) return [`live runs: could not look for a driven run of ${names} (set ${LIVE_RUN_ENV} to the project roots that ran /wf yolo)`];
  const last = runs.reduce((a, r) => (!a || r.endedAt > a.endedAt ? r : a), null);
  const bare = areas.filter((a) => !last || last.endedAt < a.changedAt);
  if (!bare.length) return [`live runs: ${last.slug} ended ${day(last.endedAt)}, after the last change of ${names}`];
  return [
    `WARNING live runs: no driven run ended after the last change of ${bare.map((a) => `${a.area} (${day(a.changedAt)})`).join(', ')}`,
    `  the newest driven run: ${last ? `${last.slug}, ended ${day(last.endedAt)}` : 'none found'}; the release goes on, shipping without a live run is the person's call`,
  ];
}

/** Print the live-run lines. It reads only, and nothing it meets stops the release. */
export function liveRunCheck(ctx, { env, recordsDir } = {}) {
  try {
    const { tag, areas } = changedAreas(ctx);
    const folders = areas.length ? runFolders({ env, recordsDir }) : { looked: true, dirs: [] };
    const lines = liveRunWarning({ areas, runs: drivenRuns(folders.dirs), looked: folders.looked, tag });
    for (const l of lines) ctx.log(`[release]   ${l}`);
    return lines;
  } catch (err) {
    ctx.log(`[release]   live runs: could not look (${err.message})`);
    return [];
  }
}

function commitSubjects(ctx) {
  const tag = ctx.git('describe', '--tags', '--abbrev=0', '--match', 'v*').out;
  const range = tag ? `${tag}..HEAD` : 'HEAD';
  const log = ctx.git('log', '--format=%s', range, '--', '.').out;
  return log.split('\n').filter((s) => s && !/^release\(sdlc-workflow\):/.test(s));
}

function prepare(ctx, state) {
  onReleaseBranch(ctx);
  const { root } = ctx;
  // Each path goes into the state as soon as it is written, so a prepare that stops halfway
  // (a locked index, a generate error) and runs again still commits every path it wrote.
  const touch = (rel) => {
    if (state.paths?.includes(rel)) return;
    state.paths = [...(state.paths ?? []), rel].sort();
    ctx.save?.();
  };

  // The CHANGELOG section.
  const changelog = join(root, 'CHANGELOG.md');
  const before = readFileSync(changelog, 'utf8');
  const after = changelogFor(before, state.version, ctx.now().toISOString().slice(0, 10), commitSubjects(ctx));
  if (after !== before) { writeFileSync(changelog, after); touch('CHANGELOG.md'); }

  // package.json, then every carrier it stamps.
  const pkgPath = join(root, 'package.json');
  const pkgText = readFileSync(pkgPath, 'utf8');
  if (readJson(pkgPath).version !== state.version) { writeFileSync(pkgPath, replaceFirstVersion(pkgText, state.version)); touch('package.json'); }
  const stamp = stampVersion({ pluginRoot: root, repoRoot: ctx.repoRoot, version: state.version });
  for (const rel of stamp.changed) touch(rel.replace(/\\/g, '/'));

  // The catalog release line: the top-level version of the root marketplace.
  const catalog = join(ctx.repoRoot, '.claude-plugin', 'marketplace.json');
  if (existsSync(catalog)) {
    const text = readFileSync(catalog, 'utf8');
    if (readJson(catalog).version !== state.catalogVersion) { writeFileSync(catalog, replaceFirstVersion(text, state.catalogVersion)); touch('../../.claude-plugin/marketplace.json'); }
  }

  // The generated files, and the SHA of the commit that the release ships.
  for (const rel of ctx.generate(ctx)) touch(rel);
  const buildSha = join(root, BUILD_SHA_FILE);
  if (!existsSync(buildSha) || readFileSync(buildSha, 'utf8').trim() !== state.sourceSha) {
    writeFileSync(buildSha, `${state.sourceSha}\n`);
    touch(BUILD_SHA_FILE);
  }

  // The shipped plans move to archived/, with their links.
  // A plan that an earlier run of this release began to move counts as clean.
  const plans = shippedPlans(root, state.version, (rel) => (state.paths?.includes(rel) || cleanPath(ctx, rel)) && ctx.git('ls-files', '--error-unmatch', '--', rel).ok);
  if (plans.length) {
    const moved = new Map(plans.map((rel) => [rel, `${PLANS_DIR}/archived/${posix.basename(rel)}`]));
    mkdirSync(join(root, PLANS_DIR, 'archived'), { recursive: true });
    const docs = [...readdirSync(join(root, PLANS_DIR)).filter((f) => f.endsWith('.md')).map((f) => `${PLANS_DIR}/${f}`),
      ...readdirSync(join(root, PLANS_DIR, 'archived')).filter((f) => f.endsWith('.md')).map((f) => `${PLANS_DIR}/archived/${f}`),
      'README.md', 'CHANGELOG.md'].filter((rel) => existsSync(join(root, rel)));
    for (const rel of docs) {
      const target = moved.get(rel) ?? rel;
      const text = readFileSync(join(root, rel), 'utf8');
      const next = relink(text, posix.dirname(rel), posix.dirname(target), moved);
      if (next === text) continue;
      if (!moved.has(rel) && !cleanPath(ctx, rel) && rel !== 'CHANGELOG.md') { ctx.log(`[release]   note: ${rel} links to an archived plan and has changes of its own; its links are not rewritten`); continue; }
      writeFileSync(join(root, rel), next);
      touch(rel);
    }
    for (const [from, to] of moved) {
      ctx.mustGit('mv', '--', from, to);
      touch(from);
      touch(to);
      ctx.log(`[release]   archived ${from}`);
    }
  }
}

/** The release commit between the upstream and HEAD, found by its exact subject, or null. */
function releaseCommit(ctx, subject) {
  const log = ctx.git('log', '--format=%H%x09%s', `${ctx.remote}/${ctx.branch}..HEAD`).out;
  for (const line of log.split('\n')) {
    const [sha, ...rest] = line.split('\t');
    if (sha && rest.join('\t') === subject) return sha;
  }
  return null;
}

function publish(ctx, state) {
  onReleaseBranch(ctx);
  const tag = `v${state.version}`;
  const subject = SUBJECT(state.version);
  // After a push that failed, the release commit can sit under a merge of the upstream, or be rebased onto it.
  let commit = releaseCommit(ctx, subject);
  if (!commit) {
    const paths = [...(state.paths ?? [])];
    if (!paths.length) stop('the release changed no path: nothing to commit', personFix(`The release wrote no file: the person checks .release-state.json and the version in package.json before running the release again.`));
    // A test can depend on the version, so the gates run again on the prepared tree before anything is committed or pushed.
    runGates(ctx, ` at v${state.version}`);
    // BUILD_SHA names the parent of the release commit, also when a fix was committed after prepare.
    state.sourceSha = ctx.mustGit('rev-parse', 'HEAD');
    const buildSha = join(ctx.root, BUILD_SHA_FILE);
    if (!existsSync(buildSha) || readFileSync(buildSha, 'utf8').trim() !== state.sourceSha) writeFileSync(buildSha, `${state.sourceSha}\n`);
    if (!paths.includes(BUILD_SHA_FILE)) paths.push(BUILD_SHA_FILE);
    state.paths = paths.sort();
    ctx.mustGit('add', '--', ...paths.filter((rel) => existsSync(join(ctx.root, rel))));
    ctx.mustGit('commit', '--quiet', '-m', subject, '--only', '--', ...paths);
    commit = ctx.mustGit('rev-parse', 'HEAD');
  }
  // The tag is annotated and names the release commit. A local tag that the remote does not
  // have yet is made again when it is lightweight or names another commit.
  const tagged = ctx.git('rev-parse', '--quiet', '--verify', `refs/tags/${tag}^{commit}`);
  if (tagged.ok) {
    const annotated = ctx.git('cat-file', '-t', `refs/tags/${tag}`).out === 'tag';
    if (!annotated || tagged.out !== commit) {
      const why = annotated ? `names ${tagged.out.slice(0, 8)}, not the release commit ${commit.slice(0, 8)}` : 'is a lightweight tag';
      if (ctx.git('ls-remote', '--tags', ctx.remote, `refs/tags/${tag}`).out) stop(`the tag ${tag} ${why}, and ${ctx.remote} has it already`, personFix(`The remote has the tag ${tag} already, and a pushed tag is not taken back: the person checks which commit it names on ${ctx.remote} before anything else.`));
      ctx.log(`[release]   the local tag ${tag} ${why}: it is made again`);
      ctx.mustGit('tag', '-d', tag);
    }
  }
  if (!ctx.git('rev-parse', '--quiet', '--verify', `refs/tags/${tag}`).ok) ctx.mustGit('tag', '-a', tag, '-m', subject, commit);
  ctx.mustGit('push', '--quiet', ctx.remote, `HEAD:refs/heads/${ctx.branch}`);
  ctx.mustGit('push', '--quiet', ctx.remote, `refs/tags/${tag}`);
  state.commit = commit;
}

function delivered(ctx, state) {
  ctx.mustGit('fetch', '--quiet', ctx.remote, ctx.branch);
  if (!ctx.git('merge-base', '--is-ancestor', state.commit, `${ctx.remote}/${ctx.branch}`).ok) stop(`${ctx.remote}/${ctx.branch} does not have the release commit ${state.commit.slice(0, 8)}`, personFix(`The push did not reach ${ctx.remote}/${ctx.branch}: the person checks the remote (git log ${ctx.remote}/${ctx.branch}), then runs the release again; it resumes at this step.`));
  if (!ctx.git('ls-remote', '--exit-code', '--tags', ctx.remote, `refs/tags/v${state.version}`).ok) stop(`${ctx.remote} does not have the tag v${state.version}`, personFix(`The tag v${state.version} did not reach ${ctx.remote}: the person checks the remote tags, then runs the release again; it resumes at this step.`));
}

/** The reinstall of each host that has the plugin, through the host CLIs. */
export function installHosts(ctx) {
  const shell = process.platform === 'win32';
  const steps = [];
  const claude = readClaudeInstalls();
  if (claude.length) {
    steps.push(['claude', ['plugin', 'marketplace', 'update', MARKETPLACE], ctx.repoRoot]);
    for (const i of claude) {
      const args = ['plugin', 'update', `${PLUGIN_NAME}@${MARKETPLACE}`, '-y'];
      if (i.scope !== 'user') args.push('--scope', i.scope);
      steps.push(['claude', args, i.projectPath ?? ctx.repoRoot]);
    }
  }
  if (readCodexInstalls().installs.length) steps.push(['codex', ['plugin', 'marketplace', 'upgrade', MARKETPLACE], ctx.repoRoot]);
  // pi loads the package in place, so its reinstall is the pinned packages in that folder.
  for (const p of (readPiPackages() ?? []).filter((x) => x.name === PI_PACKAGE && x.dir)) steps.push(['npm', ['install', '--no-audit', '--no-fund'], p.dir]);
  for (const [cmd, args, cwd] of steps) {
    if (!existsSync(cwd)) { ctx.log(`[release]   skip ${cmd} ${args.join(' ')}: ${cwd} is gone`); continue; }
    const r = ctx.run(cmd, args, { cwd, shell });
    if (r.status !== 0) stop(`${cmd} ${args.join(' ')} (in ${cwd}) failed: ${(r.stderr || r.stdout).trim()}`, personFix(`The reinstall with ${cmd} failed: the release is pushed already. The person reads the error, repairs the install of that host, then runs the release again; it resumes at the install.`));
    ctx.log(`[release]   ${cmd} ${args.join(' ')}: OK`);
  }
}

async function install(ctx, state) {
  ctx.install(ctx, state);
  // The shim moves before doctor runs, so the doctor row shows where it points after the release.
  const shim = ctx.pointShim(ctx, state);
  ctx.log(`[release]   wf.mjs shim: ${shim.ok ? `runs ${shim.version}` : `${shim.reason}: run ${shim.fix}`}${shim.ok ? '' : ' (NOT OK)'}`);
  const report = await ctx.doctor(ctx);
  ctx.log(formatDoctorTable(report).split('\n').map((l) => `[release]   ${l}`).join('\n'));
  if (!report.ok) stop('doctor: a host does not run the released version', personFix(`The release is pushed, and a host still runs an older copy: the person reads the doctor table above, repairs that install, then runs the release again; it resumes at the install.`));
  const smoke = ctx.smoke(ctx);
  for (const r of smoke) ctx.log(`[release]   smoke ${smokeLine(r)}`);
  if (smoke.some((r) => !r.skipped && !r.ok)) stop('smoke: a host fails the smoke flow', personFix(`The release is pushed, and a host fails the smoke flow: the person reads the smoke lines above and fixes the host or the plugin, then runs the release again; it resumes at the install.`));
  const design = await ctx.restartDesign(ctx);
  ctx.log(`[release]   design server: ${design.restarted ? `restarted from ${design.from}` : design.reason}`);
}

/**
 * The installed Claude Code copy of the plugin: the one of `version` when there is one, then the
 * user-scope copy, then the first.
 */
function installedCopy(version = null, installs = readClaudeInstalls()) {
  const all = installs.filter((i) => i.installPath);
  const of = version ? all.filter((i) => i.version === version) : [];
  return of.find((i) => i.scope === 'user') ?? of[0] ?? all.find((i) => i.scope === 'user') ?? all[0] ?? null;
}

/**
 * A session start moves the shim pointer (~/.sdlc/bin/wf-current.json), so after a reinstall it
 * still names the old version until a session of the new one starts. The release points it at
 * the installed copy of the released version. The pointer only moves forward. The result is not
 * ok when the pointer is still behind the released version; the release goes on, and `fix` is
 * the command that moves it.
 */
export function pointShimAtInstall(ctx, state, { installs } = {}) {
  const copy = installedCopy(state.version, installs ?? readClaudeInstalls());
  const fix = shimFixCommand(copy?.installPath ?? '<installed copy>');
  if (!copy || !existsSync(join(copy.installPath, 'scripts', 'wf.mjs'))) return { ok: false, reason: 'no installed copy of the plugin', fix };
  let note = null;
  try { writeShim(copy.installPath, { version: copy.version ?? null, host: 'claude' }); } catch (err) { note = err.message; }
  const now = readShimCurrent();
  if (now && compareVersions(now.version, state.version) >= 0) return { ok: true, version: now.version, cli: now.cli };
  const reason = note ? `the shim was not written (${note})` : `the shim still runs ${now?.version ?? 'nothing'}, behind ${state.version}`;
  return { ok: false, reason, fix };
}

/**
 * A running design server keeps the code that it started with, and a reinstall does not stop it.
 * The release stops it and starts it on the same port with the wf.mjs of the installed copy, so
 * each canvas gets the released code. A failed restart does not stop the release: the release
 * is pushed, and `wf.mjs design server start` starts the server by hand.
 */
export async function restartDesignServer(ctx) {
  const now = await serverStatus();
  if (!now.running) return { restarted: false, reason: 'not running' };
  const copy = installedCopy();
  const wf = copy ? join(copy.installPath, 'scripts', 'wf.mjs') : null;
  if (!wf || !existsSync(wf)) return { restarted: false, reason: 'no installed copy of the plugin: run wf.mjs design server start' };
  const step = (...args) => ctx.run(process.execPath, [wf, 'design', 'server', ...args], { cwd: ctx.root });
  const down = step('stop');
  const up = down.status === 0 ? step('start', '--port', String(now.port)) : down;
  if (up.status !== 0) return { restarted: false, reason: `the restart failed, run wf.mjs design server start: ${(up.stderr || up.stdout).trim()}` };
  return { restarted: true, from: copy.version ?? copy.installPath };
}

/** The smoke flow of each host, on the installed copy: pi runs the installed pi package. */
export function smokeHosts() {
  const pi = (readPiPackages() ?? []).find((x) => x.name === PI_PACKAGE && x.dir);
  return HOSTS.map((h) => (h === 'pi' && !pi ? { host: h, skipped: true } : smokeHost(h, { piDir: pi?.dir })));
}

/** The docs gate keeps the command page in line with the registry; a changed page needs its artifact republished. */
function report(ctx, state) {
  const prev = ctx.git('describe', '--tags', '--abbrev=0', '--match', 'v*', `v${state.version}^`).out;
  const changed = prev && !ctx.git('diff', '--quiet', prev, `v${state.version}`, '--', COMMAND_PAGE).ok;
  state.pageChanged = Boolean(changed);
  if (changed) ctx.log(`[release]   ${COMMAND_PAGE} changed since ${prev}: republish its artifact from the local copy`);
}

const STEP_FN = { preflight, prepare, publish, delivered, install, report };

// ---------------------------------------------------------------- run

/** Run (or resume) a release of `level`. Returns the final state; throws ReleaseStop on a failure. */
export async function release(level, opts = {}) {
  if (!LEVELS.includes(level)) stop(`usage: npm run release <${LEVELS.join('|')}>`, personFix(`The person picks the level of the release: npm run release <${LEVELS.join('|')}>.`));
  const ctx = context(opts);
  const statePath = join(ctx.root, STATE_FILE);
  let state = existsSync(statePath) ? readJson(statePath) : null;
  if (state && state.level !== level) stop(`a ${state.level} release of v${state.version} is in progress: run npm run release ${state.level} to resume it, or delete ${STATE_FILE}`, personFix(`A ${state.level} release of v${state.version} stopped midway: the person resumes it with npm run release ${state.level}, or checks what it pushed before deleting ${STATE_FILE}.`));
  if (!state) {
    const current = readJson(join(ctx.root, 'package.json')).version;
    const catalog = join(ctx.repoRoot, '.claude-plugin', 'marketplace.json');
    state = {
      level,
      from: current,
      version: nextVersion(current, level),
      catalogVersion: existsSync(catalog) ? nextCatalogVersion(readJson(catalog).version, level) : null,
      done: [],
    };
  }
  const save = () => writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`);
  ctx.save = save;
  ctx.log(`[release] ${state.from} → ${state.version} (${level})${state.done.length ? `, resuming after ${state.done.at(-1)}` : ''}`);
  for (const step of STEPS) {
    if (state.done.includes(step)) continue;
    ctx.log(`[release] ${step}`);
    try {
      await STEP_FN[step](ctx, state);
    } finally {
      save();
    }
    state.done.push(step);
    save();
  }
  rmSync(statePath, { force: true });
  ctx.log(`[release] v${state.version} is released: ${state.commit.slice(0, 8)} on ${ctx.remote}/${ctx.branch}`);
  return state;
}

/** The hosts of the scenario replay. */
export const SCENARIO_HOSTS = Object.freeze(['claude', 'codex']);
const SCENARIO_RUNNER = join('tests', 'evals', 'scenarios', 'run.mjs');

/**
 * The scenario replay of the candidate on each host CLI on PATH, against tests/evals/scenarios/baseline.json.
 * Claude loads the plugin of this tree; Codex runs its installed plugin.
 */
export function runScenarios(ctx, { has = (cmd) => ctx.run(process.platform === 'win32' ? 'where' : 'which', [cmd], {}).status === 0 } = {}) {
  return SCENARIO_HOSTS.map((host) => {
    if (!has(host)) return { host, skipped: true, reason: `no ${host} CLI on PATH` };
    const r = ctx.run(process.execPath, [join(ctx.root, SCENARIO_RUNNER), '--host', host, '--yes', '--plugin-dir', ctx.root], { cwd: ctx.root });
    return { host, ok: r.status === 0, tail: (r.stdout || r.stderr || '').trim().split('\n').slice(-12).join('\n') };
  });
}

const isMain = isMainModule(import.meta.url);
/** The options of the flags of the command line: --no-ci, --no-smoke and --scenarios. */
export function flagOptions(argv) {
  const opts = {};
  if (argv.includes('--no-ci')) opts.checkCi = () => ({ ok: true, reason: 'not read (--no-ci)' });
  if (argv.includes('--no-smoke')) opts.smoke = () => HOSTS.map((host) => ({ host, skipped: true, reason: '--no-smoke' }));
  if (argv.includes('--scenarios')) opts.scenarios = runScenarios;
  return opts;
}

if (isMain) {
  const level = process.argv[2];
  const flags = process.argv.slice(3);
  const unknown = flags.filter((a) => !['--no-ci', '--no-smoke', '--scenarios'].includes(a));
  if (unknown.length) {
    console.error(`[release] unknown flag ${unknown.join(' ')}: the flags are --no-ci, --no-smoke and --scenarios`);
    process.exit(2);
  }
  release(level, flagOptions(flags)).catch((err) => {
    if (!(err instanceof ReleaseStop)) throw err;
    console.error(`[release] stopped: ${err.message}`);
    console.error(`[release] fix it, then run npm run release ${[level, ...flags].join(' ')} again; it resumes at this step.`);
    for (const l of fixLines(err.fix)) console.error(`[release] ${l}`);
    process.exitCode = 1;
  });
}
