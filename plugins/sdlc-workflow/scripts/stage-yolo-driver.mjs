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
 * With `--slug`, the staging refuses while a run of that workflow is recorded as running in a host
 * process that is alive. `--take-over` starts over such a run, after the session saw that no task of it runs.
 * `--driver` stages another Workflow script of skills/wf/workflows/ the same
 * way, beside yolo.js. `--slug` adds `delegate`: true when the live `run-decisions`
 * steer of the workflow takes the recommended option, so the launch passes `delegate: true`.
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
import { runDelegatedIn } from '../lib/decisions.mjs';
import { limitsOfConfig } from '../lib/limits.mjs';
import { progressOf, readProgress } from '../lib/progress.mjs';
import { workflowDir, workflowsRoot } from '../lib/records-root.mjs';
import { agentFix, defectFix, fixLines, refuse } from '../lib/fix.mjs';
import { opsTable } from '../lib/ops/render.mjs';
import { cursorNow } from '../lib/run-events.mjs';
import { ensureRunDir } from '../lib/run-files.mjs';
import { writeWatchAck } from '../lib/watch-events.mjs';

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
  let limits = limitsOfConfig(null);
  let watchMode = 'task';
  try {
    const cfg = JSON.parse(readFileSync(path.join(projectRoot, '.ai', 'sdlc-config.json'), 'utf8').replace(/^﻿/, ''));
    if (cfg?.yolo?.watch === 'monitor') watchMode = 'monitor';
    models = modelsOf(cfg);
    issues = issuesOf(cfg);
    limits = limitsOfConfig(cfg);
  } catch { /* no config: every stage on Opus, the default issue and size limits */ }
  // The session passes `recordsRoot` on too: a linked project keeps its records in the records home.
  const staged = { scriptPath, version, sha256: digest, overwroteHotPatch, models, recordsRoot: workflowsRoot(projectRoot), limits, ...(issues ? { issues } : {}) };
  // The session runs the scripts of the pinned copy: `skillDir` is its <skill-dir>, `<skillDir>/reference` its referenceRoot.
  if (pin) staged.pin = { version: pin.version, skillDir: pin.skillDir, ...(pin.newer ? { newer: pin.newer } : {}), ...(pin.pinLost ? { pinLost: pin.pinLost } : {}), ...(pin.repinned ? { repinned: pin.repinned } : {}) };
  // The launch asks how the run settles the decisions of the person; the answer sets `delegate`.
  if (opts.slug) staged.delegate = runDelegatedIn(workflowDir(projectRoot, opts.slug));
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
    console.log(JSON.stringify(stageYoloDriver(path.resolve(projectRoot), { driver, slug, takeOver: argv.includes('--take-over'), repin: argv.includes('--repin') })));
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
