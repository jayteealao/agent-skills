// decide add carries the witness id `A-<n>` of the question hook to the proof of the person: an
// answer whose question the agent wrote in other words is proven by the id.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { SESSION_ENV } from '../../lib/person-proof.mjs';
import { entriesOf } from '../../lib/answer-witness.mjs';
import { logAnswerEvent } from '../../lib/answers.mjs';
import { checkDecideAll, decideAdd } from '../../lib/wf-ops.mjs';

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-witness-id-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\n---\n');
  return { root, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}
const withEnv = (env, fn) => {
  const keep = { ...process.env };
  for (const k of Object.keys(process.env)) delete process.env[k];
  Object.assign(process.env, env);
  try { return fn(); } finally {
    for (const k of Object.keys(process.env)) delete process.env[k];
    Object.assign(process.env, keep);
  }
};

test('a decide add entry by the person is proven by its witness id, and refused without it', () => {
  const f = fixture();
  try {
    const id = logAnswerEvent(f.root, { tool: 'AskUserQuestion', questions: [{ question: 'Which database should the cache use?', answer: 'Postgres' }] }, { session: 's1' });
    const entry = { key: 'db', question: 'Database for the cache', answer: 'Postgres', by: 'person' };
    withEnv({ PATH: process.env.PATH, [SESSION_ENV]: 's1' }, () => {
      assert.throws(() => checkDecideAll(f.dir, [entry], {}, { root: f.root }), /nothing proves/);
      checkDecideAll(f.dir, [{ ...entry, witness: id }], {}, { root: f.root });
      const r = decideAdd(f.dir, { ...entry, witness: id }, { root: f.root });
      assert.equal(r.entry.by, 'person');
      assert.equal(r.entry.witness, undefined, 'the store does not keep the witness id');
    });
  } finally { f.done(); }
});

test('the single form of a decide add call keeps its witness id', () => {
  assert.equal(entriesOf({ key: 'db', answer: 'x', by: 'person', witness: 'A-3' })[0].witness, 'A-3');
});
