// Closing: the open workflows whose branch is merged, and the close of one.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { closeCandidates, closeWorkflow, mergedReason } from '../../../lib/closing.mjs';
import { versionsDir } from '../../../lib/design-versions.mjs';
import { frontmatterOfDoc, readDoc } from '../../../lib/records.mjs';

function project(indexes) {
  const root = mkdtempSync(join(tmpdir(), 'closing-'));
  for (const [slug, fm] of Object.entries(indexes)) {
    mkdirSync(join(root, '.ai', 'workflows', slug), { recursive: true });
    writeFileSync(join(root, '.ai', 'workflows', slug, '00-index.md'), `---\nschema: sdlc/v1\ntype: index\nslug: ${slug}\n${fm}\n---\n`);
  }
  return root;
}

/** A fake runner: gh answers the PR state of `prs`; git says the branch is in the base when `inBase`. */
const fake = ({ prs = {}, inBase = false } = {}) => {
  const calls = [];
  const run = (cmd, args) => {
    calls.push([cmd, ...args]);
    if (cmd === 'gh') return { status: 0, stdout: JSON.stringify({ state: prs[args[2]] ?? 'OPEN' }), stderr: '' };
    if (args[0] === 'merge-base') return { status: inBase ? 0 : 1, stdout: '', stderr: '' };
    return { status: 0, stdout: 'x', stderr: '' };
  };
  return { run, calls };
};

const W = (slug, fm) => ({ slug, directorySlug: slug, frontmatter: fm });

test('a merged PR asks; an open PR, a closed workflow, a declined one and a base branch do not', () => {
  const home = mkdtempSync(join(tmpdir(), 'closing-home-'));
  const saved = process.env.SDLC_HOME;
  process.env.SDLC_HOME = home;
  try {
    const { run, calls } = fake({ prs: { 1: 'MERGED', 2: 'OPEN' } });
    const ws = [
      W('a', { status: 'active', branch: 'feat/a', 'base-branch': 'main', 'pr-number': 1 }),
      W('b', { status: 'active', branch: 'feat/b', 'base-branch': 'main', 'pr-number': 2 }),
      W('c', { status: 'closed', branch: 'feat/c', 'base-branch': 'main', 'pr-number': 1 }),
      W('d', { status: 'active', branch: 'feat/d', 'base-branch': 'main', 'pr-number': 1, 'close-declined-at': '2026-10-25T00:00:00Z' }),
      W('e', { status: 'active', branch: 'main', 'base-branch': 'main', 'pr-number': 1 }),
    ];
    assert.deepEqual(closeCandidates('/r', ws, { run }), [{ slug: 'a', reason: 'PR 1 is merged' }]);
    const before = calls.length;
    closeCandidates('/r', ws, { run });
    assert.equal(calls.filter((c) => c[0] === 'gh').length, 2, 'the cached answers are not asked again');
    assert.ok(calls.length - before < 4);
  } finally {
    if (saved === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = saved;
    rmSync(home, { recursive: true, force: true });
  }
});

test('with no PR, a branch in the base counts only once implement is complete', () => {
  const fm = { status: 'active', branch: 'feat/a', 'base-branch': 'main', progress: { implement: 'in-progress' } };
  assert.equal(mergedReason('/r', fm, { run: fake({ inBase: true }).run }), null, 'a new branch is in the base too');
  assert.match(mergedReason('/r', { ...fm, progress: { implement: 'complete' } }, { run: fake({ inBase: true }).run }), /feat\/a is in origin\/main/);
  assert.equal(mergedReason('/r', { ...fm, progress: { implement: 'complete' } }, { run: fake({ inBase: false }).run }), null);
});

test('with no remote, a branch merged into the local base counts', () => {
  const fm = { status: 'active', branch: 'feat/a', 'base-branch': 'main', progress: { implement: 'complete' } };
  const { run } = fake({ inBase: true });
  const noRemote = (cmd, args, opts) => (args.includes('refs/remotes/origin/main') ? { status: 1, stdout: '', stderr: '' } : run(cmd, args, opts));
  assert.match(mergedReason('/r', fm, { run: noRemote }), /feat\/a is in main$/);
});

test('close writes the close record and the index fields; decline only records the no', () => {
  const root = project({
    a: 'status: active\ncurrent-stage: review\nbranch: feat/a\npr-url: https://x/pull/1\nprogress:\n  intake: complete\n  review: in-progress\nworkflow-files: [01-intake.md]',
    b: 'status: active',
  });
  try {
    assert.equal(closeWorkflow(root, 'a').closed, true);
    const index = frontmatterOfDoc(join(root, '.ai', 'workflows', 'a'), '00-index.md');
    assert.deepEqual([index.status, index['close-reason'], index['workflow-files']], ['closed', 'merged', ['01-intake.md', '99-close.md']]);
    const rec = readDoc(join(root, '.ai', 'workflows', 'a'), '99-close.md');
    assert.deepEqual([rec.frontmatter.type, rec.frontmatter['stages-completed'], rec.frontmatter['stages-incomplete']], ['close-record', ['intake'], ['review']]);
    assert.match(closeWorkflow(root, 'a').reason, /already closed/);
    assert.equal(closeWorkflow(root, 'b', { decline: true }).declined, true);
    assert.ok(frontmatterOfDoc(join(root, '.ai', 'workflows', 'b'), '00-index.md')['close-declined-at']);
    assert.equal(closeWorkflow(root, 'zzz').ok, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('offline: a stale PR answer makes no gh call and is reported as stale', () => {
  const calls = [];
  const run = (cmd, args) => { calls.push(cmd); return { status: 0, stdout: '{"state":"MERGED"}' }; };
  const ws = [{ directorySlug: 'b', frontmatter: { status: 'active', branch: 'feat/b', 'base-branch': 'main', 'pr-number': 7 } }];
  const stale = [];
  assert.deepEqual(closeCandidates('/offline-root', ws, { run, offline: true, stale }), []);
  assert.deepEqual(calls, []);
  assert.deepEqual(stale, ['/offline-root::b']);
});

test('a failed PR check is cached for the time to live: an offline dispatch does not report it stale again', () => {
  const home = mkdtempSync(join(tmpdir(), 'closing-home-'));
  const saved = process.env.SDLC_HOME;
  process.env.SDLC_HOME = home;
  try {
    let gh = 0;
    const run = (cmd) => { if (cmd === 'gh') gh += 1; return { status: 1, stdout: '', stderr: 'gh: not logged in' }; };
    const ws = [W('a', { status: 'active', branch: 'feat/a', 'base-branch': 'main', 'pr-number': 3 })];
    const now = Date.parse('2026-11-10T10:00:00Z');
    assert.deepEqual(closeCandidates('/r', ws, { run, now }), []);
    assert.equal(gh, 1);
    const stale = [];
    assert.deepEqual(closeCandidates('/r', ws, { run, now: now + 60_000, offline: true, stale }), []);
    assert.deepEqual(stale, [], 'a fresh failed answer starts no background check');
    assert.deepEqual(closeCandidates('/r', ws, { run, now: now + 60_000 }), []);
    assert.equal(gh, 1, 'gh is not asked again inside the time to live');
    closeCandidates('/r', ws, { run, now: now + 16 * 60_000 });
    assert.equal(gh, 2, 'after the time to live the check runs again');
  } finally {
    if (saved === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = saved;
    rmSync(home, { recursive: true, force: true });
  }
});

test('a list closes only after its packets: an open packet refuses the close, done and dropped ones do not', () => {
  const root = project({ list: 'status: active\nbranch: b\nbase-branch: main' });
  try {
    const work = join(root, '.ai', 'workflows', 'list', 'work');
    mkdirSync(work, { recursive: true });
    const packet = (key, state) => writeFileSync(join(work, `${key}.md`), `---\ntype: packet\nkey: ${key}\npacket-slug: list-${key}\nstate: ${state}\norder: 1\n---\n`);
    packet('p1', 'done');
    packet('p2', 'open');
    const r = closeWorkflow(root, 'list', { reason: 'merged' });
    assert.equal(r.ok, false);
    assert.deepEqual(r.openPackets, ['p2']);
    assert.equal(r.fix.who, 'person');
    assert.equal(frontmatterOfDoc(join(root, '.ai', 'workflows', 'list'), '00-index.md').status, 'active');
    packet('p2', 'dropped');
    assert.equal(closeWorkflow(root, 'list', { reason: 'merged' }).closed, true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('every close keeps the design draft rounds: a close by hand moves them to the history, as a merged close does', () => {
  const home = mkdtempSync(join(tmpdir(), 'closing-home-'));
  const saved = process.env.SDLC_HOME;
  process.env.SDLC_HOME = home;
  const root = project({
    cancelled: 'status: closed\nclose-reason: cancelled\nclosed-at: 2026-12-01T00:00:00Z',
    merged: 'status: active\nbranch: feat/m\nbase-branch: main',
  });
  const rounds = (slug) => join(versionsDir(root, slug), 'rounds');
  const draw = (slug) => {
    for (const id of ['v1-r1', 'v1-r2']) {
      mkdirSync(join(rounds(slug), id, 'screens'), { recursive: true });
      writeFileSync(join(rounds(slug), id, 'screens', 'basket.html'), `<p>${id}</p>`);
    }
  };
  const kept = (slug) => readdirSync(join(root, '.ai', 'workflows', slug, 'history', 'design-rounds')).sort();
  try {
    // The close by hand wrote 99-close.md and the index fields; the op then moves the rounds only.
    draw('cancelled');
    writeFileSync(join(root, '.ai', 'workflows', 'cancelled', '99-close.md'), '---\ntype: close-record\nclose-reason: cancelled\n---\nby hand\n');
    const r = closeWorkflow(root, 'cancelled');
    assert.deepEqual([r.ok, r.closed], [true, false]);
    assert.ok(r.rounds, 'the op says where the rounds went');
    assert.deepEqual(kept('cancelled'), ['v1-r1', 'v1-r2']);
    assert.equal(existsSync(rounds('cancelled')), false);
    assert.equal(readDoc(join(root, '.ai', 'workflows', 'cancelled'), '99-close.md').frontmatter['close-reason'], 'cancelled', 'the close record by hand stays');
    assert.equal(frontmatterOfDoc(join(root, '.ai', 'workflows', 'cancelled'), '00-index.md')['close-reason'], 'cancelled');
    assert.equal(closeWorkflow(root, 'cancelled').rounds, undefined, 'a second run has no rounds left to move');

    draw('merged');
    assert.equal(closeWorkflow(root, 'merged').closed, true);
    assert.deepEqual(kept('merged'), ['v1-r1', 'v1-r2']);
  } finally {
    if (saved === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = saved;
    rmSync(home, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});
