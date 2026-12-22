// The viewer in a real browser, with the real server: an open page follows the agent.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = mkdtempSync(join(tmpdir(), 'wf-viewer-home-'));
process.env.SDLC_HOME = HOME;
const { checkBrowser, openBrowser } = await import('../../lib/design-check.mjs');
const { designHandler } = await import('../../lib/design-server.mjs');
const { publish } = await import('../../lib/artifacts.mjs');
const { putItem } = await import('../../lib/page-data.mjs');

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const skip = checkBrowser(ROOT) ? false : 'no browser on this computer';
const root = mkdtempSync(join(tmpdir(), 'wf-viewer-'));
const page = (title) => new Map([['index.html', Buffer.from(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body><h1 data-key="title">${title}</h1><wf-live data="build" data-key="steps"><ul><template><li>{{name}}: {{state}}</li></template></ul></wf-live></body></html>`)]]);
let server; let b;
before(async () => {
  if (skip) return;
  server = createServer(designHandler({ repos: () => [{ name: 'proj', root }] }));
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  b = await openBrowser(ROOT);
});
after(async () => { try { await b?.close(); } finally { server?.closeAllConnections?.(); server?.close(); rmSync(root, { recursive: true, force: true }); rmSync(HOME, { recursive: true, force: true }); } });

/** The text of the one page that the viewer shows. */
async function shown() {
  const { frameTree } = await b.send('Page.getFrameTree');
  // The wall behind the viewer has small pictures of the pages in frames of their own.
  const frames = (frameTree.childFrames ?? []).filter((f) => /\/v\//.test(f.frame.url) && !f.frame.url.endsWith('?bare'));
  if (frames.length !== 1) return '';
  const { executionContextId: contextId } = await b.send('Page.createIsolatedWorld', { frameId: frames[0].frame.id });
  return (await b.send('Runtime.evaluate', { contextId, expression: 'document.querySelector("h1")?.textContent + " | " + [...document.querySelectorAll("li")].map((e) => e.textContent).join(", ")', returnByValue: true })).result.value;
}
async function until(want) {
  let got; const end = Date.now() + 8000;
  while (Date.now() < end) { try { got = await shown(); } catch { got = 'between two pages'; } if (got === want) return; await new Promise((ok) => setTimeout(ok, 100)); }
  assert.equal(got, want);
}

test('an open page follows the rows and the versions of the agent, and a new version has its rows at once', { skip }, async () => {
  const { id } = publish(root, { title: 'The build', kind: 'dashboard', files: page('It runs') });
  putItem(root, id, 'build', 'a', { name: 'Test', state: 'running' }, 'agent');
  await b.open(`http://127.0.0.1:${server.address().port}/a/proj/#${id}`, { width: 1100, height: 700 });
  await until('It runs | Test: running');
  putItem(root, id, 'build', 'a', { state: 'done' }, 'agent');
  await until('It runs | Test: done');
  publish(root, { id, files: page('It is done') });
  await until('It is done | Test: done');
});
