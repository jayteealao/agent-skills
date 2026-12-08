// A plan of a slice warns when it has more steps than the size label of the slice says, and when
// its code files spread over many folders: warnings, never refusals.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { WIDE_REACH, planSizeWarnings } from '../../lib/record-put.mjs';
import { writeDoc } from '../../lib/records.mjs';

function folder(estimated) {
  const root = mkdtempSync(path.join(tmpdir(), 'plan-size-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(path.join(dir, '.draft'), { recursive: true });
  writeDoc(dir, '03-slice.md', { frontmatter: { schema: 'sdlc/v1', type: 'slice-index', slug: 'demo', slices: [{ slug: 'goals', status: 'defined', 'estimated-steps': estimated }] } });
  return { root, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}

const plan = (steps, files) => `---\nschema: sdlc/v1\ntype: plan\nslug: demo\nslice-slug: goals\n---\n# Plan\n\n## Likely Files / Areas to Touch\n\n${files.map((f) => `- \`${f}\`: changed`).join('\n')}\n\n## Step-by-Step Plan\n\n${Array.from({ length: steps }, (_, i) => `${i + 1}. Step ${i + 1}`).join('\n')}\n`;

test('a plan with more steps than the label of its slice warns, and names the estimate to set', () => {
  const f = folder(4);
  try {
    const draft = path.join(f.dir, '.draft', '04-plan-goals.md');
    writeFileSync(draft, plan(12, ['src/a.rs']));
    const w = planSizeWarnings(draft, f.dir);
    assert.equal(w.length, 1, w.join('\n'));
    assert.match(w[0], /the plan has 12 steps \(size l\), more than the size s that the slice was cut at: record stage-done plan sets its estimate to 12/);
    writeFileSync(draft, plan(4, ['src/a.rs']));
    assert.deepEqual(planSizeWarnings(draft, f.dir), [], 'a plan in its label: no warning');
  } finally { f.done(); }
});

test('code files over many folders warn about the reach; tests and docs do not count', () => {
  const f = folder(26);
  try {
    const draft = path.join(f.dir, '.draft', '04-plan-goals.md');
    const wide = Array.from({ length: WIDE_REACH.files }, (_, i) => `crates/engine/src/area${i % WIDE_REACH.areas}/f${i}.rs`);
    writeFileSync(draft, plan(20, wide));
    assert.match(planSizeWarnings(draft, f.dir).join('\n'), new RegExp(`the steps change ${WIDE_REACH.files} code files in ${WIDE_REACH.areas} folders`));
    const narrow = [...wide.slice(0, 5), ...Array.from({ length: 20 }, (_, i) => `crates/engine/tests/t${i}.rs`), 'docs/a.md'];
    writeFileSync(draft, plan(20, narrow));
    assert.deepEqual(planSizeWarnings(draft, f.dir), []);
  } finally { f.done(); }
});
