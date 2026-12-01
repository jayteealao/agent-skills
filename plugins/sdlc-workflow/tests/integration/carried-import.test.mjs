// The old carried list of a project moves into wf through the CLI: import places what names one
// open slice, with the command that runs it; status tells the person of the reds that wait; the
// person places or drops them; and decide end ends many entries in one call.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { addDecision, decisionsOf, liveDecisions } from '../../lib/decisions.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');
const index = (slug) => `---\nschema: sdlc/v1\ntype: index\nslug: ${slug}\nstatus: active\ncurrent-stage: implement\nbranch-strategy: none\n---\n`;

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-carried-cli-'));
  spawnSync('git', ['-C', root, 'init', '-q', '-b', 'main'], { encoding: 'utf8' });
  const dir = path.join(root, '.ai', 'workflows', 'defence');
  mkdirSync(dir, { recursive: true });
  mkdirSync(path.join(root, '.scratch'), { recursive: true });
  writeFileSync(path.join(dir, '00-index.md'), index('defence'));
  writeFileSync(path.join(dir, '03-slice.md'), '---\nschema: sdlc/v1\ntype: slice-index\nslug: defence\nslices:\n  - slug: keeper-depth\n    status: defined\n  - slug: old\n    status: complete\n---\n');
  writeFileSync(path.join(root, 'Cargo.toml'), '[workspace]\n');
  writeFileSync(path.join(root, '.scratch', 'carried-reds.txt'), '# carried reds\nengine::it keeper_set::depth  # owed by keeper-depth\nengine::it gate::golden  # wave boundary\n');
  const cli = (...args) => spawnSync(process.execPath, [wf, ...args], { encoding: 'utf8', timeout: 90_000 });
  return { root, dir, cli, done: () => rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) };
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
    // The slice that owes a red is told the command that runs it.
    const note = liveDecisions(decisionsOf(f.dir), {}, { kind: 'note' }).find((e) => e.kind === 'note' && e.scope?.slice === 'keeper-depth');
    assert.match(note.answer, /--run "cargo nextest run -E 'binary_id\(=engine::it\) & test\(=keeper_set::depth\)'"/);
    // Status tells the person of the red that waits for them.
    r = f.cli('status', f.root, 'defence', '--brief');
    assert.match(r.stdout, /carried reds waiting for the person: 1 in the project, owned by no slice \(engine::it gate::golden\)/);
    // A second import finds both names in wf and writes nothing more.
    assert.match(f.cli('carried', 'import', f.root).stdout, /0 carried to a slice, 0 waiting for the person, 2 already in wf/);
    r = f.cli('carried', 'list', f.root, '--names');
    assert.deepEqual(r.stdout.trim().split('\n').sort(), ['engine::it gate::golden', 'engine::it keeper_set::depth']);
    assert.match(f.cli('carried', 'place', f.root, 'engine::it gate::golden', '--to', 'defence:old', '--reason', 'x').stderr, /old is complete, so it takes no red/);
    r = f.cli('carried', 'place', f.root, 'engine::it gate::golden', '--to', 'defence:keeper-depth', '--reason', 'it moves the golden file');
    assert.equal(r.status, 0, r.stderr);
    r = f.cli('carried', 'list', f.root);
    assert.match(r.stdout, /^2 owed by a slice, 0 waiting for the person/);
    assert.doesNotMatch(f.cli('status', f.root, 'defence', '--brief').stdout, /waiting for the person/);
    r = f.cli('carried', 'drop', f.root, 'engine::it gate::golden', '--reason', 'the test was deleted');
    assert.match(r.stdout, /dropped engine::it gate::golden from defence:keeper-depth/);
    assert.equal(f.cli('carried', 'list', f.root, '--names').stdout.trim(), 'engine::it keeper_set::depth');
  } finally { f.done(); }
});

test('rule audit prints only the issues', () => {
  const f = fixture();
  try {
    addDecision(f.dir, { kind: 'steer', by: 'stage', key: 'guards', question: 'q', answer: 'A step that changes src also runs the guard set.' });
    addDecision(f.dir, { kind: 'steer', by: 'stage', key: 'fine', question: 'q', answer: 'Nothing wrong here.' });
    const r = f.cli('rule', 'audit', f.root);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^audit: 0 rule\(s\), 2 live steer\(s\) in 1 workflow\(s\): 1 issue\(s\)/);
    assert.match(r.stdout, /I1 \[plugin\] 1 entry asks that a step runs tests/);
    assert.match(r.stdout, /to end \(the id of decide end\): defence:D-\d+/);
    assert.doesNotMatch(r.stdout, /Nothing wrong here/);
    assert.match(f.cli('rule', 'audit', f.root, '--workflow', 'nope').stderr, /no workflow nope/);
  } finally { f.done(); }
});

test('decide end ends several entries of several workflows in one call, or none', () => {
  const f = fixture();
  try {
    const other = path.join(f.root, '.ai', 'workflows', 'attack');
    mkdirSync(other, { recursive: true });
    writeFileSync(path.join(other, '00-index.md'), index('attack'));
    const a1 = addDecision(f.dir, { kind: 'steer', by: 'stage', key: 'one', question: 'q', answer: 'one' }).entry.id;
    const a2 = addDecision(f.dir, { kind: 'steer', by: 'stage', key: 'two', question: 'q', answer: 'two' }).entry.id;
    const b1 = addDecision(other, { kind: 'steer', by: 'stage', key: 'three', question: 'q', answer: 'three' }).entry.id;
    let r = f.cli('decide', 'end', f.root, 'defence', `${a1},attack:D-99`, '--reason', 'old');
    assert.match(r.stderr, /attack:D-99 is not a live entry/);
    assert.equal(liveDecisions(decisionsOf(f.dir)).length, 2, 'nothing ended when one id is wrong');
    r = f.cli('decide', 'end', f.root, 'defence', `${a1},${a2},attack:${b1}`, '--reason', 'the plugin does this now');
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.stdout.split('\n').filter((l) => /^(defence|attack) /.test(l)).length, 3);
    assert.deepEqual([liveDecisions(decisionsOf(f.dir)).length, liveDecisions(decisionsOf(other)).length], [0, 0]);
  } finally { f.done(); }
});
