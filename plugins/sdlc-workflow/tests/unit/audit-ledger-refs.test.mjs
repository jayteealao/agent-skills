// tests/unit/audit-ledger-refs.test.mjs — a project audit resolves a finding only
// when the finding's lens ran: a single-lens run leaves the other lenses' findings open.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ref = (...p) => readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', ...p), 'utf8');

test('the ledger resolves a gone finding only when its lens ran', () => {
  const s = ref('_audit-ledger.md');
  const step4 = s.slice(s.indexOf('# Step 4'), s.indexOf('# Step 5'));
  assert.match(step4, /\*\*Gone\*\*[^\n]*\*\*and whose `lens` ran this run\*\*/);
  assert.match(step4, /\*\*Not checked\*\*[^\n]*leave it exactly as it is/);
  assert.match(step4, /not-checked: <n>/);
  assert.match(step4, /## Not checked this run/);
});

test('both single-lens modes say they resolve only their own lens', () => {
  for (const card of [['ship-plan', 'audit.md'], ['observability', 'audit.md']]) {
    const s = ref(...card).replace(/\s+/g, ' ');
    assert.match(s, /\*\*Single-lens mode\*\*.*It resolves only findings of its own lens/, card.join('/'));
  }
});
