// The scope of a packet of a list: what the board, a steer of the packet, a list steer and a rule
// of the list each reach, the fold of the steers into the shape, the packet findings and their
// place, the health columns of campaign status, and the move of an old list to this scope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { run as runCampaign } from '../../scripts/campaign.mjs';
import { addDecision, isLive, readDecisions } from '../../lib/decisions.mjs';
import { readLedger } from '../../lib/findings.mjs';
import { readDoc, writeDoc } from '../../lib/records.mjs';
import { readTalk } from '../../lib/talk.mjs';
import { actAsPerson, personEnv } from '../helpers/person.mjs';

actAsPerson();

const SRC = 'brainstorm-demo';
const WF = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'scripts', 'wf.mjs');
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const wf = (root, slug) => path.join(root, '.ai', 'workflows', slug);
const CAMPAIGN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'skills', 'wf', 'scripts', 'campaign.mjs');
const cli = (...args) => spawnSync(process.execPath, [WF, ...args], { encoding: 'utf8', timeout: 90_000, env: personEnv() });
const WRITE_UP = { 'ux-impact': 'none', 'ux-impact-confirmed': true, 'try-out': 'no', 'estimated-slices': 8 };

function makeRepo() {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'scope ')));
  git(root, 'init', '-q', '-b', 'main');
  git(root, 'config', 'user.email', 'c@test');
  git(root, 'config', 'user.name', 'c');
  writeFileSync(path.join(root, '.gitignore'), '.ai/\n');
  writeFileSync(path.join(root, 'app.txt'), 'v0\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'init');
  mkdirSync(path.join(root, '.ai'), { recursive: true });
  writeFileSync(path.join(root, '.ai', 'ship-plan.md'), '---\nschema: sdlc/v1\ntype: ship-plan\nslug: ship-plan\nproject-name: demo\nplan-version: 1\npr-shape: single\n---\n');
  return root;
}

const PACKETS = ['engine', 'api', 'screen'];
function writeBoard(root, items = {}, keys = PACKETS) {
  const dir = wf(root, SRC);
  mkdirSync(dir, { recursive: true });
  const all = Object.values(items).flat();
  const work = keys.map((k, i) => ({
    key: k, title: k, shape: 'intake', slug: `demo-${k}`, entry: 'x', state: 'proposed', order: i + 1,
    ...(i ? { 'why-here': `it follows ${keys[i - 1]}` } : {}), items: items[k] ?? [], goal: `Build the ${k}.`, 'acceptance-criteria': [`The ${k} works.`], ...WRITE_UP,
  }));
  const board = {
    schema: 'sdlc/v1', artifact: 'brainstorm-board', slug: SRC, topic: 'demo',
    stack: { platforms: ['node'], languages: ['js'], 'user-confirmed': true },
    areas: [{ key: 'eng', name: 'Engine', side: 'solution', state: 'explored', scope: 'keep' }],
    threads: [{ key: 'main', name: 'Main', area: 'eng', state: 'live' }],
    items: all.map((key) => ({ key, kind: 'decision', thread: 'main', text: `Decision ${key}.`, source: 'person', scope: 'keep', session: 1, 'decided-at': '2026-10-24T00:00:00Z' })),
    work,
  };
  writeFileSync(path.join(dir, 'brainstorm-board.json'), JSON.stringify(board, null, 2));
  return dir;
}

const live = (root, slug) => readDecisions(wf(root, slug)).filter(isLive);

test('an open packet whose build has not begun takes the board: its text, its intake and shape, and its copies', () => {
  const root = makeRepo();
  try {
    let dir = writeBoard(root, { engine: ['d-one'], api: ['d-two'] });
    assert.equal(runCampaign(['write', dir]).ok, true);
    assert.equal(runCampaign(['open', root, SRC, 'engine']).ok, true);
    // A steer of the person in the packet's own store stays through the refresh.
    addDecision(wf(root, 'demo-engine'), { kind: 'steer', answer: 'Keep the engine pure.', by: 'person', key: 'pure' });
    dir = writeBoard(root, { engine: ['d-one', 'd-three'], api: ['d-two'] });
    const w = runCampaign(['write', dir]);
    assert.equal(w.ok, true, JSON.stringify(w));
    assert.deepEqual(w.refreshed, ['engine']);
    assert.match(readDoc(wf(root, 'demo-engine'), '02-shape.md').body, /d-three/);
    const entries = live(root, 'demo-engine');
    assert.ok(entries.some((e) => e.key === 'd-three'), 'the new board decision is copied in');
    assert.ok(entries.some((e) => e.key === 'pure' && e.by === 'person'), 'the steer of the person stays');
    assert.match(readFileSync(path.join(dir, 'work', 'changes.md'), 'utf8'), /Open, build not begun: `engine`/);
    assert.ok(w.packets.some((r) => r.key === 'engine' && /records refreshed/.test(r.did)));

    // The board drops d-three: its copy ends with the revision that dropped it.
    dir = writeBoard(root, { engine: ['d-one'], api: ['d-two'] });
    assert.equal(runCampaign(['write', dir]).ok, true);
    const ended = readDecisions(wf(root, 'demo-engine')).find((e) => e.key === 'd-three');
    assert.equal(ended['superseded-by'], 'ended');
    assert.match(ended['ended-why'], /the board dropped it/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a list revision that only moves an open packet leaves its intake and shape as they were', () => {
  const root = makeRepo();
  try {
    let dir = writeBoard(root, { engine: ['d-one'], api: ['d-two'] });
    assert.equal(runCampaign(['write', dir]).ok, true);
    assert.equal(runCampaign(['open', root, SRC, 'api']).ok, true);
    const before = ['01-intake.md', '02-shape.md'].map((n) => readDoc(wf(root, 'demo-api'), n));
    // The order changes and nothing else: the write runs through the script that agents run.
    dir = writeBoard(root, { engine: ['d-one'], api: ['d-two'] }, ['engine', 'screen', 'api']);
    const r = spawnSync(process.execPath, [CAMPAIGN, 'write', dir], { encoding: 'utf8', timeout: 90_000, env: personEnv() });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const after = ['01-intake.md', '02-shape.md'].map((n) => readDoc(wf(root, 'demo-api'), n));
    for (const [i, d] of after.entries()) {
      assert.equal(d.body, before[i].body);
      assert.equal(d.frontmatter['updated-at'], before[i].frontmatter['updated-at'], 'the record is not written again');
    }
    let hist = [];
    try { hist = readdirSync(path.join(wf(root, 'demo-api'), 'history')).filter((f) => /\.list-r/.test(f)); } catch { hist = []; }
    assert.deepEqual(hist, [], 'no history copy of a record that did not change');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a packet whose build began keeps its text, takes a new board decision as a steer, and its run is told', () => {
  const root = makeRepo();
  try {
    let dir = writeBoard(root, { engine: ['d-one'] });
    assert.equal(runCampaign(['write', dir]).ok, true);
    assert.equal(runCampaign(['open', root, SRC, 'engine']).ok, true);
    writeFileSync(path.join(wf(root, 'demo-engine'), '.driver-journal.jsonl'), `${JSON.stringify({ seq: 1, event: 'run-start', at: '2026-12-03T00:00:00Z' })}\n`);
    const shapeBefore = readDoc(wf(root, 'demo-engine'), '02-shape.md').body;
    dir = writeBoard(root, { engine: ['d-one', 'd-four'] });
    const w = runCampaign(['write', dir]);
    assert.equal(w.ok, true, JSON.stringify(w));
    assert.deepEqual(w.refreshed, []);
    assert.deepEqual(Object.keys(w.given), ['engine']);
    assert.equal(readDoc(wf(root, 'demo-engine'), '02-shape.md').body, shapeBefore, 'a begun packet keeps its shape');
    const given = live(root, 'demo-engine').find((e) => e.key === 'd-four');
    assert.equal(given.kind, 'steer');
    assert.match(given.source, /brainstorm-board\.json#d-four$/);
    assert.ok(readTalk(wf(root, 'demo-engine')).some((m) => /new decision\(s\) as steers/.test(m.text ?? '')), 'the running build is told');
    // A second write gives nothing again.
    const again = runCampaign(['write', dir]);
    assert.deepEqual(Object.keys(again.given ?? {}), []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a list steer binds every open packet from the brainstorm, is never copied, and a third copy is refused', () => {
  const root = makeRepo();
  try {
    const dir = writeBoard(root, { engine: ['d-one'], api: ['d-two'], screen: ['d-three'] });
    assert.equal(runCampaign(['write', dir]).ok, true);
    for (const k of PACKETS) assert.equal(runCampaign(['open', root, SRC, k]).ok, true);
    // --list <brainstorm> writes into the brainstorm's store from any workflow, here a packet.
    const add = cli('decide', 'add', root, 'demo-engine', '--list', SRC, '--kind', 'steer', '--by', 'person', '--key', 'units', '--answer', 'Every distance is in metres.', '--json');
    assert.equal(add.status, 0, add.stderr);
    for (const k of PACKETS) assert.ok(!live(root, `demo-${k}`).some((e) => e.key === 'units'), 'a list steer is not copied');
    assert.ok(live(root, SRC).some((e) => e.key === 'units' && e.scope?.list === SRC));
    assert.notEqual(cli('decide', 'add', root, SRC, '--list', 'demo-api', '--kind', 'steer', '--by', 'person', '--answer', 'x y z').status, 0, 'a workflow with no list takes no list steer');
    // A rule of the list, and the read of the rules of one list.
    assert.equal(cli('rule', 'add', root, '--list', SRC, '--key', 'one-run', '--text', 'The end run of the suite runs once per slice.').status, 0);
    assert.match(cli('rule', 'list', root, '--list', SRC).stdout, /\[one-run\] \(list brainstorm-demo\)/);
    // place names the home of a new decision and the call that records it.
    const place = runCampaign(['place', root, SRC, '--text', 'Every distance in the engine and the api and the screen is in metres.']);
    assert.equal(place.ok, true, JSON.stringify(place));
    assert.ok(place.call, JSON.stringify(place));
    const brief = cli('brief', root, 'demo-api', 'plan');
    assert.match(brief.stdout, /\[list brainstorm-demo\] brainstorm-demo:D-\d+ \[units\]/);

    // --packet with three packets is one list steer.
    const three = cli('decide', 'add', root, SRC, '--packet', 'engine,api,screen', '--kind', 'steer', '--by', 'person', '--answer', 'No new deps.');
    assert.notEqual(three.status, 0);
    assert.match(three.stderr, /list steer/);
    // --packet with one open packet writes into the packet's own store.
    const one = cli('decide', 'add', root, SRC, '--packet', 'engine', '--kind', 'steer', '--by', 'person', '--key', 'fast', '--answer', 'The engine simulation ticks sixty times every second, fixed step, never variable delta.');
    assert.equal(one.status, 0, one.stderr);
    assert.ok(live(root, 'demo-engine').some((e) => e.key === 'fast'));
    // The same words in two other packets: the third is refused.
    for (const k of ['engine', 'api']) addDecision(wf(root, `demo-${k}`), { kind: 'steer', answer: 'Log each match to one file per day.', by: 'person' });
    const third = cli('decide', 'add', root, 'demo-screen', '--kind', 'steer', '--by', 'person', '--answer', 'Log each match to one file per day.');
    assert.notEqual(third.status, 0);
    assert.match(third.stderr, /2 other packets/);
    // A steer that repeats a live one is refused with the one it repeats, and --not-similar lets it in.
    const rep = cli('decide', 'add', root, 'demo-engine', '--kind', 'steer', '--by', 'person', '--answer', 'The engine simulation ticks sixty times every second with a fixed step, no variable delta.');
    assert.notEqual(rep.status, 0);
    assert.match(rep.stderr, /repeats D-\d+ \[fast\]/);
    const ok = cli('decide', 'add', root, 'demo-engine', '--kind', 'steer', '--by', 'person', '--not-similar', '--answer', 'The engine simulation ticks sixty times every second with a fixed step, no variable delta.');
    assert.equal(ok.status, 0, ok.stderr);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the fold: a steer the shape does not cite stops it; a folded steer is named by its key; a change makes it stale', () => {
  const root = makeRepo();
  try {
    const dir = writeBoard(root, { engine: ['d-one'] });
    assert.equal(runCampaign(['write', dir]).ok, true);
    assert.equal(runCampaign(['open', root, SRC, 'engine']).ok, true);
    const slug = 'demo-engine';
    const s = addDecision(wf(root, slug), { kind: 'steer', answer: 'Keep the engine free of any rendering code.', by: 'person', key: 'pure' }).entry;
    // What the start of the packet took up is a note: the shape cites nothing for it.
    addDecision(wf(root, slug), { kind: 'steer', answer: 'Two tokens changed.', by: 'policy', key: 'design-sheets-taken' });
    const refused = runCampaign(['fold', root, SRC, 'engine']);
    assert.equal(refused.ok, false);
    assert.match(refused.error ?? '', /pure/);
    const shape = readDoc(wf(root, slug), '02-shape.md');
    writeDoc(wf(root, slug), '02-shape.md', { frontmatter: shape.frontmatter, body: `${shape.body}\n\n## Known Constraints\n\n- [pure] No rendering code in the engine.\n` });
    const folded = runCampaign(['fold', root, SRC, 'engine']);
    assert.equal(folded.ok, true, JSON.stringify(folded));
    assert.ok(folded.folded.includes(s.id));
    let brief = cli('brief', root, slug, 'plan').stdout;
    assert.match(brief, new RegExp(`${s.id} \\[pure\\] \\(folded into 02-shape r1`));
    assert.doesNotMatch(brief, /free of any rendering code/);
    // The person changes the steer: the shape is stale for it until the next fold.
    addDecision(wf(root, slug), { kind: 'steer', answer: 'The engine may draw debug lines only.', by: 'person', key: 'pure', replaces: [s.id] });
    brief = cli('brief', root, slug, 'plan').stdout;
    assert.match(brief, /FOLD STALE: D-\d+ \[pure\]/);
    const scope = JSON.parse(cli('packet', 'scope', root, slug, '--json').stdout);
    assert.equal(scope.stale.length, 1);
    assert.equal(scope.unfolded.length, 1);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('packet findings: added with --source packet, approved by the person, placed by the slice stage, which waits for them', () => {
  const root = makeRepo();
  try {
    const dir = writeBoard(root, { engine: ['d-one'] });
    assert.equal(runCampaign(['write', dir]).ok, true);
    assert.equal(runCampaign(['open', root, SRC, 'engine']).ok, true);
    const slug = 'demo-engine';
    const found = path.join(wf(root, slug), 'found.json');
    writeFileSync(found, JSON.stringify([{ severity: 'MED', dimension: 'packet', issue: 'The engine has no pause.' }, { severity: 'LOW', dimension: 'packet', issue: 'The engine logs too much.' }]));
    assert.equal(cli('findings', 'add', root, slug, found, '--source', 'packet').status, 0);
    // A second run that finds one of them resolves nothing.
    writeFileSync(found, JSON.stringify([{ severity: 'MED', dimension: 'packet', issue: 'The engine has no pause.' }]));
    assert.equal(cli('findings', 'add', root, slug, found, '--source', 'packet').status, 0);
    let ledger = readLedger(wf(root, slug));
    assert.deepEqual(ledger.findings.map((f) => f.status), ['open', 'open']);
    const [a, b] = ledger.findings.map((f) => f.id);
    // Several ids, as several words: each one is approved.
    assert.equal(cli('findings', 'approve', root, slug, a, b).status, 0);
    ledger = readLedger(wf(root, slug));
    assert.ok(ledger.findings.every((f) => f.weight === 'person' && f.approval));
    // A finding with the person's approval leaves the packet only on an answer of the person.
    const drop = cli('findings', 'place', root, slug, b, '--drop', '--reason', 'noise');
    assert.notEqual(drop.status, 0);
    assert.match(drop.stderr, /approval of the person/);
    // The slice stage does not end while a finding waits.
    writeDoc(wf(root, slug), '03-slice.md', { frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug, slices: [{ slug: 'core', status: 'defined' }] } });
    const done = cli('record', 'stage-done', root, slug, 'slice');
    assert.notEqual(done.status, 0);
    assert.match(done.stderr, /packet finding/);
    assert.equal(cli('findings', 'place', root, slug, a, '--slice', 'core').status, 0);
    assert.equal(cli('findings', 'place', root, slug, b, '--slice', 'core').status, 0);
    const brief = cli('brief', root, slug, 'plan', 'core').stdout;
    assert.match(brief, /## Packet findings of this slice/);
    assert.match(brief, /The engine has no pause\./);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('scope-migrate: copies become one list steer or a rule of the list, gap steers become findings, and --dry-run writes nothing', () => {
  const root = makeRepo();
  try {
    const dir = writeBoard(root, { engine: ['d-one'], api: ['d-two'], screen: ['d-three'] });
    assert.equal(runCampaign(['write', dir]).ok, true);
    for (const k of PACKETS) assert.equal(runCampaign(['open', root, SRC, k]).ok, true);
    for (const k of PACKETS) {
      addDecision(wf(root, `demo-${k}`), { kind: 'steer', answer: 'Every player has one shared body model.', by: 'person' });
      addDecision(wf(root, `demo-${k}`), { kind: 'steer', answer: 'Run the end run of the suite once per slice.', by: 'person' });
    }
    addDecision(wf(root, 'demo-api'), { kind: 'steer', key: 'gap-pause', answer: 'Flaw: no pause. Where: engine loop. Fix: add a pause flag.', by: 'person' });
    const dry = runCampaign(['scope-report', root, SRC]);
    assert.equal(dry.ok, true, JSON.stringify(dry));
    assert.deepEqual(dry.copies.map((c) => c.becomes).sort(), ['list rule', 'list steer']);
    assert.deepEqual(dry.findings, [{ packet: 'api', steers: 1 }]);
    assert.equal(live(root, 'demo-engine').length >= 2, true, 'a dry run ends nothing');

    const r = runCampaign(['scope-migrate', root, SRC]);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.done.listSteers.length, 1);
    assert.equal(r.done.listRules.length, 1);
    for (const k of PACKETS) assert.ok(!live(root, `demo-${k}`).some((e) => /shared body model|end run/.test(e.answer)), `${k}: the copies end`);
    assert.ok(readDecisions(wf(root, SRC)).some((e) => e.scope?.list === SRC && /shared body model/.test(e.answer)));
    const config = JSON.parse(readFileSync(path.join(root, '.ai', 'sdlc-config.json'), 'utf8'));
    assert.ok(config.rules.some((x) => x.list === SRC && /end run/.test(x.text)));
    const ledger = readLedger(wf(root, 'demo-api'));
    assert.equal(ledger.findings.filter((f) => f.source === 'packet' && f.weight === 'person').length, 1);
    assert.match(readFileSync(path.join(dir, 'work', 'changes.md'), 'utf8'), /## Scope migration/);
    // The backup is whole: the rules and the moved findings are recorded under the stamp of the stores.
    const manifest = readdirSync(path.join(wf(root, SRC), 'history')).find((n) => /^scope-migrate-.*\.json$/.test(n));
    const m = JSON.parse(readFileSync(path.join(wf(root, SRC), 'history', manifest), 'utf8'));
    assert.deepEqual(m.rules, r.done.listRules);
    assert.deepEqual(m.findings.map((x) => x.packet), ['api']);
    const stamp = manifest.replace(/^scope-migrate-(.*)\.json$/, '$1');
    assert.ok(readdirSync(path.join(wf(root, 'demo-api'), 'history')).includes(`decisions.before-scope-${stamp}.yaml`));
    // Status shows the scope of each packet.
    const st = runCampaign(['status', root, SRC]);
    assert.equal(st.packets.find((p) => p.key === 'api').scope.findingsToPlace, 1);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('scope-migrate: a group among a few packets stays, a night steer ends, a wide one is one list steer, and the person overrides by id', () => {
  const root = makeRepo();
  const KEYS = ['engine', 'api', 'screen', 'sound', 'save', 'menu', 'net'];
  try {
    const dir = writeBoard(root, {}, KEYS);
    assert.equal(runCampaign(['write', dir]).ok, true);
    for (const k of KEYS) assert.equal(runCampaign(['open', root, SRC, k]).ok, true);
    const say = (keys, answer, key = null) => { for (const k of keys) addDecision(wf(root, `demo-${k}`), { kind: 'steer', key, answer, by: 'person' }); };
    say(['engine', 'api', 'screen'], 'The split packets land the repairs in order.');
    say(['engine', 'api', 'screen'], 'The person said goodnight: away mode, keep the run going.', 'night-2026-11-18-away-mode');
    say(['engine', 'api', 'screen', 'sound'], 'Every player has one shared body model.');
    say(['engine', 'api', 'screen'], 'The menu fades in.');
    const dry = runCampaign(['scope-report', root, SRC]);
    assert.equal(dry.ok, true, JSON.stringify(dry));
    const of = (re) => dry.copies.find((c) => re.test(c.text));
    assert.equal(of(/split packets/).becomes, 'stays in its packets', 'in 3 of 7 live packets, under 4');
    assert.match(of(/split packets/).why, /in 3 of the list's live packets, under 4/);
    assert.equal(of(/goodnight/).becomes, 'ends (one night)');
    assert.equal(of(/shared body/).becomes, 'list steer');
    assert.deepEqual(dry.becomes, { rule: 0, steer: 1, stays: 2, end: 1 });
    assert.equal(runCampaign(['scope-migrate', root, SRC, '--keep', 'G99']).ok, false, 'an id the report does not give is refused');
    const twice = of(/menu fades/).id;
    assert.equal(runCampaign(['scope-migrate', root, SRC, '--keep', twice, '--as-steer', twice]).ok, false, 'a group named by two overrides is refused');

    const r = runCampaign(['scope-migrate', root, SRC, '--as-steer', of(/menu fades/).id]);
    assert.equal(r.ok, true, JSON.stringify(r));
    assert.equal(r.done.listSteers.length, 2, 'the wide one and the one the person chose');
    assert.deepEqual([r.done.stayed.length, r.done.ended.length], [1, 1]);
    assert.ok(live(root, 'demo-api').some((e) => /split packets/.test(e.answer)), 'the few packets keep their own');
    assert.ok(!live(root, 'demo-api').some((e) => /goodnight|shared body|menu fades/.test(e.answer)));
    assert.ok(readDecisions(wf(root, SRC)).some((e) => e.scope?.list === SRC && /menu fades/.test(e.answer)));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
