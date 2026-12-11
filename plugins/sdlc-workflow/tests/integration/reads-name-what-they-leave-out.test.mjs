// A read that gives part of the picture says what it leaves out: a read of the intake names the
// steers and the held questions that bind the work, decide list names the questions held for the
// person, and decide answered of a held key says that it waits for the person.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { addDecision } from '../../lib/decisions.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const wf = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'scripts', 'wf.mjs');

test('the intake read, decide list and decide answered name the steers and the held questions', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-reads-gaps-'));
  try {
    spawnSync('git', ['-C', root, 'init', '-q', '-b', 'main'], { encoding: 'utf8' });
    const dir = path.join(root, '.ai', 'workflows', 'corners');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: corners\nstatus: active\ncurrent-stage: intake\nbranch-strategy: none\nopen-questions:\n  - key: first-corner\n    question: Which corner comes first?\n    stage: slice\n---\n');
    writeFileSync(path.join(dir, '01-intake.md'), '---\nschema: sdlc/v1\ntype: intake\nslug: corners\n---\n# Intake\n\nCorners.\n');
    addDecision(dir, { kind: 'steer', by: 'person', key: 'near-post', question: 'q', answer: 'Near-post runs are planned.' });
    const cli = (...a) => spawnSync(process.execPath, [wf, ...a], { encoding: 'utf8', timeout: 60_000 });
    let r = cli('record', 'get', root, 'corners', '01-intake');
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^---/, 'the record itself is unchanged on stdout');
    assert.match(r.stderr, /what binds corners beyond this record: 1 live steer\(s\) of corners .*; 1 question\(s\) held for the person/);
    r = cli('decide', 'list', root, 'corners');
    assert.match(r.stdout, /^HELD \[first-corner\] Which corner comes first\? \(held for the person; stage=slice; decide wait --key first-corner\)/m, 'the list shows the held question');
    r = cli('decide', 'answered', root, 'corners', '--key', 'first-corner');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /first-corner: held for the person, not answered yet: Which corner comes first\?\. Wait for the answer with decide wait --key first-corner/);
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
});
