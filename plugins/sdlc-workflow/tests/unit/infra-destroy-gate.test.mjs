// The destroy gate of ship: the infra adapter names, next to each preview command, the pattern
// that finds a destroy or a replace in its output. Each pattern is matched here on sample
// preview outputs of its stack.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const adapter = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', 'runtime-adapters', 'infra.md'), 'utf8');
const release = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', 'ship', '_release.md'), 'utf8');

/** The stacks of `## Ship gate`: { stack, preview, pattern (a RegExp, or null for none) }. */
function gate(text) {
  const section = /^## Ship gate\n([\s\S]*?)(?=^## )/m.exec(text)?.[1] ?? '';
  return section.split('\n').filter((l) => l.startsWith('- **')).map((l) => {
    const m = /^- \*\*(.+?)\*\* — preview: `([^`]+)`.*; destroy pattern: (?:`([^`]+)`|none\b)/.exec(l);
    assert.ok(m, `a stack line of the ship gate has the form "preview: ...; destroy pattern: ...": ${l}`);
    return { stack: m[1], preview: m[2], pattern: m[3] ? new RegExp(m[3], 'm') : null };
  });
}

const stacks = gate(adapter);
const of = (name) => stacks.find((s) => s.stack === name);

// `terraform show -json <planfile>` (and `tofu show -json`): one line, the fields of a resource
// change in the order the tool writes them (address, then the other names, then change).
const tfChange = (address, actions, extra = {}) => ({
  address, mode: 'managed', type: 'aws_instance', name: 'web', ...extra,
  provider_name: 'registry.terraform.io/hashicorp/aws',
  change: { actions, before: { tags: { note: 'a } and { b' } }, after: null },
});
const tfPlan = (changes, more = {}) => JSON.stringify({ format_version: '1.2', terraform_version: '1.9.0', resource_changes: changes, ...more });

// Sample preview outputs: what each stack prints for a destroy or replace, and for a change without one.
const SAMPLES = {
  'Terraform / OpenTofu': {
    destroys: [
      tfPlan([tfChange('aws_instance.web', ['delete'])]),
      tfPlan([tfChange('aws_db_instance.main', ['delete', 'create'], { action_reason: 'replace_because_cannot_update' })]),
      tfPlan([tfChange('aws_instance.web', ['create', 'delete'])]),
      // is tainted, so must be replaced
      tfPlan([tfChange('aws_instance.web', ['delete', 'create'], { action_reason: 'replace_because_tainted' })]),
      // will be replaced, as requested (-replace=...)
      tfPlan([tfChange('aws_instance.web', ['delete', 'create'], { action_reason: 'replace_by_request' })]),
      // will be replaced due to changes in replace_triggered_by
      tfPlan([tfChange('aws_instance.web', ['create', 'delete'], { action_reason: 'replace_by_triggers' })]),
      // an address with spaces and quotes, a for_each key with braces, a module
      tfPlan([tfChange('module.net.aws_subnet.a["eu west {1}"]', ['delete'], { module_address: 'module.net', index: 'eu west {1}' })]),
      // a destroy after changes that do not destroy
      tfPlan([tfChange('aws_s3_bucket.logs', ['create']), tfChange('aws_instance.old', ['update']), tfChange('aws_instance.gone', ['delete'])]),
      // OpenTofu writes the same form
      tfPlan([tfChange('aws_instance.web', ['delete', 'create'])], { terraform_version: '1.8.0', opentofu: true }),
    ],
    safe: [
      tfPlan([tfChange('aws_instance.web', ['update'])]),
      tfPlan([tfChange('aws_s3_bucket.logs', ['create'])]),
      tfPlan([tfChange('aws_instance.web', ['no-op']), tfChange('data.aws_ami.x', ['read'])]),
      tfPlan([tfChange('aws_instance.old', ['forget'])]),
      // an output that goes away destroys no resource
      tfPlan([tfChange('aws_instance.web', ['update'])], { output_changes: { ip: { actions: ['delete'], before: '1.2.3.4', after: null } } }),
    ],
  },
  Pulumi: {
    destroys: [
      '{\n  "steps": [\n    {\n      "op": "delete",\n      "urn": "urn:pulumi:prod::app::aws:s3/bucket:Bucket::logs"\n    }\n  ]\n}',
      '{"steps":[{"op":"replace","urn":"urn:pulumi:prod::app::aws:rds/instance:Instance::db"}]}',
      '{\n  "steps": [\n    { "op": "create-replacement", "urn": "urn:a" },\n    { "op": "delete-replaced", "urn": "urn:a" }\n  ]\n}',
    ],
    safe: [
      '{\n  "steps": [\n    { "op": "update", "urn": "urn:a" },\n    { "op": "create", "urn": "urn:b" },\n    { "op": "same", "urn": "urn:c" }\n  ],\n  "changeSummary": { "delete": 0 }\n}',
    ],
  },
  Helm: {
    destroys: ['default, web-cache, Deployment (apps) has been removed:\n- apiVersion: apps/v1'],
    safe: ['default, web, Deployment (apps) has changed:\n-       replicas: 2\n+       replicas: 3', 'default, web-worker, Deployment (apps) has been added:'],
  },
};

test('the ship gate names a preview and a destroy pattern for every stack of the adapter', () => {
  assert.deepEqual(stacks.map((s) => s.stack), ['Terraform / OpenTofu', 'Pulumi', 'Helm', 'Kubernetes / Kustomize']);
  for (const s of stacks) assert.ok(s.preview.trim(), `${s.stack} has a preview command`);
});

test('each destroy pattern finds a destroy or a replace in its preview, and nothing else', () => {
  for (const [name, { destroys, safe }] of Object.entries(SAMPLES)) {
    const { pattern } = of(name);
    assert.ok(pattern, `${name} has a pattern`);
    for (const out of destroys) assert.match(out, pattern, `${name}: a destroy or replace is found`);
    for (const out of safe) assert.doesNotMatch(out, pattern, `${name}: no destroy, no hit`);
  }
});

test('a stack with no machine-readable preview has no pattern, and the gate says why', () => {
  const k = of('Kubernetes / Kustomize');
  assert.equal(k.pattern, null);
  assert.match(adapter, /no machine-readable preview: the gate asks on every apply of it, and the question says why/);
});

test('ship runs the gate before the Go/No-Go, and an unattended ship stops at a hit', () => {
  const step = /5\.0 \*\*Destroy gate\*\*[^\n]*/.exec(release)?.[0] ?? '';
  assert.match(step, /Ship gate/);
  assert.match(step, /options `Apply` and `Stop`/);
  assert.match(step, /--by person/);
  assert.match(step, /a hit or a stack with no destroy pattern stops the run/);
});

test('the answer of the gate is bound to this run and this destroy list', () => {
  const step = /5\.0 \*\*Destroy gate\*\*[^\n]*/.exec(release)?.[0] ?? '';
  assert.doesNotMatch(step, /skip it when `infra-destroy` is set/, 'a recorded gate never skips a later preview');
  assert.match(step, /before each apply, a resumed run too/);
  assert.match(step, /`infra-destroy:<run-id>:<hash>`/);
  assert.match(step, /git hash-object --stdin/);
  assert.match(step, /never an answer of another key/);
});

test('only the person records an answer of the destroy gate', async () => {
  const { appendEntry } = await import('../../lib/decisions.mjs');
  const key = 'infra-destroy:r1:0123456789ab';
  for (const by of ['stage', 'delegate', 'policy', 'standing rule']) {
    assert.throws(() => appendEntry([], { kind: 'answer', key, by, question: 'Apply?', answer: 'Apply' }, { sliced: false }), /only the person answers it/, by);
  }
  // Another key is untouched.
  assert.ok(appendEntry([], { kind: 'answer', key: 'ship-merge', by: 'delegate', question: 'How?', answer: 'merge' }, { sliced: false }).entry);
});
