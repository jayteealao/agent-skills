// A change set: an agent proposes several changes of the slices and packets of running work, the
// set runs on the folders it touches with every check and is put back, and the person applies it
// (without some of its changes), refuses it, or undoes it later. A failure keeps nothing, a
// running driver holds back a change of the slice it works on (not the others), and a packet that leaves the list hands its open slices
// and its items to named packets before it closes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { INDEX_NAME, frontmatterOfDoc, setFields as setRecordFields, writeDoc } from '../../lib/records.mjs';
import { readLedger, writeLedger } from '../../lib/findings.mjs';
import { movePacketIssues } from '../../lib/issue-apply.mjs';
import { addDecision, readDecisions } from '../../lib/decisions.mjs';
import { workflowDir } from '../../lib/records-root.mjs';
import { approveSet, changeCommand, checkChanges, packetCodeRefs, proposeSet, readSets, refuseSet, showSets, undoSet, workflowScope } from '../../lib/change-set.mjs';
import { listChangeScope, run as runCampaign } from '../../scripts/campaign.mjs';
import { messagesOf, readTalk } from '../../lib/talk.mjs';
import { sliceRows } from '../../lib/wf-status.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const tmp = (label) => realpathSync(mkdtempSync(path.join(tmpdir(), label)));
const body = (s) => `# Slice: ${s}\n\n## Goal\n\nDo ${s}.\n\n## Acceptance Criteria\n\n- ${s} one\n- ${s} two\n\n## Dependencies on Other Slices\n\nNone\n`;
const roster = (dir) => frontmatterOfDoc(dir, '03-slice.md').slices;
const noCommit = () => ({ commit: null });

function slices(dir, slug, list) {
  writeDoc(dir, '03-slice.md', { frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug, slices: list } });
  for (const s of list) writeDoc(dir, `03-slice-${s.slug}.md`, { frontmatter: { schema: 'sdlc/v1', type: 'slice', slug, 'slice-slug': s.slug, status: s.status, 'depends-on': s['depends-on'] ?? [], 'acceptance-criteria': [`${s.slug} one`, `${s.slug} two`] }, body: body(s.slug) });
}

function workflow(root, slug, list) {
  const dir = workflowDir(root, slug);
  mkdirSync(dir, { recursive: true });
  writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug, status: 'active', branch: `feat/${slug}`, 'workflow-files': ['00-index.md', '03-slice.md'] } });
  slices(dir, slug, list);
  return dir;
}

/** Every file under the workflows of `root`, with its bytes, but the change-set store. */
function tree(root) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name !== 'changes.json') out[path.relative(root, p).split(path.sep).join('/')] = readFileSync(p).toString('base64');
    }
  };
  walk(path.join(root, '.ai', 'workflows'));
  return out;
}

function world() {
  const root = tmp('sdlc-change-');
  const eng = workflow(root, 'engine', [
    { slug: 'core', status: 'complete' },
    { slug: 'rules', status: 'defined', 'depends-on': ['core'] },
    { slug: 'report', status: 'defined', 'depends-on': ['rules'] },
    { slug: 'docs', status: 'defined' },
    { slug: 'notes', status: 'defined' },
  ]);
  const scr = workflow(root, 'screen', [{ slug: 'layout', status: 'defined' }]);
  addDecision(eng, { kind: 'answer', by: 'delegate', key: 'fmt', question: 'Format?', answer: 'csv', scope: { slice: 'docs' } });
  const ctx = workflowScope(root, 'engine', { commit: noCommit });
  return { root, eng, scr, ctx, done: () => rmSync(root, { recursive: true, force: true }) };
}

const SET = {
  why: 'the docs belong to the screen, and the rules are two pieces of work',
  changes: [
    { kind: 'slice-move', slice: 'docs', to: 'screen', after: 'layout', why: 'it documents the screen' },
    { kind: 'slice-split', slice: 'rules', parts: 'rules:1;rules-edge:2', why: 'the edge cases are their own work' },
    { kind: 'slice-merge', into: 'report', from: 'notes', why: 'the notes are part of the report' },
  ],
};

test('a proposal runs the whole set on a copy and leaves every file as it was, .old included; the set keeps its diff', () => {
  const w = world();
  try {
    const before = tree(w.root);
    const r = proposeSet(w.ctx, SET);
    assert.equal(r.ok, true);
    // The person's answer runs through wf_person; the command line comes after the call.
    assert.match(r.approve, /^wf_person \{ "op": "change approve", "slug": "engine", "words": "<the person's words>" \} \(CLI: wf\.mjs change approve .* engine --words/);
    assert.match(r.leave, /^wf_person \{ "op": "change approve", "slug": "engine", "leave": "<c2,c3>"/);
    assert.match(r.refuse, /^wf_person \{ "op": "change refuse", "slug": "engine"/);
    assert.deepEqual(tree(w.root), before, 'no record, roster, decision or .old file changed');
    assert.equal(existsSync(path.join(w.eng, '.old')), existsSync(path.join(w.eng, '.old')));
    const [set] = readSets(w.ctx);
    assert.deepEqual([set.n, set.state, set.changes.map((c) => c.id)], [1, 'proposed', ['c1', 'c2', 'c3']]);
    // The diff per workflow: slices before and after, the edges, the decisions.
    assert.ok(set.diff.workflows.engine.slices.before.includes('docs (defined)'));
    assert.ok(set.diff.workflows.engine.slices.after.includes('rules-edge (defined)'));
    assert.ok(!set.diff.workflows.engine.slices.after.includes('notes (defined)'));
    assert.deepEqual(set.diff.workflows.screen.edges.added, ['docs waits for layout']);
    assert.ok(set.diff.workflows.screen.decisions.added.some((d) => /answer fmt \(docs\)/.test(d)));
    // One set waits at a time.
    assert.throws(() => proposeSet(w.ctx, SET), /change set 1 waits for the person already/);
    assert.equal(showSets(w.ctx).waiting.kind, 'change');
  } finally { w.done(); }
});

test('the kinds are checked before anything runs: an unknown kind, a missing field, a packet kind in one workflow', () => {
  const w = world();
  try {
    assert.throws(() => checkChanges(w.ctx, { changes: [{ kind: 'slice-rename', slice: 'a' }, { kind: 'slice-move', slice: 'docs' }, { kind: 'packet-edit', packet: 'x', set: {} }] }),
      (e) => /3 error\(s\)/.test(e.message) && /slice-rename is not a kind/.test(e.message) && /to is required/.test(e.message) && /packet-edit is not a kind of a change set of one workflow/.test(e.message));
    assert.throws(() => proposeSet(w.ctx, { changes: SET.changes }), /needs --why/);
    assert.deepEqual(readSets(w.ctx), []);
  } finally { w.done(); }
});

test('the person applies the set without the changes left out; the approval is a decision of the person; history and the roster revision are kept', () => {
  const w = world();
  try {
    proposeSet(w.ctx, SET);
    const r = approveSet(w.ctx, { words: 'yes, but keep the notes apart', leave: ['c3'] });
    assert.deepEqual([r.applied, r.left], [['c1', 'c2'], ['c3']]);
    // The approval: by the person, named by each guarded write.
    const approval = readDecisions(w.eng).find((e) => e.key === 'change-set-1');
    assert.deepEqual([approval.by, approval.kind, approval.answer], ['person', 'approval', 'yes, but keep the notes apart']);
    assert.equal(r.decision, approval.id);
    assert.deepEqual(roster(w.eng).map((s) => [s.slug, s.status]), [['core', 'complete'], ['rules', 'defined'], ['rules-edge', 'defined'], ['report', 'defined'], ['docs', 'dropped'], ['notes', 'defined']]);
    assert.deepEqual(roster(w.scr).map((s) => s.slug), ['layout', 'docs']);
    // The history: the files before, and a revision line and a history line in each workflow.
    const manifest = JSON.parse(readFileSync(path.join(w.eng, r.history, 'manifest.json'), 'utf8'));
    assert.ok(manifest.files.some((f) => /^screen\/(03-)?slice-docs\.(md|yaml)$/.test(f.path) && f.before === null));
    assert.ok(manifest.files.every((f) => !/changes\.json$|index-history\.jsonl$/.test(f.path)));
    for (const dir of [w.eng, w.scr]) {
      assert.match(readFileSync(path.join(dir, 'index-history.jsonl'), 'utf8'), /change set 1: .*left out c3/);
      assert.ok((frontmatterOfDoc(dir, '03-slice.md').revisions ?? []).some((v) => v.trigger === 'scope-change' && /change set 1/.test(v.because)));
    }
    assert.equal(readSets(w.ctx)[0].state, 'applied');
  } finally { w.done(); }
});

test('only the person approves, refuses or undoes; the refusal changes nothing and is the person\'s decision', () => {
  const w = world();
  const actor = process.env.WF_ACTOR;
  try {
    proposeSet(w.ctx, SET);
    process.env.WF_ACTOR = 'session';
    assert.throws(() => approveSet(w.ctx, { words: 'yes' }), /record an approval/);
    assert.throws(() => refuseSet(w.ctx, { words: 'no' }), /record an approval/);
    delete process.env.WF_ACTOR;
    const before = tree(w.root);
    const r = refuseSet(w.ctx, { words: 'not now' });
    assert.equal(r.state, 'refused');
    const after = tree(w.root);
    const changed = Object.keys(after).filter((k) => after[k] !== before[k]);
    assert.deepEqual(changed, ['.ai/workflows/engine/decisions.yaml'], 'only the refusal is written');
    assert.ok(readDecisions(w.eng).some((e) => e.key === 'change-set-1-refused' && e.by === 'person'));
  } finally {
    if (actor === undefined) delete process.env.WF_ACTOR; else process.env.WF_ACTOR = actor;
    w.done();
  }
});

test('a slice that the running driver holds makes the set wait: the proposal is kept and offers the stop, the approval and the undo are refused and keep nothing', () => {
  const w = world();
  try {
    const journal = path.join(w.eng, '.driver-journal.jsonl');
    writeFileSync(journal, `${JSON.stringify({ at: new Date().toISOString(), run: 'r1', event: 'agent-start', agent: 'implement:rules' })}\n`);
    const p = proposeSet(w.ctx, SET);
    assert.deepEqual(p.held, [{ workflow: 'engine', slices: ['rules'] }]);
    assert.match(p.stop[0], /control stop .* engine --after current/);
    // The question of the walk offers to stop the run after its current agent, then to apply.
    const q = showSets(w.ctx).waiting;
    assert.match(q.question, /engine runs rules now: stop that run after its current agent first, then apply\?/);
    assert.deepEqual(q.stop, p.stop);
    const withJournal = tree(w.root);
    assert.throws(() => approveSet(w.ctx, { words: 'yes' }), /the driver of engine has rules in progress now/);
    assert.deepEqual(tree(w.root), withJournal, 'every folder is put back, the approval decision too');
    assert.equal(readSets(w.ctx)[0].state, 'proposed', 'the set still waits');
    // The run stops at its boundary: the set applies, and an undo waits while a run holds one of its slices.
    writeFileSync(journal, `${readFileSync(journal, 'utf8')}${JSON.stringify({ at: new Date().toISOString(), run: 'r1', event: 'run-end', agent: 'main-session' })}\n`);
    assert.equal(showSets(w.ctx).waiting.stop, undefined);
    approveSet(w.ctx, { words: 'yes' });
    writeFileSync(journal, `${readFileSync(journal, 'utf8')}${JSON.stringify({ at: new Date().toISOString(), run: 'r2', event: 'agent-start', agent: 'plan:rules-edge' })}\n`);
    assert.throws(() => undoSet(w.ctx, 1), /cannot be undone now: the driver of engine has rules-edge in progress/);
  } finally { w.done(); }
});

test('a set that changes slices the running driver has not reached applies while it runs: its agents are told, and the rosters name the set', () => {
  const w = world();
  try {
    const journal = path.join(w.eng, '.driver-journal.jsonl');
    writeFileSync(journal, `${JSON.stringify({ at: new Date().toISOString(), run: 'r1', event: 'agent-start', agent: 'implement:rules' })}\n`);
    const p = proposeSet(w.ctx, { why: 'the docs belong to the screen', changes: [SET.changes[0], SET.changes[2]] });
    assert.equal(p.held, undefined);
    const a = approveSet(w.ctx, { words: 'yes' });
    assert.deepEqual(a.told, ['engine'], 'only the workflow whose driver runs is told');
    const told = [...messagesOf(readTalk(w.eng)).values()].find((m) => /change set 1/i.test(m.text));
    assert.match(told.text, /Change set 1 changed the roster of engine: removed docs \(moved to screen\), notes\. The driver reads the roster again/);
    assert.deepEqual(told.to, ['all']);
    // The roster revision names the set, and each row the set added or removed names it for the driver.
    assert.ok(frontmatterOfDoc(w.eng, '03-slice.md').revisions.some((v) => v['change-set'] === 1));
    assert.ok(frontmatterOfDoc(w.scr, '03-slice.md').revisions.some((v) => v.trigger === 'new-slice' && v['change-set'] === 1));
    assert.equal(roster(w.scr).find((s) => s.slug === 'docs')['changed-by'], 'change set 1');
    assert.deepEqual(roster(w.eng).filter((s) => s['changed-by']).map((s) => [s.slug, s.status]), [['docs', 'dropped'], ['notes', 'dropped']]);
    const row = sliceRows(w.scr).find((r) => r.slice === 'docs');
    assert.equal(row.changedBy, 'change set 1', 'the status row carries it to the driver');
  } finally { w.done(); }
});

test('a failing check rolls the whole set back: a slice left waiting for one that the set dropped', () => {
  const w = world();
  try {
    const before = tree(w.root);
    // report waits for rules; the merge drops rules into docs, then the move takes docs away.
    assert.throws(() => proposeSet(w.ctx, { why: 'tidy', changes: [{ kind: 'slice-merge', into: 'notes', from: 'report' }, { kind: 'slice-move', slice: 'rules', to: 'screen' }] }), /c2 \(slice-move\)|waits for rules/);
    assert.deepEqual(tree(w.root), before);
    assert.deepEqual(readSets(w.ctx), []);
  } finally { w.done(); }
});

test('undo puts an applied set back; it is refused, naming the files, once a file that the set wrote changed', () => {
  const w = world();
  try {
    const before = tree(w.root);
    proposeSet(w.ctx, { why: 'move the docs', changes: [SET.changes[0]] });
    approveSet(w.ctx, { words: 'yes' });
    const u = undoSet(w.ctx, 1, { words: 'it was wrong' });
    assert.equal(u.state, 'undone');
    const after = tree(w.root);
    const differ = Object.keys({ ...before, ...after }).filter((k) => after[k] !== before[k]);
    // Only the stores that keep the story change: decisions (the approval), history lines and the history copy.
    assert.ok(differ.every((k) => /decisions\.yaml$|index-history\.jsonl$|\/history\/change-1\//.test(k)), differ.join(', '));
    assert.throws(() => undoSet(w.ctx, 1), /undone; only an applied set is undone/);

    proposeSet(w.ctx, { why: 'move the docs again', changes: [SET.changes[0]] });
    approveSet(w.ctx, { words: 'yes' });
    writeDoc(w.scr, '03-slice-docs.md', { frontmatter: { ...frontmatterOfDoc(w.scr, '03-slice-docs.md'), status: 'in-progress' }, body: body('docs') });
    assert.throws(() => undoSet(w.ctx, 2), /cannot be undone: 1 file\(s\) it wrote changed since: screen\/(03-)?slice-docs\.(md|yaml)/);
    const p = process.env.WF_ACTOR;
    process.env.WF_ACTOR = 'session';
    try { assert.throws(() => undoSet(w.ctx, 2), /undo a change set/); } finally { if (p === undefined) delete process.env.WF_ACTOR; else process.env.WF_ACTOR = p; }
  } finally { w.done(); }
});

test('change reads the changes file and refuses a verb it does not have', () => {
  const w = world();
  try {
    const file = path.join(w.root, 'set.json');
    writeFileSync(file, JSON.stringify({ changes: [SET.changes[0]] }));
    assert.equal(changeCommand(w.ctx, 'propose', { file, why: 'move the docs' }).n, 1);
    assert.equal(changeCommand(w.ctx, 'show', { n: 1 }).set.why, 'move the docs');
    assert.throws(() => changeCommand(w.ctx, 'redo'), /no verb redo/);
  } finally { w.done(); }
});

// ---------------------------------------------------------------- a list

const SRC = 'brainstorm-demo';
const WRITE_UP = { 'ux-impact': 'none', 'ux-impact-confirmed': true, 'try-out': 'no', 'estimated-slices': 8 };
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const packet = (key, order, items, extra = {}) => ({ key, title: key, shape: 'intake', slug: `demo-${key}`, entry: 'x', state: 'proposed', order, ...(order > 1 ? { 'why-here': 'after the one before' } : {}), items, goal: `Build ${key}.`, 'acceptance-criteria': [`${key} runs.`], ...WRITE_UP, ...extra });

function listWorld({ begun = true } = {}) {
  const root = tmp('sdlc-change-list-');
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
  const items = ['d-one', 'd-two', 'd-three', 'd-four'];
  writeFileSync(path.join(dir, 'brainstorm-board.json'), JSON.stringify({
    schema: 'sdlc/v1', artifact: 'brainstorm-board', slug: SRC, topic: 'demo',
    stack: { platforms: ['node'], languages: ['js'], 'user-confirmed': true },
    areas: [{ key: 'eng', name: 'Engine', side: 'solution', state: 'explored', scope: 'keep' }],
    threads: [{ key: 'main', name: 'Main', area: 'eng', state: 'live' }],
    items: items.map((key) => ({ key, kind: 'decision', thread: 'main', text: `Decision ${key}.`, source: 'person', scope: 'keep', session: 1, 'decided-at': '2026-10-24T00:00:00Z' })),
    work: [packet('engine', 1, ['d-one']), packet('screen', 2, ['d-two']), packet('extra', 3, ['d-three', 'd-four'])],
  }, null, 2));
  assert.equal(runCampaign(['write', dir]).ok, true);
  for (const k of ['engine', 'extra']) assert.equal(runCampaign(['open', root, SRC, k]).ok, true);
  const done = begun ? 'complete' : 'defined';
  slices(workflowDir(root, 'demo-engine'), 'demo-engine', [{ slug: 'core', status: done }, { slug: 'api', status: 'defined', 'depends-on': ['core'] }]);
  slices(workflowDir(root, 'demo-extra'), 'demo-extra', [{ slug: 'base', status: done }, { slug: 'more', status: 'defined' }, { slug: 'last', status: 'defined', 'depends-on': ['more'] }]);
  const ctx = listChangeScope(root, SRC);
  ctx.commit = noCommit;
  return { root, dir, ctx, done: () => rmSync(root, { recursive: true, force: true }) };
}

const boardOf = (w) => JSON.parse(readFileSync(path.join(w.dir, 'brainstorm-board.json'), 'utf8'));
const packetFile = (w, key) => readdirSync(path.join(w.dir, 'work')).filter((f) => f.endsWith('.md') && f !== 'index.md').map((f) => frontmatterOfDoc(path.join(w.dir, 'work'), f) ?? null).find((p) => p?.key === key);

test('a packet move works on a board whose thread shares the key of its packet', () => {
  const w = listWorld({ begun: false });
  try {
    const file = path.join(w.dir, 'brainstorm-board.json');
    const b = boardOf(w);
    b.threads.push({ key: 'screen', name: 'Screen', area: 'eng', state: 'live', 'routed-to': 'screen' });
    writeFileSync(file, JSON.stringify(b, null, 2));
    proposeSet(w.ctx, { why: 'the screen first', changes: [{ kind: 'packet-move', packet: 'screen', before: 'engine', 'why-here': 'seen first' }] });
    assert.equal(approveSet(w.ctx, { words: 'yes' }).ok, true);
    const after = boardOf(w);
    assert.equal(after.work.find((x) => x.key === 'screen').order, 1);
    assert.equal(after.threads.find((x) => x.key === 'screen').order, undefined);
  } finally { w.done(); }
});

test('a list set edits, moves and splits unbegun packets through the board; the orders are numbered by placePacket', () => {
  const w = listWorld({ begun: false });
  try {
    const before = tree(w.root);
    const set = {
      why: 'the screen comes first, with a sharper goal, and its second item is its own packet',
      changes: [
        { kind: 'packet-edit', packet: 'screen', set: { goal: 'Show the engine at a glance.' } },
        { kind: 'packet-move', packet: 'screen', before: 'engine', 'why-here': 'the person sees it first' },
        { kind: 'packet-split', packet: 'extra', into: { key: 'extra-b', items: ['d-four'] } },
      ],
    };
    // A board write that fails the board schema fails the whole set, after two changes ran.
    set.changes[2] = { kind: 'packet-edit', packet: 'engine', set: { 'ux-impact': 'loud' } };
    assert.throws(() => proposeSet(w.ctx, set), /c3 \(packet-edit\)/);
    assert.deepEqual(tree(w.root), before, 'a refused proposal leaves nothing');
    const r = proposeSet(w.ctx, { ...set, changes: set.changes.slice(0, 2) });
    assert.deepEqual(tree(w.root), before, 'the dry run leaves the board, the packets and .old as they were');
    assert.deepEqual(r.diff.list.packets.find((p) => p.key === 'screen').order, [2, 1]);
    assert.deepEqual(r.diff.list.packets.find((p) => p.key === 'engine').order, [1, 2]);
    const a = approveSet(w.ctx, { words: 'yes' });
    assert.equal(a.ok, true);
    const board = boardOf(w);
    assert.deepEqual(board.work.map((x) => [x.key, x.order]).sort((x, y) => x[1] - y[1]), [['screen', 1], ['engine', 2], ['extra', 3]]);
    assert.equal(board.work.find((x) => x.key === 'screen').goal, 'Show the engine at a glance.');
    assert.equal(packetFile(w, 'screen').order, 1);
  } finally { w.done(); }
});

test('a packet whose build began keeps its text and its place: a set cannot edit it or put a packet in front of it', () => {
  const w = listWorld();
  try {
    const before = tree(w.root);
    assert.throws(() => proposeSet(w.ctx, { why: 'x', changes: [{ kind: 'packet-edit', packet: 'extra', set: { goal: 'Other.' } }] }), /c1 \(packet-edit\): the build of extra began/);
    assert.throws(() => proposeSet(w.ctx, { why: 'x', changes: [{ kind: 'packet-move', packet: 'screen', before: 'engine' }] }), /c1 \(packet-move\): screen cannot go before engine, extra, whose build began/);
    assert.deepEqual(tree(w.root), before);
  } finally { w.done(); }
});

test('a packet split adds the new packet after its parent with the items it takes', () => {
  const w = listWorld({ begun: false });
  try {
    // screen has one item: give it a second one first, through the board, as the person would.
    const b = boardOf(w);
    b.items.push({ key: 'd-five', kind: 'decision', thread: 'main', text: 'Decision d-five.', source: 'person', scope: 'keep', session: 1, 'decided-at': '2026-10-24T00:00:00Z' });
    b.work.find((x) => x.key === 'screen').items.push('d-five');
    writeFileSync(path.join(w.dir, 'brainstorm-board.json'), JSON.stringify(b, null, 2));
    assert.equal(runCampaign(['write', w.dir]).ok, true);
    proposeSet(w.ctx, { why: 'two screens', changes: [{ kind: 'packet-split', packet: 'screen', into: { key: 'screen-b', items: ['d-five'], goal: 'The second screen.' } }] });
    approveSet(w.ctx, { words: 'yes' });
    const board = boardOf(w);
    assert.deepEqual(board.work.map((x) => [x.key, x.order, x.items]).sort((x, y) => x[1] - y[1]), [['engine', 1, ['d-one']], ['screen', 2, ['d-two']], ['screen-b', 3, ['d-five']], ['extra', 4, ['d-three', 'd-four']]]);
    assert.deepEqual([packetFile(w, 'screen-b').state, packetFile(w, 'screen-b')['split-from'] ?? 'screen'], ['written', 'screen']);
  } finally { w.done(); }
});

test('a dissolved packet hands its open slices and its items to named packets, keeps its done slices, and closes only after every check passed', () => {
  const w = listWorld();
  try {
    addDecision(workflowDir(w.root, 'demo-extra'), { kind: 'steer', by: 'person', key: 'one-read', question: 'When do reads run?', answer: 'once, at the end', scope: {} });
    const before = tree(w.root);
    const set = { why: 'extra is not its own work', changes: [{ kind: 'packet-dissolve', packet: 'extra', into: { slices: 'engine', items: { 'd-three': 'engine' } } }] };
    // Every item needs a home: d-four has none, so nothing runs and nothing closes.
    assert.throws(() => proposeSet(w.ctx, set), /the item d-four of extra has no home/);
    assert.deepEqual(tree(w.root), before);
    set.changes[0].into.items['d-four'] = 'screen';
    const p = proposeSet(w.ctx, set);
    assert.deepEqual(tree(w.root), before, 'the dry run closes nothing');
    assert.deepEqual(p.diff.list.closes, ['extra']);
    assert.equal(frontmatterOfDoc(workflowDir(w.root, 'demo-extra'), INDEX_NAME).status, 'active');
    const a = approveSet(w.ctx, { words: 'yes, fold it in' });
    assert.deepEqual(a.closed, ['extra']);
    const eng = workflowDir(w.root, 'demo-engine');
    const ext = workflowDir(w.root, 'demo-extra');
    assert.deepEqual(roster(eng).map((s) => [s.slug, s['depends-on'] ?? []]), [['core', []], ['api', ['core']], ['more', []], ['last', ['more']]]);
    assert.deepEqual(roster(ext).map((s) => [s.slug, s.status]), [['base', 'complete'], ['more', 'dropped'], ['last', 'dropped']]);
    const board = boardOf(w);
    assert.deepEqual(board.work.find((x) => x.key === 'engine').items, ['d-one', 'd-three']);
    assert.deepEqual(board.work.find((x) => x.key === 'screen').items, ['d-two', 'd-four']);
    assert.equal(board.work.find((x) => x.key === 'extra').state, 'dropped');
    assert.equal(packetFile(w, 'extra').state, 'dropped');
    assert.equal(frontmatterOfDoc(ext, INDEX_NAME).status, 'closed');
    // The decisions that bound the whole packet go to the packet that takes its work.
    const steer = readDecisions(eng).find((e) => e.key === 'one-read');
    assert.deepEqual([steer?.by, steer?.['copied-from']?.startsWith('demo-extra:')], ['person', true]);
  } finally { w.done(); }
});

test('a merge into an unopened packet is refused; the waiting set is the question that next and status ask', () => {
  const w = listWorld();
  try {
    assert.throws(() => proposeSet(w.ctx, { why: 'one packet', changes: [{ kind: 'packet-merge', packet: 'extra', into: 'screen' }] }), /screen is not open yet/);
    proposeSet(w.ctx, { why: 'one packet', changes: [{ kind: 'packet-merge', packet: 'extra', into: 'engine' }] });
    const st = runCampaign(['status', w.root, SRC]);
    assert.equal(st.change.kind, 'change');
    assert.ok(st.ask.some((q) => q.kind === 'change' && q.n === 1));
    const nx = runCampaign(['next', w.root, SRC, '--how-far', 'all', '--since', '2026-01-01T00:00:00Z', '--run-decisions', 'Stop and wait for me']);
    assert.equal(nx.action, 'ask', JSON.stringify(nx).slice(0, 400));
    assert.match(nx.why, /change set 1 waits for the person/);
    // The CLI form: the person refuses it, and the walk goes on.
    const r = runCampaign(['change', 'refuse', w.root, SRC, '--words', 'keep them apart']);
    assert.equal(r.state, 'refused');
    assert.equal(runCampaign(['status', w.root, SRC]).change, undefined);
  } finally { w.done(); }
});

test('the store of a list is in its work folder; a single workflow keeps its own', () => {
  const w = listWorld();
  try {
    proposeSet(w.ctx, { why: 'edit', changes: [{ kind: 'packet-edit', packet: 'screen', set: { title: 'The screen' } }] });
    assert.ok(statSync(path.join(w.dir, 'work', 'changes.json')).isFile());
    assert.ok(!existsSync(path.join(w.dir, 'changes.json')));
  } finally { w.done(); }
});

// ---------------------------------------------------------------- references and evidence

const hasRg = !spawnSync('rg', ['--version'], { stdio: 'ignore' }).error;

test('the evidence of a set and of a change goes on the record of each slice the set moves or changes; a path that is no file is refused', () => {
  const w = world();
  try {
    mkdirSync(path.join(w.root, 'notes'), { recursive: true });
    writeFileSync(path.join(w.root, 'notes', 'inv.md'), '# why\n');
    writeFileSync(path.join(w.root, 'notes', 'docs.md'), '# docs\n');
    assert.throws(() => proposeSet(w.ctx, { why: 'move', evidence: ['notes/nope.md'], changes: [SET.changes[0]] }), /not there: notes\/nope\.md/);
    assert.throws(() => checkChanges(w.ctx, { changes: [{ ...SET.changes[0], evidence: 'notes/inv.md' }] }), /evidence is a list of file paths/);
    const p = proposeSet(w.ctx, { why: 'move', evidence: ['notes/inv.md'], changes: [{ ...SET.changes[0], evidence: ['notes/docs.md'] }, SET.changes[2]] });
    assert.deepEqual(p.diff.evidence.sort(), ['engine/report', 'screen/docs']);
    assert.deepEqual(readSets(w.ctx)[0].evidence, ['notes/inv.md']);
    approveSet(w.ctx, { words: 'yes' });
    assert.deepEqual(frontmatterOfDoc(w.scr, '03-slice-docs.md').evidence, ['notes/inv.md', 'notes/docs.md']);
    assert.deepEqual(frontmatterOfDoc(w.eng, '03-slice-report.md').evidence, ['notes/inv.md']);
    assert.equal(frontmatterOfDoc(w.eng, '03-slice-notes.md').evidence, undefined, 'a slice the set retired gets none');
  } finally { w.done(); }
});

test('a packet that leaves re-points what names it: findings deferred to it and the hooks of slice records; the diff lists them and the code comments that name it, which stay as they are', () => {
  const w = listWorld();
  try {
    const eng = workflowDir(w.root, 'demo-engine');
    writeLedger(eng, { findings: [
      { id: 'PKT-1', source: 'packet', status: 'deferred', 'deferred-to': 'extra', severity: 'MEDIUM', issue: 'the reads wait for extra', reason: 'later work' },
      { id: 'PKT-2', source: 'packet', status: 'deferred', 'deferred-to': 'screen', severity: 'LOW', issue: 'the screen shows it', reason: 'later work' },
    ], runs: [] });
    setRecordFields(eng, '03-slice-core.md', { hooks: [{ packet: 'extra', file: 'src/hook.js', line: 1 }, { packet: 'screen', file: 'src/hook.js', line: 3 }] });
    mkdirSync(path.join(w.root, 'src'), { recursive: true });
    const code = '// hook: packet extra plugs in here\n// the reads of packets 2, 3 meet here\n// packet screen draws it\n';
    writeFileSync(path.join(w.root, 'src', 'hook.js'), code);
    const before = tree(w.root);
    const set = { why: 'extra is not its own work', changes: [{ kind: 'packet-dissolve', packet: 'extra', into: { slices: 'engine', items: { 'd-three': 'engine', 'd-four': 'screen' } } }] };
    const p = proposeSet(w.ctx, set);
    assert.deepEqual(tree(w.root), before, 'the dry run re-points nothing for real');
    const rt = p.diff.retargets[0];
    assert.deepEqual([rt.packet, rt.to, rt.findings, rt.hooks.length], ['extra', 'engine', ['demo-engine:PKT-1'], 1]);
    assert.match(rt.hooks[0], /demo-engine\/core: src\/hook\.js:1 extra → engine/);
    if (hasRg) {
      const refs = p.diff.codeRefs.refs.map((r) => [r.file, r.line, r.packet, r.by]);
      assert.deepEqual(refs, [['src/hook.js', 1, 'extra', 'key'], ['src/hook.js', 2, 'extra', 'number 3']]);
    }
    approveSet(w.ctx, { words: 'yes' });
    const led = readLedger(eng).findings;
    assert.deepEqual(led.map((f) => [f.id, f['deferred-to']]), [['PKT-1', 'engine'], ['PKT-2', 'screen']]);
    assert.match(led[0].moves[0].why, /extra left the list, and engine takes its work/);
    const hooks = frontmatterOfDoc(eng, '03-slice-core.md').hooks;
    assert.deepEqual(hooks.map((h) => [h.packet, h['retargeted-from'] ?? null]), [['engine', 'extra'], ['screen', null]]);
    assert.equal(readFileSync(path.join(w.root, 'src', 'hook.js'), 'utf8'), code, 'the code is never edited');
  } finally { w.done(); }
});

test('the issues carried into a packet that merges go to the packet that takes its work: on its talk when it is open, else into its issues file', () => {
  const w = listWorld();
  try {
    const work = path.join(w.dir, 'work');
    const row = { issue: 'old:T-3', text: 'keeper reads no curl', record: 'old/05i-issue-t3.md', placement: 'old/05i-issue-t3.md', steps: 2 };
    writeFileSync(path.join(work, 'demo-screen.issues.json'), JSON.stringify({ packet: 'screen', issues: [row] }));
    const before = tree(w.root);
    const p = proposeSet(w.ctx, { why: 'one packet', changes: [{ kind: 'packet-merge', packet: 'screen', into: 'engine' }] });
    assert.deepEqual(tree(w.root), before, 'the dry run moves no issue');
    assert.deepEqual([p.diff.retargets[0].issues.issues, p.diff.retargets[0].issues.posted.length], [1, 1]);
    approveSet(w.ctx, { words: 'yes' });
    assert.ok(!existsSync(path.join(work, 'demo-screen.issues.json')));
    assert.ok(readdirSync(path.join(work, 'history')).some((f) => f.endsWith('demo-screen.issues.json')));
    assert.ok([...messagesOf(readTalk(workflowDir(w.root, 'demo-engine'))).values()].some((m) => /keeper reads no curl \(carried from old:T-3/.test(m.text)));
    // A packet that is only written gets them in its own file, once.
    const a = { key: 'a', slug: 'demo-a', workDir: work };
    const b = { key: 'b', slug: 'demo-b', workDir: work };
    writeFileSync(path.join(work, 'demo-a.issues.json'), JSON.stringify({ packet: 'a', issues: [row] }));
    writeFileSync(path.join(work, 'demo-b.issues.json'), JSON.stringify({ packet: 'b', issues: [row] }));
    assert.deepEqual(movePacketIssues(a, b), { from: 'a', to: 'b', issues: 1, file: 'demo-b.issues.json' });
    assert.deepEqual(JSON.parse(readFileSync(path.join(work, 'demo-b.issues.json'), 'utf8')).issues, [row]);
    assert.equal(movePacketIssues(a, b), null, 'nothing is left to move');
  } finally { w.done(); }
});

test('the code search names a packet by its key or its old number, respects .gitignore, skips .ai/, and stops at its cap', { skip: !hasRg && 'rg is not installed' }, () => {
  const root = tmp('sdlc-code-refs-');
  try {
    git(root, 'init', '-q');
    writeFileSync(path.join(root, '.gitignore'), 'built/\n');
    mkdirSync(path.join(root, 'src'), { recursive: true });
    mkdirSync(path.join(root, 'built'), { recursive: true });
    mkdirSync(path.join(root, '.ai'), { recursive: true });
    writeFileSync(path.join(root, 'src', 'a.js'), '// TODO(packet screen): wire it\n// packets 40, 41 and 44 plug in here\n// packet 400 is another one\n// the screen is not a packet name here\n// see demo-engine\n');
    writeFileSync(path.join(root, 'built', 'a.js'), '// packet screen\n');
    writeFileSync(path.join(root, '.ai', 'a.md'), 'packet screen\n');
    const r = packetCodeRefs(root, [{ key: 'screen', order: 41, now: 2 }, { key: 'demo-engine', order: null, now: null, left: true }]);
    assert.deepEqual(r.refs.map((x) => [x.file, x.line, x.packet, x.by]), [['src/a.js', 1, 'screen', 'key'], ['src/a.js', 2, 'screen', 'number 41'], ['src/a.js', 5, 'demo-engine', 'key']]);
    assert.equal(r.refs[2].left, true);
    const capped = packetCodeRefs(root, [{ key: 'screen', order: 41, now: 2 }], { max: 1 });
    assert.deepEqual([capped.refs.length, capped.truncated], [1, true]);
    assert.deepEqual(packetCodeRefs(root, []), { refs: [] });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- the copy, the run files and the authority

/** The modified time of every file under the workflows of `root`, but the change-set store and `but`. */
function mtimes(root, but = []) {
  const out = {};
  const walk = (d) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name !== 'changes.json' && !but.includes(e.name)) out[path.relative(root, p)] = statSync(p).mtimeMs;
    }
  };
  walk(path.join(root, '.ai', 'workflows'));
  return out;
}

const runLine = (event, agent) => `${JSON.stringify({ at: new Date().toISOString(), run: 'r1', event, agent })}\n`;

test('a proposal runs on a temporary copy: no live file is written, and a driver line written meanwhile stays', () => {
  const w = world();
  try {
    const journal = path.join(w.eng, '.driver-journal.jsonl');
    writeFileSync(journal, runLine('run-end', 'main-session'));
    const before = mtimes(w.root, ['.driver-journal.jsonl']);
    const at = w.ctx.at;
    let copyRoot = null;
    w.ctx.at = (other) => { copyRoot = other; appendFileSync(journal, runLine('agent-start', 'plan:core')); return at(other); };
    proposeSet(w.ctx, SET);
    assert.deepEqual(mtimes(w.root, ['.driver-journal.jsonl']), before, 'no live file was written');
    assert.match(readFileSync(journal, 'utf8'), /plan:core/, 'the line of the driver stays');
    assert.ok(copyRoot && !existsSync(copyRoot), 'the copy is gone');
    assert.equal(readSets(w.ctx)[0].state, 'proposed');
  } finally { w.done(); }
});

test('a failed approval puts the set\'s files back but keeps what a running driver wrote meanwhile, and leaves the answer to the person', () => {
  const w = listWorld();
  try {
    const set = { why: 'extra is not its own work', changes: [{ kind: 'packet-dissolve', packet: 'extra', into: { slices: 'engine', items: 'engine' } }] };
    proposeSet(w.ctx, set);
    const journal = path.join(workflowDir(w.root, 'demo-engine'), '.driver-journal.jsonl');
    const before = tree(w.root);
    w.ctx.list.close = () => { appendFileSync(journal, runLine('run-end', 'main-session')); return { ok: false, error: 'the close broke' }; };
    assert.throws(() => approveSet(w.ctx, { words: 'yes' }), (e) => /the close of extra failed: the close broke/.test(e.message)
      && /refuse it/.test(JSON.stringify(e.fix)) && /--leave/.test(JSON.stringify(e.fix)) && !/propose the set again/.test(JSON.stringify(e.fix)));
    const after = tree(w.root);
    const key = Object.keys(after).find((k) => k.endsWith('demo-engine/.driver-journal.jsonl'));
    assert.ok(key, 'the journal line of the driver stays');
    delete after[key];
    assert.deepEqual(after, before, 'every file of the set is put back');
    assert.equal(readSets(w.ctx)[0].state, 'proposed');
  } finally { w.done(); }
});

test('a failure after the history of an approval was written removes that history', () => {
  const w = world();
  try {
    proposeSet(w.ctx, { why: 'move the docs', changes: [SET.changes[0]] });
    const before = tree(w.root);
    const store = w.ctx.storeDir;
    const history = path.join(w.eng, 'history', 'change-1');
    Object.defineProperty(w.ctx, 'storeDir', { get: () => { if (existsSync(path.join(history, 'manifest.json'))) throw new Error('the store is gone'); return store; } });
    assert.throws(() => approveSet(w.ctx, { words: 'yes' }), /the store is gone/);
    assert.ok(!existsSync(history));
    assert.deepEqual(tree(w.root), before);
  } finally { w.done(); }
});

test('a change set of one workflow names a workflow, not a packet', () => {
  const w = world();
  try {
    assert.throws(() => checkChanges(w.ctx, { changes: [{ kind: 'slice-split', slice: 'layout', parts: 'layout:1;grid:2', packet: 'screen' }] }), /packet names a packet of a list; a change set of one workflow names a workflow with workflow/);
  } finally { w.done(); }
});

test('a done or dropped packet takes no slice and no measure', () => {
  const w = listWorld();
  try {
    assert.equal(runCampaign(['close', w.root, SRC, 'extra', 'dropped']).ok, true);
    assert.throws(() => proposeSet(w.ctx, { why: 'x', changes: [{ kind: 'slice-move', slice: 'api', to: 'extra' }] }), /extra is dropped, so it takes nothing/);
    assert.throws(() => proposeSet(w.ctx, { why: 'x', changes: [{ kind: 'measure-add', packet: 'extra', measure: { id: 'p95', says: 'fast', proof: { command: 'node p.js' }, band: [0, 100] } }] }), /extra is dropped, so it takes nothing/);
    assert.throws(() => proposeSet(w.ctx, { why: 'x', changes: [{ kind: 'slice-affects', packet: 'extra', slice: 'more', affects: [] }] }), /extra is dropped, so it takes nothing/);
  } finally { w.done(); }
});

test('an applied set that closed a packet is not undone: undo puts back files, not a close', () => {
  const w = listWorld();
  try {
    proposeSet(w.ctx, { why: 'one packet', changes: [{ kind: 'packet-merge', packet: 'extra', into: 'engine' }] });
    assert.deepEqual(approveSet(w.ctx, { words: 'yes' }).closed, ['extra']);
    assert.throws(() => undoSet(w.ctx, 1), (e) => /closed extra, and an undo puts back files only/.test(e.message) && /campaign reopen/.test(JSON.stringify(e.fix)));
    assert.equal(readSets(w.ctx)[0].state, 'applied');
  } finally { w.done(); }
});
