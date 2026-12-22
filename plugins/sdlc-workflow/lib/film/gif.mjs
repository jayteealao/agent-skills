// Writes a GIF with one palette for the whole film. Pixels that do not change are transparent, and
// each frame holds only the box that changed, so a calm film stays small. One palette from samples
// of the whole film follows the idea of Open Artifacts (Apache-2.0); see skills/wf/artifact/CREDITS.md.

const u16 = (n) => Buffer.from([n & 255, (n >> 8) & 255]);
const keyOf = (r, g, b) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

/** At most 255 colours for the pictures `[{ data, channels }]`, by median cut: a gradient keeps its steps, and a small bright mark keeps its colour. */
export function paletteOf(pictures, most = 255) {
  const count = new Float64Array(32768), sums = [new Float64Array(32768), new Float64Array(32768), new Float64Array(32768)];
  for (const { data, channels } of pictures) {
    for (let i = 0; i < data.length; i += channels) { const k = keyOf(data[i], data[i + 1], data[i + 2]); count[k] += 1; for (let c = 0; c < 3; c += 1) sums[c][k] += data[i + c]; }
  }
  const points = [];
  for (let k = 0; k < 32768; k += 1) if (count[k]) points.push({ c: [0, 1, 2].map((c) => sums[c][k] / count[k]), n: count[k] ** 0.6 });
  const measure = (list) => {
    let axis = 0, spread = -1;
    for (let c = 0; c < 3; c += 1) { let lo = 256, hi = -1; for (const p of list) { if (p.c[c] < lo) lo = p.c[c]; if (p.c[c] > hi) hi = p.c[c]; } if (hi - lo > spread) { spread = hi - lo; axis = c; } }
    return { list, axis, score: list.length > 1 ? spread * Math.sqrt(list.reduce((n, p) => n + p.n, 0)) : 0 };
  };
  const boxes = points.length ? [measure(points)] : [];
  while (boxes.length < most) {
    let at = 0;
    for (let i = 1; i < boxes.length; i += 1) if (boxes[i].score > boxes[at].score) at = i;
    if (!boxes.length || !boxes[at].score) break;
    const { list, axis } = boxes[at];
    list.sort((a, b) => a.c[axis] - b.c[axis]);
    const half = list.reduce((n, p) => n + p.n, 0) / 2;
    let cut = 0;
    for (let n = 0; cut < list.length - 1; cut += 1) { n += list[cut].n; if (n >= half) { cut += 1; break; } }
    cut = Math.max(1, Math.min(list.length - 1, cut));
    boxes.splice(at, 1, measure(list.slice(0, cut)), measure(list.slice(cut)));
  }
  return boxes.map(({ list }) => { const n = list.reduce((m, p) => m + p.n, 0); return [0, 1, 2].map((c) => Math.round(list.reduce((m, p) => m + p.c[c] * p.n, 0) / n)); });
}

/** The LZW code of the pixels, as GIF wants it. */
function lzw(px) {
  const out = Buffer.alloc(Math.ceil(px.length * 1.6) + 16);
  const SIZE = 16384, keys = new Int32Array(SIZE), codes = new Int16Array(SIZE);
  let at = 0, bits = 0, held = 0, width = 9, next = 258;
  const put = (code) => { bits |= code << held; held += width; while (held >= 8) { out[at] = bits & 255; at += 1; bits >>>= 8; held -= 8; } };
  keys.fill(-1); put(256);
  let word = px[0];
  for (let i = 1; i < px.length; i += 1) {
    const key = (word << 8) | px[i];
    let slot = (Math.imul(key, 40503) >>> 4) & (SIZE - 1);
    while (keys[slot] !== -1 && keys[slot] !== key) slot = (slot + 1) & (SIZE - 1);
    if (keys[slot] === key) { word = codes[slot]; continue; }
    put(word);
    if (next < 4096) { keys[slot] = key; codes[slot] = next; if (next === 1 << width && width < 12) width += 1; next += 1; } else { put(256); keys.fill(-1); next = 258; width = 9; }
    word = px[i];
  }
  put(word); put(257);
  if (held) { out[at] = bits & 255; at += 1; }
  return out.subarray(0, at);
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((x) => (x + 0.5) / 16 - 0.5);

/** A writer: `add(picture, seconds)` for each frame in order, then `end()` for the bytes. `dither` is the step in 0 to 255 that hides the bands of a gradient. */
export function gifWriter({ width, height, palette, dither = 5 }) {
  const CLEAR = 255, colours = palette.slice(0, 255);
  while (colours.length < 256) colours.push([0, 0, 0]);
  const parts = [Buffer.from('GIF89a'), u16(width), u16(height), Buffer.from([0xf7, 0, 0]), Buffer.from(colours.flat()), Buffer.from([0x21, 0xff, 11]), Buffer.from('NETSCAPE2.0'), Buffer.from([3, 1, 0, 0, 0])];
  const known = new Int16Array(262144).fill(-1), used = Math.max(1, Math.min(255, palette.length));
  const nearest = (r, g, b) => {
    const k = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    if (known[k] < 0) { let best = 1e9; for (let i = 0; i < used; i += 1) { const c = colours[i], d = 2 * (c[0] - r) ** 2 + 4 * (c[1] - g) ** 2 + 3 * (c[2] - b) ** 2; if (d < best) { best = d; known[k] = i; } } }
    return known[k];
  };
  const limit = (x) => (x < 0 ? 0 : x > 255 ? 255 : x | 0);
  let screen = null, waiting = null, time = 0, written = 0, frames = 0;
  const flush = () => {
    if (!waiting) return;
    // The delays are whole hundredths. The rest of each goes to the next frame, so the film keeps its length.
    const delay = Math.max(2, Math.round(time * 100) - written);
    written += delay;
    const { x, y, w, h, code } = waiting;
    parts.push(Buffer.from([0x21, 0xf9, 4, 5]), u16(delay), Buffer.from([CLEAR, 0, 0x2c]), u16(x), u16(y), u16(w), u16(h), Buffer.from([0, 8]));
    for (let i = 0; i < code.length; i += 255) { const s = code.subarray(i, i + 255); parts.push(Buffer.from([s.length]), s); }
    parts.push(Buffer.from([0]));
    frames += 1; waiting = null;
  };
  return {
    add({ data, channels }, seconds) {
      const px = new Uint8Array(width * height);
      let left = width, right = -1, top = height, bottom = -1;
      for (let y = 0, i = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1, i += 1) {
          const j = i * channels, d = BAYER[(y & 3) * 4 + (x & 3)] * dither;
          const v = nearest(limit(data[j] + d), limit(data[j + 1] + d), limit(data[j + 2] + d));
          px[i] = v;
          if (!screen || screen[i] !== v) { if (x < left) left = x; if (x > right) right = x; if (y < top) top = y; bottom = y; }
        }
      }
      if (screen && right < 0) { time += seconds; return; }
      flush();
      const w = right - left + 1, h = bottom - top + 1, part = new Uint8Array(w * h);
      for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) { const i = (y + top) * width + x + left; part[y * w + x] = screen && screen[i] === px[i] ? CLEAR : px[i]; }
      waiting = { x: left, y: top, w, h, code: lzw(part) };
      time += seconds; screen = px;
    },
    end() { flush(); parts.push(Buffer.from([0x3b])); return Buffer.concat(parts); },
    get frames() { return frames + (waiting ? 1 : 0); },
  };
}
