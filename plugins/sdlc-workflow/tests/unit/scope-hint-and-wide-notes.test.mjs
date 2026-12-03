// A read of the intake or the shape of a packet names what binds it beyond that record: its live
// steers, the steers of its brainstorm in its scope, the questions held for the person. A note
// of a workflow with no slices yet is for the whole workflow and reaches every brief, until the
// slice stage narrows it onto a slice.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { addDecision, decisionsOf, hasSlices, liveDecisions, wideNote } from '../../lib/decisions.mjs';
import { bindingScope, packetOf, SCOPE_RECORDS } from '../../lib/scope-hint.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-scope-hint-'));
  const wfs = path.join(root, '.ai', 'workflows');
  const src = path.join(wfs, 'ideas');
  const dir = path.join(wfs, 'corners');
  mkdirSync(src, { recursive: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: corners\nstatus: active\ncurrent-stage: intake\norigin-packet: .ai/workflows/ideas/work/corners.md\nopen-questions:\n  - "slice: which corner first?"\n---\n');
  return { root, src, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('a read of the intake names the steers of the packet, of its brainstorm in its scope, and the held questions', () => {
  const f = fixture();
  try {
    assert.ok(SCOPE_RECORDS.test('01-intake.md') && SCOPE_RECORDS.test('02-shape.md') && !SCOPE_RECORDS.test('03-slice.md'));
    assert.deepEqual(packetOf({ 'origin-packet': '.ai\\workflows\\ideas\\work\\corners.md' }), { source: 'ideas', packet: 'corners' });
    addDecision(f.dir, { kind: 'steer', by: 'person', key: 'near-post', question: 'q', answer: 'Near-post runs are planned.' });
    addDecision(f.src, { kind: 'steer', by: 'person', key: 'aimed', question: 'q', answer: 'Corners take the takers by value.', scope: { packet: 'corners' } });
    addDecision(f.src, { kind: 'steer', by: 'person', key: 'all', question: 'q', answer: 'Every packet keeps the golden file.', scope: { list: path.basename(f.src) } });
    addDecision(f.src, { kind: 'steer', by: 'person', key: 'other', question: 'q', answer: 'Throw-ins only.', scope: { packet: 'throw-ins' } });
    const s = bindingScope(f.dir);
    assert.deepEqual([s.steers, s.brainstorm, s.aimed, s.held], [1, 2, 1, 1]);
    assert.match(s.text, /decide list \. corners --kind steer/);
    assert.match(s.text, /decide list \. ideas --kind steer --packet corners/);
    assert.match(s.text, /1 question\(s\) held for the person/);
  } finally { f.done(); }
});

test('a workflow with nothing beyond its records gets no hint', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: corners\nstatus: active\n---\n');
    assert.equal(bindingScope(f.dir), null);
  } finally { f.done(); }
});

test('a note before the workflow has slices is for the whole workflow; after, it names its slice', () => {
  const f = fixture();
  try {
    assert.equal(hasSlices(f.dir), false);
    const { entry } = addDecision(f.dir, { kind: 'note', by: 'stage', stage: 'intake', answer: 'The slice that cuts corners reads the D-12 audit first.' });
    assert.ok(wideNote(entry));
    // It reaches the slice stage (no slice) and the brief of any slice.
    assert.deepEqual(liveDecisions(decisionsOf(f.dir)).map((e) => e.id), [entry.id]);
    assert.deepEqual(liveDecisions(decisionsOf(f.dir), { slice: 'near-post' }).map((e) => e.id), [entry.id]);
    // The slice stage narrows it onto one slice: the other slices no longer read it.
    writeFileSync(path.join(f.dir, '03-slice.md'), '---\nschema: sdlc/v1\ntype: slice-index\nslug: corners\nslices:\n  - slug: near-post\n    status: defined\n  - slug: far-post\n    status: defined\n---\n');
    assert.equal(hasSlices(f.dir), true);
    addDecision(f.dir, { kind: 'note', by: 'stage', stage: 'slice', answer: entry.answer, scope: { slice: 'near-post' }, replaces: [entry.id] });
    assert.equal(liveDecisions(decisionsOf(f.dir), { slice: 'far-post' }).length, 0);
    assert.equal(liveDecisions(decisionsOf(f.dir), { slice: 'near-post' }).length, 1);
    assert.throws(() => addDecision(f.dir, { kind: 'note', by: 'stage', stage: 'plan', answer: 'for nobody' }), /a note needs the slice that it is for/);
  } finally { f.done(); }
});
