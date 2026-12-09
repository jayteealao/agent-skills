// The guard of the wf MCP server lets the ship agent of a yolo run merge and finish with no
// prompt only while the person's ship-unattended yes of the current run is live for the slug.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { UNATTENDED_SHIP_OPS, unattendedShip } from '../../hooks/mcp-guard.mjs';
import { SHIP_UNATTENDED_KEY, SHIP_UNATTENDED_OPTIONS, SHIP_UNATTENDED_QUESTION, addDecision } from '../../lib/decisions.mjs';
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

test('ship merge and ship finish pass with no prompt only under a live yes of the person', async () => {
  const p = project();
  try {
    assert.deepEqual([...UNATTENDED_SHIP_OPS], ['ship merge', 'ship finish']);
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

test('the yes ends when the run reaches its endpoint', async () => {
  const p = project();
  try {
    yes(p.dir);
    writeFileSync(join(p.dir, '.driver-journal.jsonl'), `${JSON.stringify({ event: 'run-end', at: new Date(Date.now() + 1000).toISOString() })}\n`);
    assert.equal(await unattendedShip(call(p.root, 'ship merge'), ['ship merge']), false);
  } finally { p.done(); }
});
