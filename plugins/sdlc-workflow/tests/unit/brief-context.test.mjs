// The ## Context part of a brief (lib/brief.mjs): the row of the source mode of the workflow and
// the procedure files of the Requires table that apply to the run, so no agent reads them again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { buildBrief, sourceModeLines } from '../../lib/brief.mjs';
import { INDEX_NAME, writeDoc } from '../../lib/records.mjs';

const MODES = [
  '# Source modes', '',
  '| `workflow-type` | Lead record | Acceptance source | Record names | implement | verify | review |',
  '|---|---|---|---|---|---|---|',
  '| `feature`, or unset (standard) | `01-intake.md` | `03-slice-<slice>.md` | Suffixed | Build the slice. | Check the slice. | Review. |',
  '| `fix`, `hotfix`: change mode | `01-<mode>.md` | `01-<mode>.md` | Not suffixed | Build as standard. | Check as standard. | Review slug-wide. |',
  '| `task` | `01-task.md` | `01-task.md` | Own records | STOP. Route: `/wf intake task <slug>`. | STOP. | STOP. |',
  '',
].join('\n');

function fixture(type) {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-brief-context-'));
  const ref = path.join(root, 'reference');
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(path.join(ref, 'verify'), { recursive: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(ref, '_source-modes.md'), MODES);
  writeFileSync(path.join(ref, 'verify', '_artifact.md'), '# Artifact\n');
  writeFileSync(path.join(ref, 'verify', '_fix.md'), '# Fix\n');
  writeFileSync(path.join(ref, 'verify.md'), [
    '# Verify', '', '## Card', '', '- Check each criterion.', '', '## Requires', '',
    '| Input | Kind | When | Sections |', '|---|---|---|---|',
    '| `verify/_artifact.md` | procedure | always | |',
    '| `verify/_fix.md` | procedure | mode:fix | |',
    '| `06-verify-<slice>.md` | writes | | |', '',
  ].join('\n'));
  writeDoc(dir, INDEX_NAME, { frontmatter: { schema: 'sdlc/v1', type: 'index', slug: 'demo', status: 'active', ...(type ? { 'workflow-type': type } : {}) } });
  return { root, ref, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('the source mode of a workflow type gives its lead record, its records and the action of the stage', () => {
  const f = fixture();
  try {
    const fix = sourceModeLines(f.ref, 'hotfix', 'verify');
    assert.equal(fix[0], '- Source mode: `fix`, `hotfix`: change mode');
    assert.ok(fix.includes('- verify: Check as standard.'));
    assert.equal(sourceModeLines(f.ref, null, 'implement').at(-1), '- implement: Build the slice.', 'an unset type is the standard mode');
    assert.equal(sourceModeLines(f.ref, 'task', 'handoff').length, 4, 'a stage with no column of its own gets the shared columns');
    assert.equal(sourceModeLines(f.ref, 'nope', 'verify'), null);
  } finally { f.done(); }
});

test('the brief prints the context: the source mode and the procedures that apply to the run', () => {
  const f = fixture('task');
  try {
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'verify' });
    assert.match(b.parts.context, /- verify: STOP\./);
    assert.match(b.parts.context, /verify\/_artifact\.md \(always\)/);
    assert.doesNotMatch(b.parts.context, /_fix\.md/, 'a mode row that does not apply is not listed');
    assert.ok(b.text.indexOf('## Context') > b.text.indexOf('## Card'));
  } finally { f.done(); }
});
