// The contracts that each /wf call reads before its reference (lib/contracts.mjs), and the
// `contracts:` line that the dispatch prints.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { CONTRACTS, HOST_SPLIT, REFERENCE_ROOT, contractsFor, contractsLine, hostSections, talkOpen } from '../../lib/contracts.mjs';
import { loadRegistry } from '../../lib/registry.mjs';

const names = (list) => list.map((c) => c.file);
const ALWAYS = ['_host-invocation.md', '_decisions.md', '_chat-return.md'];

test('each key of the registry reads the three contracts that bind every call, in the order of the table', () => {
  const order = CONTRACTS.map((c) => c.file);
  for (const k of loadRegistry().keys) {
    const list = names(contractsFor({ key: k.name, references: [k.reference], host: 'claude' }));
    for (const f of ALWAYS) assert.ok(list.includes(f), `${k.name} reads ${f}`);
    assert.deepEqual(list, [...list].sort((a, b) => order.indexOf(a) - order.indexOf(b)), `${k.name}: the order of the table`);
  }
});

test('the contracts of each key follow its need', () => {
  const of = (key, refs, extra = {}) => new Set(names(contractsFor({ key, references: refs, host: 'claude', ...extra })));
  const implement = of('implement', ['reference/implement.md']);
  for (const f of ['_records.md', '_requires.md', '_workflow-rules.md']) assert.ok(implement.has(f), `implement reads ${f}`);
  assert.ok(!implement.has('_talk.md'), 'no talk without messages');
  assert.ok(!implement.has('_subagents.md'), 'implement starts no sub-agents');
  const verify = of('verify', ['reference/verify.md']);
  assert.ok(verify.has('_subagents.md'), 'verify starts sub-agents');
  const ship = of('ship', ['reference/ship.md']);
  assert.ok(ship.has('_output-boundary.md'), 'ship writes a PR and a release note');
  const route = of(null, ['reference/route.md']);
  assert.deepEqual([...route], ALWAYS, 'the router reads only the three');
  assert.ok(of('implement', ['reference/implement.md'], { talk: true }).has('_talk.md'), 'a run with messages reads the talk');
  assert.ok(of('yolo', ['reference/yolo.md']).has('_talk.md'), 'the driver reads the talk');
});

test('a host-split contract gives the common section and the section of the host only', () => {
  const host = contractsFor({ key: 'verify', references: ['reference/verify.md'], host: 'codex' });
  assert.deepEqual(host.find((c) => c.file === '_host-invocation.md').sections, ['Every host', 'Codex']);
  assert.deepEqual(host.find((c) => c.file === '_subagents.md').sections, ['Rules that hold under every host', 'Codex']);
  assert.deepEqual(hostSections(null), ['Every host', 'Claude Code', 'Codex', 'pi']);
  assert.deepEqual(hostSections('claude', '_decisions.md'), []);
  const line = contractsLine(host);
  assert.match(line, /^contracts: reference\/_host-invocation\.md \(Every host; Codex\), reference\/_decisions\.md, /);
});

test('the loaded section of _subagents.md points to "No sub-agent tool", which no host section holds', () => {
  const text = readFileSync(path.join(REFERENCE_ROOT, '_subagents.md'), 'utf8');
  const common = text.split('\n## Rules that hold under every host\n')[1].split('\n## ')[0];
  assert.match(common, /\]\(#no-sub-agent-tool\)/);
  assert.match(text, /^## No sub-agent tool$/m);
  // The rules kept through the merge of the section.
  for (const rule of [/not one only summarized/, /child host .* proves nothing/, /guard still applies/, /\*\*low\*\*: extraction, per-package research/]) assert.match(common, rule);
});

test('each section that a host-split contract loads has one heading, so no rule hides under a second copy', () => {
  for (const [file, common] of Object.entries(HOST_SPLIT)) {
    const text = readFileSync(path.join(REFERENCE_ROOT, file), 'utf8');
    for (const name of [common, ...hostSections(null, file).slice(1)]) {
      const hits = text.split(/\r?\n/).filter((l) => /^#+ /.test(l) && l.replace(/^#+ /, '').trim().toLowerCase().startsWith(name.toLowerCase()));
      assert.equal(hits.length, 1, `${file}: the heading "${name}" appears ${hits.length} times`);
    }
  }
});

test('the talk is open when the log of the workflow holds a message', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'contracts-'));
  try {
    assert.equal(talkOpen(dir), false);
    writeFileSync(path.join(dir, 'talk.jsonl'), '');
    assert.equal(talkOpen(dir), false);
    writeFileSync(path.join(dir, 'talk.jsonl'), '{"id":"T-1"}\n');
    assert.equal(talkOpen(dir), true);
    assert.equal(talkOpen(null), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
