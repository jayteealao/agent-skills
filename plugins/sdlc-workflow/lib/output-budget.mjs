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

/**
 * A text cut to `n` characters. With no `where`, whitespace runs become one space and a cut ends
 * in an ellipsis. With `where`, the place that holds the whole text (a decision key, a record, a
 * file), the text keeps its lines and a cut ends in `[cut at <n> of <total> characters: <where>]`;
 * with `{ fromEnd: true }` the last `n` characters stay and the marker comes first.
 */
export function clip(text, n, where, { fromEnd = false } = {}) {
  if (where == null) {
    const s = String(text ?? '').replace(/\s+/g, ' ').trim();
    return s.length > n ? `${s.slice(0, Math.max(0, n - 1)).trimEnd()}…` : s;
  }
  const s = String(text ?? '');
  if (s.length <= n) return s;
  return fromEnd
    ? `[cut to the last ${n} of ${s.length} characters: ${where}] ${s.slice(-n)}`
    : `${s.slice(0, n)} [cut at ${n} of ${s.length} characters: ${where}]`;
}

/**
 * The first `n` items of a list (the last with `{ fromEnd: true }`), and the marker of what was
 * left out (null when nothing was): `[<left> of <total> left out: <where>]`.
 */
export function clipList(items, n, where, { fromEnd = false } = {}) {
  const list = [...(items ?? [])];
  const left = list.length - n;
  if (left <= 0) return { items: list, cut: null };
  return { items: fromEnd ? list.slice(left) : list.slice(0, n), cut: `[${left} of ${list.length} left out: ${where}]` };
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
