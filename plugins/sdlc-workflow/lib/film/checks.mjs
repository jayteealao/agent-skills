// The checks of a film, before a person sees it and before an export. Each problem names the line
// or the cue as it is written in the file, and says what to write in its place.
//
// They find what can be measured: a line that is too short on the screen, a stretch where nothing
// moves, small text, text out of the frame or on other text, an empty stretch, a flash, a knob that
// does nothing, and a picture that depends on more than the time. They do not see an ugly frame:
// for that there is the contact sheet. The limits for reading time, still stretches and text size
// follow HyperFrames (Apache-2.0); see skills/wf/artifact/CREDITS.md.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FlashScan, flashProblems } from './flash.mjs';
import { openFilm, shot, sizePage, spread } from './page.mjs';
import { decodePng } from './png.mjs';

/** The limits. `small` is a share of the short side of the frame: 28 px of 1080. */
export const LIMITS = Object.freeze({ still: 3, blank: 0.5, small: 0.026, last: 2, step: 0.1, overlap: 0.2 });
/** The seconds that a line of `n` words needs on the screen. */
export const readingTime = (n) => (n <= 2 ? 0.4 : 0.75 * (0.5 + 0.3 * n));
export const countWords = (text) => (/[\u3040-\u30ff\u3400-\u9fff]/.test(text) ? [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].filter((s) => s.isWordLike).length : (text.match(/[\p{L}\p{N}][^\s]*/gu) ?? []).length);
const r2 = (n) => Number(n.toFixed(2));
const up = (n) => (Math.ceil(n * 10 - 1e-6) / 10);
const clip = (s, n = 48) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/* ---------- in the page ---------- */

// Runs in the page. It draws the film from `from` to `to` and notes each block of text: when it can
// be read, how large it is, and where it leaves the frame or meets other text.
function measureText({ from, to, step }) {
  const root = document.querySelector('[data-film]');
  const F = root.getBoundingClientRect(), k = F.width / film.width || 1;
  const svgText = (el) => el.namespaceURI === 'http://www.w3.org/2000/svg';
  const blocks = new Map();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.data.trim() || node.parentElement.closest('script,style,template,title,desc,defs,[data-decor],[data-film-captions]')) continue;
    let owner = node.parentElement;
    // Words and inline marks belong to the line that holds them.
    while (owner.parentElement && owner.parentElement !== root && !owner.matches('[data-scene]') && (owner.dataset?.filmWord !== undefined || owner.tagName === 'tspan' || (!svgText(owner) && getComputedStyle(owner).display === 'inline'))) owner = owner.parentElement;
    if (!blocks.has(owner)) blocks.set(owner, { el: owner, nodes: [], scene: owner.closest('[data-scene]')?.dataset.scene ?? null, runs: [], out: null, meets: new Map(), size: 0, count: !!owner.closest('[data-count]') });
    // The element and not its text node: a count writes a new text node.
    if (!blocks.get(owner).nodes.includes(node.parentElement)) blocks.get(owner).nodes.push(node.parentElement);
  }
  const styles = new Map();
  const look = (el) => {
    if (styles.has(el)) return styles.get(el);
    const c = getComputedStyle(el);
    let o = c.visibility === 'hidden' || c.display === 'none' ? 0 : Number(c.opacity);
    // Text under a blur or behind a wipe cannot be read yet.
    const blur = /blur\(([\d.]+)px\)/.exec(c.filter);
    if (blur && Number(blur[1]) > 3) o = 0;
    const cut = /^inset\(([^)]*)\)/.exec(c.clipPath);
    if (cut) { const v = cut[1].split(/\s+round\s+/)[0].split(/\s+/).map((x) => (x.endsWith('%') ? parseFloat(x) / 100 : 0)); const [t, r = t, b = t, l = r] = v; if ((1 - Math.max(0, l) - Math.max(0, r)) * (1 - Math.max(0, t) - Math.max(0, b)) < 0.9) o = 0; }
    const above = el === root || !el.parentElement ? 1 : look(el.parentElement);
    // `visibility` is read as it is, since a child can turn it on again; opacity goes down the tree.
    const value = o * above;
    styles.set(el, value);
    return value;
  };
  const range = document.createRange();
  const last = Math.round((to - from) / step);
  for (let i = 0; i <= last; i += 1) {
    const t = Math.min(to, from + i * step);
    film.seek(t); styles.clear();
    const shown = [...film.scenes].filter((s) => { const el = document.querySelector(`[data-scene="${CSS.escape(s.id)}"]`); return el.style.visibility === 'visible'; }).length;
    const seen = [];
    for (const b of blocks.values()) {
      if (b.nodes.some((n) => look(n) < 0.5)) continue;
      // The box of a line holds the room above and below its letters: about a fifth on each side is empty.
      let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
      for (const n of b.nodes) { range.selectNodeContents(n); for (const r of range.getClientRects()) { if (!r.width || !r.height) continue; const trim = r.height * 0.22; x1 = Math.min(x1, r.left); y1 = Math.min(y1, r.top + trim); x2 = Math.max(x2, r.right); y2 = Math.max(y2, r.bottom - trim); } }
      if (x2 <= x1) continue;
      const box = [(x1 - F.left) / k, (y1 - F.top) / k, (x2 - F.left) / k, (y2 - F.top) / k];
      const run = b.runs.at(-1);
      if (run && t - run[1] < step * 1.5) run[1] = t; else b.runs.push([t, t]);
      // The largest text of the block, as it is on the screen: a scale or the size of the drawing counts.
      const el = b.nodes[0], m = svgText(el) ? el.getScreenCTM?.() : null;
      const grow = m ? Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) / k : 1;
      b.size = Math.max(b.size, ...b.nodes.map((n) => parseFloat(getComputedStyle(n).fontSize) * grow));
      if (shown > 1) continue;                    // a scene that slides in is out of the frame on purpose
      const off = Math.max(-box[0], -box[1], box[2] - film.width, box[3] - film.height);
      if (off > 1.5) { b.out ??= { at: t, n: 0, px: 0 }; b.out.n += 1; b.out.px = Math.max(b.out.px, Math.round(off)); }
      for (const other of seen) {
        if (other.b.el.contains(b.el) || b.el.contains(other.b.el)) continue;
        const w = Math.min(box[2], other.box[2]) - Math.max(box[0], other.box[0]), h = Math.min(box[3], other.box[3]) - Math.max(box[1], other.box[1]);
        if (w <= 0 || h <= 0) continue;
        const area = (q) => (q[2] - q[0]) * (q[3] - q[1]);
        const part = w * h / Math.min(area(box), area(other.box));
        const meet = b.meets.get(other.b) ?? { at: t, n: 0, part: 0 };
        if (part > 0.2) { meet.n += 1; meet.part = Math.max(meet.part, part); b.meets.set(other.b, meet); }
      }
      seen.push({ b, box });
    }
  }
  const textOf = (b) => film.wordsOf(b.el);
  return [...blocks.values()].map((b) => ({ text: textOf(b), scene: b.scene, tag: b.el.tagName.toLowerCase(), count: b.count, runs: b.runs, size: Math.round(b.size * 10) / 10, out: b.out, meets: [...b.meets].map(([o, m]) => ({ text: textOf(o), ...m })) }));
}

const measure = async (page, facts, step = LIMITS.step) => page.evaluate(`(${measureText.toString()})(${JSON.stringify({ from: 0, to: facts.duration, step })})`);

/** The words that each scene shows, for the transcript: `{ <scene>: [lines] }`. */
export async function screenTexts(page, facts) {
  const out = {};
  for (const b of await measure(page, facts, 0.25)) if (b.scene && b.runs.length && !(out[b.scene] ??= []).includes(b.text)) out[b.scene].push(b.text);
  return out;
}

/* ---------- the rules, on what was measured ---------- */

/** The problems of the text of one cut. Pure: `blocks` come from the page. */
export function textProblems(blocks, facts, { cut = null } = {}) {
  const out = [];
  const short = Math.min(facts.width, facts.height), where = cut && cut !== 'full' ? ` in the cut "${cut}"` : '';
  const sceneOf = (id) => facts.scenes.find((s) => s.id === id);
  const live = blocks.filter((b) => !b.scene || sceneOf(b.scene));
  // One line that stays over a cut, written in both scenes, is read as one.
  const spans = (b) => {
    const runs = live.filter((x) => x.text === b.text).flatMap((x) => x.runs).sort((p, q) => p[0] - q[0]);
    const joined = [];
    for (const [a, z] of runs) { const l = joined.at(-1); if (l && a - l[1] <= LIMITS.step * 1.6) l[1] = Math.max(l[1], z); else joined.push([a, z]); }
    return joined;
  };
  const lastStart = Math.max(0, ...live.filter((b) => b.runs.length).map((b) => b.runs.at(-1)[0]));
  for (const b of live) {
    const name = `"${clip(b.text)}"`, scene = sceneOf(b.scene), start = scene?.start ?? 0;
    const base = { scene: b.scene, blocks: false, source: b.text };
    if (!b.runs.length) { out.push({ ...base, kind: 'unread', at: start, message: `The line ${name} in scene "${b.scene}"${where} is never on the screen.`, fix: 'Start its data-in earlier, take off what hides it, or remove the line.' }); continue; }
    const best = spans(b).reduce((m, r) => (r[1] - r[0] > m[1] - m[0] ? r : m));
    const got = best[1] - best[0] + LIMITS.step, words = countWords(b.text);
    const need = b.runs.at(-1)[0] >= lastStart - 1e-6 && words > 2 ? Math.max(LIMITS.last, readingTime(words)) : readingTime(words);
    if (got < need - LIMITS.step) out.push({ ...base, kind: 'unread', at: r2(best[0]), message: `The line ${name} in scene "${b.scene}"${where} can be read for ${got.toFixed(1)} s; its ${words} words need ${need.toFixed(1)} s.`, fix: `Give the scene data-dur="${up((scene?.dur ?? 0) + need - got)}"${where ? ` (in the cut: "${b.scene}/${up((scene?.dur ?? 0) + need - got)}")` : ''}, start the line ${(need - got).toFixed(1)} s sooner, or use fewer words.` });
    if (b.size && b.size < short * LIMITS.small - 0.5) out.push({ ...base, kind: 'small', at: r2(b.runs[0][0]), message: `The line ${name} in scene "${b.scene}" is ${b.size} px high in a frame of ${facts.width}x${facts.height}.`, fix: `Make it ${Math.ceil(short * LIMITS.small)} px or more. Text that is only a picture of text gets data-decor.` });
    if (b.out && b.out.n * LIMITS.step >= 0.2) out.push({ ...base, kind: 'frame', at: r2(b.out.at), message: `The line ${name} in scene "${b.scene}" goes ${b.out.px} px out of the frame.`, fix: `Move it ${b.out.px + Math.round(short * 0.04)} px inward, make it smaller, or give it a max-width.` });
    for (const m of b.meets) if (m.n * LIMITS.step >= 0.3) out.push({ ...base, kind: 'overlap', at: r2(m.at), message: `The line ${name} in scene "${b.scene}" lies on "${clip(m.text)}" (${Math.round(m.part * 100)} % of the smaller).`, fix: 'Move one of them, or let one leave with data-out before the other comes in.' });
  }
  for (const c of facts.captions) {
    const words = countWords(c.text), need = readingTime(words), got = c.end - c.at;
    if (got < need - 0.05) out.push({ kind: 'unread', at: c.at, scene: facts.scenes.findLast((s) => c.at >= s.start - 1e-6)?.id ?? null, blocks: false, source: c.text, message: `The caption "${clip(c.text)}"${where} shows for ${got.toFixed(1)} s; its ${words} words need ${need.toFixed(1)} s.`, fix: 'Give it more seconds ("@1.2/3 …"), make the scene longer, or use fewer words.' });
  }
  return out;
}

const light = (p, i) => (p.data[i] * 3 + p.data[i + 1] * 6 + p.data[i + 2]) / 10;
/** The share of the pixels that differ between two small pictures. */
export function difference(a, b, by = 5) {
  let n = 0;
  for (let i = 0; i < a.data.length; i += a.channels) if (Math.abs(a.data[i] - b.data[i]) > by || Math.abs(a.data[i + 1] - b.data[i + 1]) > by || Math.abs(a.data[i + 2] - b.data[i + 2]) > by) n += 1;
  return n / (a.width * a.height);
}
/** The share of the pixels that stand out from the next one: near 0 for a plain ground and for a soft gradient. */
export function detail(p) {
  let n = 0;
  for (let y = 0; y < p.height; y += 1) for (let x = 1; x < p.width; x += 1) { const i = (y * p.width + x) * p.channels; if (Math.abs(light(p, i) - light(p, i - p.channels)) > 8) n += 1; }
  return n / (p.width * p.height);
}
const EMPTY = 0.0008, MOVED = 0.0004;

/** Reads the frames in order and finds the empty and the still stretches. */
export function stretchScan(facts, holds = []) {
  const blanks = [], stills = [];
  let base = null, since = 0, emptyFrom = null, lastT = 0;
  const still = (to) => { if (to - since > LIMITS.still) stills.push([since, to]); };
  const blank = (to) => { if (emptyFrom !== null && (to - emptyFrom >= LIMITS.blank - 1e-6 || emptyFrom === 0)) blanks.push([emptyFrom, to]); emptyFrom = null; };
  const sceneAt = (t) => facts.scenes.findLast((s) => t >= s.start - 1e-9);
  return {
    add(p, t) {
      if (!base || difference(base, p) > MOVED) { if (base) still(t); base = p; since = t; }
      if (detail(p) < EMPTY) emptyFrom ??= t; else blank(t);
      lastT = t;
    },
    problems() {
      still(lastT); blank(lastT);
      const end = facts.scenes.at(-1);
      const out = [];
      for (const [a, z] of blanks) {
        const s = sceneAt(a);
        out.push(a === 0
          ? { kind: 'blank', at: 0, scene: s.id, blocks: false, source: `data-scene="${s.id}"`, message: `The first frame is empty until ${z.toFixed(1)} s. It is also the picture of the film in a list.`, fix: 'Start the first cue before the film: data-in="rise@-.5/.6" is already done at 0.' }
          : { kind: 'blank', at: r2(a), scene: s.id, blocks: false, source: `data-scene="${s.id}"`, message: `Nothing is on the screen from ${a.toFixed(1)} to ${z.toFixed(1)} s, in scene "${s.id}".`, fix: 'Start the first data-in of the scene sooner, or keep something of the scene before.' });
      }
      for (const [a, z] of stills) {
        const s = sceneAt(a);
        // The last card may stand, and a scene with data-hold stands on purpose.
        if (s === end || holds.includes(s.id)) continue;
        out.push({ kind: 'still', at: r2(a), scene: s.id, blocks: false, source: `data-scene="${s.id}"`, message: `Nothing moves from ${a.toFixed(1)} to ${z.toFixed(1)} s, in scene "${s.id}".`, fix: `Make the scene shorter (data-dur="${up(Math.max(facts.pace?.scene ?? 1, s.dur - (z - a) + 1.5))}"), bring something in there, or add data-hold to the scene when it must stand.` });
      }
      return out;
    },
  };
}

/** The line of the file that a problem is about, or null. */
export function lineOf(source, problem) {
  if (!source || !problem.source) return problem.line ?? null;
  const from = Math.max(0, problem.scene ? source.indexOf(`data-scene="${problem.scene}"`) : 0);
  const seek = (text) => { const i = source.indexOf(text, from); return i >= 0 ? i : source.indexOf(text); };
  let at = seek(problem.source);
  // The text on the screen has lost the marks inside it, so its first words are looked for.
  for (const n of [28, 16, 9]) if (at < 0) at = seek(problem.source.slice(0, n));
  if (at < 0 && problem.scene) at = source.indexOf(`data-scene="${problem.scene}"`);
  return at < 0 ? problem.line ?? null : source.slice(0, at).split('\n').length;
}

async function sourceOf(url) {
  try {
    const u = new URL(url); u.search = '';
    if (u.protocol === 'file:') return readFileSync(fileURLToPath(u), 'utf8');
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    return r.ok ? await r.text() : null;
  } catch { return null; }
}

/**
 * Check the film that `page` shows, or the film at `url`. `page` is a browser of filmBrowser(), whose
 * pages then work side by side, or one page of it. Returns
 * `{ problems: [{ kind, at, scene, line, message, fix, blocks }], ms }`, in time order, with what blocks first.
 *
 * `source` is the text of the file, for the line numbers; without it the file is read from its address.
 * Text is checked in each cut. The picture is checked in one: `cut`, or the whole film.
 */
export async function checkFilm(page, { url = null, source = null, cut = null, onProgress = null } = {}) {
  const began = performance.now();
  const address = url ?? await page.evaluate('location.href');
  const text = source ?? await sourceOf(address);
  const problems = [];
  let facts = await openFilm(page, address, { cut });
  await sizePage(page, facts);
  const main = facts.cut;
  // The same picture for the same time, in any order. This is what every export rests on.
  const times = Array.from({ length: 16 }, (_, i) => Math.round((i + 0.5) / 16 * facts.duration * facts.fps) / facts.fps);
  const seen = new Map();
  for (const t of times) seen.set(t, await shot(page, t));
  // Backwards, but every second one first: neither the way nor the last picture is the same.
  for (const t of [...times.filter((_, i) => i % 2), ...times.filter((_, i) => !(i % 2))].reverse()) {
    if (await shot(page, t) === seen.get(t)) continue;
    const s = facts.scenes.findLast((x) => t >= x.start - 1e-9);
    problems.push({ kind: 'order', at: r2(t), scene: s.id, blocks: false, source: `film.at('${s.id}'`, message: `The picture at ${t.toFixed(2)} s is not the same each time: something in scene "${s.id}" keeps a state between two frames.`, fix: 'In film.at, work out everything from t: clear a canvas first, add to no variable, and set a class or a style on each call.' });
    break;
  }
  for (const c of facts.cuts) {
    if (c.id !== main) await page.evaluate(`film.setCut(${JSON.stringify(c.id)})`);
    const own = await page.evaluate('({ width: film.width, height: film.height, duration: film.duration, scenes: film.scenes, captions: film.captions })');
    for (const p of textProblems(await measure(page, own), own, { cut: c.id })) if (!problems.some((q) => q.kind === p.kind && q.source === p.source)) problems.push(p);
    if (c.id !== main) await page.evaluate(`film.setCut(${JSON.stringify(main)})`);
  }
  // Every frame, small: the flash check needs them all, and the other two are then free.
  const small = 200 / Math.max(facts.width, facts.height);
  await sizePage(page, facts, small);
  const holds = await page.evaluate('[...document.querySelectorAll("[data-scene][data-hold]")].map((e) => e.dataset.scene)');
  const stretches = stretchScan(facts, holds), count = Math.round(facts.duration * facts.fps);
  const pages = [page, ...(page.pages ?? []).slice(1)];
  await Promise.all(pages.slice(1).map(async (p) => { await openFilm(p, address, { cut }); await sizePage(p, facts, small); }));
  let scan = null, next = 0;
  const ready = new Map();
  await spread(pages, count, async (p, i) => {
    ready.set(i, decodePng(Buffer.from(await shot(p, i / facts.fps), 'base64')));
    // The pages finish out of order; the frames are read in order.
    for (; ready.has(next); next += 1) {
      const picture = ready.get(next); ready.delete(next);
      scan ??= new FlashScan(picture.width, picture.height, picture.channels);
      scan.add(picture.data, next / facts.fps); stretches.add(picture, next / facts.fps);
      onProgress?.({ phase: 'frames', done: next + 1, total: count });
    }
  });
  problems.push(...flashProblems(scan.spans(), (t) => facts.scenes.findLast((s) => t >= s.start - 1e-9)?.id ?? null).map((p) => ({ ...p, source: `data-scene="${p.scene}"` })), ...stretches.problems());
  await sizePage(page, facts, 0.25);
  for (const knob of facts.knobs) {
    const ends = knob.type === 'range' ? [knob.min, knob.max] : knob.type === 'switch' ? [false, true] : knob.type === 'choice' ? knob.options.map((o) => o.value) : ['#000000', '#ffffff'];
    let most = 0;
    for (const s of facts.scenes) for (const part of [0.35, 0.8]) {
      if (most > MOVED) break;
      const pictures = [];
      for (const v of ends) { await page.evaluate(`film.setKnob(${JSON.stringify(knob.id)}, ${JSON.stringify(v)})`); pictures.push(decodePng(Buffer.from(await shot(page, s.start + s.dur * part), 'base64'))); }
      for (const p of pictures.slice(1)) most = Math.max(most, difference(pictures[0], p));
    }
    await page.evaluate(`film.setKnob(${JSON.stringify(knob.id)}, ${JSON.stringify(knob.value)})`);
    if (most <= MOVED) problems.push({ kind: 'knob', at: null, scene: null, blocks: false, source: `"${knob.id}"`, message: `The knob "${knob.id}" changes nothing that can be seen, from ${ends[0]} to ${ends.at(-1)}.`, fix: `Use it: var(--knob-${knob.id}) in the CSS, or film.knob('${knob.id}') in film.at. Or give it a wider range, or take it out.` });
  }
  // The runtime said these while it read the attributes and drew the film.
  facts = await page.evaluate('({ problems: film.problems })');
  problems.push(...facts.problems);
  for (const f of page.failedLoads?.() ?? []) if (!problems.some((p) => p.kind === 'image' && f.url.includes(p.source ?? '\n')) && !/favicon\.ico$/.test(f.url)) problems.push({ kind: 'image', at: null, scene: null, blocks: false, source: f.url.split('/').at(-1), message: `The file ${f.url} did not load: ${f.why}.`, fix: 'Keep the file in the artifact and point at it with a relative address.' });
  const list = problems.map(({ source: s, ...p }) => { const line = lineOf(text, { ...p, source: s }); return { ...p, ...(line ? { line } : {}) }; });
  list.sort((a, b) => b.blocks - a.blocks || (a.at ?? -1) - (b.at ?? -1));
  return { problems: list, ms: Math.round(performance.now() - began) };
}

/** The problems as lines for an agent: one for each, with the line of the file, the moment and the fix. */
export const problemLines = (problems) => problems.map((p) => `${p.blocks ? 'BLOCKS THE EXPORT · ' : ''}${p.kind}${p.line ? ` · line ${p.line}` : ''}${p.at !== null && p.at !== undefined ? ` · ${p.at} s` : ''}: ${p.message} ${p.fix}`);
