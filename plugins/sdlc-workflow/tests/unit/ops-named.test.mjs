// Every operation of the registry is named where an agent learns it, or marked internal with its
// reason: an operation that nothing names is a call no agent can find.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { isNamed, namingProblems } from '../../lib/ops/named.mjs';
import { PLUGIN_ROOT } from '../../lib/registry.mjs';

test('an operation is named by its words, its script line, or its verb in a reference of its script', () => {
  const md = (file, text) => [{ file, text }];
  assert.ok(isNamed('records push', md('a.md', 'run `wf_act { "op": "records push" }`')));
  assert.ok(!isNamed('records push', md('a.md', 'the records pushed')));
  assert.ok(isNamed('campaign digest', md('x.md', 'node "<skill-dir>/scripts/campaign.mjs" digest "<root>"')));
  assert.ok(isNamed('campaign digest', md('reference/campaign.md', 'run <cmd> digest "<root>"')));
  assert.ok(!isNamed('campaign digest', md('reference/ship.md', 'run <cmd> digest "<root>"')), 'the placeholder of another script');
  assert.ok(isNamed('optimize probe-open', md('reference/optimize.md', 'in a probe worktree (`probe-open`)')));
});

test('the registry has no operation that is named nowhere and not internal', () => {
  assert.deepEqual(namingProblems(PLUGIN_ROOT), []);
});
