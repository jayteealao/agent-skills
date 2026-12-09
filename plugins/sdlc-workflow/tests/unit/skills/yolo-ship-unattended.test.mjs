// yolo ships a clean run only on the person's ship-unattended yes of the run (args.ship), and
// the ship agent's prompt names every hard stop that no steer overrides.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { PLUGIN_ROOT } from '../../../scripts/build-drivers.mjs';
import { driveArgs } from '../../../lib/drive.mjs';
import { SHIP_HARD_STOPS } from '../../../skills/wf/workflows/yolo/ship.mjs';
import { SHIP_UNATTENDED_KEY } from '../../../lib/decisions.mjs';
import { STANDING_KEYS, standingKeyOf } from '../../../lib/standing.mjs';

const yolo = readFileSync(join(PLUGIN_ROOT, 'skills', 'wf', 'workflows', 'yolo.js'), 'utf8');

test('the ship agent runs only with args.ship, in slug mode, at a clean endpoint', () => {
  assert.match(yolo, /const SHIP = OPT\.ship === true/);
  const calls = yolo.split('await shipRun()').length - 1;
  assert.equal(calls, 1, 'one call site');
  const at = yolo.indexOf('await shipRun()');
  const guard = yolo.lastIndexOf('if (SHIP && !outcome.stopped', at);
  assert.ok(guard > -1 && at - guard < 800, 'the call sits under the SHIP guard');
  assert.match(yolo.slice(guard, at), /idx\.mode !== 'slice' && outcome\.route === `\/wf ship \$\{slug\}`/);
  assert.match(yolo.slice(guard, at), /deferrals\.length/, 'an open deferral stops it before the agent starts');
});

test('the hard stops include the infra destroy gate and the stops of ship', () => {
  const text = SHIP_HARD_STOPS.join('\n');
  for (const stop of [/deferral/, /dont-ship/, /merge conflict/, /exits 3/, /red CI/, /failed publish or tag/, /destroy or a replace/]) assert.match(text, stop);
  const md = readFileSync(join(PLUGIN_ROOT, 'skills', 'wf', 'reference', 'yolo.md'), 'utf8');
  assert.match(md, /the infra gate: the preview of an apply lists a destroy or a replace/);
});

test('the ship question has no standing answer: it is asked on every run', () => {
  assert.equal(Object.hasOwn(STANDING_KEYS, SHIP_UNATTENDED_KEY), false);
  assert.equal(standingKeyOf(SHIP_UNATTENDED_KEY), null);
});

test('wf.mjs drive passes ship only when the staging found the yes', () => {
  const base = { projectRoot: '/p', referenceRoot: '/r', slug: 'demo', run: 'r1' };
  assert.equal(driveArgs({ ...base, staged: { models: {}, recordsRoot: '/p/.ai/workflows', ship: true } }).ship, true);
  assert.equal(driveArgs({ ...base, staged: { models: {}, recordsRoot: '/p/.ai/workflows', ship: false } }).ship, undefined);
});
