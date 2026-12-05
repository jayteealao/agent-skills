// The presence of the person in a project: the last interaction, the away window, the since-away
// view of status, why a run stopped, and a typed `wf <key>` as the person's request.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { appendAnswerEvent } from '../../../lib/answers.mjs';
import { checkConsent } from '../../../lib/consent.mjs';
import { endAway, isAway, lastInteraction, notePerson, notePrompt, readAway, setAway, typedWf, untilOf, wfWords } from '../../../lib/presence.mjs';
import { appendWatchEvents, watchEventsPath } from '../../../lib/watch-events.mjs';
import { digestKinds, lastFailureOf, runDigest, sinceAway, sinceAwayText } from '../../../lib/wf-status.mjs';

const PLUGIN_ROOT = resolve(import.meta.dirname, '..', '..', '..');
const T0 = Date.parse('2026-12-05T01:00:00Z');
const min = (n) => T0 + n * 60_000;

function project(slugs = ['demo']) {
  const root = mkdtempSync(join(tmpdir(), 'presence-'));
  for (const slug of slugs) {
    mkdirSync(join(root, '.ai', 'workflows', slug), { recursive: true });
    writeFileSync(join(root, '.ai', 'workflows', slug, '00-index.md'), `---\nschema: sdlc/v1\ntype: index\nslug: ${slug}\nstatus: in-progress\n---\n`);
  }
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('wfWords keeps only the words of a /wf prompt', () => {
  assert.equal(wfWords('wf implement demo'), 'implement demo');
  assert.equal(wfWords('/wf status'), 'status');
  assert.equal(wfWords('/sdlc-workflow:wf yolo demo'), 'yolo demo');
  assert.equal(wfWords('please fix the wfx bug'), null);
  assert.equal(wfWords('wfoo'), null);
});

test('the last interaction is the newest before the current exchange, from prompts, dispatches and answers', () => {
  const p = project();
  try {
    assert.equal(lastInteraction(p.root, { now: min(0) }), null);
    notePrompt(p.root, { session: 's1', prompt: 'hello', now: min(0) });
    notePerson(p.root, { now: min(10) });
    appendAnswerEvent(p.root, { tool: 'AskUserQuestion', questions: [{ question: 'Go?', answer: 'Yes' }] }, { session: 's1', now: new Date(min(20)) });
    notePrompt(p.root, { session: 's1', prompt: '/wf status', now: min(90) });
    // At 90:30 the prompt of 90 is the current exchange: the answer at 20 is the last interaction.
    const last = lastInteraction(p.root, { now: min(90) + 30_000 });
    assert.equal(last.at, new Date(min(20)).toISOString());
    assert.equal(last.source, 'answer');
  } finally { p.done(); }
});

test('an away window ends at its until, at an interaction of the person, or when ended', () => {
  const p = project();
  try {
    const a = setAway(p.root, { until: new Date(min(60)).toISOString(), now: min(0) });
    assert.equal(a.active, true);
    assert.equal(isAway(p.root, { now: min(30) }), true);
    assert.equal(isAway(p.root, { now: min(61) }), false);
    assert.equal(readAway(p.root, { now: min(61) }).endedBy, 'until');
    setAway(p.root, { now: min(100) });
    notePrompt(p.root, { session: 's2', prompt: 'morning', now: min(120) });
    const back = readAway(p.root, { now: min(121) });
    assert.equal(back.active, false);
    assert.equal(back.endedBy, 'prompt');
    setAway(p.root, { now: min(200) });
    assert.equal(endAway(p.root, { now: min(210) }).endedBy, 'back');
  } finally { p.done(); }
});

test('untilOf reads a clock time at its next occurrence, and refuses words that are no time', () => {
  const now = new Date(2026, 11, 5, 23, 0).getTime();
  const seven = new Date(untilOf('7am', now));
  assert.equal(seven.getHours(), 7);
  assert.ok(seven.getTime() > now);
  assert.equal(new Date(untilOf('23:30', now)).getMinutes(), 30);
  assert.equal(untilOf('soonish', now), null);
  const p = project();
  try { assert.throws(() => setAway(p.root, { until: 'soonish' }), /not a time/); } finally { p.done(); }
});

test('a typed wf naming the workflow counts in its session and window only', () => {
  const p = project();
  try {
    notePrompt(p.root, { session: 's1', prompt: 'wf implement demo', now: min(0) });
    assert.equal(typedWf(p.root, { session: 's1', slug: 'demo', now: min(1) }), true);
    assert.equal(typedWf(p.root, { session: 's2', slug: 'demo', now: min(1) }), false, 'another session');
    assert.equal(typedWf(p.root, { session: 's1', slug: 'demo', now: min(30) }), false, 'too long ago');
    assert.equal(typedWf(p.root, { session: 's1', slug: 'other', now: min(1) }), false, 'another workflow');
    notePrompt(p.root, { session: 's1', prompt: 'just chatting', now: min(2) });
    assert.equal(typedWf(p.root, { session: 's1', slug: 'demo', now: min(3) }), true, 'an earlier prompt in the window still counts');
    assert.equal(checkConsent(p.root, 'demo', { env: { WF_SESSION_ID: 's1' }, now: min(3) }).ok, true);
    assert.equal(checkConsent(p.root, 'demo', { env: { WF_SESSION_ID: 's9' }, now: min(3) }).ok, false);
  } finally { p.done(); }
});

test('the prompt hook writes the note in a project with workflows, and nothing elsewhere', () => {
  const p = project();
  const bare = mkdtempSync(join(tmpdir(), 'presence-bare-'));
  try {
    const hook = join(PLUGIN_ROOT, 'hooks', 'prompt-note.mjs');
    const run = (cwd) => spawnSync(process.execPath, [hook], { input: JSON.stringify({ cwd, session_id: 'h1', prompt: 'wf status demo' }), encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: cwd } });
    assert.equal(run(p.root).status, 0);
    assert.equal(typedWf(p.root, { session: 'h1', slug: 'demo' }), true);
    assert.equal(run(bare).status, 0);
    assert.equal(lastInteraction(bare, { currentMs: 0 }), null);
  } finally { p.done(); rmSync(bare, { recursive: true, force: true }); }
});

test('the digest shows the milestones of the watch since a time, filtered by digest-keep', () => {
  const p = project();
  try {
    appendWatchEvents(watchEventsPath(p.root, 'demo'), [
      { event: 'stage-start', slug: 'demo', stage: 'implement', slice: 'a', at: new Date(min(5)).toISOString() },
      { event: 'stage-end', slug: 'demo', stage: 'implement', slice: 'a', status: 'complete', startedAt: new Date(min(5)).toISOString(), at: new Date(min(35)).toISOString() },
      { event: 'question', slug: 'demo', stage: 'verify', slice: 'a', questions: [{ key: 'db' }], at: new Date(min(40)).toISOString() },
      { event: 'run-end', slug: 'demo', stoppedAt: 'verify', at: new Date(min(41)).toISOString() },
    ]);
    const d = runDigest(p.root, 'demo', { from: min(10) });
    assert.deepEqual(d.map((x) => x.line), ['implement a complete in 30 min', 'question for you at verify a: db', 'the run ended at verify']);
    assert.deepEqual(runDigest(p.root, 'demo', { from: min(36) }).map((x) => x.event), ['question', 'run-end']);
    writeFileSync(join(p.root, '.ai', 'sdlc-config.json'), JSON.stringify({ standing: { rules: { 'digest-keep': { answer: 'only the questions' } } } }));
    assert.deepEqual(digestKinds(p.root), ['question']);
  } finally { p.done(); }
});

test('why it stopped: the driver stop and the failed tests, newest first, in at most three lines', () => {
  const p = project();
  try {
    const dir = join(p.root, '.ai', 'workflows', 'demo');
    writeFileSync(join(dir, '.driver-journal.jsonl'), `${JSON.stringify({ at: new Date(min(1)).toISOString(), event: 'agent-start', agent: 'verify:a' })}\n${JSON.stringify({ at: new Date(min(2)).toISOString(), event: 'run-end', stoppedAt: 'verify', reason: 'verify did not converge' })}\n`);
    assert.match(lastFailureOf(p.root, 'demo', { now: min(3) }).lines[0], /stopped: the run stopped at verify/);
    mkdirSync(join(p.root, '.ai', 'run'), { recursive: true });
    writeFileSync(join(p.root, '.ai', 'run', 'suite-receipts.jsonl'), `${JSON.stringify({ at: new Date(min(5)).toISOString(), suite: 'fast', result: 'fail', failed: ['cache > logout'], slug: 'demo', stage: 'verify', slice: 'a' })}\n`);
    const f = lastFailureOf(p.root, 'demo', { now: min(6) });
    assert.ok(f.lines.length <= 3);
    assert.match(f.lines[0], /the fast suite failed in verify a/);
    assert.match(f.lines[1], /cache > logout/);
    assert.equal(f.items.length, 2);
    const q = project(['x']);
    try { assert.equal(lastFailureOf(q.root, 'x'), null); } finally { q.done(); }
  } finally { p.done(); }
});

test('the since-away view names the computer, the digest and the waits, and stays quiet after a short gap', () => {
  const p = project();
  try {
    notePrompt(p.root, { session: 's1', prompt: 'going to bed', now: min(0) });
    appendWatchEvents(watchEventsPath(p.root, 'demo'), [
      { event: 'stage-end', slug: 'demo', stage: 'plan', slice: 'a', status: 'complete', at: new Date(min(30)).toISOString() },
    ]);
    const workflows = [{ slug: 'demo', openQuestions: 1, progress: null }];
    assert.equal(sinceAway(p.root, workflows, { now: min(5) }), null, 'five minutes is no absence');
    const v = sinceAway(p.root, workflows, { now: min(300) });
    assert.equal(v.from, new Date(min(0)).toISOString());
    assert.deepEqual(v.waits, ['demo: 1 question(s)']);
    const text = sinceAwayText(v);
    assert.match(text, /since you were away .*on this computer/);
    assert.match(text, /demo: plan a complete/);
  } finally { p.done(); }
});
