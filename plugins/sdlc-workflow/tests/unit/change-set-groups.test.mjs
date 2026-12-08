// Change sets that move slices as a group, place them, and order slices inside one workflow, run
// through the skill scripts that agents run (campaign.mjs change, wf.mjs change).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { INDEX_NAME, frontmatterOfDoc, writeDoc } from '../../lib/records.mjs';
import { workflowDir } from '../../lib/records-root.mjs';
import { run as runCampaign } from '../../scripts/campaign.mjs';
import { actAsPerson, personEnv } from '../helpers/person.mjs';

actAsPerson();

const SKILL = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'skills', 'wf', 'scripts');
const SRC = 'brainstorm-demo';
const WRITE_UP = { 'ux-impact': 'none', 'ux-impact-confirmed': true, 'try-out': 'no', 'estimated-slices': 8 };
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const packet = (key, order, items) => ({ key, title: key, shape: 'intake', slug: `demo-${key}`, entry: 'x', state: 'proposed', order, ...(order > 1 ? { 'why-here': 'after the one before' } : {}), items, goal: `Build ${key}.`, 'acceptance-criteria': [`${key} runs.`], ...WRITE_UP });
const roster = (dir) => frontmatterOfDoc(dir, '03-slice.md').slices.map((s) => [s.slug, s.status, s['depends-on'] ?? []]);

function slices(dir, slug, list) {
  writeDoc(dir, '03-slice.md', { frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug, slices: list } });
  for (const s of list) writeDoc(dir, `03-slice-${s.slug}.md`, { frontmatter: { schema: 'sdlc/v1', type: 'slice', slug, 'slice-slug': s.slug, status: s.status, 'depends-on': s['depends-on'] ?? [] }, body: `# Slice: ${s.slug}\n` });
}

function listWorld() {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'sdlc-change-group-')));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.email', 'c@test');
  git(root, 'config', 'user.name', 'c');
  writeFileSync(path.join(root, '.gitignore'), '.ai/\n');
  writeFileSync(path.join(root, 'app.txt'), 'v0\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'init');
  mkdirSync(path.join(root, '.ai'), { recursive: true });
  writeFileSync(path.join(root, '.ai', 'ship-plan.md'), '---\nschema: sdlc/v1\ntype: ship-plan\nslug: ship-plan\nproject-name: demo\nplan-version: 1\npr-shape: single\n---\n');
  const dir = workflowDir(root, SRC);
  mkdirSync(dir, { recursive: true });
  const items = ['d-one', 'd-two', 'd-three'];
  writeFileSync(path.join(dir, 'brainstorm-board.json'), JSON.stringify({
    schema: 'sdlc/v1', artifact: 'brainstorm-board', slug: SRC, topic: 'demo',
    stack: { platforms: ['node'], languages: ['js'], 'user-confirmed': true },
    areas: [{ key: 'eng', name: 'Engine', side: 'solution', state: 'explored', scope: 'keep' }],
    threads: [{ key: 'main', name: 'Main', area: 'eng', state: 'live' }],
    items: items.map((key) => ({ key, kind: 'decision', thread: 'main', text: `Decision ${key}.`, source: 'person', scope: 'keep', session: 1, 'decided-at': '2026-10-24T00:00:00Z' })),
    work: [packet('engine', 1, ['d-one']), packet('screen', 2, ['d-two']), packet('extra', 3, ['d-three'])],
  }, null, 2));
  assert.equal(runCampaign(['write', dir]).ok, true);
  for (const k of ['engine', 'screen', 'extra']) assert.equal(runCampaign(['open', root, SRC, k]).ok, true);
  slices(workflowDir(root, 'demo-engine'), 'demo-engine', [{ slug: 'core', status: 'complete' }, { slug: 'api', status: 'defined', 'depends-on': ['core'] }]);
  slices(workflowDir(root, 'demo-screen'), 'demo-screen', [{ slug: 'layout', status: 'defined' }]);
  slices(workflowDir(root, 'demo-extra'), 'demo-extra', [{ slug: 'base', status: 'complete' }, { slug: 'more', status: 'defined' }, { slug: 'last', status: 'defined', 'depends-on': ['more'] }]);
  const cli = (script, args, env = process.env) => spawnSync(process.execPath, [path.join(SKILL, script), ...args], { cwd: root, encoding: 'utf8', timeout: 120_000, env });
  const propose = (changes, why = 'regroup the work') => {
    const file = path.join(root, `set-${Date.now()}.json`);
    writeFileSync(file, JSON.stringify({ changes }));
    return cli('campaign.mjs', ['change', 'propose', root, SRC, file, '--why', why]);
  };
  const approve = () => cli('campaign.mjs', ['change', 'approve', root, SRC, '--words', 'yes'], personEnv());
  const wfDir = (k) => workflowDir(root, `demo-${k}`);
  return { root, cli, propose, approve, wfDir, done: () => rmSync(root, { recursive: true, force: true, maxRetries: 5 }) };
}

const ok = (r) => { assert.equal(r.status, 0, `${r.stdout}\n${r.stderr}`); return r; };

test('slice-moves of one set move a slice and the slice it waits for together, each in its place', () => {
  const w = listWorld();
  try {
    // last waits for more: moved one at a time, the first move was refused.
    ok(w.propose([
      { kind: 'slice-move', slice: 'last', to: 'engine', why: 'the engine reads it' },
      { kind: 'slice-move', slice: 'more', to: 'engine', after: 'api', why: 'it extends the api' },
    ]));
    ok(w.approve());
    assert.deepEqual(roster(w.wfDir('engine')), [['core', 'complete', []], ['api', 'defined', ['core']], ['more', 'defined', ['api']], ['last', 'defined', ['more']]]);
    assert.deepEqual(roster(w.wfDir('extra')).map((s) => s.slice(0, 2)), [['base', 'complete'], ['more', 'dropped'], ['last', 'dropped']]);
  } finally { w.done(); }
});

test('a later move of a set is placed after a slice that an earlier move of the set brought', () => {
  const w = listWorld();
  try {
    ok(w.propose([
      { kind: 'slice-move', slice: 'more', to: 'engine', after: 'api' },
      { kind: 'slice-move', slice: 'last', to: 'engine', after: 'more' },
    ]));
    ok(w.approve());
    assert.deepEqual(roster(w.wfDir('engine')).map((s) => s[0]), ['core', 'api', 'more', 'last']);
  } finally { w.done(); }
});

test('moves to different packets: a wait on a slice that goes to a later packet is refused; to an earlier one it is dropped', () => {
  const w = listWorld();
  try {
    let r = w.propose([{ kind: 'slice-move', slice: 'more', to: 'screen' }, { kind: 'slice-move', slice: 'last', to: 'engine' }]);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /last waits for more, which would go to the later packet screen/);
    ok(w.propose([{ kind: 'slice-move', slice: 'more', to: 'engine' }, { kind: 'slice-move', slice: 'last', to: 'screen' }]));
    ok(w.approve());
    assert.deepEqual(roster(w.wfDir('screen')), [['layout', 'defined', []], ['last', 'defined', []]]);
  } finally { w.done(); }
});

test('a dissolve places each open slice where place names it', () => {
  const w = listWorld();
  try {
    let r = w.propose([{ kind: 'packet-dissolve', packet: 'extra', into: { slices: 'engine', items: 'engine' }, place: { more: { after: 'api', before: 'core' } } }]);
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /place of more gives one of after or before/);
    ok(w.propose([{ kind: 'packet-dissolve', packet: 'extra', into: { slices: 'engine', items: 'engine' }, place: { more: { after: 'api' } } }]));
    ok(w.approve());
    assert.deepEqual(roster(w.wfDir('engine')), [['core', 'complete', []], ['api', 'defined', ['core']], ['more', 'defined', ['api']], ['last', 'defined', ['more']]]);
  } finally { w.done(); }
});

test('slice-order gives two slices of one workflow their order; a cycle and a started slice are refused', () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'sdlc-change-order-')));
  try {
    const dir = workflowDir(root, 'engine');
    mkdirSync(dir, { recursive: true });
    writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug: 'engine', status: 'active', branch: 'feat/engine', 'workflow-files': ['00-index.md', '03-slice.md'] } });
    slices(dir, 'engine', [{ slug: 'core', status: 'complete' }, { slug: 'rules', status: 'defined', 'depends-on': ['core'] }, { slug: 'report', status: 'defined', 'depends-on': ['rules'] }, { slug: 'docs', status: 'defined' }]);
    const propose = (change) => {
      const file = path.join(root, `set-${Date.now()}.json`);
      writeFileSync(file, JSON.stringify({ changes: [change] }));
      return spawnSync(process.execPath, [path.join(SKILL, 'wf.mjs'), 'change', 'propose', root, 'engine', file, '--why', 'order'], { cwd: root, encoding: 'utf8', timeout: 120_000 });
    };
    let r = propose({ kind: 'slice-order', slice: 'rules', after: 'report' });
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /rules after report closes a cycle/);
    r = propose({ kind: 'slice-order', slice: 'core', after: 'docs' });
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /core has started or is finished/);
    r = propose({ kind: 'slice-order', slice: 'docs', after: 'report', before: 'rules' });
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /give one of after or before/);
    // Two slices whose plans share no file: the order needs the change's own why, as in campaign slice-order.
    const plan = (s, file) => writeDoc(dir, `04-plan-${s}.md`, { frontmatter: { schema: 'sdlc/v1', type: 'plan', slug: 'engine', 'slice-slug': s, files: [file] }, body: `## Step-by-Step Plan\n\n1. **Write it** — files: \`${file}\`. Done when: it runs.\n` });
    plan('report', 'src/report.js');
    plan('docs', 'docs/guide.md');
    r = propose({ kind: 'slice-order', slice: 'report', before: 'docs' });
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /docs and report share no planned file, so the change needs its own why/);
    ok(propose({ kind: 'slice-order', slice: 'report', before: 'docs', why: 'the docs describe the report' }));
    ok(spawnSync(process.execPath, [path.join(SKILL, 'wf.mjs'), 'change', 'approve', root, 'engine', '--words', 'yes'], { cwd: root, encoding: 'utf8', timeout: 120_000, env: personEnv() }));
    assert.deepEqual(roster(dir).find((s) => s[0] === 'docs'), ['docs', 'defined', ['report']]);
    assert.deepEqual(frontmatterOfDoc(dir, '03-slice-docs.md')['depends-on'], ['report']);
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5 }); }
});
