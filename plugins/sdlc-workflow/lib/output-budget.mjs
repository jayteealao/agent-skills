// The size of what a wf read returns. A read gives a summary by default and the whole on
// `--full`; JSON carries no null or empty field. These helpers keep each output inside its budget.

/** The value with every null, undefined, empty string, empty array and empty object field dropped, at every depth. */
export function compact(v) {
  if (Array.isArray(v)) return v.map(compact);
  if (!v || typeof v !== 'object' || v instanceof Date) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) {
    const c = compact(x);
    if (c === null || c === undefined || c === '') continue;
    if (Array.isArray(c) && !c.length) continue;
    if (c && typeof c === 'object' && !Array.isArray(c) && !(c instanceof Date) && !Object.keys(c).length) continue;
    out[k] = c;
  }
  return out;
}

/**
 * The value with every null, undefined and empty string field dropped, at every depth. Empty
 * arrays and objects stay, so the shape of a result does not change with its content. The JSON
 * of every wf.mjs output goes through it.
 */
export function lean(v) {
  if (Array.isArray(v)) return v.map(lean);
  if (!v || typeof v !== 'object' || v instanceof Date) return v;
  const out = {};
  for (const [k, x] of Object.entries(v)) if (x !== null && x !== undefined && x !== '') out[k] = lean(x);
  return out;
}

/** The JSON text of a wf output: lean, on one line. */
export const jsonText = (v) => JSON.stringify(lean(v));

/** A text cut to `n` characters, with an ellipsis when it was cut; whitespace runs become one space. */
export function clip(text, n) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, Math.max(0, n - 1)).trimEnd()}…` : s;
}

/**
 * The lines that fit in `budget` characters, in their order, and how many did not. With
 * `{ fromEnd: true }` the last lines are kept (the newest of a list in the order of writing).
 */
export function fitLines(lines, budget, { fromEnd = false } = {}) {
  const list = fromEnd ? [...lines].reverse() : [...lines];
  const kept = [];
  let used = 0;
  for (const l of list) {
    if (used + l.length + 1 > budget) break;
    kept.push(l);
    used += l.length + 1;
  }
  if (fromEnd) kept.reverse();
  return { lines: kept, more: lines.length - kept.length };
}
