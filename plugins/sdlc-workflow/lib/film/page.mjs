// The pages of a film in a headless browser: open one, take its facts, take its picture. The checks
// and the export share it.
import { availableParallelism } from 'node:os';

import { openBrowser } from '../design-check.mjs';

/**
 * The pages that draw side by side in one browser. A picture waits for the next frames of the
 * screen, about 45 ms, and that wait is most of its cost: several pages wait at the same time.
 */
export const PAGES = Math.max(1, Math.min(8, availableParallelism() - 2));

/** The address with `?export`: the film then keeps its own pixel size and ignores reduced motion. */
export function exportUrl(url) {
  const u = new URL(url);
  u.searchParams.set('export', '');
  return u.href;
}

/** Give the page the size of the film times `scale`. The film draws itself at that size with one transform, so its lines break in the same places. */
export async function sizePage(page, { width, height }, scale = 1) {
  await page.send('Emulation.setDeviceMetricsOverride', { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), deviceScaleFactor: 1, mobile: false });
  await page.evaluate(`film.setSize(${scale})`);
  await page.evaluate('new Promise((ok) => film.real.raf(() => film.real.raf(() => ok(true))))');
}

const FACTS = `film.ready.then(() => ({ width: film.width, height: film.height, fps: film.fps, duration: film.duration, poster: film.poster, cut: film.cut,
  scenes: film.scenes, cues: film.cues, captions: film.captions, knobs: film.knobs, cuts: film.cuts, sounds: film.sounds, problems: film.problems, pace: film.pace, motion: film.motion, canvas: !!document.querySelector('[data-film] canvas'),
  enters: [...document.querySelectorAll('[data-scene][data-enter]')].map((e) => [e.dataset.scene, Number(e.dataset.enter.split('/')[1] ?? .6)]) }))`;
export const readFacts = (page) => page.evaluate(FACTS);

/** Open a film in `page` for the checks or an export, and return its facts. */
export async function openFilm(page, url, { cut = null, knobs = null, captions = null } = {}) {
  const opened = await page.open(exportUrl(url), { width: 1920, height: 1080 });
  if (!(await page.evaluate('typeof window.film === "object" && typeof film.seek === "function"'))) {
    throw new Error(`${url} is not a film: window.film is missing${opened.ok ? '' : ', and the page did not load in time'}. Serve the page with lib/film/runtime.js in its <head>, before the scripts of the film.`);
  }
  const ready = await page.evaluate('film.ready');
  const facts = await readFacts(page);
  if (!ready || !facts.scenes.length) throw new Error(`The film cannot be drawn. ${facts.problems.map((p) => `${p.message} ${p.fix}`).join(' ')}`);
  for (const [id, value] of Object.entries(knobs ?? {})) await page.evaluate(`film.setKnob(${JSON.stringify(id)}, ${JSON.stringify(value)})`);
  if (cut && (await page.evaluate(`film.setCut(${JSON.stringify(cut)})`)) !== cut) throw new Error(`The film has no cut "${cut}". Its cuts are: ${facts.cuts.map((c) => c.id).join(', ')}.`);
  if (captions !== null) await page.evaluate(`film.setCaptions(${Boolean(captions)})`);
  return readFacts(page);
}

/** The picture at `t`, as base64. */
export async function shot(page, t, format = 'png') {
  await page.evaluate(`film.seek(${t})`);
  return (await page.send('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality: 95 } : {}), optimizeForSpeed: true })).data;
}

/** Run `job(page, i)` for 0 to `count` - 1, on the first page that is free. */
export async function spread(pages, count, job) {
  let next = 0, failed = null;
  await Promise.all(pages.map(async (page) => {
    while (next < count && !failed) { const i = next; next += 1; try { await job(page, i); } catch (e) { failed ??= e; } }
  }));
  if (failed) throw failed;
}

/** A browser for films with `pages` pages, or an error that says what to install. The caller closes it. */
export async function filmBrowser(root = process.cwd(), { pages = PAGES, ...options } = {}) {
  const b = await openBrowser(root, { pages, ...options });
  if (!b) throw new Error('No Chromium browser starts on this computer. Install Google Chrome, or run "npx playwright install chromium".');
  return b;
}

/** The HTML of a film with the runtime in front of its first script. It adds no line, so the line of an error stays the line of the file. */
export function withRuntime(html, src) {
  const tag = `<script src="${src}"></script>`;
  const end = /^\s*(?:<!doctype[^>]*>)?\s*(?:<html[^>]*>)?\s*(?:<head[^>]*>)?/i.exec(html)[0].length;
  return html.slice(0, end) + tag + html.slice(end);
}
