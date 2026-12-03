// A contract over several repos: each repo has a name, a root and its own branch, the merge order
// names each repo once, and each outcome names the repo that it is built in. A unit whose outcomes
// are all of one repo works in the checkout of that repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { draftContract, proposeChanges, repoOfUnit, reposErrors } from '../../lib/orchestrate.mjs';
import { run } from '../../scripts/orchestrate.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const PASS = 'node -e "process.exit(0)"';
const measure = (id, repo) => ({ id, says: `${id} holds.`, kind: 'measure', proof: { command: PASS, judge: 'exit' }, source: 'interview', ...(repo ? { repo } : {}) });
const REPOS = [{ name: 'api', root: '../api', branch: 'orch/demo', base: 'main' }, { name: 'web', root: '../web' }];

test('the repos of a contract: names, roots, the merge order and the repo of each outcome', () => {
  assert.deepEqual(reposErrors(REPOS, ['api', 'web'], [measure('OUT-A-1', 'api'), measure('OUT-W-1', 'web')]), []);
  assert.deepEqual(reposErrors([], [], [measure('OUT-A-1')]), [], 'a contract of one repo names no repo');
  const errs = (repos, order, outcomes) => reposErrors(repos, order, outcomes).join('\n');
  assert.match(errs(REPOS, ['api'], [measure('OUT-A-1', 'api')]), /merge-order: it leaves out web/);
  assert.match(errs(REPOS, ['api', 'web', 'cli'], []), /cli is not a repo/);
  assert.match(errs(REPOS, ['api', 'web'], [measure('OUT-A-1')]), /OUT-A-1: name the repo/);
  assert.match(errs(REPOS, ['api', 'web'], [measure('OUT-A-1', 'cli')]), /repo cli is not a repo of the contract/);
  assert.match(errs([{ name: 'API', root: '' }], ['API'], []), /lowercase[\s\S]*has no root/);
  assert.match(errs([], ['api'], [measure('OUT-A-1', 'api')]), /merge-order names repos[\s\S]*the contract has no repos/);
});

test('the draft keeps the repos and the merge order, and refuses a bad one', () => {
  const c = draftContract({ slug: 'demo', outcomes: [measure('OUT-A-1', 'api'), measure('OUT-W-1', 'web')], commands: { tests: PASS }, repos: REPOS, mergeOrder: ['api', 'web'], now: 'now' });
  assert.deepEqual(c.repos.map((r) => r.name), ['api', 'web']);
  assert.deepEqual(c['merge-order'], ['api', 'web']);
  assert.equal(c.outcomes[0].repo, 'api');
  assert.throws(() => draftContract({ slug: 'demo', outcomes: [measure('OUT-A-1')], commands: { tests: PASS }, repos: REPOS, mergeOrder: ['web', 'api'], now: 'now' }), /name the repo/);
  const plain = draftContract({ slug: 'demo', outcomes: [measure('OUT-A-1')], commands: { tests: PASS }, now: 'now' });
  assert.equal(plain.repos, undefined);
});

test('a unit works in the repo of its outcomes; outcomes of two repos keep the repo of the run', () => {
  const c = draftContract({ slug: 'demo', outcomes: [measure('OUT-A-1', 'api'), measure('OUT-A-2', 'api'), measure('OUT-W-1', 'web')], commands: { tests: PASS }, repos: REPOS, mergeOrder: ['api', 'web'], now: 'now' });
  assert.equal(repoOfUnit(c, ['OUT-A-1', 'OUT-A-2']).name, 'api');
  assert.equal(repoOfUnit(c, ['OUT-A-1', 'OUT-W-1']), null);
  assert.equal(repoOfUnit({ outcomes: c.outcomes }, ['OUT-A-1']), null);
});

test('a change of an approved contract over several repos names the repo of each new outcome', () => {
  const c = { ...draftContract({ slug: 'demo', outcomes: [measure('OUT-A-1', 'api')], commands: { tests: PASS }, repos: REPOS, mergeOrder: ['api', 'web'], now: 'now' }), status: 'approved' };
  assert.throws(() => proposeChanges(c, [{ kind: 'add', outcome: measure('OUT-W-1') }], { why: 'more', now: 'now' }), /OUT-W-1: name the repo/);
  assert.equal(proposeChanges(c, [{ kind: 'add', outcome: measure('OUT-W-1', 'web') }], { why: 'more', now: 'now' }).changes.length, 1);
});

test('contract put stores the repos and prints them with the merge order', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'orch-repos-'));
  execFileSync('git', ['-C', root, 'init', '-q']);
  execFileSync('git', ['-C', root, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init']);
  mkdirSync(path.join(root, '.ai', 'workflows', 'demo'), { recursive: true });
  process.env.SDLC_HOME = path.join(root, '.home');
  const f = path.join(root, 'c.json');
  writeFileSync(f, JSON.stringify({ source: { kind: 'instruction' }, commands: { tests: PASS, ci: 'none' }, repos: REPOS, 'merge-order': ['api', 'web'], outcomes: [measure('OUT-A-1', 'api'), measure('OUT-W-1', 'web')] }));
  const r = run(['contract', 'put', root, 'demo', f]);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.repos, ['api', 'web']);
  assert.deepEqual(r['merge-order'], ['api', 'web']);
  writeFileSync(f, JSON.stringify({ commands: { tests: PASS }, repos: REPOS, 'merge-order': ['api'], outcomes: [measure('OUT-A-1', 'api')] }));
  const bad = run(['contract', 'put', root, 'demo', f]);
  assert.equal(bad.ok, false);
  assert.match(bad.error, /merge-order: it leaves out web/);
});
