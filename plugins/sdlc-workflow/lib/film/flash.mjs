// Flash safety, by WCAG 2.3.1 "Three flashes or below threshold". A film that flashes can start a
// seizure, so this check blocks an export.
//
// A flash is a pair of opposing changes. A general change is 10 % or more of the full relative
// luminance with the darker side under 0.80. A red change goes to or from a saturated red
// (R / (R + G + B) of 0.8 or more) and moves more than 0.2 in the CIE 1976 diagram. A film fails
// when more than three flashes in one second cover a quarter of any 341 by 256 window of a
// 1024 by 768 view. The window sum follows the idea of the flash check of Open Artifacts
// (Apache-2.0); see skills/wf/artifact/CREDITS.md.
//
// The class holds no outer name: the encoder page of an export carries its source.

/** Feed the frames in time order with `add(pixels, t)`: RGB or RGBA bytes of `width` by `height`. `hits` lists the moments that fail. */
export class FlashScan {
  constructor(width, height, channels = 4) {
    Object.assign(this, { width, height, channels, hits: [], frames: 0 });
    const n = width * height;
    this.linear = Float32Array.from({ length: 256 }, (_, i) => { const s = i / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    // More than three flashes are seven opposing changes: the last seven times of each pixel are kept.
    this.need = 7;
    const track = () => ({ times: new Float64Array(n * this.need).fill(-1e9), next: new Uint8Array(n), way: new Int8Array(n) });
    this.light = { ...track(), low: new Float32Array(n), high: new Float32Array(n) };
    this.red = { ...track(), u: new Float32Array(n), v: new Float32Array(n), was: new Uint8Array(n) };
    // The window in pixels of the picture, as it fits in the 1024 by 768 view.
    const k = Math.min(1024 / width, 768 / height);
    this.win = [Math.max(1, Math.min(width, Math.round(341 / k))), Math.max(1, Math.min(height, Math.round(256 / k)))];
    this.full = (341 / k) * (256 / k);
    this.sum = new Uint32Array((width + 1) * (height + 1));
  }

  // The share of the worst window that the marked pixels cover.
  cover(marks) {
    const { width: w, height: h, sum, win: [ww, wh] } = this;
    for (let y = 0; y < h; y += 1) { let row = 0; for (let x = 0; x < w; x += 1) { row += marks[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; } }
    let most = 0;
    for (let y = 0; y + wh <= h; y += 1) for (let x = 0; x + ww <= w; x += 1) { const s = sum[(y + wh) * (w + 1) + x + ww] - sum[y * (w + 1) + x + ww] - sum[(y + wh) * (w + 1) + x] + sum[y * (w + 1) + x]; if (s > most) most = s; }
    return most / this.full;
  }

  add(px, t) {
    const { width, height, channels, linear, light, red, need } = this;
    const n = width * height, first = this.frames === 0;
    const marks = { general: null, red: null };
    const change = (track, i, way) => { track.way[i] = way; track.times[i * need + track.next[i]] = t; track.next[i] = (track.next[i] + 1) % need; };
    for (let i = 0; i < n; i += 1) {
      const r = linear[px[i * channels]], g = linear[px[i * channels + 1]], b = linear[px[i * channels + 2]];
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      const total = r + g + b;
      const isRed = total > 0.02 && r / total >= 0.8 ? 1 : 0;
      // Near black has no colour: it counts as the white point.
      const X = 0.4124 * r + 0.3576 * g + 0.1805 * b, Z = 0.0193 * r + 0.1192 * g + 0.9505 * b, q = X + 15 * l + 3 * Z;
      const u = total > 0.02 ? 4 * X / q : 0.1978, v = total > 0.02 ? 9 * l / q : 0.4683;
      if (first) { light.low[i] = l; light.high[i] = l; red.u[i] = u; red.v[i] = v; red.was[i] = isRed; continue; }
      // The change counts from the last turning point, so a flash over several frames counts too.
      if (l < light.low[i]) light.low[i] = l;
      if (l > light.high[i]) light.high[i] = l;
      if (l - light.low[i] >= 0.1 && light.low[i] < 0.8) { if (light.way[i] !== 1) { change(light, i, 1); light.high[i] = l; } light.low[i] = l; } else if (light.high[i] - l >= 0.1 && l < 0.8) { if (light.way[i] !== -1) { change(light, i, -1); light.low[i] = l; } light.high[i] = l; }
      if (isRed !== red.was[i] && Math.hypot(u - red.u[i], v - red.v[i]) > 0.2) { change(red, i, isRed ? 1 : -1); red.u[i] = u; red.v[i] = v; red.was[i] = isRed; }
    }
    if (!first) {
      for (const kind of ['general', 'red']) {
        const track = kind === 'red' ? red : light;
        let any = 0;
        const m = marks[kind] = new Uint8Array(n);
        // `next` points at the oldest of the last seven changes.
        for (let i = 0; i < n; i += 1) if (t - track.times[i * need + track.next[i]] < 1 - 1e-6) { m[i] = 1; any += 1; }
        if (any && any >= this.full * 0.25) { const area = this.cover(m); if (area >= 0.25) this.hits.push({ t, kind, area }); }
      }
    }
    this.frames += 1;
  }

  /** The failing stretches: `[{ kind, from, to, area }]`. `from` is a second before the first failing frame, where the flashes start. */
  spans() {
    const out = [];
    for (const h of this.hits) {
      const last = out.findLast((x) => x.kind === h.kind);
      if (last && h.t - last.to < 0.5) { last.to = h.t; last.area = Math.max(last.area, h.area); } else out.push({ kind: h.kind, from: Math.max(0, h.t - 1), to: h.t, area: h.area });
    }
    return out;
  }
}

/** The problems of the failing stretches, in the shape of checkFilm. `sceneAt(t)` gives the id of the scene. */
export function flashProblems(spans, sceneAt = () => null) {
  return spans.map((s) => ({
    kind: 'flash', at: Number(s.from.toFixed(2)), scene: sceneAt(s.to), blocks: true,
    message: `More than three ${s.kind === 'red' ? 'red ' : ''}flashes in one second, from ${s.from.toFixed(1)} to ${s.to.toFixed(1)} s, over ${Math.min(100, Math.round(s.area * 100))} % of a view. This can start a seizure (WCAG 2.3.1).`,
    fix: 'Change the brightness at most three times a second there, make the changing part smaller than 3 % of the frame, or keep the step in brightness under 10 %.',
  }));
}
