// Shared measures: a figure that several slices move, with the band it must stay in. A measure is
// checked as a measure outcome of a contract is; it lives in a list or in one workflow; each slice
// that affects it gets it as a slice check whose run is judged against the band, so its verify
// does not pass outside the band. A change set adds, edits and ends measures and sets the effect
// map of a slice; the pairing check of a list warns when the sides of a measure sit in different
// packets, with its fix as a ready change set.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { INDEX_NAME, frontmatterOfDoc, writeDoc } from '../../lib/records.mjs';
import { workflowDir } from '../../lib/records-root.mjs';
import { addCheck, sliceCheckState } from '../../lib/slice-checks.mjs';
import { verifyGate } from '../../lib/stage-gates.mjs';
import { outcomeErrors } from '../../lib/orchestrate.mjs';
import {
  judgeMeasure, listOwnership, measureChecks, measureErrors, measuresOf, pairWarnings, readStore, storeFile, valueOf,
} from '../../lib/measures.mjs';
import { approveSet, proposeSet, readSets, showSets, undoSet, workflowScope } from '../../lib/change-set.mjs';
import { listChangeScope, run as runCampaign } from '../../scripts/campaign.mjs';
import { protectedChanges } from '../../lib/protected-fields.mjs';
import { addSlice } from '../../lib/slice-ops.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const WF = path.join(import.meta.dirname, '..', '..', 'scripts', 'wf.mjs');
const tmp = (label) => realpathSync(mkdtempSync(path.join(tmpdir(), label)));
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const roster = (dir) => frontmatterOfDoc(dir, '03-slice.md').slices;
const noCommit = () => ({ commit: null });
const GOALS = { id: 'goals-per-match', says: 'A match ends with a real number of goals.', proof: { command: 'node sim.js' }, band: [2.6, 2.8], roles: ['attack', 'defence'] };
const store = (file, measures) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, JSON.stringify({ schema: 'sdlc/v1', type: 'measures', measures })); };

function repo() {
  const root = tmp('sdlc-measure-');
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.email', 'm@test');
  git(root, 'config', 'user.name', 'm');
  writeFileSync(path.join(root, '.gitignore'), '.ai/\n');
  writeFileSync(path.join(root, 'app.txt'), 'v0\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'init');
  return root;
}

function workflow(root, slug, list, index = {}) {
  const dir = workflowDir(root, slug);
  mkdirSync(dir, { recursive: true });
  writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug, status: 'active', branch: `feat/${slug}`, 'workflow-files': ['00-index.md', '03-slice.md'], ...index } });
  writeDoc(dir, '03-slice.md', { frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug, slices: list } });
  for (const s of list) writeDoc(dir, `03-slice-${s.slug}.md`, { frontmatter: { schema: 'sdlc/v1', type: 'slice', slug, 'slice-slug': s.slug, status: s.status, 'depends-on': [] }, body: `# Slice: ${s.slug}\n\n## Goal\n\nDo ${s.slug}.\n` });
  return dir;
}

test('a measure is checked by the code that checks a measure outcome, with its band and roles', () => {
  assert.deepEqual(measureErrors(GOALS), []);
  assert.deepEqual(measureErrors({ id: 'p95', says: 'Pages answer fast.', proof: { command: 'node p95.js' } }), [], 'a plain guard: no band, no roles');
  const bad = measureErrors({ id: 'Goals', says: '', proof: {}, band: [3, 2], roles: ['attack', 'attack'] });
  assert.ok(bad.some((e) => /lower-case words/.test(e)));
  assert.ok(bad.some((e) => /says is empty/.test(e)), 'the says rule of an outcome');
  assert.ok(bad.some((e) => /a measure proof names command/.test(e)), 'the proof rule of an outcome');
  assert.ok(bad.some((e) => /low end above its high end/.test(e)));
  assert.ok(bad.some((e) => /names a role twice/.test(e)));
  assert.ok(measureErrors({ ...GOALS, band: ['<low>', '<high>'] }).some((e) => /two numbers/.test(e)));
  // The outcome of a contract keeps its own rules: its id and its judge.
  assert.ok(outcomeErrors({ id: 'OUT-A-1', says: 'x', kind: 'measure', proof: { command: 'c' }, source: 's' }).some((e) => /names its judge/.test(e)));
});

test('the band judgement: the value after the field, else the last number; met is exit 0 inside the band', () => {
  assert.equal(valueOf('runs 40\ngoals 2.71\n'), 2.71);
  assert.equal(valueOf('{"goals": 2.9, "runs": 40}', 'goals'), 2.9);
  assert.deepEqual(judgeMeasure(GOALS, { exit: 0, text: 'avg 2.7' }), { met: true, value: 2.7, why: null });
  assert.equal(judgeMeasure(GOALS, { exit: 0, text: 'avg 3.4' }).met, false);
  assert.match(judgeMeasure(GOALS, { exit: 0, text: 'avg 3.4' }).why, /outside the band \[2\.6, 2\.8\]/);
  assert.equal(judgeMeasure(GOALS, { exit: 1, text: 'avg 2.7' }).met, false);
  assert.match(judgeMeasure(GOALS, { exit: 0, text: 'no figure' }).why, /no value/);
  assert.equal(judgeMeasure({ ...GOALS, band: undefined }, { exit: 0, text: 'no figure' }).met, true, 'no band: the exit code decides');
});

test('a workflow sees its own measures and its list\'s; its own hides one of the list with the same id', () => {
  const root = tmp('sdlc-measure-store-');
  try {
    const src = workflowDir(root, 'brainstorm-x');
    mkdirSync(path.join(src, 'work'), { recursive: true });
    store(storeFile(src, { list: true }), [GOALS, { id: 'bundle', says: 'The bundle stays small.', proof: { command: 'du' }, band: [0, 500], roles: [], state: 'live' }]);
    const dir = workflow(root, 'x-p1', [{ slug: 'a', status: 'defined' }], { 'origin-packet': '.ai/workflows/brainstorm-x/work/p1.md' });
    store(storeFile(dir), [{ id: 'bundle', says: 'This packet keeps it smaller.', proof: { command: 'du' }, band: [0, 300], roles: [] }]);
    const seen = measuresOf(dir);
    assert.deepEqual(seen.map((m) => [m.id, m.store]), [['bundle', 'workflow'], ['goals-per-match', 'list']]);
    assert.deepEqual(seen[0].band, [0, 300]);
    assert.equal(storeFile(src, { list: true }), path.join(src, 'work', 'measures.json'));
    assert.equal(storeFile(dir), path.join(dir, 'measures.json'));
    // A workflow of no list sees only its own.
    const alone = workflow(root, 'alone', [{ slug: 'a', status: 'defined' }]);
    assert.deepEqual(measuresOf(alone), []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a slice that affects a measure gets it as a slice check: verify refuses a pass outside the band and takes one inside', () => {
  const root = repo();
  try {
    const dir = workflow(root, 'sim', [{ slug: 'shots', status: 'in-progress', affects: [{ measure: 'goals-per-match', role: 'attack' }] }, { slug: 'ui', status: 'defined' }]);
    store(storeFile(dir), [{ ...GOALS, proof: { command: 'node -e "console.log(process.env.GOALS)"' } }]);
    assert.deepEqual(measureChecks(dir, 'shots').map((c) => c.name), ['measure:goals-per-match']);
    assert.deepEqual(measureChecks(dir, 'ui'), [], 'a slice that affects nothing has no measure check');
    const head = git(root, 'rev-parse', 'HEAD');
    writeDoc(dir, '06-verify-shots.md', { frontmatter: { schema: 'sdlc/v1', type: 'verify', slug: 'sim', 'slice-slug': 'shots', result: 'pass', 'verified-head': head } });
    const gate = () => verifyGate(dir, 'shots', { checkout: root }).blocking.filter((b) => /measure|check/.test(b));
    // No run yet: the check has no result.
    assert.deepEqual(gate(), ['the plan has slice checks, and no result of a check is recorded']);
    // The run through wf: the command prints the figure, and wf judges it against the band.
    const check = (goals) => spawnSync(process.execPath, [WF, 'step', 'check', root, 'sim', 'shots', '--name', 'measure:goals-per-match', '--json'], { cwd: root, encoding: 'utf8', env: { ...process.env, GOALS: String(goals) } });
    // A measure is proved by its own command: a run of another command is refused, never judged.
    const other = spawnSync(process.execPath, [WF, 'step', 'check', root, 'sim', 'shots', '--name', 'measure:goals-per-match', '--run', 'node -e "console.log(2.7)"', '--json'], { cwd: root, encoding: 'utf8' });
    assert.notEqual(other.status, 0);
    assert.match(other.stdout + other.stderr, /is proved by its command/);
    const out = check(3.4);
    assert.equal(out.status, 0, out.stderr);
    const row = JSON.parse(out.stdout);
    assert.deepEqual([row.result, row.proof.exit, row.proof.value, row.proof.band], ['not-met', 0, 3.4, [2.6, 2.8]]);
    assert.deepEqual(gate(), ['the check "measure:goals-per-match" is not met']);
    assert.equal(JSON.parse(check(2.7).stdout).result, 'met');
    assert.deepEqual(gate(), []);
    // A band that changes after the run judges the recorded value again.
    store(storeFile(dir), [{ ...GOALS, band: [3, 3.5] }]);
    assert.deepEqual(gate(), ['the check "measure:goals-per-match" is not met']);
    // A measure that is no longer affected asks for nothing, and an ended one guards nothing.
    store(storeFile(dir), [{ ...GOALS, state: 'ended' }]);
    assert.deepEqual(sliceCheckState(dir, 'shots', { checkout: root }).blocking, []);
    // A met result is the judgement of wf, never the word of the agent.
    assert.throws(() => addCheck(dir, { slice: 'shots', name: 'measure:goals-per-match', result: 'met', sha: 'HEAD', proof: { by: 'run', exit: 0, value: 9, band: [2.6, 2.8] } }, { resolve: () => head }), /only inside its band/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a measure line of the plan: it may make the shared measure optional, and with no shared measure it is an ordinary check', () => {
  const root = repo();
  try {
    const dir = workflow(root, 'sim', [{ slug: 'shots', status: 'in-progress', affects: [{ measure: 'goals-per-match', role: 'attack' }] }]);
    store(storeFile(dir), [GOALS]);
    writeDoc(dir, '04-plan-shots.md', { frontmatter: { schema: 'sdlc/v1', type: 'plan', slug: 'sim', 'slice-slug': 'shots', status: 'complete' }, body: '# Plan\n\n## Slice Checks\n\n- measure:goals-per-match (optional): `node sim.js`\n- measure:foot-long-shots: `node -e 0`\n' });
    const step = (...args) => spawnSync(process.execPath, [WF, 'step', 'check', root, 'sim', 'shots', ...args], { cwd: root, encoding: 'utf8' });
    const own = step('--name', 'measure:foot-long-shots', '--run', 'node -e 0');
    assert.equal(own.status, 0, own.stdout + own.stderr);
    const skipped = step('--name', 'measure:goals-per-match', '--result', 'not-run', '--optional');
    assert.equal(skipped.status, 0, skipped.stdout + skipped.stderr);
    const end = step();
    assert.equal(end.status, 0, end.stdout + end.stderr);
    assert.match(step('--name', 'measure:unknown', '--run', 'node -e 0').stderr, /affects no live measure unknown/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a change set adds, edits and ends a measure and sets the effect map of a slice; undo puts it back', () => {
  const root = tmp('sdlc-measure-set-');
  try {
    const dir = workflow(root, 'perf', [{ slug: 'cache', status: 'defined' }, { slug: 'images', status: 'defined' }]);
    const ctx = workflowScope(root, 'perf', { commit: noCommit });
    const p95 = { id: 'p95', says: 'The home page answers in under 300 ms.', proof: { command: 'node p95.js', field: 'p95' }, band: [0, 300] };
    // A malformed measure and an unknown measure are refused before anything runs.
    assert.throws(() => proposeSet(ctx, { why: 'x', changes: [{ kind: 'measure-add', measure: { ...p95, band: [1] } }] }), /band is \[low, high\]/);
    assert.throws(() => proposeSet(ctx, { why: 'x', changes: [{ kind: 'slice-affects', slice: 'cache', affects: [{ measure: 'p95' }] }] }), /p95 is no measure of the store/);
    const r = proposeSet(ctx, { why: 'the cache and the images share one budget', changes: [
      { kind: 'measure-add', measure: p95 },
      { kind: 'slice-affects', slice: 'cache', affects: [{ measure: 'p95' }] },
      { kind: 'slice-affects', slice: 'images', affects: ['p95'] },
    ] });
    assert.deepEqual(readStore(storeFile(dir)), [], 'the dry run keeps nothing');
    assert.deepEqual(r.diff.workflows.perf.measures.added, ['p95 [0, 300]']);
    assert.deepEqual(r.diff.workflows.perf.owns, { before: [], after: ['p95'] });
    approveSet(ctx, { words: 'yes' });
    assert.deepEqual(readStore(storeFile(dir)).map((m) => [m.id, m.band, m['changed-by']]), [['p95', [0, 300], 'change set 1']]);
    assert.deepEqual(roster(dir).find((s) => s.slug === 'cache').affects, [{ measure: 'p95' }]);
    assert.deepEqual(frontmatterOfDoc(dir, '03-slice-images.md').affects, [{ measure: 'p95' }], 'the slice record holds the copy');
    assert.deepEqual(showSets(ctx).measures, ['p95 [0, 300]']);
    // A role that the measure does not declare is refused.
    assert.throws(() => proposeSet(ctx, { why: 'x', changes: [{ kind: 'slice-affects', slice: 'cache', affects: [{ measure: 'p95', role: 'attack' }] }] }), /declares no role, not attack/);
    proposeSet(ctx, { why: 'a tighter budget', changes: [{ kind: 'measure-edit', measure: 'p95', set: { band: [0, 250] } }] });
    approveSet(ctx, { words: 'yes' });
    assert.deepEqual(readStore(storeFile(dir))[0].band, [0, 250]);
    proposeSet(ctx, { why: 'the budget moved to the platform', changes: [{ kind: 'measure-end', measure: 'p95' }] });
    const ended = approveSet(ctx, { words: 'yes' });
    assert.equal(readStore(storeFile(dir))[0].state, 'ended');
    assert.deepEqual(ended.diff.workflows.perf.owns, { before: ['p95'], after: [] });
    undoSet(ctx, 3, { words: 'keep the budget' });
    assert.equal(readStore(storeFile(dir))[0].state, 'live');
    assert.deepEqual(readSets(ctx).map((s) => s.state), ['applied', 'applied', 'undone']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- a list: ownership and pairing

const SRC = 'brainstorm-league';
const WRITE_UP = { 'ux-impact': 'none', 'ux-impact-confirmed': true, 'try-out': 'no', 'estimated-slices': 8 };
const packet = (key, order, items) => ({ key, title: key, shape: 'intake', slug: `league-${key}`, entry: 'x', state: 'proposed', order, ...(order > 1 ? { 'why-here': 'after the one before' } : {}), items, goal: `Build ${key}.`, 'acceptance-criteria': [`${key} runs.`], ...WRITE_UP });

function listWorld() {
  const root = repo();
  mkdirSync(path.join(root, '.ai'), { recursive: true });
  writeFileSync(path.join(root, '.ai', 'ship-plan.md'), '---\nschema: sdlc/v1\ntype: ship-plan\nslug: ship-plan\nproject-name: league\nplan-version: 1\npr-shape: single\n---\n');
  const dir = workflowDir(root, SRC);
  mkdirSync(dir, { recursive: true });
  const items = ['d-one', 'd-two'];
  writeFileSync(path.join(dir, 'brainstorm-board.json'), JSON.stringify({
    schema: 'sdlc/v1', artifact: 'brainstorm-board', slug: SRC, topic: 'league',
    stack: { platforms: ['node'], languages: ['js'], 'user-confirmed': true },
    areas: [{ key: 'eng', name: 'Engine', side: 'solution', state: 'explored', scope: 'keep' }],
    threads: [{ key: 'main', name: 'Main', area: 'eng', state: 'live' }],
    items: items.map((key) => ({ key, kind: 'decision', thread: 'main', text: `Decision ${key}.`, source: 'person', scope: 'keep', session: 1, 'decided-at': '2026-10-24T00:00:00Z' })),
    work: [packet('shooting', 1, ['d-one']), packet('keeping', 2, ['d-two'])],
  }, null, 2));
  assert.equal(runCampaign(['write', dir]).ok, true);
  for (const k of ['shooting', 'keeping']) assert.equal(runCampaign(['open', root, SRC, k]).ok, true);
  const set = (slug, list) => {
    const d = workflowDir(root, slug);
    writeDoc(d, '03-slice.md', { frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug, slices: list } });
    for (const s of list) writeDoc(d, `03-slice-${s.slug}.md`, { frontmatter: { schema: 'sdlc/v1', type: 'slice', slug, 'slice-slug': s.slug, status: s.status, 'depends-on': [] }, body: `# Slice: ${s.slug}\n` });
  };
  set('league-shooting', [{ slug: 'shot-quality', status: 'defined', affects: [{ measure: 'goals-per-match', role: 'attack' }] }, { slug: 'menus', status: 'defined' }]);
  set('league-keeping', [{ slug: 'keeper-saves', status: 'defined', affects: [{ measure: 'goals-per-match', role: 'defence' }] }]);
  const ctx = listChangeScope(root, SRC);
  ctx.commit = noCommit;
  return { root, dir, ctx, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('a packet owns a measure while an open slice of it affects the measure; status lists the measures each packet owns', () => {
  const w = listWorld();
  try {
    store(storeFile(w.dir, { list: true }), [{ ...GOALS, band: undefined }]);
    assert.deepEqual(listOwnership(w.dir).map((o) => [o.key, o.owns]), [['shooting', ['goals-per-match']], ['keeping', ['goals-per-match']]]);
    const st = runCampaign(['status', w.root, SRC]);
    assert.deepEqual(st.packets.map((p) => [p.key, p.owns ?? []]), [['shooting', ['goals-per-match']], ['keeping', ['goals-per-match']]]);
    assert.deepEqual(st.measures, ['goals-per-match no band roles attack/defence']);
  } finally { w.done(); }
});

test('the pairing check: a split pair and an unguarded pair warn with a ready fix; a measure with no roles has no pair', () => {
  const w = listWorld();
  try {
    const file = storeFile(w.dir, { list: true });
    store(file, [{ ...GOALS, roles: [] }]);
    assert.deepEqual(pairWarnings(w.dir), [], 'no roles: only the guard');
    store(file, [{ ...GOALS, band: undefined }]);
    const warns = pairWarnings(w.dir);
    assert.deepEqual(warns.map((x) => [x.kind, x.measure, x.packet, x.later]), [['split-pair', 'goals-per-match', 'shooting', 'keeping'], ['unguarded-pair', 'goals-per-match', 'shooting', 'keeping']]);
    assert.deepEqual(warns[0].fix.changes, [{ kind: 'slice-move', slice: 'keeper-saves', from: 'keeping', to: 'shooting', why: 'the defence side of goals-per-match moves with its attack side' }]);
    assert.deepEqual(warns[1].fix.changes[0], { kind: 'measure-edit', measure: 'goals-per-match', set: { band: ['<low>', '<high>'] }, why: 'fill in the two ends of the band' });
    // A banded measure is guarded, and its pair is still split.
    store(file, [GOALS]);
    assert.deepEqual(pairWarnings(w.dir).map((x) => x.kind), ['split-pair']);
    // campaign check and change propose carry the warnings; the fix is a set that proposes as it is.
    const chk = runCampaign(['check', w.dir]);
    assert.ok(chk.warnings.some((t) => /^split pair: goals-per-match/.test(t)), JSON.stringify(chk).slice(0, 300));
    assert.equal(chk.pairs[0].kind, 'split-pair');
    const p = proposeSet(w.ctx, pairWarnings(w.dir)[0].fix);
    assert.deepEqual(p.pairs ?? [], [], 'after the move the pair sits in one packet');
    approveSet(w.ctx, { words: 'yes, together' });
    assert.deepEqual(roster(workflowDir(w.root, 'league-shooting')).map((s) => s.slug), ['shot-quality', 'menus', 'keeper-saves']);
    assert.deepEqual(roster(workflowDir(w.root, 'league-shooting')).find((s) => s.slug === 'keeper-saves').affects, [{ measure: 'goals-per-match', role: 'defence' }], 'the effect map moves with the slice');
    assert.deepEqual(pairWarnings(w.dir), []);
    assert.deepEqual(listOwnership(w.dir).map((o) => [o.key, o.owns]), [['shooting', ['goals-per-match']], ['keeping', []]]);
  } finally { w.done(); }
});

test('a list set adds a measure to work/measures.json and a slice add names it, warning of the split pair', () => {
  const w = listWorld();
  try {
    proposeSet(w.ctx, { why: 'goals stay at a real level', changes: [{ kind: 'measure-add', measure: GOALS }] });
    approveSet(w.ctx, { words: 'yes' });
    assert.deepEqual(readStore(path.join(w.dir, 'work', 'measures.json')).map((m) => m.id), ['goals-per-match']);
    const dir = workflowDir(w.root, 'league-keeping');
    const decision = JSON.parse(spawnSync(process.execPath, [WF, 'decide', 'add', w.root, 'league-keeping', '--key', 'fouls', '--question', 'Add fouls?', '--answer', 'yes', '--by', 'person', '--json'], { cwd: w.root, encoding: 'utf8' }).stdout).id;
    const add = spawnSync(process.execPath, [WF, 'slice', 'add', w.root, 'league-keeping', 'fouls', '--scope', 'fouls stop shots', '--ac', 'a foul stops a shot', '--affects', 'goals-per-match:defence', '--by', 'person', '--decision', decision], { cwd: w.root, encoding: 'utf8' });
    assert.equal(add.status, 0, add.stderr);
    assert.match(add.stdout, /warning: split pair: goals-per-match/);
    assert.deepEqual(roster(dir).find((s) => s.slug === 'fouls').affects, [{ measure: 'goals-per-match', role: 'defence' }]);
    const bad = spawnSync(process.execPath, [WF, 'slice', 'add', w.root, 'league-keeping', 'walls', '--scope', 'walls', '--ac', 'a wall', '--affects', 'goals-per-match', '--by', 'person', '--decision', decision], { cwd: w.root, encoding: 'utf8' });
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr + bad.stdout, /name the role of the slice/);
  } finally { w.done(); }
});

test('what a running list measures changes by the person: a record write keeps the effect map once the build began, and a placement adds a slice without one', () => {
  const root = repo();
  try {
    const dir = workflow(root, 'sim', [{ slug: 'shots', status: 'defined', affects: [{ measure: 'goals-per-match', role: 'attack' }] }, { slug: 'ui', status: 'defined' }]);
    store(storeFile(dir), [GOALS]);
    const fm = frontmatterOfDoc(dir, '03-slice.md');
    const dropped = { ...fm, slices: fm.slices.map((s) => (s.slug === 'shots' ? { ...s, affects: [] } : s)) };
    // Before the build: the slice stage writes the roster, its effect map too.
    assert.deepEqual(protectedChanges(fm, dropped, { dir }), []);
    writeDoc(dir, '03-slice.md', { frontmatter: { ...fm, slices: fm.slices.map((s) => (s.slug === 'shots' ? { ...s, status: 'in-progress' } : s)) } });
    const began = frontmatterOfDoc(dir, '03-slice.md');
    const stripped = { ...began, slices: began.slices.map((s) => (s.slug === 'shots' ? { ...s, affects: [] } : s)) };
    assert.deepEqual(protectedChanges(began, stripped, { dir }).map((p) => p.field), ['affects']);
    const rec = { schema: 'sdlc/v1', type: 'slice', slug: 'sim', 'slice-slug': 'ui', status: 'defined' };
    assert.deepEqual(protectedChanges(rec, { ...rec, affects: [{ measure: 'goals-per-match', role: 'defence' }] }, { dir }).map((p) => p.field), ['affects']);
    assert.deepEqual(protectedChanges(began, { ...began, title: 'x' }, { dir }), [], 'another field passes');
    // Through record set, as an agent writes it.
    const set = spawnSync(process.execPath, [WF, 'record', 'set', root, 'sim', '03-slice.md', 'slices[shots].affects=[]'], { cwd: root, encoding: 'utf8' });
    assert.notEqual(set.status, 0);
    assert.match(set.stdout + set.stderr, /written by a change set \(slice-affects\)/);
    // A placement adds a slice; its effect map comes from the person.
    writeDoc(dir, '05i-issue-t1.md', { frontmatter: { schema: 'sdlc/v1', type: 'issue-investigation', slug: 'sim', placement: { rung: 5, target: 'fouls', gate: { pass: true, failed: [] } } } });
    assert.throws(() => addSlice(dir, { slice: 'fouls', scope: 'fouls', ac: 'a foul', affects: 'goals-per-match:defence', placement: '05i-issue-t1.md' }), /--affects needs --by person/);
    assert.equal(addSlice(dir, { slice: 'fouls', scope: 'fouls', ac: 'a foul', placement: '05i-issue-t1.md' }).slice, 'fouls');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
