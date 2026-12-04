// The events of a run with a cursor (lib/run-events.mjs): journal lines, talk messages and job ends,
// each after the cursor once, and a torn last line of the journal read only when it is whole.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { JOURNAL_FILE, cursorNow, parseCursor, readRunEvents } from '../../lib/run-events.mjs';
import { jobsDir } from '../../lib/jobs.mjs';
import { post } from '../../lib/talk.mjs';
import { appendWatchEvents, watchEventsPath } from '../../lib/watch-events.mjs';

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-run-events-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  const journal = path.join(dir, JOURNAL_FILE);
  return { root, dir, journal, done: () => rmSync(root, { recursive: true, force: true }) };
}
const line = (o) => `${JSON.stringify(o)}\n`;

test('a cursor parses only in its own form', () => {
  assert.deepEqual(parseCursor('E-120-7-1764700000-4'), { bytes: 120, talk: 7, jobs: 1764700000, watch: 4 });
  // A cursor of three numbers, from before the watch numbered its events: the watch reads from now.
  assert.deepEqual(parseCursor('E-120-7-1764700000'), { bytes: 120, talk: 7, jobs: 1764700000, watch: null });
  for (const bad of [null, '', 'E-1-2', 'T-4', 'E-a-1-2']) assert.equal(parseCursor(bad), null);
});

test('the journal: each whole line once after the cursor, and a torn last line only when it ends', () => {
  const f = fixture();
  try {
    writeFileSync(f.journal, line({ event: 'run-start', run: 'r1' }));
    const now = Date.parse('2026-12-03T12:00:00Z');
    const start = cursorNow(f.root, 'demo', now);
    assert.equal(parseCursor(start).bytes, Buffer.byteLength(line({ event: 'run-start', run: 'r1' })), 'with no cursor a read starts now');
    appendFileSync(f.journal, line({ event: 'stage-start', stage: 'plan' }));
    appendFileSync(f.journal, '{"event":"stage-end","sta');
    let r = readRunEvents(f.root, 'demo', start, { now });
    assert.deepEqual(r.events.map((e) => [e.kind, e.event]), [['run', 'stage-start']]);
    // The torn line is read once its end is written.
    appendFileSync(f.journal, 'ge":"plan"}\n');
    r = readRunEvents(f.root, 'demo', r.cursor, { now });
    assert.deepEqual(r.events.map((e) => [e.event, e.stage]), [['stage-end', 'plan']]);
    assert.deepEqual(readRunEvents(f.root, 'demo', r.cursor, { now }).events, [], 'nothing comes twice');
    // A journal that started again is read from its start.
    writeFileSync(f.journal, line({ event: 'run-start', run: 'r2' }));
    assert.deepEqual(readRunEvents(f.root, 'demo', r.cursor, { now }).events.map((e) => e.run), ['r2']);
  } finally { f.done(); }
});

test('talk messages after the cursor, for one actor with `as`', () => {
  const f = fixture();
  try {
    const now = Date.parse('2026-12-03T12:00:00Z');
    post(f.dir, { by: 'session', to: 'api', text: 'old' });
    const start = cursorNow(f.root, 'demo', now);
    post(f.dir, { by: 'verify:core', to: 'api', text: 'for api' });
    post(f.dir, { by: 'verify:core', to: 'web', text: 'for web' });
    const all = readRunEvents(f.root, 'demo', start, { now });
    assert.deepEqual(all.events.map((e) => [e.kind, e.text]), [['message', 'for api'], ['message', 'for web']]);
    assert.equal(parseCursor(all.cursor).talk, 3);
    assert.deepEqual(readRunEvents(f.root, 'demo', start, { as: 'implement:api', now }).events.map((e) => e.text), ['for api']);
  } finally { f.done(); }
});

test('a job end comes once, after it is two seconds old', () => {
  const f = fixture();
  try {
    const now = Date.parse('2026-12-03T12:00:00Z');
    const start = cursorNow(f.root, 'demo', now);
    mkdirSync(jobsDir(f.root, 'demo'), { recursive: true });
    const endedAt = new Date(now + 1000).toISOString();
    writeFileSync(path.join(jobsDir(f.root, 'demo'), 'J-1.json'), JSON.stringify({ id: 'J-1', name: 'suite', state: 'done', exit: 3, startedAt: new Date(now - 5000).toISOString(), endedAt }));
    assert.deepEqual(readRunEvents(f.root, 'demo', start, { now: now + 1500 }).events, [], 'a job end of the last two seconds waits');
    const r = readRunEvents(f.root, 'demo', start, { now: now + 4000 });
    assert.deepEqual(r.events.map((e) => [e.kind, e.job, e.exit]), [['job-end', 'J-1', 3]]);
    assert.deepEqual(readRunEvents(f.root, 'demo', r.cursor, { now: now + 9000 }).events, []);
  } finally { f.done(); }
});

test('source picks the run, the watch or both, and a three-number cursor reads the watch from now', () => {
  const f = fixture();
  try {
    const now = Date.parse('2026-12-03T12:00:00Z');
    const events = watchEventsPath(f.root, 'demo');
    appendWatchEvents(events, [{ event: 'stage-end', slug: 'demo' }]);
    const start = cursorNow(f.root, 'demo', now);
    assert.equal(parseCursor(start).watch, 1, 'the cursor of now is past the watch events already written');
    appendFileSync(f.journal, line({ event: 'agent-start', agent: 'plan' }));
    appendWatchEvents(events, [{ event: 'talk', slug: 'demo', kind: 'handover', text: 'x' }, { event: 'run-end', slug: 'demo' }]);
    assert.deepEqual(readRunEvents(f.root, 'demo', start, { now }).events.map((e) => e.kind), ['run'], 'run is the default');
    const w = readRunEvents(f.root, 'demo', start, { now, source: 'watch' });
    assert.deepEqual(w.events.map((e) => [e.kind, e.seq, e.event]), [['watch', 2, 'talk'], ['watch', 3, 'run-end']]);
    assert.equal(w.events[0].postKind, 'handover', 'the kind of a post moves aside');
    assert.equal(parseCursor(w.cursor).bytes, parseCursor(start).bytes, 'a watch read leaves the journal place as it was');
    assert.deepEqual(readRunEvents(f.root, 'demo', w.cursor, { now, source: 'watch' }).events, []);
    assert.deepEqual(readRunEvents(f.root, 'demo', start, { now, source: 'all' }).events.map((e) => e.kind), ['run', 'watch', 'watch']);
    // A cursor of three numbers: the watch events already written are past.
    const three = start.replace(/-\d+$/, '');
    assert.deepEqual(readRunEvents(f.root, 'demo', three, { now, source: 'watch' }).events, []);
    assert.throws(() => readRunEvents(f.root, 'demo', start, { source: 'nope' }), /source/);
  } finally { f.done(); }
});
