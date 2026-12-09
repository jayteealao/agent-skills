// The design references route each form that keys.json offers: `design <slug> record|direction|sync`
// is the upkeep of the project record, not the stage with the word as instructions. A critique run
// as a review scout asks nothing; the prototype record calls name their checkout; the import reads a
// canvas link with a tool that the host table names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ref = (p) => readFileSync(new URL(`../../../skills/wf/reference/${p}`, import.meta.url), 'utf8');
const keys = JSON.parse(readFileSync(new URL('../../../skills/wf/keys.json', import.meta.url), 'utf8'));

test('design <slug> record, direction and sync route to the upkeep, as keys.json offers them', () => {
  const design = keys.keys.find((k) => k.name === 'design');
  assert.ok(design.args.includes('[<slug>] record|direction|sync [text]'), design.args.join(' · '));
  const md = ref('design.md');
  const slugTable = md.slice(md.indexOf('1. When `token0` is a slug'), md.indexOf('2. Otherwise, `token0` is the command'));
  assert.match(slugTable, /\| `record`, `setup`, `teach`, `direction` or `sync` \| upkeep of the project record/);
  assert.match(md, /\/wf design \[slug\] record\|direction\|sync/);
});

test('a critique run as a review scout returns its questions as findings with options', () => {
  assert.match(ref('design/critique.md'), /As a review scout \(`\/wf review`\), ask nothing\. Return each question as a finding whose fix names its two or three options/);
});

test('the prototype record calls pass the worktree as their checkout', () => {
  const line = ref('prototype.md').split('\n').find((l) => l.startsWith('The record is in the worktree'));
  assert.match(line, /pass `"checkout": "<worktree>"` to each wf tool call here/);
});

test('the import reads a canvas link with the read tool of the host table', () => {
  assert.match(ref('design/import.md'), /row "Canvas link"/);
  assert.match(ref('_host-surfaces.md'), /^\| Canvas link \(`\/wf design import`\) \| The read tool of a design-canvas MCP server/m);
});

test('the approval is recorded by design approve from the picked Approve, on the command line, so the person is asked once', () => {
  for (const p of ['design.md', 'design/_lane.md', 'design/_output.md', 'design/stage.md']) {
    assert.doesNotMatch(ref(p), /wf_person \{ "op": "design approve" \}|wf_person` only with no picked answer/, p);
  }
  assert.match(ref('design/stage.md'), /design approve <root> <slug>` on the command line/);
  assert.match(ref('design.md'), /main session ran `design approve`/);
  assert.match(ref('design/_lane.md'), /record the approval with `design approve` from the picked `Approve`/);
});
