// The capability map of a version pin: a packet whose driver is pinned to an older plugin version
// is asked only for the fields that version writes, and a pin far behind the installed version is
// offered a move in the how-far question.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PIN_CAPABILITIES, notAvailableLine, pinMissing, pinWrites, releasesBehind } from '../../lib/wf-shim.mjs';
import { INDEX_NAME, setFields } from '../../lib/records.mjs';
import { REPIN_BEHIND, repinOffer, run } from '../../scripts/campaign.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const INSTALLED = JSON.parse(readFileSync(path.join(PLUGIN_ROOT, 'package.json'), 'utf8')).version;

test('pinWrites: a field is written from its first version on', () => {
  assert.equal(pinWrites('10.0.0-next.53', 'fidelity-events'), true);
  assert.equal(pinWrites('10.0.0-next.51', 'fidelity-events'), false);
  assert.equal(pinWrites('9.190.0', 'decision-fidelity'), false);
  assert.equal(pinWrites('10.0.0-next.0', 'decision-fidelity'), true);
  assert.equal(pinWrites('10.0.0', 'progress-session'), true, 'a release sorts after its prereleases');
});

test('pinWrites: an unknown field or an unreadable version is never a pass', () => {
  assert.equal(pinWrites('10.0.0-next.60', 'no-such-field'), false);
  assert.equal(pinWrites(null, 'decision-fidelity'), false);
  assert.equal(pinWrites('latest', 'decision-fidelity'), false);
  assert.match(notAvailableLine('decision-fidelity', null), /not available for this pin/);
  assert.match(notAvailableLine('no-such-field', '10.0.0-next.60'), /not available for this pin.*no version writes it/);
  assert.deepEqual(pinMissing('garbage'), Object.keys(PIN_CAPABILITIES));
});

test('the capability map: every field names a readable first version and what it is', () => {
  for (const [field, cap] of Object.entries(PIN_CAPABILITIES)) {
    assert.match(cap.since, /^\d+\.\d+\.\d+/, field);
    assert.ok(cap.what, field);
  }
  // Every first version is a real release, never one after the next.
  for (const cap of Object.values(PIN_CAPABILITIES)) assert.ok(releasesBehind(INSTALLED, cap.since) === 0 || releasesBehind(INSTALLED, cap.since) <= 1, cap.since);
});

test('releasesBehind counts prereleases of one core and patches of one minor', () => {
  assert.equal(releasesBehind('10.0.0-next.55', '10.0.0-next.60'), 5);
  assert.equal(releasesBehind('10.0.0-next.60', '10.0.0-next.60'), 0);
  assert.equal(releasesBehind('10.0.0-next.61', '10.0.0-next.60'), 0, 'a newer pin is not behind');
  assert.equal(releasesBehind('9.190.1', '9.190.5'), 4);
  assert.equal(releasesBehind('9.190.0', '10.0.0-next.60'), Infinity);
  assert.equal(releasesBehind('10.0.0-next.60', '10.0.0'), Infinity);
  assert.equal(releasesBehind(null, '10.0.0'), null);
});

// ---------------------------------------------------------------- campaign next on a pinned packet

const SRC = 'brainstorm-pin';
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const wf = (root, slug) => path.join(root, '.ai', 'workflows', slug);
const PACKET = (key, order, items) => ({ key, title: key, shape: 'intake', slug: `pin-${key}`, entry: 'x', state: 'proposed', order, items, goal: `Build ${key}.`, 'acceptance-criteria': [`${key} runs.`], 'ux-impact': 'none', 'ux-impact-confirmed': true, 'try-out': 'no', 'estimated-slices': 2, ...(order > 1 ? { 'why-here': 'after the first' } : {}) });

function fixture() {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'pin-cap-')));
  git(root, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(root, '.gitignore'), '.ai/\n');
  writeFileSync(path.join(root, 'app.txt'), 'v0\n');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'init');
  const dir = wf(root, SRC);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(root, '.ai', 'ship-plan.md'), '---\npr-shape: single\n---\n');
  const board = {
    schema: 'sdlc/v1', artifact: 'brainstorm-board', slug: SRC, topic: 'pin',
    stack: { platforms: ['node'], languages: ['js'], 'user-confirmed': true },
    areas: [{ key: 'eng', name: 'Engine', side: 'solution', state: 'explored', scope: 'keep' }],
    threads: [{ key: 'main', name: 'Main', area: 'eng', state: 'live' }],
    items: ['d-one', 'd-two'].map((key) => ({ key, kind: 'decision', thread: 'main', text: `Decision ${key}.`, source: 'person', scope: 'keep', session: 1, 'decided-at': '2026-10-24T00:00:00Z' })),
    work: [PACKET('engine', 1, ['d-one']), PACKET('screen', 2, ['d-two'])],
  };
  writeFileSync(path.join(dir, 'brainstorm-board.json'), JSON.stringify(board, null, 2));
  assert.equal(run(['write', dir]).ok, true);
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}

/** Build the engine packet to its review, with a review that has no Decision Fidelity table. */
function builtWithoutTable(f, pin) {
  assert.equal(run(['open', f.root, SRC, 'engine']).ok, true);
  assert.equal(run(['land', f.root, SRC]).ok, true);
  assert.equal(run(['start', f.root, SRC, 'engine']).ok, true);
  writeFileSync(path.join(wf(f.root, 'pin-engine'), '03-slice.md'), '---\ntype: slice\n---\n');
  assert.equal(run(['built', f.root, SRC, 'engine', '--no-push']).ok, true);
  writeFileSync(path.join(wf(f.root, 'pin-engine'), '07-review.md'), '# Review\n\nNo table.\n');
  setFields(wf(f.root, 'pin-engine'), INDEX_NAME, { 'plugin-version': pin });
}

test('next: a packet pinned before Decision Fidelity rows existed is not sent back to the review', () => {
  const f = fixture();
  try {
    builtWithoutTable(f, '9.190.0');
    const st = run(['status', f.root, SRC]);
    assert.equal(st.current.step, 'fidelity', JSON.stringify(st.current));
    assert.equal(st.current.reason, undefined, 'no request to run the review again');
    assert.deepEqual(st.current.rows.map((r) => [r.key, r.verdict]), [['d-one', 'not available for this pin']]);
    assert.match(st.current.rows[0].evidence, /not available for this pin \(9\.190\.0/);
  } finally { f.done(); }
});

test('next: a packet pinned to a version that writes the rows still owes the table', () => {
  const f = fixture();
  try {
    builtWithoutTable(f, '10.0.0-next.40');
    const st = run(['status', f.root, SRC]);
    assert.equal(st.current.step, 'fidelity');
    assert.match(st.current.reason, /no ## Decision Fidelity table: run the review again/);
  } finally { f.done(); }
});

test('repinOffer: only a pin more than three releases behind the installed version is offered', () => {
  const f = fixture();
  try {
    for (const key of ['engine', 'screen']) assert.equal(run(['open', f.root, SRC, key]).ok, true);
    assert.equal(repinOffer(f.root, listOf(f.root), '10.0.0-next.60'), null, 'no pins');
    setFields(wf(f.root, 'pin-engine'), INDEX_NAME, { 'plugin-version': '10.0.0-next.50' });
    setFields(wf(f.root, 'pin-screen'), INDEX_NAME, { 'plugin-version': `10.0.0-next.${60 - REPIN_BEHIND}` });
    const offer = repinOffer(f.root, listOf(f.root), '10.0.0-next.60');
    assert.deepEqual(offer.packets.map((p) => [p.key, p.pinned, p.behind]), [['engine', '10.0.0-next.50', 10]]);
    assert.match(offer.packets[0].record, / decide add ".+" pin-engine --kind steer --by person --key plugin-version /);
    assert.match(offer.question, /--repin/);
  } finally { f.done(); }
});

test('next: the how-far question carries the repin option of a pin far behind', () => {
  const f = fixture();
  try {
    for (const key of ['engine', 'screen']) assert.equal(run(['open', f.root, SRC, key]).ok, true);
    assert.equal(run(['next', f.root, SRC]).repin, undefined);
    setFields(wf(f.root, 'pin-engine'), INDEX_NAME, { 'plugin-version': '9.190.0' });
    const ask = run(['next', f.root, SRC]);
    assert.equal(ask.action, 'ask-how-far');
    assert.deepEqual(ask.repin.packets.map((p) => p.key), ['engine']);
    assert.equal(ask.repin.installed, INSTALLED);
  } finally { f.done(); }
});

/** The packets of the list, as campaign next reads them. */
function listOf(root) {
  const board = JSON.parse(readFileSync(path.join(wf(root, SRC), 'brainstorm-board.json'), 'utf8'));
  return board.work.map((w) => ({ ...w, form: 'intake', 'packet-slug': w.slug, state: 'open' }));
}
