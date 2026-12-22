// The design server behind Tailscale Serve: which entry is ours, whose request it is, and what a
// forged header does.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { forwardedFor, loginOf, ownerLogin, readServe, serveClash, serveCommand, serveEntry, viaFunnel, viaServe } from '../../../lib/tailscale-serve.mjs';
import { deviceOf, hostAllowed, setServe, writeAllowed, writeToken, WRITE_HEADER } from '../../../lib/design-server.mjs';

const status = (web, tcp = { 4711: { HTTPS: true }, 443: { HTTPS: true } }, more = {}) => ({ TCP: tcp, Web: web, ...more });
const at = (key, proxy, path = '/') => ({ [key]: { Handlers: { [path]: { Proxy: proxy } } } });
const HOST = 'dragon.tail1.ts.net:4711';
const ENTRY = { host: HOST, url: `https://${HOST}/`, funnel: false };

test('the entry of the server is the HTTPS port whose root leads to its port', () => {
  assert.deepEqual(serveEntry(status(at(HOST, 'http://127.0.0.1:4711')), 4711), ENTRY);
  assert.deepEqual(serveEntry(status(at('dragon.tail1.ts.net:443', 'http://localhost:4711')), 4711).host, 'dragon.tail1.ts.net', 'a browser sends no port for 443');
  assert.equal(serveEntry(status(at(HOST, 'http://127.0.0.1:7417')), 4711), null, 'the entry of another app');
  assert.equal(serveEntry(status(at(HOST, 'http://127.0.0.1:4711', '/wf')), 4711), null, 'a path below the root breaks the addresses of the pages');
  assert.equal(serveEntry(status(at(HOST, 'http://127.0.0.1:4711'), { 4711: { HTTP: true } }), 4711), null, 'a plain HTTP entry');
  assert.equal(serveEntry(status(at(HOST, 'http://10.0.0.5:4711')), 4711), null, 'another computer');
  assert.equal(serveEntry(status(at(HOST, 'http://127.0.0.1:4711'), undefined, { AllowFunnel: { [HOST]: true } }), 4711).funnel, true);
  for (const bad of [null, {}, { Web: [] }, { Web: { x: null } }]) assert.equal(serveEntry(bad, 4711), null);
  assert.equal(serveClash(status(at(HOST, 'http://127.0.0.1:9999')), 4711), 'http://127.0.0.1:9999');
  assert.equal(serveClash(status(at(HOST, 'http://127.0.0.1:4711')), 4711), null);
  assert.equal(serveCommand(4711), 'tailscale serve --bg --https=4711 http://127.0.0.1:4711');
});

test('the owner is the login of this computer, and a tagged computer has none', () => {
  // An id of the real length, which a number of JavaScript cannot hold.
  const real = '{"Self":{"UserID": 58392017465839201},"User":{"58392017465839201":{"LoginName":"ann@example.com"}}}';
  assert.equal(readServe(4711, { run: (_, a) => ({ status: 0, stdout: a[0] === 'serve' ? JSON.stringify(status(at(HOST, 'http://127.0.0.1:4711'))) : real }) }).owner, 'ann@example.com');
  const s = { Self: { UserID: 7 }, User: { 7: { LoginName: 'Ann@Example.com' }, 8: { LoginName: 'bob@example.com' } } };
  assert.equal(ownerLogin(s), 'ann@example.com');
  assert.equal(ownerLogin({ ...s, Self: { UserID: 7, Tags: ['tag:server'] } }), null);
  assert.equal(ownerLogin({ Self: { UserID: 7 } }), null);
  const calls = [];
  const run = (_, args) => { calls.push(args.join(' ')); return { status: 0, stdout: JSON.stringify(args[0] === 'serve' ? status(at(HOST, 'http://127.0.0.1:4711')) : s) }; };
  assert.deepEqual(readServe(4711, { run }), { entry: ENTRY, owner: 'ann@example.com', clash: null });
  assert.deepEqual(calls, ['serve status --json', 'status --json']);
  assert.deepEqual(readServe(4711, { run: () => ({ error: new Error('no tailscale') }) }), { entry: null, owner: null, clash: null });
});

const req = (headers, { from = '127.0.0.1', port = 4711 } = {}) => ({ headers, socket: { remoteAddress: from, localAddress: '127.0.0.1', localPort: port } });

test('the name of the entry counts on a connection from this computer only, and no other tailnet name does', () => {
  assert.equal(hostAllowed(req({ host: HOST }), ENTRY), true);
  assert.equal(hostAllowed(req({ host: HOST.toUpperCase() }), ENTRY), true);
  assert.equal(hostAllowed(req({ host: HOST }), null), false, 'no entry: the name is refused as before');
  assert.equal(hostAllowed(req({ host: HOST }, { from: '100.64.0.9' }), ENTRY), false, 'a device that calls the server past Serve');
  assert.equal(hostAllowed(req({ host: 'evil.tail1.ts.net:4711' }), ENTRY), false);
  assert.equal(hostAllowed(req({ host: 'dragon.tail1.ts.net' }), ENTRY), false, 'another port');
  assert.equal(hostAllowed(req({ host: '127.0.0.1:4711' }), ENTRY), true);
  assert.equal(viaFunnel(req({ 'tailscale-funnel-request': '?1' })), true);
  assert.equal(viaServe(req({ host: '127.0.0.1:4711' }), ENTRY), false);
});

test('behind Serve the device is the forwarded address, and only there', () => {
  const own = { eth: [{ address: '100.64.0.1' }] };
  assert.equal(deviceOf(req({ host: HOST, 'x-forwarded-for': '100.64.0.9' }), own, ENTRY), 'another-device');
  assert.equal(deviceOf(req({ host: HOST, 'x-forwarded-for': '100.64.0.1' }), own, ENTRY), 'this-computer');
  assert.equal(deviceOf(req({ host: '127.0.0.1:4711', 'x-forwarded-for': '100.64.0.9' }), own, ENTRY), 'this-computer', 'a forged header on a direct call says nothing');
  assert.equal(forwardedFor(req({ 'x-forwarded-for': '1.2.3.4, 100.64.0.9' })), '100.64.0.9', 'the last address is the one that Serve wrote');
});

test('behind Serve only the login of the owner writes', () => {
  const write = (more) => req({ host: HOST, origin: `https://${HOST}`, 'content-type': 'application/json', [WRITE_HEADER]: writeToken(), ...more });
  const on = { entry: ENTRY, owner: 'ann@example.com' };
  assert.equal(writeAllowed(write({ 'tailscale-user-login': 'Ann@example.com' }), on), null);
  assert.match(writeAllowed(write({ 'tailscale-user-login': 'bob@example.com' }), on), /only the owner/);
  assert.match(writeAllowed(write({}), on), /only the owner/, 'a tagged device has no login');
  assert.match(writeAllowed(write({ 'tailscale-user-login': 'ann@example.com' }), { entry: ENTRY, owner: null }), /does not know/);
  assert.match(writeAllowed(write({ 'tailscale-user-login': 'ann@example.com', referer: `https://${HOST}/a/shop/x/v/1/index.html` }), on), /not from a design page/, 'a page of an artifact never writes');
  assert.equal(loginOf(req({ 'tailscale-user-login': ' ' })), null);
  assert.equal(setServe({ entry: ENTRY }), true);
  assert.equal(setServe({ entry: ENTRY }), false, 'the same address is no change');
  assert.equal(setServe(null), true);
});
