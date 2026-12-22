// Look at a version of an artifact in a hidden browser: does it load, does it fit a phone, does
// its script run under the sandbox. The browser gets the page from the same handler and with the
// same headers as the person does, on an address of this computer that closes with the check.
//
// The check also takes the pictures for the wall. They are files of this computer.
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { FRAME, lookOf, versionPage } from './artifact-page.mjs';
import { fileOf, listArtifacts, localDir, readHead, versionOf } from './artifacts.mjs';
import { lookMark } from './artifact-jobs.mjs';
import { lookProblems, pageShape } from './artifact-styles/lint.mjs';
import { openBrowser } from './design-check.mjs';
import { designHandler } from './design-server.mjs';
import { writeJson } from './design-surface.mjs';
import { checkFilm } from './film/checks.mjs';
import { filmBrowser } from './film/page.mjs';

/** The width at which a page of a kind is drawn on the wall. */
const NATURAL = { page: 860, checklist: 720, chart: 900, diagram: 1000, dashboard: 1200, diff: 1100, tool: 760, film: 1280, deck: 1280, board: 1280, sheet: 1280 };

export const pictureFile = (root, id, v, look, dark) => join(localDir(root, id), `wall-${v}-${lookMark(look)}-${dark ? 'dark' : 'light'}.webp`);

/** Serve the artifacts of one project to this computer. Returns `{ url(id, v, query), close }`. */
export async function serveProject(root) {
  const server = createServer(designHandler({ repos: () => [{ name: 'p', root }] }));
  await new Promise((ok, no) => { server.once('error', no); server.listen(0, '127.0.0.1', ok); });
  const { port } = server.address();
  return {
    url: (id, v, query = '') => `http://127.0.0.1:${port}/a/p/${id}/v/${v}/${query}`,
    close: () => new Promise((ok) => { server.close(ok); server.closeAllConnections?.(); }),
  };
}

const rest = (ms) => new Promise((ok) => setTimeout(ok, ms));
const media = (page, { dark, calm }) => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: dark ? 'dark' : 'light' }, { name: 'prefers-reduced-motion', value: calm ? 'reduce' : 'no-preference' }] });

// What runs in the page: the errors that the bridge collected, and what does not fit.
const LOOK = `(() => {
  const W = innerWidth, D = document, out = { errors: (window.__wf?.errors ?? []).slice(0, 12), wide: [], twins: [], small: [], empty: false };
  const name = (e) => window.__wf?.anchorOf ? (e.dataset?.key || window.__wf.anchorOf(e).selector) : e.tagName.toLowerCase();
  const scrolls = (e) => { for (let p = e.parentElement; p && p !== D.documentElement; p = p.parentElement) if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return true; return false; };
  if (D.documentElement.scrollWidth > W + 1) for (const e of D.body.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.width && r.right > W + 1 && !scrolls(e) && ![...e.children].some((c) => c.getBoundingClientRect().right > W + 1)) out.wide.push(name(e) + ' ends ' + Math.round(r.right - W) + ' px past the edge'); if (out.wide.length > 4) break; }
  const seen = new Set(); for (const e of D.querySelectorAll('[data-key]')) { if (!e.getClientRects().length) continue; if (seen.has(e.dataset.key) && !e.closest('svg') ) out.twins.push(e.dataset.key); seen.add(e.dataset.key); }
  out.twins = [...new Set(out.twins)].slice(0, 8);
  const small = new Set(); const walk = D.createTreeWalker(D.body, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n && small.size < 5; n = walk.nextNode()) { const e = n.parentElement; if (!n.data.trim() || !e || e.closest('svg,script,style,sup,sub') || !e.checkVisibility?.()) continue; if (parseFloat(getComputedStyle(e).fontSize) < 11) small.add(name(e)); }
  out.small = [...small];
  out.empty = !D.body.innerText.trim() && !D.querySelector('svg,img,video,canvas');
  out.film = typeof window.film === 'object'; out.keys = seen.size;
  return out;
})()`;

/**
 * Check a version: `{ ok, problems, warnings, pictures, skipped }`. A problem is what the person
 * would see broken. With no browser on this computer the check is skipped, and says so.
 */
export async function checkVersion(root, id, word = null, { pictures = true, film = true, open = openBrowser } = {}) {
  const head = readHead(root, id);
  const version = versionOf(root, id, word);
  const problems = [];
  const warnings = [];
  const made = versionPage(root, id, version, { bridge: true });
  for (const p of made.problems) problems.push(typeof p === 'string' ? p : [p.where ?? p.chart, p.message ?? p.text, p.fix].filter(Boolean).join(': '));
  const source = readFileSync(fileOf(root, id, version, 'index.html'), 'utf8');
  const recent = listArtifacts(root).filter((a) => a.id !== id).slice(0, 8).map((a) => { try { return { title: a.title, shape: pageShape(readFileSync(fileOf(root, a.id, versionOf(root, a.id), 'index.html'), 'utf8')) }; } catch { return null; } }).filter(Boolean);
  try { for (const p of lookProblems(source, { recent })) warnings.push(typeof p === 'string' ? p : [p.message, p.fix].filter(Boolean).join(' ')); } catch { /* advice only */ }
  const done = (more) => {
    const r = { ok: !problems.length, v: version.v, problems: [...new Set(problems)].slice(0, 25), warnings: [...new Set(warnings)].slice(0, 12), at: new Date().toISOString(), ...more };
    writeJson(join(localDir(root, id), `check-${version.v}.json`), r);
    return r;
  };
  const browser = await open(root);
  if (!browser) return done({ skipped: 'no browser starts on this computer: open the page and look at it' });
  const site = await serveProject(root);
  let taken = 0;
  try {
    const { look } = lookOf(head, version);
    const url = site.url(id, version.v);
    await media(browser, { dark: false, calm: true });
    for (const [width, height, where] of [[1280, 860, 'on a computer'], [390, 844, 'on a phone']]) {
      const r = await browser.open(url, { width, height });
      if (!r.ok) problems.push(`the page does not finish loading ${where}`);
      await rest(250);
      const p = await browser.evaluate(LOOK);
      for (const e of p.errors) problems.push(`${e.kind}: ${e.message}`);
      if (p.empty) problems.push(`the page shows nothing ${where}`);
      if (!p.film) for (const w of p.wide) problems.push(`${where}: ${w}`);
      if (width === 1280 && p.twins.length) warnings.push(`two parts have the same data-key: ${p.twins.join(', ')}. A comment finds only the first`);
      if (p.small.length && !p.film) warnings.push(`${where}, text under 11 px: ${p.small.join(', ')}`);
      if (width === 1280 && !p.keys && !p.film && head.kind !== 'deck') warnings.push('no part has a data-key: give one to each section, figure and card, so that a comment stays on its part and a change can move it');
    }
    if (pictures) {
      const natural = NATURAL[head.kind] ?? 860;
      const height = Math.round(natural / (FRAME[head.kind] ?? 0.78));
      for (const dark of look.mode ? [look.mode === 'dark'] : [false, true]) {
        await media(browser, { dark, calm: true });
        await browser.open(site.url(id, version.v, '?bare'), { width: natural, height });
        await browser.send('Emulation.setDeviceMetricsOverride', { width: natural, height, deviceScaleFactor: 0.8, mobile: false });
        // The picture is of the page: a control that says it has no viewer around it is left out.
        await browser.evaluate(`{ const s = document.createElement('style'); s.textContent = '.wfk-say{display:none!important}'; document.head.append(s); }`);
        await browser.evaluate('(window.film?.ready ?? Promise.resolve()).then(() => true)');
        await rest(200);
        const { data } = await browser.send('Page.captureScreenshot', { format: 'webp', quality: 84 });
        const bytes = Buffer.from(data, 'base64');
        mkdirSync(localDir(root, id), { recursive: true });
        // A page with one fixed mode looks the same for both kinds of reader.
        for (const d of look.mode ? [false, true] : [dark]) { writeFileSync(pictureFile(root, id, version.v, look, d), bytes); taken += 1; }
      }
      // The pictures of older versions are not shown any more.
      for (const n of readdirSync(localDir(root, id))) if (/^wall-/.test(n) && !n.startsWith(`wall-${version.v}-`)) rmSync(join(localDir(root, id), n), { force: true });
    }
    if (film && head.kind === 'film') {
      // Every frame of a film is looked at: a browser with several pages does it in a third of the time.
      const many = await filmBrowser(root);
      let r;
      try { r = await checkFilm(many, { url, source }); } finally { await many.close(); }
      for (const p of r.problems) (p.blocks || ['image', 'frame', 'order'].includes(p.kind) ? problems : warnings).push(`${p.kind}${p.at != null ? ` at ${p.at} s` : ''}${p.line ? `, line ${p.line}` : ''}: ${p.message} ${p.fix}`);
    }
    return done({ pictures: taken });
  } catch (e) {
    problems.push(`the check stopped: ${e.message}`);
    return done({ pictures: taken });
  } finally { await browser.close(); await site.close(); }
}

/** The last check of a version, or null. */
export const lastCheck = (root, id, v) => { const f = join(localDir(root, id), `check-${v}.json`); try { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null; } catch { return null; } };
