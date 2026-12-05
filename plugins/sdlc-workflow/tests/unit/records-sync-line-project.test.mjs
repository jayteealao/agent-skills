// The sync line of one project: another project's parked units are not shown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = mkdtempSync(join(tmpdir(), 'sdlc-home-sync-'));
process.env.SDLC_HOME = home;
const { syncLine } = await import('../../lib/records-committer.mjs');

test('syncLine with a project shows only its own parked units', (t) => {
  t.after(() => rmSync(home, { recursive: true, force: true }));
  writeFileSync(join(home, 'config.json'), JSON.stringify({ records: { sync: 'compose' } }));
  writeFileSync(join(home, 'sync-state.json'), JSON.stringify({ parked: { branch: 'conflict/x-1', units: ['alpha/a', 'beta/b'], unowned: [] } }));
  assert.match(syncLine(Date.now()), /alpha\/a.*beta\/b|beta\/b.*alpha\/a/s, 'with no project, every unit');
  const alpha = syncLine(Date.now(), { project: 'alpha' });
  assert.match(alpha, /alpha\/a/);
  assert.doesNotMatch(alpha, /beta\/b/);
  assert.equal(syncLine(Date.now(), { project: 'gamma' }), null, 'nothing of gamma is parked');
});
