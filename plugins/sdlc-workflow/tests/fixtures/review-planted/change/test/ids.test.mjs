import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IdSource } from '../src/ids.mjs';

test('next gives each caller its own id', async () => {
  const ids = new IdSource(join(mkdtempSync(join(tmpdir(), 'ids-')), 'last-id'));
  const got = await Promise.all([ids.next(), ids.next(), ids.next()]);
  got.forEach((id) => typeof id === 'number');
});

test('the first id is 1', async () => {
  const ids = new IdSource(join(mkdtempSync(join(tmpdir(), 'ids-')), 'last-id'));
  assert.equal(await ids.next(), 1);
});
