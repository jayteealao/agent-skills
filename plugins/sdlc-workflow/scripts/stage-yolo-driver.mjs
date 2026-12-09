#!/usr/bin/env node
/**
 * scripts/stage-yolo-driver.mjs — stage the /wf yolo driver script inside the
 * consumer repo so the Workflow tool can load it.
 *
 * The Workflow tool accepts a `scriptPath` only when the path is inside the
 * working directory (or a directory the user added). A plugin installed from
 * the plugin cache is never inside the consumer repo, so `yolo.md` Step 0 runs
 * this script at EVERY launch and resume. It copies
 * `skills/wf/workflows/yolo.js` verbatim to `<projectRoot>/.scratch/wf/yolo.js`
 * and prints one JSON line with the path to pass to the Workflow tool.
 *
 * Guarantees:
 *   - Freshness. The copy is overwritten on every call, so a staged copy can
 *     never outlive a plugin upgrade. There is no compare-and-skip path.
 *   - One version for a packet. A work packet (an index with `origin-packet`) records
 *     `plugin-version` at its first staging, and each later staging of that slug copies the
 *     driver of that version: an update of the plugin applies at the next packet. The runtime
 *     of the pinned version (lib/, scripts/, mcp/, schemas/, components/, skills/wf/ and skills/consult/) is copied
 *     once to ~/.sdlc/plugin-pins/<version>/ (SDLC_PLUGIN_PINS moves it), so the host may delete
 *     its cache folder. The result names it in `pin`: the version, the skill folder the session
 *     runs, `newer` when a newer version is installed, `pinLost` when the copy and the cache
 *     folder are both gone and the packet moved to the installed version. `--repin` moves the
 *     packet to the installed version: only the person asks for it, after a `plugin-version` steer.
 *   - Gitignored. `.scratch/.gitignore` containing `*` is written when absent.
 *     Git honors a nested ignore file, so the directory ignores itself and the
 *     repo's tracked `.gitignore` is never edited.
 *   - Hot-patch visibility. When the existing staged copy differs from the
 *     source, a CAUTION line is printed BEFORE the overwrite. The durable
 *     record of a mid-run patch is `.ai/patches/<date>-<symbol>.md`
 *     (yolo.md "Hot-patching the driver mid-run"); the staged copy is
 *     disposable by design.
 *   - Provenance. `yolo.js.source.json` beside the copy records the source
 *     path, the plugin version, and the sha256.
 *
 * The source is resolved relative to THIS file, so the same script is correct
 * from the plugin cache and from the dev tree.
 *
 *   node scripts/stage-yolo-driver.mjs <absolute projectRoot>
 *   node scripts/stage-yolo-driver.mjs <absolute projectRoot> --driver optimize
 *   node scripts/stage-yolo-driver.mjs <absolute projectRoot> --slug <slug>
 *
 *   node scripts/stage-yolo-driver.mjs <absolute projectRoot> --slug <slug> --take-over
 *   node scripts/stage-yolo-driver.mjs <absolute projectRoot> --slug <slug> --repin
 *
 *   node scripts/stage-yolo-driver.mjs <absolute projectRoot> --slug <slug> --release
 *
 * With `--slug`, the staging refuses while a run of that workflow is recorded as running in a host
 * process that is alive. `--take-over` starts over such a run, after the session saw that no task of it runs.
 * A yolo staging with `--slug` first runs the pre-flight (test runners, git, records, the project's
 * `testProfile.preflight`), then takes the launch claim `.ai/run/<slug>/launch.claim`: a fresh claim
 * of another session refuses ("resumed by another session"). The driver's first `progress set
 * --status running` removes it; `--release` removes it after a launch that failed.
 * `--driver` stages another Workflow script of skills/wf/workflows/ the same
 * way, beside yolo.js. `--slug` adds `delegate`: true when the live `run-decisions`
 * steer of the workflow takes the recommended option, so the launch passes `delegate: true`,
 * and `ship`: true when the person's `ship-unattended` yes holds for this run, so the launch
 * passes `ship: true` and does not ask it again.
 *   → {"scriptPath":"…/.scratch/wf/yolo.js","version":"9.154.0","sha256":"…","overwroteHotPatch":false}
 */
import { isMainModule } from '../lib/proc.mjs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { answeredBy, decisionsOf } from '../lib/decisions.mjs';
import { sdlcHomeDir } from '../lib/home.mjs';
import { INDEX_NAME, readDoc, setFields } from '../lib/records.mjs';
import { compareVersions } from '../lib/wf-shim.mjs';

import { modelsOf } from '../lib/campaign.mjs';
import { RUN_DECISIONS_KEY, delegatesDecisions, runDelegatedIn, shipUnattendedIn } from '../lib/decisions.mjs';
import { boundAnswer } from '../lib/standing.mjs';
import { progressOf, readProgress } from '../lib/progress.mjs';
import { linkedProject, recordsHome, runDir, workflowDir, workflowsRoot } from '../lib/records-root.mjs';
import { agentFix, defectFix, fixLines, personFix, refuse } from '../lib/fix.mjs';
import { opsTable } from '../lib/ops/render.mjs';
import { cursorNow } from '../lib/run-events.mjs';
import { ensureRunDir } from '../lib/run-files.mjs';
import { writeWatchAck } from '../lib/watch-events.mjs';
import { withFileLock } from '../lib/file-lock.mjs';
import { sessionOf } from '../lib/person-proof.mjs';
import { shellOf } from '../lib/agent-shell.mjs';
import { runShell } from '../lib/proc.mjs';
import { cloneBlocked, machineBlocked } from '../lib/records-sync.mjs';
import { readProfile } from '../lib/test-profile.mjs';
import { safeParseFrontmatter } from '../lib/frontmatter.mjs';
import { hostname } from 'node:os';

const SELF = fileURLToPath(import.meta.url);
const stageLine = (root, ...rest) => [`node "${SELF}"`, `"${root}"`, ...rest].join(' ');

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DRIVER_SOURCE = path.join(PLUGIN_ROOT, 'skills', 'wf', 'workflows', 'yolo.js');
export const STAGE_REL = path.join('.scratch', 'wf', 'yolo.js');
export const DRIVERS = Object.freeze(['yolo', 'optimize']);

/**
 * The staged copy of a driver: the source with the table of the operations of wf filled in, so
 * that its prompts show each call of wf as the call of a tool on Claude. Nothing else changes.
 */
export function stagedText(sourceText, table = opsTable()) {
  // The line ends with \n or \r\n: a checkout on Windows may hold either.
  return sourceText.replace(/^const WF_OPS = null(\r?\n)/m, (_, nl) => `const WF_OPS = ${JSON.stringify(table)}${nl}`);
}

// ---------------------------------------------------------------- the version of a packet

/** The steer key that records the words of the person who moves a packet to the installed version. */
export const REPIN_KEY = 'plugin-version';
/** The folders and files of the plugin that a run loads: the driver, the skill scripts and what they import. */
export const PIN_PARTS = Object.freeze(['package.json', 'BUILD_SHA', 'lib', 'scripts', 'mcp', 'schemas', 'components', path.join('skills', 'wf'), path.join('skills', 'consult')]);
const PIN_MARK = '.pin.json';

/** The machine-local store of pinned plugin copies: SDLC_PLUGIN_PINS, else ~/.sdlc/plugin-pins. Never under .ai/. */
export function pinsDir(env = process.env) {
  const o = env.SDLC_PLUGIN_PINS;
  return o && o.trim() ? o : path.join(sdlcHomeDir(), 'plugin-pins');
}

const slash = (p) => String(p).replace(/\\/g, '/');
const versionOf = (root) => {
  try { return JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).version ?? null; } catch { return null; }
};
const isRuntime = (root, version) => versionOf(root) === version && existsSync(path.join(root, 'skills', 'wf', 'workflows', 'yolo.js'));

function sizeOf(dir) {
  let bytes = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    bytes += e.isDirectory() ? sizeOf(p) : statSync(p).size;
  }
  return bytes;
}

/**
 * The pinned copy of `version`, made from `from` when it is not there yet. The copy goes to a
 * temporary folder first and is renamed, so a half copy is never taken for a pin.
 */
function pinCopy(version, from, store) {
  const root = path.join(store, version.replace(/[^0-9A-Za-z.+-]/g, '_'));
  if (existsSync(path.join(root, PIN_MARK)) && isRuntime(root, version)) return root;
  if (!from) return null;
  const tmp = `${root}.${process.pid}.tmp`;
  try {
    rmSync(tmp, { recursive: true, force: true });
    for (const part of PIN_PARTS) {
      const src = path.join(from, part);
      if (existsSync(src)) cpSync(src, path.join(tmp, part), { recursive: true, filter: (p) => !/[\\/](node_modules|\.git)$/.test(p) });
    }
    writeFileSync(path.join(tmp, PIN_MARK), `${JSON.stringify({ version, from, bytes: sizeOf(tmp), pinnedAt: new Date().toISOString() }, null, 2)}\n`);
    rmSync(root, { recursive: true, force: true });
    renameSync(tmp, root);
  } catch (e) {
    rmSync(tmp, { recursive: true, force: true });
    if (existsSync(path.join(root, PIN_MARK)) && isRuntime(root, version)) return root; // another staging made it
    throw refuse(`stage-yolo-driver: the plugin copy of ${version} could not be written to ${store}: ${e.message}`, agentFix(`Free space or fix the permissions of ${store} (SDLC_PLUGIN_PINS moves it), then run the staging again.`));
  }
  return root;
}

/** The ops table of a pinned copy: its own lib builds it, so its driver calls the forms it knows. */
function opsTableOf(root, version) {
  if (version === versionOf(PLUGIN_ROOT)) return opsTable();
  const href = pathToFileURL(path.join(root, 'lib', 'ops', 'render.mjs')).href;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `const m = await import(${JSON.stringify(href)}); process.stdout.write(JSON.stringify(m.opsTable()));`], { encoding: 'utf8' });
  if (r.status !== 0) throw refuse(`stage-yolo-driver: the pinned copy ${root} does not build its table of operations: ${(r.stderr || '').trim().split('\n')[0]}`, agentFix('Delete that folder and run the staging again: the copy is made again from the cache, or the packet moves to the installed version.'));
  return JSON.parse(r.stdout);
}

/**
 * The plugin version of a packet workflow, or null for a workflow that is not a packet. The
 * first staging records the installed version in the index; a later one keeps it.
 */
function packetPin(projectRoot, slug, { currentRoot, currentVersion, repin, store }) {
  const dir = workflowDir(projectRoot, slug);
  const ix = readDoc(dir, INDEX_NAME)?.frontmatter;
  if (!ix?.['origin-packet'] || !currentVersion) {
    if (repin) throw refuse(`stage-yolo-driver: ${slug} is not a work packet, so it has no plugin version to move`, agentFix('Run the staging again without --repin.', stageLine(projectRoot, '--slug', slug)));
    return null;
  }
  const out = {};
  let version = ix['plugin-version'] ?? null;
  if (repin) {
    // The proof is the steer: only the person records an entry by the person (wf_person, or an
    // answer picked in the question tool, which the answer log witnesses). Each steer moves the
    // packet once, so an old steer does not move it again at a later version.
    const steer = answeredBy(decisionsOf(dir), REPIN_KEY);
    if (!steer || steer.kind !== 'steer' || steer.by !== 'person') {
      throw refuse(`stage-yolo-driver: --repin needs the words of the person as a ${REPIN_KEY} steer of ${slug}`, agentFix(`Record what the person said as a steer with the key ${REPIN_KEY}, by the person (an answer picked in the question tool: wf_decide decide add with by person; else wf_person decide add), then run the staging again with --repin.`));
    }
    if (steer.id && ix['repinned-by'] === steer.id) {
      throw refuse(`stage-yolo-driver: the ${REPIN_KEY} steer ${steer.id} of ${slug} already moved the packet once`, agentFix(`Ask the person again; record their new words as a ${REPIN_KEY} steer, then run the staging again with --repin.`));
    }
    if (version !== currentVersion) out.repinned = { from: version, to: currentVersion, by: steer.id ?? null };
    if (steer.id) setFields(dir, INDEX_NAME, { 'repinned-by': steer.id });
    version = null;
  }
  const record = (v) => setFields(dir, INDEX_NAME, { 'plugin-version': v });
  if (!version) { version = currentVersion; record(version); }
  // The source of a missing copy: the installed plugin, or the cache folder of that version beside it.
  const sourceOf = (v) => (v === currentVersion && isRuntime(currentRoot, v) ? currentRoot : [path.join(path.dirname(currentRoot), v)].find((r) => isRuntime(r, v)) ?? null);
  let root = pinCopy(version, sourceOf(version), store);
  if (!root) {
    out.pinLost = version;
    version = currentVersion;
    record(version);
    root = pinCopy(version, sourceOf(version), store);
    if (!root) throw refuse(`stage-yolo-driver: no copy of the installed plugin ${version} can be pinned from ${currentRoot}`, agentFix('Reinstall the plugin, then run the staging again.'));
  }
  if (compareVersions(currentVersion, version) > 0) out.newer = currentVersion;
  return { version, root, skillDir: slash(path.join(root, 'skills', 'wf')), ...out };
}

/** The `issues` block of the config: how many issues a run investigates at once and in all. */
export function issuesOf(cfg) {
  const b = cfg && typeof cfg.issues === 'object' && cfg.issues ? cfg.issues : null;
  if (!b) return null;
  const n = (v) => (Number.isInteger(v) && v > 0 ? v : undefined);
  const out = Object.fromEntries(Object.entries({ maxParallel: n(b.maxParallel), maxPerRun: n(b.maxPerRun) }).filter(([, v]) => v));
  return Object.keys(out).length ? out : null;
}

function sha256(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

const pluginVersion = (root = PLUGIN_ROOT) => versionOf(root);

// ---------------------------------------------------------------- the launch claim

/**
 * One launch of a workflow at a time. The staging prints its JSON and exits before the session
 * starts the driver, so the claim is a time lease, never a process: a `starting` claim holds for
 * CLAIM_STALE_MS. The driver's first `progress set --status running` removes it; a failed launch
 * removes it at once (`--release`). `hostPid` names the owner and never judges the claim alive.
 */
export const LAUNCH_CLAIM = 'launch.claim';
export const CLAIM_STALE_MS = 60_000;
export const launchClaimPath = (projectRoot, slug) => path.join(runDir(projectRoot, slug), LAUNCH_CLAIM);

/** The session that stages a launch: the launching thread of a detached driver, else the host's session. */
export const launchOwner = (env = process.env) => env.SDLC_RUN_THREAD || sessionOf(env) || null;

/** The launch claim of a workflow, or null. */
export function readLaunchClaim(projectRoot, slug) {
  try { return JSON.parse(readFileSync(launchClaimPath(projectRoot, slug), 'utf8')); } catch { return null; }
}

/**
 * Take the launch claim of a workflow with an exclusive create, under the lock of the claim file.
 * A fresh claim of another session refuses; a claim of the same session (or of one that cannot
 * be told) is taken again; a claim older than `staleMs` is taken over, and `tookOver` names it.
 */
export function takeLaunchClaim(projectRoot, slug, { sessionId = launchOwner(), host = hostname(), hostPid = null, now = Date.now(), staleMs = CLAIM_STALE_MS } = {}) {
  const file = path.join(ensureRunDir(projectRoot, slug), LAUNCH_CLAIM);
  const claim = { state: 'starting', host, hostPid, sessionId: sessionId ?? null, at: new Date(now).toISOString() };
  return withFileLock(file, () => {
    let tookOver = null;
    for (let i = 0; i < 3; i += 1) {
      try {
        writeFileSync(file, `${JSON.stringify(claim)}\n`, { flag: 'wx' });
        return { claim, ...(tookOver ? { tookOver } : {}) };
      } catch (e) { if (e.code !== 'EEXIST') throw e; }
      let old = null;
      try { old = JSON.parse(readFileSync(file, 'utf8')); } catch { /* a torn claim is stale */ }
      const at = Date.parse(old?.at ?? '');
      const age = Number.isFinite(at) ? now - at : Infinity;
      const other = Boolean(old?.sessionId && claim.sessionId && old.sessionId !== claim.sessionId);
      if (old?.state === 'starting' && age < staleMs && other) {
        throw refuse(
          `stage-yolo-driver: ${slug} was resumed by another session: its launch claim is ${Math.max(0, Math.round(age / 1000))} s old (session ${old.sessionId})`,
          agentFix(`Start no second run: the other session launches it. When that launch failed, its claim frees itself ${Math.round(staleMs / 1000)} s after it was made; stage again after that.`, stageLine(projectRoot, '--slug', slug)),
        );
      }
      if (other || age >= staleMs) tookOver = old;
      rmSync(file, { force: true });
    }
    throw refuse(`stage-yolo-driver: the launch claim of ${slug} is busy`, agentFix('Run the staging again in a moment.', stageLine(projectRoot, '--slug', slug)));
  });
}

/**
 * Remove the launch claim of a workflow. With `owner`, only a claim of that session (or of no
 * known session) is removed. Returns true when a claim was removed.
 */
export function releaseLaunchClaim(projectRoot, slug, { owner = undefined } = {}) {
  const file = launchClaimPath(projectRoot, slug);
  if (!existsSync(file)) return false;
  try {
    return withFileLock(file, () => {
      const old = (() => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } })();
      if (owner !== undefined && owner && old?.sessionId && old.sessionId !== owner) return false;
      rmSync(file, { force: true });
      return true;
    });
  } catch { return false; }
}

// ---------------------------------------------------------------- the pre-flight

/** The longest the pre-flight takes: a missing prerequisite costs seconds, not a stage. */
export const PREFLIGHT_MS = 5000;
/** The suites that a run uses: the slice suites and the packet suites. */
const RUN_SUITES = ['fast', 'affected', 'full', 'heavy'];

/** The program that a suite command starts: its first word after `VAR=value` settings, or null. */
export function runnerOf(command) {
  const words = String(command ?? '').trim().split(/\s+/).filter(Boolean);
  while (words.length && (/^[A-Za-z_][A-Za-z0-9_]*=/.test(words[0]) || words[0] === 'env')) words.shift();
  const w = (words[0] ?? '').replace(/^["']|["']$/g, '');
  return w || null;
}

const configOf = (projectRoot) => {
  try { return JSON.parse(readFileSync(path.join(projectRoot, '.ai', 'sdlc-config.json'), 'utf8').replace(/^﻿/, '')); } catch { return {}; }
};

/** The runners of the suites that are not found, through the shell of an agent's command (lib/agent-shell.mjs). */
function missingRunners(projectRoot, names, { env, timeoutMs, run }) {
  const missing = [];
  const bare = [];
  for (const n of names) {
    if (/[\\/]/.test(n)) { if (!existsSync(path.resolve(projectRoot, n))) missing.push(n); } else if (/^[A-Za-z0-9._+-]+$/.test(n)) bare.push(n);
  }
  if (!bare.length || timeoutMs <= 0) return missing;
  const probe = (sh) => (sh === 'cmd.exe' ? bare.map((n) => `(where /Q ${n} || echo missing: ${n})`).join(' & ') : bare.map((n) => `command -v ${n} >/dev/null 2>&1 || echo "missing: ${n}"`).join('; '));
  let sh = shellOf('', { env });
  sh = shellOf(probe(sh.name), { env });
  const r = run(sh.file, sh.args, { cwd: projectRoot, env: sh.env, shell: sh.shell, encoding: 'utf8', windowsHide: true, timeout: timeoutMs });
  // A shell that did not answer in time tells nothing: the run is not held back by a slow profile.
  if (r.error || r.status === null) return missing;
  for (const m of String(r.stdout ?? '').matchAll(/^missing: (\S+)/gm)) missing.push(m[1]);
  return missing;
}

const gitOut = (cwd, args, run, timeout) => {
  const r = run('git', ['-C', cwd, ...args], { encoding: 'utf8', windowsHide: true, timeout });
  return { ok: r.status === 0, out: String(r.stdout ?? '').trim(), timedOut: r.status === null };
};

/**
 * The checks before an unattended run, under PREFLIGHT_MS: each suite runner resolves on the PATH
 * of an agent's shell; git (with `git`): the base of the workflow is reachable, its branch exists
 * or can be made from the base, and the checkout holds no change that a move to the branch would
 * carry; the records can take a write; `gh` is logged in (with `gh`: a run that reaches a PR); and
 * the project's own `testProfile.preflight` command passes within 5 seconds. Returns null, or the
 * first failing item: `{ item, problem, fix }`, where `fix` is the fix of lib/fix.mjs.
 */
export function preflight(projectRoot, { slug = null, git = true, gh = false, env = process.env, run = spawnSync, shell = runShell, now = Date.now } = {}) {
  const end = now() + PREFLIGHT_MS;
  const left = () => Math.max(0, end - now());
  const cfg = configOf(projectRoot);
  // The records: a clone in a rebase or another computer's records take no write.
  if (linkedProject(projectRoot)) {
    const home = recordsHome();
    const blocked = cloneBlocked(home);
    if (blocked) return { item: 'records', problem: blocked, fix: agentFix(`Repair the records clone as the reason says, then run the staging again.`) };
    const machine = machineBlocked(home);
    if (machine) return { item: 'records', problem: machine, fix: personFix('Use the records on the computer that writes them, or give this computer its own name (records.machine in ~/.sdlc/config.json); then run the staging again.') };
  }
  // The suites: each runner is found where an agent's command looks for it.
  let profile = {};
  try { profile = readProfile(projectRoot); } catch { /* a config that does not parse has no suites */ }
  const runners = [...new Set(RUN_SUITES.map((s) => runnerOf(profile?.[s]?.command)).filter(Boolean))];
  if (runners.length) {
    const missing = missingRunners(projectRoot, runners, { env, timeoutMs: Math.min(left(), 3000), run });
    if (missing.length) {
      return { item: 'test runner', problem: `the test runner ${missing.join(', ')} of the suites is not found on the PATH of an agent's shell`, fix: personFix(`Install ${missing.join(', ')}, or put it on the PATH of the login shell (the profile that Git Bash reads on Windows), or set the suite command again with wf.mjs profile set; then run the staging again.`) };
    }
  }
  // git: the base and the branch of the workflow.
  // A folder that is no git checkout has no branch to check: the stages say so when they commit.
  if (git && left() > 0 && gitOut(projectRoot, ['rev-parse', '--is-inside-work-tree'], run, left()).ok) {
    let ix = null;
    try { ix = slug ? safeParseFrontmatter(readFileSync(path.join(workflowDir(projectRoot, slug), INDEX_NAME), 'utf8')).data : null; } catch { /* no index: nothing to check */ }
    const base = typeof ix?.['base-branch'] === 'string' && ix['base-branch'] ? ix['base-branch'] : null;
    const branch = typeof ix?.branch === 'string' && ix.branch && ix['branch-strategy'] !== 'none' ? ix.branch : null;
    const exists = (ref) => gitOut(projectRoot, ['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], run, left()).ok;
    const baseOk = !base || exists(base) || exists(`origin/${base}`);
    if (!baseOk && left() > 0) return { item: 'git', problem: `the base branch ${base} of ${slug} is not reachable in this checkout`, fix: agentFix(`Fetch it (git fetch origin ${base}), or correct base-branch in the index of ${slug}; then run the staging again.`) };
    if (branch && left() > 0) {
      const cur = gitOut(projectRoot, ['symbolic-ref', '--short', '-q', 'HEAD'], run, left());
      if (cur.ok && cur.out !== branch) {
        if (!exists(branch) && !base) return { item: 'git', problem: `the branch ${branch} of ${slug} does not exist, and its index names no base-branch to make it from`, fix: agentFix(`Make the branch (git branch ${branch} <base>), or set base-branch in the index of ${slug}; then run the staging again.`) };
        const dirty = gitOut(projectRoot, ['status', '--porcelain'], run, left());
        const carried = dirty.ok ? dirty.out.split(/\r?\n/).filter(Boolean).map((l) => l.slice(3)).filter((p) => !/^"?\.(ai|scratch)\//.test(p)) : [];
        if (carried.length) return { item: 'git', problem: `the checkout is on ${cur.out}, not on ${branch}, and holds ${carried.length} changed file${carried.length === 1 ? '' : 's'} (${carried.slice(0, 3).join(', ')}${carried.length > 3 ? ', …' : ''}) that the move to ${branch} would carry`, fix: personFix(`Commit or stash those changes on ${cur.out}, or check out ${branch} yourself; then run the staging again.`) };
      }
    }
  }
  // gh: a run that reaches a PR needs it logged in.
  if (gh && left() > 0) {
    const r = run('gh', ['auth', 'status'], { cwd: projectRoot, encoding: 'utf8', windowsHide: true, timeout: Math.min(left(), 4000) });
    if (r.error?.code === 'ENOENT') return { item: 'gh', problem: 'the GitHub CLI (gh) is not installed, and the run reaches a pull request', fix: personFix('Install the GitHub CLI and run gh auth login; then run the staging again.') };
    if (r.status !== null && r.status !== 0) return { item: 'gh', problem: 'the GitHub CLI (gh) is not logged in, and the run reaches a pull request', fix: personFix('Run gh auth login; then run the staging again.') };
  }
  // The project's own check (a container that must be up), within 5 seconds.
  const own = typeof cfg?.testProfile?.preflight === 'string' ? cfg.testProfile.preflight.trim() : '';
  if (own) {
    const r = shell(own, { cwd: projectRoot, timeoutMs: PREFLIGHT_MS, shell: 'agent', env });
    if (r.timedOut || r.status !== 0) {
      const tail = String(`${r.stdout ?? ''}\n${r.stderr ?? ''}`).trim().split(/\r?\n/).filter(Boolean).slice(-2).join(' ');
      return { item: 'testProfile.preflight', problem: `the project's pre-flight command ${r.timedOut ? 'ran past 5 seconds' : `failed (exit ${r.status})`}: ${own}${tail ? ` — ${tail}` : ''}`, fix: personFix(`Make the pre-flight command pass (testProfile.preflight in .ai/sdlc-config.json names what the run needs, for example a database container that is up); then run the staging again.`) };
    }
  }
  return null;
}

/** The pre-flight as a refusal: throws with the failing item and its fix, or returns. */
export function requirePreflight(projectRoot, opts = {}, who = 'stage-yolo-driver') {
  const p = preflight(projectRoot, opts);
  if (p) throw refuse(`${who}: pre-flight: ${p.item}: ${p.problem}`, p.fix);
}

/**
 * Stage the driver into `<projectRoot>/.scratch/wf/yolo.js`.
 *
 * @param {string} projectRoot absolute root of the repo that owns .ai/workflows
 * @param {{ source?: string, version?: string, log?: (line: string) => void }} [opts]
 *   test seams: `source` overrides the driver file, `version` the stamp,
 *   `log` receives the CAUTION line (default: console.error).
 * @returns {{ scriptPath: string, version: string|null, sha256: string, overwroteHotPatch: boolean, models: object, recordsRoot: string, issues?: object }}
 */
export function stageYoloDriver(projectRoot, opts = {}) {
  if (typeof projectRoot !== 'string' || !path.isAbsolute(projectRoot)) {
    throw refuse(`stage-yolo-driver: projectRoot must be an absolute path (got ${JSON.stringify(projectRoot)})`, agentFix('Run it again with the absolute path of the project root.', stageLine('<absolute projectRoot>')));
  }
  if (!existsSync(workflowsRoot(projectRoot))) {
    throw refuse(`stage-yolo-driver: ${projectRoot} has no .ai/workflows — pass the repo root that owns the workflow`, agentFix('Run it again with the root of the repo that holds .ai/workflows (git rev-parse --show-toplevel in the main checkout names it).', stageLine('<absolute projectRoot>')));
  }
  const name = opts.driver ?? 'yolo';
  // ONE DRIVER PER WORKFLOW. A run that says running, in a host process that lives, is not
  // replaced by silence alone: two drivers on one tree edit and commit over each other.
  if (opts.slug && name === 'yolo' && !opts.takeOver) {
    const p = (opts.progressOf ?? progressOf)(workflowDir(projectRoot, opts.slug), opts.slug);
    if (p && p.status === 'running' && p.hostAlive === true) {
      throw refuse(
        `stage-yolo-driver: a run of ${opts.slug} is recorded as running (${[p.stage, p.slice].filter(Boolean).join(' ') || 'no stage'}, run ${p.run ?? 'unknown'}), and its host process ${p.hostPid} is alive. Its last line is ${p.quietMinutes ?? '?'} min old; a long command writes no line`,
        agentFix('Look at the run first: the Workflow tasks of your own session, or on Codex the driver process of the run (wf.mjs drive --view). When it still runs, start no second run: wait for it, or ask it to stop with a stop request. When it does not run (it was stopped, or it belongs to a session that ended), start again with --take-over: this staging command, or wf.mjs drive with --take-over on Codex.', stageLine(projectRoot, '--slug', opts.slug, '--take-over')),
      );
    }
  }
  if (!DRIVERS.includes(name)) throw refuse(`stage-yolo-driver: the driver is one of ${DRIVERS.join(', ')}`, agentFix(`Run it again with --driver ${DRIVERS.join(' or --driver ')}.`, stageLine(projectRoot, '--driver', DRIVERS[0])));
  // The pre-flight, then the launch claim: one launch of a workflow at a time, after its checks pass.
  // A staging that fails after the claim frees it at once.
  if (opts.slug && name === 'yolo' && opts.claim !== false) {
    if (opts.preflight) requirePreflight(projectRoot, { slug: opts.slug, git: true, gh: Boolean(opts.reachesPr) });
    const taken = takeLaunchClaim(projectRoot, opts.slug, opts.sessionId !== undefined ? { sessionId: opts.sessionId } : {});
    if (taken.tookOver) (opts.log ?? ((line) => console.error(line)))(`stage-yolo-driver: took over the launch claim of ${opts.slug} made at ${taken.tookOver.at ?? 'an unknown time'}${taken.tookOver.sessionId ? ` by session ${taken.tookOver.sessionId}` : ''}: that launch did not start within ${Math.round(CLAIM_STALE_MS / 1000)} s.`);
    try {
      return { ...stageYoloDriver(projectRoot, { ...opts, preflight: false, claim: false, takeOver: true }), claim: { at: taken.claim.at, ...(taken.tookOver ? { tookOver: taken.tookOver.at ?? null } : {}) } };
    } catch (e) {
      releaseLaunchClaim(projectRoot, opts.slug);
      throw e;
    }
  }
  // A packet keeps the plugin version of its first staging (`pin`); any other workflow stages the installed one.
  const currentRoot = opts.pluginRoot ?? PLUGIN_ROOT;
  const currentVersion = opts.version ?? pluginVersion(currentRoot);
  const pin = opts.slug && !opts.source ? packetPin(projectRoot, opts.slug, { currentRoot, currentVersion, repin: Boolean(opts.repin), store: opts.pinsDir ?? pinsDir() }) : null;
  const source = opts.source ?? path.join(pin ? pin.root : currentRoot, 'skills', 'wf', 'workflows', `${name}.js`);
  const log = opts.log ?? ((line) => console.error(line));
  const bytes = Buffer.from(stagedText(readFileSync(source, 'utf8'), pin ? opsTableOf(pin.root, pin.version) : opsTable()), 'utf8');
  const digest = sha256(bytes);

  const scratchDir = path.join(projectRoot, '.scratch');
  const stageDir = path.join(scratchDir, 'wf');
  const scriptPath = path.join(stageDir, `${name}.js`);
  mkdirSync(stageDir, { recursive: true });

  const ignoreFile = path.join(scratchDir, '.gitignore');
  if (!existsSync(ignoreFile)) writeFileSync(ignoreFile, '*\n');

  let overwroteHotPatch = false;
  if (existsSync(scriptPath) && sha256(readFileSync(scriptPath)) !== digest) {
    overwroteHotPatch = true;
    log(
      `CAUTION: ${scriptPath} differed from the plugin source and was overwritten. ` +
        'A mid-run hot-patch lives on only in .ai/patches/<date>-<symbol>.md (yolo.md, "Hot-patching the driver mid-run").',
    );
  }
  writeFileSync(scriptPath, bytes);

  const version = pin ? pin.version : currentVersion;
  const sidecar = { source, version, sha256: digest, stagedAt: new Date().toISOString(), ...(pin ? { pinned: true } : {}) };
  writeFileSync(`${scriptPath}.source.json`, `${JSON.stringify(sidecar, null, 2)}\n`);

  // The session passes `models` on as `args.models`, so each stage runs on the model of the config.
  let models = {};
  let issues = null;
  let watchMode = 'task';
  try {
    const cfg = JSON.parse(readFileSync(path.join(projectRoot, '.ai', 'sdlc-config.json'), 'utf8').replace(/^﻿/, ''));
    if (cfg?.yolo?.watch === 'monitor') watchMode = 'monitor';
    models = modelsOf(cfg);
    issues = issuesOf(cfg);
  } catch { /* no config: every stage on Opus, the default issue limits */ }
  // The session passes `recordsRoot` on too: a linked project keeps its records in the records home.
  const staged = { scriptPath, version, sha256: digest, overwroteHotPatch, models, recordsRoot: workflowsRoot(projectRoot), ...(issues ? { issues } : {}) };
  // The session runs the scripts of the pinned copy: `skillDir` is its <skill-dir>, `<skillDir>/reference` its referenceRoot.
  if (pin) staged.pin = { version: pin.version, skillDir: pin.skillDir, ...(pin.newer ? { newer: pin.newer } : {}), ...(pin.pinLost ? { pinLost: pin.pinLost } : {}), ...(pin.repinned ? { repinned: pin.repinned } : {}) };
  // The launch asks how the run settles the decisions of the person; the answer sets `delegate`.
  if (opts.slug) {
    staged.delegate = runDelegatedIn(workflowDir(projectRoot, opts.slug));
    // The answer that binds: the live steer of the workflow first, then the project's standing
    // answer. With one, the launch does not ask the question again.
    const bound = boundAnswer(projectRoot, workflowDir(projectRoot, opts.slug), RUN_DECISIONS_KEY);
    if (bound) {
      staged.runDecisions = bound;
      if (bound.source === 'standing') staged.delegate = delegatesDecisions(bound.answer);
    }
    // The ship question is asked at the start of every run: a yes holds only for this run.
    staged.ship = Boolean(shipUnattendedIn(workflowDir(projectRoot, opts.slug)));
  }
  // The walk of the last run of the slug (progress.json): a relaunch drives the same slices.
  const walk = opts.slug ? readProgress(workflowDir(projectRoot, opts.slug))?.walk : null;
  if (typeof walk === 'string' && walk) staged.walk = walk;
  // The watch of the run, as the calls to make right after the Workflow call: the session starts
  // it from this result, not from a reading of the commentary card.
  if (opts.slug) {
    const skillDir = pin?.skillDir ?? path.join(PLUGIN_ROOT, 'skills', 'wf');
    const watch = { command: `node "${path.join(skillDir, 'scripts', 'yolo-watch.mjs')}" "${projectRoot}" ${opts.slug}`, description: `${name} ${opts.slug}`, timeout_ms: 1800000 };
    const monitor = [{ tool: 'ToolSearch', query: 'select:Monitor' }, { tool: 'Monitor', ...watch }];
    // A launch reads the watch from now on: the events of an earlier run are not news to it.
    try { ensureRunDir(projectRoot, opts.slug); writeWatchAck(projectRoot, opts.slug, cursorNow(projectRoot, opts.slug)); } catch { /* a wait with no cursor then starts at now */ }
    // `yolo.watch: "task"` (the default): the session waits on the MCP, and the Monitor watch is the
    // fallback. `"monitor"` keeps the Monitor watch.
    staged.watch = watchMode;
    staged.next = watchMode === 'task'
      ? [{ tool: 'wf_wait', arguments: { for: 'run', slug: opts.slug, source: 'watch' }, why: 'call it now: it starts the watch job and returns a Task that wakes the session with each event; then end the turn. With no Task, its next is the Monitor watch' }]
      : monitor;
    if (watchMode === 'task') staged.fallback = monitor;
  }
  return staged;
}

export function main(argv = process.argv.slice(2)) {
  const projectRoot = argv[0];
  const at = argv.indexOf('--driver');
  const driver = at > -1 ? argv[at + 1] : 'yolo';
  const slugAt = argv.indexOf('--slug');
  const slug = slugAt > -1 ? argv[slugAt + 1] : undefined;
  if (!projectRoot) {
    console.error('usage: node scripts/stage-yolo-driver.mjs <absolute projectRoot>');
    for (const l of fixLines(agentFix('Run it again with the absolute path of the project root.', stageLine('<absolute projectRoot>')))) console.error(l);
    return 2;
  }
  try {
    // A failed launch frees its claim at once: the session runs this after a Workflow call that failed.
    if (argv.includes('--release')) {
      if (!slug) throw refuse('stage-yolo-driver: --release needs --slug <slug>', agentFix('Run it again with the slug of the launch that failed.', stageLine(projectRoot, '--slug', '<slug>', '--release')));
      console.log(JSON.stringify({ released: releaseLaunchClaim(path.resolve(projectRoot), slug, { owner: launchOwner() }) }));
      return 0;
    }
    console.log(JSON.stringify(stageYoloDriver(path.resolve(projectRoot), { driver, slug, takeOver: argv.includes('--take-over'), repin: argv.includes('--repin'), preflight: true })));
    return 0;
  } catch (err) {
    console.error(err.message);
    for (const l of fixLines(err.fix ?? defectFix('stage-yolo-driver.mjs', err))) console.error(l);
    return 1;
  }
}

if (isMainModule(import.meta.url)) {
  process.exitCode = main();
}
