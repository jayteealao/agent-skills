// The short base of an interactive stage: off unless SDLC_SHORT_BASE is 1. On, the dispatch names
// only _records.md for implement, verify and review, and the brief of the stage carries the rules
// of the contracts that it leaves out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { buildBrief, shortBaseText } from '../../lib/brief.mjs';
import { contractsFor, contractsLine, shortBaseOn } from '../../lib/contracts.mjs';
import { INDEX_NAME, writeDoc } from '../../lib/records.mjs';

test('the short base tells a driven stage to hold its question, and names each rule file by its absolute path', () => {
  const text = shortBaseText('/p/skills/wf/reference');
  assert.match(text, /when a driver runs you, hold an open question/);
  assert.match(text, /\/p\/skills\/wf\/reference\/yolo\/_questions\.md/);
  assert.match(text, /otherwise ask it with the host question tool/);
  assert.match(text, /\/p\/skills\/wf\/reference\/_records\.md/);
});

test('the short base is off by default, and on only with SDLC_SHORT_BASE=1', () => {
  assert.equal(shortBaseOn({}), false);
  assert.equal(shortBaseOn({ SDLC_SHORT_BASE: '0' }), false);
  assert.equal(shortBaseOn({ SDLC_SHORT_BASE: '1' }), true);
});

test('on the short base an implement names only _records.md, and a plan keeps its contracts', () => {
  const full = contractsFor({ key: 'implement', references: ['reference/implement.md'], host: 'claude' });
  assert.ok(full.length > 1);
  const short = contractsFor({ key: 'implement', references: ['reference/implement.md'], host: 'claude', shortBase: true });
  assert.deepEqual(short.map((c) => c.file), ['_records.md']);
  assert.match(contractsLine(short), /short base/);
  assert.doesNotMatch(contractsLine(full), /short base/);
  const plan = contractsFor({ key: 'plan', references: ['reference/plan.md'], host: 'claude', shortBase: true });
  assert.deepEqual(plan.map((c) => c.file), contractsFor({ key: 'plan', references: ['reference/plan.md'], host: 'claude' }).map((c) => c.file));
});

test('the brief of a stage on the short base carries the section of the left-out rules', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-short-base-'));
  try {
    const ref = path.join(root, 'reference');
    const dir = path.join(root, '.ai', 'workflows', 'demo');
    mkdirSync(ref, { recursive: true });
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(ref, 'implement.md'), '# Implement\n\n## Card\n\n- Build the slice.\n');
    writeFileSync(path.join(ref, 'plan.md'), '# Plan\n\n## Card\n\n- Plan the slice.\n');
    writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug: 'demo', status: 'active' } });
    const brief = (stage, shortBase) => buildBrief({ projectRoot: root, referenceRoot: ref, slug: 'demo', stage, shortBase }).text;
    assert.match(brief('implement', true), /^## Short base$/m);
    assert.doesNotMatch(brief('implement', false), /^## Short base$/m);
    assert.doesNotMatch(brief('plan', true), /^## Short base$/m);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
