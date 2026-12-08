// A contract over several repos: each repo has a name, a root and its own branch, the merge order
// names each repo once, and each outcome names the repo that it is built in. A unit whose outcomes
// are all of one repo works in the checkout of that repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

// A run over two repos: the records live in the root, the code in api and web, each its own git repo.
const BUILDER = 'host:claude-sonnet-5-5';
const JUDGE = 'host:claude-opus-5-5';
const gitIn = (dir, ...a) => execFileSync('git', ['-C', dir, '-c', 'core.autocrlf=false', '-c', 'user.email=t@example.com', '-c', 'user.name=t', ...a], { encoding: 'utf8' });
const headIn = (dir) => gitIn(dir, 'rev-parse', 'HEAD').trim();
const commitIn = (dir, name) => { writeFileSync(path.join(dir, name), 'x\n'); gitIn(dir, 'add', name); gitIn(dir, 'commit', '-q', '-m', name); };
const ok = (r) => { assert.equal(r.ok, true, JSON.stringify(r)); return r; };

function twoRepos() {
  const top = mkdtempSync(path.join(os.tmpdir(), 'orch-two-'));
  const repo = (name) => {
    const dir = path.join(top, name);
    mkdirSync(dir, { recursive: true });
    gitIn(dir, 'init', '-q');
    // wf.mjs commits in these repos with no -c of its own: the repo names its author, so the test
    // does not depend on the git identity of the machine.
    gitIn(dir, 'config', 'user.email', 't@example.com');
    gitIn(dir, 'config', 'user.name', 't');
    commitIn(dir, `${name}-marker`);
    return dir;
  };
  const root = repo('main');
  const api = repo('api');
  const web = repo('web');
  mkdirSync(path.join(root, '.ai', 'workflows', 'demo'), { recursive: true });
  process.env.SDLC_HOME = path.join(top, '.home');
  process.env.SDLC_ORCH_NO_PRESSURE = '1';
  const has = (f) => `node -e "process.exit(require('fs').existsSync('${f}') ? 0 : 1)"`;
  const out = (id, name, command) => ({ id, says: `${id} holds.`, kind: 'measure', proof: { command, judge: 'exit' }, source: 'interview', repo: name });
  const f = path.join(top, 'c.json');
  writeFileSync(f, JSON.stringify({
    source: { kind: 'instruction' }, commands: { tests: PASS, ci: 'none' },
    repos: [{ name: 'api', root: '../api' }, { name: 'web', root: '../web' }], 'merge-order': ['api', 'web'],
    outcomes: [out('OUT-API-1', 'api', has('api-marker')), out('OUT-WEB-1', 'web', has('web-marker'))],
  }));
  ok(run(['contract', 'put', root, 'demo', f]));
  ok(run(['contract', 'approve', root, 'demo', '--words', 'yes']));
  ok(run(['agents', 'allow', root, 'demo', '--ids', `${BUILDER},${JUDGE}`, '--words', 'these two']));
  const unit = (spec, agent = BUILDER) => {
    const u = path.join(top, `u-${Math.random().toString(36).slice(2)}.json`);
    writeFileSync(u, JSON.stringify(spec));
    return ok(run(['unit', root, 'demo', u, '--dispatch', '--agent', agent, '--host', 'claude']));
  };
  const result = (n, value) => {
    const r = path.join(top, `r-${n}.json`);
    writeFileSync(r, JSON.stringify(value));
    return ok(run(['result', root, 'demo', String(n), r]));
  };
  const ready = unit({ role: 'readiness', title: 'readiness', serves: [], body: 'Check the machine.' });
  result(ready.unit, { status: 'done', did: 'checked', effects: [] });
  return { top, root, api, web, unit, result };
}

test('two repos: a builder commits in the repo of its outcome, and a commit no unit recorded is found in each repo', () => {
  const t = twoRepos();
  try {
    const b = t.unit({ role: 'builder', title: 'api', serves: ['OUT-API-1'], files: ['a.js'], body: 'Build a.js.' });
    writeFileSync(path.join(t.api, 'a.js'), 'export const a = 1;\n');
    const r = t.result(b.unit, { status: 'done', did: 'wrote a.js', files: ['a.js'], commands: [] });
    assert.equal(r.committed, headIn(t.api), 'the files of the unit are committed in the repo of its outcome');
    assert.equal(r.outside, undefined, JSON.stringify(r.outside));
    assert.equal(r.unrecorded, undefined, 'the commit of the unit is recorded');
    assert.equal(ok(run(['state', t.root, 'demo', '--brief'])).unrecorded, undefined);
    // The lead commits in web: the run names the commit, with its repo.
    commitIn(t.web, 'lead.js');
    const brief = ok(run(['state', t.root, 'demo', '--brief']));
    assert.deepEqual(brief.unrecorded, [`web@${headIn(t.web).slice(0, 9)}`]);
    assert.match(brief.commit, /^api [0-9a-f]{9} · web [0-9a-f]{9}$/);
  } finally { rmSync(t.top, { recursive: true, force: true }); }
});

test('two repos: a measure runs in the repo of its outcome, and a commit in the other repo does not make its pass stale', () => {
  const t = twoRepos();
  try {
    const m = ok(run(['measure', t.root, 'demo', 'OUT-WEB-1']));
    assert.equal(m.outcomes[0].state, 'passed', 'the command found web-marker: it ran in web');
    commitIn(t.api, 'b.js');
    const st = ok(run(['state', t.root, 'demo']));
    assert.equal(st.outcomes.find((o) => o.id === 'OUT-WEB-1').state, 'passed');
    assert.ok(!st['passed-at-an-older-commit'].includes('OUT-WEB-1'), 'web did not move');
    commitIn(t.web, 'c.js');
    assert.ok(ok(run(['state', t.root, 'demo']))['passed-at-an-older-commit'].includes('OUT-WEB-1'), 'web moved');
  } finally { rmSync(t.top, { recursive: true, force: true }); }
});

test('two repos: the frozen copy of a validator is a worktree of the repo of its outcome', () => {
  const t = twoRepos();
  try {
    const v = t.unit({ role: 'product-validator', title: 'v', serves: ['OUT-WEB-1'], body: 'Validate web.' }, JUDGE);
    assert.ok(v.checkout, JSON.stringify(v));
    assert.ok(v.checkout.toLowerCase().startsWith(t.web.replace(/\\/g, '/').toLowerCase()), `${v.checkout} is under ${t.web}`);
    assert.match(gitIn(t.web, 'worktree', 'list'), /orchestrate/);
    const r = t.result(v.unit, { status: 'done', did: 'checked', verdicts: [{ outcome: 'OUT-WEB-1', verdict: 'pass', set: 'working', observed: 'ok', evidence: [] }] });
    assert.equal(r['checkout-removed'], v.checkout);
    assert.doesNotMatch(gitIn(t.web, 'worktree', 'list'), /orchestrate/);
  } finally { rmSync(t.top, { recursive: true, force: true }); }
});
