// The stage contract of a driven stage agent is built from its context: the commands, the paths
// and the mode of the run. The yolo driver inlines these functions, so their output for a given
// context is the contract every stage prompt carries.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  carriedEvidenceClause,
  contractContext,
  questionContract,
  reChallengeClause,
  testRunsClause,
} from '../../lib/stage-contract.mjs';

const c = (more = {}) => contractContext({ wfCmd: 'node "/p/wf.mjs"', projectRoot: '/repo', slug: 'demo', referenceRoot: '/ref', ...more });

test('the question contract: delegate mode points at DELEGATE MODE, the plain mode holds and waits, both read the answers first', () => {
  const plain = questionContract('plan', c());
  const delegate = questionContract('plan', c({ delegate: true }));
  for (const t of [plain, delegate]) {
    assert.ok(t.includes('`node "/p/wf.mjs" decide answered "/repo" demo --key <key>`'));
    assert.ok(t.includes('/ref/_decision-classes.md'));
    assert.ok(t.includes("RETURN CONTRACT (plan)"));
  }
  assert.ok(delegate.includes('Otherwise follow DELEGATE MODE below.'));
  assert.ok(!delegate.includes('decide hold'));
  assert.ok(plain.includes('`node "/p/wf.mjs" decide hold "/repo" demo --key <key>'));
  assert.ok(plain.includes('decide wait "/repo" demo'));
  assert.ok(questionContract('verify', c()).includes('RETURN CONTRACT (verify)'));
  assert.ok(!questionContract('verify', c()).includes('RETURN CONTRACT (plan)'));
});

test('the renderer of a call is the one of the context', () => {
  const t = questionContract('review', c({ wf: (cli) => `<<${cli}>>` }));
  assert.ok(t.includes('<<node "/p/wf.mjs" decide answered "/repo" demo --key <key>>>'));
});

test('the runs and carried-evidence clauses name the profile commands of the run', () => {
  assert.ok(testRunsClause(c()).includes('`node "/p/wf.mjs" profile affected "/repo"`'));
  const carry = carriedEvidenceClause({ sha: 'abc123', artifact: '06-verify-a.md', result: 'fail', failed: ['AC2'] }, c());
  assert.ok(carry.includes('commit abc123 and wrote 06-verify-a.md (result fail); what did not pass there: AC2.'));
  assert.ok(!carriedEvidenceClause({ sha: 'abc123' }, c()).includes('what did not pass'));
});

test('the re-challenge lists the runtime-evidence deferrals only, and none gives no clause', () => {
  assert.equal(reChallengeClause([], 'x'), '');
  assert.equal(reChallengeClause([{ slice: 'a', reason: 'bug', classification: 'code-owned' }], 'x'), '');
  const t = reChallengeClause([{ slice: 'a', reason: 'no device', deferredAt: '2026-01-01' }], 'wf defer check');
  assert.ok(t.includes("slice 'a' — reason: no device — deferred-at: 2026-01-01"));
  assert.ok(t.includes('`wf defer check`'));
});
