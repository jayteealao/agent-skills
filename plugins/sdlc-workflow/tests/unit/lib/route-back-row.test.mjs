// The status row of a slice says when its implement routed back to plan after the plan was written,
// so a relaunched driver writes the plan again instead of running the implement once more.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { routeBackOf } from '../../../lib/wf-status.mjs';

const fm = (extra) => ({ status: 'awaiting-input', 'updated-at': '2026-12-08T16:24:30Z', ...extra });

test('each mark of a route back to plan is read, with the reason of its route', () => {
  for (const mark of [{ 'route-back': 'plan' }, { tags: ['route-back-plan'] }, { 'next-command': 'wf-plan' }]) {
    const r = routeBackOf(fm({ ...mark, 'recommended-routes': [{ invocation: '/wf plan x y', reason: 'three fix rounds left 17 reds' }] }), '2026-12-08T12:10:00Z');
    assert.deepEqual(r, { routeBack: 'plan', routeBackAt: '2026-12-08T16:24:30Z', routeBackWhy: 'three fix rounds left 17 reds' }, JSON.stringify(mark));
  }
});

test('no route back: no mark, a complete implement, or a plan written after the route back', () => {
  assert.equal(routeBackOf(fm({}), '2026-12-08T12:10:00Z'), null);
  assert.equal(routeBackOf(fm({ 'route-back': 'plan', status: 'complete' }), '2026-12-08T12:10:00Z'), null);
  assert.equal(routeBackOf(fm({ 'route-back': 'plan' }), '2026-12-08T17:00:00Z'), null);
  assert.equal(routeBackOf(null, null), null);
});

test('a verify routes back by its own mark, until a newer plan answers it or it passes', () => {
  const v = fm({ status: 'complete', result: 'partial', 'route-back': 'plan' });
  assert.equal(routeBackOf(v, '2026-12-08T12:10:00Z', 'verify').routeBack, 'plan');
  assert.match(routeBackOf(v, '2026-12-08T12:10:00Z', 'verify').routeBackWhy, /plan falls short/);
  assert.equal(routeBackOf(v, '2026-12-08T17:00:00Z', 'verify'), null);
  assert.equal(routeBackOf({ ...v, result: 'pass' }, '2026-12-08T12:10:00Z', 'verify'), null);
  // In a verify record, next-command: wf-plan names the plan of the next slice.
  assert.equal(routeBackOf(fm({ result: 'partial', 'next-command': 'wf-plan' }), '2026-12-08T12:10:00Z', 'verify'), null);
});

test('the plan stage-done of the slice clears the marks, so a relaunch reads no route back', async () => {
  const { mkdirSync, mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const { writeDoc, frontmatterOfDoc } = await import('../../../lib/records.mjs');
  const { clearRouteBack } = await import('../../../lib/stage-done.mjs');
  const root = mkdtempSync(path.join(tmpdir(), 'route-back-'));
  try {
    const dir = path.join(root, '.ai', 'workflows', 'demo');
    mkdirSync(dir, { recursive: true });
    writeDoc(dir, '05-implement-goals.md', { frontmatter: { schema: 'sdlc/v1', type: 'implement', slug: 'demo', 'slice-slug': 'goals', ...fm({ 'route-back': 'plan', tags: ['route-back-plan', 'perf'], 'next-command': 'wf-plan' }) } });
    writeDoc(dir, '06-verify-goals.md', { frontmatter: { schema: 'sdlc/v1', type: 'verify', slug: 'demo', 'slice-slug': 'goals', ...fm({ 'route-back': 'plan', result: 'partial', 'next-command': 'wf-plan' }) } });
    clearRouteBack(dir, 'goals');
    const verify = frontmatterOfDoc(dir, '06-verify-goals.md');
    assert.equal(routeBackOf(verify, '2026-12-08T12:10:00Z', 'verify'), null);
    assert.equal(verify['next-command'], 'wf-plan', 'the next command of a verify is its own');
    const after = frontmatterOfDoc(dir, '05-implement-goals.md');
    assert.deepEqual(after.tags, ['perf']);
    assert.equal(after['next-command'], 'wf-implement');
    assert.equal(after['updated-at'], '2026-12-08T16:24:30Z', 'the clear keeps the time of the implement');
    assert.equal(routeBackOf(after, '2026-12-08T12:10:00Z'), null);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
