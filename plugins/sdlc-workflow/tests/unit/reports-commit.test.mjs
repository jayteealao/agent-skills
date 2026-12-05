// A built report names its commit: with no --commit, a commit named in a note is taken only when
// git holds it and HEAD contains it; otherwise the commit must be named.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { addReport, builtReport, commitInNote, commitInRepo, commitOnHead, decideReport, groups, readAll } from '../../lib/reports.mjs';

const home = () => mkdtempSync(path.join(tmpdir(), 'sdlc-reports-commit-'));
const yes = () => true;

test('with no commit, the commit that the decision note names is taken, and the entry says so', () => {
  const h = home();
  try {
    const r = addReport({ kind: 'bug', title: 'the watch prints a stale slice name', body: 'it shows the one before' }, { home: h });
    decideReport(r.report.id, 'build', { home: h, note: 'fixed in 1a2b3c4d5e on master' });
    const e = builtReport(r.report.id, { home: h, commitExists: yes, onHead: yes });
    assert.equal(e.commit, '1a2b3c4d5e');
    assert.equal(e.commitFrom, 'note');
    assert.equal(groups(readAll(h))[0].state, 'built');
    // A commit that is named wins over the note, and the entry carries no source.
    const named = builtReport(r.report.id, { home: h, commit: 'abcdef12', commitExists: yes, onHead: yes });
    assert.equal(named.commit, 'abcdef12');
    assert.equal(named.commitFrom, undefined);
  } finally { rmSync(h, { recursive: true, force: true }); }
});

test('a sha in the note that git does not hold, or that HEAD does not contain, is not taken', () => {
  const h = home();
  try {
    const r = addReport({ kind: 'bug', title: 'step done names a flag that the code rejects', body: 'x' }, { home: h });
    decideReport(r.report.id, 'build', { home: h, note: 'see deadbeef0 and 7777777' });
    assert.throws(() => builtReport(r.report.id, { home: h, commitExists: () => false, onHead: yes }), /--commit <sha> is required/);
    assert.throws(() => builtReport(r.report.id, { home: h, commitExists: yes, onHead: () => false }), /--commit <sha> is required/);
    // The first word that passes both checks is the one taken.
    const e = builtReport(r.report.id, { home: h, commitExists: yes, onHead: (s) => s === '7777777' });
    assert.equal(e.commit, '7777777');
  } finally { rmSync(h, { recursive: true, force: true }); }
});

test('with no commit and no note that names one, the commit is asked for; an undecided report stays refused', () => {
  const h = home();
  try {
    const r = addReport({ kind: 'docs', title: 'campaign.md tells the slice step to read a moved file', body: 'x' }, { home: h });
    assert.throws(() => builtReport(r.report.id, { home: h, commitExists: yes, onHead: yes }), /only a report that the person decided to build/);
    decideReport(r.report.id, 'build', { home: h, note: 'next release' });
    assert.throws(() => builtReport(r.report.id, { home: h, commitExists: yes, onHead: yes }), /--commit <sha> is required/);
    // The note of the build itself may name the commit.
    assert.equal(builtReport(r.report.id, { home: h, note: 'built by c0ffee12', commitExists: yes, onHead: yes }).commit, 'c0ffee12');
  } finally { rmSync(h, { recursive: true, force: true }); }
});

test('the git checks: a commit on HEAD passes, a commit on another branch is held but not on HEAD', (t) => {
  const repo = mkdtempSync(path.join(tmpdir(), 'sdlc-reports-git-'));
  const git = (...args) => spawnSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args], { encoding: 'utf8', windowsHide: true });
  try {
    if (git('init', '-q', '-b', 'main').status !== 0) { t.skip('git is not available'); return; }
    writeFileSync(path.join(repo, 'a.txt'), 'a\n');
    git('add', 'a.txt');
    git('commit', '-q', '-m', 'one');
    const first = git('rev-parse', 'HEAD').stdout.trim();
    git('checkout', '-q', '-b', 'side');
    writeFileSync(path.join(repo, 'b.txt'), 'b\n');
    git('add', 'b.txt');
    git('commit', '-q', '-m', 'side');
    const side = git('rev-parse', 'HEAD').stdout.trim();
    git('checkout', '-q', 'main');
    assert.equal(commitInRepo(first, repo), true);
    assert.equal(commitOnHead(first, repo), true);
    assert.equal(commitInRepo(side, repo), true);
    assert.equal(commitOnHead(side, repo), false, 'a commit of another branch is not built into HEAD');
    const checks = { commitExists: (s) => commitInRepo(s, repo), onHead: (s) => commitOnHead(s, repo) };
    assert.equal(commitInNote(`side ${side.slice(0, 10)}, main ${first.slice(0, 10)}`, checks), first.slice(0, 10));
    assert.equal(commitInNote(`only ${side}`, checks), null);
    assert.equal(commitInNote('', checks), null);
  } finally { rmSync(repo, { recursive: true, force: true }); }
});
