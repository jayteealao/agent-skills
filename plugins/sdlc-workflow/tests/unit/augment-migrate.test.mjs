// The migrate augmentation: its record passes the frontmatter schema, and every
// stage that runs an augmentation names it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateFrontmatter } from '../../lib/schema-validator.mjs';

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REF = path.join(PLUGIN_ROOT, 'skills', 'wf', 'reference');
const read = (rel) => readFileSync(path.join(REF, rel), 'utf8');

const record = (over = {}) => ({
  schema: 'sdlc/v1',
  type: 'augmentation',
  'augmentation-type': 'migrate',
  slug: 'demo',
  'parent-workflow': 'demo',
  mode: 'plan',
  engine: 'postgres',
  tool: 'prisma',
  phases: ['expand', 'migrate', 'contract'],
  reversible: true,
  'scratch-db': 'docker compose service db-test',
  status: 'ready',
  'created-at': '2026-12-03T10:00:00Z',
  ...over,
});

test('a migrate record passes the schema', () => {
  const v = validateFrontmatter(record());
  assert.equal(v.valid, true, JSON.stringify(v.errors));
});

test('a migrate record needs its phases, from the three words', () => {
  const { phases, ...none } = record();
  assert.equal(validateFrontmatter(none).valid, false);
  assert.equal(validateFrontmatter(record({ phases: ['drop'] })).valid, false);
  assert.equal(validateFrontmatter(record({ mode: 'compare' })).valid, false);
});

test('the template of augment/migrate.md writes every required field', () => {
  const text = read('augment/migrate.md');
  for (const key of ['augmentation-type: migrate', 'mode:', 'engine:', 'tool:', 'phases:', 'reversible:', 'scratch-db:', 'status:', 'created-at:']) {
    assert.ok(text.includes(key), key);
  }
});

test('shape, plan, implement, verify, review and handoff name the migrate augmentation', () => {
  assert.match(read('shape/_artifact.md'), /augmentations-needed: \[<[^>]*\bmigrate\b/);
  assert.match(read('shape/_artifact.md'), /\| `migrate` \(/);
  assert.match(read('plan/_augmentations.md'), /\| `migrate` \|/);
  assert.match(read('plan.md'), /\| `augment\/migrate\.md` \| procedure \| mode:migrate \|/);
  assert.match(read('implement/_augment.md'), /\| `migrate` \| `04d-migrate\.md` \|/);
  assert.match(read('verify/_augmentation.md'), /\| `migrate` \|/);
  assert.match(read('review/_stage.md'), /\| `migrate` \|/);
  assert.match(read('handoff/_augmentations.md'), /\| `migrate` \|/);
  for (const stage of ['implement.md', 'verify.md', 'review.md', 'handoff.md']) {
    assert.match(read(stage), /\| `04d-migrate\.md` \| artifact \| if-present \|/, stage);
  }
});
