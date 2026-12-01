// The old carried list of a project moves into wf through the CLI: import places what names one
// open slice, list names every carried red for a launcher, and the person places or drops the rest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-carried-cli-'));
  spawnSync('git', ['-C', root, 'init', '-q', '-b', 'main'], { encoding: 'utf8' });
  const dir = path.join(root, '.ai', 'workflows', 'defence');
  mkdirSync(dir, { recursive: true });
  mkdirSync(path.join(root, '.scratch'), { recursive: true });
  const doc = (name, fm) => writeFileSync(path.join(dir, name), `---\n${fm}\n---\n`);
  doc('00-index.md', 'schema: sdlc/v1\ntype: index\nslug: defence\nstatus: active\ncurrent-stage: implement\nbranch-strategy: none');
  doc('03-slice.md', 'schema: sdlc/v1\ntype: slice-index\nslug: defence\nslices:\n  - slug: keeper-depth\n    status: defined\n  - slug: old\n    status: complete');
  writeFileSync(path.join(root, '.scratch', 'carried-reds.txt'), '# carried reds\nengine::it keeper_set::depth  # owed by keeper-depth\nengine::it gate::golden  # wave boundary\n');
  const cli = (...args) => spawnSync(process.execPath, [wf, ...args], { encoding: 'utf8', timeout: 90_000 });
  return { root, cli, done: () => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
}

test('carried import, list, place and drop', () => {
  const f = fixture();
  try {
    let r = f.cli('carried', 'import', f.root, '--check');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^would import from .*carried-reds\.txt: 1 carried to a slice, 1 waiting for the person, 0 already in wf/);
    r = f.cli('carried', 'list', f.root, '--names');
    assert.equal(r.stdout.trim(), '', 'a check writes nothing');
    r = f.cli('carried', 'import', f.root);
    assert.match(r.stdout, /- engine::it keeper_set::depth → defence:keeper-depth/);
    assert.match(r.stdout, /next: the person places or drops each unplaced red/);
    // A second import finds both names in wf and writes nothing more.
    assert.match(f.cli('carried', 'import', f.root).stdout, /0 carried to a slice, 0 waiting for the person, 2 already in wf/);
    r = f.cli('carried', 'list', f.root, '--names');
    assert.deepEqual(r.stdout.trim().split('\n').sort(), ['engine::it gate::golden', 'engine::it keeper_set::depth']);
    assert.match(f.cli('carried', 'place', f.root, 'engine::it gate::golden', '--to', 'defence:old', '--reason', 'x').stderr, /old is complete, so it takes no red/);
    r = f.cli('carried', 'place', f.root, 'engine::it gate::golden', '--to', 'defence:keeper-depth', '--reason', 'it moves the golden file');
    assert.equal(r.status, 0, r.stderr);
    r = f.cli('carried', 'list', f.root);
    assert.match(r.stdout, /^2 owed by a slice, 0 waiting for the person/);
    r = f.cli('carried', 'drop', f.root, 'engine::it gate::golden', '--reason', 'the test was deleted');
    assert.match(r.stdout, /dropped engine::it gate::golden from defence:keeper-depth/);
    assert.equal(f.cli('carried', 'list', f.root, '--names').stdout.trim(), 'engine::it keeper_set::depth');
  } finally { f.done(); }
});

test('rule audit prints the flags and the steers by workflow', () => {
  const f = fixture();
  try {
    const r = f.cli('rule', 'audit', f.root);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^audit: 0 rule\(s\), 0 live steer\(s\) in 1 workflow\(s\), 0 flag\(s\)/);
    assert.match(f.cli('rule', 'audit', f.root, '--workflow', 'nope').stderr, /no workflow nope/);
  } finally { f.done(); }
});
