// The signs of a page that nobody designed, read from its HTML and CSS by code.
//
// `lookProblems` looks for the habits that generated pages share: a value of its own in place of the
// look, equal cards in a row, a small label over each heading, and so on. It also compares the
// structure of the page, without its words, with the last artifacts: the same skeleton again is the
// quietest form of the same habit. Every finding is advice: it blocks nothing, and says what to do.
// It does not judge beauty. Pure.

import { parseColour } from './colour.mjs';
import { FONTS } from './index.mjs';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const HEADING = /^h[1-6]$/;
const BLOCKS = new Set(['h1', 'h2', 'h3', 'h4', 'p', 'ul', 'ol', 'dl', 'table', 'figure', 'pre', 'blockquote', 'aside', 'details', 'section', 'article', 'header', 'footer', 'nav', 'hr', 'form', 'svg', 'canvas', 'video', 'div', 'main']);
const MAX = 2_000_000;

/** The elements of a page as a tree of `{ tag, attrs, kids, text }`. A tag that nobody closed ends with its parent. */
function tree(html) {
  const root = { tag: '#root', attrs: {}, kids: [], text: '' };
  const stack = [root];
  const clean = html.slice(0, MAX).replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/<(script|style|template)\b[^<>]*>[\s\S]*?(?:<\/\1\s*>|$)/gi, '');
  for (const m of clean.matchAll(/<(\/?)([a-z][a-z0-9-]*)((?:"[^"]*"|'[^']*'|[^'"<>])*)>|([^<]+)/gi)) {
    const top = stack.at(-1);
    if (m[4] !== undefined) { top.text += m[4]; if (m[4].trim()) top.kids.push({ tag: '#text', attrs: {}, kids: [], text: m[4] }); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) { const at = stack.findLastIndex((n) => n.tag === tag); if (at > 0) stack.length = at; continue; }
    // A new block ends an open paragraph, as in a browser; the same goes for a list item and a cell.
    if (top.tag === 'p' && BLOCKS.has(tag) || top.tag === tag && ['li', 'td', 'th', 'tr', 'dt', 'dd'].includes(tag)) stack.pop();
    const attrs = {};
    for (const a of m[3].matchAll(/([a-z_:@][\w:.-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/gi)) attrs[a[1].toLowerCase()] ??= a[2] ?? a[3] ?? a[4] ?? '';
    const node = { tag, attrs, kids: [], text: '' };
    stack.at(-1).kids.push(node);
    if (!VOID.has(tag) && !/\/\s*$/.test(m[3])) { if (stack.length < 400) stack.push(node); }
  }
  return root;
}
const walk = function* walk(node, parent = null) { for (const kid of node.kids) { if (kid.tag === '#text') continue; yield [kid, node, parent]; yield* walk(kid, node); } };
const words = (node) => (node.tag === '#text' ? node.text : node.kids.map(words).join(' ')).replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ').trim();
const real = (node) => node.kids.filter((k) => k.tag !== '#text');

/** The rules of the page's own sheets and its style attributes: `[{ selector, decls: [[name, value]] }]`. */
function rulesOf(html) {
  const css = [...html.slice(0, MAX).matchAll(/<style\b[^<>]*>([\s\S]*?)(?:<\/style\s*>|$)/gi)].map((m) => m[1]).join('\n').replace(/\/\*[\s\S]*?(?:\*\/|$)/g, '');
  const decls = (body) => body.split(';').map((d) => { const at = d.indexOf(':'); return at < 0 ? null : [d.slice(0, at).trim().toLowerCase(), d.slice(at + 1).trim()]; }).filter((d) => d && /^-?-?[a-z][\w-]*$/.test(d[0]));
  // Each closing brace ends a rule; what stands between the last two opening ones is its selector.
  const out = css.split('}').flatMap((part) => { const at = part.lastIndexOf('{'); return at < 0 ? [] : [{ selector: part.slice(part.lastIndexOf('{', at - 1) + 1, at).trim(), decls: decls(part.slice(at + 1)) }]; });
  for (const m of html.slice(0, MAX).matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) out.push({ selector: null, decls: decls(m[1] ?? m[2]) });
  return out;
}

/**
 * The skeleton of a page without its words: how often each run of three blocks occurs. Keep it with an
 * artifact, and give it back in `recent`, so that the old page does not have to be read again.
 */
export function pageShape(html) {
  const seq = [];
  const visit = (node) => {
    for (const kid of real(node)) {
      const inline = !BLOCKS.has(kid.tag);
      if (!inline) {
        // How many rows or items there are is the content; that it is a long or a short one is the shape.
        const n = ['ul', 'ol', 'table', 'dl'].includes(kid.tag) ? (words(kid).length > 400 ? '+' : '') : kid.tag === 'div' || kid.tag === 'section' ? Math.min(real(kid).length, 6) : '';
        seq.push(`${kid.tag}${n}`);
      }
      if (inline || ['div', 'section', 'article', 'main', 'header', 'footer', 'aside'].includes(kid.tag)) visit(kid);
    }
  };
  visit(tree(String(html ?? '')));
  const shape = {};
  for (let i = 0; i + 2 < seq.length; i += 1) { const k = seq.slice(i, i + 3).join(' '); shape[k] = (shape[k] ?? 0) + 1; }
  return shape;
}
/** How much of two skeletons is the same, 0 to 1. */
export function sameShape(a, b) {
  let both = 0;
  let all = 0;
  for (const k of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) { const x = Number(a?.[k]) || 0; const y = Number(b?.[k]) || 0; both += Math.min(x, y); all += Math.max(x, y); }
  return all ? both / all : 0;
}

const COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch|oklab|lab|lch)a?\([^()]*\)/gi;
/** A colour with a hue of its own; black, white and greys pass. */
function chromatic(text) {
  const c = parseColour(text);
  if (!c) return !/^#/.test(text) && !/var\(/.test(text);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.hex.slice(i, i + 2), 16));
  return Math.max(r, g, b) - Math.min(r, g, b) > 24;
}
const px = (v) => { const m = /(-?\d*\.?\d+)(px|rem|em)?/.exec(v); return m ? Number(m[1]) * (/em/.test(m[2] ?? '') ? 16 : 1) : 0; };
const some = (list, n = 3) => [...new Set(list)].slice(0, n).join(', ');

/**
 * The signs of the generic look in a page: `[{ id, message, fix, blocks }]`; `blocks` is always false.
 * `recent` holds the last artifacts, newest first: HTML texts, or `{ title, html }`, or
 * `{ title, shape }` with a `pageShape`. The first eight count.
 */
export function lookProblems(html, { recent = [] } = {}) {
  const text = typeof html === 'string' ? html : '';
  const out = [];
  const say = (id, message, fix) => out.push({ id, message, fix, blocks: false });
  const root = tree(text);
  const nodes = [...walk(root)];
  const rules = rulesOf(text);
  const decls = rules.flatMap((r) => r.decls.map(([name, value]) => ({ selector: r.selector, name, value })));

  // 1. Values of its own: the page stays behind when the look changes.
  const raw = decls.filter((d) => !/^(?:mask|-webkit-mask)/.test(d.name)).flatMap((d) => (d.value.replace(/url\([^)]*\)/gi, '').match(COLOUR) ?? []).filter(chromatic));
  for (const [n] of nodes) for (const a of ['fill', 'stroke', 'stop-color', 'color', 'bgcolor']) if (n.attrs[a]?.match(COLOUR)?.some(chromatic)) raw.push(n.attrs[a]);
  if (raw.length) say('raw-colour', `${raw.length} colour${raw.length === 1 ? ' is' : 's are'} typed in (${some(raw)}), so the page keeps them when its look changes`, 'use var(--accent), var(--quiet), var(--series-1) or color-mix() of them');
  const faces = decls.filter((d) => d.name === 'font-family' || d.name === 'font').map((d) => d.value).filter((v) => !/var\(/.test(v) && (/["']/.test(v) || Object.keys(FONTS).some((f) => v.includes(f)) || /\b(?:Inter|Roboto|Poppins|Arial|Helvetica|Georgia)\b/i.test(v)));
  if (faces.length) say('own-face', `a font is named in the page (${some(faces, 2)}), and the look brings its own`, 'use var(--font-head), var(--font-body) or var(--font-mono)');

  // 2. Decoration that generated pages share.
  if (rules.some((r) => r.decls.some(([n, v]) => /^(?:-webkit-)?background-clip$/.test(n) && /\btext\b/.test(v)) && r.decls.some(([n, v]) => n.startsWith('background') && /gradient\(/.test(v)))) say('gradient-text', 'a heading is filled with a gradient', 'set it in one colour, and let size and weight do the work');
  if (rules.some((r) => r.decls.some(([n, v]) => /^border-(?:left|inline-start)(?:-width)?$/.test(n) && px(v) > 1.5 && px(v) < 12 && !/\bnone\b/.test(v)) && r.decls.some(([n]) => n === 'padding' || n.startsWith('padding-') || n.startsWith('background')))) say('side-stripe', 'a box has a coloured stripe on one side', 'use <aside>: each style draws it in its own way');
  if (rules.some((r) => r.decls.some(([n, v]) => n === 'border' && px(v) > 0 && !/\bnone\b/.test(v)) && r.decls.some(([n, v]) => n === 'box-shadow' && (v.match(/-?\d*\.?\d+px|\b0\b/g) ?? []).some((p) => px(p) >= 16)))) say('border-and-shadow', 'a box has a border and a wide soft shadow', 'one of them is enough to part it from the page');
  const purple = (v) => (v.match(COLOUR) ?? []).some((c) => { const p = parseColour(c); if (!p) return false; const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.hex.slice(i, i + 2), 16)); return b > 150 && b - g > 60 && r > 70 && r < b + 20; });
  if (decls.some((d) => /gradient\(/.test(d.value) && purple(d.value))) say('purple-gradient', 'a gradient goes through violet', 'use a flat colour of the look');

  // 3. The layout that fits any content, and so says nothing about this one.
  const kind = (n) => real(n).map((k) => (HEADING.test(k.tag) ? 'h' : k.tag)).join(' ');
  for (const [n] of nodes) {
    const cards = real(n);
    if (cards.length < 3 || cards.length > 9 || !['div', 'section', 'ul', 'main', 'article'].includes(n.tag) || /\bstats\b/.test(n.attrs.class ?? '')) continue;
    const first = kind(cards[0]);
    if (/\bh\b/.test(first) && /\bp\b/.test(first) && real(cards[0]).length <= 4 && cards.every((c) => ['div', 'article', 'li', 'section'].includes(c.tag) && kind(c) === first && words(c).length < 260)) {
      say('equal-cards', `${cards.length} equal cards of a heading and a line stand in a row`, 'a list, a table or one paragraph says which of them matters; make the first one larger if it does');
      break;
    }
  }
  const headings = nodes.filter(([n]) => HEADING.test(n.tag));
  const upper = new Set(rules.filter((r) => r.selector && r.decls.some(([n, v]) => n === 'text-transform' && /uppercase/.test(v))).flatMap((r) => [...r.selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1])));
  const labelled = headings.filter(([h, parent]) => {
    const before = real(parent)[real(parent).indexOf(h) - 1];
    if (!before || !['p', 'span', 'div', 'small'].includes(before.tag)) return false;
    const w = words(before);
    const classes = (before.attrs.class ?? '').split(/\s+/);
    return w.length > 0 && w.length < 34 && !/[.!?]$/.test(w) && (classes.some((c) => upper.has(c) || /eyebrow|kicker|overline/.test(c)) || (w === w.toUpperCase() && /[A-Z]{3}/.test(w)));
  });
  if (labelled.length >= 3) say('small-labels', `${labelled.length} headings have a small label above them`, 'take the labels away: a heading that needs one is not clear yet');
  const numbered = headings.filter(([h]) => /^0?\d{1,2}\s*[.)/:—–-]?\s+\S/.test(words(h)) && /^0\d|^\d{1,2}\s*[.)/:—–-]/.test(words(h)));
  if (numbered.length >= 3 && !nodes.some(([n]) => n.tag === 'ol')) say('numbered-headings', `${numbered.length} headings carry a number`, 'number only what has an order, and then use <ol>');
  if (headings.some(([h]) => /\p{Extended_Pictographic}/u.test(words(h).replace(/[©®™↔↕]/g, '')))) say('emoji-heading', 'a heading holds an emoji', 'take it away, or draw what it stands for');
  const box = (n) => /(?:^|[\s_-])(?:card|panel|box|tile)(?:$|[\s_-])/i.test(n.attrs.class ?? '');
  const inBox = (node, within) => real(node).some((k) => (within && box(k)) || inBox(k, within || box(k)));
  if (inBox(root, false)) say('card-in-card', 'a card stands in a card', 'one frame is enough: part the inside with space or a line');
  const centred = rules.some((r) => r.selector && /(?:^|,)\s*(?:body|main|html)\s*(?:,|$)/.test(r.selector) && r.decls.some(([n, v]) => n === 'text-align' && v.startsWith('center')));
  if (centred) say('all-centred', 'the whole page is centred', 'centre a title at most: text that starts at one edge is easier to read');
  const sections = nodes.filter(([n]) => n.tag === 'section');
  const moving = sections.filter(([n]) => /\b(?:fade|reveal|animate|slide-in|aos)/i.test(n.attrs.class ?? '') || 'data-aos' in n.attrs);
  if (sections.length >= 3 && moving.length === sections.length || rules.some((r) => /(?:^|,)\s*section\s*(?:,|$)/.test(r.selector ?? '') && r.decls.some(([n]) => n === 'animation'))) say('all-enter', 'each section moves in as the page scrolls', 'show the page at once, and let only a change move');

  // 4. The same skeleton again.
  const shape = pageShape(text);
  const size = Object.values(shape).reduce((a, b) => a + b, 0);
  let near = null;
  for (const [i, r] of (Array.isArray(recent) ? recent : []).slice(0, 8).entries()) {
    const old = typeof r === 'string' ? pageShape(r) : r?.shape ?? (typeof r?.html === 'string' ? pageShape(r.html) : null);
    if (!old || size < 6) continue;
    const share = sameShape(shape, old);
    if (share >= 0.85 && (!near || share > near.share)) near = { share, name: typeof r?.title === 'string' && r.title ? `“${r.title.slice(0, 60)}”` : i === 0 ? 'the last artifact' : `artifact ${i + 1} of the last eight` };
  }
  if (near) say('same-skeleton', `${Math.round(near.share * 100)}% of the structure is that of ${near.name}`, 'start from what is different in this content: lead with its table, its picture or its one number');
  return out;
}
