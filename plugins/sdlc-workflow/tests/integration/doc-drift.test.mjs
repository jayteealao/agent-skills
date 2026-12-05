import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { docDrift } from '../../lib/doc-drift.mjs';

const git = (cwd, ...a) => spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...a], { cwd, encoding: 'utf8' });

test('docs drift: a deleted path, a removed symbol and a removed flag are definite; an edited path is a mention', () => {
  const root = mkdtempSync(join(tmpdir(), 'docdrift-'));
  try {
    git(root, 'init', '-q', '-b', 'main');
    mkdirSync(join(root, 'src'));
    writeFileSync(join(root, 'src', 'old.js'), 'export function legacyLoad() {}\n');
    writeFileSync(join(root, 'src', 'cli.js'), "const flags = ['--fast', '--keep'];\n");
    writeFileSync(join(root, 'README.md'), 'See src/old.js and call legacyLoad().\nRun with --fast.\nThe cli lives in src/cli.js.\nUse --keep.\n');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'one');
    unlinkSync(join(root, 'src', 'old.js'));
    writeFileSync(join(root, 'src', 'cli.js'), "const flags = ['--keep'];\n");
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'two');
    const r = docDrift(root, { base: 'HEAD~1' });
    assert.deepEqual(r.definite.map((x) => [x.line, x.kind, x.term]).sort(), [[1, 'path', 'src/old.js'], [1, 'symbol', 'legacyLoad'], [2, 'flag', '--fast']]);
    assert.deepEqual(r.mentions.map((x) => [x.line, x.term]), [[3, 'src/cli.js']]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
