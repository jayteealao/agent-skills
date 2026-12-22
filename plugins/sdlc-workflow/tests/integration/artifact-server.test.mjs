// The routes of the artifacts on the design server: what a page may do, who may write, and how a
// comment and a request go in and come out. The server listens on 127.0.0.1 with a free port.
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';

import { WRITE_HEADER, listenDesignServer, writeToken } from '../../lib/design-server.mjs';
import { registerRepo } from '../../lib/design-surface.mjs';
import { publish, versionsOf } from '../../lib/artifacts.mjs';
import { answerThread, readThreads } from '../../lib/page-comments.mjs';

let top; let root; let live; let port; let id; let home;
const raw = (path, { method = 'GET', headers = {}, body = null } = {}) => new Promise((ok, no) => {
  const req = request({ host: '127.0.0.1', port, path, method, headers }, (res) => { const c = []; res.on('data', (x) => c.push(x)); res.on('end', () => ok({ status: res.statusCode, headers: res.headers, text: Buffer.concat(c).toString('utf8') })); });
  req.on('error', no); if (body !== null) req.write(body); req.end();
});
const post = (path, value, headers = {}) => raw(path, { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://127.0.0.1:${port}`, [WRITE_HEADER]: writeToken(), ...headers }, body: JSON.stringify(value) });
const files = (body) => new Map([['index.html', Buffer.from(`<!doctype html><title>T</title><main><h1>${body}</h1></main>`)], ['data.csv', Buffer.from('a,b\n1,2\n3,4\n')]]);

before(async () => {
  home = process.env.SDLC_HOME; top = mkdtempSync(join(tmpdir(), 'artifact-server-')); process.env.SDLC_HOME = join(top, 'home');
  root = join(top, 'shop'); mkdirSync(root); registerRepo(root);
  id = publish(root, { title: 'Costs', files: files('Costs fell'), capabilities: ['state'] }).id;
  live = await listenDesignServer({ port: 0, hosts: ['127.0.0.1'] }); port = live.port;
});
after(async () => {
  for (const s of live?.servers ?? []) { s.closeAllConnections?.(); await new Promise((ok) => s.close(ok)); }
  if (home === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = home;
  rmSync(top, { recursive: true, force: true, maxRetries: 5 });
});

test('the room, its list and a page: only the page is sandboxed, and it holds no token', async () => {
  assert.equal((await raw('/a/shop')).status, 301);
  const room = await raw('/a/shop/');
  assert.equal(room.status, 200);
  assert.doesNotMatch(room.headers['content-security-policy'], /sandbox/);
  const list = JSON.parse((await raw('/a/shop/list.json')).text);
  assert.deepEqual(list.items.map((x) => [x.id, x.n, x.isNew]), [[id, 1, true]]);
  const page = await raw(`/a/shop/${id}/v/1/`);
  assert.equal(page.status, 200);
  assert.match(page.headers['content-security-policy'], /^sandbox allow-scripts;/);
  assert.equal(page.text.includes(list.writeToken), false);
  assert.match(page.text, /Costs fell/);
  assert.match((await raw('/')).text, /href="\/a\/shop\/"/);
});

test('a file of a version is served by parts, and nothing outside the version is', async () => {
  const at = `/a/shop/${id}/v/1/`;
  const part = await raw(`${at}data.csv`, { headers: { range: 'bytes=0-2' } });
  assert.deepEqual([part.status, part.text], [206, 'a,b']);
  for (const bad of ['..%2f..%2fhead.json', '%2e%2e/head.json', '.wf.json', 'nothing.csv', '..%5c..%5chead.json']) assert.notEqual((await raw(at + bad)).status, 200, bad);
  assert.equal((await raw(`/a/shop/${id}/v/9/`)).status, 404);
  assert.equal((await raw('/a/none/')).status, 404);
  assert.notEqual((await raw('/artifact/..%2froom.js')).status, 200);
});

test('only a page of this server with the token writes', async () => {
  const at = `/a/shop/${id}/comments`;
  const add = { do: 'add', thread: 'c-0009', text: 'x' };
  assert.equal((await post(at, add, { [WRITE_HEADER]: 'wrong' })).status, 403);
  assert.equal((await post(at, add, { origin: 'http://evil.test' })).status, 403);
  assert.equal((await post(at, add, { origin: 'null' })).status, 403, 'a sandboxed page has the origin null');
  assert.deepEqual(readThreads(root, id), []);
});

test('a comment goes in, is sent, and its answer comes back with the new version', async () => {
  const at = `/a/shop/${id}/comments`;
  assert.equal((await post(at, { do: 'add', thread: 'c-0001', text: 'Say how much', anchor: { label: 'Title' } })).status, 200);
  const sent = JSON.parse((await post(at, { do: 'send' })).text);
  assert.deepEqual([sent.sent, sent.delivery.state], [['c-0001'], 'none']);
  const v = publish(root, { id, files: files('Costs fell by 12%'), note: 'Says how much' });
  answerThread(root, id, '1', { text: 'It says 12% now.', version: v.v });
  const state = await raw(`/a/shop/${id}/state.json`);
  assert.match(state.text, /It says 12% now/);
  const back = JSON.parse((await post(`/a/shop/${id}/restore`, { version: '1' })).text);
  assert.equal(back.ok, true);
  assert.equal(versionsOf(root, id).length, 3, 'to go back makes a new version');
});

test('a look changes with no new version, and a title or the wall too', async () => {
  const before = versionsOf(root, id).length;
  assert.equal((await post(`/a/shop/${id}/look`, { look: { style: 'monograph', accent: 2, evil: 'x' } })).status, 200);
  assert.doesNotMatch((await raw(`/a/shop/${id}/state.json`)).text, /evil/);
  await post(`/a/shop/${id}/title`, { title: 'What it costs' });
  await post(`/a/shop/${id}/archive`, { archived: true });
  assert.deepEqual(JSON.parse((await raw('/a/shop/list.json')).text).items, []);
  await post(`/a/shop/${id}/archive`, { archived: false });
  assert.equal(JSON.parse((await raw('/a/shop/list.json')).text).items[0].title, 'What it costs');
  assert.equal(versionsOf(root, id).length, before);
});

test('a page keeps its state by the viewer only within what it was published for', async () => {
  const call = async (method, params) => post(`/a/shop/${id}/call`, { method, params });
  assert.equal((await call('state.set', { key: 'choice', value: 'b' })).status, 200);
  assert.match((await call('state.get', { key: 'choice' })).text, /"b"/);
  assert.notEqual((await call('data.put', { key: 'x', id: 'a', value: 1 })).status, 200);
  assert.notEqual((await call('query', { name: 'workflows' })).status, 200);
});

test('a request for an artifact hangs on the wall until the agent makes it', async () => {
  assert.equal((await post('/a/shop/ask', { text: '  ' })).status, 400);
  const r = JSON.parse((await post('/a/shop/ask', { text: 'The last ten runs, as a chart', kind: 'chart' })).text);
  const row = () => raw('/a/shop/list.json').then((x) => JSON.parse(x.text).items.find((i) => i.id === r.id));
  assert.deepEqual([(await row()).asked, (await row()).working], [true, false]);
  publish(root, { id: r.id, files: files('Ten runs') });
  assert.equal((await row()).asked, undefined);
});

test('an open room hears of an item that another process writes', async () => {
  const { stampsOf } = await import('../../lib/artifact-server.mjs');
  const { putItem } = await import('../../lib/page-data.mjs');
  putItem(root, id, 'steps', 'one', { done: false }, 'agent');
  const was = stampsOf(root).get(id);
  await new Promise((ok) => setTimeout(ok, 30));
  putItem(root, id, 'steps', 'two', { done: true }, 'agent');
  assert.notEqual(stampsOf(root).get(id), was);
});
