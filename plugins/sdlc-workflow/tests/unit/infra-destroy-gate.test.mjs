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

// Sample preview outputs: what each stack prints for a destroy or replace, and for a change without one.
const SAMPLES = {
  'Terraform / OpenTofu': {
    destroys: [
      '  # aws_instance.web will be destroyed\n  - resource "aws_instance" "web" {',
      '  # aws_db_instance.main must be replaced\n-/+ resource "aws_db_instance" "main" {',
      '  # module.net.aws_subnet.a[0] will be destroyed\n  # (because aws_subnet.a[0] is not in configuration)',
    ],
    safe: [
      '  # aws_instance.web will be updated in-place\n  ~ resource "aws_instance" "web" {\n\nPlan: 0 to add, 1 to change, 0 to destroy.',
      '  # aws_s3_bucket.logs will be created\n  + resource "aws_s3_bucket" "logs" {',
      '  # aws_instance.old will no longer be managed by Terraform',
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
  assert.match(step, /no steer answers it/);
});
