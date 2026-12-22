// Colour checks by calculation: contrast, and what a colour-blind reader sees.
// The three matrices are from Machado, Oliveira and Fernandes (2009), full strength, for linear RGB.
// The OKLab numbers are from Björn Ottosson (2020).

const SEE = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const NAMES = { protan: 'red-blind', deutan: 'green-blind', tritan: 'blue-blind' };

/** A hex colour as linear RGB, or null when it is not one. */
export function rgb(hex) {
  let h = String(hex ?? '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(h)) h = [...h].map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [0, 2, 4].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
}
export function oklab(lin) {
  const [r, g, b] = lin;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((c) => Math.min(1, Math.max(0, c)));
}
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const far = (a, b) => { const [p, q] = [oklab(a), oklab(b)]; return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

/** The WCAG contrast of two hex colours, or null. */
export function contrast(a, b) { const [x, y] = [rgb(a), rgb(b)]; return x && y ? ratio(x, y) : null; }
/** The distance of two hex colours for an eye: `normal`, `protan`, `deutan` or `tritan`. Under 8 they are hard to tell apart. */
export function distance(a, b, eye = 'normal') {
  const see = (lin) => (eye === 'normal' ? lin : SEE[eye].map((row) => Math.min(1, Math.max(0, row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2]))));
  const [x, y] = [rgb(a), rgb(b)];
  return x && y ? far(see(x), see(y)) : null;
}
/** `p` percent of one hex colour in another, as CSS `color-mix(in oklab, …)` does it. The answer is linear RGB. */
export function mix(a, p, b) { const [x, y] = [oklab(rgb(a)), oklab(rgb(b))]; return fromOklab(x.map((v, i) => (v * p + y[i] * (100 - p)) / 100)); }
/** The contrast of the black or white label that a chart writes on a fill (linear RGB). It is the same rule as `inkOn` of the sheet. */
export function labelContrast(fill) { return ratio(fill, lum(fill) < 0.179 ? [1, 1, 1] : [0, 0, 0]); }

/** Check the colours of a look. `colours`: `{ ground, surface?, ink, quiet, accent, series: [..] }` in hex. `pattern` is true when lines need dashes and fills need a texture; `notes` are facts that need no change. */
export function checkColours({ ground, surface = null, ink = null, quiet = null, accent = null, series = [] } = {}) {
  const problems = [];
  const notes = [];
  let pattern = false;
  const bad = Object.entries({ ground, surface, ink, quiet, accent, ...Object.fromEntries(series.map((s, i) => [`series ${i + 1}`, s])) }).filter(([, v]) => v != null && !rgb(v));
  for (const [k, v] of bad) problems.push(`The colour ${k} is “${v}”, which is not a hex colour, so it was not checked. Write it as #rrggbb.`);
  if (!rgb(ground)) { if (ground == null) problems.push('There is no ground colour, so no contrast was checked. Give `ground` as #rrggbb.'); return { ok: false, pattern: true, problems, notes }; }
  const grounds = [['ground', ground], ['surface', surface]].filter(([, g]) => rgb(g));
  for (const [on, g] of grounds) {
    for (const [name, c] of [['ink', ink], ['quiet', quiet], ['accent', accent]]) {
      if (rgb(c) && contrast(c, g) < 4.5) problems.push(`Text in ${name} (${c}) has a contrast of ${contrast(c, g).toFixed(1)} on the ${on} (${g}). Text needs 4.5: move it away from the ${on}.`);
    }
    series.forEach((c, i) => { if (rgb(c) && contrast(c, g) < 3) problems.push(`Series ${i + 1} (${c}) has a contrast of ${contrast(c, g).toFixed(1)} on the ${on} (${g}). A mark needs 3: move it away from the ${on}.`); });
  }
  for (let i = 0; i < series.length; i++) {
    for (let j = i + 1; j < series.length; j++) {
      if (!rgb(series[i]) || !rgb(series[j])) continue;
      const n = distance(series[i], series[j]);
      if (n < 15) { pattern = true; problems.push(`Series ${i + 1} (${series[i]}) and series ${j + 1} (${series[j]}) look nearly the same: their distance is ${n.toFixed(0)}, and 15 is the least. Change the lightness or the hue of one.`); continue; }
      for (const eye of ['protan', 'deutan', 'tritan']) {
        const d = distance(series[i], series[j], eye);
        if (d >= 8) continue;
        const text = `A ${NAMES[eye]} reader cannot tell series ${i + 1} (${series[i]}) from series ${j + 1} (${series[j]}): their distance is ${d.toFixed(0)}, and 8 is the least. Change the lightness of one.`;
        // One man in twelve is red-blind or green-blind, and one person in ten thousand is blue-blind: the names beside the marks serve that reader.
        if (eye === 'tritan') notes.push(text);
        else { pattern = true; problems.push(`${text} Until then the charts use dashes and a texture.`); }
      }
    }
  }
  return { ok: !problems.length, pattern, problems, notes };
}
