// tests/unit/stage-yolo-driver.test.mjs
//
// The Workflow tool refuses a `scriptPath` outside the working directory, so
// yolo.md Step 0 stages skills/wf/workflows/yolo.js into
// <projectRoot>/.scratch/wf/yolo.js at every launch. These tests prove the
// staged copy is the source with the table of the operations of wf filled in, the directory ignores itself, a hot-patched
// copy is overwritten with a CAUTION, and a wrong root is refused.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { stageYoloDriver, stagedText, DRIVER_SOURCE } from '../../scripts/stage-yolo-driver.mjs';
import { actAsPerson } from '../helpers/person.mjs';

// The writes of the person in this file run with the proof of a confirmed wf_person call.
actAsPerson();

const PLUGIN_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = join(PLUGIN_ROOT, 'scripts', 'stage-yolo-driver.mjs');

function scratchRepo() {
  const root = mkdtempSync(join(tmpdir(), 'sdlc-stage-yolo-'));
  mkdirSync(join(root, '.ai', 'workflows'), { recursive: true });
  return root;
}

test('stages the source, with its table of operations, under .scratch/wf with a self-ignoring directory and a sidecar', () => {
  const root = scratchRepo();
  try {
    const lines = [];
    const r = stageYoloDriver(root, { log: (l) => lines.push(l) });
    assert.equal(r.scriptPath, join(root, '.scratch', 'wf', 'yolo.js'));
    assert.ok(isAbsolute(r.scriptPath));
    assert.equal(readFileSync(r.scriptPath, 'utf8'), stagedText(readFileSync(DRIVER_SOURCE, 'utf8')));
    assert.equal(r.overwroteHotPatch, false);
    assert.equal(lines.length, 0);
    assert.equal(readFileSync(join(root, '.scratch', '.gitignore'), 'utf8'), '*\n');
    const sidecar = JSON.parse(readFileSync(`${r.scriptPath}.source.json`, 'utf8'));
    assert.equal(sidecar.sha256, r.sha256);
    assert.equal(sidecar.source, DRIVER_SOURCE);
    assert.match(String(r.version), /^\d+\.\d+\.\d+/);
    assert.equal(r.recordsRoot, join(root, '.ai', 'workflows'), 'an unlinked project keeps its records in place');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('overwrites a hot-patched staged copy and says so; an identical copy is silent', () => {
  const root = scratchRepo();
  try {
    const first = stageYoloDriver(root, { log: () => {} });
    writeFileSync(first.scriptPath, `${readFileSync(first.scriptPath, 'utf8')}\n// hot-patch\n`);
    const lines = [];
    const second = stageYoloDriver(root, { log: (l) => lines.push(l) });
    assert.equal(second.overwroteHotPatch, true);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^CAUTION: .*overwritten/);
    assert.match(lines[0], /\.ai\/patches\//);
    assert.equal(readFileSync(second.scriptPath, 'utf8'), stagedText(readFileSync(DRIVER_SOURCE, 'utf8')));
    const third = stageYoloDriver(root, { log: (l) => lines.push(l) });
    assert.equal(third.overwroteHotPatch, false);
    assert.equal(lines.length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('leaves an existing .scratch/.gitignore untouched', () => {
  const root = scratchRepo();
  try {
    mkdirSync(join(root, '.scratch'), { recursive: true });
    writeFileSync(join(root, '.scratch', '.gitignore'), 'sources/\n');
    stageYoloDriver(root, { log: () => {} });
    assert.equal(readFileSync(join(root, '.scratch', '.gitignore'), 'utf8'), 'sources/\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('refuses a relative root and a root without .ai/workflows', () => {
  assert.throws(() => stageYoloDriver('relative/path'), /absolute path/);
  const root = mkdtempSync(join(tmpdir(), 'sdlc-stage-yolo-bare-'));
  try {
    assert.throws(() => stageYoloDriver(root), /no \.ai\/workflows/);
    assert.equal(existsSync(join(root, '.scratch')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CLI prints one JSON line with the staged path and exits 0', () => {
  const root = scratchRepo();
  try {
    const r = spawnSync(process.execPath, [SCRIPT, root], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const out = r.stdout.trim().split('\n');
    assert.equal(out.length, 1);
    const parsed = JSON.parse(out[0]);
    assert.equal(parsed.scriptPath, join(root, '.scratch', 'wf', 'yolo.js'));
    assert.equal(parsed.overwroteHotPatch, false);
    assert.ok(existsSync(parsed.scriptPath));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CLI exits 2 without an argument and 1 on a bad root', () => {
  const none = spawnSync(process.execPath, [SCRIPT], { encoding: 'utf8' });
  assert.equal(none.status, 2);
  const bare = mkdtempSync(join(tmpdir(), 'sdlc-stage-yolo-cli-bad-'));
  try {
    const bad = spawnSync(process.execPath, [SCRIPT, bare], { encoding: 'utf8' });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /no \.ai\/workflows/);
  } finally {
    rmSync(bare, { recursive: true, force: true });
  }
});

test('CLI --driver: the wave driver is gone, so campaign-wave is refused', () => {
  const root = scratchRepo();
  try {
    const old = spawnSync(process.execPath, [SCRIPT, root, '--driver', 'campaign-wave'], { encoding: 'utf8' });
    assert.equal(old.status, 1);
    assert.match(old.stderr, /the driver is one of yolo, optimize/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('--slug: the walk that the last run recorded comes back to the relaunch', () => {
  const root = scratchRepo();
  mkdirSync(join(root, '.ai', 'workflows', 'demo'), { recursive: true });
  const wfCli = join(PLUGIN_ROOT, 'scripts', 'wf.mjs');
  const set = (walk) => spawnSync(process.execPath, [wfCli, 'progress', 'set', root, 'demo', '--run', 'r1', '--stage', 'plan', '--walk', walk], { encoding: 'utf8' });
  try {
    assert.equal(stageYoloDriver(root, { slug: 'demo', log: () => {} }).walk, undefined, 'no run yet: no walk');
    assert.equal(set('slice:api').status, 0);
    assert.equal(stageYoloDriver(root, { slug: 'demo', log: () => {} }).walk, 'slice:api');
    assert.notEqual(set('until tomorrow').status, 0, 'a walk of another shape is refused');
    assert.equal(stageYoloDriver(root, { slug: 'demo', log: () => {} }).walk, 'slice:api');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('--slug: the watch is a wait on the MCP by default, and the Monitor with yolo.watch monitor; a launch reads the watch from now', async () => {
  const { appendWatchEvents, readWatchAck, watchEventsPath } = await import('../../lib/watch-events.mjs');
  const root = scratchRepo();
  mkdirSync(join(root, '.ai', 'workflows', 'demo'), { recursive: true });
  try {
    appendWatchEvents(watchEventsPath(root, 'demo'), [{ event: 'run-end', slug: 'demo' }]);
    const task = stageYoloDriver(root, { slug: 'demo', log: () => {} });
    assert.equal(task.watch, 'task');
    assert.deepEqual(task.next.map((c) => [c.tool, c.arguments?.source]), [['wf_wait', 'watch']]);
    assert.deepEqual(task.fallback.map((c) => c.tool), ['ToolSearch', 'Monitor']);
    assert.match(readWatchAck(root, 'demo'), /-1$/, 'the run-end of an earlier run is past');
    writeFileSync(join(root, '.ai', 'sdlc-config.json'), JSON.stringify({ yolo: { watch: 'monitor' } }));
    const plain = stageYoloDriver(root, { slug: 'demo', log: () => {} });
    assert.equal(plain.watch, 'monitor');
    assert.deepEqual(plain.next.map((c) => c.tool), ['ToolSearch', 'Monitor']);
    assert.equal(plain.fallback, undefined);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('--slug: the run-decisions answer of the launch sets delegate', async () => {
  const { addDecision, RUN_DECISIONS_KEY, RUN_DECISIONS_OPTIONS, RUN_DECISIONS_QUESTION } = await import('../../lib/decisions.mjs');
  const root = scratchRepo();
  const dir = join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  const cli = () => JSON.parse(spawnSync(process.execPath, [SCRIPT, root, '--slug', 'demo'], { encoding: 'utf8' }).stdout);
  try {
    assert.equal(stageYoloDriver(root).delegate, undefined, 'no slug: no delegate field');
    assert.equal(cli().delegate, false, 'no answer: the run stops and waits');
    addDecision(dir, { by: 'person', kind: 'steer', key: RUN_DECISIONS_KEY, question: RUN_DECISIONS_QUESTION, answer: RUN_DECISIONS_OPTIONS[1] });
    assert.equal(cli().delegate, true);
    addDecision(dir, { by: 'person', kind: 'steer', key: RUN_DECISIONS_KEY, question: RUN_DECISIONS_QUESTION, answer: RUN_DECISIONS_OPTIONS[0] });
    assert.equal(stageYoloDriver(root, { slug: 'demo' }).delegate, false, 'the newest answer of a later launch wins');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('--slug: the ship-unattended yes holds for one run, until a run reaches its endpoint', async () => {
  const { addDecision, SHIP_UNATTENDED_KEY, SHIP_UNATTENDED_OPTIONS, SHIP_UNATTENDED_QUESTION } = await import('../../lib/decisions.mjs');
  const root = scratchRepo();
  const dir = join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  const journal = join(dir, '.driver-journal.jsonl');
  const end = (ms, stoppedAt = null) => writeFileSync(journal, `${JSON.stringify({ event: 'run-end', at: new Date(Date.now() + ms).toISOString(), ...(stoppedAt ? { stoppedAt } : {}) })}\n`, { flag: 'a' });
  const say = (answer, by = 'person') => addDecision(dir, { by, kind: 'steer', key: SHIP_UNATTENDED_KEY, question: SHIP_UNATTENDED_QUESTION, answer });
  try {
    assert.equal(stageYoloDriver(root, { slug: 'demo' }).ship, false, 'no answer: the launch asks');
    say(SHIP_UNATTENDED_OPTIONS[1]);
    assert.equal(stageYoloDriver(root, { slug: 'demo' }).ship, false, 'a no: the run stops before ship');
    say(SHIP_UNATTENDED_OPTIONS[0]);
    assert.equal(stageYoloDriver(root, { slug: 'demo' }).ship, true);
    end(1000, 'questions');
    assert.equal(stageYoloDriver(root, { slug: 'demo' }).ship, true, 'a run that stopped and is launched again keeps the yes');
    end(2000);
    assert.equal(stageYoloDriver(root, { slug: 'demo' }).ship, false, 'after a run reached its endpoint, the next run asks again');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the ship-unattended yes is the person\'s: an agent\'s yes does not ship', async () => {
  const { addDecision, SHIP_UNATTENDED_KEY, SHIP_UNATTENDED_OPTIONS, SHIP_UNATTENDED_QUESTION, shipUnattendedIn } = await import('../../lib/decisions.mjs');
  const root = scratchRepo();
  const dir = join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  try {
    addDecision(dir, { by: 'stage', kind: 'steer', key: SHIP_UNATTENDED_KEY, question: SHIP_UNATTENDED_QUESTION, answer: SHIP_UNATTENDED_OPTIONS[0] });
    assert.equal(shipUnattendedIn(dir), null);
    assert.equal(stageYoloDriver(root, { slug: 'demo' }).ship, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
