// The pure parts of the packet scope: the similar-steer check, the line between a list steer and a
// rule of the list, and the place and approval of packet findings.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { overlap, processText, sameText, similarSteers } from '../../lib/packet-scope.mjs';
import { approveFindings, placeFinding, unplacedFindings } from '../../lib/findings.mjs';

const steer = (id, answer, extra = {}) => ({ id, kind: 'steer', answer, by: 'person', at: '2026-12-01T00:00:00Z', ...extra });

test('a steer repeats another when it has six or more content words of it and half of them, or the same words', () => {
  const live = [
    steer('D-1', 'Every player is drawn from the one shared body model, never a model per club.'),
    steer('D-2', 'Matches log to one file per day.'),
    steer('D-3', 'An ended steer about the shared body model of every player, drawn per club.', { 'superseded-by': 'ended' }),
  ];
  const hits = similarSteers(live, { text: 'Every player is drawn from one shared body model, not a model per club.' });
  assert.deepEqual(hits.map((h) => h.id), ['D-1'], 'an ended steer is never a match');
  assert.deepEqual(similarSteers(live, { text: 'matches LOG to one   file per day.' }).map((h) => h.id), ['D-2'], 'the same words, case and spaces aside');
  assert.deepEqual(similarSteers(live, { text: 'The menu has a dark theme.' }), []);
  // A short steer repeats another with two thirds of its words.
  assert.deepEqual(similarSteers([steer('D-5', 'The engine ticks at 60 Hz.')], { text: 'The engine ticks at 60 Hz exactly.' }).map((h) => h.id), ['D-5']);
  assert.deepEqual(similarSteers([steer('D-6', 'The engine ticks at 60 Hz.')], { text: 'The screen fades in.' }), []);
  assert.equal(similarSteers(live, { key: 'k', text: 'x' }).length, 0);
  assert.equal(similarSteers([steer('D-9', 'x', { key: 'k' })], { key: 'k', text: 'y' })[0].why, 'the same key');
  assert.ok(overlap('alpha beta gamma delta', 'alpha beta gamma epsilon').ratio > 0.5);
  assert.ok(sameText('A  b', 'a b'));
});

test('a rule of how the work runs is a list rule; what to build is a list steer', () => {
  assert.equal(processText('Run the end run of the suite once per slice.'), true);
  assert.equal(processText('Use cargo nextest for the tests.'), true);
  assert.equal(processText('Every player has one shared body model.'), false);
});

test('a packet finding is placed on a slice, deferred or dropped, and the approval of the person holds it in the packet', () => {
  const ledger = { findings: [
    { id: 'F-1', source: 'packet', status: 'open', severity: 'MED', issue: 'no pause' },
    { id: 'F-2', source: 'packet', status: 'open', severity: 'LOW', issue: 'logs too much' },
    { id: 'F-3', source: 'review', status: 'open', severity: 'LOW', issue: 'a review finding' },
  ] };
  assert.deepEqual(unplacedFindings(ledger).map((f) => f.id), ['F-1', 'F-2']);
  assert.deepEqual(approveFindings(ledger, ['F-2'], 'D-7'), ['F-2']);
  assert.throws(() => placeFinding(ledger, 'F-2', { drop: true, reason: 'noise' }), /approval of the person/);
  assert.equal(placeFinding(ledger, 'F-2', { drop: true, reason: 'noise', decision: 'D-8' }).status, 'dismissed');
  assert.throws(() => placeFinding(ledger, 'F-1', { packet: 'later' }), /--reason/);
  assert.throws(() => placeFinding(ledger, 'F-1', { slice: 'a', drop: true }), /one way/);
  assert.throws(() => placeFinding(ledger, 'F-3', { slice: 'a' }), /only a packet finding/);
  const e = placeFinding(ledger, 'F-1', { packet: 'later', reason: 'it is the work of the UI packet' });
  assert.deepEqual([e.status, e['deferred-to']], ['deferred', 'later']);
  assert.equal(placeFinding(ledger, 'F-1', { slice: 'core' })['placed-slice'], 'core');
  assert.equal(ledger.findings[0]['deferred-to'], undefined, 'a new place replaces the old one');
  assert.deepEqual(unplacedFindings(ledger), []);
});

test('a call of the wf tools reaches the CLI with each value: the list of a list steer or rule, every id, the place of a finding', async () => {
  const { argvOf } = await import('../../lib/ops/forms.mjs');
  assert.deepEqual(argvOf('rule add', { root: '.', list: 'ideas', text: 't' }), ['rule', 'add', '.', '--text', 't', '--list', 'ideas']);
  assert.deepEqual(argvOf('decide add', { root: '.', slug: 'p1', list: 'ideas', answer: 'a' }).slice(-2), ['--list', 'ideas']);
  assert.deepEqual(argvOf('findings approve', { root: '.', slug: 'p1', id: ['F-1', 'F-2'] }).slice(-2), ['F-1', 'F-2']);
  assert.deepEqual(argvOf('campaign place', { root: '.', source: 'ideas', text: 't' }), ['campaign', 'place', '.', 'ideas', '--text', 't']);
});

test('the audit knows the lists: a copy open made is not the person said again, a list steer is kept, a packet reads its list steers', async () => {
  const { auditOf, auditRules, auditText } = await import('../../lib/rules-audit.mjs');
  const copyOf = (id, key, answer) => ({ id, kind: 'steer', key, answer, by: 'person', stage: 'brainstorm', source: `ideas/decisions.yaml#${id}` });
  const entries = {
    ideas: [
      steer('D-1', 'Every player is drawn from one shared body model.', { key: 'body', scope: { list: 'ideas' } }),
      steer('D-2', 'The menu has a dark theme.', { key: 'menu' }),
    ],
    p1: [copyOf('D-1', 'menu', 'The menu has a dark theme.'), steer('D-5', 'Every club has its own body model.', { key: 'body' }), steer('D-6', 'Log matches to one file per day.')],
    p2: [copyOf('D-1', 'menu', 'The menu has a dark theme.'), steer('D-6', 'Log matches to one file per day.'), steer('D-8', 'Run the suite with jest.', { key: 'tests' })],
    p3: [copyOf('D-1', 'menu', 'The menu has a dark theme.'), steer('D-6', 'log matches to one  file per day. (carried from p1 D-6)')],
    q1: [steer('D-7', 'Run nextest.', { key: 'tests' })],
  };
  const wf = (slug, list, packet = null) => ({ slug, dir: slug, open: true, roster: [], list, packet });
  const workflows = [wf('ideas', 'ideas'), wf('p1', 'ideas', 'p1'), wf('p2', 'ideas', 'p2'), wf('p3', 'ideas', 'p3'), wf('q1', 'other', 'q1')];
  const rules = [{ key: 'tests', text: 'Use cargo nextest for the tests.', list: 'ideas' }];
  const fold = (w) => (w.slug === 'p3' ? { packet: { source: 'ideas' }, stale: [{ id: 'D-3', from: 'list', answer: 'Clubs share a kit.' }] } : { stale: [] });
  const a = auditRules(rules, workflows, { entries: (dir) => entries[dir], fold });
  const by = (k) => a.issues.filter((x) => x.kind === k);
  assert.deepEqual(a.issues.map((x) => x.kind), ['rule-copy', 'list-copy', 'copied-steer', 'fold-stale']);
  assert.deepEqual(by('copied-steer')[0].entries, ['p1:D-6', 'p2:D-6', 'p3:D-6'], 'spaces, case and the carried-from note aside');
  assert.deepEqual(by('rule-copy')[0].end, ['p2:D-8'], 'the rule of the list ideas does not bind q1');
  assert.deepEqual(by('list-copy')[0].end, ['p1:D-5'], 'the list steer is never ended');
  assert.ok(by('list-copy')[0].entries.includes('ideas:D-1'));
  assert.deepEqual(by('copied-steer')[0].end, [], 'scope-migrate ends the copies itself');
  assert.match(by('copied-steer')[0].say, /campaign scope-report ideas/);
  assert.deepEqual(by('fold-stale')[0].entries, ['ideas:D-3']);
  const p1 = auditOf(a, 'p1');
  assert.deepEqual(p1.steers.map((s) => `${s.where}:${s.id}`).sort(), ['ideas:D-1', 'p1:D-1', 'p1:D-5', 'p1:D-6'], 'its list steer, not the steer of the whole brainstorm');
  assert.equal(p1.rules, 1);
  assert.equal(auditOf(a, 'q1').rules, 0);
  assert.match(auditText(p1, { steers: true }), /## List steers of ideas \(they bind p1/);
  assert.ok(!p1.issues.some((x) => x.kind === 'fold-stale'), 'the stale shape of p3 is not an issue of p1');
  assert.ok(auditOf(a, 'p3').issues.some((x) => x.kind === 'fold-stale'));
  assert.ok(!auditOf(a, 'p2').issues.some((x) => x.kind === 'list-copy'), 'the copy of the list steer in p1 is not an issue of p2');
});

test('a copy group is judged by the live packets of the board, and a steer that holds an audit finding is never one', async () => {
  const { auditRules } = await import('../../lib/rules-audit.mjs');
  const { isGapSteer } = await import('../../lib/packet-scope.mjs');
  const slugs = ['p1', 'p2', 'p3'];
  const gap = 'Flaw: no pause. Where: the match loop. Fix: add one.';
  const entries = Object.fromEntries(slugs.map((p) => [p, [steer('D-1', 'Keep the keeper change.'), steer('D-2', gap)]]));
  const workflows = slugs.map((p) => ({ slug: p, dir: p, open: true, roster: [], list: 'ideas', packet: p }));
  assert.ok(isGapSteer(steer('D-2', gap)) && isGapSteer(steer('D-3', 'x', { key: 'gap-pause' })) && !isGapSteer(steer('D-4', 'Keep it.')));
  // Three opened packets of a board of ten live ones: three copies are a few packets' own.
  assert.deepEqual(auditRules([], workflows, { entries: (d) => entries[d], livePackets: () => 10 }).issues, []);
  // Of a board of four, three is half or more: one issue, and the gap steers are not in it.
  const a = auditRules([], workflows, { entries: (d) => entries[d], livePackets: () => 4 });
  assert.deepEqual(a.issues.map((x) => x.entries), [['p1:D-1', 'p2:D-1', 'p3:D-1']]);
});

test('a steer said again in one list by an agent is not left to scope-migrate, and the audit says which list', async () => {
  const { auditRules } = await import('../../lib/rules-audit.mjs');
  const entries = Object.fromEntries(['p1', 'p2', 'p3'].map((p, i) => [p, [steer('D-1', 'Keep the keeper change.', { by: i ? 'person' : 'delegate' })]]));
  const a = auditRules([], ['p1', 'p2', 'p3'].map((p) => ({ slug: p, dir: p, open: true, roster: [], list: 'ideas', packet: p })), { entries: (d) => entries[d] });
  assert.equal(a.issues.length, 1);
  assert.match(a.issues[0].say, /in 3 workflows: record it once in the list ideas: a list steer \(decide add --list ideas\)/);
  assert.deepEqual(a.issues[0].end, ['p1:D-1', 'p2:D-1', 'p3:D-1']);
});
