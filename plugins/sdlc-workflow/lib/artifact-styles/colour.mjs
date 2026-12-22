// The colour sums of the artifact styles: reading a CSS colour, contrast, distance as the eye and a
// colour-blind eye see it, and three series colours solved for a ground. Pure.

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const hexOf = (rgb) => `#${rgb.map((c) => Math.round(clamp(c, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`;
const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const linear = (hex) => channels(hex).map(toLinear);

function oklabToLinear(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** CIE Lab, with the warm white that CSS defines for it, to linear sRGB. */
function labToLinear(L, a, b) {
  const fy = (L + 16) / 116;
  const cube = (t) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const [x, y, z] = [0.96422 * cube(fy + a / 500), cube(fy), 0.82521 * cube(fy - b / 200)];
  return [3.1341359 * x - 1.6173864 * y - 0.4906620 * z, -0.9787955 * x + 1.9162544 * y + 0.0334427 * z, 0.0719554 * x - 0.2289768 * y + 1.4053860 * z];
}

const NAMES = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', gray: '#808080', grey: '#808080', silver: '#c0c0c0', maroon: '#800000', navy: '#000080', teal: '#008080', olive: '#808000', purple: '#800080', orange: '#ffa500', yellow: '#ffff00', lime: '#00ff00', aqua: '#00ffff', cyan: '#00ffff', fuchsia: '#ff00ff', magenta: '#ff00ff', pink: '#ffc0cb', tomato: '#ff6347', coral: '#ff7f50', crimson: '#dc143c', gold: '#ffd700', indigo: '#4b0082', ivory: '#fffff0', whitesmoke: '#f5f5f5', rebeccapurple: '#663399' };

/** A CSS colour as `{ hex: '#rrggbb', alpha }`, or null for a form that this reader does not know. */
export function parseColour(value) {
  const v = String(value ?? '').trim().toLowerCase();
  if (Object.hasOwn(NAMES, v)) return { hex: NAMES[v], alpha: 1 };
  let m = /^#([0-9a-f]{3,8})$/.exec(v);
  if (m) {
    let h = m[1];
    if (h.length === 5 || h.length === 7) return null;
    if (h.length < 5) h = [...h].map((c) => c + c).join('');
    return { hex: `#${h.slice(0, 6)}`, alpha: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 };
  }
  m = /^(rgb|hsl|oklch|oklab|lab|lch)a?\(([^()]*)\)$/.exec(v);
  if (!m) return null;
  const parts = m[2].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3 || parts.length > 4 || !parts.every((p) => /^(?:none|[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:%|deg|turn|rad)?)$/.test(p))) return null;
  // `whole` is the number that 100% stands for.
  const num = (p, whole = 1) => (p === 'none' ? 0 : p.endsWith('%') ? (parseFloat(p) / 100) * whole : parseFloat(p));
  const angle = (p) => (p.endsWith('turn') ? parseFloat(p) * 360 : p.endsWith('rad') ? (parseFloat(p) * 180) / Math.PI : num(p, 360));
  const [a, b, c] = parts;
  const polar = (C, H) => [C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];
  let rgb;
  if (m[1] === 'rgb') rgb = [a, b, c].map((p) => num(p, 255) / 255);
  else if (m[1] === 'hsl') {
    const h = ((angle(a) % 360) + 360) % 360;
    const s = clamp(parseFloat(b) / 100, 0, 1);
    const l = clamp(parseFloat(c) / 100, 0, 1);
    const f = (n) => { const k = (n + h / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
    rgb = [f(0), f(8), f(4)];
  } else {
    const lin = m[1] === 'oklch' ? oklabToLinear(num(a), ...polar(num(b, 0.4), angle(c)))
      : m[1] === 'oklab' ? oklabToLinear(num(a), num(b, 0.4), num(c, 0.4))
        : m[1] === 'lch' ? labToLinear(num(a, 100), ...polar(num(b, 150), angle(c)))
          : labToLinear(num(a, 100), num(b, 125), num(c, 125));
    rgb = lin.map((x) => toGamma(clamp(x, 0, 1)));
  }
  if (!rgb.every(Number.isFinite)) return null;
  return { hex: hexOf(rgb), alpha: parts[3] === undefined ? 1 : clamp(num(parts[3]), 0, 1) };
}

/** `share` of the colour `a` over the colour `b`, as a browser flattens a translucent colour. */
export function mix(a, b, share) {
  const [x, y] = [channels(a), channels(b)];
  return hexOf(x.map((c, i) => c * share + y[i] * (1 - share)));
}
export function luminance(hex) {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** The WCAG contrast of two colours, 1 to 21. */
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** The colour moved to white (on a dark ground) or to black until its contrast on each ground is `min`. */
export function readable(hex, grounds, dark, min = 4.6) {
  let c = hex;
  for (let n = 0; n < 60; n += 1) {
    if (grounds.every((g) => contrast(c, g) >= min)) return c;
    c = `#${[1, 3, 5].map((i) => { const x = parseInt(c.slice(i, i + 2), 16); return Math.round(dark ? x + (255 - x) * 0.05 : x * 0.95).toString(16).padStart(2, '0'); }).join('')}`;
  }
  return dark ? '#ffffff' : '#000000';
}
/** White or near-black: the one that reads better on a filled colour. */
export const inkOn = (hex) => (contrast('#ffffff', hex) > contrast('#101114', hex) ? '#ffffff' : '#101114');

// The colours as a person with red or green blindness sees them (Machado, Oliveira and Fernandes 2009, severity 1).
const BLIND = [
  [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
];
const seen = (rgb) => [rgb, ...BLIND.map((m) => [0, 3, 6].map((i) => clamp(m[i] * rgb[0] + m[i + 1] * rgb[1] + m[i + 2] * rgb[2], 0, 1)))].map(linearToOklab);
const far = (a, b) => 100 * Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** How far apart two colours are: `normal` for all eyes, `blind` for the worse of the two red-green forms (OKLab x 100). */
export function distance(a, b) {
  const [x, y] = [seen(linear(a)), seen(linear(b))];
  return { normal: far(x[0], y[0]), blind: Math.min(far(x[1], y[1]), far(x[2], y[2])) };
}

/**
 * Three series colours for a ground, the first as near to `accent` as the checks allow. Each has 3:1
 * on the ground and the surface, and each pair stays apart for all eyes. The result is the same each time.
 */
export function solveSeries(accent, ground, surface, dark) {
  const candidates = [];
  const [lo, hi] = dark ? [0.52, 0.76] : [0.42, 0.7];
  for (let L = lo; L <= hi; L += 0.04) for (const C of [0.11, 0.15, 0.19]) for (let H = 0; H < 360; H += 15) {
    const lin = oklabToLinear(L, C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180));
    if (!lin.every((x) => x >= 0 && x <= 1)) continue;
    const hex = hexOf(lin.map(toGamma));
    if (contrast(hex, ground) >= 3.1 && contrast(hex, surface) >= 3.1) candidates.push({ hex, seen: seen(linear(hex)) });
  }
  const first = readable(accent, [ground, surface], dark, 3.1);
  const chosen = [{ hex: first, seen: seen(linear(first)) }];
  while (chosen.length < 3) {
    let best = null;
    for (const c of candidates) {
      const score = Math.min(...chosen.map((q) => Math.min(far(q.seen[0], c.seen[0]) / 1.8, far(q.seen[1], c.seen[1]), far(q.seen[2], c.seen[2]))));
      if (!best || score > best.score) best = { c, score };
    }
    if (!best) { chosen.push(chosen[0]); continue; }
    chosen.push(best.c);
  }
  return chosen.map((c) => c.hex);
}
