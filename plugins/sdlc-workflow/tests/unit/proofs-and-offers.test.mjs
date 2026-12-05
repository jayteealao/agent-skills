// A changed default ships with its proof (docs/proofs.md, checked by lint:drift), and a key, sub-key
// or mode marked experimental is left out of what the router and the briefs offer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { PROOF_SETTINGS, lintProofs } from '../../scripts/lint-drift.mjs';
import { context, keyTables, offered, readmeBlock, reservedBlock } from '../../scripts/generate.mjs';
import { loadRegistry } from '../../lib/registry.mjs';

function withProofs(text, fn) {
  const root = mkdtempSync(path.join(tmpdir(), 'proofs-'));
  try {
    if (text !== null) { mkdirSync(path.join(root, 'docs')); writeFileSync(path.join(root, 'docs', 'proofs.md'), text); }
    return fn(root);
  } finally { rmSync(root, { recursive: true, force: true }); }
}

const HEAD = '| Setting | Before | After | Proof | Status |\n|---|---|---|---|---|\n';

test('lintProofs: the committed proofs page has a row with a proof for each changed default', () => {
  assert.deepEqual(lintProofs(), []);
  assert.ok(PROOF_SETTINGS.length > 0);
});

test('lintProofs: a missing page, a missing row and a row with no proof are findings', () => {
  withProofs(null, (root) => assert.match(lintProofs(root, ['a.b'])[0].message, /is missing/));
  withProofs(`${HEAD}| \`a.b\` | x | y | scenario one | pending |\n`, (root) => {
    assert.deepEqual(lintProofs(root, ['a.b']), []);
    assert.match(lintProofs(root, ['a.b', 'c.d'])[0].message, /no row for `c\.d`/);
  });
  withProofs(`${HEAD}| \`a.b\` | x | y | — | pending |\n`, (root) => {
    const [f] = lintProofs(root, ['a.b']);
    assert.match(f.message, /names no proof/);
    assert.equal(f.line, 3);
  });
  withProofs('', (root) => assert.deepEqual(lintProofs(root, []), []));
});

test('generate: an experimental key, sub-key or mode is not offered, and stays reserved', () => {
  const reg = loadRegistry();
  const intake = reg.keys.find((k) => k.name === 'intake');
  const mode = intake.modes.find((m) => m.kind === 'entry');
  const withSub = reg.keys.find((k) => k.subkeys?.length);
  const sub = withSub.subkeys[0];
  const key = reg.keys.find((k) => k.name !== 'intake' && k !== withSub);
  const marked = structuredClone(reg);
  const mark = (pred) => pred(marked).experimental = true;
  mark((r) => r.keys.find((k) => k.name === key.name));
  mark((r) => r.keys.find((k) => k.name === 'intake').modes.find((m) => m.name === mode.name));
  mark((r) => r.keys.find((k) => k.name === withSub.name).subkeys.find((s) => s.name === sub.name));

  assert.equal(offered(marked.keys).length, reg.keys.length - 1);
  const ctx = context(marked);
  assert.equal(ctx.keyCount, String(reg.keys.length - 1));
  assert.ok(!ctx.keyList.split(', ').includes(key.name));
  assert.ok(!ctx.entryModes.includes(`\`${mode.name}\``));
  const tables = keyTables(marked);
  assert.ok(!tables.includes(`| \`${key.name}\` |`));
  const subTable = tables.slice(tables.indexOf('| Sub-key | Reference |')).split('\n\n')[0];
  assert.ok(!subTable.includes(`\`${withSub.name} ${sub.name}\``), subTable);
  assert.ok(keyTables(reg).slice(keyTables(reg).indexOf('| Sub-key | Reference |')).includes(`\`${withSub.name} ${sub.name}\``));
  assert.ok(!readmeBlock(marked).includes(`| \`${key.name}\` |`));
  // It still runs when named, so its word stays reserved.
  const reserved = reservedBlock(marked);
  for (const w of [key.name, mode.name, sub.name]) assert.ok(reserved.includes(`\`${w}\``), w);
  // With nothing marked, the offers are the whole registry.
  assert.equal(keyTables(reg), keyTables(structuredClone(reg)));
  assert.equal(context(reg).keyCount, String(reg.keys.length));
});
