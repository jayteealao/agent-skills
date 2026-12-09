// The guard of the wf MCP server lets the ship agent of a yolo run merge and finish with no
// prompt only while the person's ship-unattended yes of the current run is live for the slug and
// the Ship phase of that run is open in its driver journal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { UNATTENDED_SHIP_OPS, unattendedShip } from '../../hooks/mcp-guard.mjs';
import { SHIP_UNATTENDED_KEY, SHIP_UNATTENDED_OPTIONS, SHIP_UNATTENDED_QUESTION, addDecision, shipsUnattended } from '../../lib/decisions.mjs';
import { shipPhaseOpen } from '../../lib/stop-request.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

function project() {
  const root = mkdtempSync(join(tmpdir(), 'sdlc-guard-ship-'));
  const dir = join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: demo\nstatus: active\n---\n');
  return { root, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}
const call = (root, op, extra = {}) => ({ tool_name: 'mcp__plugin_sdlc-workflow_wf__wf_act', cwd: root, agent_id: 'a1', tool_input: { op, slug: 'demo' }, ...extra });
const yes = (dir, answer = SHIP_UNATTENDED_OPTIONS[0]) => addDecision(dir, { by: 'person', kind: 'steer', key: SHIP_UNATTENDED_KEY, question: SHIP_UNATTENDED_QUESTION, answer });
let tick = 0;
// A journal line, each later than the one before it and than the yes.
const line = (dir, fields) => appendFileSync(join(dir, '.driver-journal.jsonl'), `${JSON.stringify({ at: new Date(Date.now() + 1000 * (++tick)).toISOString(), ...fields })}\n`);
const shipStart = (dir, run = 'r1') => line(dir, { run, seq: 9, event: 'agent-start', agent: 'ship', phase: 'Ship', stage: 'ship' });

test('ship merge and ship finish pass with no prompt only under a live yes of the person, in the Ship phase', async () => {
  const p = project();
  try {
    assert.deepEqual([...UNATTENDED_SHIP_OPS], ['ship merge', 'ship finish']);
    shipStart(p.dir);
    assert.equal(await unattendedShip(call(p.root, 'ship merge'), ['ship merge']), false, 'no yes: it asks');
    yes(p.dir, SHIP_UNATTENDED_OPTIONS[1]);
    assert.equal(await unattendedShip(call(p.root, 'ship merge'), ['ship merge']), false, 'a no: it asks');
    yes(p.dir);
    assert.equal(await unattendedShip(call(p.root, 'ship merge'), ['ship merge']), true);
    assert.equal(await unattendedShip(call(p.root, 'ship finish'), ['ship finish']), true);
  } finally { p.done(); }
});

test('the yes passes no other operation, no main-session call, and no other slug', async () => {
  const p = project();
  try {
    yes(p.dir);
    shipStart(p.dir);
    assert.equal(await unattendedShip(call(p.root, 'gh flush'), ['gh flush']), false, 'another operation asks');
    assert.equal(await unattendedShip(call(p.root, 'ship merge'), ['ship merge', 'gh flush']), false, 'a short name that may mean another operation asks');
    const main = call(p.root, 'ship merge');
    delete main.agent_id;
    assert.equal(await unattendedShip(main, ['ship merge']), false, 'the main session asks the person as before');
    const other = call(p.root, 'ship merge');
    other.tool_input.slug = 'other';
    assert.equal(await unattendedShip(other, ['ship merge']), false, 'another workflow has no yes');
  } finally { p.done(); }
});

test('an agent of the run before the Ship phase still gets the prompt', async () => {
  const p = project();
  try {
    yes(p.dir);
    line(p.dir, { run: 'r1', seq: 0, event: 'agent-start', agent: 'orient', phase: 'Orient' });
    line(p.dir, { run: 'r1', seq: 3, event: 'agent-start', agent: 'implement:api', phase: 'Drive', stage: 'implement' });
    assert.equal(await unattendedShip(call(p.root, 'ship merge'), ['ship merge']), false, 'an implement agent of the run asks');
  } finally { p.done(); }
});

test('the Ship phase closes at the end of the ship agent, at the run end, and at a later run', async () => {
  const p = project();
  try {
    yes(p.dir);
    shipStart(p.dir);
    line(p.dir, { run: 'r1', seq: 9, event: 'agent-end', agent: 'ship', phase: 'Ship', stage: 'ship' });
    assert.equal(await unattendedShip(call(p.root, 'ship merge'), ['ship merge']), false, 'after the ship agent ended');

    shipStart(p.dir);
    line(p.dir, { run: 'r1', event: 'run-end', stoppedAt: 'ship' });
    assert.equal(await unattendedShip(call(p.root, 'ship merge'), ['ship merge']), false, 'between runs: a stopped run keeps the yes, but not the phase');

    shipStart(p.dir, 'r2');
    line(p.dir, { run: 'r3', seq: 0, event: 'agent-start', agent: 'orient', phase: 'Orient' });
    assert.equal(shipPhaseOpen(join(p.dir, '.driver-journal.jsonl')), false, 'a run whose host died: the next run closes its phase');
  } finally { p.done(); }
});

test('only the yes option itself is a yes', () => {
  const yesLabel = SHIP_UNATTENDED_OPTIONS[0];
  for (const a of [yesLabel, yesLabel.toUpperCase(), `${yesLabel}.`, `  ${yesLabel}!  `]) assert.equal(shipsUnattended(a), true, a);
  for (const a of ['yes; skip the release', 'yes please hold off', 'merge and release later', 'yes, after CI', 'yes', 'ship it', SHIP_UNATTENDED_OPTIONS[1], '', null]) {
    assert.equal(shipsUnattended(a), false, String(a));
  }
});

test('the yes ends when the run reaches its endpoint', async () => {
  const p = project();
  try {
    yes(p.dir);
    shipStart(p.dir);
    line(p.dir, { event: 'run-end' });
    assert.equal(await unattendedShip(call(p.root, 'ship merge'), ['ship merge']), false);
  } finally { p.done(); }
});
