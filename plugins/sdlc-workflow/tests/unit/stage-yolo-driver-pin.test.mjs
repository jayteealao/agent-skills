// tests/unit/stage-yolo-driver-pin.test.mjs
//
// A work packet keeps the plugin version of its first staging. These tests build two fake
// installed versions side by side, as a host cache holds them, and prove that a packet keeps
// its version across relaunches, that a workflow that is not a packet stages the installed
// version, that --repin moves a packet after a steer of the person, and that a lost pin falls
// back to the installed version with pinLost.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { stageYoloDriver, REPIN_KEY } from '../../scripts/stage-yolo-driver.mjs';
import { addDecision } from '../../lib/decisions.mjs';
import { readDoc } from '../../lib/records.mjs';
import { actAsPerson, withoutProof } from '../helpers/person.mjs';

// --repin is a choice of the person: the test process carries the host proof.
actAsPerson();

const PLUGIN_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SCRIPT = join(PLUGIN_ROOT, 'scripts', 'stage-yolo-driver.mjs');
const V1 = '99.0.0-fake.1';
const V2 = '99.0.0-fake.2';

/** One fake installed plugin version: a package.json, a driver and an ops table of its own. */
function fakeVersion(cache, version) {
  const root = join(cache, version);
  mkdirSync(join(root, 'skills', 'wf', 'workflows'), { recursive: true });
  mkdirSync(join(root, 'lib', 'ops'), { recursive: true });
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version }));
  writeFileSync(join(root, 'skills', 'wf', 'workflows', 'yolo.js'), `const WF_OPS = null\n// driver ${version}\n`);
  writeFileSync(join(root, 'lib', 'ops', 'render.mjs'), `export const opsTable = () => ({ built: ${JSON.stringify(version)} });\n`);
  mkdirSync(join(root, 'docs'), { recursive: true });
  writeFileSync(join(root, 'docs', 'big.md'), 'not part of a pin\n');
  return root;
}

function setup({ packet = true } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'sdlc-stage-pin-'));
  const root = join(base, 'repo');
  const cache = join(base, 'cache');
  const pins = join(base, 'pins');
  const dir = join(root, '.ai', 'workflows', 'pk');
  mkdirSync(dir, { recursive: true });
  const fm = ['schema: sdlc/v1', 'type: index', 'slug: pk', ...(packet ? ['origin-packet: .ai/workflows/list/work/pk.md'] : [])];
  writeFileSync(join(dir, '00-index.md'), `---\n${fm.join('\n')}\n---\n\n# pk\n`);
  const v1 = fakeVersion(cache, V1);
  const v2 = fakeVersion(cache, V2);
  const stage = (installed, more = {}) => stageYoloDriver(root, { slug: 'pk', pluginRoot: installed, pinsDir: pins, log: () => {}, progressOf: () => null, ...more });
  return { base, root, dir, cache, pins, v1, v2, stage, done: () => rmSync(base, { recursive: true, force: true }) };
}

const stagedDriver = (r) => readFileSync(r.scriptPath, 'utf8');

test('a packet keeps the version of its first staging across relaunches, and says when a newer one is installed', () => {
  const t = setup();
  try {
    const first = t.stage(t.v1);
    assert.equal(first.version, V1);
    assert.equal(first.pin.version, V1);
    assert.equal(first.pin.newer, undefined);
    assert.equal(readDoc(t.dir, '00-index.md').frontmatter['plugin-version'], V1);
    assert.equal(first.pin.skillDir, join(t.pins, V1, 'skills', 'wf').replace(/\\/g, '/'));
    assert.match(stagedDriver(first), /driver 99\.0\.0-fake\.1/);
    assert.match(stagedDriver(first), /"built":"99\.0\.0-fake\.1"/, 'the ops table comes from the pinned lib');
    assert.equal(existsSync(join(t.pins, V1, 'docs')), false, 'docs are not part of a pin');
    assert.ok(existsSync(join(t.pins, V1, '.pin.json')));

    // The person updates the plugin mid-run, and the host deletes the old cache folder.
    rmSync(t.v1, { recursive: true, force: true });
    const again = t.stage(t.v2);
    assert.equal(again.version, V1);
    assert.equal(again.pin.newer, V2, 'the walk tells the person that the newer version applies at the next packet');
    assert.equal(again.pin.pinLost, undefined);
    assert.match(stagedDriver(again), /driver 99\.0\.0-fake\.1/);
    assert.match(stagedDriver(again), /"built":"99\.0\.0-fake\.1"/);
    assert.equal(JSON.parse(readFileSync(`${again.scriptPath}.source.json`, 'utf8')).pinned, true);
    assert.equal(readDoc(t.dir, '00-index.md').frontmatter['plugin-version'], V1);
  } finally { t.done(); }
});

test('a workflow that is not a packet stages the installed version and records nothing', () => {
  const t = setup({ packet: false });
  try {
    const a = t.stage(t.v1);
    assert.equal(a.pin, undefined);
    assert.equal(a.version, V1);
    const b = t.stage(t.v2);
    assert.equal(b.version, V2);
    assert.match(stagedDriver(b), /driver 99\.0\.0-fake\.2/);
    assert.equal(readDoc(t.dir, '00-index.md').frontmatter['plugin-version'], undefined);
    assert.equal(existsSync(t.pins), false);
    assert.throws(() => t.stage(t.v2, { repin: true }), /not a work packet/);
  } finally { t.done(); }
});

test('--repin moves a packet to the installed version only after a steer of the person, once a steer', () => {
  const t = setup();
  try {
    t.stage(t.v1);
    assert.throws(() => t.stage(t.v2, { repin: true }), /plugin-version steer/);
    addDecision(t.dir, { kind: 'steer', by: 'stage', key: REPIN_KEY, question: 'Move it?', answer: 'yes' });
    assert.throws(() => t.stage(t.v2, { repin: true }), /plugin-version steer/, 'a steer of a stage is not the person');
    const { entry } = addDecision(t.dir, { kind: 'steer', by: 'person', key: REPIN_KEY, question: 'Move this packet to the installed plugin version?', answer: 'yes, move it now' });
    // The main session of an agent host, with no wf_person token: the steer of the person is the proof.
    const prior = process.env.CLAUDECODE;
    process.env.CLAUDECODE = '1';
    let moved;
    try { moved = withoutProof(() => t.stage(t.v2, { repin: true })); } finally {
      if (prior === undefined) delete process.env.CLAUDECODE; else process.env.CLAUDECODE = prior;
    }
    assert.equal(moved.version, V2);
    assert.deepEqual(moved.pin.repinned, { from: V1, to: V2, by: entry.id });
    assert.equal(readDoc(t.dir, '00-index.md').frontmatter['repinned-by'], entry.id);
    assert.throws(() => t.stage(t.v2, { repin: true }), /already moved the packet once/, 'one steer moves the packet once');
    assert.equal(moved.pin.newer, undefined);
    assert.match(stagedDriver(moved), /driver 99\.0\.0-fake\.2/);
    assert.equal(readDoc(t.dir, '00-index.md').frontmatter['plugin-version'], V2);
    assert.equal(t.stage(t.v2).version, V2, 'the new pin holds at the next launch');
  } finally { t.done(); }
});

test('a pinned version whose copy is restored from its cache folder; with neither, the packet moves with pinLost', () => {
  const t = setup();
  try {
    t.stage(t.v1);
    rmSync(join(t.pins, V1), { recursive: true, force: true });
    const restored = t.stage(t.v2);
    assert.equal(restored.version, V1, 'the cache folder of the pinned version still exists');
    assert.ok(existsSync(join(t.pins, V1, '.pin.json')));

    rmSync(join(t.pins, V1), { recursive: true, force: true });
    rmSync(t.v1, { recursive: true, force: true });
    const lost = t.stage(t.v2);
    assert.equal(lost.pin.pinLost, V1);
    assert.equal(lost.version, V2);
    assert.match(stagedDriver(lost), /driver 99\.0\.0-fake\.2/);
    assert.equal(readDoc(t.dir, '00-index.md').frontmatter['plugin-version'], V2);
  } finally { t.done(); }
});

test('a hot-patched staged copy of a pinned packet is overwritten with the pinned driver and a CAUTION', () => {
  const t = setup();
  try {
    const first = t.stage(t.v1);
    writeFileSync(first.scriptPath, `${stagedDriver(first)}// hot-patch\n`);
    const lines = [];
    const second = t.stage(t.v2, { log: (l) => lines.push(l) });
    assert.equal(second.overwroteHotPatch, true);
    assert.match(lines[0], /^CAUTION: /);
    assert.equal(stagedDriver(second), stagedDriver(first).replace(/\/\/ hot-patch\n$/, ''));
  } finally { t.done(); }
});

test('CLI: a packet pins a copy of the real plugin runtime outside .ai/', () => {
  const t = setup();
  try {
    const r = spawnSync(process.execPath, [SCRIPT, t.root, '--slug', 'pk'], { encoding: 'utf8', env: { ...process.env, SDLC_PLUGIN_PINS: t.pins, WF_ACTOR: '' } });
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    const version = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'package.json'), 'utf8')).version;
    assert.equal(out.pin.version, version);
    const pinRoot = join(t.pins, version);
    for (const p of ['lib', 'scripts', 'mcp', join('skills', 'wf', 'scripts', 'wf.mjs'), join('skills', 'wf', 'reference')]) assert.ok(existsSync(join(pinRoot, p)), p);
    for (const p of ['docs', 'tests', 'hooks']) assert.equal(existsSync(join(pinRoot, p)), false, p);
    const mark = JSON.parse(readFileSync(join(pinRoot, '.pin.json'), 'utf8'));
    assert.ok(mark.bytes < 12 * 1024 * 1024, `a pin stays small (${mark.bytes} bytes)`);
    // The pinned wf.mjs runs on its own.
    const sd = spawnSync(process.execPath, [join(pinRoot, 'skills', 'wf', 'scripts', 'wf.mjs'), 'skill-dir'], { encoding: 'utf8' });
    assert.equal(sd.status, 0, sd.stderr);
    assert.equal(sd.stdout.trim(), out.pin.skillDir);
  } finally { t.done(); }
});

test('every module that the skill scripts, the scripts and the MCP server import is inside a pinned part', async () => {
  const { PIN_PARTS } = await import('../../scripts/stage-yolo-driver.mjs');
  const { readdirSync } = await import('node:fs');
  const { normalize, relative, sep } = await import('node:path');
  const parts = PIN_PARTS.map((p) => normalize(p));
  const entries = [
    ...readdirSync(join(PLUGIN_ROOT, 'skills', 'wf', 'scripts')).map((f) => join(PLUGIN_ROOT, 'skills', 'wf', 'scripts', f)),
    ...readdirSync(join(PLUGIN_ROOT, 'scripts')).filter((f) => f.endsWith('.mjs')).map((f) => join(PLUGIN_ROOT, 'scripts', f)),
    join(PLUGIN_ROOT, 'mcp', 'server.mjs'),
  ];
  const seen = new Set();
  const outside = [];
  while (entries.length) {
    const f = normalize(entries.pop());
    if (seen.has(f) || !existsSync(f)) continue;
    seen.add(f);
    const rel = relative(PLUGIN_ROOT, f);
    if (!parts.some((p) => rel === p || rel.startsWith(`${p}${sep}`))) outside.push(rel);
    for (const m of readFileSync(f, 'utf8').matchAll(/(?:from\s+|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) entries.push(join(dirname(f), m[1]));
  }
  assert.deepEqual(outside, [], 'a pin copies each folder that a run loads');
});
