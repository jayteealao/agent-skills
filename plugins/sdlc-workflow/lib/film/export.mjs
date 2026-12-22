// The exports of a film: MP4, GIF, a still, a contact sheet, subtitles and a transcript, with no
// package and no ffmpeg. Several browsers draw the frames side by side, which is safe because the
// picture at t does not depend on the frames before it. One page encodes them in order.
//
// A film that flashes is never written: the check reads the frames that go into the file.
import { mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

import { checkBrowsers } from '../design-check.mjs';
import { screenTexts } from './checks.mjs';
import { FlashScan, flashProblems } from './flash.mjs';
import { gifWriter, paletteOf } from './gif.mjs';
import { aacEntry, avcEntry, mp4 } from './mp4.mjs';
import { PAGES, filmBrowser, openFilm, shot, sizePage, spread } from './page.mjs';
import { decodePng, shrink } from './png.mjs';
import { captionsSrt, transcript } from './words.mjs';

export { captionsSrt, transcript };

const ENCODER = pathToFileURL(fileURLToPath(new URL('./encoder.html', import.meta.url))).href;
export const KINDS = Object.freeze(['mp4', 'gif', 'png', 'sheet', 'srt', 'transcript']);
/** The browsers that draw side by side, each with several pages. More gives no speed: the encoder is then the slow part. */
const BROWSERS = availableParallelism() >= 12 ? 2 : 1;

const even = (n) => Math.max(2, Math.round(n / 2) * 2);
/** The H.264 level that holds the frame size and the rate. A level that is too low makes some players refuse the file. */
export function avcCodec(width, height, fps) {
  const blocks = Math.ceil(width / 16) * Math.ceil(height / 16), rate = blocks * fps;
  const [level] = [['1f', 3600, 108000], ['28', 8192, 245760], ['2a', 8704, 522240], ['33', 36864, 983040], ['34', 36864, 2073600]].find(([, size, speed]) => blocks <= size && rate <= speed) ?? ['34'];
  return `avc1.6400${level}`;
}

function write(out, data) {
  mkdirSync(dirname(out), { recursive: true });
  const part = `${out}.${process.pid}.part`;
  // A stopped export leaves the last good file.
  try { writeFileSync(part, data); renameSync(part, out); } catch (e) { rmSync(part, { force: true }); throw e; }
  return Buffer.byteLength(data);
}

function refuseFlash(spans, facts, kind) {
  if (!spans.length) return;
  const problems = flashProblems(spans, (t) => facts.scenes.findLast((s) => t >= s.start - 1e-9)?.id ?? null);
  throw Object.assign(new Error(`The ${kind} is not written: the film flashes. ${problems.map((p) => `Scene "${p.scene}": ${p.message} ${p.fix}`).join(' ')}`), { code: 'film-flash', problems });
}

/** The browser of the encoder: the first one on this computer that can write H.264. */
async function encoderFor(root, config, browser) {
  const tried = [];
  for (const candidate of browser ? [browser] : checkBrowsers(root)) {
    // Two builds of one browser can do the same, so one of each kind is enough.
    if (tried.includes(candidate.kind + candidate.from.replace(/[\d-]+$/, ''))) continue;
    tried.push(candidate.kind + candidate.from.replace(/[\d-]+$/, ''));
    const b = await filmBrowser(root, { browser: candidate, pages: 1 }).catch(() => null);
    if (!b) continue;
    try { await b.open(ENCODER, { width: 1600, height: 900 }); if (!config || await b.evaluate(`canEncode(${JSON.stringify(config)})`)) return b; } catch { /* the next browser */ }
    await b.close();
  }
  throw new Error('No browser on this computer can write H.264. Install Google Chrome, or export kind "gif".');
}

async function exportMp4(run) {
  const { facts, from, count, fps, out, root, onProgress } = run;
  const width = even(run.width ?? facts.width), height = even(width * facts.height / facts.width);
  const config = { codec: avcCodec(width, height, fps), width, height, fps, bitrate: Math.round(Math.min(40e6, Math.max(1.5e6, width * height * fps * 0.13))) };
  const k = 200 / Math.max(width, height), thumb = [Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k))];
  const seconds = count / fps, notes = [];
  // The drawing browsers start while the encoder starts.
  // A browser scales a <canvas> in one of two ways, and changes between them. So a film with one is
  // drawn at its own size, and the encoder scales the finished frame.
  const starting = run.pages(facts.canvas ? 1 : width / facts.width);
  let enc;
  try { enc = await encoderFor(root, config, run.browser); } catch (e) { await starting.catch(() => {}); throw e; }
  run.opened.push(enc);
  await enc.evaluate(`begin(${JSON.stringify({ ...config, thumb })}, (${FlashScan.toString()}))`);
  const pages = await starting;
  const samples = [];
  const collect = async () => { for (const [key, data] of await enc.evaluate('take()')) samples.push({ key, data: Buffer.from(data, 'base64'), dur: 512 }); };
  let done = 0;
  const sending = new Set();
  await spread(pages, count, async (page, i) => {
    const jpeg = await shot(page, from + i / fps, 'jpeg');
    const sent = enc.evaluate(`push(${i}, ${JSON.stringify(jpeg)})`).then((error) => {
      if (error) throw new Error(`the H.264 encoder stopped: ${error}`);
      done += 1;
      onProgress?.({ phase: 'frames', done, total: count });
    });
    sending.add(sent);
    sent.catch(() => {}).finally(() => sending.delete(sent));
    // The page draws the next frame while this one is encoded, but it does not run far ahead.
    if (sending.size > pages.length * 2) await sent;
    if (i % 120 === 119) await collect();
  });
  await Promise.all(sending);
  const end = await enc.evaluate('finish()');
  if (end.error || !end.config) throw new Error(`the H.264 encoder stopped: ${end.error ?? 'it gave no settings'}`);
  await collect();
  if (samples.length !== count) throw new Error(`the encoder gave ${samples.length} of ${count} frames`);
  refuseFlash(end.spans.map((s) => ({ ...s, from: s.from + from, to: s.to + from })), facts, 'MP4');
  const tracks = [{ kind: 'video', width, height, scale: fps * 512, entry: avcEntry(width, height, Buffer.from(end.config, 'base64'), end.space), samples }];
  if (facts.sounds.length) {
    onProgress?.({ phase: 'sound', done: 0, total: 1 });
    const s = await enc.evaluate(`sound(${JSON.stringify(facts.sounds)}, ${from}, ${seconds})`);
    if (s) tracks.push({ kind: 'audio', scale: 48000, skip: s.skip, entry: aacEntry(48000, 2, Buffer.from(s.config, 'base64')), samples: s.chunks.map((c) => ({ key: true, data: Buffer.from(c, 'base64'), dur: 1024 })) });
    else notes.push('This browser has no AAC encoder: the MP4 has no sound. Install Google Chrome for a film with sound.');
  }
  return { bytes: write(out, mp4(tracks)), frames: count, width, height, seconds, sound: tracks.length > 1, notes };
}

async function exportGif(run) {
  const { facts, from, count, fps, out, onProgress } = run;
  const want = Math.round(run.width ?? Math.min(640, facts.width));
  const high = Math.max(1, Math.round(want * facts.height / facts.width)), own = facts.canvas && want < facts.width;
  const pages = await run.pages(own ? 1 : want / facts.width);
  const take = async (page, t) => { const p = decodePng(Buffer.from(await shot(page, t), 'base64')); return own ? shrink(p, want, high) : p; };
  // One palette for the whole film: its colours come from pictures all along it.
  const picks = Math.min(24, count), samples = [];
  await spread(pages, picks, async (page, i) => { samples[i] = await take(page, from + Math.floor((i + 0.5) * count / picks) / fps); });
  const { width, height, channels } = samples[0];
  const gif = gifWriter({ width, height, palette: paletteOf(samples) });
  const k = Math.min(1, 200 / Math.max(width, height)), small = [Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k))];
  const scan = new FlashScan(small[0], small[1], 3);
  const ready = new Map();
  let next = 0;
  await spread(pages, count, async (page, i) => {
    ready.set(i, await take(page, from + i / fps));
    while (ready.has(next)) { const p = ready.get(next); ready.delete(next); scan.add(shrink(p, ...small).data, next / fps); gif.add(p, 1 / fps); next += 1; onProgress?.({ phase: 'frames', done: next, total: count }); }
  });
  refuseFlash(scan.spans().map((s) => ({ ...s, from: s.from + from, to: s.to + from })), facts, 'GIF');
  return { bytes: write(out, gif.end()), frames: gif.frames, width, height, seconds: count / fps, notes: [] };
}

async function exportPng(run) {
  const { facts, out } = run;
  const scale = (run.width ?? facts.width) / facts.width;
  const [page] = await run.pages(scale);
  const t = run.at ?? facts.poster;
  const data = Buffer.from(await shot(page, t), 'base64');
  return { bytes: write(out, data), frames: 1, width: data.readUInt32BE(16), height: data.readUInt32BE(20), at: t, notes: [] };
}

/** The moments of the contact sheet: each scene when its things are in, and five round each cut. */
export function sheetMoments(facts) {
  const enters = new Map(facts.enters ?? []);
  const r = (x) => Number(x.toFixed(3));
  const scenes = facts.scenes.map((s) => {
    const own = facts.cues.filter((c) => c.scene === s.id);
    const settled = Math.max(s.start + s.dur * 0.6, ...own.filter((c) => !['out', 'sfx'].includes(c.kind)).map((c) => c.end));
    const leaves = Math.min(s.start + s.dur, ...own.filter((c) => c.kind === 'out').map((c) => c.at));
    return { scene: s.id, title: s.title, t: r(Math.max(s.start, Math.min(settled, leaves - 0.05))), from: s.start, to: s.start + s.dur };
  });
  const cuts = facts.scenes.slice(1).map((s, i) => {
    const d = Math.min(1.5, enters.get(s.id) ?? 0);
    // A transition is shown while it runs; a plain cut is shown just before and just after.
    const steps = d > 0 ? [-0.1, d * 0.25, d * 0.5, d * 0.75, d + 0.1] : [-0.2, -0.1, 0, 0.1, 0.2];
    return { from: facts.scenes[i].id, to: s.id, at: s.start, times: steps.map((x) => r(Math.min(facts.duration, Math.max(0, s.start + x)))) };
  });
  return { scenes, cuts };
}

async function exportSheet(run) {
  const { facts, out, root, onProgress } = run;
  const total = Math.round(run.width ?? 1600), gap = 12;
  const wide = facts.width >= facts.height;
  const big = wide ? 3 : 5, cell = (n) => Math.floor((total - gap * (n + 1)) / n);
  const { scenes, cuts } = sheetMoments(facts);
  const moments = [...scenes.map((s) => s.t), ...cuts.flatMap((c) => c.times)];
  const pages = await run.pages(cell(big) / facts.width);
  const pictures = [];
  let done = 0;
  await spread(pages, moments.length, async (page, i) => { pictures[i] = await shot(page, moments[i], 'jpeg'); done += 1; onProgress?.({ phase: 'frames', done, total: moments.length }); });
  const text = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  let at = 0;
  const fig = (label, w) => { const src = pictures[at]; at += 1; return `<figure style="width:${w}px"><img src="data:image/jpeg;base64,${src}"><figcaption>${label}</figcaption></figure>`; };
  const html = `<style>body{margin:0;padding:${gap}px;width:${total - 2 * gap}px;background:#777;color:#fff;font:600 15px/1.3 system-ui,sans-serif}div{display:flex;flex-wrap:wrap;gap:${gap}px;margin-bottom:${gap}px}figure{margin:0}img{display:block;width:100%}figcaption{padding:3px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}h2{font-size:17px;margin:14px 0 6px}</style>
<div>${scenes.map((s) => fig(`${s.t.toFixed(2)} s · ${text(s.scene)} (${s.from.toFixed(1)}–${s.to.toFixed(1)})`, cell(big))).join('')}</div>${cuts.map((c) => `<h2>${text(c.from)} → ${text(c.to)}, at ${c.at.toFixed(2)} s</h2><div>${c.times.map((t) => fig(`${t.toFixed(2)} s`, cell(5))).join('')}</div>`).join('')}`;
  const board = await filmBrowser(root, { pages: 1, ...(run.browser ? { browser: run.browser } : {}) });
  run.opened.push(board);
  await board.open(ENCODER, { width: total, height: 900 });
  const height = await board.evaluate(`(document.body.innerHTML = ${JSON.stringify(html)}, Promise.all([...document.images].map((i) => i.decode())).then(() => Math.ceil(document.body.getBoundingClientRect().height)))`);
  await board.send('Emulation.setDeviceMetricsOverride', { width: total, height, deviceScaleFactor: 1, mobile: false });
  return { bytes: write(out, await board.screenshot()), frames: moments.length, width: total, height, moments: { scenes, cuts }, notes: [] };
}

/**
 * Write one export of the film at `url` to the file `out`. Returns `{ file, kind, bytes, frames, width, height, seconds, ms, notes }`.
 *
 * `kind`: mp4, gif, png, sheet, srt or transcript. `cut`: the id of a cut. `from`, `to`: seconds of
 * that cut (a png takes the picture at `from`, or the poster). `fps`: the film's own for an MP4, 12.5
 * for a GIF. `width`: pixels; the height follows. `knobs`: `{ <id>: value }`. `captions`: true puts
 * them in the picture. An error names what to change; a film that flashes gives `code: 'film-flash'`
 * and `problems`.
 */
export async function exportFilm({ url, out, kind = 'mp4', cut = null, from = null, to = null, fps = null, width = null, onProgress = null, knobs = null, captions = null, root = process.cwd(), browser = null, browsers = null }) {
  if (!KINDS.includes(kind)) throw new Error(`"${kind}" is not an export. Use one of ${KINDS.join(', ')}.`);
  if (width !== null && !(width >= 64 && width <= 3840)) throw new Error(`width ${width} is not from 64 to 3840 pixels.`);
  if (fps !== null && !(fps >= 1 && fps <= 60)) throw new Error(`fps ${fps} is not from 1 to 60.`);
  const file = resolve(out), began = performance.now(), opened = [];
  const options = { cut, knobs, captions };
  try {
    const one = { pages: ['mp4', 'gif', 'sheet'].includes(kind) ? PAGES : 1, ...(browser ? { browser } : {}) };
    const first = await filmBrowser(root, one);
    opened.push(first);
    const facts = await openFilm(first, url, options);
    if (kind === 'srt' || kind === 'transcript') {
      if (kind === 'transcript') facts.texts = await screenTexts(first, facts);
      if (kind === 'srt' && !facts.captions.length) throw new Error('The film has no captions. Add data-say="A line." to its scenes.');
      return { file, kind, bytes: write(file, kind === 'srt' ? captionsSrt(facts) : transcript(facts)), ms: Math.round(performance.now() - began), notes: [] };
    }
    const start = from ?? 0, end = Math.min(to ?? facts.duration, facts.duration);
    if (!(start >= 0 && start <= facts.duration && (kind === 'png' || end > start))) throw new Error(`from ${start} to ${end} is not a part of the film, which lasts ${facts.duration} s.`);
    const rate = fps ?? (kind === 'gif' ? 12.5 : facts.fps);
    const count = kind === 'mp4' || kind === 'gif' ? Math.max(1, Math.round((end - start) * rate)) : null;
    /** The pages that draw. A long film gets a second browser, because one browser puts its pictures together one by one. */
    const pages = async (scale) => {
      const n = count >= 240 ? browsers ?? BROWSERS : 1;
      const more = await Promise.all(Array.from({ length: n - 1 }, async () => {
        const b = await filmBrowser(root, one).catch(() => null);
        if (b) opened.push(b);
        return b?.pages ?? [];
      }));
      const list = [...first.pages, ...more.flat()];
      await Promise.all(list.map(async (p, i) => { if (i) await openFilm(p, url, options); await sizePage(p, facts, scale); }));
      return list;
    };
    const run = { facts, from: start, count, fps: rate, width, out: file, root, onProgress, browser, opened, pages, at: from };
    const made = await { mp4: exportMp4, gif: exportGif, png: exportPng, sheet: exportSheet }[kind](run);
    return { file, kind, ...made, ms: Math.round(performance.now() - began) };
  } finally {
    await Promise.all(opened.map((b) => b.close().catch(() => {})));
  }
}
