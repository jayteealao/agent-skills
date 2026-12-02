// Each write that only the person makes has a way in: its op is on the wf_person tool, and the
// words of each gate in the code name an op of the person. A gate with no op is a dead end: its
// refusal tells the agent to call wf_person with an operation that wf_person does not take.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { PERSON_OPS } from '../../lib/actor.mjs';
import { opsOfTool } from '../../lib/ops/registry.mjs';
import { PERSON_DECIDE } from '../../mcp/tools.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Gates that no op of the person reaches on purpose, each with its reason.
const INTERNAL = new Map([
  // decide tidy leaves an entry of the person for the person when it has no proof; it never refuses.
  ['end an entry of the person', 'decide tidy skips it without the proof'],
]);

test('every op of the person is an op of the wf_person tool', () => {
  const person = new Set([...opsOfTool('wf_person'), ...PERSON_DECIDE]);
  assert.deepEqual(PERSON_OPS.map(([op]) => op).filter((op) => !person.has(op)), []);
});

test('the words of every person gate in the code name an op of the person', () => {
  const whats = new Set(PERSON_OPS.map(([, what]) => what));
  const missing = [];
  for (const dir of ['lib', 'scripts']) {
    for (const name of readdirSync(path.join(root, dir)).filter((n) => n.endsWith('.mjs'))) {
      const text = readFileSync(path.join(root, dir, name), 'utf8');
      for (const m of text.matchAll(/(?:personOnly|requirePerson)\('([^']+)'/g)) {
        if (!whats.has(m[1]) && !INTERNAL.has(m[1])) missing.push(`${dir}/${name}: ${m[1]}`);
      }
    }
  }
  assert.deepEqual(missing, [], 'add the op to PERSON_OPS (lib/actor.mjs) and to wf_person, or let the gate take the proof that the docs ask for');
});

test('wf_person decide add with a file reads the by of each entry of the file', async () => {
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const os = await import('node:os');
  const { callTool } = await import('../../mcp/tools.mjs');
  const root = mkdtempSync(path.join(os.tmpdir(), 'person-file '));
  try {
    writeFileSync(path.join(root, 'mine.json'), JSON.stringify([{ key: 'a', question: 'Q?', answer: 'x', by: 'person' }]));
    writeFileSync(path.join(root, 'mixed.json'), JSON.stringify([{ key: 'a', question: 'Q?', answer: 'x', by: 'person' }, { key: 'b', question: 'R?', answer: 'y', by: 'stage' }]));
    const ok = await callTool('wf_person', { op: 'decide add', slug: 'demo', file: 'mine.json' }, { root, caller: 'session' });
    assert.doesNotMatch(String(ok.error?.message ?? ''), /records only entries by the person/, 'every entry by the person passes the check');
    const mixed = await callTool('wf_person', { op: 'decide add', slug: 'demo', file: 'mixed.json' }, { root, caller: 'session' });
    assert.match(String(mixed.error?.message ?? ''), /records only entries by the person/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
