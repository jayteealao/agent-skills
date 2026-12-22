// A diff as a figure: the verdict, a map of the files, and the lines before and after with notes beside them.
// It is HTML and not SVG, because code has to be selected, wrapped and read by a screen reader.

import { didYouMean } from './spec.mjs';
import { esc, number } from './text.mjs';

const MOST = 400;
const WORDS = { good: '✓', warn: '!', bad: '✕' };

/** Unified diff text to files: `[{ path, from, status, hunks: [{ head, lines: [{ t, a, b, text }] }] }]`. */
export function parsePatch(text) {
  const files = [];
  let f = null;
  let h = null;
  let [a, b, leftA, leftB] = [0, 0, 0, 0];
  const start = (path) => { f = { path, from: null, status: 'changed', hunks: [] }; files.push(f); h = null; };
  for (const line of String(text ?? '').replace(/\r\n/g, '\n').split('\n')) {
    // Inside a hunk its own counts rule, so that a removed line such as "-- x" is not taken for a head.
    if (h && (leftA > 0 || leftB > 0)) {
      const t = line[0] ?? ' ';
      if (t === '+') { h.lines.push({ t, a: null, b: b++, text: line.slice(1) }); leftB -= 1; continue; }
      if (t === '-') { h.lines.push({ t, a: a++, b: null, text: line.slice(1) }); leftA -= 1; continue; }
      if (t === ' ' || line === '') { h.lines.push({ t: ' ', a: a++, b: b++, text: line.slice(1) }); leftA -= 1; leftB -= 1; continue; }
      if (t === '\\') continue;
    }
    let m = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
    if (m) { start(m[2]); if (m[1] !== m[2]) { f.from = m[1]; f.status = 'moved'; } continue; }
    if (/^new file/.test(line) && f) { f.status = 'new'; continue; }
    if (/^deleted file/.test(line) && f) { f.status = 'deleted'; continue; }
    if (/^Binary files|^GIT binary patch/.test(line) && f) { f.binary = true; continue; }
    m = /^--- (?:a\/)?(.*?)(?:\t.*)?$/.exec(line);
    if (m) { if (!f || f.hunks.length) start(m[1]); if (m[1] === '/dev/null') f.status = 'new'; continue; }
    m = /^\+\+\+ (?:b\/)?(.*?)(?:\t.*)?$/.exec(line);
    if (m && f) { if (m[1] === '/dev/null') f.status = 'deleted'; else f.path = m[1]; continue; }
    m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@ ?(.*)$/.exec(line);
    if (m) {
      if (!f) start('file');
      [a, leftA, b, leftB] = [+m[1], +(m[2] ?? 1), +m[3], +(m[4] ?? 1)];
      h = { head: m[5], lines: [] };
      f.hunks.push(h);
    }
  }
  return files;
}

/** The lines of two texts as one file with hunks: the longest common part stays, and three lines of it stand around a change. */
export function diffTexts(before, after, path = 'file') {
  const cut = (s) => { const l = String(s ?? '').replace(/\r\n/g, '\n').split('\n'); if (l.at(-1) === '') l.pop(); return l; };
  const [x, y] = [cut(before), cut(after)];
  let head = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head += 1;
  let tail = 0;
  while (tail < x.length - head && tail < y.length - head && x[x.length - 1 - tail] === y[y.length - 1 - tail]) tail += 1;
  const [mx, my] = [x.slice(head, x.length - tail), y.slice(head, y.length - tail)];
  const all = x.slice(0, head).map((text, i) => ({ t: ' ', a: i + 1, b: i + 1, text }));
  let [i, j] = [0, 0];
  if (mx.length * my.length <= 4e6) {
    const n = my.length + 1;
    const L = new Uint32Array((mx.length + 1) * n);
    for (let p = mx.length - 1; p >= 0; p--) for (let q = my.length - 1; q >= 0; q--) L[p * n + q] = mx[p] === my[q] ? L[(p + 1) * n + q + 1] + 1 : Math.max(L[(p + 1) * n + q], L[p * n + q + 1]);
    while (i < mx.length && j < my.length) {
      if (mx[i] === my[j]) { all.push({ t: ' ', a: head + i + 1, b: head + j + 1, text: mx[i] }); i += 1; j += 1; } else if (L[(i + 1) * n + j] >= L[i * n + j + 1]) { all.push({ t: '-', a: head + i + 1, b: null, text: mx[i] }); i += 1; } else { all.push({ t: '+', a: null, b: head + j + 1, text: my[j] }); j += 1; }
    }
  }
  for (; i < mx.length; i++) all.push({ t: '-', a: head + i + 1, b: null, text: mx[i] });
  for (; j < my.length; j++) all.push({ t: '+', a: null, b: head + j + 1, text: my[j] });
  for (let k = 0; k < tail; k++) all.push({ t: ' ', a: x.length - tail + k + 1, b: y.length - tail + k + 1, text: x[x.length - tail + k] });
  const near = all.map(() => false);
  all.forEach((l, k) => { if (l.t !== ' ') for (let q = Math.max(0, k - 3); q <= Math.min(all.length - 1, k + 3); q++) near[q] = true; });
  const hunks = [];
  let h = null;
  all.forEach((l, k) => { if (!near[k]) { h = null; return; } if (!h) { h = { head: '', lines: [] }; hunks.push(h); } h.lines.push(l); });
  return { path, from: null, status: before == null || before === '' ? 'new' : after == null || after === '' ? 'deleted' : 'changed', hunks };
}

const words = (s) => s.split(/(\s+|[^\p{L}\p{N}_]+)/u).filter((q) => q !== '');
/** How much two lines share, from 0 to 1. */
function likeness(a, b) {
  const [x, y] = [words(a), words(b)];
  const left = new Map();
  for (const w of x) left.set(w, (left.get(w) ?? 0) + 1);
  let same = 0;
  for (const w of y) if (left.get(w) > 0) { left.set(w, left.get(w) - 1); same += w.trim().length; }
  return same / Math.max(1, a.replace(/\s/g, '').length, b.replace(/\s/g, '').length);
}
/** The part of a line that changed, between what both lines share at the start and at the end. */
function changed(a, b) {
  const [x, y] = [words(a), words(b)];
  let h = 0;
  while (h < x.length && h < y.length && x[h] === y[h]) h += 1;
  let t = 0;
  while (t < x.length - h && t < y.length - h && x[x.length - 1 - t] === y[y.length - 1 - t]) t += 1;
  const same = [...x.slice(0, h), ...x.slice(x.length - t)].join('').trim().length;
  // Lines that share little are two different lines, and marks in them would be noise.
  if (same < 0.35 * Math.max(a.trim().length, b.trim().length)) return [esc(a), esc(b)];
  const paint = (q) => { const mid = q.slice(h, q.length - t).join(''); return `${esc(q.slice(0, h).join(''))}${mid ? `<mark>${esc(mid)}</mark>` : ''}${esc(q.slice(q.length - t).join(''))}`; };
  return [paint(x), paint(y)];
}
/** Lines in pairs for the view side by side: removed lines stand beside the lines that replace them. */
function pairs(lines) {
  const out = [];
  let k = 0;
  while (k < lines.length) {
    if (lines[k].t === ' ') { out.push([lines[k], lines[k]]); k += 1; continue; }
    const del = [];
    const add = [];
    while (k < lines.length && lines[k].t === '-') del.push(lines[k++]);
    while (k < lines.length && lines[k].t === '+') add.push(lines[k++]);
    // The best pairs in the order of the lines: a line that was moved down one place still finds its old form.
    const n = add.length + 1;
    const like = del.length * add.length <= 10000 ? del.map((d) => add.map((a) => likeness(d.text, a.text))) : null;
    const best = new Float64Array((del.length + 1) * n);
    if (like) for (let p = del.length - 1; p >= 0; p--) for (let q = add.length - 1; q >= 0; q--) best[p * n + q] = Math.max(best[(p + 1) * n + q], best[p * n + q + 1], like[p][q] >= 0.35 ? like[p][q] + best[(p + 1) * n + q + 1] : 0);
    let [p, q] = [0, 0];
    const rest = [[], []];
    const flush = () => { for (let i = 0; i < Math.max(rest[0].length, rest[1].length); i++) out.push([rest[0][i] ?? null, rest[1][i] ?? null]); rest[0] = []; rest[1] = []; };
    while (p < del.length || q < add.length) {
      if (like && p < del.length && q < add.length && like[p][q] >= 0.35 && best[p * n + q] === like[p][q] + best[(p + 1) * n + q + 1]) { flush(); [del[p].html, add[q].html] = changed(del[p].text, add[q].text); out.push([del[p++], add[q++]]); }
      else if (p < del.length && (q >= add.length || !like || best[p * n + q] === best[(p + 1) * n + q])) rest[0].push(del[p++]); else rest[1].push(add[q++]);
    }
    flush();
  }
  return out;
}

/** Draw a diff. Answers `{ html, rows, marks }`, or null. */
export function drawDiff(spec, { id, say }) {
  let files = [];
  if (spec.patch != null) files = parsePatch(spec.patch);
  else if (spec.before != null || spec.after != null) files = [diffTexts(spec.before, spec.after, String(spec.path ?? 'file'))];
  if (!files.length) { say('The diff has no lines. Give `patch` as the text of `git diff`, or `before` and `after` with `path`.'); return null; }
  const given = Array.isArray(spec.files) ? spec.files : [];
  for (const g of given) { const f = files.find((q) => q.path === String(g?.path ?? g)); if (!f) say(`\`files\` names “${g?.path ?? g}”, which is not in the diff.${didYouMean(g?.path ?? g, files.map((q) => q.path))}`); else f.note = g?.note == null ? null : String(g.note); }
  const v = spec.verdict == null ? null : typeof spec.verdict === 'string' ? { text: spec.verdict, tone: null } : { text: String(spec.verdict.text ?? ''), tone: Object.hasOwn(WORDS, spec.verdict.tone ?? '') ? spec.verdict.tone : null };
  if (!v?.text) say('The diff has no verdict. Write in `verdict` whether to take the change and why, as { "tone": "good", "text": … }. The tone is good, warn or bad.');
  const notes = [];
  for (const n of Array.isArray(spec.notes) ? spec.notes : []) {
    const f = files.find((q) => q.path === n?.file) ?? (n?.file == null && files.length === 1 ? files[0] : null);
    const text = String(n?.text ?? '');
    if (!f || !text) { say(`A note needs \`file\`, \`line\` and \`text\`.${n?.file ? ` “${n.file}” is not in the diff.${didYouMean(n.file, files.map((q) => q.path))}` : ''}`); continue; }
    const line = Number(n.line);
    const old = n.side === 'before' || (f.status === 'deleted' && n.side == null);
    const at = f.hunks.flatMap((h) => h.lines).find((l) => (old ? l.a : l.b) === line && l.t !== (old ? '+' : '-'));
    if (!at) { say(`The note “${text.slice(0, 50)}” is at line ${n.line} of “${f.path}”, which the diff does not show. Use a line number of the file ${old ? 'before' : 'after'} the change${old ? '' : ', or "side": "before"'}.`); continue; }
    const no = notes.length + 1;
    notes.push({ no, text, tone: Object.hasOwn(WORDS, n.tone ?? '') ? n.tone : null });
    (at.notes ??= []).push(notes.at(-1));
  }
  const marks = [];
  const mark = (name, tip) => { marks.push({ mark: name, key: `${id}/${name}`, tip }); return ` data-mark="${esc(name)}" data-key="${esc(`${id}/${name}`)}"`; };
  for (const f of files) { const l = f.hunks.flatMap((h) => h.lines); f.add = l.filter((q) => q.t === '+').length; f.del = l.filter((q) => q.t === '-').length; }
  const total = files.reduce((t, f) => t + f.add + f.del, 0);
  if (total > MOST) say(`The diff has ${total} changed lines, and nobody reads that many in a figure. The first ${MOST} are drawn. Show the files that carry the change, and name the rest in the text.`);
  const most = Math.max(1, ...files.map((f) => f.add + f.del));
  const num = (n) => number(n, { decimals: 0 });
  const count = (f) => `<span class="wf-add">+${num(f.add)}</span> <span class="wf-del">−${num(f.del)}</span>`;
  const map = files.map((f) => `<tr${mark(`file|${f.path}`, `${f.path}: ${f.add} added, ${f.del} removed`)}><td class="wf-path">${esc(f.path)}${f.status === 'changed' ? '' : ` <i>${f.status}${f.from ? ` from ${esc(f.from)}` : ''}</i>`}</td><td class="r">${f.binary ? 'binary' : count(f)}</td><td class="wf-size"><svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true"><rect width="${((f.add / most) * 100).toFixed(1)}" height="8" fill="var(--good)"/><rect x="${((f.add / most) * 100).toFixed(1)}" width="${((f.del / most) * 100).toFixed(1)}" height="8" fill="var(--bad)"/></svg></td>${files.some((q) => q.note) ? `<td>${esc(f.note ?? '')}</td>` : ''}</tr>`).join('');

  let budget = MOST;
  const noteRow = (l, span) => (l?.notes ?? []).map((n) => `<tr class="wf-note${n.tone ? ` wf-${n.tone}` : ''}"><td colspan="${span}"><b>${n.tone ? `${WORDS[n.tone]} ` : ''}${n.no}</b> <span>${esc(n.text)}</span></td></tr>`).join('');
  const cls = (l) => (l.t === '+' ? 'wf-new' : l.t === '-' ? 'wf-old' : '');
  const text = (l) => `<code>${l.html ?? esc(l.text)}</code>`;
  const half = (l, side) => (l ? `<td class="wf-no ${cls(l)}">${side === 'a' ? l.a : l.b}</td><td class="wf-code ${cls(l)}"${l.t !== ' ' ? ` data-sign="${l.t === '+' ? '+' : '−'}"` : ''}>${text(l)}</td>` : '<td class="wf-no wf-nil"></td><td class="wf-code wf-nil"></td>');
  const body = files.map((f) => {
    if (budget <= 0 || !f.hunks.length) return '';
    let split = '';
    let one = '';
    f.hunks.forEach((h, i) => {
      if (budget <= 0) return;
      const lines = h.lines;
      const ps = pairs(lines);
      const sep = i || h.head ? (span) => `<tr class="wf-skip"><td colspan="${span}">${i ? '⋯ ' : ''}${esc(h.head)}</td></tr>` : () => '';
      split += sep(4) + ps.map(([a, b]) => { const key = b?.t === '+' ? `${f.path}|+${b.b}` : a?.t === '-' ? `${f.path}|-${a.a}` : null; return `<tr${key ? mark(key, (b ?? a).text.trim()) : ''}>${half(a, 'a')}${half(b, 'b')}</tr>${noteRow(a, 4)}${b === a ? '' : noteRow(b, 4)}`; }).join('');
      one += sep(3) + lines.map((l) => { const key = l.t === ' ' ? '' : `${f.path}|${l.t}${l.t === '+' ? l.b : l.a}`; return `<tr${key ? ` data-mark="${esc(key)}" data-key="${esc(`${id}/${key}`)}"` : ''}><td class="wf-no ${cls(l)}">${l.t === '-' ? l.a : l.b}</td><td class="wf-code ${cls(l)}"${l.t !== ' ' ? ` data-sign="${l.t === '+' ? '+' : '−'}"` : ''}>${text(l)}</td></tr>${noteRow(l, 2)}`; }).join('').replaceAll('colspan="3"', 'colspan="2"');
      budget -= lines.filter((l) => l.t !== ' ').length;
    });
    one = one.replaceAll('colspan="3"', 'colspan="2"');
    // One side is empty in a new or a deleted file, so it has one column.
    const single = f.status === 'new' || f.status === 'deleted';
    return `<section class="wf-file"><p class="wf-path"><b>${esc(f.path)}</b> ${count(f)}</p>${single ? '' : `<div class="wf-wide wf-scroll" tabindex="0" role="region" aria-label="${esc(f.path)}, before and after"><table class="wf-split"><colgroup><col class="wf-cn"><col><col class="wf-cn"><col></colgroup><thead><tr><th colspan="2" scope="col">Before</th><th colspan="2" scope="col">After</th></tr></thead><tbody>${split}</tbody></table></div>`}<div class="${single ? '' : 'wf-phone '}wf-scroll"><table class="wf-one"><colgroup><col class="wf-cn"><col></colgroup><tbody>${one}</tbody></table></div></section>`;
  }).join('');
  const html = `<div class="wf-diff">${v?.text ? `<p class="wf-verdict${v.tone ? ` wf-${v.tone}` : ''}">${v.tone ? `<b aria-hidden="true">${WORDS[v.tone]}</b> ` : ''}<span>${esc(v.text)}</span></p>` : ''}<table class="wf-map"><thead><tr><th scope="col">${files.length} file${files.length > 1 ? 's' : ''}</th><th scope="col" class="r">Lines</th><th scope="col" aria-label="Size"></th>${files.some((q) => q.note) ? '<th scope="col">What changes</th>' : ''}</tr></thead><tbody>${map}</tbody></table>${body}</div>`;
  return { html, marks, rows: files.map((f) => ({ file: f.path, status: f.status, added: f.add, removed: f.del })) };
}
