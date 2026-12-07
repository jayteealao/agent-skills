// `slice move` gives a slice to another workflow with everything it carries: its stage records,
// steps and checks, its decisions, the reds owed to it, its findings and its talk, at a place in
// the target order. Its edges are checked, a live or unfinished run refuses it, and a failure
// part way keeps nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { INDEX_NAME, frontmatterOfDoc, readDoc, writeDoc } from '../../lib/records.mjs';
import { moveSlice } from '../../lib/slice-ops.mjs';
import { appendStep } from '../../lib/steps.mjs';
import { readDecisions, writeDecisions } from '../../lib/decisions.mjs';
import { addCarried, carriedInto, readCarried } from '../../lib/carried-reds.mjs';
import { readChecks } from '../../lib/slice-checks.mjs';
import { readLedger, writeLedger } from '../../lib/findings.mjs';
import { messagesOf, post, readTalk } from '../../lib/talk.mjs';
import { keepFiles, putBack } from '../../lib/fs-snapshot.mjs';

const body = (s) => `# Slice: ${s}\n\n## Goal\n\nDo ${s}.\n\n## Dependencies on Other Slices\n\nNone\n`;

function workflow(root, slug, slices) {
  const dir = path.join(root, slug);
  mkdirSync(dir, { recursive: true });
  writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug, status: 'active', branch: `feat/${slug}`, 'workflow-files': ['00-index.md', '03-slice.md'] } });
  writeDoc(dir, '03-slice.md', { frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug, slices } });
  for (const s of slices) writeDoc(dir, `03-slice-${s.slug}.md`, { frontmatter: { schema: 'sdlc/v1', type: 'slice', slug, 'slice-slug': s.slug, status: s.status, 'depends-on': s['depends-on'] ?? [] }, body: body(s.slug) });
  return dir;
}

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-move-'));
  const src = workflow(root, 'engine', [
    { slug: 'core', status: 'complete' },
    { slug: 'rules', status: 'defined', 'depends-on': ['core'] },
    { slug: 'report', status: 'defined', 'depends-on': ['rules'] },
    { slug: 'docs', status: 'defined' },
  ]);
  const dst = workflow(root, 'screen', [{ slug: 'layout', status: 'defined' }, { slug: 'polish', status: 'defined', 'depends-on': ['layout'] }]);
  return { root, src, dst, done: () => rmSync(root, { recursive: true, force: true }) };
}

const roster = (dir) => frontmatterOfDoc(dir, '03-slice.md').slices;

test('a move carries the records, steps, checks, decisions, reds, findings and talk, at its place in the target', () => {
  const f = fixture();
  try {
    // An old-layout plan record: the move reads either layout.
    writeFileSync(path.join(f.src, '04-plan-docs.md'), '---\nschema: sdlc/v1\ntype: plan\nslug: engine\nslice-slug: docs\nstatus: complete\n---\n# Plan: docs\n\n## Steps\n\n1. write\n');
    writeDecisions(f.src, [
      { id: 'D-001', kind: 'steer', key: 'tone', answer: 'plain words', by: 'person', scope: { slice: 'docs' }, 'superseded-by': null },
      { id: 'D-002', kind: 'answer', key: 'fmt', answer: 'csv', by: 'person', scope: {}, 'superseded-by': null },
    ]);
    writeFileSync(path.join(f.src, 'slice-checks.jsonl'), `${JSON.stringify({ at: '2026-12-01T00:00:00Z', slice: 'docs', name: 'links', result: 'not-met', carried: { to: 'report', reason: 'report rewrites it' } })}\n`);
    addCarried(f.src, { name: 'links', from: { slug: 'engine', slice: 'docs' }, to: { slug: 'engine', slice: 'report' }, reason: 'report rewrites it' });
    addCarried(f.src, { name: 'spell', from: { slug: 'engine', slice: 'rules' }, to: { slug: 'engine', slice: 'docs' }, reason: 'docs rewrites the words' });
    writeLedger(f.src, { findings: [
      { id: 'PKT-1', source: 'packet', status: 'open', 'placed-slice': 'docs', severity: 'MED', issue: 'the guide is stale' },
      { id: 'PKT-2', source: 'packet', status: 'open', 'placed-slice': 'rules', severity: 'LOW', issue: 'stays' },
    ], runs: [] });
    post(f.src, { by: 'implement:rules', to: ['docs'], text: 'the rule names changed' });

    const r = moveSlice(f.src, f.dst, 'docs', { fromSlug: 'engine', toSlug: 'screen', reason: 'it documents the screen', after: 'layout', packetWide: true });
    assert.deepEqual(r.place, { after: 'layout' });
    assert.deepEqual(r.records, ['03-slice-docs.md', '04-plan-docs.md']);
    // The place: right after layout, waiting for it.
    assert.deepEqual(roster(f.dst).map((s) => [s.slug, s['depends-on'] ?? []]), [['layout', []], ['docs', ['layout']], ['polish', ['layout']]]);
    assert.equal(frontmatterOfDoc(f.dst, '04-plan-docs.md')['moved-from'], 'engine');
    assert.match(readDoc(f.dst, '03-slice-docs.md').body, /## Dependencies on Other Slices\n\n- layout/);
    assert.ok(frontmatterOfDoc(f.dst, INDEX_NAME)['workflow-files'].includes('04-plan-docs.md'));
    // The source drops it, with moved-to.
    assert.deepEqual(roster(f.src).find((s) => s.slug === 'docs'), { slug: 'docs', status: 'dropped', 'drop-reason': 'it documents the screen', 'moved-to': 'screen' });
    // Decisions: the scoped one moves, the packet-wide one is copied.
    const moved = readDecisions(f.dst);
    assert.deepEqual(moved.map((e) => [e.key, e['copied-from']]), [['tone', 'engine:D-001'], ['fmt', 'engine:D-002']]);
    assert.equal(readDecisions(f.src).find((e) => e.id === 'D-001')['superseded-by'], 'ended');
    // Checks: the row moves; its red to a slice that stayed names the source.
    assert.deepEqual(readChecks(f.dst).map((c) => [c.slice, c.carried.to, c['moved-from']]), [['docs', 'engine:report', 'engine']]);
    // Reds: the one owed to it moves; the one it carried out names its new workflow.
    assert.deepEqual(carriedInto(f.dst, 'docs', []).map((e) => [e.name, e['moved-from']]), [['spell', 'engine']]);
    assert.equal(carriedInto(f.src, 'docs', []).length, 0, 'the source no longer owes it');
    assert.deepEqual(readCarried(f.src).filter((e) => e.to === 'report').map((e) => e.from.slug), ['screen']);
    // Findings: the one placed on it moves; the other stays.
    const dl = readLedger(f.dst).findings;
    assert.deepEqual(dl.map((e) => [e.id, e['placed-slice'], e['moved-from']]), [['PKT-1', 'docs', 'engine:PKT-1']]);
    const sl = readLedger(f.src).findings;
    assert.deepEqual(sl.map((e) => e.status), ['dismissed', 'open']);
    assert.equal(sl[0]['moved-to'], 'screen:PKT-1');
    // Talk: the open message to it is posted again in the target and closed in the source.
    const there = [...messagesOf(readTalk(f.dst)).values()];
    assert.deepEqual(there.map((m) => [m.by, m.to]), [['implement:rules', ['docs']]]);
    assert.match(there[0].text, /moved from engine T-1/);
    assert.ok([...messagesOf(readTalk(f.src)).values()][0].closed);
    assert.deepEqual([r.decisions.length, r.packetWide.length, r.reds, r.redsRepointed, r.findings, r.talk.length], [1, 1, ['spell'], 1, ['PKT-1 → PKT-1'], 1]);
  } finally { f.done(); }
});

test('before places the slice ahead of a slice that waits for it; a new edge that closes a cycle refuses the move', () => {
  const f = fixture();
  try {
    assert.throws(() => moveSlice(f.src, f.dst, 'docs', { fromSlug: 'engine', toSlug: 'screen', reason: 'x', after: 'nope' }), /nope is not in the roster of screen/);
    const r = moveSlice(f.src, f.dst, 'docs', { fromSlug: 'engine', toSlug: 'screen', reason: 'x', before: 'layout' });
    assert.deepEqual(r.place, { before: 'layout' });
    assert.deepEqual(roster(f.dst).map((s) => [s.slug, s['depends-on'] ?? []]), [['docs', []], ['layout', ['docs']], ['polish', ['layout']]]);
    assert.deepEqual(frontmatterOfDoc(f.dst, '03-slice-layout.md')['depends-on'], ['docs']);
    // A target slice that waits for a slice of that name already: after it closes a cycle.
    const g = fixture();
    try {
      writeDoc(g.dst, '03-slice.md', { frontmatter: { ...frontmatterOfDoc(g.dst, '03-slice.md'), slices: [{ slug: 'layout', status: 'defined' }, { slug: 'polish', status: 'defined', 'depends-on': ['layout', 'docs'] }] } });
      assert.throws(() => moveSlice(g.src, g.dst, 'docs', { fromSlug: 'engine', toSlug: 'screen', reason: 'x', after: 'polish' }), /docs after polish closes a cycle/);
      assert.equal(roster(g.src).find((s) => s.slug === 'docs').status, 'defined', 'a refused move changes nothing');
    } finally { g.done(); }
  } finally { f.done(); }
});

test('the edges: a wait on a closed slice or an earlier packet is crossed; an open wait, a missing slice and a slice that stays and waits refuse', () => {
  const f = fixture();
  try {
    const opts = { fromSlug: 'engine', toSlug: 'screen', reason: 'x' };
    assert.throws(() => moveSlice(f.src, f.dst, 'rules', opts), /report of engine waits for rules/);
    assert.throws(() => moveSlice(f.src, f.dst, 'report', opts), /waits for rules of engine, which is open/);
    const before = readFileSync(path.join(f.dst, 'slices.yaml'), 'utf8');
    // A wait on a slice the source does not have.
    writeDoc(f.src, '03-slice.md', { frontmatter: { ...frontmatterOfDoc(f.src, '03-slice.md'), slices: roster(f.src).map((s) => (s.slug === 'docs' ? { ...s, 'depends-on': ['ghost'] } : s)) } });
    assert.throws(() => moveSlice(f.src, f.dst, 'docs', opts), /ghost, which is no slice of engine/);
    assert.equal(readFileSync(path.join(f.dst, 'slices.yaml'), 'utf8'), before, 'a refused move writes nothing');
    // The source packet runs first: the open wait is crossed. A wait on a closed slice is crossed always.
    const r = moveSlice(f.src, f.dst, 'report', { ...opts, sourceFirst: true });
    assert.deepEqual(r.crossed, ['rules']);
    const c = moveSlice(f.src, f.dst, 'rules', opts);
    assert.deepEqual(c.crossed, ['core']);
    assert.deepEqual(roster(f.dst).find((s) => s.slug === 'rules')['depends-on'], []);
  } finally { f.done(); }
});

test('a run that holds the slice refuses the move; a started slice moves only after its run ended, keeping its status and commits', () => {
  const f = fixture();
  try {
    const opts = { fromSlug: 'engine', toSlug: 'screen', reason: 'x' };
    const journal = path.join(f.src, '.driver-journal.jsonl');
    writeFileSync(journal, `${JSON.stringify({ at: new Date().toISOString(), run: 'r1', event: 'agent-start', agent: 'implement:docs' })}\n`);
    assert.throws(() => moveSlice(f.src, f.dst, 'docs', opts), /the driver of engine has docs in progress now/);
    // A finished slice with commits: its run has not ended (an old line, the driver is gone).
    writeFileSync(journal, `${JSON.stringify({ at: '2026-01-01T00:00:00Z', run: 'r1', event: 'agent-start', agent: 'implement:docs' })}\n`);
    utimesSync(journal, new Date('2026-01-01T00:00:00Z'), new Date('2026-01-01T00:00:00Z'));
    writeDoc(f.src, '03-slice.md', { frontmatter: { ...frontmatterOfDoc(f.src, '03-slice.md'), slices: roster(f.src).map((s) => (s.slug === 'docs' ? { ...s, status: 'complete' } : s)) } });
    appendStep(f.src, { slice: 'docs', event: 'start', step: 1 });
    appendStep(f.src, { slice: 'docs', event: 'done', step: 1, sha: 'abc1234' });
    assert.throws(() => moveSlice(f.src, f.dst, 'docs', opts), /has started and the last run of engine has not ended/);
    writeFileSync(journal, `${readFileSync(journal, 'utf8')}${JSON.stringify({ at: '2026-01-01T00:01:00Z', run: 'r1', event: 'run-end', agent: 'main-session' })}\n`);
    const r = moveSlice(f.src, f.dst, 'docs', opts);
    assert.equal(r.status, 'complete');
    assert.deepEqual(r.commits, { from: 'engine', branch: 'feat/engine', commits: ['abc1234'] });
    assert.deepEqual(frontmatterOfDoc(f.dst, '03-slice-docs.md')['moved-commits'], r.commits);
    assert.equal(r.steps, 2);
    // An in-progress slice whose steps did not stop hard stays.
    writeDoc(f.src, '03-slice.md', { frontmatter: { ...frontmatterOfDoc(f.src, '03-slice.md'), slices: roster(f.src).map((s) => (s.slug === 'rules' ? { ...s, status: 'in-progress' } : s)) } });
    appendStep(f.src, { slice: 'rules', event: 'start', step: 1 });
    assert.throws(() => moveSlice(f.src, f.dst, 'rules', opts), /rules is in-progress/);
  } finally { f.done(); }
});

test('a slice the running driver has not reached moves while it runs', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.src, '.driver-journal.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), run: 'r1', event: 'agent-start', agent: 'implement:report' })}\n`);
    const r = moveSlice(f.src, f.dst, 'docs', { fromSlug: 'engine', toSlug: 'screen', reason: 'it documents the screen' });
    assert.equal(r.to, 'screen');
    assert.equal(roster(f.src).find((s) => s.slug === 'docs').status, 'dropped');
  } finally { f.done(); }
});

test('a failure part way puts every folder back as it was', () => {  const f = fixture();
  try {
    writeLedger(f.src, { findings: [{ id: 'PKT-1', source: 'packet', status: 'open', 'placed-slice': 'docs', severity: 'MED', issue: 'x' }], runs: [] });
    writeFileSync(path.join(f.dst, 'findings.yaml'), 'findings: [\n  - : : not yaml\n');
    const was = keepFiles([f.src, f.dst]);
    assert.throws(() => moveSlice(f.src, f.dst, 'docs', { fromSlug: 'engine', toSlug: 'screen', reason: 'x' }));
    const now = keepFiles([f.src, f.dst]);
    for (let i = 0; i < was.length; i += 1) {
      assert.deepEqual([...now[i].files.keys()].sort(), [...was[i].files.keys()].sort(), `the files of ${was[i].dir}`);
      for (const [n, bytes] of was[i].files) assert.ok(now[i].files.get(n).equals(bytes), `${n} is as it was`);
    }
    putBack(was);
  } finally { f.done(); }
});

test('a failure part way also takes back the retired copies of a rewritten old-layout record', () => {
  const f = fixture();
  try {
    writeLedger(f.src, { findings: [{ id: 'PKT-1', source: 'packet', status: 'open', 'placed-slice': 'docs', severity: 'MED', issue: 'x' }], runs: [] });
    writeFileSync(path.join(f.dst, 'findings.yaml'), 'findings: [\n  - : : not yaml\n');
    // The old Markdown file of a record that the move rewrites goes to .old/ when it is written.
    writeFileSync(path.join(f.dst, '03-slice-polish.md'), '---\nschema: sdlc/v1\ntype: slice\nslug: screen\nslice-slug: polish\nstatus: defined\ndepends-on: [layout]\n---\n# Slice: polish\n');
    assert.throws(() => moveSlice(f.src, f.dst, 'docs', { fromSlug: 'engine', toSlug: 'screen', reason: 'x', before: 'polish' }));
    assert.equal(existsSync(path.join(f.dst, '.old')), false, 'no retired copy is left');
    assert.ok(existsSync(path.join(f.dst, '03-slice-polish.md')), 'the old file is back');
  } finally { f.done(); }
});

test('between two packets of a list the order decides the crossed waits, and the packet-wide decisions are copied', () => {
  const f = fixture();
  try {
    const work = path.join(f.root, 'list', 'work');
    mkdirSync(work, { recursive: true });
    for (const [key, order] of [['engine', 1], ['screen', 2]]) {
      writeFileSync(path.join(work, `${key}.md`), `---\ntype: packet\nkey: ${key}\npacket-slug: ${key}\norder: ${order}\nstate: open\n---\n`);
      writeDoc(path.join(f.root, key), INDEX_NAME, { frontmatter: { ...frontmatterOfDoc(path.join(f.root, key), INDEX_NAME), 'origin-packet': `.ai/workflows/list/work/${key}.md` } });
    }
    writeDecisions(f.src, [{ id: 'D-001', kind: 'answer', key: 'fmt', answer: 'csv', by: 'person', scope: {}, 'superseded-by': null }]);
    // The later packet cannot take a wait on an open slice of the earlier one back.
    assert.throws(() => moveSlice(f.dst, f.src, 'polish', { fromSlug: 'screen', toSlug: 'engine', reason: 'x' }), /waits for layout of screen, which is open/);
    const r = moveSlice(f.src, f.dst, 'report', { fromSlug: 'engine', toSlug: 'screen', reason: 'x' });
    assert.deepEqual([r.crossed, r.packetWide.length], [['rules'], 1]);
    assert.equal(readDecisions(f.dst)[0]['copied-from'], 'engine:D-001');
  } finally { f.done(); }
});
