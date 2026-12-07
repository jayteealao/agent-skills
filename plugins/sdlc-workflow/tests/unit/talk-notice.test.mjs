// The notice of an agent on the results of its own calls: unread messages, redirects of the session
// that hold its next step, and steers of the person that came after its stage began.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { markRead, post, readTalk } from '../../lib/talk.mjs';
import { lateSteers, openRedirects, openRequests, steersHonoured, unhonouredSteers, unreadNotice } from '../../lib/talk-notice.mjs';
import { writeDoc } from '../../lib/records.mjs';
import { addDecision } from '../../lib/decisions.mjs';
import { actAsPerson } from '../helpers/person.mjs';

actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-notice-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, '04-plan-api.md'), '## Step-by-Step Plan\n\n1. **A** — x\n2. **B** — y\n');
  const step = (...a) => spawnSync(process.execPath, [wf, 'step', ...a.slice(0, 1), root, 'demo', 'api', ...a.slice(1)], { encoding: 'utf8' });
  const talk = (...a) => spawnSync(process.execPath, [wf, 'talk', a[0], root, 'demo', ...a.slice(1)], { encoding: 'utf8' });
  return { root, dir, step, talk, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('the notice names the unread messages of the actor by id, sender and kind, never by text, and goes with the inbox', () => {
  const f = fixture();
  try {
    assert.equal(unreadNotice(readTalk(f.dir), 'implement:api'), null, 'an empty inbox adds nothing');
    post(f.dir, { by: 'session', to: ['implement:api'], kind: 'redirect', text: 'use the v2 endpoint' });
    post(f.dir, { by: 'verify:api', to: ['api'], text: 'the fixture moved' });
    const n = unreadNotice(readTalk(f.dir), 'implement:api');
    assert.equal(n, '2 unread for implement:api: T-1 from session (redirect), T-2 from verify:api. Run talk read before your next edit.');
    assert.doesNotMatch(n, /v2 endpoint|fixture moved/);
    assert.equal(unreadNotice(readTalk(f.dir), 'implement:web'), null, 'another actor gets no notice');
    markRead(f.dir, 'implement:api', ['T-1', 'T-2']);
    assert.equal(unreadNotice(readTalk(f.dir), 'implement:api'), null, 'a read clears it');
  } finally { f.done(); }
});

test('only the session redirects, and a reply done: or cannot: of the receiver answers it', () => {
  const f = fixture();
  try {
    assert.throws(() => post(f.dir, { by: 'verify:api', to: ['implement:api'], kind: 'redirect', text: 'x' }), /only the session redirects/);
    post(f.dir, { by: 'session', to: ['implement:api'], kind: 'redirect', text: 'drop the cache' });
    assert.deepEqual(openRedirects(readTalk(f.dir), 'implement:api').map((r) => r.id), ['T-1']);
    assert.deepEqual(openRedirects(readTalk(f.dir), 'implement:web'), []);
    post(f.dir, { by: 'implement:api', re: 'T-1', text: 'on it' });
    assert.equal(openRedirects(readTalk(f.dir), 'implement:api').length, 1, 'a reply that is not done: or cannot: does not answer it');
    post(f.dir, { by: 'implement:api', re: 'T-1', text: 'cannot: the cache is in the plan of web' });
    assert.deepEqual(openRedirects(readTalk(f.dir), 'implement:api'), []);
  } finally { f.done(); }
});

test('step start is refused while a redirect to the agent has no answer, and the answer clears it', () => {
  const f = fixture();
  try {
    assert.equal(f.step('start', '1').status, 0);
    assert.equal(f.talk('post', '--as', 'session', '--to', 'implement:api', '--kind', 'redirect', '--text', 'use the v2 endpoint').status, 0);
    const done = f.step('done', '1', '--no-change');
    assert.equal(done.status, 0, done.stderr);
    assert.match(done.stdout, /notice: 1 unread for implement:api: T-1 from session \(redirect\)/);
    const refused = f.step('start', '2');
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /the session redirected implement:api \(T-1\)/);
    assert.match(refused.stderr, /talk reply .* T-1 --as implement:api --text "done: <what changed>"/);
    assert.equal(f.talk('read', '--as', 'implement:api').status, 0);
    assert.equal(f.talk('reply', 'T-1', '--as', 'implement:api', '--text', 'done: the client calls v2').status, 0);
    const ok = f.step('start', '2');
    assert.equal(ok.status, 0, ok.stderr);
    assert.doesNotMatch(ok.stdout, /notice:/, 'the agent read the redirect: nothing is unread');
  } finally { f.done(); }
});

test('a steer after the stage began is listed on step done, and step complete refuses until the record names it', () => {
  const f = fixture();
  try {
    assert.equal(f.step('start', '1').status, 0);
    const later = new Date(Date.now() + 60_000).toISOString();
    const { entry } = addDecision(f.dir, { kind: 'steer', by: 'person', answer: 'keep the old route for one release', scope: { slice: 'api' }, at: later });
    const done = f.step('done', '1', '--no-change');
    assert.match(done.stdout, new RegExp(`steer ${entry.id} came after this stage began: "keep the old route for one release"`));
    f.step('start', '2');
    f.step('done', '2', '--no-change');
    const record = path.join(f.dir, '05-implement-api.md');
    writeFileSync(record, '# Implement: api\n\n## Summary of Changes\n- x\n');
    const refused = f.step('complete');
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, new RegExp(`the steer ${entry.id} came after this stage began`));
    writeFileSync(record, `# Implement: api\n\n## Steers honoured\n- ${entry.id} — the old route stays behind a flag\n\n## Steps\n`);
    const ok = f.step('complete');
    assert.equal(ok.status, 0, ok.stderr);
  } finally { f.done(); }
});

test('step complete reads ## Steers honoured of an implement record kept in the yaml layout', () => {
  const f = fixture();
  try {
    assert.equal(f.step('start', '1').status, 0);
    const later = new Date(Date.now() + 60_000).toISOString();
    const { entry } = addDecision(f.dir, { kind: 'steer', by: 'person', answer: 'keep the old route for one release', scope: { slice: 'api' }, at: later });
    f.step('done', '1', '--no-change');
    f.step('start', '2');
    f.step('done', '2', '--no-change');
    const fm = { schema: 'sdlc/v1', type: 'implement', slug: 'demo', 'slice-slug': 'api', status: 'complete' };
    writeDoc(f.dir, '05-implement-api.md', { frontmatter: fm, body: '# Implement: api\n\n## Summary of Changes\n- x\n' });
    assert.equal(existsSync(path.join(f.dir, '05-implement-api.md')), false, 'the yaml layout writes no .md file');
    const refused = f.step('complete');
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, new RegExp(`the steer ${entry.id} came after this stage began, and ## Steers honoured of the implement record 05-implement-api does not name it`));
    assert.match(refused.stderr, /record draft/);
    writeDoc(f.dir, '05-implement-api.md', { frontmatter: fm, body: `# Implement: api\n\n## Steers honoured\n- ${entry.id} — the old route stays behind a flag\n` });
    assert.deepEqual(unhonouredSteers(f.dir, 'api', new Date(Date.now() - 60_000).toISOString()), []);
    const ok = f.step('complete');
    assert.equal(ok.status, 0, ok.stderr);
  } finally { f.done(); }
});

test('an answer of the person for the slice counts as a late steer; an answer of a stage or of the whole workflow does not', () => {
  const f = fixture();
  try {
    const since = new Date(Date.now() - 60_000).toISOString();
    const mine = addDecision(f.dir, { kind: 'answer', by: 'person', key: 'cache', answer: 'cache the list for a minute', scope: { slice: 'api' } }).entry;
    addDecision(f.dir, { kind: 'answer', by: 'stage', key: 'orm', answer: 'none', scope: { slice: 'api' } });
    addDecision(f.dir, { kind: 'answer', by: 'person', key: 'db', answer: 'sqlite' });
    addDecision(f.dir, { kind: 'answer', by: 'person', key: 'web', answer: 'x', scope: { slice: 'web' } });
    assert.deepEqual(lateSteers(f.dir, 'api', since).map((e) => e.id), [mine.id]);
  } finally { f.done(); }
});

test('a request for the agent stays open until the agent answers it done: or cannot:, or its thread closes', () => {
  const f = fixture();
  try {
    post(f.dir, { by: 'verify:api', to: ['api'], kind: 'request', text: 'the fixture needs the new field' });
    post(f.dir, { by: 'verify:api', to: ['implement:web'], kind: 'request', text: 'not yours' });
    post(f.dir, { by: 'verify:api', to: ['implement:api'], text: 'just so you know' });
    assert.deepEqual(openRequests(readTalk(f.dir), 'implement:api').map((r) => r.id), ['T-1']);
    post(f.dir, { by: 'implement:api', re: 'T-1', text: 'looking' });
    assert.equal(openRequests(readTalk(f.dir), 'implement:api').length, 1);
    post(f.dir, { by: 'implement:api', re: 'T-1', text: 'done: the fixture has it' });
    assert.deepEqual(openRequests(readTalk(f.dir), 'implement:api'), []);
    // An issue delivered to the slice is a request in the thread of the issue.
    post(f.dir, { by: 'verify:web', issue: true, text: 'the list flickers' });
    const issue = readTalk(f.dir).filter((e) => e.ev === 'post').at(-1).id;
    post(f.dir, { by: 'driver', to: ['implement:api'], re: issue, kind: 'request', text: 'take this issue' });
    assert.equal(openRequests(readTalk(f.dir), 'implement:api').length, 1);
    spawnSync(process.execPath, [wf, 'talk', 'close', f.root, 'demo', issue, '--as', 'session', '--why', 'handled'], { encoding: 'utf8' });
    assert.deepEqual(openRequests(readTalk(f.dir), 'implement:api'), [], 'a closed thread asks nothing');
  } finally { f.done(); }
});

test('step complete is refused while a request for the agent has no answer', () => {
  const f = fixture();
  try {
    f.step('start', '1'); f.step('done', '1', '--no-change'); f.step('start', '2'); f.step('done', '2', '--no-change');
    writeFileSync(path.join(f.dir, '05-implement-api.md'), '# Implement: api\n\n## Summary of Changes\n- x\n');
    assert.equal(f.talk('post', '--as', 'verify:api', '--to', 'implement:api', '--kind', 'request', '--text', 'add the header').status, 0);
    const refused = f.step('complete');
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /T-1 from verify:api asked implement:api for work/);
    assert.equal(f.talk('reply', 'T-1', '--as', 'implement:api', '--text', 'cannot: the header is set by the proxy').status, 0);
    const ok = f.step('complete');
    assert.equal(ok.status, 0, ok.stderr);
  } finally { f.done(); }
});

test('control redirect posts a redirect of the session to one agent; an agent of a run cannot redirect', () => {
  const f = fixture();
  try {
    const control = (env, ...a) => spawnSync(process.execPath, [wf, 'control', 'redirect', f.root, 'demo', ...a], { encoding: 'utf8', env: { ...process.env, ...env } });
    const r = control({ WF_ACTOR: 'session' }, '--to', 'implement:api', '--text', 'use the v2 endpoint', '--json');
    assert.equal(r.status, 0, r.stderr);
    const e = JSON.parse(r.stdout);
    assert.deepEqual([e.id, e.by, e.kind, e.to], ['T-1', 'session', 'redirect', ['implement:api']]);
    assert.match(e.note, /next step start is refused until it replies "done: \.\.\." or "cannot: \.\.\."/);
    const agent = control({ WF_ACTOR: 'agent:general-purpose' }, '--to', 'implement:api', '--text', 'x');
    assert.notEqual(agent.status, 0);
    assert.match(agent.stderr, /only the session redirects an agent/);
    assert.notEqual(control({}, '--to', 'api', '--text', 'x').status, 0, '--to names one agent, <stage>:<slice>');
    assert.equal(readTalk(f.dir).length, 1, 'a refused redirect writes nothing');
    assert.equal(f.step('start', '1').status, 1, 'the step start waits for the answer');
  } finally { f.done(); }
});

test('steersHonoured reads the ids of its own section only', () => {
  assert.deepEqual([...steersHonoured('## Steers honoured\n- D-3 — x\n- D-7: y\n## Steps\n- D-9\n')], ['D-3', 'D-7']);
  assert.deepEqual([...steersHonoured('## Notes\n- D-3\n')], []);
});

test('a write of an agent through the MCP server carries the notice of its actor; another op or actor carries none', async () => {
  const { callNotice, invoke } = await import('../../lib/ops/invoke.mjs');
  const f = fixture();
  try {
    post(f.dir, { by: 'session', to: ['verify:api'], text: 'the device is free' });
    assert.match(callNotice('decide add', { slug: 'demo' }, f.root, 'verify:api'), /^1 unread for verify:api: T-1 from session\./);
    assert.equal(callNotice('decide add', { slug: 'demo' }, f.root, 'verify:web'), null);
    assert.equal(callNotice('record get', { slug: 'demo' }, f.root, 'verify:api'), null, 'a read is no reading point');
    assert.equal(callNotice('decide add', { slug: 'demo' }, f.root, null), null, 'a caller with no actor gets none');
    const r = await invoke({ op: 'decide add', fields: { slug: 'demo', kind: 'settled', class: 'implementation-detail', slice: 'api', answer: 'kept the fixture' }, root: f.root, caller: 'agent:wf', actor: 'verify:api' });
    assert.equal(r.ok, true, JSON.stringify(r.error));
    assert.ok(r.warnings.some((w) => /^1 unread for verify:api: T-1 from session\. Run talk read before your next edit\.$/.test(w)), r.warnings.join('\n'));
  } finally { f.done(); }
});
