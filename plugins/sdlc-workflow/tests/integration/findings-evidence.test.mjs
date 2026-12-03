// The resolve-sweep of `wf.mjs findings add` on a real git repo: an open finding that a re-run does
// not find again resolves only when git shows that its lines changed, or when its scout cleared it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { readLedger } from '../../lib/findings.mjs';
import { touchedSince } from '../../lib/findings-evidence.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const lines = (n, at = {}) => Array.from({ length: n }, (_, i) => at[i + 1] ?? `line ${i + 1}`).join('\n') + '\n';

const commitAt = (root, iso, msg) => {
  git(root, 'add', '-A');
  execFileSync('git', ['commit', '-q', '-m', msg], { cwd: root, env: { ...process.env, GIT_AUTHOR_DATE: iso, GIT_COMMITTER_DATE: iso } });
};

function repo() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-evidence-'));
  git(root, 'init', '-q', '-b', 'main');
  for (const [k, v] of [['user.name', 't'], ['user.email', 't@example.com'], ['commit.gpgsign', 'false']]) git(root, 'config', k, v);
  writeFileSync(path.join(root, '.gitignore'), '.ai/\n');
  writeFileSync(path.join(root, 'a.js'), lines(60));
  writeFileSync(path.join(root, 'b.js'), lines(60));
  commitAt(root, '2026-01-01T00:00:00Z', 'init');
  return root;
}

test('touchedSince: a change since last-seen-at near the line, or a removed file, touches the entry', () => {
  const root = repo();
  try {
    writeFileSync(path.join(root, 'a.js'), lines(60, { 20: 'changed' }));
    commitAt(root, '2026-02-01T00:00:00Z', 'change a');
    const touched = touchedSince(root);
    const seen = '2026-01-15T00:00:00Z';
    assert.equal(touched({ file: 'a.js', line: '21', 'last-seen-at': seen }), true);
    assert.equal(touched({ file: 'a.js', line: '40', 'last-seen-at': seen }), false);
    assert.equal(touched({ file: 'b.js', line: '20', 'last-seen-at': seen }), false);
    assert.equal(touched({ file: 'a.js', line: '21', 'last-seen-at': '2026-03-01T00:00:00Z' }), false, 'the change came before the run saw it');
    rmSync(path.join(root, 'b.js'));
    commitAt(root, '2026-02-02T00:00:00Z', 'remove b');
    assert.equal(touchedSince(root)({ file: 'b.js', line: '5', 'last-seen-at': seen }), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('findings add: a finding not found again stays open unless its lines changed or its scout cleared it', () => {
  const root = repo();
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  const cli = (...a) => spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'findings', ...a], { cwd: root, encoding: 'utf8' });
  const found = path.join(root, 'found.json');
  const f = (file, line, issue) => ({ dimension: 'correctness', severity: 'HIGH', file, line, issue });
  try {
    writeFileSync(found, JSON.stringify({ dimensions: ['correctness'], findings: [f('a.js', '20', 'The total skips the last row.'), f('b.js', '30', 'The cache never expires.'), f('b.js', '50', 'The retry has no limit.')] }));
    assert.equal(cli('add', root, 'demo', found).status, 0);
    // A fix commit changes the lines of the first finding, after the run saw it.
    writeFileSync(path.join(root, 'a.js'), lines(60, { 20: 'fixed' }));
    commitAt(root, new Date(Date.now() + 5000).toISOString(), 'fix the total');
    writeFileSync(found, JSON.stringify({ dimensions: ['correctness'], findings: [], cleared: [{ id: 'COR-3', reason: 'the retry stops at 3 (b.js:50)' }] }));
    const r = cli('add', root, 'demo', found, '--json');
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.deepEqual([out.resolved.sort(), out.unconfirmed], [['COR-1', 'COR-3'], ['COR-2']]);
    const byId = Object.fromEntries(readLedger(dir).findings.map((e) => [e.id, e]));
    assert.equal(byId['COR-2'].status, 'open');
    assert.ok(byId['COR-2']['unconfirmed-at']);
    assert.match(byId['COR-3'].reason, /^cleared: the retry stops at 3/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
