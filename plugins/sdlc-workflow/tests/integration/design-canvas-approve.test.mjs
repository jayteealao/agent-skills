// The approval on the canvas: one click records it when the draft of the contract is written and
// the person saw the pages as they are. Each refusal, the two clicks, the run that stops part way,
// and the answer in the chat that comes after.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { appendAnswerEvent } from '../../lib/answers.mjs';
import { approvalQuestion, approveDesign } from '../../lib/design-approve.mjs';
import { approvable, startApproval } from '../../lib/design-approvals.mjs';
import { readClicks, writeClick } from '../../lib/design-clicks.mjs';
import { designNext } from '../../lib/design-cli.mjs';
import { designGateRefusal } from '../../lib/design-lane.mjs';
import { writeChecks } from '../../lib/design-records.mjs';
import { WRITE_HEADER, deviceOf, listenDesignServer, writeToken } from '../../lib/design-server.mjs';
import { canvasState, snapshotHtml } from '../../lib/design-state.mjs';
import { addScreen, initSurface, missingDesignFiles, readManifest, screenFile, surfaceDir } from '../../lib/design-surface.mjs';
import { listVersions } from '../../lib/design-versions.mjs';
import { frontmatterOfDoc, setFields, writeDoc } from '../../lib/records.mjs';
import { actAsPerson } from '../helpers/person.mjs';

process.env.WF_SESSION_ID = 'design-canvas-approve-session';
actAsPerson();

const DRAFT = (body = '# Contract') => `---\nschema: sdlc/v1\ntype: design-contract\nslug: w1\nstatus: ready\n---\n${body}\n`;

function project({ draft = true } = {}) {
  const top = mkdtempSync(join(tmpdir(), 'design-canvas-approve-'));
  const root = join(top, 'Shop');
  const dir = join(root, '.ai', 'workflows', 'w1');
  mkdirSync(dir, { recursive: true });
  for (const a of [['init', '-q'], ['config', 'user.email', 't@t'], ['config', 'user.name', 't']]) execFileSync('git', ['-C', root, ...a]);
  writeFileSync(join(root, '.gitignore'), '.ai/workflows/\n');
  writeFileSync(join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: w1\nstatus: awaiting-input\nux-impact: visual\n---\n');
  const saved = process.env.SDLC_HOME;
  process.env.SDLC_HOME = join(top, 'home');
  initSurface(root);
  for (const key of ['basket', 'pay']) {
    addScreen(root, key, { title: key, area: 'checkout', workflow: 'w1' });
    const file = screenFile(root, key);
    writeFileSync(file, readFileSync(file, 'utf8').replace(/<section data-state="default">[\s\S]*?<\/section>/, `<section data-state="default"><h1>The ${key}</h1><p>Two items</p></section>`));
  }
  const p = { top, root, dir, contract: () => frontmatterOfDoc(dir, '02c-craft.md'), index: () => frontmatterOfDoc(dir, '00-index.md'),
    draft: (body) => writeFileSync(join(dir, '02c-craft.md'), DRAFT(body)),
    // The pages were written a minute ago, as when a person looks at them.
    settle: () => { const t = new Date(Date.now() - 60_000); for (const f of [screenFile(root, 'basket'), screenFile(root, 'pay'), ...['tokens.css', 'layout.css', 'components.css'].map((n) => join(surfaceDir(root), n))]) if (existsSync(f)) utimesSync(f, t, t); },
    seen: () => { const s = canvasState(root); return { workflow: 'w1', screens: s.screens.map((x) => x.key), seen: { screens: Object.fromEntries(s.screens.map((x) => [x.key, x.fingerprint])), sheets: s.sheets.fingerprint } }; },
    log: () => execFileSync('git', ['-C', root, 'log', '--format=%s'], { encoding: 'utf8' }).trim().split('\n'),
    done: () => { if (saved === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = saved; rmSync(top, { recursive: true, force: true }); } };
  if (draft) p.draft();
  p.settle();
  return p;
}
const go = (p, more = {}, opts = {}) => startApproval(p.root, { ...p.seen(), device: 'this-computer', ...more }, { options: { browser: null }, ...opts });

test('a click approves every screen of the workflow, says that the canvas took it, and the next stage opens', async () => {
  const p = project();
  try {
    assert.deepEqual(canvasState(p.root).approvable, [{ workflow: 'w1', ready: true, why: null, screens: ['basket', 'pay'], check: 'none' }]);
    const gate = () => designGateRefusal({ index: p.index(), hasBrief: false, contract: p.contract(), slug: 'w1', missingBoards: missingDesignFiles(p.root, p.dir, p.contract()) });
    assert.match(gate(), /not settled/, 'a draft settles nothing');
    const r = go(p, { device: 'another-device' });
    assert.equal(r.started, true, r.reason);
    assert.equal(readClicks(p.root).w1.status, 'running');
    const end = await r.done;
    assert.deepEqual([end.status, end.version, end.next, end.remaining], ['done', 'v1', '/wf slice w1', []], end.reason);
    const c = p.contract();
    assert.deepEqual([c['direction-confirmed-by'], c['approval-device'], c['answered-at'], c.screens], ['canvas', 'another-device', r.run.at, ['basket', 'pay']]);
    assert.equal(gate(), null, 'the next stage opens');
    assert.deepEqual([p.index()['next-invocation'], p.index().status], ['/wf slice w1', 'active']);
    const a = readManifest(p.root).screens.basket.approvals[0];
    assert.deepEqual([a.by, a.device, a.commit], ['canvas', 'another-device', c['approval-commit']]);
    assert.deepEqual(p.log(), ['design: record the approval of w1', 'design: approve basket, pay for w1']);
    assert.deepEqual(canvasState(p.root).approvable, [], 'nothing waits after it');
    assert.equal(designNext(p.root, 'w1').step === 'ask', false, 'the stage asks no more');
  } finally { p.done(); }
});

test('a changed page, a changed sheet, another list of screens, a page that just changed, a blocking check and a missing draft are each refused, and commit nothing', async () => {
  const p = project({ draft: false });
  try {
    const refused = (re, more) => { const r = go(p, more); assert.equal(r.started, false); assert.match(r.reason, re); };
    assert.match(approvable(p.root, 'w1').why, /did not write the design contract/);
    refused(/did not write the design contract/);
    p.draft();
    const before = p.seen();
    writeFileSync(screenFile(p.root, 'pay'), readFileSync(screenFile(p.root, 'pay'), 'utf8').replace('Two items', 'Three items'));
    p.settle();
    refused(/pay changed since you looked/, before);
    writeFileSync(join(surfaceDir(p.root), 'tokens.css'), ':root { --new: 1px; }\n');
    p.settle();
    refused(/shared styles changed since you looked/, { seen: { ...p.seen().seen, sheets: before.seen.sheets } });
    refused(/The screens of w1 changed since you looked/, { screens: ['basket'] });
    refused(/changed since you looked/, { seen: undefined });
    utimesSync(screenFile(p.root, 'pay'), new Date(), new Date());
    refused(/changed a moment ago/);
    p.settle();
    writeChecks(p.root, { at: new Date().toISOString(), passed: 0, screens: ['basket', 'pay'], failures: [{ screen: 'basket', check: 'token', cause: '#123456', message: 'a raw colour', viewport: 'desktop', state: 'default' }] });
    assert.match(approvable(p.root, 'w1').why, /1 cause of the design system checks must be repaired first: #123456/);
    refused(/must be repaired first/);
    assert.throws(() => p.log(), 'no commit was made');
    assert.deepEqual(readClicks(p.root), {}, 'a refused click leaves no proof');
  } finally { p.done(); }
});

test('a page that changes between the click and the commit stops the approval', async () => {
  const p = project();
  try {
    const { seen } = p.seen();
    writeFileSync(screenFile(p.root, 'pay'), readFileSync(screenFile(p.root, 'pay'), 'utf8').replace('Two items', 'Nine items'));
    const r = await approveDesign(p.root, 'w1', { browser: null, click: { at: new Date().toISOString(), device: 'this-computer', screens: ['basket', 'pay'], seen } });
    assert.equal(r.ok, false);
    assert.match(r.reason, /pay changed since the person looked: nothing is approved/);
    assert.equal(existsSync(join(p.dir, '.design-approval.json')), false);
    assert.throws(() => p.log());
  } finally { p.done(); }
});

test('two clicks make one version, and the chat does not start a second approval beside the run', async () => {
  const p = project();
  try {
    const one = go(p);
    const two = go(p);
    assert.deepEqual([one.started, two.started, two.run.at], [true, false, one.run.at]);
    assert.match((await approveDesign(p.root, 'w1', { browser: null })).reason, /the canvas records an approval of these screens now/);
    assert.equal((await one.done).status, 'done');
    const three = go(p);
    assert.match(three.reason, /Nothing of w1 waits for an approval/);
    assert.equal(listVersions(p.root, 'w1').approved.length, 1);
  } finally { p.done(); }
});

test('an answer in the chat after a canvas approval makes no second version; a new draft and changed pages do', async () => {
  const p = project();
  try {
    await go(p).done;
    const later = new Date(Date.now() + 1000);
    appendAnswerEvent(p.root, { tool: 'AskUserQuestion', questions: [{ question: approvalQuestion('w1'), header: 'Design', answer: 'Approve' }] }, { now: later, session: process.env.WF_SESSION_ID });
    const r = await approveDesign(p.root, 'w1', { browser: null });
    assert.deepEqual([r.ok, r.already, r.version, r.next], [true, true, 'v1', '/wf slice w1'], r.reason);
    assert.equal(listVersions(p.root, 'w1').approved.length, 1);

    // An amend: the design is reopened, a page changes and the contract gets another text. The put keeps the approval fields.
    setFields(p.dir, '00-index.md', { 'progress.design': 'in-progress' });
    writeFileSync(screenFile(p.root, 'pay'), readFileSync(screenFile(p.root, 'pay'), 'utf8').replace('Two items', 'Four items'));
    p.settle();
    assert.equal(approvable(p.root, 'w1'), null, 'the old text is no new draft');
    writeDoc(p.dir, '02c-craft.md', { frontmatter: p.contract(), body: '# Contract of the amend\n' });
    assert.equal(approvable(p.root, 'w1').ready, true);
    assert.equal((await go(p).done).version, 'v2');
  } finally { p.done(); }
});

test('a run that stopped after its commit is ended by the next click or by the command, with one commit and one version', async () => {
  for (const way of ['click', 'command']) {
    const p = project();
    try {
      const { seen, screens } = p.seen();
      // The process ends after the commit: the pending file and the click stay.
      const at = new Date().toISOString();
      execFileSync('git', ['-C', p.root, 'add', '--', '.ai/design']);
      execFileSync('git', ['-C', p.root, 'commit', '-qm', 'design: approve basket, pay for w1']);
      const commit = execFileSync('git', ['-C', p.root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
      const pending = { answeredAt: at, answer: 'Approve', screens, at, by: 'canvas', device: 'this-computer', seen, commit };
      writeFileSync(join(p.dir, '.design-approval.json'), JSON.stringify(pending));
      writeClick(p.root, 'w1', { at, device: 'this-computer', screens, seen, status: 'running', serverPid: 2 ** 30 });
      assert.equal(readClicks(p.root).w1.status, 'stopped');
      assert.equal(approvable(p.root, 'w1').resume, true);
      const r = way === 'click' ? await go(p).done : await approveDesign(p.root, 'w1', { browser: null });
      assert.equal(way === 'click' ? r.status === 'done' : r.ok && r.resumed, true, r.reason);
      assert.deepEqual([p.contract()['approval-commit'], p.contract()['direction-confirmed-by'], p.contract()['answered-at']], [commit, 'canvas', at]);
      assert.equal(listVersions(p.root, 'w1').approved.length, 1);
      assert.equal(p.log().filter((x) => x.startsWith('design: approve')).length, 1);
    } finally { p.done(); }
  }
});

test('a run that stopped before its commit is refused once when a page changed since, and the next click starts again', async () => {
  const p = project();
  try {
    const { seen, screens } = p.seen();
    const at = new Date().toISOString();
    writeFileSync(join(p.dir, '.design-approval.json'), JSON.stringify({ answeredAt: at, answer: 'Approve', screens, at, by: 'canvas', device: 'this-computer', seen }));
    writeClick(p.root, 'w1', { at, device: 'this-computer', screens, seen, status: 'failed', reason: 'a lock' });
    writeFileSync(join(p.dir, '02-shape.md'), '---\nschema: sdlc/v1\ntype: shape\nslug: w1\nstatus: complete\n---\n## Design brief\n\nTwo screens.\n');
    assert.equal(designNext(p.root, 'w1').step, 'approve', 'the agent ends it with the command');
    writeFileSync(screenFile(p.root, 'pay'), readFileSync(screenFile(p.root, 'pay'), 'utf8').replace('Two items', 'Six items'));
    p.settle();
    assert.match((await approveDesign(p.root, 'w1', { browser: null })).reason, /pay changed since the person looked/);
    assert.notEqual(designNext(p.root, 'w1').step, 'approve');
    assert.equal(approvable(p.root, 'w1').resume, undefined);
    const end = await go(p).done;
    assert.deepEqual([end.status, end.version], ['done', 'v1'], end.reason);
  } finally { p.done(); }
});

test('a pending file that names the canvas with no click of that time approves nothing', async () => {
  const p = project();
  try {
    const at = new Date().toISOString();
    writeFileSync(join(p.dir, '.design-approval.json'), JSON.stringify({ answeredAt: at, answer: 'Approve', screens: ['basket', 'pay'], at, by: 'canvas', device: 'this-computer', ...p.seen() }));
    const r = await approveDesign(p.root, 'w1', { browser: null });
    assert.match(r.reason, /no new answer event/);
    assert.equal(p.contract()['answered-at'], undefined);
  } finally { p.done(); }
});

const call = (port, path, { method = 'GET', headers = {}, body = null } = {}) => new Promise((ok, no) => {
  const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => { let t = ''; res.on('data', (c) => { t += c; }); res.on('end', () => ok({ status: res.statusCode, json: JSON.parse(t) })); });
  req.on('error', no);
  req.end(body === null ? undefined : JSON.stringify(body));
});

test('the route needs the write token and a page of the canvas, refuses with the reason, and records on its worker', async () => {
  const p = project();
  const live = await listenDesignServer({ port: 0, hosts: ['127.0.0.1'], log: () => {} });
  try {
    const { port } = live;
    const good = { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}`, [WRITE_HEADER]: writeToken() };
    const post = (body, headers = good) => call(port, '/r/shop/approve', { method: 'POST', headers, body });
    const { [WRITE_HEADER]: _, ...noToken } = good;
    assert.equal((await post(p.seen(), noToken)).status, 403);
    assert.equal((await post(p.seen(), { ...good, referer: `http://127.0.0.1:${port}/r/shop/s/screens/basket.html` })).status, 403, 'a design page cannot approve');
    assert.equal((await post({ ...p.seen(), workflow: '../w1' })).status, 400);
    const old = await post({ ...p.seen(), seen: { screens: { basket: 'x', pay: 'y' }, sheets: 'z' } });
    assert.deepEqual([old.status, /changed since you looked/.test(old.json.reason)], [409, true]);
    const r = await post(p.seen());
    assert.equal(r.status, 202, r.json.reason);
    assert.deepEqual([r.json.run.status, r.json.run.device, r.json.run.seen], ['running', 'this-computer', undefined]);
    let run = null;
    const limit = Date.now() + 90_000;
    do { await new Promise((ok) => { setTimeout(ok, 100); }); run = (await call(port, '/r/shop/approvals.json')).json.w1; } while (run.status === 'running' && Date.now() < limit);
    assert.deepEqual([run.status, run.version], ['done', 'v1'], run.reason);
    assert.equal(p.contract()['direction-confirmed-by'], 'canvas');
  } finally {
    for (const s of live.servers) s.close();
    p.done();
  }
});

test('the device of a click is this computer for each of its own addresses, and a snapshot carries no approval', () => {
  const own = { eth: [{ address: '100.64.0.9' }] };
  const from = (remoteAddress) => deviceOf({ socket: { remoteAddress } }, own);
  assert.deepEqual([from('127.0.0.1'), from('::1'), from('::ffff:100.64.0.9'), from('100.64.0.10'), from(undefined)], ['this-computer', 'this-computer', 'this-computer', 'another-device', 'another-device']);
  const p = project();
  try { assert.doesNotMatch(snapshotHtml(p.root), /"approvable"/); } finally { p.done(); }
});
