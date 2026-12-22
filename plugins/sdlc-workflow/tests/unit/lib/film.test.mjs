// The parts of a film that need no browser: the MP4 and GIF writers, the PNG reader, the flash
// check, the rules on measured text, and the words.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';

import { countWords, detail, lineOf, readingTime, stretchScan, textProblems } from '../../../lib/film/checks.mjs';
import { avcCodec, sheetMoments } from '../../../lib/film/export.mjs';
import { FlashScan, flashProblems } from '../../../lib/film/flash.mjs';
import { gifWriter, paletteOf } from '../../../lib/film/gif.mjs';
import { aacEntry, avcEntry, mp4, readBoxes } from '../../../lib/film/mp4.mjs';
import { exportUrl, withRuntime } from '../../../lib/film/page.mjs';
import { decodePng } from '../../../lib/film/png.mjs';
import { captionsSrt, transcript } from '../../../lib/film/words.mjs';

const plain = (w, h, colour) => { const data = new Uint8Array(w * h * 3); for (let i = 0; i < data.length; i += 3) data.set(colour, i); return { width: w, height: h, channels: 3, data }; };
const find = (tree, type) => tree.flatMap((b) => [...(b.type === type ? [b] : []), ...find(b.children, type)]);

test('an MP4 points at each of its samples, shows only what the film lasts, and has the index first', () => {
  const video = { kind: 'video', width: 64, height: 36, scale: 15360, entry: avcEntry(64, 36, Buffer.from([1, 2, 3])), samples: Array.from({ length: 30 }, (_, i) => ({ key: i % 15 === 0, dur: 512, data: Buffer.from(`v${i}`.padEnd(20, '.')) })) };
  const audio = { kind: 'audio', scale: 48000, skip: 1024, entry: aacEntry(48000, 2, Buffer.from([0x11, 0x90])), samples: Array.from({ length: 48 }, (_, i) => ({ key: true, dur: 1024, data: Buffer.from(`a${i}`.padEnd(9, '.')) })) };
  const file = mp4([video, audio]), tree = readBoxes(file);
  assert.deepEqual(tree.map((b) => b.type), ['ftyp', 'moov', 'mdat']);
  const [v, a] = find(tree, 'stco').map((b) => Array.from({ length: b.body.readUInt32BE(4) }, (_, i) => b.body.readUInt32BE(8 + i * 4)));
  v.forEach((at, i) => assert.equal(file.toString('latin1', at, at + 20), `v${i}`.padEnd(20, '.')));
  a.forEach((at, i) => assert.equal(file.toString('latin1', at, at + 9), `a${i}`.padEnd(9, '.')));
  const edits = find(tree, 'elst').map((b) => [b.body.readUInt32BE(8), b.body.readUInt32BE(12)]);
  assert.deepEqual(edits, [[48000, 0], [48000, 1024]]);
  assert.throws(() => mp4([audio]), /video track/);
});

test('the H.264 level fits the size and the rate', () => {
  assert.equal(avcCodec(1920, 1080, 30), 'avc1.640028');
  assert.equal(avcCodec(1920, 1080, 60), 'avc1.64002a');
  assert.equal(avcCodec(3840, 2160, 30), 'avc1.640033');
});

// Reads the pixels of a GIF back, with the transparent ones taken from the frame before.
function readGif(file) {
  const w = file.readUInt16LE(6), h = file.readUInt16LE(8), palette = file.subarray(13, 13 + 768), frames = [];
  let screen = new Uint8Array(w * h), delay = 0, clear = -1;
  for (let at = 13 + 768; file[at] !== 0x3b;) {
    if (file[at] === 0x21) {
      if (file[at + 1] === 0xf9) { delay = file.readUInt16LE(at + 4); clear = file[at + 6]; }
      at += 2; while (file[at]) at += file[at] + 1; at += 1; continue;
    }
    const [x, y, pw, ph] = [1, 3, 5, 7].map((o) => file.readUInt16LE(at + o));
    at += 11;
    const bytes = [];
    while (file[at]) { bytes.push(...file.subarray(at + 1, at + 1 + file[at])); at += file[at] + 1; }
    at += 1;
    let bit = 0, size = 9, table = [], last = null;
    const px = [], reset = () => { table = Array.from({ length: 258 }, (_, i) => (i < 256 ? [i] : [])); size = 9; last = null; };
    for (;;) {
      let code = 0;
      for (let i = 0; i < size; i += 1, bit += 1) code |= ((bytes[bit >> 3] >> (bit & 7)) & 1) << i;
      if (code === 256) { reset(); continue; }
      if (code === 257) break;
      const word = code < table.length ? table[code] : [...last, last[0]];
      for (const v of word) px.push(v);
      if (last && table.length < 4096) table.push([...last, word[0]]);
      if (table.length === 1 << size && size < 12) size += 1;
      last = word;
    }
    assert.equal(px.length, pw * ph);
    screen = screen.slice();
    px.forEach((v, i) => { if (v !== clear) screen[(y + Math.floor(i / pw)) * w + x + (i % pw)] = v; });
    const now = screen;
    frames.push({ delay, at: (i) => [...palette.subarray(now[i] * 3, now[i] * 3 + 3)] });
  }
  return frames;
}

test('a GIF gives back its pictures and its length, also with more codes than the table holds', () => {
  const w = 120, h = 80;
  const noisy = (seed) => { const p = plain(w, h, [0, 0, 0]); let s = seed; for (let i = 0; i < p.data.length; i += 3) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; p.data.set([[250, 20, 20], [20, 240, 30], [30, 40, 230], [240, 240, 240]][s >>> 30], i); } return p; };
  const pictures = [noisy(1), noisy(1), noisy(2), noisy(3)];
  const gif = gifWriter({ width: w, height: h, palette: paletteOf(pictures), dither: 0 });
  for (const p of pictures) gif.add(p, 0.075);
  const frames = readGif(gif.end());
  assert.equal(frames.length, 3, 'a picture that does not change adds no frame');
  assert.equal(frames.reduce((n, f) => n + f.delay, 0), 30, 'the length stays 0.3 s');
  [0, 2, 3].forEach((p, f) => { for (let i = 0; i < w * h; i += 97) { const want = pictures[p].data.subarray(i * 3, i * 3 + 3); frames[f].at(i).forEach((v, c) => assert.ok(Math.abs(v - want[c]) < 3)); } });
});

test('a PNG reads back with each filter', () => {
  const w = 5, h = 5, channels = 3, px = Uint8Array.from({ length: w * h * 3 }, (_, i) => (i * 53) % 256), rows = [];
  for (let y = 0; y < h; y += 1) {
    const row = [y];
    for (let x = 0; x < w * 3; x += 1) {
      const at = (dy, dx) => (y - dy < 0 || x - dx < 0 ? 0 : px[(y - dy) * w * 3 + x - dx]);
      const [l, u, c] = [at(0, 3), at(1, 0), at(1, 3)], p = l + u - c;
      const paeth = Math.abs(p - l) <= Math.abs(p - u) && Math.abs(p - l) <= Math.abs(p - c) ? l : Math.abs(p - u) <= Math.abs(p - c) ? u : c;
      row.push((px[y * w * 3 + x] - [0, l, u, (l + u) >> 1, paeth][y]) & 255);
    }
    rows.push(...row);
  }
  const chunk = (type, body) => { const b = Buffer.alloc(12 + body.length); b.writeUInt32BE(body.length); b.write(type, 4, 'latin1'); body.copy(b, 8); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const out = decodePng(Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from(rows))), chunk('IEND', Buffer.alloc(0))]));
  assert.deepEqual([out.width, out.height, out.channels], [w, h, channels]);
  assert.deepEqual([...out.data], [...px]);
});

const flash = (colours, { hz, part = 1, seconds = 2 }) => {
  const s = new FlashScan(160, 90, 3);
  for (let f = 0; f < seconds * 30; f += 1) { const p = plain(160, 90, colours[0]); if (Math.floor(f * hz * 2 / 30) % 2) for (let y = 0; y < 90; y += 1) for (let x = 0; x < 160 * part; x += 1) p.data.set(colours[1], (y * 160 + x) * 3); s.add(p.data, f / 30); }
  return s.spans();
};
test('the flash check follows WCAG 2.3.1', () => {
  assert.equal(flash([[0, 0, 0], [255, 255, 255]], { hz: 5 })[0].kind, 'general');
  assert.equal(flash([[0, 0, 0], [255, 255, 255]], { hz: 15 }).length, 1, 'each frame');
  assert.deepEqual(flash([[0, 0, 0], [255, 255, 255]], { hz: 3 }), [], 'three in a second are allowed');
  assert.deepEqual(flash([[0, 0, 0], [255, 255, 255]], { hz: 5, part: 0.04 }), [], 'a small part is allowed');
  assert.deepEqual(flash([[100, 100, 100], [115, 115, 115]], { hz: 5 }), [], 'a small step is allowed');
  assert.deepEqual(flash([[235, 235, 235], [255, 255, 255]], { hz: 5 }), [], 'two bright sides are allowed');
  assert.ok(flash([[0, 0, 0], [200, 0, 0]], { hz: 5 }).some((s) => s.kind === 'red'), 'red counts by its colour');
  const [p] = flashProblems([{ kind: 'red', from: 1, to: 2.5, area: 0.4 }], () => 'ask');
  assert.ok(p.blocks && p.scene === 'ask' && /WCAG 2\.3\.1/.test(p.message) && p.fix);
});

const FACTS = { width: 1920, height: 1080, fps: 30, duration: 8, scenes: [{ id: 'a', title: 'Start', start: 0, dur: 4 }, { id: 'b', title: 'End', start: 4, dur: 4 }], captions: [], cues: [] };
const block = (over) => ({ text: 'A line of six words here', scene: 'a', tag: 'h2', runs: [[0.5, 3.9]], size: 80, out: null, meets: [], ...over });
test('the rules on text say the line, the numbers and the new value', () => {
  assert.deepEqual(textProblems([block()], FACTS), []);
  const [p] = textProblems([block({ runs: [[3, 3.5]] })], FACTS);
  assert.equal(p.kind, 'unread');
  assert.match(p.message, /"A line of six words here" in scene "a" can be read for 0\.6 s; its 6 words need 2\.0 s/);
  assert.match(p.fix, /data-dur="5\.4"/);
  // One line written in two scenes that touch is read as one.
  assert.deepEqual(textProblems([block({ runs: [[3, 3.9]] }), block({ scene: 'b', runs: [[4, 5.5]] })], FACTS), []);
  assert.equal(textProblems([block({ size: 20 })], FACTS)[0].fix.includes('29 px'), true);
  assert.equal(textProblems([block({ out: { at: 1, n: 20, px: 60 } })], FACTS)[0].kind, 'frame');
  assert.equal(textProblems([block({ runs: [] })], FACTS)[0].kind, 'unread');
  assert.equal(textProblems([], { ...FACTS, captions: [{ at: 0, end: 0.5, text: 'Far too many words for half a second' }] })[0].kind, 'unread');
  assert.equal(readingTime(2), 0.4);
  assert.equal(countWords('A first line, with 12 seats.'), 6);
});

test('an empty and a still stretch are found; the last scene may stand', () => {
  const s = stretchScan(FACTS), empty = plain(100, 50, [10, 10, 10]), full = plain(100, 50, [10, 10, 10]);
  for (let i = 0; i < 600; i += 9) full.data.set([250, 250, 250], i);
  assert.ok(detail(empty) === 0 && detail(full) > 0.01);
  for (let f = 0; f < 240; f += 1) s.add(f < 15 ? empty : full, f / 30);
  const found = s.problems();
  assert.deepEqual(found.map((p) => [p.kind, p.at]), [['blank', 0], ['still', 0.5]]);
  assert.match(found[1].message, /from 0\.5 to 8\.0 s/);
});

test('a problem gets the line of its file', () => {
  const source = '<main>\n<section data-scene="a">\n<h1>One</h1>\n</section>\n<section data-scene="b">\n<h1>One <em>more</em> line</h1>';
  assert.equal(lineOf(source, { scene: 'b', source: 'One more line' }), 5);
  assert.equal(lineOf(source, { scene: 'a', source: '<h1>One</h1>' }), 3);
  assert.equal(lineOf(null, { line: 7 }), 7);
});

test('the sheet shows each scene when its things are in, and five moments round each cut', () => {
  const m = sheetMoments({ ...FACTS, enters: [['b', 0.8]], cues: [{ scene: 'a', kind: 'in', at: 1, end: 3 }, { scene: 'a', kind: 'out', at: 3.2, end: 3.6 }] });
  assert.deepEqual(m.scenes.map((s) => s.t), [3, 6.4]);
  assert.deepEqual(m.cuts[0].times, [3.9, 4.2, 4.4, 4.6, 4.9]);
});

test('subtitles, transcript and addresses', () => {
  const film = { ...FACTS, captions: [{ at: 0, end: 1.5, text: 'Why?' }, { at: 3661.25, end: 3662, text: 'a --> b' }], texts: { a: ['Start', 'Seat 14C'] } };
  assert.equal(captionsSrt(film), '1\n00:00:00,000 --> 00:00:01,500\nWhy?\n\n2\n01:01:01,250 --> 01:01:02,000\na → b\n');
  assert.equal(transcript(film), '[0:00–0:04] Start\nOn screen: Seat 14C\nWhy?\n\n[0:04–0:08] End\n');
  assert.equal(exportUrl('http://127.0.0.1:1/x?look=a'), 'http://127.0.0.1:1/x?look=a&export=');
  assert.equal(withRuntime('<!doctype html><html lang="en">\n<head><title>x', 'r.js'), '<!doctype html><html lang="en">\n<head><script src="r.js"></script><title>x');
});
