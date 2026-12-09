// The red tests that an implement sends forward to its verify: the verify of the slice cannot pass
// while no suite ran at its code, and the brief of the verify lists them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { deferredToVerifyLines, forwardedTests, verifyGate } from '../../lib/stage-gates.mjs';
import { writeDoc } from '../../lib/records.mjs';

test('a verify that names forwarded red tests and no suite run at its code does not pass', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'fwd-reds-'));
  try {
    const dir = path.join(root, '.ai', 'workflows', 'demo');
    mkdirSync(dir, { recursive: true });
    writeDoc(dir, '05-implement-goals.md', { frontmatter: { schema: 'sdlc/v1', type: 'implement', slug: 'demo', 'slice-slug': 'goals', status: 'complete', 'red-tests': [
      { test: 'engine::goals::reach_scales', outcome: 'deferred', 'fixed-by': 'verify', class: 'own bug', reason: 'rounds ran out' },
      { test: 'engine::old::other', outcome: 'deferred', 'fixed-by': 'slice-later' },
    ] } });
    writeDoc(dir, '06-verify-goals.md', { frontmatter: { schema: 'sdlc/v1', type: 'verify', slug: 'demo', 'slice-slug': 'goals', result: 'pass' } });
    assert.deepEqual(forwardedTests(dir, 'goals'), ['engine::goals::reach_scales']);
    assert.match(deferredToVerifyLines(dir, 'goals')[0], /reach_scales \(own bug\) — rounds ran out/);
    const g = verifyGate(dir, 'goals', { checkout: root, projectRoot: root });
    assert.ok(g.blocking.some((b) => /sent 1 red test\(s\) to this verify \(engine::goals::reach_scales\), and no suite ran at this code/.test(b)), g.blocking.join('\n'));
    const without = verifyGate(dir, 'goals', { checkout: root });
    assert.ok(!without.blocking.some((b) => /sent 1 red test/.test(b)), 'with no project root the rule is not checked');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a long reason of a forwarded red is cut with the marker and the read of the whole', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'fwd-reds-'));
  try {
    const dir = path.join(root, '.ai', 'workflows', 'demo');
    mkdirSync(dir, { recursive: true });
    const reason = 'the fix rounds ran out on this test '.repeat(20).trim();
    writeDoc(dir, '05-implement-goals.md', { frontmatter: { schema: 'sdlc/v1', type: 'implement', slug: 'demo', 'slice-slug': 'goals', status: 'complete', 'red-tests': [
      { test: 'engine::goals::reach_scales', outcome: 'deferred', 'fixed-by': 'verify', class: 'own bug', reason },
    ] } });
    const line = deferredToVerifyLines(dir, 'goals')[0];
    assert.ok(line.endsWith(`[cut at 300 of ${reason.length} characters: record get demo 05-implement-goals --field red-tests]`), line);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
