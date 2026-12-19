// The design canvas: every screen of one repo on one board.
//
// The design server serves this page at /r/<repo>/ with the data at ./state.json and the screen
// pages at ./s/screens/<key>.html, a saved version at ./versions/<workflow>/<id>/. A published snapshot sets window.WF_STATE and
// window.WF_SNAPSHOT (the page text of each screen), and has no write route.
//
// The file has two parts. `WF_CANVAS_LOGIC` holds the rules that need no browser: how a comment
// names its target, where a pin goes, how a dragged place is stored, what changed between two
// states. The tests load this part alone. The second part draws the canvas.

// eslint-disable-next-line no-var, no-unused-vars
var WF_CANVAS_LOGIC = (() => {
  'use strict';
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const clip = (s, max) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t; };

  // ---- the name of a comment's target

  const TAG_WORDS = {
    a: 'link', button: 'button', input: 'field', textarea: 'field', select: 'menu', img: 'image', svg: 'icon', picture: 'image',
    h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', h5: 'heading', h6: 'heading', p: 'text', li: 'list item', label: 'label',
    nav: 'navigation', table: 'table', td: 'cell', th: 'cell', video: 'video', summary: 'toggle', dialog: 'dialog', form: 'form',
  };
  const ROLE_WORDS = {
    button: 'button', link: 'link', tab: 'tab', checkbox: 'checkbox', switch: 'switch', radio: 'radio button', textbox: 'field',
    searchbox: 'field', img: 'image', heading: 'heading', menuitem: 'menu item', dialog: 'dialog', listitem: 'list item',
    navigation: 'navigation', slider: 'slider', combobox: 'menu', option: 'option',
  };
  const TYPE_WORDS = { checkbox: 'checkbox', radio: 'radio button', button: 'button', submit: 'button', range: 'slider' };
  /** The plain word for what an element is, or '' when it is only a box. */
  function roleWord({ tag = '', role = '', type = '' } = {}) {
    const t = String(tag).toLowerCase();
    return ROLE_WORDS[String(role).toLowerCase()] || (t === 'input' && TYPE_WORDS[String(type).toLowerCase()]) || TAG_WORDS[t] || '';
  }
  /**
   * How a comment names its target: by what the element is and what it says, for example
   * `the button "Chrome"`. `d` is `{ tag, role, type, name, text, block }`: `name` is the accessible
   * name (aria-label, alt, placeholder), `text` the element's own text, `block` true for a box that
   * holds other elements. Null gives the fallback.
   */
  function targetName(d) {
    if (!d) return 'an element of the screen';
    const word = roleWord(d);
    const said = clip(d.name || d.text, 40);
    if (word && said) return `the ${word} "${said}"`;
    if (said) return `the ${d.block ? 'block' : 'text'} "${said}"`;
    if (word) return `the ${word}`;
    return 'an element of the screen';
  }
  /** The name of a target as the server keeps it with the anchor: one clean line of at most 80 characters, or null. */
  const anchorLabel = (label) => clip(String(label ?? '').replace(/[\u0000-\u001f\u007f]/g, ' '), 80) || null;
  /**
   * The target of a thread: the element as it is now when the page has it (`desc`), else the name
   * that the comment kept (`anchor.label`), else the fallback.
   */
  function threadTarget(desc, anchor) {
    if (desc) return targetName(desc);
    return anchorLabel(anchor?.label) || 'an element of the screen';
  }
  /** Where a thread is: `Default state, Phone viewport, on the button "Chrome"`. */
  function whereText(anchor, label) {
    const a = anchor || {};
    const cap1 = (s) => `${String(s)[0].toUpperCase()}${String(s).slice(1)}`;
    const on = a.selector ? `on ${label || 'an element of the screen'}` : (a.x === null || a.x === undefined ? 'on the whole screen' : 'at a point of the screen');
    return [`${cap1(a.state || 'default')} state`, a.viewport ? `${cap1(a.viewport)} viewport` : null, on].filter(Boolean).join(', ');
  }

  // ---- the place of a pin

  /**
   * The place of a thread's pin on a screen, in page pixels, or null when the pin does not show.
   * `rect` is the rectangle of the anchor's element in this viewport (`{ left, top, width, height }`,
   * page pixels), or null when the selector finds nothing. The element places the pin in every
   * viewport. The stored point is a fraction of the viewport that the comment was made in, so it
   * places the pin only there, and inside the element only while the point is still on it.
   */
  function pinPlace(anchor, viewport, size, rect) {
    const a = anchor || {};
    const has = a.x !== null && a.x !== undefined && a.y !== null && a.y !== undefined;
    const same = !a.viewport || a.viewport === viewport;
    const point = has && same ? { x: a.x * size.width, y: a.y * size.height } : null;
    if (rect && (rect.width > 0 || rect.height > 0)) {
      const inside = point && point.x >= rect.left && point.x <= rect.left + rect.width && point.y >= rect.top && point.y <= rect.top + rect.height;
      return inside ? point : { x: rect.left + Math.min(12, rect.width / 2), y: rect.top + Math.min(12, rect.height / 2) };
    }
    return point;
  }

  // ---- a dragged place

  // A dragged place is saved in the units of one reference row height, so the same place fits
  // every viewport of the dock: a card that sits at row 2.5 of a column stays at row 2.5 when the
  // cards grow taller. The reference is a 1280x800 screen on a 300 px card.
  const LABEL_H = 56;
  const REF_PITCH = 188 + 64 + 32;
  const toStored = (p, pitch) => ({ x: Math.round(p.x), y: Math.round(LABEL_H + (p.y - LABEL_H) * REF_PITCH / pitch) });
  const fromStored = (p, pitch) => ({ x: Math.round(p.x), y: Math.round(LABEL_H + (p.y - LABEL_H) * pitch / REF_PITCH) });
  /** A press that moved less than this many pixels is a click: it opens the screen and pins nothing. */
  const DRAG_SLOP = 4;
  const isDrag = (dx, dy) => Math.hypot(dx, dy) >= DRAG_SLOP;
  /** The body of the layout write that deletes every dragged place. */
  const resetBody = (screens) => ({ positions: Object.fromEntries((screens || []).filter((s) => s.position).map((s) => [s.key, null])) });
  /** The columns that a group of `n` cards takes when a column holds at most `maxRows`. */
  const columnsFor = (n, maxRows) => Math.max(1, Math.ceil(n / maxRows));

  // ---- drafts

  /**
   * What the person typed and did not send yet, by key (`<screen>|new`, `<screen>|<thread>`).
   * A redraw, a live update and a reload of the page read the text back from here. `storage` is a
   * Storage or null; `name` is the storage key.
   */
  function createDrafts(storage = null, name = 'wf-canvas-drafts') {
    let map = {};
    try { map = JSON.parse(storage?.getItem(name) || '{}') || {}; } catch { map = {}; }
    if (typeof map !== 'object' || Array.isArray(map)) map = {};
    const save = () => { try { storage?.setItem(name, JSON.stringify(map)); } catch { /* the drafts last for this visit */ } };
    return {
      get: (key) => map[key] ?? '',
      set(key, text) { if (text) map[key] = String(text); else delete map[key]; save(); },
      clear(key) { delete map[key]; save(); },
      any: () => Object.values(map).some((t) => String(t).trim()),
      keys: () => Object.keys(map).filter((k) => String(map[k]).trim()),
    };
  }

  // ---- changes

  /** Two changes that wait together: every page and part that either names. */
  function mergeChange(a, b) {
    if (!a) return b;
    if (!b) return a;
    return { all: Boolean(a.all || b.all), assets: Boolean(a.assets || b.assets), catchUp: Boolean(a.catchUp || b.catchUp), pages: [...new Set([...(a.pages || []), ...(b.pages || [])])], parts: [...new Set([...(a.parts || []), ...(b.parts || [])])] };
  }
  /**
   * What differs between the state that the canvas holds and a newer one, for a canvas that was
   * away: the screens whose page changed or is new (`pages`), the screens that are gone
   * (`removed`), `all` when the token sheet or the component sheet changed (`sheets.fingerprint`),
   * and `lanes` when a sketch or a component did.
   */
  function diffStates(old, next) {
    const was = new Map((old?.screens || []).map((s) => [s.key, s.fingerprint]));
    const now = new Set((next?.screens || []).map((s) => s.key));
    const j = (v) => JSON.stringify(v ?? null);
    return {
      pages: (next?.screens || []).filter((s) => was.get(s.key) !== s.fingerprint).map((s) => s.key),
      removed: [...was.keys()].filter((k) => !now.has(k)),
      // Every page links the token sheet and the component sheet: a new fingerprint of the sheets is a new look of every screen.
      all: j(old?.tokens) !== j(next?.tokens) || (old?.sheets?.fingerprint ?? null) !== (next?.sheets?.fingerprint ?? null),
      lanes: j([old?.explore, old?.components, old?.references]) !== j([next?.explore, next?.components, next?.references]),
    };
  }

  // ---- the design system

  /** The kinds of tokens in the order the Tokens lane shows them. */
  const TOKEN_KIND_ORDER = ['color', 'font', 'type', 'weight', 'leading', 'space', 'size', 'radius', 'shadow', 'motion', 'layer', 'other'];
  /** The kind of a token named alone, for a token sheet from before the token model. */
  function kindOfToken(name) {
    const n = String(name ?? '').replace(/^--/, '').toLowerCase();
    if (/^(?:space|gap|inset|pad|padding|margin|gutter)(?:-|$)/.test(n)) return 'space';
    if (/^(?:radius|rounded|corner|round)(?:-|$)/.test(n)) return 'radius';
    if (/^(?:font|family|face)(?:-|$)/.test(n)) return 'font';
    if (/^(?:type|fs|font-size)(?:-|$)/.test(n)) return 'type';
    if (/^(?:weight|fw)(?:-|$)/.test(n)) return 'weight';
    if (/^(?:leading|line|lh)(?:-|$)/.test(n)) return 'leading';
    if (/^(?:shadow|elevation)(?:-|$)/.test(n)) return 'shadow';
    if (/^(?:duration|ease|easing|motion|delay)(?:-|$)/.test(n)) return 'motion';
    if (/^(?:z|layer)(?:-|$)/.test(n)) return 'layer';
    if (/^(?:size|width|height|icon|control|target|avatar)(?:-|$)/.test(n)) return 'size';
    return 'other';
  }
  /**
   * The tokens in groups by kind, in TOKEN_KIND_ORDER, each group in the order of the model: `[{ kind,
   * tokens }]`. A token with no known kind goes to `other`; a group with no token does not show.
   */
  function tokenGroups(tokens) {
    const by = new Map(TOKEN_KIND_ORDER.map((k) => [k, []]));
    for (const t of tokens || []) {
      const k = TOKEN_KIND_ORDER.includes(t?.kind) ? t.kind : (t?.kind ? 'other' : kindOfToken(t?.name));
      by.get(k).push(t);
    }
    return [...by].filter(([, list]) => list.length).map(([kind, list]) => ({ kind, tokens: list }));
  }
  /** The value of a token in each theme, in the order of the themes: `[{ theme, value }]`. */
  function themeValues(t, themes) {
    const values = t?.values || {};
    const names = (themes || []).map((x) => x.name).filter((n) => n in values);
    return names.length ? names.map((n) => ({ theme: n, value: values[n] })) : [{ theme: null, value: t?.value ?? '' }];
  }
  /** The mark of a thread that a reviewer agent opened (its first author is `review:<model>`): 'Review', else null. */
  const reviewMark = (t) => (/^review:/.test(String(t?.comments?.[0]?.author ?? '')) ? 'Review' : null);
  /** The mark of a component spec: null when it lacks nothing, else 'No spec' or the count of its gaps. */
  function specMark(c) {
    const problems = c?.problems || [];
    if (!problems.length) return null;
    if (problems.some((p) => p.cause === 'no-spec' || p.cause === 'no-page')) return 'No spec';
    return plural(problems.length, 'gap');
  }

  // ---- what needs the person

  /** True when a screen waits for a decision: it has a draft round after its last approval, or no approval. */
  const needsDecision = (screen, hasDraft) => screen?.exists !== false && (Boolean(hasDraft) || !(screen?.approvals || []).length);
  /** The words of a count of failing checks: one number for one thing, on the card and in the view. */
  const failText = (n) => `${plural(n, 'check')} fail${n === 1 ? 's' : ''}`;
  /**
   * How a reference shows: `picture`, `page` or `file`. A reference of the kind screen or canvas
   * is often a capture, a picture file: a picture in a frame shows at its full size and is cut,
   * so the file name decides before the kind.
   */
  function refShape(r) {
    if (r?.kind === 'image' || /\.(?:png|jpe?g|webp|gif|avif|svg)$/i.test(String(r?.file || ''))) return 'picture';
    return ['page', 'screen', 'canvas'].includes(r?.kind) ? 'page' : 'file';
  }
  /** The count of the failures of each check: `{ token: 12, layout: 7 }`. The state of the server carries it; a snapshot carries the failures. */
  function checkCounts(failures) {
    const counts = {};
    for (const f of failures || []) if (f && f.check) counts[f.check] = (counts[f.check] || 0) + 1;
    return counts;
  }
  /**
   * The causes of the failing checks of a screen, in one line: the name of each check with its
   * count, the most frequent first, at most `max` of them, then how many more checks fail:
   * `token 12 · component 9 · layout 7 · +2 more`. Checks with the same count go by name.
   */
  function failCauses(counts, max = 3) {
    const rows = Object.entries(counts || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const more = rows.length - max;
    return [...rows.slice(0, max).map(([name, n]) => `${name} ${n}`), more > 0 ? `+${more} more` : null].filter(Boolean).join(' · ');
  }

  // ---- the one status of a screen, the filters and the review queue

  // The facts of one screen that the board reads: `{ key, exists, failing, comments, fresh, draft,
  // approved, waiting }`. `failing` and `comments` are counts, `fresh` is 'new', 'changed' or null.
  /**
   * The one status that a card shows: the most urgent thing of its screen. A failing check comes
   * before an open comment, a comment before a change that the person did not see, a change before
   * a missing approval. `kind` names the look of the pill.
   */
  function statusOf(f) {
    const x = f || {};
    if (x.exists === false) return { kind: 'failing', text: 'No file' };
    if (x.failing) return { kind: 'failing', text: `${x.failing} failing` };
    if (x.comments) return { kind: 'comments', text: plural(x.comments, 'comment') };
    if (x.fresh) return { kind: 'changed', text: x.fresh === 'new' ? 'New' : 'Changed' };
    if (x.draft) return { kind: 'draft', text: 'Draft' };
    if (!x.approved) return { kind: 'draft', text: 'Not approved' };
    return { kind: 'approved', text: 'Approved' };
  }
  /**
   * The scale of a name on the board: it undoes the zoom, so a name reads at one size. Zoomed far
   * out it stops at NAME_MAX, so a name of one line stays in its own place above its frame.
   */
  const NAME_MAX = 2.4;
  const nameScale = (zoom) => Math.min(1 / zoom, NAME_MAX);
  /** The second line of a name shows from this zoom: under it there is no room for two lines. */
  const LINE_ZOOM = 0.6;
  /** The name of a key press, as the commands write it: `N`, `Shift N`, `Shift 1`, `+`, `?`, `Ctrl K`. Cmd counts as Ctrl. */
  const keyName = (e) => {
    if (!e.key || e.altKey) return '';
    const digit = e.shiftKey ? /^Digit([1-9])$/.exec(e.code || '')?.[1] : null;
    const key = digit || ({ '=': '+', _: '-' }[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key));
    // Shift is in the name of a letter and of a digit; another sign says it itself.
    const shift = digit || (e.shiftKey && /^[A-Z]$/.test(key)) ? 'Shift ' : '';
    return `${e.ctrlKey || e.metaKey ? 'Ctrl ' : ''}${shift}${key}`;
  };
  /** The viewport whose width is the nearest to the width of a window, by the ratio of the two. */
  const nearestViewport = (viewports, width) => Object.entries(viewports || {})
    .map(([name, size]) => [name, Math.abs(Math.log(parseInt(size, 10) / width))]).sort((a, b) => a[1] - b[1])[0]?.[0] ?? null;
  /**
   * The texts that differ between two pages, in the order of the new page: `[{ kind, was, now, at }]`,
   * with `kind` added, removed or changed, `at` the place in `now` and `old` the place in `was`. A removed text that a new text
   * takes the place of is one change. Two very long pages compare by their sets of texts.
   */
  function textDiff(was, now) {
    let from = 0;
    while (from < was.length && from < now.length && was[from] === now[from]) from += 1;
    let a = was.length;
    let b = now.length;
    while (a > from && b > from && was[a - 1] === now[b - 1]) { a -= 1; b -= 1; }
    const x = was.slice(from, a);
    const y = now.slice(from, b);
    const ops = [];
    if (x.length * y.length > 1e6) {
      const inX = new Set(x);
      const inY = new Set(y);
      x.forEach((t, i) => { if (!inY.has(t)) ops.push(['-', t, 0, i]); });
      y.forEach((t, j) => ops.push([inX.has(t) ? '=' : '+', t, j]));
    } else {
      // The longest list of texts that both pages hold in the same order.
      const len = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
      for (let i = x.length - 1; i >= 0; i -= 1) for (let j = y.length - 1; j >= 0; j -= 1) len[i][j] = x[i] === y[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
      for (let i = 0, j = 0; i < x.length || j < y.length;) {
        if (i < x.length && j < y.length && x[i] === y[j]) { ops.push(['=', y[j], j]); i += 1; j += 1; }
        else if (i < x.length && (j >= y.length || len[i + 1][j] >= len[i][j + 1])) { ops.push(['-', x[i], j, i]); i += 1; }
        else { ops.push(['+', y[j], j]); j += 1; }
      }
    }
    const out = [];
    let gone = [];
    for (const [op, text, j, i] of ops) {
      if (op === '=') gone = [];
      else if (op === '-') { const row = { kind: 'removed', was: text, now: null, at: Math.min(from + j, Math.max(0, now.length - 1)), old: from + i }; out.push(row); gone.push(row); }
      else if (gone.length) Object.assign(gone.shift(), { kind: 'changed', now: text, at: from + j });
      else out.push({ kind: 'added', was: null, now: text, at: from + j });
    }
    return out;
  }
  /** The places that two lists have in common, in the same order: `[[i, j]]`. Two very long lists pair by their place. */
  function commonOf(x, y) {
    if (x.length * y.length > 1e6) return x.slice(0, y.length).flatMap((v, i) => (v === y[i] ? [[i, i]] : []));
    const len = Array.from({ length: x.length + 1 }, () => new Uint32Array(y.length + 1));
    for (let i = x.length - 1; i >= 0; i -= 1) for (let j = y.length - 1; j >= 0; j -= 1) len[i][j] = x[i] === y[j] ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
    const out = [];
    for (let i = 0, j = 0; i < x.length && j < y.length;) {
      if (x[i] === y[j]) { out.push([i, j]); i += 1; j += 1; } else if (len[i + 1][j] >= len[i][j + 1]) i += 1; else j += 1;
    }
    return out;
  }
  /**
   * Pair the parts of an element in two versions: first the ones that are and say the same, then
   * between those the ones of the same class, then the ones of the same tag. `gone` and `fresh` have no pair.
   */
  function pairKids(a, b) {
    const same = [(n) => `${n.tag}|${n.name}|${n.words}`, (n) => `${n.tag}|${n.name}`, (n) => n.tag];
    const out = { pairs: [], gone: [], fresh: [] };
    const run = (x, y, pass) => {
      if (!x.length || !y.length || pass === same.length) { out.gone.push(...x); out.fresh.push(...y); return; }
      let i = 0;
      let j = 0;
      for (const [ci, cj] of [...commonOf(x.map(same[pass]), y.map(same[pass])), [x.length, y.length]]) {
        run(x.slice(i, ci), y.slice(j, cj), pass + 1);
        if (ci < x.length) out.pairs.push([x[ci], y[cj]]);
        i = ci + 1;
        j = cj + 1;
      }
    };
    run(a, b, 0);
    return out;
  }
  /** What can differ in the look of an element, as the list of differences names it. */
  const LOOKS = { text: 'Text', colour: 'Colour', type: 'Text style', spacing: 'Spacing', shape: 'Shape', layout: 'Layout', size: 'Size', picture: 'Picture', added: 'Added', removed: 'Removed' };
  /**
   * The look that differs between two pages, as `[{ kind, parts, was, now }]`: `parts` is each
   * property with its two values, `was` and `now` are the numbers of the elements. The same change on many elements is one
   * row. A page is a tree of `{ i, tag, name, text, words, pic, css, box, moves, kids }`. Each row is a cause:
   * an element that only moved or grew because another one changed has none.
   */
  function lookDiff(was, now) {
    const rows = [];
    const add = (kind, parts, x, y) => rows.push({ kind, parts, x: x?.i ?? null, y: y?.i ?? null });
    const near = (p, q) => Math.abs(p - q) <= 1;
    const beside = (p, q) => p.y.box.y < q.y.box.y + q.y.box.height && q.y.box.y < p.y.box.y + p.y.box.height;
    const why = (k) => k.own || k.inner;
    const px = (n) => `${Math.round(n)}px`;
    const pair = (x, y) => {
      const r = { x, y, own: x.text !== y.text, inner: false, frame: false, dw: y.box.width - x.box.width, dh: y.box.height - x.box.height };
      for (const kind of Object.keys(y.css)) {
        const parts = [...new Set([...Object.keys(x.css[kind] || {}), ...Object.keys(y.css[kind])])].filter((p) => x.css[kind]?.[p] !== y.css[kind][p]).map((p) => [p, x.css[kind]?.[p] ?? null, y.css[kind][p] ?? null]);
        if (!parts.length) continue;
        add(kind, parts, x, y);
        r.own = true;
        if (['spacing', 'shape', 'layout'].includes(kind)) r.frame = true;
      }
      if (x.pic !== y.pic) { add('picture', [], x, y); r.own = true; }
      const { pairs, gone, fresh } = pairKids(x.kids, y.kids);
      // An element with words is in the list of the texts already.
      for (const n of gone) if (!n.words) add('removed', [], n, null);
      for (const n of fresh) if (!n.words) add('added', [], null, n);
      r.inner = gone.length + fresh.length > 0;
      const kids = pairs.map(([p, q]) => pair(p, q));
      if (!r.frame) sizes(r, kids);
      r.inner ||= kids.some(why);
      return r;
    };
    const sizes = (r, kids) => {
      const grew = (k, d) => Math.abs(k[d]) > 1;
      const causes = kids.filter(why);
      const sized = [];
      for (const k of kids) {
        if (why(k)) continue;
        const parts = [];
        // A neighbour that changed can take or give room: that is no change of this one.
        if (grew(k, 'dw') && !grew(r, 'dw') && !causes.some((s) => near(s.dw, -k.dw) || (beside(s, k) ? s.frame : near(s.dw, k.dw)))) parts.push(['width', px(k.x.box.width), px(k.y.box.width)]);
        if (grew(k, 'dh') && !grew(k, 'dw') && !grew(r, 'dw') && !causes.some((s) => near(s.dh, -k.dh) || (beside(s, k) && near(s.dh, k.dh)))) parts.push(['height', px(k.x.box.height), px(k.y.box.height)]);
        if (parts.length) sized.push([k, parts]);
      }
      // All of them grew as much as the element around them: that one is the cause.
      if (!(sized.length > 1 && grew(r, 'dh') && sized.every(([k]) => near(k.dh, r.dh)))) for (const [k, parts] of sized) { add('size', parts, k.x, k.y); k.own = true; }
      if (grew(r, 'dw') || grew(r, 'dh') || r.inner || kids.some(why)) return;
      for (const k of kids) {
        // An element that an animation moves has no place to compare.
        if (k.x.moves || k.y.moves) continue;
        const by = (d) => Math.round((k.y.box[d] - r.y.box[d]) - (k.x.box[d] - r.x.box[d]));
        const to = [[by('x'), 'right', 'left'], [by('y'), 'down', 'up']].filter(([n]) => Math.abs(n) > 1).map(([n, plus, minus]) => `${Math.abs(n)}px ${n > 0 ? plus : minus}`).join(', ');
        if (to) { add('layout', [['place', null, to]], k.x, k.y); k.own = true; }
      }
    };
    pair(was, now);
    const out = new Map();
    for (const { kind, parts, x, y } of rows.sort((p, q) => (p.y ?? p.x) - (q.y ?? q.x))) {
      const id = parts.length ? JSON.stringify([kind, parts]) : `${kind}|${x}|${y}`;
      if (!out.has(id)) out.set(id, { kind, parts, was: [], now: [] });
      if (x !== null) out.get(id).was.push(x);
      if (y !== null) out.get(id).now.push(y);
    }
    return [...out.values()];
  }
  /** A computed value as a person reads it: a colour as its hex code, a length with one decimal. */
  const plainValue = (v) => String(v ?? '').replace(/rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/g, (m, r, g, b, a) => (a === '0' ? 'none' : `#${[r, g, b].map((n) => Number(n).toString(16).padStart(2, '0')).join('')}${a ? ` ${Math.round(a * 100)}%` : ''}`))
    .replace(/(\d+\.\d+)px/g, (m, n) => `${Math.round(n * 10) / 10}px`);

  // ---- the moves of the cards, and the fold of a device

  const samePlace = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  /**
   * The places that an undo writes, or with `again` a redo, for a move `{ key: [from, to] }`. A card
   * that somebody moved after it keeps its place. Null when no card is left.
   */
  function undoPlaces(step, again, placeOf) {
    const out = Object.entries(step).map(([key, [from, to]]) => (again ? [key, from, to] : [key, to, from]))
      .filter(([key, at]) => { const p = placeOf(key); return p !== undefined && samePlace(p, at); }).map(([key, , next]) => [key, next]);
    return out.length ? Object.fromEntries(out) : null;
  }
  /** The fold of a device between its two parts: `x` when they are side by side, `y` when one is over the other. Null for a flat window. */
  function foldOf(segments) {
    const s = [...(segments || [])];
    if (s.length !== 2) return null;
    const [a, b] = s.sort((p, q) => p.left - q.left || p.top - q.top);
    return b.left >= a.right ? { axis: 'x', from: Math.round(a.right), to: Math.round(b.left) } : b.top >= a.bottom ? { axis: 'y', from: Math.round(a.bottom), to: Math.round(b.top) } : null;
  }

  /** The time of the newest comment of some threads, or ''. */
  const newestComment = (threads) => (threads || []).flatMap((t) => t.comments || []).reduce((at, c) => (String(c.at || '') > at ? String(c.at) : at), '');
  /** The comments that are newer than the last one seen, and that somebody else wrote. */
  const unreadComments = (threads, mark, me) => (threads || []).flatMap((t) => t.comments || []).filter((c) => String(c.at || '') > String(mark || '') && (!me || c.author !== me));
  /** The items whose name or words hold every word of the search, the ones that start with it first. */
  const findItems = (items, q) => {
    const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
    const rank = (x) => (String(x.name).toLowerCase().startsWith(words[0] || '') ? 0 : 1);
    return (items || []).filter((x) => { const t = `${x.name} ${x.words || ''}`.toLowerCase(); return words.every((w) => t.includes(w)); })
      .map((x, i) => [rank(x), i, x]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
  };
  /** The part of the stage that no panel covers. Each side takes a rectangle, several, or null for a panel that does not show. */
  const freeRoom = (stage, { left, top, right, bottom }) => {
    const all = (x) => [x].flat().filter(Boolean);
    const l = Math.max(0, ...all(left).map((p) => p.right - stage.left));
    const t = Math.max(0, ...all(top).map((p) => p.bottom - stage.top));
    const r = Math.max(0, ...all(right).map((p) => stage.right - p.left));
    const b = Math.max(0, ...all(bottom).map((p) => stage.bottom - p.top));
    return { left: l, top: t, width: Math.max(1, stage.right - stage.left - l - r), height: Math.max(1, stage.bottom - stage.top - t - b) };
  };
  /**
   * The screens that more than half of the other screens link to: a tab bar or a home button. A
   * line to each of them says nothing, so the board does not draw it. A board of a few screens has none.
   */
  function sharedTargets(list) {
    const keys = new Set(list.map((s) => s.key));
    const count = new Map();
    for (const s of list) for (const to of new Set(s.links || [])) if (to !== s.key && keys.has(to)) count.set(to, (count.get(to) ?? 0) + 1);
    return new Set([...count].filter(([, n]) => n > 2 && n > (list.length - 1) / 2).map(([key]) => key));
  }
  /** True when a screen waits for a look: it changed or is new, a check fails on it, or a comment is open. */
  const waitsForLook = (f) => Boolean(f && f.exists !== false && (f.fresh || f.failing || f.comments));
  /** The keys of the screens that wait for a look, in the order given: the queue of a review. */
  const reviewQueue = (rows) => (rows || []).filter(waitsForLook).map((r) => r.key);
  /** Why a screen is in the queue, in one line: `Changed · 4 checks fail · 2 comments`. */
  const waitReasons = (f) => [f.fresh ? (f.fresh === 'new' ? 'New' : 'Changed') : null, f.failing ? failText(f.failing) : null, f.comments ? plural(f.comments, 'open comment') : null].filter(Boolean).join(' · ');
  /** The count of each filter chip: every screen, the changed or new ones, the failing ones, the commented ones, the ones with no approval. */
  function filterCounts(rows) {
    const n = (fn) => (rows || []).filter(fn).length;
    return { all: (rows || []).length, fresh: n((r) => r.fresh), failing: n((r) => r.failing), open: n((r) => r.comments), waiting: n((r) => r.waiting) };
  }
  /** How long ago a time was, in words: `just now`, `4 min ago`, `3 h ago`, `2 d ago`. Empty for no time. */
  function agoText(at, now = Date.now()) {
    const t = typeof at === 'number' ? at : Date.parse(at);
    if (!Number.isFinite(t)) return '';
    const min = Math.floor(Math.max(0, now - t) / 60000);
    if (min < 1) return 'just now';
    if (min < 60) return `${min} min ago`;
    if (min < 60 * 24) return `${Math.floor(min / 60)} h ago`;
    return `${Math.floor(min / (60 * 24))} d ago`;
  }
  /** The place of a screen in its flow: `entry` for the first, else `2 of 5`. `i` counts from 0. */
  const stepText = (i, n) => (n < 2 || i < 0 ? '' : i === 0 ? 'entry' : `${i + 1} of ${n}`);
  /** The names of the views, as the navigation and the address name them. */
  const VIEW_NAMES = ['screens', 'library', 'tokens', 'review', 'sketches', 'references'];
  /** The view that an address names (`#view=review`), or null. */
  function parseView(hash) {
    const v = new URLSearchParams(String(hash || '').replace(/^#/, '')).get('view');
    return VIEW_NAMES.includes(v) ? v : null;
  }

  // ---- the screen view

  /** The scale that fits panes of `widths` and one of `height` into the room, never above 100 %. */
  function fitScale({ availW, availH = Infinity, widths, height, gap = 24 }) {
    const total = widths.reduce((a, b) => a + b, 0);
    const byW = (availW - (widths.length - 1) * gap) / total;
    const s = Math.min(1, byW, availH / height);
    return Math.max(0.05, Number.isFinite(s) ? s : 1);
  }
  const capital = (t) => (t ? `${String(t)[0].toUpperCase()}${String(t).slice(1)}` : '');
  /**
   * The screens that Previous and Next walk from one screen. `order` is every screen in the order
   * of the board; `queue` holds the keys of the review queue when the screen was opened from it.
   * The list is the queue, else the screens of the flow in flow order, else the screens of the
   * area. Past an end of a flow or an area the walk goes on to the nearest screen outside it; the
   * queue stops at its ends.
   */
  function neighbours(order, key, queue = null) {
    const all = order || [];
    const cur = all.find((x) => x.key === key);
    if (!cur) return { kind: 'none', name: '', list: [], at: -1, prev: null, next: null };
    if (Array.isArray(queue) && queue.includes(key)) {
      const list = [...new Set(queue)].map((k) => all.find((x) => x.key === k)).filter(Boolean);
      const at = list.indexOf(cur);
      return { kind: 'queue', name: 'Review queue', list, at, prev: list[at - 1] ?? null, next: list[at + 1] ?? null };
    }
    const kind = cur.flow ? 'flow' : cur.area ? 'area' : 'board';
    const list = kind === 'board' ? all : all.filter((x) => (kind === 'flow' ? x.flow === cur.flow : x.area === cur.area));
    if (kind === 'flow') list.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    const at = list.indexOf(cur);
    const i = all.indexOf(cur);
    const outside = (by) => {
      for (let n = 1; n < all.length; n += 1) { const x = all[(((i + by * n) % all.length) + all.length) % all.length]; if (!list.includes(x)) return x; }
      return list.length > 1 ? list[(at + by + list.length) % list.length] : null;
    };
    return { kind, name: kind === 'flow' ? `${capital(cur.flow)} flow` : kind === 'area' ? capital(cur.area) : 'Screens', list, at, prev: list[at - 1] ?? outside(-1), next: list[at + 1] ?? outside(1) };
  }
  /**
   * The line under the title of the screen view: `Agent · chat flow · 1 of 6`, or the area alone
   * when the screen has no flow. While a sheet is open the line says what the mode does.
   */
  function subLine({ area = '', flow = '', at = -1, total = 0, queue = false, mode = 'view', touch = false, failing = 0, open = 0 } = {}) {
    if (mode === 'inspect') return `Inspecting · ${touch ? 'tap' : 'select'} any element`;
    if (mode === 'comment') return `Commenting · ${touch ? 'tap' : 'select'} an element`;
    if (mode === 'comments') return open ? plural(open, 'open comment') : 'Comments';
    if (mode === 'checks') return failing ? `Checks · ${failing} failing` : 'Checks · none fails';
    if (mode === 'why') return 'Why it looks like this';
    const place = total > 1 && at >= 0 ? `${at + 1} of ${total}` : null;
    return (queue ? ['Review queue', place] : [capital(area), flow ? `${flow} flow` : null, place]).filter(Boolean).join(' · ');
  }
  /** The comment that a failing check starts: its name, its message as one sentence, and the repair to ask for. */
  function findingComment(name, message, fix = '') {
    const m = String(message ?? '').replace(/\s+/g, ' ').trim();
    return `${name}: ${m}${/[.!?]$/.test(m) ? '' : '.'}${fix ? ` ${String(fix).trim()}` : ''}`;
  }
  /** The address of an open screen, so Back closes the view and a link opens one screen. */
  const hashOf = (f) => `#screen=${encodeURIComponent(f.key)}&viewport=${encodeURIComponent(f.viewport)}&state=${encodeURIComponent(f.state)}`;
  function parseHash(hash) {
    const p = new URLSearchParams(String(hash || '').replace(/^#/, ''));
    const key = p.get('screen');
    return key ? { key, viewport: p.get('viewport') || null, state: p.get('state') || null } : null;
  }
  /** The size of a viewport: `"375x812"` → `{ width, height }`; a value of another form gives the default. */
  function parseSize(text) {
    const m = /^(\d+)\s*[x×]\s*(\d+)$/i.exec(String(text ?? '').trim());
    return m && Number(m[1]) > 0 && Number(m[2]) > 0 ? { width: Number(m[1]), height: Number(m[2]) } : { width: 1280, height: 800 };
  }

  /** The next wait before the event stream opens again: 5 s, then twice as long each time, at most a minute. */
  const reopenDelay = (tries) => Math.min(60000, 5000 * 2 ** Math.max(0, Math.min(tries, 10)));

  /**
   * The keys of the pages that the data says must stay in a frame. A page with no such word may
   * still need one: the canvas tries to draw it, and the mount says when it cannot.
   */
  const framedKeys = (list) => new Set((list || []).filter((x) => x?.framed === true).map((x) => x.key));

  return { LOOKS, lookDiff, plainValue, samePlace, undoPlaces, foldOf, framedKeys, plural, clip, roleWord, targetName, anchorLabel, threadTarget, reopenDelay, whereText, pinPlace, LABEL_H, REF_PITCH, toStored, fromStored, DRAG_SLOP, isDrag, resetBody, columnsFor, createDrafts, mergeChange, diffStates, TOKEN_KIND_ORDER, tokenGroups, themeValues, specMark, reviewMark, needsDecision, failText, refShape, checkCounts, failCauses, statusOf, nameScale, LINE_ZOOM, freeRoom, keyName, findItems, newestComment, unreadComments, textDiff, nearestViewport, sharedTargets, waitsForLook, reviewQueue, waitReasons, filterCounts, agoText, stepText, VIEW_NAMES, parseView, fitScale, hashOf, parseHash, parseSize, neighbours, subLine, findingComment };
})();

(() => {
  'use strict';
  if (typeof document === 'undefined') return;
  const L = WF_CANVAS_LOGIC;
  const { plural } = L;
  const SNAP = window.WF_SNAPSHOT || null;
  const BASE = SNAP ? '' : location.pathname.replace(/[^/]*$/, '');
  // The inspector and the mode switch (canvas-inspect.js); a snapshot cannot reach its pages.
  const inspect = !SNAP && window.WF_CANVAS_INSPECT ? window.WF_CANVAS_INSPECT.create({ data: () => data, openComponent: (k) => { closeFocus(); panel(`component:${k}`); } }) : null;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  // `fk` is the focus key of a control: a redraw gives the focus back to the control with the same key.
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'fk') el.dataset.fk = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'text') el.textContent = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  };
  const params = new URLSearchParams(location.search);
  const ui = { view: 'grid', group: 'grid', review: null, viewport: null, state: 'default', q: '', area: '', workflow: params.get('workflow') || '', waiting: false, fresh: false, open: false, failing: false, zoom: 1, x: 24, y: 24, panel: null, fitted: false, version: '', trace: null, hover: null, dragging: 0, confirm: '' };
  let data = null;
  // The ETag of the state that the canvas holds, the time it loaded, and the token that a write carries.
  let stateEtag = null;
  let loadedAt = null;
  let token = null;
  // The last design audit of the repo (./audit.json): a read-only agent's report, not a check.
  let audit = null;
  // One question decides the layout, and the sheets ask it in the same words. A phone, and a phone on its
  // side, has a list of the screens and a tab bar; any larger window has the board.
  const LIST_QUERY = '(width < 600px), (height < 480px)';
  const phone = () => matchMedia(LIST_QUERY).matches;
  /** A board with little width, as on an open foldable: the navigation is its icons, and one screen shows with its panel only. */
  const mid = () => !phone() && (Boolean(fold) || matchMedia('(width < 900px)').matches);
  // The fold of a device that is half open, or null. The sheets read its two edges, so no control lies across it.
  let fold = null;
  function readFold() {
    let parts = null;
    try { parts = window.viewport?.segments; } catch { parts = null; }
    fold = L.foldOf(parts);
    const root = document.documentElement;
    if (fold) root.dataset.fold = fold.axis; else delete root.dataset.fold;
    root.style.setProperty('--fold-a', fold ? `${fold.from}px` : '');
    root.style.setProperty('--fold-b', fold ? `${fold.to}px` : '');
  }
  // The two sides of the screen view close, to give the screen the room: the list and the dock. The choice stays in this browser.
  const RAILS_KEY = 'wf-canvas-rails';
  const rails = { list: false, dock: false };
  try {
    const kept = JSON.parse(localStorage.getItem(RAILS_KEY) || '{}') || {};
    for (const k of Object.keys(rails)) rails[k] = kept[k] === true;
  } catch { /* a private window: every side is open */ }
  const setRail = (name, closed) => {
    rails[name] = Boolean(closed);
    try { localStorage.setItem(RAILS_KEY, JSON.stringify(rails)); } catch { /* the choice lasts for this visit */ }
  };
  // The theme of the canvas: the system decides, or the person. It changes the interface only, never
  // a design (canvas.css). The choice stays in this browser.
  const THEME_KEY = 'wf-canvas-theme';
  const THEMES = ['', 'light', 'dark'];
  let uiTheme = '';
  try { uiTheme = localStorage.getItem(THEME_KEY) || ''; } catch { /* a private window: the system decides */ }
  /** Give the interface a theme; `keep` writes the choice in this browser. */
  function setUiTheme(value, { keep = true } = {}) {
    uiTheme = THEMES.includes(value) ? value : '';
    if (uiTheme) document.documentElement.dataset.uiTheme = uiTheme; else delete document.documentElement.dataset.uiTheme;
    if ($('#ui-theme')) $('#ui-theme').value = uiTheme;
    if (keep) try { localStorage.setItem(THEME_KEY, uiTheme); } catch { /* the choice lasts for this visit */ }
  }
  setUiTheme(uiTheme, { keep: false });
  const GROUPS = ['grid', 'flow', 'slice'];
  /** The grouping of the screens: the one that shows, or the last one while another view shows. */
  const groupNow = () => (GROUPS.includes(ui.view) ? ui.view : ui.group);
  /** The name of the view that shows, as the navigation names it. */
  const viewName = () => (GROUPS.includes(ui.view) ? 'screens' : ui.view);
  const CARD_BASE = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--card-w')) || 300;
  const GAP_X = 64;
  const GAP_Y = 32;
  const LABEL_H = L.LABEL_H;
  const CAPTION_H = 64;
  // A column of the Areas layout holds at most this many screens; a larger group takes more columns.
  const MAX_ROWS = 6;
  const cap = (s) => (s ? `${String(s)[0].toUpperCase()}${String(s).slice(1)}` : '');
  const CHECK_NAMES = {
    contrast: 'Contrast', 'target-size': 'Target size', 'viewport-fit': 'Viewport fit', 'worst-case': 'Worst-case content', states: 'Missing states',
    display: 'Display bug', overlap: 'Overlapping text', token: 'Not a token', component: 'Not a component', script: 'Script error', version: 'Not a saved version', focus: 'Focus', frame: 'In a frame',
  };
  const DIMENSION_NAMES = { accessibility: 'Accessibility', performance: 'Performance', theming: 'Theming', responsive: 'Responsive', integrity: 'Integrity' };
  /** The audit findings of one screen, when the last audit is done. */
  const auditOf = (key) => (audit?.status === 'done' ? (audit.findings || []).filter((f) => f.screen === key) : []);

  /** A short line at the bottom of the window. `act`, `[name, fn]`, gives it a button, and it then stays longer. */
  function say(text, act = null) {
    const s = $('#status');
    const close = () => s.classList.remove('show');
    s.replaceChildren(text, ...(act ? [h('button', { type: 'button', onclick: () => { close(); act[1](); } }, act[0])] : []));
    s.classList.add('show');
    clearTimeout(say.t);
    say.t = setTimeout(close, act ? 6000 : 2600);
  }
  const vp = (name = ui.viewport) => L.parseSize(data?.viewports?.[name]);
  /** The second line of a screen: its key, its flow and its workflows. */
  const metaOf = (s) => [s.key, s.flow ? `${s.flow} flow` : null, (s.workflows || []).length ? `from ${s.workflows.join(', ')}` : null].filter(Boolean).join(', ');
  const titleOf = (s) => s?.title || s?.key || 'Screen';
  /** The place of a screen in its flow, among the screens of the repo: `entry`, or `2 of 5`. */
  let stepsHeld = null;
  function stepOf(s) {
    if (!s.flow) return '';
    if (stepsHeld?.of !== data) {
      const by = new Map();
      for (const x of data.screens) if (x.flow) { if (!by.has(x.flow)) by.set(x.flow, []); by.get(x.flow).push(x); }
      for (const list of by.values()) list.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.key.localeCompare(b.key));
      stepsHeld = { of: data, by: new Map([...by].map(([flow, list]) => [flow, list.map((x) => x.key)])) };
    }
    const keys = stepsHeld.by.get(s.flow) || [];
    return L.stepText(keys.indexOf(s.key), keys.length);
  }
  /** The one line under the title of a screen: its flow, its step, and its open comments when the pill says something else. */
  const lineOf = (s, st) => [s.flow ? `${cap(s.flow)} flow` : 'No flow', stepOf(s), st?.kind !== 'comments' && s.openComments && !versionAt(ui.version) ? plural(s.openComments, 'comment') : null].filter(Boolean).join(' · ');
  const day = (t) => String(t ?? '').slice(0, 10);
  const clock = (t) => (t ? new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '');

  // The height of the window, read once for each width: the bar of a phone browser hides while the
  // person scrolls, and the screen view must not change its sizes then.
  function roomH() {
    const w = document.documentElement.clientWidth;
    if (roomH.w !== w) { roomH.w = w; roomH.h = window.innerHeight; }
    return roomH.h;
  }
  // The sizes of one draw: the width of a card, the height of its frame, the step between two rows.
  let M = null;
  function measure() {
    const ph = phone();
    const v = vp();
    // The list of a narrow window holds no card: the sizes are of the cards of the board.
    const cardW = CARD_BASE;
    const frameH = Math.round(cardW * v.height / v.width);
    M = { phone: ph, v, cardW, frameH, cardH: frameH + CAPTION_H, pitch: frameH + CAPTION_H + GAP_Y, scale: cardW / v.width };
    return M;
  }

  // ------------------------------------------------------------ notices

  // The lines that stay until their cause ends: no connection, a restarted server, updates that
  // wait, a version of the past on the board. Each has an id, a text and up to one button.
  const notices = new Map();
  function notice(id, text, action = null) {
    const was = notices.get(id);
    if (was && was.text === text) return;
    notices.set(id, { text, action });
    drawNotices();
  }
  function unnotice(id) {
    if (notices.delete(id)) drawNotices();
  }
  function drawNotices() {
    $('#notice').replaceChildren(...[...notices].map(([id, n]) => h('div', { class: `note ${id}` }, h('span', {}, n.text),
      n.action ? h('button', { type: 'button', class: 'btn', onclick: n.action.run }, n.action.text) : null)));
  }

  // ------------------------------------------------------------ versions

  // A round is a draft on the way to a decision; an approved version is the decision. A ref is
  // `<workflow>/<id>`, and a snapshot has none, because only the server holds the pages.
  // The list is built once for each state.
  let versionsHeld = null;
  function allVersions() {
    if (SNAP) return [];
    if (versionsHeld) return versionsHeld;
    const out = [];
    for (const [workflow, list] of Object.entries(data.versions || {})) {
      const last = list.approved.at(-1)?.number ?? 0;
      for (const v of [...list.approved, ...list.rounds]) {
        const draft = v.kind === 'round';
        out.push({ ...v, ref: `${workflow}/${v.id}`, name: draft ? `v${v.number} round ${v.round}` : v.id, draft, pending: draft && v.number > last, open: list.open });
      }
    }
    versionsHeld = out.sort((a, b) => String(b.at).localeCompare(String(a.at)) || b.number - a.number || (b.round ?? 0) - (a.round ?? 0));
    return versionsHeld;
  }
  const versionAt = (ref) => (ref ? allVersions().find((v) => v.ref === ref) ?? null : null);
  const longName = (v) => (Object.keys(data.versions || {}).length > 1 ? `${v.workflow} ${v.name}` : v.name);
  const draftName = (v) => (v.draft ? `Draft: ${longName(v)}` : longName(v));
  /** The newest draft that changed a screen after its last approval. */
  let draftsHeld = null;
  function draftOf(s) {
    if (!draftsHeld) {
      draftsHeld = new Map();
      for (const v of allVersions()) if (v.pending) for (const key of v.changed || []) if (!draftsHeld.has(key)) draftsHeld.set(key, v);
    }
    return draftsHeld.get(s.key) ?? null;
  }
  /** True when a screen waits for the person's decision. */
  const waits = (s) => L.needsDecision(s, draftOf(s));
  /** The screens of the board: as they are now, or as the chosen version holds them. */
  function boardScreens() {
    const v = versionAt(ui.version);
    if (!v) return data.screens;
    return v.screens.map((e) => ({ approvals: [], failures: [], threads: [], captures: [], history: [], links: [], workflows: [v.workflow], ...data.screens.find((x) => x.key === e.key), ...e }));
  }
  function drawVersions() {
    const rows = allVersions().filter((v) => !ui.workflow || v.workflow === ui.workflow);
    $('#version-pick').hidden = !rows.length;
    if (!rows.some((v) => v.ref === ui.version)) ui.version = '';
    fill($('#version'), [['', 'Now'], ...rows.map((v) => [v.ref, draftName(v)])], ui.version);
    drawPast();
  }
  /** A version of the past on the board says so, with the way back. */
  function drawPast() {
    const past = versionAt(ui.version);
    if (past) notice('past', `The board shows ${draftName(past)}, not the screens as they are now. Comments and checks are of the screens as they are now.`, { text: 'Back to now', run: () => { ui.version = ''; $('#version').value = ''; drawPast(); render(); } });
    else unnotice('past');
  }
  /** Put a version back on the surface. The server saves it as a new round, never as an approval. */
  async function restore(v) {
    const j = await send(`versions/${v.workflow}/restore`, { id: v.id });
    if (focusState) { focusState.restoring = ''; focusState.compare = ''; }
    await load();
    say(j.tokensDiffer ? 'Restored as a new round. The token sheet stays as it is now.' : 'Restored as a new round. It needs a new approval.');
  }
  /** The versions of one screen: the drafts in progress, then each approved version with its rounds. */
  function versionList(s, f) {
    const held = allVersions().filter((v) => v.screens.some((e) => e.key === s.key));
    if (!held.length) return null;
    const row = (v) => {
      const key = `restore:${v.ref}`;
      return h('div', { class: `version${f.compare === v.ref ? ' on' : ''}` },
        h('div', { class: 'cap-row' }, h('span', { class: v.draft ? 'mark draft' : 'mark ok' }, v.draft ? 'Draft' : ''), h('b', {}, longName(v)), h('small', {}, day(v.at))),
        v.reason ? h('p', {}, v.reason) : null,
        h('div', { class: 'acts' },
          h('button', { type: 'button', class: 'btn quiet', fk: `cmp:${v.ref}`, 'aria-pressed': String(f.compare === v.ref), onclick: () => { f.compare = f.compare === v.ref ? '' : v.ref; drawFocus(); } }, 'Compare'),
          data.writable && v.open ? h('button', { type: 'button', class: 'btn quiet', fk: key, disabled: busy.has(key),
            onclick: () => { if (f.restoring === v.ref) act(key, () => restore(v), drawFocus); else { f.restoring = v.ref; drawFocus(); } } }, busy.has(key) ? 'Restoring…' : f.restoring === v.ref ? 'Confirm: put these screens back' : 'Restore') : null,
          f.restoring === v.ref && !busy.has(key) ? h('button', { type: 'button', class: 'btn quiet', fk: `norestore:${v.ref}`, onclick: () => { f.restoring = ''; drawFocus(); } }, 'Cancel') : null),
        failLine(key, () => act(key, () => restore(v), drawFocus)));
    };
    const under = (v) => held.filter((r) => r.draft && r.workflow === v.workflow && r.number === v.number);
    const waiting = held.filter((v) => v.pending);
    const approved = held.filter((v) => !v.draft);
    return [
      waiting.length ? [h('h4', {}, 'Rounds in progress'), ...waiting.map(row)] : null,
      ...approved.map((v) => [row(v), under(v).length ? h('details', { class: 'rounds', open: f.rounds.includes(v.ref),
        ontoggle: (e) => { f.rounds = e.target.open ? [...new Set([...f.rounds, v.ref])] : f.rounds.filter((x) => x !== v.ref); } },
      h('summary', {}, plural(under(v).length, 'round')), ...under(v).map(row)) : null]),
    ];
  }

  // ------------------------------------------------------------ writes

  // A write that runs, by key, and the last failure of each key. A control with a key shows
  // progress, cannot send twice, and offers Retry after a failure.
  const busy = new Set();
  const fails = new Map();
  async function act(key, fn, redraw = () => {}) {
    if (busy.has(key)) return;
    busy.add(key);
    fails.delete(key);
    redraw();
    try { await fn(); } catch (e) { fails.set(key, { text: e?.message || 'it failed', fix: e?.fix || null }); } finally { busy.delete(key); redraw(); }
  }
  /** The failure of a write: the reason, what to do about it on a second line when the server says, and Retry. */
  const failLine = (key, retry, lead = 'Not saved') => (fails.has(key) ? h('p', { class: 'fail', role: 'alert' }, `${lead}: ${fails.get(key).text}. `,
    retry ? h('button', { type: 'button', class: 'linkish', fk: `retry:${key}`, onclick: retry }, 'Retry') : null,
    fails.get(key).fix ? h('span', { class: 'fix' }, fails.get(key).fix) : null) : null);
  /** Read the write token again: a restarted server has a new one. */
  async function refreshToken() {
    try {
      const r = await fetch(`${BASE}state.json`, { cache: 'no-store' });
      const j = r.ok ? await r.json() : null;
      if (j?.writeToken) token = j.writeToken;
    } catch { /* the write says why it failed */ }
  }
  /** One write to the server. It throws with the reason when the server refuses or does not answer. */
  async function send(path, body) {
    const go = () => fetch(`${BASE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { 'x-wf-canvas': token } : {}) }, body: JSON.stringify(body) });
    let r = null;
    try {
      r = await go();
      // A refused write can be a token of the server before its restart: read the new one, and try once more.
      if (r.status === 403) { await refreshToken(); r = await go(); }
    } catch { throw new Error('the design server did not answer'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      // A refused write says why (`reason`), and sometimes what to do (`fix.do`).
      const e = new Error(String(j.reason || `the server answered ${r.status}`).replace(/[.\s]+$/, ''));
      e.fix = typeof j.fix?.do === 'string' ? j.fix.do : null;
      throw e;
    }
    return j;
  }
  /** A failure as one toast: the reason, then what to do. */
  const failToast = (lead, e) => say(`${lead}: ${e.message}.${e.fix ? ` ${e.fix}` : ''}`);

  // ------------------------------------------------------------ data

  // The failures of each screen that the screen view opened: the state holds only their counts.
  const failCache = new Map();
  let failEpoch = 0;
  function failuresFor(s) {
    if (s.failures) return { failures: s.failures, failureGroups: s.failureGroups };
    if (SNAP) return { failures: [], failureGroups: [] };
    const held = failCache.get(s.key);
    if (held) return held === 'loading' ? null : held;
    failCache.set(s.key, 'loading');
    const epoch = failEpoch;
    const done = (value) => { if (epoch !== failEpoch) return; failCache.set(s.key, value); if (focusState?.key === s.key) drawFocus(); };
    fetch(`${BASE}failures/${s.key}.json`, { cache: 'no-store' })
      .then(async (r) => { const j = await r.json().catch(() => null); if (!r.ok || !j || !Array.isArray(j.failures)) throw new Error(j?.reason || `the server answered ${r.status}`); return j; })
      .then(done, (e) => done({ error: e?.message || 'no answer' }));
    return null;
  }

  // The places of cards that were dragged and are not saved yet, by screen key.
  const moved = new Map();
  let lanesSig = '';
  /** Load the state and draw. With `ifChanged`, a state that the canvas holds already changes nothing, and the answer is false. */
  async function load({ ifChanged = false } = {}) {
    // The state and the audit load at the same time; the board draws once, when both are here.
    const [got] = await Promise.all([
      window.WF_STATE ? { state: window.WF_STATE, etag: null } : fetch(`${BASE}state.json`, { cache: 'no-cache' }).then(async (r) => {
        const j = await r.json().catch(() => null);
        if (!r.ok) throw new Error(j?.reason || `the server answered ${r.status}`);
        return { state: j, etag: r.headers.get('etag') };
      }, () => { throw new Error('the design server did not answer'); }),
      SNAP ? null : fetchAudit(),
      SNAP ? null : fetchApprovals(),
    ]);
    if (ifChanged && got.etag && got.etag === stateEtag) { loadedAt = Date.now(); unnotice('load'); return false; }
    const state = got.state;
    // A state of another shape never replaces the board that shows.
    if (!state || !Array.isArray(state.screens) || !state.viewports) throw new Error('the server sent no board');
    failEpoch += 1;
    failCache.clear();
    versionsHeld = null;
    draftsHeld = null;
    const old = data;
    data = state;
    noteMoves(old);
    stateEtag = got.etag;
    loadedAt = Date.now();
    if (data.writeToken) token = data.writeToken;
    for (const k of ['explore', 'references', 'tokens', 'components', 'decisions', 'cards', 'areas', 'workflows', 'states']) if (!Array.isArray(data[k])) data[k] = [];
    for (const sc of data.screens) { sc.threads ||= []; if (moved.has(sc.key)) sc.position = moved.get(sc.key); }
    lanesSig = JSON.stringify([data.explore, data.references, data.components, data.noComponents, data.tokens, data.screens.map((s) => s.tokens)]);
    seenInit();
    draftsInit();
    if (!SNAP) { pollAudit(); pollApprovals(); }
    $('#loading')?.remove();
    $('#loaderror')?.remove();
    unnotice('load');
    // The server could not commit the design records after a write: the comment is saved, the commit is not.
    const lost = data.recordsCommit?.failed || (data.recordsCommit?.ok === false ? data.recordsCommit : null);
    if (lost) notice('records', `Your change is saved, but the commit of the design records failed${lost.reason ? `: ${lost.reason}` : ''}. Tell the agent.`);
    else unnotice('records');
    // The list of screens does not read: the board is not empty, it is broken.
    if (data.manifestFault) notice('manifest', `The screens are not shown, because the list of screens cannot be read: ${data.manifestFault}. Tell the agent.`);
    else unnotice('manifest');
    document.title = `${data.repo || 'Design'} canvas`;
    const names = Object.keys(data.viewports);
    if (!names.includes(ui.viewport)) ui.viewport = phone() && names.includes('phone') ? 'phone' : names.includes('desktop') ? 'desktop' : names[0];
    if (!data.states.includes(ui.state)) ui.state = data.states[0] || 'default';
    // A phone has no room for the size in the dock; the screen view shows it.
    fill($('#viewport'), names.map((n) => [n, phone() || mid() ? cap(n) : `${cap(n)} ${String(data.viewports[n]).replace('x', '×')}`]), ui.viewport);
    fill($('#area'), [['', 'All areas'], ...data.areas.map((a) => [a, cap(a)])], ui.area);
    // A workflow of the address that the repo does not have filters nothing.
    if (ui.workflow && !data.workflows.includes(ui.workflow)) { say(`No workflow ${ui.workflow} on this board`); ui.workflow = ''; }
    for (const id of ['#workflow', '#workflow-m']) fill($(id), [['', 'All workflows'], ...data.workflows.map((w) => [w, w])], ui.workflow);
    drawVersions();
    drawStates();
    render();
    barHeight();
    if (ui.panel) panel(ui.panel, true);
    if (focusState) drawFocus();
    return true;
  }
  /** The board could not load: say why, keep what shows, and offer Retry. */
  function loadFailed(e) {
    const text = `The canvas could not load its data: ${e?.message || 'no reason'}.`;
    const retry = () => load().catch(loadFailed);
    if (data) { notice('load', `${text} The board shows the screens as of ${clock(loadedAt)}.`, { text: 'Retry', run: retry }); return; }
    $('#loading')?.remove();
    $('#loaderror')?.remove();
    $('#board').append(h('div', { class: 'empty', id: 'loaderror', role: 'alert' }, h('b', {}, 'The board did not load'), text, ' ',
      h('button', { type: 'button', class: 'btn', onclick: retry }, 'Retry')));
  }
  /** Fill a select, and keep it as it is when nothing differs: an open list stays open. */
  function fill(sel, rows, value) {
    const sig = JSON.stringify(rows);
    if (sel.dataset.sig !== sig) {
      sel.dataset.sig = sig;
      sel.replaceChildren(...rows.map(([v, t]) => h('option', { value: v }, t)));
    }
    sel.value = value ?? '';
  }
  /** The state that every screen of the board shows: one select behind the options of the bar. */
  function drawStates() {
    fill($('#state'), data.states.map((s) => [s, cap(s)]), ui.state);
  }
  function setState(s) {
    ui.state = s;
    drawStates();
    render();
  }
  /** The top edge of the board, for the lines that stay under the bar and for the panel. */
  function barHeight() {
    const chips = $('#chips');
    const wide = !phone();
    // The navigation first: the tools beside it take what it leaves, and wrap when that is little.
    document.documentElement.style.setProperty('--nav-w', `${wide ? Math.round($('#side').getBoundingClientRect().right) : 0}px`);
    const edge = wide ? Math.max($('#side').getBoundingClientRect().bottom, $('#bar-tools').getBoundingClientRect().bottom) : (chips.offsetParent ? chips : $('.bar')).getBoundingClientRect().bottom;
    document.documentElement.style.setProperty('--bar-h', `${Math.round(edge)}px`);
  }
  /** The room of the board that no panel covers, in pixels of the stage. Every fit and every jump uses it. */
  function freeArea() {
    const rect = (sel) => { const el = $(sel); return el && el.getClientRects().length ? el.getBoundingClientRect() : null; };
    return L.freeRoom($('#stage').getBoundingClientRect(), { left: null, top: [rect('#side'), rect('#bar-tools')], right: rect('#panel'), bottom: [rect('#chips'), rect('#zoom')] });
  }
  /** Hide every panel over the board, or show them again. */
  function setBare(on) {
    if (document.body.classList.contains('bare') === on) return;
    document.body.classList.toggle('bare', on);
    if (on) { $('#opts').open = false; say(`Interface hidden. ${keyWords('Ctrl .')} or Escape shows it again.`); } else barHeight();
  }
  const screenUrl = (key, state, at = null) => (SNAP ? null : at ? `${BASE}${at.includes('/') ? 'versions' : 'at'}/${at}/screens/${key}.html?state=${state}` : `${BASE}s/screens/${key}.html?state=${state}`);
  // A snapshot screen has no query string, so the state is set after the page's own script.
  const snapDoc = (key, state) => {
    const page = SNAP.screens[key] || '';
    const add = `<style>${String(SNAP.tokens || '').replace(/<\/style/gi, '<\\/style')}</style><script>document.documentElement.dataset.state=${JSON.stringify(state)}<\/script>`;
    const at = page.search(/<\/head>/i);
    // A function as the second part: a `$` of the token sheet stays a `$`.
    return at < 0 ? `${add}${page}` : `${page.slice(0, at)}${add}${page.slice(at)}`;
  };
  /** True when a frame holds an answer of the server that is not a page: the file is gone. */
  const notPage = (f) => { try { const t = f.contentDocument?.contentType; return Boolean(t) && !/html|xml/.test(t); } catch { return false; } };
  const missingText = (at) => (at ? 'This screen is not in the saved version.' : 'The file of this screen is gone.');
  const missingBox = (el, at) => h('div', { class: 'missing', style: `width:${el.style.width};height:${el.style.height};transform:${el.style.transform}` }, h('span', {}, missingText(at)));
  // The engine that draws a page in the canvas itself (canvas-mount.js).
  const MOUNT = window.WF_CANVAS_MOUNT || null;
  /** The view of a page, mounted or in a frame: one handle to read both. Null while the page is not in. */
  function viewOf(el) {
    const v = el?.isConnected ? MOUNT?.viewOf(el) : null;
    return v && !(v.kind === 'frame' && v.root.readyState === 'loading') ? v : null;
  }
  /** The page in a box: a mount, or the frame that took its place. */
  const pageIn = (box) => box.querySelector(':scope > .wf-page, :scope > iframe');
  /** The address that the mount reads a screen from: one page for all its states. */
  const pageUrl = (key, at) => screenUrl(key, 'default', at).split('?')[0];
  const ready = (el) => el.dispatchEvent(new CustomEvent('wf-ready', { bubbles: true }));
  /**
   * A screen in a frame: the page of a snapshot, and a page that the canvas cannot draw itself.
   * `why` says what keeps the page in a frame. With `play` the frame takes the keys and scrolls.
   */
  function iframeFor(key, state, at = null, { play = false, why = null } = {}) {
    // A screen is an artboard, not a window: a scrollbar would take width from the page.
    const f = h('iframe', { title: key, tabindex: play ? null : '-1', scrolling: play ? null : 'no', 'data-state': state, sandbox: SNAP ? 'allow-scripts' : 'allow-scripts allow-same-origin' });
    Object.assign(f, { wfPage: { key, at, play }, wfWhy: why });
    if (SNAP) f.srcdoc = snapDoc(key, state);
    else f.src = screenUrl(key, state, at);
    f.addEventListener('load', () => {
      if (!SNAP) {
        if (notPage(f)) { f.replaceWith(missingBox(f, at)); return; }
        // The state can change before the page loads; the page then shows the state of the frame.
        try { f.contentDocument.documentElement.dataset.state = f.dataset.state; } catch { /* no access */ }
      }
      ready(f);
    });
    return f;
  }
  // The data names the pages that must stay in a frame. The canvas asks the mount for no such page:
  // the mount would read the whole page only to say no, and the frame would then read it again.
  // The word is about the page as it is now, so a page of an older version is tried as before.
  const FRAMED_WHY = ['the page cannot be drawn in the canvas'];
  let framedOf = null;
  let framedSet = new Set();
  function mustFrame(key, at = null) {
    if (at || !data) return false;
    if (framedOf !== data) { framedOf = data; framedSet = L.framedKeys(data.screens); }
    return framedSet.has(key);
  }
  /**
   * The page of a screen, drawn in the canvas: a host that the mount fills. A page that the mount
   * cannot draw comes in a frame, in the place of the host. Both say `wf-ready` to the box around
   * them each time their page is in. The host takes no key until the links are on, like the frame.
   */
  function frameFor(key, state, at = null, { play = false } = {}) {
    if (SNAP || !MOUNT) return iframeFor(key, state, at, { play });
    if (mustFrame(key, at)) return iframeFor(key, state, at, { play, why: FRAMED_WHY });
    const host = h('div', { class: 'wf-page', tabindex: play ? null : '-1', 'data-state': state });
    host.wfPage = { key, at, play };
    host.addEventListener('wf-load', () => {
      // The state can change before the page is in; the page then shows the state of the host.
      host.wfView.setState(host.dataset.state);
      ready(host);
    });
    host.addEventListener('wf-link', (e) => { if (focusState?.play && host.closest('.shot.now')) followLink(e.detail.anchor.getAttribute('href'), host.wfView.baseURI); });
    fillPage(host);
    return host;
  }
  // The mount draws a page in one step. Pages that come together (the first load, a pan, a change
  // of a sheet) would all be drawn in one long step that holds the browser. So the files of every
  // page are read at once, but the pages are drawn one at a time, and the browser gets a turn
  // when one more page like the last would take the turn past TURN_MS: small pages go several to
  // a turn, a large page goes alone. A page of the screen view goes before the pages of the board.
  const TURN_MS = 30;
  const turns = [];
  let turning = false;
  const breath = () => new Promise((ok) => { if (window.scheduler?.postTask) window.scheduler.postTask(ok, { priority: 'user-blocking' }); else setTimeout(ok, 0); });
  async function takeTurns() {
    if (turning) return;
    turning = true;
    let from = performance.now();
    while (turns.length) {
      const before = performance.now();
      await turns.shift()();
      const now = performance.now();
      if (turns.length && now - from + (now - before) >= TURN_MS) { await breath(); from = performance.now(); }
    }
    turning = false;
  }
  /** Run `job` when its turn comes; the promise gives what the job gives. */
  function inTurn(job, first = false) {
    return new Promise((ok, no) => {
      turns[first ? 'unshift' : 'push'](() => Promise.resolve().then(job).then(ok, no));
      takeTurns();
    });
  }
  /** Read the files of a page now, then draw the page with `draw` in its turn. */
  const drawInTurn = (url, draw) => MOUNT.load(url).catch(() => null).then(() => inTurn(draw, Boolean(focusState)));
  function fillPage(host) {
    const { key, at } = host.wfPage;
    drawInTurn(pageUrl(key, at), () => MOUNT.mount(host, pageUrl(key, at), { state: host.dataset.state }))
      .catch(() => ({ fallback: true, reasons: ['the canvas could not draw it'] }))
      .then((r) => { if (r.fallback) inFrame(host, r); });
  }
  /** Put a frame in the place of a page that the mount cannot draw, or the word that its file is gone. */
  function inFrame(el, r) {
    if (!el.parentNode) return;
    const { key, at, play } = el.wfPage;
    const next = r.missing ? missingBox(el, at) : iframeFor(key, el.dataset.state, at, { play, why: r.reasons });
    if (!r.missing) next.style.cssText = el.style.cssText;
    el.replaceWith(next);
  }
  /**
   * Show another state of a page. A page shows the state that its root element names, so a loaded
   * page changes state with no reload. A snapshot page has no origin to reach, so it loads again.
   */
  function setFrameState(f, key, state, at = null) {
    if (f.dataset.state === state) return;
    f.dataset.state = state;
    if (f.tagName !== 'IFRAME') { f.wfView?.setState(state); return; }
    if (SNAP) { f.srcdoc = snapDoc(key, state); return; }
    try { f.contentDocument.documentElement.dataset.state = state; } catch { f.src = screenUrl(key, state, at); }
  }

  // ------------------------------------------------------------ live frames

  // A live page is a whole document: on a board of 200 screens, 200 documents. So a frame holds its
  // page only while it is near the view, and at most MAX_LIVE frames hold a page at a time: the
  // others show the name of their screen and load when a page leaves the view. Zoomed far out, a
  // screen shows its approval picture when that still shows its page, else its name.
  // A frame has `make`, which makes its page, `pic`, and `name`.
  const FAR = 0.35;
  const MAX_LIVE = 48;
  let watcher = null;
  let wasFar = false;
  function watch(frame) {
    const root = phone() ? null : $('#stage');
    if (watcher?.root !== root) {
      watcher?.io.disconnect();
      const io = new IntersectionObserver((entries) => {
        let freed = false;
        for (const e of entries) { e.target.near = e.isIntersecting; if (fillFrame(e.target)) freed = true; }
        if (freed) fillWaiting();
      }, { root, rootMargin: '25%' });
      watcher = { root, io };
      for (const f of $$('#board .frame')) if (f.make && f !== frame) io.observe(f);
    }
    watcher.io.observe(frame);
  }
  function unwatch(el) {
    for (const f of el.matches('.frame') ? [el] : $$('.frame', el)) watcher?.io.unobserve(f);
  }
  const liveCount = () => $$('#board > .card > .frame[data-fill="live"]').length;
  /**
   * Give a frame what its place asks for: nothing away from the view, the picture or the name far
   * out, else the page. Returns true when a page left the board, so a frame that waits can load.
   */
  function fillFrame(frame) {
    const far = ui.zoom < FAR && !phone();
    let want = !frame.near ? 'none' : far ? (frame.pic ? 'pic' : frame.name ? 'name' : 'live') : 'live';
    const was = frame.dataset.fill;
    if (want === 'live' && was !== 'live' && frame.name && liveCount() >= MAX_LIVE) want = 'wait';
    if (was === want) return false;
    frame.dataset.fill = want;
    frame.querySelector(':scope > .wf-page, :scope > iframe, :scope > img.pic, :scope > .ph, :scope > .missing')?.remove();
    if (want === 'live') frame.append(frame.make());
    else if (want === 'pic') frame.append(h('img', { class: 'pic', src: frame.pic, alt: '' }));
    else if (want === 'name' || want === 'wait') frame.append(h('span', { class: 'ph' }, frame.name));
    return was === 'live';
  }
  /** Load the frames that waited for room. */
  function fillWaiting() {
    for (const f of $$('#board .frame[data-fill="wait"]')) { if (liveCount() >= MAX_LIVE) break; fillFrame(f); }
  }
  /** After a zoom across the far line, swap the pages, the pictures and the names. */
  function zoomFill() {
    const far = ui.zoom < FAR;
    if (far === wasFar) return;
    wasFar = far;
    for (const f of $$('#board .frame')) if (f.make) fillFrame(f);
    fillWaiting();
  }

  // ------------------------------------------------------------ the board

  function matches(s) {
    const q = ui.q.toLowerCase();
    if (q && ![s.key, s.title, s.area, s.flow].some((v) => String(v || '').toLowerCase().includes(q))) return false;
    if (ui.area && s.area !== ui.area) return false;
    if (ui.workflow && !(s.workflows || []).includes(ui.workflow)) return false;
    if (ui.waiting && !waits(s)) return false;
    if (ui.fresh && !unseenOf(s)) return false;
    if (ui.open && !s.openComments) return false;
    if (ui.failing && !failTotal(s)) return false;
    // A traced token or component leaves only the screens that use it.
    const t = ui.hover || ui.trace;
    if (t && !((t.kind === 'token' ? s.tokens : s.components) || []).includes(t.key)) return false;
    return true;
  }
  const traceId = (t) => (t ? `${t.kind}:${t.key}` : '');
  /**
   * Leave out the screens that the search box, the filter chips and the trace do not match, with no
   * new screen frame: dimmed on the board, left out of the list of a phone. The row of the chips
   * says how many show.
   */
  function applyFilter() {
    if (!data) return;
    const list = boardScreens();
    const byKey = new Map(list.map((s) => [s.key, s]));
    const shown = new Set(list.filter(matches).map((s) => s.key));
    if (M?.phone) drawList(list, shown);
    else for (const card of $$('#board > .card')) card.classList.toggle('dim', byKey.has(card.dataset.key) && !shown.has(card.dataset.key));
    const on = traceId(ui.hover || ui.trace);
    for (const el of $$('[data-trace]')) el.classList.toggle('on', el.dataset.trace === on);
    const out = $('#shown');
    const filtered = shown.size !== list.length;
    out.hidden = !filtered;
    out.textContent = filtered ? (shown.size ? `${shown.size} of ${plural(list.length, 'screen')}` : 'No screen matches') : '';
    $('#nomatch')?.remove();
    if (filtered && !shown.size && list.length) {
      $(M?.phone ? '#list' : '#board').append(h('div', { class: 'empty nomatch', id: 'nomatch' }, h('b', {}, 'No screen matches'), 'The search and the filters leave no screen. ',
        h('button', { type: 'button', class: 'btn', onclick: clearFilters }, 'Show every screen')));
    }
    drawHits();
  }
  function clearFilters() {
    Object.assign(ui, { q: '', area: '', workflow: '', waiting: false, fresh: false, open: false, failing: false, trace: null, hover: null });
    $('#q').value = '';
    $('#area').value = '';
    $('#workflow').value = '';
    $('#workflow-m').value = '';
    $('#trace').hidden = true;
    drawVersions();
    drawShell();
    barHeight();
    applyFilter();
  }
  /** Pin a trace, or clear it: the same token or component again clears it. */
  function traceTo(t) {
    ui.trace = t && traceId(t) !== traceId(ui.trace) ? t : null;
    ui.hover = null;
    const chip = $('#trace');
    chip.hidden = !ui.trace;
    if (ui.trace) {
      const name = ui.trace.kind === 'token' ? ui.trace.key : data.components.find((c) => c.key === ui.trace.key)?.title || ui.trace.key;
      const n = boardScreens().filter(matches).length;
      chip.textContent = `${plural(n, 'screen')} use${n === 1 ? 's' : ''} ${name} ×`;
      chip.setAttribute('aria-label', `Show every screen, not only the screens that use ${name}`);
    }
    barHeight();
    applyFilter();
  }
  /** The second line of a slice row: its screens, its approval, its checks and its comments. */
  const sliceSummary = (c, n) => [plural(n, 'screen'),
    c.approval ? 'Approved' : 'Not approved',
    c.checks ? (c.checks.passed ? 'Checks pass' : L.failText(c.checks.failures)) : null,
    c.openComments ? plural(c.openComments, 'open comment') : null].filter(Boolean).join(' · ');
  /**
   * The automatic place of each screen: columns by area, rows by flow, or rows by slice, in flow
   * order. `places` holds every card of the board in the order of a walk. In the slices layout a
   * screen of two slices shows in both rows, and `pos` holds its first place. Each label holds the
   * keys of its screens.
   */
  function autoLayout(list) {
    const view = groupNow();
    const w = M.cardW + GAP_X;
    const pos = {};
    const places = [];
    const labels = [];
    if (view === 'slice') {
      const shown = new Set(list.map((s) => s.key));
      let y = 0;
      const row = (text, sub, keys) => {
        labels.push({ text, sub, x: 0, y, slug: true, keys, width: Math.max(1, keys.length) * w - GAP_X });
        keys.forEach((key, i) => { const p = { x: i * w, y: y + LABEL_H }; places.push({ key, ...p }); pos[key] ??= p; });
        y += M.cardH + LABEL_H + 48;
      };
      for (const c of data.cards) {
        const keys = c.screens.map((x) => x.key).filter((k) => shown.has(k));
        if (keys.length) row(`${c.workflow}${c.slice && !String(c.slice).startsWith('(') ? `, slice ${c.slice}` : ''}`, sliceSummary(c, keys.length), keys);
      }
      const rest = list.filter((s) => !(s.key in pos)).map((s) => s.key);
      if (rest.length) row('No slice', plural(rest.length, 'screen'), rest);
      return { pos, places, labels };
    }
    // A screen with no area groups with the screens of its flow, so "No area" holds only what has neither.
    const NONE = '\u0000';
    const groupKey = view === 'flow' ? (s) => s.flow || NONE : (s) => s.area || (s.flow ? `\u0001${s.flow}` : NONE);
    const nameOf = (g) => (g === NONE ? (view === 'flow' ? 'No flow' : 'No area') : g.startsWith('\u0001') ? `${cap(g.slice(1))} flow` : cap(g));
    // Areas follow the manifest's list, the order of the product's navigation. A flow follows
    // the area of its first screen. A screen with no area or no flow goes last.
    const areaRank = (a) => { const i = (data.areas || []).indexOf(a); return i < 0 ? (a ? 1e6 : 2e6) : i; };
    const byGroup = new Map();
    for (const s of list) { const g = groupKey(s); if (!byGroup.has(g)) byGroup.set(g, []); byGroup.get(g).push(s); }
    for (const members of byGroup.values()) members.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.key.localeCompare(b.key));
    const rank = (g) => {
      if (g === NONE) return 9e9;
      const first = byGroup.get(g)[0];
      if (view === 'flow') return areaRank(first.area) * 1000 + (first.order ?? 999);
      return g.startsWith('\u0001') ? 3e6 : areaRank(g);
    };
    const groups = [...byGroup.keys()].sort((a, b) => rank(a) - rank(b) || nameOf(a).localeCompare(nameOf(b)));
    let col = 0;
    groups.forEach((g, gi) => {
      const members = byGroup.get(g);
      const keys = members.map((s) => s.key);
      if (view === 'flow') {
        const y = gi * (M.cardH + LABEL_H + 48);
        labels.push({ text: nameOf(g), n: members.length, x: 0, y, keys, width: members.length * w - GAP_X });
        members.forEach((s, i) => { pos[s.key] = { x: i * w, y: y + LABEL_H }; });
      } else {
        // A long group takes more columns, so no column runs far below the window.
        const cols = L.columnsFor(members.length, MAX_ROWS);
        const rows = Math.ceil(members.length / cols);
        labels.push({ text: nameOf(g), n: members.length, x: col * w, y: 0, keys, width: cols * w - GAP_X });
        members.forEach((s, i) => { pos[s.key] = { x: (col + Math.floor(i / rows)) * w, y: LABEL_H + (i % rows) * M.pitch }; });
        col += cols;
      }
      for (const s of members) places.push({ key: s.key, ...pos[s.key] });
    });
    return { pos, places, labels };
  }

  /** The number of check failures of a screen in one viewport and state, and in all. */
  const failCount = (s, viewport, state) => (s.failureCounts ? s.failureCounts[`${viewport}|${state}`] ?? 0 : (s.failures || []).filter((f) => f.viewport === viewport && f.state === state).length);
  const failTotal = (s) => s.failureTotal ?? (s.failures || []).length;
  /** The place of a dragged card in this draw, or null. The Areas layout alone keeps dragged places. */
  const draggedPlace = (s) => (ui.view === 'grid' && s.position ? L.fromStored(s.position, M.pitch) : null);

  /**
   * Draw the board. A card keeps its element and its page from one draw to the next: a page moves
   * in the document only by a reload, so the draw moves, sizes and relabels the cards in place, and
   * a new viewport or state changes the page with no reload. Only a new version makes new pages.
   */
  function render() {
    // A resize can come before the data does.
    if (!data) return;
    inspect?.bar(data);
    measure();
    drawShell();
    const side = sideView();
    if (libraryView() || side) return;
    const board = $('#board');
    $('#edges').replaceChildren();
    for (const el of $$(':scope > .area-label, :scope > .empty:not(.nomatch)', board)) el.remove();
    const list = boardScreens();
    const past = versionAt(ui.version);
    board.hidden = M.phone;
    $('#list').hidden = !M.phone;
    if (M.phone) {
      // The list of a phone holds no page: the cards of a wide window go.
      for (const c of $$(':scope > .card', board)) { unwatch(c); c.remove(); }
      drawArrange(false);
      applyFilter();
      return;
    }
    $('#list').replaceChildren();
    if (!list.length) {
      for (const c of $$(':scope > .card', board)) { unwatch(c); c.remove(); }
      board.append(h('div', { class: 'empty' }, h('b', {}, 'No screens yet'), 'The design stage draws the screens of this repo here. Start it in the chat with /wf design.'));
      drawArrange(false);
      if (!ui.fitted) { ui.fitted = true; fit(); } else place();
      applyFilter();
      return;
    }
    const { pos, places, labels } = autoLayout(list);
    const at = (s) => draggedPlace(s) || pos[s.key];
    for (const l of labels) {
      const el = h('h2', { class: `area-label${l.slug ? ' slug' : ''}`, style: `left:${l.x}px;top:${l.y}px;--w:${Math.max(l.width, M.cardW)}px`, title: l.text },
        h('span', {}, l.text), h('small', {}, l.sub ?? plural(l.n, 'screen')));
      el.keys = l.keys;
      board.append(el);
    }
    const byKey = new Map(list.map((s) => [s.key, s]));
    const old = new Map($$(':scope > .card', board).map((c) => [c.dataset.slot, c]));
    const count = new Map();
    places.forEach((place0) => {
      const s = byKey.get(place0.key);
      // A screen of two slices has two cards: the slot tells them apart.
      const n = count.get(s.key) ?? 0;
      count.set(s.key, n + 1);
      const slot = `${s.key}#${n}`;
      const p = draggedPlace(s) || place0;
      let card = old.get(slot);
      old.delete(slot);
      if (card && card.dataset.at !== (ui.version || '')) { unwatch(card); card.remove(); card = null; }
      if (!card) {
        card = newCard(s, slot);
        board.append(card);
      }
      updateCard(card, s, past, p);
    });
    for (const c of old.values()) { unwatch(c); c.remove(); }
    drawEdges(ui.view === 'flow' && linksOn ? list : [], at);
    $('#links-row').hidden = ui.view !== 'flow';
    drawArrange(Boolean(data.writable && ui.view === 'grid' && !past && list.some((s) => s.position)));
    if (!ui.fitted) { ui.fitted = true; firstFit(); } else place();
    applyFilter();
    fillWaiting();
  }
  /**
   * The Library and Tokens views (canvas-library.js) draw in place of the board. True while one
   * of them shows; a draw of another view tells the library that it is off.
   */
  function libraryView() {
    const lib = window.WF_CANVAS_LIBRARY;
    const on = Boolean(lib?.views?.includes(ui.view));
    document.body.classList.toggle('library-on', on);
    lib?.draw(on);
    return on;
  }
  /** The Review view and the two views before the screens draw in place of the board. True while one of them shows. */
  function sideView() {
    const review = ui.view === 'review';
    const before = ui.view === 'sketches' || ui.view === 'references';
    $('#review').hidden = !review;
    $('#before').hidden = !before;
    $('#stage').hidden = review || before;
    if (review) drawReview(); else $('#review').replaceChildren();
    if (before) drawBefore(ui.view); else { $('#before').replaceChildren(); delete $('#before').dataset.sig; }
    return review || before;
  }
  /**
   * Show one view of the canvas: the screens by areas, flows or slices, the library, the tokens,
   * the review, the sketches or the references. `screens` is the grouping that showed last.
   */
  function setView(view) {
    if (view === 'screens') view = ui.group;
    if (GROUPS.includes(view)) ui.group = view;
    // A review ends when the person goes to another view.
    if (view !== 'review') ui.review = null;
    const other = viewName() !== (GROUPS.includes(view) ? 'screens' : view);
    ui.view = view;
    ui.fitted = false;
    if (other) setBare(false);
    if (other && ui.panel) closePanel();
    render();
    barHeight();
  }
  /** Go to a view from the navigation: the address names the views that have no address of their own. */
  function go(view) {
    if (!SNAP) {
      try { history.replaceState(history.state, '', ['review', 'sketches', 'references'].includes(view) ? `#view=${view}` : location.pathname + location.search); } catch { /* no history */ }
    }
    setView(view);
  }
  /** A new card: its frame makes the page of the screen when the frame comes near the view. */
  function newCard(s, slot) {
    const key = s.key;
    const open = () => openScreen(key);
    const frame = h('div', { class: 'frame', role: 'button', tabindex: '0', onclick: open,
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } } });
    const at = ui.version || '';
    frame.make = () => sized(frameFor(key, frame.dataset.state, at || null));
    const card = h('article', { class: 'card', 'data-key': key, 'data-slot': slot, 'data-at': at }, frame, h('header', { class: 'cap' }));
    // A click on the caption opens the screen too; a drag of the caption moves the card.
    // (A card that can move opens from the press of `dragCard`, which holds the pointer.)
    card.addEventListener('click', (e) => { if (!card.dataset.drag && e.target.closest('.cap')) pressName(card); });
    dragCard(card);
    watch(frame);
    return card;
  }
  /** Size a page to the viewport, and scale it to the width of a card. */
  function sized(f) {
    f.style.width = `${M.v.width}px`;
    f.style.height = `${M.v.height}px`;
    f.style.transform = `scale(${M.scale})`;
    return f;
  }
  /** Everything that a screen has, in words: the title of its pill and the label of its card and its row. */
  function detailText(s, past) {
    const failures = past ? 0 : failTotal(s);
    const approved = (s.approvals || []).at(-1);
    const draft = past ? null : draftOf(s);
    const fresh = past ? null : unseenOf(s);
    const findings = past ? 0 : auditOf(s.key).length;
    const state = past ? (past.draft ? 'a draft' : past.name) : s.exists === false ? 'its file is gone' : draft ? 'a draft that waits for your decision' : approved ? 'approved' : 'not approved yet';
    return [state, fresh ? (fresh === 'new' ? 'new' : 'changed since you last opened it') : null, failures ? L.failText(failures) : null,
      s.openComments && !past ? plural(s.openComments, 'open comment') : null, !past && unreadOf(s).length ? plural(unreadOf(s).length, 'new comment') : null, findings ? plural(findings, 'audit finding') : null].filter(Boolean).join(', ');
  }
  /** The facts of a screen that its status, the filter chips and the review read. */
  const factsOf = (s) => ({ key: s.key, exists: s.exists, failing: failTotal(s), comments: s.openComments || 0, fresh: unseenOf(s), draft: Boolean(draftOf(s)), approved: Boolean((s.approvals || []).length), waiting: waits(s) });
  /** The one status of a screen. A version of the past shows its name: the checks and the comments are of the screen as it is now. */
  const statusFor = (s, past) => (past ? { kind: past.draft ? 'draft' : 'approved', text: past.draft ? 'Draft' : past.name } : L.statusOf(factsOf(s)));
  /** The dot of the comments that the person did not read, or null. */
  const newDot = (list) => (list.length ? h('span', { class: 'udot', role: 'img', title: plural(list.length, 'new comment'), 'aria-label': plural(list.length, 'new comment') }) : null);
  /** The status in words, for a row of a list. A card of the board has a dot, with the words in its tip and in the label of its screen. */
  const pill = (st, title = null) => h('span', { class: `pill ${st.kind}`, title }, st.text);
  /** Move, size and relabel a card for this draw, and give its page this state. */
  function updateCard(card, s, past, p) {
    const frame = card.firstChild;
    card.screen = s;
    card.classList.toggle('dim', !matches(s));
    if (!card.dragging) card.style.cssText = `left:${p.x}px;top:${p.y}px`;
    const canDrag = data.writable && ui.view === 'grid' && !past;
    if (canDrag) card.dataset.drag = '1'; else delete card.dataset.drag;
    frame.style.height = `${M.frameH}px`;
    frame.dataset.state = ui.state;
    frame.name = titleOf(s);
    const live = frame.querySelector(':scope > .wf-page, :scope > iframe, :scope > .missing');
    if (live && !live.matches('.missing')) setFrameState(sized(live), s.key, ui.state, ui.version || null);
    else if (live) sized(live);
    // An approval picture shows the default state at its viewport, and the page as it is now.
    const pic = !past && s.picture && ui.state === 'default' && ui.viewport === data.pictureViewport ? `${BASE}${s.picture}` : null;
    if ((frame.pic ?? null) !== pic) { frame.pic = pic; if (frame.dataset.fill === 'pic') delete frame.dataset.fill; frame.querySelector(':scope > img.pic')?.remove(); }
    const ph = frame.querySelector(':scope > .ph');
    if (ph) ph.textContent = frame.name;
    fillFrame(frame);
    // One status on the card: the most urgent thing of the screen. The label of the card and the tip of its dot say all of it.
    const st = statusFor(s, past);
    const detail = detailText(s, past);
    frame.setAttribute('aria-label', `Open ${titleOf(s)}: ${detail}`);
    // The caption is made again only when its words changed: most draws change the caption of no
    // card, and a new caption for each card costs half the time of a draw.
    const line = lineOf(s, st);
    const words = [titleOf(s), st.kind, st.text, detail, metaOf(s), line].join('\u0001');
    if (card.capWords === words) return;
    card.capWords = words;
    const head = h('header', { class: 'cap' },
      h('div', { class: 'cap-row' }, h('span', { class: `sdot ${st.kind}`, title: detail }), h('b', { title: `${titleOf(s)}: ${detail}` }, titleOf(s)), past ? null : newDot(unreadOf(s))),
      h('div', { class: 'meta', title: metaOf(s) }, line));
    card.lastChild.replaceWith(head);
  }

  // ------------------------------------------------------------ before the screens

  const ITEM_W = 280;
  /** A page scaled down to the width of an item, as a button that opens its detail. The page loads when it comes near the view. */
  function thumb(src, width, height, label, onclick) {
    const box = h('button', { type: 'button', class: 'frame', 'aria-label': label, style: `height:${Math.round(ITEM_W * height / width)}px`, onclick });
    if (!src) { box.classList.add('blank'); return box; }
    box.append(h('iframe', { src, title: label, tabindex: '-1', scrolling: 'no', loading: 'lazy', sandbox: 'allow-scripts allow-same-origin',
      style: `width:${width}px;height:${height}px;transform:scale(${ITEM_W / width})` }));
    return box;
  }
  const TOKEN_KIND_WORDS = { color: 'Color', font: 'Font', type: 'Type size', weight: 'Weight', leading: 'Line height', space: 'Space', size: 'Size', radius: 'Radius', shadow: 'Shadow', motion: 'Motion', layer: 'Layer', other: 'Other' };
  // The CSS property that reads a value of each kind, to ask the browser whether the value is one.
  const KIND_PROPERTY = { color: 'color', font: 'font-family', type: 'font-size', space: 'width', size: 'width', radius: 'border-radius', shadow: 'box-shadow' };
  /**
   * The value of a token in a theme with each `var(--x)` of the token model put in, a few levels
   * deep: the canvas page has its own custom properties, so a value of the design must never read them.
   * Null when a name is not in the model.
   */
  function tokenValue(value, theme, depth = 0) {
    const text = String(value ?? '');
    if (!text.includes('var(')) return text;
    if (depth > 4) return null;
    let missing = false;
    const out = text.replace(/var\(\s*(--[a-z0-9-]+)\s*(?:,([^)]*))?\)/gi, (all, name, fallback) => {
      const t = data.tokens.find((x) => x.name === name);
      const v = t ? (theme && t.values?.[theme] != null ? t.values[theme] : t.value) : fallback?.trim();
      const r = v == null ? null : tokenValue(v, theme, depth + 1);
      if (r == null) { missing = true; return all; }
      return r;
    });
    return missing ? null : out;
  }
  /** A value the browser reads for the property of its kind, else null. */
  const usable = (kind, value) => (value != null && (!KIND_PROPERTY[kind] || window.CSS?.supports?.(KIND_PROPERTY[kind], value)) ? value : null);
  /** The specimen of one token: what its value looks like, drawn by its kind. */
  function tokenSpecimen(t, kind) {
    const themes = data.themes || [];
    if (kind === 'color') {
      return h('span', { class: 'swatches' }, ...L.themeValues(t, themes).map(({ theme, value }) => {
        const v = usable('color', tokenValue(value, theme));
        const el = h('span', { class: `swatch${v ? '' : ' alias'}`, title: `${theme ? `${theme}: ` : ''}${value}`, 'aria-label': `${theme ? `${theme}: ` : ''}${value}`, role: 'img' });
        if (v) el.style.background = v;
        return el;
      }));
    }
    const v = usable(kind, tokenValue(t.value, data.defaultTheme));
    if (kind === 'font' || kind === 'type') {
      const el = h('span', { class: 'glyph', 'aria-hidden': 'true' }, 'Ag');
      if (v) el.style.setProperty(kind === 'font' ? 'font-family' : 'font-size', v);
      return el;
    }
    if (kind === 'space') {
      const el = h('span', { class: 'spec-bar', 'aria-hidden': 'true' });
      if (v) el.style.width = `min(${v}, 100%)`;
      return el;
    }
    if (kind === 'size') {
      const el = h('span', { class: 'spec-box', 'aria-hidden': 'true' }, h('small', {}, String(t.value ?? '')));
      if (v) { el.style.width = `min(${v}, 100%)`; el.style.height = `min(${v}, 96px)`; }
      return el;
    }
    if (kind === 'radius' || kind === 'shadow') {
      const el = h('span', { class: `spec-tile ${kind}`, 'aria-hidden': 'true' });
      if (v) el.style.setProperty(kind === 'radius' ? 'border-radius' : 'box-shadow', v);
      return el;
    }
    return h('span', { class: 'tval', 'aria-hidden': 'true' }, String(t.value ?? ''));
  }
  /** The address of a component page, with the one theme it shows. */
  const componentSrc = (key, theme) => `${BASE}s/components/${key}.html${theme && theme !== 'default' ? `?theme=${encodeURIComponent(theme)}` : ''}`;
  /**
   * The page of a component in the panel, drawn in the canvas itself with the panel of one theme.
   * A page that the mount cannot draw shows in a frame, with a line that says why. `wfDraw(theme)`
   * of the box draws it again, in another theme or from new files.
   */
  function componentPart(c, theme) {
    const box = h('div', { class: 'part-box' });
    const frame = (name) => h('iframe', { class: 'part tall', title: c.title, loading: 'lazy', sandbox: 'allow-scripts allow-same-origin', src: componentSrc(c.key, name) });
    box.wfDraw = (name = box.wfTheme) => {
      box.wfTheme = name;
      if (!MOUNT) { box.replaceChildren(frame(name)); return; }
      if (c.framed === true) { box.replaceChildren(frame(name), h('p', { class: 'sub part-why' }, `Drawn in a frame: ${FRAMED_WHY[0]}.`)); return; }
      const host = h('div', { class: 'part tall', role: 'group', 'aria-label': c.title });
      box.replaceChildren(host);
      MOUNT.mount(host, componentSrc(c.key, null), { panel: name })
        .catch(() => ({ fallback: true, reasons: ['the canvas could not draw it'] }))
        .then((r) => {
          if (!r.fallback || host.parentNode !== box) return;
          box.replaceChildren(...(r.missing ? [h('p', { class: 'sub' }, 'The file of the page is gone.')]
            : [frame(name), h('p', { class: 'sub part-why' }, `Drawn in a frame: ${(r.reasons || []).join('; ')}.`)]));
        });
    };
    box.wfDraw(theme);
    return box;
  }
  /** The marks of a component: in code or to build, a layout, and what its spec lacks. */
  function componentMarks(c) {
    const gaps = L.specMark(c);
    return h('span', { class: 'marks' },
      c.kind === 'layout' ? h('span', { class: 'mark kind', title: 'A page shell: it lays out the other components' }, 'Layout') : null,
      gaps ? h('span', { class: 'mark issue', title: (c.problems || []).map((x) => x.message).join('. ') }, gaps) : null,
      h('span', { class: `mark ${c.code ? 'ok' : 'draft'}` }, c.code ? 'In code' : 'To build'));
  }
  const itemCap = (title, mark, meta) => h('div', { class: 'cap' }, h('div', { class: 'cap-row' }, h('b', { title }, title), mark), meta ? h('div', { class: 'meta', title: meta }, meta) : null);
  /**
   * The two views before the screens: the sketches of brainstorms and intakes, and the references
   * that the screens draw on. An item opens its detail in the panel. The view stays while its data
   * is the same, so its pages do not load again.
   */
  function drawBefore(kind) {
    const box = $('#before');
    const sig = `${kind}|${lanesSig}`;
    if (box.dataset.sig === sig) return;
    box.dataset.sig = sig;
    const sketches = kind === 'sketches';
    const sketchOf = (x) => x.title || x.key;
    const items = sketches ? data.explore.map((x) => h('article', { class: 'item' },
      thumb(SNAP ? null : `${BASE}s/explore/${x.key}.html`, 1280, 800, `Open the sketch ${sketchOf(x)}`, () => panel(`sketch:${x.key}`)),
      itemCap(sketchOf(x), null, x.link ? `For ${x.link}` : null)))
      : data.references.map((r) => {
        const open = () => panel(`reference:${r.key}`);
        const label = `Open the reference ${r.key}`;
        const pic = !SNAP && r.readable && L.refShape(r) === 'picture';
        const page = !SNAP && r.readable && L.refShape(r) === 'page';
        const frame = page ? thumb(`${BASE}ref/${encodeURIComponent(r.key)}`, 1280, 800, label, open)
          : h('button', { type: 'button', class: `frame${pic ? '' : ' doc'}`, 'aria-label': label, style: `height:${Math.round(ITEM_W * 0.625)}px`, onclick: open },
            pic ? h('img', { src: `${BASE}ref/${encodeURIComponent(r.key)}`, alt: '', loading: 'lazy' }) : h('span', {}, cap(r.kind || 'other')));
        return h('article', { class: 'item' }, frame,
          itemCap(r.key, r.readable ? null : h('span', { class: 'pill failing', title: r.problem }, 'Unreadable'), r.note || null));
      });
    box.setAttribute('aria-label', sketches ? 'Sketches' : 'References');
    box.replaceChildren(h('div', { class: 'before-wrap' },
      h('h2', { tabindex: '-1' }, sketches ? 'Sketches' : 'References'),
      h('p', { class: 'lede' }, sketches ? 'The sketches of brainstorms and intakes, before any screen.' : 'What the screens draw on.'),
      items.length ? h('div', { class: 'items' }, ...items) : h('p', { class: 'none' }, sketches ? 'No sketch yet.' : 'No reference yet.')));
  }

  // The person can hide the lines of the flow view; the browser keeps the choice.
  const LINKS_KEY = 'wf-canvas-links';
  let linksOn = true;
  try { linksOn = localStorage.getItem(LINKS_KEY) !== 'off'; } catch { /* a private window: the lines show */ }
  function setLinks(on) {
    linksOn = on;
    try { if (on) localStorage.removeItem(LINKS_KEY); else localStorage.setItem(LINKS_KEY, 'off'); } catch { /* the choice lasts for this visit */ }
    $('#links-on').checked = on;
    render();
    say(on ? 'The links show' : 'The links are hidden');
  }
  // The lines of the flow view: `of` is each link of the board, and `key` the screen whose links show strong.
  const edges = { of: [], key: null };
  const svg = (tag, attrs) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  function drawEdges(list, at) {
    const defs = svg('defs', {});
    for (const id of ['arrow', 'arrow-hot']) {
      const marker = svg('marker', { id, viewBox: '0 0 8 8', refX: '7', refY: '4', markerWidth: '8', markerHeight: '8', orient: 'auto' });
      marker.append(svg('path', { d: 'M0,0 L8,4 L0,8 z', class: id === 'arrow' ? 'head' : 'head hot' }));
      defs.append(marker);
    }
    // The name of a screen is above its frame: the middle of the frame is that much lower in the card.
    const mid = CAPTION_H + M.frameH / 2;
    const byKey = new Map(list.map((s) => [s.key, s]));
    const shared = L.sharedTargets(list);
    edges.of = [];
    for (const s of list) {
      for (const to of new Set(s.links || [])) {
        if (!byKey.has(to) || to === s.key) continue;
        const a = at(s);
        const b = at(byKey.get(to));
        const x1 = a.x + M.cardW + 6; const y1 = a.y + mid;
        const x2 = b.x - 8; const y2 = b.y + mid;
        const c = Math.max(40, Math.abs(x2 - x1) / 2);
        edges.of.push({ from: s.key, to, text: s.linkTexts?.[to] || '', x1, y1, x2, y2, shared: shared.has(to), d: `M${x1},${y1} C${x1 + c},${y1} ${x2 - c},${y2} ${x2},${y2}` });
      }
    }
    $('#edges').replaceChildren(...(list.length ? [defs] : []), ...edges.of.filter((e) => !e.shared).map((e) => svg('path', { d: e.d, 'marker-end': 'url(#arrow)' })));
    const key = edges.key;
    edges.key = null;
    showLinks(byKey.has(key) ? key : null);
  }
  /** Show every link of one screen strongly, the shared ones too, and the other lines weakly. With no screen, every line is as it was. */
  function showLinks(key) {
    if (edges.key === key) return;
    edges.key = key;
    const box = $('#edges');
    for (const p of [...$$('path.hot:not(.head)', box), ...$$('#board > .link-name')]) p.remove();
    const mine = key ? edges.of.filter((e) => e.from === key || e.to === key) : [];
    box.classList.toggle('one', mine.length > 0);
    box.append(...mine.map((e) => svg('path', { d: e.d, class: 'hot', 'marker-end': 'url(#arrow-hot)' })));
    // What a link says stands at its other screen, where the line ends and there is room for it. A
    // tab bar says the same on every screen, so its links have no words.
    $('#board').append(...mine.filter((e) => e.text && !e.shared).map((e) => (e.from === key
      ? h('span', { class: 'link-name to', 'aria-hidden': 'true', style: `left:${e.x2}px;top:${e.y2}px` }, e.text)
      : h('span', { class: 'link-name from', 'aria-hidden': 'true', style: `left:${e.x1}px;top:${e.y1}px` }, e.text))));
  }
  /** The links follow the pointer and the keyboard focus; a finger that stays on a screen shows them too (`panZoom`). */
  function watchLinks() {
    const keyOf = (e) => (ui.view === 'flow' ? e.target.closest?.('.card')?.dataset.key ?? null : null);
    const board = $('#board');
    board.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') showLinks(keyOf(e)); });
    board.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') showLinks(null); });
    board.addEventListener('focusin', (e) => {
      showLinks(keyOf(e));
      const card = e.target.closest?.('.card');
      if (card && e.target.matches(':focus-visible')) reveal(card);
    });
    board.addEventListener('focusout', () => showLinks(null));
  }

  // ------------------------------------------------------------ pan, zoom, drag

  // A wheel or a pointer move can come many times in one frame: the board moves once a frame.
  let placeFrame = 0;
  function place() {
    if (!placeFrame) placeFrame = requestAnimationFrame(() => { placeFrame = 0; placeNow(); });
  }
  function placeNow() {
    if (phone()) {
      $('#board').style.transform = 'none';
      return;
    }
    // `translateZ(0)` gives the board a layer of its own. Without it a board that opens at 100% has none, and
    // each frame of a pan sorts every card into layers again. The text stays sharp at each zoom.
    $('#board').style.transform = `translate(${ui.x}px, ${ui.y}px) scale(${ui.zoom}) translateZ(0)`;
    if (ui.zoom === namesAt) return;
    sizeNames(ui.zoom);
    $('#zval').textContent = `${Math.round(ui.zoom * 100)}%`;
    zoomFill();
  }
  // The names above the screens and the names of the areas keep their size while the board zooms. The
  // scale is in the rules of one small sheet, written when the zoom changes and not on a pan: one write
  // serves every name. It is no property of the board, because every mounted page would inherit it and
  // compute its styles again.
  let namesAt = null;
  const CUT_MS = 150;
  let cutAt = -CUT_MS;
  let cutTimer = 0;
  let nameRules = null;
  function sizeNames(zoom) {
    namesAt = zoom;
    if (!nameRules) {
      const sheet = document.head.appendChild(h('style', { 'data-names': '' })).sheet;
      for (const rule of ['.area-label {}', '.card > .cap {}', '.card > .cap .meta {}', '.link-name {}']) sheet.insertRule(rule, sheet.cssRules.length);
      nameRules = [...sheet.cssRules].map((r) => r.style);
    }
    const s = L.nameScale(zoom);
    const [area, name, line, link] = nameRules;
    area.transform = `scale(${s})`;
    name.transform = `scale(${s})`;
    link.scale = String(s);
    // A new width lays every name out again, so a zoom that runs writes it a few times a second, and once more at its end.
    clearTimeout(cutTimer);
    const cut = () => {
      cutAt = performance.now();
      area.maxWidth = `calc(var(--w) / ${s})`;
      name.width = `${100 / s}%`;
    };
    if (performance.now() - cutAt > CUT_MS) cut(); else cutTimer = setTimeout(cut, CUT_MS);
    const display = zoom < L.LINE_ZOOM ? 'none' : '';
    if (line.display !== display) line.display = display;
  }
  const clampZoom = (z) => Math.min(3, Math.max(0.15, z));
  function zoomTo(next, mx, my) {
    const z = clampZoom(next);
    ui.x = mx - (mx - ui.x) * z / ui.zoom;
    ui.y = my - (my - ui.y) * z / ui.zoom;
    ui.zoom = z;
    place();
  }
  function zoomBy(factor) {
    const a = freeArea();
    zoomTo(ui.zoom * factor, a.left + a.width / 2, a.top + a.height / 2);
  }
  /** Move the board just enough to show a card in the room that the panels leave. */
  function reveal(card) {
    const stage = $('#stage');
    const a = freeArea();
    const { x0, y0, x1, y1 } = boundsOf([card]);
    const by = (from, to, lo, size) => (from < lo || to - from > size ? lo - from : to > lo + size ? lo + size - to : 0);
    // The browser can have scrolled the stage to the focus already: that scroll is a part of the move.
    const x = ui.x - stage.scrollLeft;
    const y = ui.y - stage.scrollTop;
    stage.scrollLeft = 0;
    stage.scrollTop = 0;
    ui.x = x + by(x + x0 * ui.zoom, x + x1 * ui.zoom, a.left + 16, a.width - 32);
    ui.y = y + by(y + y0 * ui.zoom, y + y1 * ui.zoom, a.top + 16, a.height - 32);
    place();
  }
  /** The box around some elements of the board, in board pixels. */
  function boundsOf(items) {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const c of items) {
      x0 = Math.min(x0, c.offsetLeft); y0 = Math.min(y0, c.offsetTop);
      x1 = Math.max(x1, c.offsetLeft + c.offsetWidth); y1 = Math.max(y1, c.offsetTop + c.offsetHeight);
    }
    return { x0, y0, x1, y1 };
  }
  /** Show every screen, or the given cards: the zoom that fits the stage, never above 100 %. */
  function fit(items = $$('#board > .card, #board > .area-label, #board > .empty')) {
    if (!items.length) { place(); return; }
    const { x0, y0, x1, y1 } = boundsOf(items);
    const a = freeArea();
    // One screen goes to the first half of a half-open device, not across the fold.
    if (fold && items.length === 1) {
      const r = $('#stage').getBoundingClientRect();
      if (fold.axis === 'x') a.width = Math.max(1, fold.from - r.left - a.left); else a.height = Math.max(1, fold.from - r.top - a.top);
    }
    const pad = 24;
    ui.zoom = Math.min(1, clampZoom(Math.min((a.width - pad * 2) / (x1 - x0), (a.height - pad) / (y1 - y0))));
    ui.x = a.left + Math.max(pad, (a.width - (x1 - x0) * ui.zoom) / 2) - x0 * ui.zoom;
    ui.y = a.top + pad / 2 - y0 * ui.zoom;
    place();
  }
  /**
   * The first view of a board: every screen, when that zoom reads. Of a larger board it shows the
   * screens that wait for the person, or else the first screens, at a zoom that reads; Fit still
   * shows it all.
   */
  const READABLE = 0.5;
  /** The zoom that shows four columns of cards across the board, between 50 % and 100 %. */
  const readZoom = () => Math.min(1, Math.max(0.5, (freeArea().width - 48) / (4 * (M.cardW + GAP_X) - GAP_X)));
  /** Show the board from one point, at the zoom that reads. */
  function readFrom(x0, y0) {
    const a = freeArea();
    ui.zoom = readZoom();
    ui.x = a.left + 24 - x0 * ui.zoom;
    ui.y = a.top + 12 - y0 * ui.zoom;
    place();
  }
  function firstFit() {
    const cards = $$('#board > .card');
    const need = cards.filter((c) => c.screen && waits(c.screen));
    const some = need.length && need.length < cards.length && !versionAt(ui.version);
    const screens = $$('#board > .card, #board > .area-label');
    fit(screens);
    if (ui.zoom >= READABLE) return;
    if (some) {
      fit(need);
      const { x0, y0 } = boundsOf(need);
      if (ui.zoom < READABLE) readFrom(x0, y0 - LABEL_H);
      // Room that is left over goes to the screens around the ones that wait, so none is cut for an empty board.
      const a = freeArea();
      const all = boundsOf(screens);
      const spare = (at, lo, hi, from, size) => Math.max(0, Math.min(from + 12 - (at + lo * ui.zoom), from + size - 12 - (at + hi * ui.zoom)));
      ui.x += spare(ui.x, all.x0, all.x1, a.left, a.width);
      ui.y += spare(ui.y, all.y0, all.y1, a.top, a.height);
      place();
      return;
    }
    const { x0, y0 } = boundsOf(screens);
    readFrom(x0, y0);
  }
  // A drag pans from anywhere on the board, a screen too: only the caption of a card that can move moves the card.
  // A press that moves less than the slop stays a click, so a tap on a screen still opens it.
  const HOLD_MS = 450;
  const DOUBLE_MS = 280;
  const byFinger = (e) => e.pointerType === 'touch' || e.pointerType === 'pen';
  let finger = false;
  let nameTap = null;
  /** A press on the name of a screen opens it. With a finger, a second tap fits the screen in the window, so the first one waits for it. */
  function pressName(card) {
    const open = () => { nameTap = null; openScreen(card.dataset.key); };
    const twice = nameTap?.card === card;
    clearTimeout(nameTap?.t);
    nameTap = null;
    if (!finger) open();
    else if (twice) fit([card]);
    else nameTap = { card, t: setTimeout(open, DOUBLE_MS) };
  }
  function panZoom() {
    const stage = $('#stage');
    // A finger has two more moves on the board: a hold on a screen shows its links, and a second press
    // on the board that moves up or down zooms. The first tap of the two is on the board itself,
    // because a tap on a screen opens it at once.
    let hold = null;
    let tap = null;
    stage.addEventListener('pointerdown', (e) => { finger = byFinger(e); }, true);
    stage.addEventListener('contextmenu', (e) => { if (finger) e.preventDefault(); });
    const pointers = new Map();
    let start = null;
    let panned = false;
    const mark = () => ({ x: ui.x, y: ui.y, zoom: ui.zoom, pts: [...pointers.values()].map((p) => ({ ...p })) });
    stage.addEventListener('pointerdown', (e) => {
      if (phone() || e.target.closest('.card[data-drag] .cap') || (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1)) return;
      // No text selection and no native drag: they show the not-allowed cursor and steal the move.
      if (e.pointerType === 'mouse') e.preventDefault();
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      start = mark();
      panned = false;
      clearTimeout(hold);
      if (!byFinger(e)) return;
      if (pointers.size === 1 && tap && e.timeStamp - tap.at < DOUBLE_MS && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 32) {
        const r = stage.getBoundingClientRect();
        start.about = { x: e.clientX - r.left, y: e.clientY - r.top };
      }
      tap = null;
      const key = ui.view === 'flow' ? e.target.closest('.card')?.dataset.key : null;
      showLinks(null);
      // The hold ends with no click, so the screen does not open.
      if (key && pointers.size === 1) hold = setTimeout(() => { showLinks(key); panned = true; start = null; }, HOLD_MS);
    });
    stage.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId) || !start) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const pts = [...pointers.values()];
      if (!panned) {
        const far = pts.length > 1 || L.isDrag(pts[0].x - start.pts[0].x, pts[0].y - start.pts[0].y);
        if (!far) return;
        // Capture only once the press is a drag, so a click on a screen still reaches it.
        panned = true;
        clearTimeout(hold);
        for (const id of pointers.keys()) { try { stage.setPointerCapture(id); } catch { /* it ended */ } }
        stage.classList.add('panning');
      }
      if (pts.length === 1 && start.about) {
        // One finger: down is nearer, up is farther, about the place of the press.
        const z = clampZoom(start.zoom * Math.exp((pts[0].y - start.pts[0].y) * 0.008));
        ui.x = start.about.x - (start.about.x - start.x) * z / start.zoom;
        ui.y = start.about.y - (start.about.y - start.y) * z / start.zoom;
        ui.zoom = z;
      } else if (pts.length === 1 && start.pts.length === 1) {
        ui.x = start.x + pts[0].x - start.pts[0].x;
        ui.y = start.y + pts[0].y - start.pts[0].y;
      } else if (pts.length === 2 && start.pts.length === 2) {
        // Two fingers zoom about the point between them, and move the board with that point.
        const r = stage.getBoundingClientRect();
        const d = (p) => Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
        const mid = (p) => ({ x: (p[0].x + p[1].x) / 2 - r.left, y: (p[0].y + p[1].y) / 2 - r.top });
        const z = clampZoom(start.zoom * d(pts) / d(start.pts));
        const m0 = mid(start.pts);
        const m1 = mid(pts);
        ui.x = m1.x - (m0.x - start.x) * z / start.zoom;
        ui.y = m1.y - (m0.y - start.y) * z / start.zoom;
        ui.zoom = z;
      }
      place();
    });
    const end = (e) => {
      clearTimeout(hold);
      if (e.type === 'pointerup' && pointers.has(e.pointerId) && byFinger(e) && !panned && !e.target.closest('.card')) tap = { at: e.timeStamp, x: e.clientX, y: e.clientY };
      pointers.delete(e.pointerId);
      start = pointers.size ? mark() : null;
      if (!pointers.size) stage.classList.remove('panning');
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    // The click that ends a pan opens nothing.
    stage.addEventListener('click', (e) => { if (panned) { e.stopPropagation(); e.preventDefault(); panned = false; } }, true);
    stage.addEventListener('dragstart', (e) => e.preventDefault());
    watchLinks();
    // The focus on a card away from the view scrolls the stage: the scroll becomes a move of the board.
    stage.addEventListener('scroll', () => {
      if (phone() || (!stage.scrollLeft && !stage.scrollTop)) return;
      ui.x -= stage.scrollLeft;
      ui.y -= stage.scrollTop;
      stage.scrollLeft = 0;
      stage.scrollTop = 0;
      placeNow();
    });
    // The wheel and a two-finger trackpad move pan; a pinch or Ctrl or Cmd with the wheel zooms.
    stage.addEventListener('wheel', (e) => {
      if (phone()) return;
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        // A pinch sends small steps, a mouse wheel large ones: both zoom at a similar pace.
        const dy = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
        zoomTo(ui.zoom * Math.exp(-dy * (Math.abs(dy) < 50 ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
        return;
      }
      const k = e.deltaMode === 1 ? 16 : 1;
      ui.x -= (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * k;
      ui.y -= (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * k;
      place();
    }, { passive: false });
  }

  /**
   * The caption of a card moves the card, in the Areas layout of a wide window. The card holds the
   * pointer, and the card stays from one draw to the next, so a draw in the middle of a drag ends
   * nothing. A press of the left button that moves less than the slop is a click.
   */
  function dragCard(card) {
    card.addEventListener('pointerdown', (e) => {
      if (!card.dataset.drag || !e.target.closest('.cap') || e.button !== 0 || card.dragging) return;
      e.stopPropagation();
      if (e.pointerType === 'mouse') e.preventDefault();
      // The second press of a double tap: the screen does not open while the finger is down.
      if (nameTap?.card === card) clearTimeout(nameTap.t);
      const id = e.pointerId;
      const sx = e.clientX; const sy = e.clientY;
      const ox = parseFloat(card.style.left); const oy = parseFloat(card.style.top);
      // The card takes the pointer at the press: a fast move leaves the caption before the next event.
      try { card.setPointerCapture(id); } catch { /* it ended */ }
      const move = (ev) => {
        if (ev.pointerId !== id) return;
        if (!card.dragging) {
          if (!L.isDrag(ev.clientX - sx, ev.clientY - sy)) return;
          card.dragging = true;
          nameTap = null;
          ui.dragging += 1;
          card.classList.add('moving');
        }
        card.style.left = `${ox + (ev.clientX - sx) / ui.zoom}px`;
        card.style.top = `${oy + (ev.clientY - sy) / ui.zoom}px`;
      };
      const up = async (ev) => {
        if (ev.pointerId !== id) return;
        card.removeEventListener('pointermove', move);
        card.removeEventListener('pointerup', up);
        card.removeEventListener('pointercancel', up);
        // A press that did not move is a click: it opens the screen, and pins nothing.
        if (!card.dragging) { if (ev.type === 'pointerup') pressName(card); return; }
        card.dragging = false;
        card.classList.remove('moving');
        const s = card.screen;
        // The place is stored and saved before a change that waited loads a new state: the new
        // state would otherwise carry the old place, and the card would jump back.
        const from = s.position ?? null;
        s.position = L.toStored({ x: parseFloat(card.style.left), y: parseFloat(card.style.top) }, M.pitch);
        moved.set(s.key, s.position);
        keepMove({ [s.key]: [from, s.position] });
        drawArrange(true);
        await saveLayout({ [s.key]: s.position });
        ui.dragging -= 1;
        if (!ui.dragging && pending) applyChange(pending);
      };
      card.addEventListener('pointermove', move);
      card.addEventListener('pointerup', up);
      card.addEventListener('pointercancel', up);
    });
  }
  let saves = Promise.resolve();
  /** Save some dragged places; a null deletes a place. The saves go one after the other, so the last move wins. */
  function saveLayout(positions, words = 'Layout saved', act = ['Undo', () => undoMove()]) {
    saves = saves.then(async () => {
      try { await send('layout', { positions }); } catch (e) { failToast('The layout was not saved', e); return false; }
      // A saved place is in the next state; until then, each new state takes the place that was moved.
      for (const [key, p] of Object.entries(positions)) if (moved.get(key) === p) moved.delete(key);
      say(words, act);
      return true;
    });
    return saves;
  }
  // The moves of this visit, each `{ key: [from, to] }`: undo walks them back, redo walks them again.
  const doneMoves = [];
  const undoneMoves = [];
  function keepMove(step) {
    doneMoves.push(step);
    if (doneMoves.length > 100) doneMoves.shift();
    undoneMoves.length = 0;
  }
  const canWalk = (moves) => moves.length > 0 && onBoard() && ui.view === 'grid' && data.writable && !versionAt(ui.version) && !ui.dragging;
  /** Take back the last move of the cards, or with `again` do it once more. */
  function undoMove(again = false) {
    const [from, to] = again ? [undoneMoves, doneMoves] : [doneMoves, undoneMoves];
    if (!canWalk(from)) return;
    const screenOf = (key) => data.screens.find((s) => s.key === key);
    while (from.length) {
      const step = from.pop();
      const places = L.undoPlaces(step, again, (key) => { const s = screenOf(key); return s ? s.position ?? null : undefined; });
      if (!places) continue;
      to.push(step);
      for (const [key, p] of Object.entries(places)) { screenOf(key).position = p; moved.set(key, p); }
      render();
      const keys = Object.keys(places);
      const card = keys.length === 1 ? $(`#board > .card[data-key="${CSS.escape(keys[0])}"]`) : null;
      if (card) reveal(card);
      saveLayout(places, again ? 'Moved again' : 'Move undone', again ? ['Undo', () => undoMove()] : ['Redo', () => undoMove(true)]);
      return;
    }
    say(`Nothing to ${again ? 'redo' : 'undo'}: somebody moved the screen after you`);
  }
  /** The control that puts every screen back in its column: two steps, because it deletes every dragged place. */
  function drawArrange(show) {
    const box = $('#arrange');
    box.hidden = !show;
    if (!show) { if (ui.confirm === 'layout') ui.confirm = ''; box.replaceChildren(); return; }
    const sure = ui.confirm === 'layout';
    const sig = `${sure}|${busy.has('layout')}`;
    if (box.dataset.sig === sig && box.children.length) return;
    box.dataset.sig = sig;
    const had = box.contains(document.activeElement);
    box.replaceChildren(
      h('button', { type: 'button', class: `btn ${sure ? 'primary' : 'quiet'}`, disabled: busy.has('layout'), onclick: () => {
        if (!sure) { ui.confirm = 'layout'; drawArrange(true); return; }
        ui.confirm = '';
        act('layout', resetLayout, () => drawArrange(data.screens.some((s) => s.position)));
      } }, busy.has('layout') ? 'Resetting…' : sure ? 'Confirm: put every screen back' : 'Reset the layout'),
      ...(sure ? [h('button', { type: 'button', class: 'btn quiet', onclick: () => { ui.confirm = ''; drawArrange(true); } }, 'Cancel')] : []));
    if (had) box.firstChild.focus();
  }
  async function resetLayout() {
    // A move that still saves would come back after the reset.
    await saves;
    const body = L.resetBody(data.screens);
    const step = Object.fromEntries(data.screens.filter((s) => s.position).map((s) => [s.key, [s.position, null]]));
    try { await send('layout', body); } catch (e) { failToast('The layout was not reset', e); throw e; }
    for (const s of data.screens) s.position = null;
    moved.clear();
    keepMove(step);
    ui.fitted = false;
    render();
    say('Every screen is back in its column', ['Undo', () => undoMove()]);
  }

  // ------------------------------------------------------------ drafts and names

  // What the person typed and did not send: it stays through a redraw, a live update and a reload.
  let drafts = L.createDrafts();
  let draftsFor = null;
  function draftsInit() {
    const name = `wf-canvas-drafts:${data.repo || location.pathname}`;
    if (draftsFor === name) return;
    draftsFor = name;
    let store = null;
    try { store = window.sessionStorage; } catch { store = null; }
    drafts = L.createDrafts(SNAP ? null : store, name);
  }
  /** A text field of a draft: what is typed goes to the drafts at each key press. */
  function draftField(key, label, onkeys = null) {
    const t = h('textarea', { placeholder: label, 'aria-label': label, fk: `draft:${key}`, rows: '2', enterkeyhint: 'enter',
      oninput: () => { drafts.set(key, t.value); onkeys?.(); } });
    t.value = drafts.get(key);
    return t;
  }
  function authorName() {
    try { return (localStorage.getItem('wf-canvas-author') || '').trim(); } catch { return ''; }
  }
  function setAuthor(name) {
    const a = String(name || '').trim().slice(0, 60);
    try { if (a) localStorage.setItem('wf-canvas-author', a); else localStorage.removeItem('wf-canvas-author'); } catch { /* a private window: the name lasts for this visit */ }
    author.now = a;
  }
  const author = () => author.now || authorName() || drafts.get('@author').trim().slice(0, 60) || 'someone';
  /** The line that says whose comments these are, with the field for a name that is not set yet. */
  function authorLine(f) {
    const name = author.now || authorName();
    if (name && !f.naming) {
      return h('p', { class: 'who' }, `You comment as ${name}. `, h('button', { type: 'button', class: 'linkish', fk: 'who:change', onclick: () => { f.naming = true; drafts.set('@author', name); drawFocus(); $('#focus [data-fk="who:name"]')?.focus(); } }, 'Change the name'));
    }
    const field = h('input', { type: 'text', fk: 'who:name', 'aria-label': 'Your name, for your comments', placeholder: 'Your name', maxlength: '60', autocomplete: 'name',
      oninput: () => drafts.set('@author', field.value), onchange: () => { if (field.value.trim()) { setAuthor(field.value); drafts.clear('@author'); f.naming = false; drawFocus(); } } });
    field.value = drafts.get('@author');
    return h('label', { class: 'who' }, 'Your name, for your comments', field);
  }

  // ------------------------------------------------------------ one screen

  let focusState = null;
  let focusFrom = null;
  /** While the screen view is open, the board behind it takes no focus and no pointer. */
  function setInert(on) {
    for (const el of $$('#side, #tabs, .bar, #under, #stage, #library, #review, #before, #panel')) { if (on) el.setAttribute('inert', ''); else el.removeAttribute('inert'); }
    document.body.classList.toggle('viewing', on);
  }
  /** The saved questions of the workflows on the board. They wait in the chat: the canvas shows them, and takes no answer. */
  const asksNow = () => (data?.asks || []).filter((a) => !ui.workflow || a.workflow === ui.workflow);
  /** The keys of the review queue, for a screen that was opened from it: during a review, or with `queue: true` or the keys themselves. */
  function queueOf(opts) {
    const keys = (list) => (Array.isArray(list) ? list : []).map((x) => (typeof x === 'string' ? x : x?.key)).filter(Boolean);
    if (Array.isArray(opts.queue)) return keys(opts.queue);
    if (!opts.queue && !window.WF_CANVAS?.reviewing?.()) return null;
    const q = window.WF_CANVAS?.reviewQueue?.();
    return keys(Array.isArray(q) ? q : q?.keys);
  }
  /** Open the screen view on one screen. It adds a step to the history, so Back closes the view. */
  function openScreen(key, opts = {}, { push = true } = {}) {
    if (!data) return;
    const s = boardScreens().find((x) => x.key === key);
    if (!s) return;
    if (!focusState) focusFrom = document.activeElement;
    const names = Object.keys(data.viewports);
    focusState = { key, viewport: names.includes(opts.viewport) ? opts.viewport : ui.viewport, state: data.states.includes(opts.state) ? opts.state : ui.state,
      checks: false, audit: false, commenting: false, pick: null, compare: '', built: false, swipe: false, swipeAt: 50, all: false, play: false, sizes: false, trail: [], restoring: '', rounds: [], scroll: 0, zoom: 'fit', full: false, open: {}, reply: {}, sel: null, naming: false,
      // The open tab of the dock, the sheet of a phone and its size, the control that opened it, and the review queue.
      tab: '', sheet: false, size: 'half', from: null, queue: queueOf(opts) };
    focusDrawn = null;
    setInert(true);
    $('#focus').hidden = false;
    drawFocus();
    $('#focus h2')?.focus({ preventScroll: true });
    if (!SNAP) {
      try { if (push) history.pushState({ wfScreen: true }, '', L.hashOf(focusState)); else history.replaceState(history.state, '', L.hashOf(focusState)); } catch { /* a snapshot file has no history */ }
    }
  }
  /** Keep the address at the open screen, with no new step in the history. */
  function syncHash() {
    if (SNAP || !focusState) return;
    try { history.replaceState(history.state, '', L.hashOf(focusState)); } catch { /* no history */ }
  }
  // Try the screen at full size: the page fills the window, its links work, and one control leaves.
  // Each followed link is a step of the history, so the Back of the device walks the trail and then
  // leaves. `wfSolo` of a step counts the screens since the start.
  const soloStep = () => (SNAP ? 0 : history.state?.wfSolo || 0);
  function enterSolo({ push = true } = {}) {
    const f = focusState;
    if (!f || f.solo || SNAP) return;
    const { viewport, play, compare, built, sizes, zoom } = f;
    Object.assign(f, { solo: { key: f.key, viewport, play, compare, built, sizes, zoom }, viewport: L.nearestViewport(data.viewports, window.innerWidth) || viewport,
      play: true, compare: '', built: false, sizes: false, zoom: 'fit', commenting: false, inspecting: false, pick: null, sheet: false, trail: [], scroll: 0 });
    f.open.tools = false;
    drawFocus();
    $('#focus .solo-leave')?.focus({ preventScroll: true });
    if (!push) return;
    history.pushState({ wfScreen: true, wfSolo: 1 }, '', L.hashOf(f));
    // A browser with no full screen for a page shows the screen in the whole window.
    document.documentElement.requestFullscreen?.()?.then(() => { if (focusState?.solo) focusState.soloFull = true; else endFullscreen(); }, () => {});
  }
  const endFullscreen = () => { if (document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {}); };
  /** Leave the full size the way that Back does: the steps of the trail go out of the history. */
  function leaveSolo() {
    if (soloStep()) history.go(-soloStep()); else soloOff();
  }
  function soloOff() {
    const f = focusState;
    if (!f?.solo) return;
    const { key, compare, ...was } = f.solo;
    Object.assign(f, was, { solo: null, soloFull: false, trail: [], scroll: 0, compare: key === f.key ? compare : '' });
    endFullscreen();
    drawFocus();
    ($('#focus [data-fk="solo"]') || $('#focus h2'))?.focus({ preventScroll: true });
  }
  /** Close the screen view the way the person asked: through the history when the view added a step to it. */
  function closeFocus() {
    if (!focusState) return;
    closeNow();
    if (SNAP) return;
    try {
      // The view added a step to the history when it opened: closing takes the step back.
      if (history.state?.wfScreen) history.back();
      else history.replaceState(null, '', location.pathname + location.search);
    } catch { /* no history */ }
  }
  function closeNow() {
    if (!focusState) return;
    if (focusState.solo) endFullscreen();
    $('#focus').hidden = true;
    $('#focus').replaceChildren();
    focusState = null;
    focusDrawn = null;
    setInert(false);
    held();
    const back = focusFrom?.isConnected ? focusFrom : $('#health');
    focusFrom = null;
    back?.focus?.({ preventScroll: true });
  }
  /** The address names the open screen: after Back, Forward, or a link. */
  function fromHash() {
    // `#view=<name>` shows a view of the navigation.
    const view = data ? L.parseView(location.hash) : null;
    if (view) { if (focusState) closeNow(); if (viewName() !== view) setView(view); return; }
    // `#component=<key>` and `#token=<name>` open the library.
    if (data && window.WF_CANVAS_LIBRARY?.fromHash()) { if (focusState) closeNow(); return; }
    const want = SNAP ? null : L.parseHash(location.hash);
    if (focusState?.solo && want && data && boardScreens().some((s) => s.key === want.key)) {
      const n = soloStep();
      const f = focusState;
      const to = f.trail[n - 1];
      if (want.key !== f.key || (want.state && want.state !== f.state)) Object.assign(f, { key: want.key, state: want.state || 'default', scroll: to?.scroll || 0, trail: f.trail.slice(0, Math.max(0, n - 1)) });
      if (n) drawFocus(); else soloOff();
      return;
    }
    if (want && data && boardScreens().some((s) => s.key === want.key)) {
      if (focusState?.key !== want.key) openScreen(want.key, want, { push: false });
      if (soloStep()) enterSolo({ push: false });
    } else if (focusState) closeNow();
  }
  /**
   * The screens in the order of the board: by area column (or flow row), then in flow order.
   * With a filter, only the screens that match it; the open screen always stays in the walk.
   */
  function walk() {
    const all = boardScreens();
    if (!M) measure();
    const byKey = new Map(all.map((s) => [s.key, s]));
    const seenKeys = new Set();
    const order = autoLayout(all).places.map((p) => p.key).filter((k) => !seenKeys.has(k) && seenKeys.add(k)).map((k) => byKey.get(k));
    const shown = order.filter((s) => matches(s) || s.key === focusState?.key);
    return shown.length > 1 ? shown : order;
  }
  /** The screens around the open one: its flow, its area, or the review queue it was opened from. */
  const nearScreens = () => L.neighbours(walk(), focusState.key, focusState.queue);
  /** Open another screen in the view, with the same viewport, state and toggles. */
  function goScreen(key) {
    focusState = { ...focusState, key, compare: '', restoring: '', commenting: false, pick: null, trail: [], scroll: 0, sel: null, open: {}, reply: {} };
    drawFocus();
    syncHash();
  }
  /** Open the previous (-1) or the next (1) screen of the walk. */
  function step(by) {
    const near = nearScreens();
    const to = by < 0 ? near.prev : near.next;
    if (to) goScreen(to.key);
  }
  /**
   * Leave the comment or the inspect mode and close the sheet of a phone. The focus goes back to
   * the control that opened it.
   */
  function leaveMode() {
    const f = focusState;
    if (!f) return;
    const from = f.from;
    Object.assign(f, { commenting: false, inspecting: false, pick: null, sheet: false, from: null, tab: f.tab === 'inspect' ? '' : f.tab });
    drawFocus();
    ((from && $(`#focus [data-fk="${CSS.escape(from)}"]`)) || $('#focus [data-fk="mode:view"]') || $('#focus h2'))?.focus({ preventScroll: true });
  }
  /**
   * Try the links: the screen's own links work. A link to another screen opens that screen in the view,
   * in the state that its `?state=` names, and Back returns along the trail. Any other link
   * stays on the screen, because a design page leads nowhere outside the screens.
   */
  function followLink(href, base) {
    let url = null;
    try { url = new URL(href, base); } catch { url = null; }
    const key = url && /\/screens\/([a-z0-9-]+)\.html$/.exec(url.pathname)?.[1];
    if (!key || !boardScreens().some((x) => x.key === key)) { say('That link leads to no screen'); return; }
    const st = url.searchParams.get('state');
    focusState = { ...focusState, key, state: data.states.includes(st) ? st : 'default', compare: '', scroll: 0, sel: null, trail: [...focusState.trail, { key: focusState.key, state: focusState.state, scroll: focusState.scroll }] };
    drawFocus();
    if (focusState.solo) history.pushState({ wfScreen: true, wfSolo: soloStep() + 1 }, '', L.hashOf(focusState)); else syncHash();
  }
  /** The links of a page in a frame: the document of the frame hears them. A mounted page says `wf-link` to its host. */
  function playLinks(doc) {
    doc.addEventListener('click', (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a) return;
      e.preventDefault();
      followLink(a.getAttribute('href'), doc.baseURI);
    });
  }

  const isBody = (el) => el.tagName === 'BODY' || el.tagName === 'WF-BODY';
  function selectorOf(el) {
    if (!el || el.nodeType !== 1) return null;
    if (el.id) return `#${CSS.escape(el.id)}`;
    const parts = [];
    // A mounted page has `wf-body` for its body: the path is the same as in a document.
    for (let n = el; n && n.nodeType === 1 && !isBody(n) && parts.length < 5; n = n.parentElement) {
      if (n.id) { parts.unshift(`#${CSS.escape(n.id)}`); break; }
      const same = n.parentElement ? [...n.parentElement.children].filter((c) => c.tagName === n.tagName) : [];
      parts.unshift(same.length > 1 ? `${n.tagName.toLowerCase()}:nth-of-type(${same.indexOf(n) + 1})` : n.tagName.toLowerCase());
    }
    return parts.join(' > ');
  }
  /** What an element is and says, for the name of a comment's target. */
  function describe(el) {
    if (!el || el.nodeType !== 1) return null;
    const attr = (n) => el.getAttribute(n) || '';
    const labelled = attr('aria-labelledby').split(/\s+/).filter(Boolean).map((id) => el.getRootNode().getElementById?.(id)?.textContent || '').join(' ');
    const name = attr('aria-label') || labelled || attr('alt') || attr('placeholder') || (el.tagName === 'INPUT' ? attr('value') : '') || attr('title');
    // The text of the element, one piece for each text node: two lines of a card do not run together.
    const pieces = [];
    const walker = el.ownerDocument.createTreeWalker(el, 4);
    for (let n = walker.nextNode(), size = 0; n && size < 80; n = walker.nextNode()) { const t = n.nodeValue.trim(); if (t) { pieces.push(t); size += t.length; } }
    return { tag: el.tagName, role: attr('role'), type: attr('type'), name, text: pieces.join(' '), block: el.children.length > 0 };
  }
  /** The texts that a page shows, one for each text node, with the element that holds it. */
  function textsOf(view) {
    const out = [];
    const walker = view.body.ownerDocument.createTreeWalker(view.body, 4);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.nodeValue.trim().replace(/\s+/g, ' ');
      if (text && n.parentElement.getClientRects().length && !/^(?:STYLE|SCRIPT)$/.test(n.parentElement.tagName)) out.push({ text, el: n.parentElement });
    }
    return out;
  }
  /** The look of a page: the tree of its visible elements for `L.lookDiff`, and `els`, the element of each number. */
  function lookOf(view) {
    const els = [];
    const worded = /^(?:INPUT|TEXTAREA|SELECT)$/;
    const add = (to, name, value, none = '') => { if (value && value !== none) to[name] = L.plainValue(value); };
    const kidsOf = (el) => [...el.children].flatMap((c) => {
      if (/^(?:STYLE|SCRIPT|TEMPLATE|LINK|META)$/i.test(c.tagName)) return [];
      // An element with no box of its own gives its place to what it holds.
      if (!c.getClientRects().length) return view.style(c).display === 'contents' ? kidsOf(c) : [];
      return [read(c)];
    });
    const read = (el, root = false) => {
      const i = els.push(el) - 1;
      const st = view.style(el);
      const drawn = el.tagName.toLowerCase() === 'svg';
      const text = drawn ? '' : [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
      const css = { colour: {}, type: {}, spacing: {}, shape: {}, layout: {} };
      if (text || drawn || worded.test(el.tagName)) add(css.colour, 'text', st.color);
      add(css.colour, 'background', st.backgroundColor, 'rgba(0, 0, 0, 0)');
      const edged = ['Top', 'Right', 'Bottom', 'Left'].filter((s) => parseFloat(st[`border${s}Width`]) > 0);
      if (edged.length) {
        add(css.colour, 'border', [...new Set(edged.map((s) => st[`border${s}Color`]))].join(' '));
        add(css.shape, 'border', st.borderWidth);
      }
      if (text || worded.test(el.tagName)) {
        add(css.type, 'font', st.fontFamily.split(',')[0].replace(/["']/g, ''));
        for (const [name, p] of [['size', 'font-size'], ['weight', 'font-weight'], ['slant', 'font-style'], ['line height', 'line-height'], ['letter spacing', 'letter-spacing'], ['align', 'text-align'], ['case', 'text-transform'], ['line', 'text-decoration-line']]) add(css.type, name, st.getPropertyValue(p));
      }
      add(css.spacing, 'padding', st.padding, '0px');
      add(css.spacing, 'margin', st.margin, '0px');
      add(css.spacing, 'gap', st.gap, 'normal');
      add(css.shape, 'corners', st.borderRadius, '0px');
      add(css.shape, 'shadow', st.boxShadow, 'none');
      add(css.shape, 'background picture', st.backgroundImage, 'none');
      // An element that fades in has no settled value yet.
      const moves = el.getAnimations().length > 0;
      if (st.opacity !== '1' && !moves) add(css.shape, 'opacity', st.opacity);
      for (const at of ['::before', '::after']) {
        const p = view.style(el, at);
        if (p?.content && p.content !== 'none' && p.content !== 'normal') add(css.shape, `mark ${at.slice(2)} it`, ['content', 'color', 'background-color', 'background-image', 'width', 'height'].map((x) => p.getPropertyValue(x)).join(' '));
      }
      if (!root) add(css.layout, 'display', st.display);
      // On its own, `relative` looks the same as no position.
      add(css.layout, 'position', st.position.replace('relative', 'static'), 'static');
      if (/flex|grid/.test(st.display)) {
        for (const [name, p, usual] of [['direction', 'flex-direction', 'row'], ['wrap', 'flex-wrap', 'nowrap'], ['along', 'justify-content', 'normal'], ['across', 'align-items', 'normal']]) add(css.layout, name, st.getPropertyValue(p), usual);
        if (/grid/.test(st.display)) add(css.layout, 'columns', String(st.gridTemplateColumns.split(' ').length));
      }
      const kids = drawn ? [] : kidsOf(el);
      // The size is the one of the layout: the rectangle of an element that turns changes all the time.
      const r = view.rect(el);
      const width = el.offsetWidth ?? (parseFloat(st.width) || r.width);
      const height = el.offsetHeight ?? (parseFloat(st.height) || r.height);
      const box = { x: r.x + (r.width - width) / 2, y: r.y + (r.height - height) / 2, width, height };
      return { i, tag: root ? 'body' : el.tagName.toLowerCase(), name: el.id || [...el.classList].sort().join(' '), text, words: [text, ...kids.map((k) => k.words)].filter(Boolean).join(' ').slice(0, 200),
        pic: drawn ? [...el.querySelectorAll('*')].map((c) => [c.tagName, ...[...c.attributes].map((q) => q.value)].join(' ')).join('|') : (el.getAttribute('src') || '').split(/[?#]/)[0].split('/').at(-1), css, box, moves, kids };
    };
    return { tree: read(view.body, true), els };
  }
  /** Every difference between two pages, the texts first: `[{ kind, title, parts, was, now }]`, with the rectangles of its elements on each page. */
  function diffPages(a, b) {
    const [oldTexts, newTexts] = [textsOf(a), textsOf(b)];
    const [x, y] = [lookOf(a), lookOf(b)];
    const texts = L.textDiff(oldTexts.map((t) => t.text), newTexts.map((t) => t.text)).map((r) => ({ kind: 'text', what: r.kind, parts: [[null, r.was, r.now]],
      was: r.was === null ? [] : [a.rect(oldTexts[r.old].el)], now: r.now === null ? [] : [b.rect(newTexts[r.at].el)] }));
    const looks = L.lookDiff(x.tree, y.tree).map((r) => {
      const first = r.now.length ? y.els[r.now[0]] : x.els[r.was[0]];
      const what = describe(first);
      // An element with no words has its class for a name, or its tag.
      const name = isBody(first) ? 'the page' : what.text || what.name || what.tag.toLowerCase() === 'svg' ? L.targetName(what) : first.classList[0] || what.tag.toLowerCase();
      return { ...r, title: cap(name.replace(/^the /, '')), was: r.was.map((i) => a.rect(x.els[i])), now: r.now.map((i) => b.rect(y.els[i])) };
    });
    return [...texts, ...looks];
  }
  /** The element of a selector on a page, or null. A selector that the browser cannot read finds nothing. */
  const find = (view, selector) => (view && selector ? view.query(selector) : null);

  /** One screen in the view: its page or picture in a box of its own scale. `tall` is the height of the page. */
  function shot(caption, content, size) {
    const box = h('div', { class: 'shot' }, h('div', { class: 'cap' }, caption), content);
    Object.assign(box, { content, size, tall: size.height, scale: 1, bound: 0 });
    box.addEventListener('wf-ready', () => { if (box.isConnected) hug(box); });
    // New rules can give the page another length, and its elements other places: the pins and
    // the marks of the open screen are drawn again, and the panel of the inspector with them.
    box.addEventListener('wf-restyle', () => {
      if (!box.isConnected) return;
      hug(box);
      if (focusState && box.matches('#focus .view > .shot.now')) drawFocus();
    });
    return box;
  }
  /** Give a box its scale, and the height that its page and its bound allow. */
  function sizeShot(box, scale = box.scale, bound = box.bound) {
    const c = box.querySelector(':scope > .wf-page, :scope > iframe, :scope > img, :scope > .missing') || box.content;
    box.scale = scale;
    box.bound = bound;
    c.style.width = `${box.size.width}px`;
    if (c.tagName !== 'IMG') c.style.height = `${box.tall}px`;
    c.style.transform = `scale(${scale})`;
    box.style.width = `${Math.round(box.size.width * scale)}px`;
    const full = Math.round(box.tall * scale);
    box.style.height = `${bound ? Math.min(full, bound) : full}px`;
    box.classList.toggle('cut', Boolean(bound) && full > bound);
  }
  /**
   * An artboard is as tall as its page, and the view around it scrolls. A page that takes its height
   * from the window grows with the frame, so that page keeps the device height and scrolls in the
   * frame. A bounded box keeps the device height: it shows the top of the screen.
   */
  function hug(box) {
    const page = pageIn(box);
    const v = viewOf(page);
    box.tall = box.size.height;
    if (v && !box.bound) {
      page.style.height = `${box.size.height}px`;
      const tall = v.pageHeight();
      if (tall > box.size.height) {
        page.style.height = `${tall}px`;
        box.tall = v.pageHeight() > tall ? box.size.height : tall;
      }
    }
    sizeShot(box);
  }
  function sel(name, values, value, on, labels = {}, label = null) {
    const s = h('select', { fk: `s:${name}`, 'aria-label': label, onchange: (e) => on(e.target.value) }, ...values.map((v) => h('option', { value: v }, labels[v] ?? v)));
    s.value = value;
    return s;
  }

  /** The other viewports that the screen view shows beside the screen. */
  const otherSizes = (f) => (f.sizes && !phone() ? Object.keys(data.viewports).filter((n) => n !== f.viewport) : []);
  /** The name of the version that a screen is compared with: its own, or the day of a commit. */
  function compareName(s, ref) {
    const v = versionAt(ref);
    if (v) return draftName(v);
    const a = (s.approvals || []).find((x) => x.commit === ref);
    const c = (s.history || []).find((x) => x.commit === ref);
    return a ? `Approved ${day(a.at)}` : c ? `Before, ${day(c.at)}` : `At ${ref.slice(0, 8)}`;
  }
  /** Two versions lie on top of each other, with a handle between them. */
  const swiping = (f) => Boolean(f.swipe && (f.compare || f.built));
  /** The room that the screens of the view have, in pixels. */
  function viewRoom(f) {
    const view = $('#focus .view');
    // On a phone the screen fits the width, and its length scrolls.
    const pad = swiping(f) ? 44 : 24;
    if (phone()) return { w: Math.max(200, (view?.clientWidth || document.documentElement.clientWidth) - pad), h: Infinity };
    // The stage has the whole window, and its padding is the room that the islands take.
    const at = view ? getComputedStyle(view) : null;
    const of = (a, b) => parseFloat(at[a]) + parseFloat(at[b]);
    const w = view ? view.clientWidth - of('paddingLeft', 'paddingRight') : window.innerWidth - 628;
    const hgt = view ? view.clientHeight - of('paddingTop', 'paddingBottom') : window.innerHeight - 164;
    return { w: Math.max(200, w), h: Math.max(200, hgt) };
  }
  /** The scale of the screens in the screen view: the fit of the room, or the zoom that the person chose. */
  function focusScale(f) {
    if (f.solo) return document.documentElement.clientWidth / vp(f.viewport).width;
    if (typeof f.zoom === 'number') return f.zoom;
    const size = vp(f.viewport);
    const ph = phone();
    const room = viewRoom(f);
    const widths = ph || swiping(f) ? [size.width] : [size.width, ...(f.compare || f.built ? [size.width] : []), ...otherSizes(f).map((n) => vp(n).width)];
    // The fit is of the width, so a screen that fits shows at its own size and its length scrolls; 'whole' fits the height too.
    return L.fitScale({ availW: room.w, availH: f.zoom === 'whole' ? room.h : Infinity, widths, height: size.height });
  }
  // The layout of the last drawn screen view: a draw that keeps it keeps the page of the screen.
  let focusDrawn = null;
  // What scrolls the artboards: the stage of the view.
  const focusScroller = () => $('#focus .view');
  /** One part of the side of the view: a heading with a count that opens and closes its content. */
  function section(f, id, title, count, body, { long = false, tone = '' } = {}) {
    const open = f.open[id] ?? (phone() ? !long : true);
    const d = h('details', { class: `sec${tone ? ` ${tone}` : ''}`, 'data-sec': id, open },
      h('summary', { fk: `sec:${id}` }, h('span', {}, title), count ? h('span', { class: 'count' }, String(count)) : null), h('div', { class: 'sec-body' }, body));
    // Only a press of the person is kept: the state before the press is the opposite of what it asks for.
    d.firstChild.addEventListener('click', () => { f.open[id] = !d.open; });
    return d;
  }
  /** Open a part of the side, and bring one of its rows into view. */
  function showRow(f, id, rowSel) {
    f.open[id] = true;
    drawFocus();
    const row = $(`#focus ${rowSel}`);
    row?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    row?.focus?.({ preventScroll: true });
  }
  /** The key of a failure's group: the server groups by the check and its cause. */
  const groupKeyOf = (x) => `${x.check}|${x.cause ?? x.message}`;

  function drawFocus() {
    const f = focusState;
    if (!f) return;
    const s = boardScreens().find((x) => x.key === f.key);
    if (!s) { closeFocus(); return; }
    const root = $('#focus');
    const ph = phone();
    const small = mid();
    // On a half-open device the inspector has the other half, so it does not close.
    const dockOff = rails.dock && !fold;
    const past = versionAt(ui.version);
    const draft = past ? null : draftOf(s);
    if (!past) queueMicrotask(() => markSeen(s.key));
    // At full size the page has the height of the window, and scrolls in itself, as in a browser.
    const size = f.solo ? { width: vp(f.viewport).width, height: Math.ceil(window.innerHeight / focusScale(f)) } : vp(f.viewport);
    // What the draw must give back: the focus, the caret, and each scroll.
    const active = document.activeElement;
    const fkWas = active && root.contains(active) ? active.dataset.fk || '@' : null;
    const caret = fkWas && 'selectionStart' in active ? [active.selectionStart, active.selectionEnd] : null;
    const same = focusDrawn?.key === f.key;
    const scrolls = same ? { side: $('#focus .sv-body')?.scrollTop || 0, tab: focusDrawn.tab, viewX: $('#focus .view')?.scrollLeft || 0, viewY: $('#focus .view')?.scrollTop || 0, scale: focusDrawn.scale } : null;
    // The page of the screen stays while the screen, the version, the viewport and the link mode
    // stay: a toggle, a zoom or a new state redraws the sheet around the page, and the page does not reload.
    // So does a window that folds or turns.
    const liveKey = [s.key, ui.version, f.viewport, f.play].join('|');
    const kept = focusDrawn?.liveKey === liveKey ? $('#focus .view > .shot.now') : null;
    focusDrawn = { phone: ph, key: f.key, liveKey };
    const view = kept ? kept.parentElement : h('div', { class: 'view' });
    const named = past ? draftName(past) : 'Now';
    const caption = f.compare || f.built ? named : `${past ? `${named}, ` : ''}${cap(f.viewport)} ${size.width}×${size.height}, ${f.state} state${f.play ? ', the links work' : ''}`;
    const live = kept ?? shot(caption, frameFor(s.key, f.state, ui.version || null, { play: f.play }), size);
    live.size = size;
    live.classList.add('now');
    // The page of the screen as it is now: a mount, or a frame when the mount cannot draw it.
    const loaded = () => viewOf(pageIn(live));
    // The layer moves with the page of the screen, so the pins and the boxes stay on their elements.
    const layer = h('div', { class: 'layer' });
    const overlay = h('div', { class: `overlay${f.commenting ? ' commenting' : ''}${f.inspecting ? ' inspecting' : ''}` }, layer);
    live.layer = layer;
    if (kept) {
      live.querySelector(':scope > .cap').textContent = caption;
      live.querySelector(':scope > .overlay')?.remove();
      live.querySelector(':scope > .diffs')?.remove();
      live.diffs = null;
      for (const c of [...view.children]) if (c !== live) c.remove();
      const page = pageIn(live);
      // Another state can have another length.
      if (page && page.dataset.state !== f.state) { setFrameState(page, s.key, f.state, ui.version || null); hug(live); }
    } else {
      // The page is in: after the first load, after a reload, and when a frame took the place of the mount.
      live.addEventListener('wf-ready', () => {
        const v = loaded();
        if (!v || focusState?.key !== s.key) return;
        v.scrollTop = focusState.scroll;
        const follow = () => {
          if (focusState?.key === s.key) focusState.scroll = v.scrollTop;
          // The page beside it stays at the same place.
          const twin = live.twin && viewOf(pageIn(live.twin));
          if (twin) twin.scrollTop = v.scrollTop;
          for (const p of [live, live.twin]) if (p?.diffs) p.diffs.style.transform = `translateY(${-v.scrollTop * live.scale}px)`;
          live.layer.style.transform = `translateY(${-v.scrollTop * live.scale}px)`;
        };
        v.onScroll(follow);
        follow();
        if (focusState.play && v.kind === 'frame') playLinks(v.root);
        // The pins and the names of the targets need the page: draw them now that it is here.
        drawFocus();
      });
      // With the links on, nothing covers the screen, so its links and controls take the pointer.
      if (f.play) live.classList.add('playing');
    }
    if (!f.play) live.append(overlay);
    const pageNow = loaded();
    const fx = past ? { failures: [], failureGroups: [] } : failuresFor(s);
    const failuresHere = (fx?.failures || []).filter((q) => q.viewport === f.viewport && q.state === f.state);
    const groups = fx && !fx.error ? groupsOf(fx) : null;

    // ---- the boxes of the checks and the audit, and the pins of the threads

    // A box marks the rectangle; its tag is a button that opens the row of the check, and shows the message.
    const boxAt = (r, label, message, kind, pressed, onclick, fk) => h('div', { class: `box${kind ? ` ${kind}` : ''}${pressed ? ' sel' : ''}`,
      style: `left:${r.x * live.scale}px;top:${r.y * live.scale}px;width:${r.width * live.scale}px;height:${r.height * live.scale}px` },
    h('button', { type: 'button', class: 'tag', fk, 'aria-label': `${label}: ${message}`, 'aria-pressed': String(Boolean(pressed)), onclick: (e) => { e.stopPropagation(); onclick(); } }, h('span', {}, label)),
    h('span', { class: 'msg' }, message));
    /** Open a tab of the dock (on a phone, its sheet), and bring one of its rows into view. */
    const showIn = (t, id, rowSel) => { setRail('dock', false); f.tab = t; f.sheet = true; if (t !== 'inspect') f.inspecting = false; showRow(f, id, rowSel); };
    /**
     * Start a comment for the agent from a finding: the composer opens on the element (or on the
     * place `at` when the page does not hold it now) with the text in it. It posts only when the person sends it.
     */
    const agentComment = (el, text, at = null) => {
      const was = drafts.get(key).trim();
      if (!was.includes(text)) drafts.set(key, was ? `${was}\n${text}` : text);
      Object.assign(f, { inspecting: false, commenting: true, play: false, tab: 'comments', sheet: true, size: f.size === 'peek' ? 'half' : f.size });
      f.from ||= document.activeElement?.dataset?.fk || null;
      const box = vp(f.viewport);
      const r = el ? loaded()?.rect(el) : null;
      f.pick = r ? pickOf(el, Math.min(1, Math.max(0, (r.x + r.width / 2) / box.width)), (r.y + r.height / 2) / box.height) : at || { whole: true };
      drawFocus();
      const field = $(`#focus [data-fk="draft:${CSS.escape(key)}"]`);
      field?.focus({ preventScroll: ph });
      field?.setSelectionRange?.(field.value.length, field.value.length);
      keepPickInView();
    };
    const drawMarks = () => {
      const scale = live.scale;
      layer.replaceChildren();
      const d = loaded();
      layer.style.transform = `translateY(${-(d?.scrollTop || 0) * scale}px)`;
      if (f.checks && !past) {
        failuresHere.forEach((x, i) => {
          if (!x.rect) return;
          const g = (groups || []).findIndex((q) => groupKeyOf(q) === groupKeyOf(x));
          const id = `check:${g}`;
          layer.append(boxAt(x.rect, CHECK_NAMES[x.check] || x.check, x.message, '', f.sel === id, () => { f.sel = id; showIn('checks', 'checks', `[data-row="${id}"]`); }, `box:${i}`));
        });
      }
      if (f.audit && !past) {
        findings.forEach((x, i) => {
          if (x.state !== f.state || !x.rects?.[f.viewport]) return;
          const id = `finding:${i}`;
          layer.append(boxAt(x.rects[f.viewport], x.rule || 'Audit', x.message, 'audit', f.sel === id, () => { f.sel = id; showIn('checks', 'audit', `[data-row="${id}"]`); }, `abox:${i}`));
        });
      }
      // The pins show in comment mode and with the marks: nothing covers the screen while the person only looks.
      (s.threads || []).forEach((t, i) => {
        if (past || (!f.commenting && !f.checks) || (!f.all && !t.open)) return;
        const a = t.anchor || {};
        if ((a.state || 'default') !== f.state) return;
        const el = find(d, a.selector);
        let rect = null;
        if (el) { const r = d.rect(el); rect = { left: r.x, top: r.y, width: r.width, height: r.height }; }
        const p = L.pinPlace(a, f.viewport, size, rect);
        if (!p) return;
        layer.append(h('button', { type: 'button', class: `pin${t.open ? '' : ' closed'}${L.reviewMark(t) ? ' review' : ''}`, fk: `pin:${t.id}`, style: `left:${p.x * scale}px;top:${p.y * scale}px`,
          'aria-label': `Comment ${i + 1}: ${t.comments[0]?.text || ''}`, onclick: (e) => { e.stopPropagation(); showIn('comments', 'comments', `[data-row="thread:${t.id}"]`); } }, h('span', {}, String(i + 1))));
      });
      // Comment mode: the pointer outlines the element under it, and a click or a tap selects it.
      layer.append(hovered, selected);
      outline(selected, f.pick?.selector ? find(d, f.pick.selector) : null);
      // Inspect mode: the outline of the inspected element and its panel.
      inspect?.draw({ on: Boolean(f.inspecting && !f.play && d), key: s.key, view: d, layer, scale, root, host: $('#focus .sv-body[data-tab="inspect"]'), touch: ph,
        comment: data.writable && !past ? agentComment : null });
    };
    const findings = auditOf(s.key);
    const hovered = h('div', { class: 'el-box', hidden: true }, h('span'));
    const selected = h('div', { class: 'el-box held', hidden: true }, h('span'));
    const elementAt = (e) => {
      const v = loaded();
      const el = v?.fromPoint(e.clientX, e.clientY);
      return el && el !== v.body && el !== v.html ? el : null;
    };
    function outline(box, el) {
      const r = el ? loaded()?.rect(el) : null;
      box.hidden = !r;
      if (!r) return;
      const scale = live.scale;
      box.style.cssText = `left:${r.x * scale}px;top:${r.y * scale}px;width:${r.width * scale}px;height:${r.height * scale}px`;
      box.firstChild.textContent = L.targetName(describe(el)).replace(/^the /, '');
    }
    /** The selected element of the comment: kept as its selector and its name, so a redraw finds it again. */
    const pickOf = (el, x, y) => ({ selector: el ? selectorOf(el) : null, label: el ? L.targetName(describe(el)) : null, x, y, whole: false, canWiden: Boolean(el?.parentElement && !isBody(el.parentElement)) });
    /** Start a comment at one place of the screen: on the element there. */
    const commentAt = (e) => {
      const r = overlay.getBoundingClientRect();
      f.pick = pickOf(elementAt(e), (e.clientX - r.left) / r.width, ((e.clientY - r.top) / live.scale + (loaded()?.scrollTop || 0)) / size.height);
      drawFocus();
      $('#focus [data-fk="draft:' + CSS.escape(`${s.key}|new`) + '"]')?.focus({ preventScroll: ph });
      keepPickInView();
    };
    overlay.addEventListener('click', (e) => {
      if (f.inspecting && inspect) inspect.pick(elementAt(e));
      else if (f.commenting) commentAt(e);
    });
    // A finger that stays on the screen starts a comment there.
    let hold = null;
    const letGo = () => { clearTimeout(hold?.t); hold = null; };
    overlay.addEventListener('pointerdown', (e) => {
      letGo();
      if (!byFinger(e) || !e.isPrimary || f.commenting || f.inspecting || !data.writable || past || e.target.closest('button')) return;
      const at = { clientX: e.clientX, clientY: e.clientY };
      hold = { ...at, t: setTimeout(() => { hold = null; setMode('comment'); commentAt(at); }, HOLD_MS) };
    });
    overlay.addEventListener('pointermove', (e) => { if (hold && L.isDrag(e.clientX - hold.clientX, e.clientY - hold.clientY)) letGo(); });
    for (const end of ['pointerup', 'pointercancel', 'pointerleave']) overlay.addEventListener(end, letGo);
    overlay.addEventListener('contextmenu', (e) => { if (e.pointerType !== 'mouse') e.preventDefault(); });
    overlay.addEventListener('wheel', (e) => {
      const v = loaded();
      if (!v || e.ctrlKey || e.metaKey) return;
      const from = v.scrollTop;
      v.scrollTop = from + e.deltaY / live.scale;
      if (v.scrollTop !== from) e.preventDefault();
      if (f.commenting) outline(hovered, elementAt(e));
      else if (f.inspecting) inspect?.hover(elementAt(e));
    }, { passive: false });
    // A finger on the screen scrolls in comment mode, because a tap is what selects.
    let finger = null;
    overlay.addEventListener('pointerdown', (e) => { finger = (f.commenting || f.inspecting) && e.pointerType !== 'mouse' ? { x: e.clientX, y: e.clientY } : null; });
    overlay.addEventListener('pointerup', () => { finger = null; });
    overlay.addEventListener('pointercancel', () => { finger = null; });
    overlay.addEventListener('pointermove', (e) => {
      if (finger) {
        const v = loaded();
        const from = v?.scrollTop;
        if (v) v.scrollTop = from + (finger.y - e.clientY) / live.scale;
        const sc = focusScroller();
        if (sc && v?.scrollTop === from) sc.scrollTop += finger.y - e.clientY;
        if (sc && f.full) sc.scrollLeft += finger.x - e.clientX;
        finger = { x: e.clientX, y: e.clientY };
      } else if (f.commenting && e.pointerType === 'mouse') outline(hovered, elementAt(e));
      else if (f.inspecting && e.pointerType === 'mouse') inspect?.hover(elementAt(e));
    });
    overlay.addEventListener('pointerleave', () => { hovered.hidden = true; if (f.inspecting) inspect?.hover(null); });
    // A kept page stays where it is: a page that moves in the document loads again.
    if (!kept) {
      view.append(live);
      // On a touch screen, a sideways swipe over the screen walks to the next or the previous one.
      // A zoomed page pans with that move, so the swipe is off while the page is zoomed.
      let swipe = null;
      const zoomed = () => (window.visualViewport?.scale || 1) > 1.01 || focusState?.full || typeof focusState?.zoom === 'number';
      view.addEventListener('pointerdown', (e) => { swipe = e.pointerType !== 'mouse' && e.isPrimary && !focusState?.commenting && !focusState?.inspecting && !focusState?.play && !zoomed() ? { x: e.clientX, y: e.clientY } : null; });
      view.addEventListener('pointercancel', () => { swipe = null; });
      view.addEventListener('pointerup', (e) => {
        if (!swipe || zoomed()) { swipe = null; return; }
        const dx = e.clientX - swipe.x;
        const dy = e.clientY - swipe.y;
        swipe = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) step(dx < 0 ? 1 : -1);
      });
    }
    const panes = [live];
    for (const n of otherSizes(f)) panes.push(shot(`${cap(n)} ${vp(n).width}×${vp(n).height}`, frameFor(s.key, f.state, ui.version || null), vp(n)));
    if (f.compare) panes.push(shot(compareName(s, f.compare), frameFor(s.key, f.state, f.compare), size));
    if (f.built) {
      const approval = (s.approvals || []).at(-1);
      const shotOf = (s.captures || [])[0];
      const src = shotOf ? `${BASE}${shotOf.url}` : (approval ? `${BASE}approvals/${approval.commit}/${s.key}.png` : '');
      panes.push(src ? shot(shotOf ? `Built, slice ${shotOf.slice}${shotOf.at ? `, ${L.agoText(shotOf.at)}` : ''}` : 'The picture of the approval', h('img', { alt: shotOf ? 'The built screen' : 'The approved screen', src }), size)
        : shot('Built screen', h('div', { class: 'missing' }, h('span', {}, 'No picture of the built screen yet. The build takes one when it finishes a slice.')), size));
    }
    const beside = f.compare ? panes.at(f.built ? -2 : -1) : null;
    const onTop = beside || (f.built ? panes.at(-1) : null);
    if (swiping(f)) panes.splice(1, Infinity, onTop);
    for (const p of panes.slice(1)) view.append(p);
    live.twin = beside;
    live.querySelector(':scope > .swipe')?.remove();
    const otherName = beside ? compareName(s, f.compare) : 'Built';
    /** Put the other version over the screen, and cut it at the handle. */
    const placeSwipe = () => {
      if (!swiping(f) || !onTop.isConnected) return;
      Object.assign(onTop.style, { left: `${live.offsetLeft}px`, top: `${live.offsetTop}px`, minHeight: live.style.height });
      onTop.style.setProperty('--at', `${f.swipeAt}%`);
      live.style.setProperty('--at', `${f.swipeAt}%`);
    };
    if (swiping(f)) {
      onTop.classList.add('over');
      onTop.addEventListener('wf-ready', placeSwipe);
      live.append(h('div', { class: 'swipe' }, h('span', { class: 'cap' }, otherName), h('span', { class: 'cap end' }, named),
        h('input', { type: 'range', min: '0', max: '100', step: '1', value: String(f.swipeAt), fk: 'swipe', 'aria-label': `Swipe between ${otherName} and ${named}`, 'aria-valuetext': `${f.swipeAt}% ${otherName}`,
          oninput: (e) => { f.swipeAt = Number(e.target.value); e.target.setAttribute('aria-valuetext', `${f.swipeAt}% ${otherName}`); placeSwipe(); } })));
    }
    // What differs from the version beside the screen. The pages must be in first, so the
    // list fills later; until then the last one of the same two versions shows.
    const diffOf = `${s.key}|${ui.version}|${f.compare}|${f.state}`;
    const diffRows = () => (f.diff?.of === diffOf ? f.diff.rows : null);
    for (const p of beside ? [live, beside] : []) { p.diffs = h('div', { class: 'layer' }); p.append(h('div', { class: 'diffs' }, p.diffs)); }
    /** The marks of the differences: on the screen where each thing is now, and on the other version where it was. */
    const drawDiffs = () => {
      for (const [p, side] of beside ? [[live, 'now'], [beside, 'was']] : []) {
        p.diffs.style.transform = `translateY(${-(loaded()?.scrollTop || 0) * live.scale}px)`;
        // One box has one mark, and a mark around the whole page says nothing: only the chosen one shows there.
        const marked = new Set();
        p.diffs.replaceChildren(...(diffRows() || []).flatMap((row, i) => row[side].map((r, k) => {
          const on = f.diffAt?.i === i && f.diffAt.k === k;
          const box = [r.x, r.y, r.width, r.height].map(Math.round).join(' ');
          if (!on && (f.diffMarks === false || marked.has(box) || (r.width >= size.width * 0.95 && r.height >= size.height * 0.8))) return null;
          marked.add(box);
          return h('div', { class: `dm ${row.kind === 'text' ? row.what : row.kind}${on ? ' on' : ''}`, style: `left:${r.x * live.scale}px;top:${r.y * live.scale}px;width:${r.width * live.scale}px;height:${r.height * live.scale}px` });
        }).filter(Boolean)));
      }
    };
    /** Bring a difference into view, and mark it. With `next`, a change of many places goes to its next place at each press. */
    const goDiff = (i, next = false) => {
      const v = loaded();
      const row = diffRows()?.[i];
      const places = row?.now.length ? row.now : row?.was;
      if (!v || !places?.length) return;
      f.diffAt = { i, k: next && f.diffAt?.i === i ? (f.diffAt.k + 1) % places.length : 0 };
      const r = places[f.diffAt.k];
      v.scrollTop = Math.max(0, r.y - 120);
      focusScroller().scrollTop = Math.max(0, live.offsetTop + (r.y - v.scrollTop) * live.scale - 120);
      drawDiffs();
      $$('#focus .diff button').forEach((b, n) => b.setAttribute('aria-pressed', String(n === i)));
    };
    const diffWords = () => { const rows = diffRows(); return !rows ? 'Comparing…' : rows.length ? plural(rows.length, 'difference') : 'No difference found'; };
    /** One property with its two values. A colour has its sample; a shadow or a picture has no value that reads. */
    const diffPart = (kind, [name, was, now]) => {
      const value = (tag, v) => (v === null ? null : h(tag, {}, kind === 'colour' && /^#/.test(v) ? h('i', { style: `background:${v.slice(0, 7)}` }) : null, v));
      if (kind === 'text') return [value('del', was), value('ins', now)];
      if (name === 'place') return h('span', {}, `Moved ${now}`);
      const long = /^(?:shadow|mark|background picture)/.test(name);
      return h('span', {}, `${cap(name)} `, ...(long ? [was === null ? 'added' : now === null ? 'removed' : 'changed'] : [value('del', was ?? 'none'), ' → ', value('ins', now ?? 'none')]));
    };
    const DIFF_MAX = 300;
    const diffList = () => h('ul', { class: 'diff' }, ...(diffRows() || []).slice(0, DIFF_MAX).map((row, i) => {
      const n = Math.max(row.was.length, row.now.length);
      return h('li', {}, h('button', { type: 'button', fk: `diff:${i}`, 'aria-pressed': String(f.diffAt?.i === i), onclick: () => goDiff(i, true) },
        h('small', {}, row.kind === 'text' ? `Text ${row.what}` : `${L.LOOKS[row.kind]}${n > 1 ? ` · ${n} places` : ''}`), row.title ? h('b', {}, row.title) : null, ...row.parts.map((p) => diffPart(row.kind, p))));
    }), diffRows()?.length > DIFF_MAX ? h('li', { class: 'sub' }, `${diffRows().length - DIFF_MAX} more are marked on the screens.`) : null);
    const fillDiff = () => {
      const a = beside && viewOf(pageIn(beside));
      const b = loaded();
      if (!a?.body || !b?.body) return;
      a.scrollTop = b.scrollTop;
      if (f.diff?.of !== diffOf) f.diffAt = null;
      f.diff = { of: diffOf, rows: diffPages(a, b) };
      $('#focus [data-fk="diff"]')?.replaceChildren(diffWords());
      $('#focus .diff')?.replaceWith(diffList());
      drawDiffs();
      // A comparison opens at the difference that is the nearest to the top, once.
      const tops = f.diff.rows.map((r) => Math.min(...(r.now.length ? r.now : r.was).map((q) => q.y)));
      if (f.diffSeen !== f.compare) { f.diffSeen = f.compare; if (tops.length) goDiff(tops.indexOf(Math.min(...tops))); }
    };
    beside?.addEventListener('wf-ready', fillDiff);

    // ---- the versions, the walk, and what the controls do

    // A saved version comes first. An approval from before the versions compares at its commit.
    const versions = [...allVersions().filter((v) => v.screens.some((e) => e.key === s.key)).map((v) => [v.ref, draftName(v)]),
      ...(s.approvals || []).filter((a) => !a.version).map((a) => [a.commit, `Approved ${day(a.at)}`]),
      ...(s.history || []).filter((c) => !(s.approvals || []).some((a) => a.commit === c.commit)).map((c) => [c.commit, `${day(c.at)}: ${c.subject}`])];
    const near = nearScreens();
    const back = f.play && f.trail.length ? f.trail.at(-1) : null;
    const backTitle = back ? titleOf(data.screens.find((x) => x.key === back.key) || { key: back.key }) : '';
    const approved = (s.approvals || []).at(-1);
    // Opening a screen marks it as seen: the view keeps what it was, so the pill stays through the draws.
    if (f.freshKey !== s.key) { f.freshKey = s.key; f.fresh = past ? null : unseenOf(s); }
    const fresh = f.fresh;
    // The same for its comments: a new one keeps its dot while the screen is open, after its tab showed it.
    if (f.unreadKey !== s.key) { f.unreadKey = s.key; f.unread = new Set(); }
    if (!past) for (const c of unreadOf(s)) f.unread.add(c.id);
    const names = Object.keys(data.viewports);
    const setViewport = (v) => { f.viewport = v; f.sel = null; f.zoom = 'fit'; drawFocus(); syncHash(); };
    const setFState = (v) => { f.state = v; f.sel = null; drawFocus(); syncHash(); };
    const scaleNow = focusScale(f);
    const zoomTo2 = (z) => { f.zoom = typeof z === 'string' ? z : Math.min(3, Math.max(0.1, z)); drawFocus(); };
    const opener = () => { f.from = document.activeElement?.dataset?.fk || f.from; };
    /** View, Comment or Inspect. A mode opens its tab of the dock; on a phone the tab is a sheet, and the focus moves into it. */
    const setMode = (m) => {
      if (m === 'view') { leaveMode(); return; }
      opener();
      setRail('dock', false);
      Object.assign(f, { commenting: m === 'comment' && data.writable && !past, inspecting: m === 'inspect', play: false, tab: m === 'comment' ? 'comments' : 'inspect', sheet: true, size: 'half' });
      if (m !== 'comment') f.pick = null;
      drawFocus();
      if (ph) $('#focus .sv-dock')?.focus({ preventScroll: true });
    };
    /** Show one tab of the dock. The Inspect tab is the inspect mode; another tab leaves it. */
    const setTab = (t) => {
      setRail('dock', false);
      Object.assign(f, { tab: t, sheet: true, inspecting: t === 'inspect' && Boolean(inspect) });
      if (t === 'inspect') f.play = false;
      if (t !== 'comments') { f.commenting = false; f.pick = null; }
      drawFocus();
    };
    const openTab = (t) => { opener(); if (ph) f.size = 'half'; setTab(t); (ph ? $('#focus .sv-dock') : $(`#focus [data-fk="tab:${t}"]`))?.focus({ preventScroll: true }); };

    // ---- the side: what needs the person first

    const key = `${s.key}|new`;
    const openThreads = (s.threads || []).filter((t) => t.open);
    const shown = (s.threads || []).filter((t) => f.all || t.open);
    const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}` : xs[0]);
    const post = (id, body, after) => act(id, async () => {
      const who = author();
      const j = await send(`comments/${s.key}`, { ...body, author: who });
      if (who !== 'someone' && !authorName()) { setAuthor(who); drafts.clear('@author'); }
      after?.();
      // The answer carries the threads of the screen: only that screen and its counts change.
      const cur = data.screens.find((x) => x.key === s.key);
      if (cur && Array.isArray(j.threads)) {
        cur.threads = j.threads;
        cur.openComments = j.threads.filter((t) => t.open).length;
        for (const c of data.cards) if (c.screens.some((x) => x.key === s.key)) c.openComments = c.screens.reduce((n, x) => n + (data.screens.find((y) => y.key === x.key)?.openComments ?? 0), 0);
        render();
      } else await load();
      say('Saved');
    }, drawFocus);
    const sendNew = () => {
      if (!drafts.get(key).trim()) { $(`#focus [data-fk="draft:${CSS.escape(key)}"]`)?.focus(); return; }
      const p = f.pick || { whole: true };
      post(`post:${key}`, { text: drafts.get(key), anchor: { x: p.whole ? null : p.x, y: p.whole ? null : p.y, selector: p.selector || null, label: p.selector ? L.anchorLabel(p.label) : null, state: f.state, viewport: f.viewport } },
        () => { drafts.clear(key); f.pick = null; f.commenting = false; f.open.comments = true; });
    };
    const leaveComment = () => { f.pick = null; f.commenting = false; drawFocus(); };
    // The composer: the target, the text, and the buttons. On a phone it is a sheet above the keyboard.
    let composer = null;
    if (data.writable && !past && (f.pick || f.commenting)) {
      const sending = busy.has(`post:${key}`);
      composer = f.pick ? h('div', { class: 'composer' },
        h('p', { class: 'target' }, f.pick.whole ? 'On the whole screen' : f.pick.selector ? `On ${f.pick.label || 'an element of the screen'}` : 'On this point of the screen', h('small', {}, `${cap(f.state)} state, ${cap(f.viewport)} viewport`)),
        authorName() || author.now ? null : authorLine(f),
        draftField(key, 'Comment'),
        failLine(`post:${key}`, sendNew),
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn primary', fk: 'new:send', disabled: sending, onclick: sendNew }, sending ? 'Saving…' : 'Comment'),
          f.pick.canWiden ? h('button', { type: 'button', class: 'btn quiet', fk: 'new:wider', onclick: () => { const el = find(loaded(), f.pick.selector)?.parentElement; if (el) { f.pick = pickOf(el, f.pick.x, f.pick.y); drawFocus(); } } }, 'Select the parent') : null,
          h('button', { type: 'button', class: 'btn quiet', fk: 'new:cancel', onclick: leaveComment }, 'Cancel')))
        : h('div', { class: 'composer hint' },
          h('p', { class: 'target' }, ph ? 'Tap an element of the screen to comment on it.' : 'Select an element of the screen to comment on it.'),
          h('div', { class: 'row' },
            h('button', { type: 'button', class: 'btn', fk: 'new:whole', onclick: () => { f.pick = { whole: true }; drawFocus(); $(`#focus [data-fk="draft:${CSS.escape(key)}"]`)?.focus(); } }, 'Comment on the whole screen'),
            h('button', { type: 'button', class: 'btn quiet', fk: 'new:cancel', onclick: leaveComment }, 'Cancel')));
    }
    const threadView = (t, n) => {
      const dk = `${s.key}|${t.id}`;
      const a = t.anchor || {};
      // The element as the page has it now names the target; a page that lost it leaves the name that the comment kept.
      const label = a.selector ? L.threadTarget(describe(find(pageNow, a.selector)), a) : null;
      // The field of a reply shows when the person asks for it, or holds a draft.
      const writingReply = Boolean(f.reply[t.id] || drafts.get(dk));
      const reply = () => {
        if (!writingReply || !drafts.get(dk).trim()) { f.reply[t.id] = true; drawFocus(); $(`#focus [data-fk="draft:${CSS.escape(dk)}"]`)?.focus(); return; }
        post(`reply:${dk}`, { thread: t.id, text: drafts.get(dk) }, () => { drafts.clear(dk); delete f.reply[t.id]; });
      };
      const flip = () => post(`flip:${dk}`, { thread: t.id, text: drafts.get(dk), resolve: t.open, reopen: !t.open }, () => { drafts.clear(dk); delete f.reply[t.id]; });
      return h('div', { class: `thread${t.open ? '' : ' closed'}`, 'data-row': `thread:${t.id}`, tabindex: '-1' },
        h('div', { class: 'thread-head' }, h('span', { class: `pin still${t.open ? '' : ' closed'}${L.reviewMark(t) ? ' review' : ''}` }, h('span', {}, String(n))), L.reviewMark(t) ? h('span', { class: 'mark review', title: 'A reviewer agent opened this thread' }, L.reviewMark(t)) : null, h('small', {}, L.whereText(a, label), t.open ? '' : ' · Resolved')),
        ...t.comments.map((c) => h('p', { class: 'c' }, f.unread.has(c.id) ? h('span', { class: 'udot', role: 'img', title: 'New', 'aria-label': 'New' }) : null, h('b', {}, c.author), h('span', {}, c.text))),
        data.writable ? h('div', {}, writingReply ? draftField(dk, 'Reply') : null,
          failLine(`reply:${dk}`, reply), failLine(`flip:${dk}`, flip),
          h('div', { class: 'row' },
            h('button', { type: 'button', class: writingReply ? 'btn primary' : 'btn', fk: `reply:${t.id}`, disabled: busy.has(`reply:${dk}`), onclick: reply }, busy.has(`reply:${dk}`) ? 'Saving…' : writingReply ? 'Send the reply' : 'Reply'),
            h('button', { type: 'button', class: 'btn quiet', fk: `flip:${t.id}`, disabled: busy.has(`flip:${dk}`), onclick: flip }, busy.has(`flip:${dk}`) ? 'Saving…' : t.open ? 'Resolve' : 'Reopen'))) : null);
    };

    // What changed and what the decision is.
    const lastApproved = allVersions().find((v) => !v.draft && v.screens.some((e) => e.key === s.key));
    // An approved screen with no change needs one line; a screen that waits says why and what to do.
    const decision = past ? null : !draft && approved
      ? h('p', { class: 'decided' }, h('span', { class: 'mark ok' }, 'Approved'), ` ${day(approved.at)}${approved.by === 'canvas' ? ` on the canvas, from ${approved.device === 'this-computer' ? 'the computer of the project' : 'another device'}` : ''}. Nothing changed since.`, fresh ? ' You did not open it since its last change.' : '')
      : section(f, 'decision', 'Waits for your decision', null, [
        h('p', {}, draft ? `${draftName(draft)}${draft.reason ? `: ${draft.reason}` : ''}` : 'This screen has no approval yet.'),
        fresh ? h('p', { class: 'sub' }, fresh === 'new' ? 'New since your last visit.' : 'It changed since you last opened it.') : null,
        draft && lastApproved ? h('button', { type: 'button', class: 'btn quiet', fk: 'cmp:last', 'aria-pressed': String(f.compare === lastApproved.ref), onclick: () => { f.compare = f.compare === lastApproved.ref ? '' : lastApproved.ref; drawFocus(); } }, `Compare with ${longName(lastApproved)}`) : null,
        approveBox(s.workflows) || h('p', { class: 'how' }, 'Comment here, then answer the approval question of the agent in the chat.'),
      ], { tone: 'wait' });
    const total = fx?.failures ? fx.failures.length : failTotal(s);
    const checkRows = !fx ? h('p', { class: 'none' }, 'Loading the checks…')
      : fx.error ? h('p', { class: 'fail', role: 'alert' }, `The checks did not load: ${fx.error}. `, h('button', { type: 'button', class: 'linkish', fk: 'checks:retry', onclick: () => { failCache.delete(s.key); drawFocus(); } }, 'Retry'))
        : groups.length ? [
          total !== failuresHere.length ? h('p', { class: 'sub' }, `${failuresHere.length} of ${total} show in the ${f.viewport} viewport and the ${f.state} state.`) : null,
          ...groups.map((x, gi) => {
            const id = `check:${gi}`;
            const first = (fx.failures || []).find((q) => groupKeyOf(q) === groupKeyOf(x));
            const n = (fx.failures || []).filter((q) => groupKeyOf(q) === groupKeyOf(x)).length;
            const here = failuresHere.some((q) => groupKeyOf(q) === groupKeyOf(x));
            // What to tell the agent: the design step that repairs the check, or the repair that the check names.
            // The same repair as the words of a comment for the agent.
            const ask = x.move ? `Run the ${x.move} step of the design stage on ${s.key}.` : first?.do || '';
            const fixText = x.move ? `To fix it, tell the agent: "Run the ${x.move} step of the design stage on ${s.key}."` : first?.do ? `To fix it, tell the agent: "${first.do}"` : `To fix it, tell the agent which check fails on ${s.key}.`;
            return h('div', { class: `check${f.sel === id ? ' sel' : ''}`, 'data-row': id, tabindex: '-1' },
              h('b', {}, CHECK_NAMES[x.check] || x.check), n > 1 ? h('span', { class: 'sev' }, `${n} times`) : null,
              h('p', {}, x.message),
              h('small', {}, `${x.viewports?.length ? `${list(x.viewports.map(cap))}, ` : ''}${list(x.states || []) || 'every'} state${(x.states || []).length > 1 ? 's' : ''}. ${fixText}`),
              first?.viewport && first?.state ? h('button', { type: 'button', class: 'linkish', fk: `show:${gi}`, onclick: () => {
                f.sel = id; f.checks = true;
                if (!here) { f.viewport = Object.keys(data.viewports).includes(first.viewport) ? first.viewport : f.viewport; f.state = data.states.includes(first.state) ? first.state : f.state; }
                drawFocus(); syncHash();
                $('#focus .box.sel')?.scrollIntoView({ block: 'center', inline: 'center' });
              } }, here ? 'Show it on the screen' : `Show it in the ${first.viewport} viewport, ${first.state} state`) : null,
              data.writable ? h('button', { type: 'button', class: 'sv-agent', fk: `agent:${gi}`, onclick: () => {
                if (!here && first?.viewport && first?.state) { f.viewport = names.includes(first.viewport) ? first.viewport : f.viewport; f.state = data.states.includes(first.state) ? first.state : f.state; syncHash(); }
                const r = first?.rect;
                const box = vp(f.viewport);
                agentComment(here ? find(loaded(), first?.selector) : null, L.findingComment(CHECK_NAMES[x.check] || x.check, x.message, ask),
                  first?.selector || r ? { selector: first?.selector || null, label: null, x: r ? Math.min(1, (r.x + r.width / 2) / box.width) : 0.5, y: r ? (r.y + r.height / 2) / box.height : 0.5, whole: false, canWiden: false } : null);
              } }, 'Comment for the agent') : null);
          })] : h('p', { class: 'none' }, data.checks ? 'No check fails.' : 'No check has run yet.');
    // ---- the four tabs of the dock: Inspect, Comments, Checks and Why

    const line = (text) => h('p', { class: 'decided' }, text);
    const sheetOpen = ph && f.sheet;
    const tab = ph ? (f.sheet ? f.tab || 'comments' : '') : f.tab || (f.inspecting ? 'inspect' : total && !past ? 'checks' : 'comments');
    focusDrawn.tab = tab;
    if (tab === 'comments' && !past && !(!ph && dockOff)) queueMicrotask(() => markRead(s.key));
    const commentOn = (whole) => {
      opener();
      Object.assign(f, { commenting: true, inspecting: false, play: false, tab: 'comments', sheet: true, pick: whole ? { whole: true } : null });
      drawFocus();
      if (whole) $(`#focus [data-fk="draft:${CSS.escape(key)}"]`)?.focus();
    };
    const commentsBody = past ? line('The comments are of the screens as they are now.') : [
      decision,
      data.writable && (authorName() || author.now || f.naming) ? authorLine(f) : null,
      ph ? null : composer,
      data.writable && !composer ? h('div', { class: 'row' },
        h('button', { type: 'button', class: 'btn', fk: 'c:el', onclick: () => commentOn(false) }, 'Comment on an element'),
        h('button', { type: 'button', class: 'btn', fk: 'c:whole', onclick: () => commentOn(true) }, 'Comment on the whole screen')) : null,
      (s.threads || []).length > openThreads.length ? h('label', { class: 'chk' }, h('input', { type: 'checkbox', fk: 'c:all', checked: f.all, onchange: (e) => { f.all = e.target.checked; drawFocus(); } }), 'Show resolved comments') : null,
      shown.length ? shown.map((t) => threadView(t, s.threads.indexOf(t) + 1)) : h('p', { class: 'none' }, (s.threads || []).length ? 'Every comment is resolved.' : 'No comment yet.'),
    ];
    // The marks of the checks and the audit cover parts of the screen: they show only when the person asks.
    const checksBody = past ? line('The checks are of the screens as they are now.') : [
      total || findings.length ? h('label', { class: 'chk sv-marks' }, h('input', { type: 'checkbox', fk: 'marks', checked: f.checks,
        onchange: (e) => { f.checks = e.target.checked; f.audit = f.checks; drawFocus(); } }), 'Show marks on the screen') : null,
      checkRows,
      findings.length ? section(f, 'audit', 'Audit', findings.length, findings.map((x, i) => findingView(x, false, `finding:${i}`, f.sel === `finding:${i}`)), { long: true }) : null,
    ];
    const vlist = versionList(s, f);
    const why = whyView(s);
    const ic = (name) => h('span', { class: `sv-ic sv-ic-${name}`, 'aria-hidden': 'true' });
    // Two versions: how they lie, what differs, and the way out.
    const layBtn = (on, text) => h('button', { type: 'button', fk: `lay:${on}`, 'aria-pressed': String(Boolean(f.swipe) === on), onclick: () => { f.swipe = on; drawFocus(); } }, text);
    const cmpBar = onTop ? h('div', { class: 'sv-cmp', role: 'group', 'aria-label': `Compare with ${otherName}` },
      h('div', { class: 'sv-seg' }, layBtn(false, 'Side by side'), layBtn(true, 'Swipe')),
      beside && !SNAP ? h('button', { type: 'button', class: 'linkish', fk: 'diff', onclick: () => { opener(); f.open.diff = true; setTab('why'); goDiff(f.diffAt?.i ?? 0); } }, diffWords()) : null,
      beside && !SNAP ? h('button', { type: 'button', class: 'sv-icon', fk: 'diff:marks', 'aria-pressed': String(f.diffMarks !== false), 'aria-label': 'Mark the differences on the screens', title: 'Mark the differences on the screens', onclick: () => { f.diffMarks = f.diffMarks === false; drawFocus(); } }, ic('marks')) : null,
      h('button', { type: 'button', class: 'sv-icon', fk: 'cmp:end', 'aria-label': 'Stop the comparison', title: 'Stop the comparison', onclick: () => { Object.assign(f, { compare: '', built: false }); drawFocus(); } }, '×')) : null;
    // A page that the canvas cannot draw itself shows in a frame: the side says why.
    const framed = pageIn(live)?.wfWhy;
    const whyBody = [
      h('p', { class: 'sub' }, metaOf(s)),
      beside && !SNAP ? section(f, 'diff', `What differs from ${otherName}`, null, diffList()) : null,
      framed?.length ? h('p', { class: 'sub' }, `Drawn in a frame: ${framed.join('; ')}.`) : null,
      !past && why ? section(f, 'why', 'Why it looks like this', null, why, { long: true }) : null,
      !past && s.components?.length ? section(f, 'components', 'Components', s.components.length, h('ul', { class: 'parts' }, ...s.components.map((k) => {
        const c = data.components.find((x) => x.key === k);
        const name = c?.title || k;
        return h('li', {}, c ? h('button', { type: 'button', class: 'linkish', fk: `comp:${k}`, title: `Show the screens that use ${name}`, onclick: () => traceFrom({ kind: 'component', key: k }) }, name) : name,
          h('span', { class: `mark ${!c ? 'issue' : c.code ? 'ok' : 'draft'}` }, !c ? 'Not in the library' : c.code ? 'In code' : 'To build'));
      })), { long: true }) : null,
      !past && s.tokens?.length ? section(f, 'tokens', 'Tokens', s.tokens.length, h('div', { class: 'chips' }, ...s.tokens.map((t) => h('button', { type: 'button', fk: `tok:${t}`, title: `${data.tokens.find((x) => x.name === t)?.value ?? 'Not in the token sheet'}. Show the screens that use it.`, onclick: () => traceFrom({ kind: 'token', key: t }) }, t))), { long: true }) : null,
      vlist ? section(f, 'versions', 'Versions', allVersions().filter((v) => !v.draft && v.screens.some((e) => e.key === s.key)).length || null, vlist, { long: true }) : null,
      !past && !why && !s.components?.length && !s.tokens?.length && !vlist ? h('p', { class: 'none' }, 'No design decision names this screen yet.') : null,
    ];

    // ---- the bars and the tools

    const status = past ? { kind: past.draft ? 'info' : 'ok', text: past.draft ? 'Draft' : past.name } : fresh ? { kind: 'info', text: fresh === 'new' ? 'New' : 'Changed' }
      : draft ? { kind: 'info', text: 'Draft' } : approved ? { kind: 'ok', text: 'Approved' } : { kind: 'plain', text: 'Not approved' };
    const pill = h('span', { class: `sv-pill ${status.kind}` }, status.text);
    const failPill = total && !past ? h('button', { type: 'button', class: 'sv-pill warn', fk: 'pill:fail', 'aria-label': `${plural(total, 'check failure')} on this screen`, title: 'Show the failing checks',
      onclick: () => openTab('checks') }, ph ? [ic('warn'), String(total)] : `${total} failing`) : null;
    const url = screenUrl(s.key, f.state, ui.version || null);
    const latest = allVersions().find((v) => v.screens.some((e) => e.key === s.key));
    const versionsText = `Versions${latest ? ` · ${latest.name}` : ''}`;
    const showVersions = () => { opener(); if (ph) f.size = 'full'; showIn('why', 'versions', '[data-sec="versions"] > summary'); };
    // The menu: what is used less. Each choice closes it.
    const item = (name, text, fn, pressed = null) => h('button', { type: 'button', class: 'sv-item', fk: `m:${name}`, 'aria-pressed': pressed === null ? null : String(Boolean(pressed)),
      onclick: () => { f.open.tools = false; fn(); } }, text);
    const menu = h('details', { class: 'sv-more', open: Boolean(f.open.tools) },
      h('summary', { class: 'sv-icon', fk: 'sec:tools', 'aria-label': 'More: versions, open in a new tab, captures', title: 'More' }, ic('more')),
      h('div', { class: 'sv-menu-back', onclick: () => { f.open.tools = false; drawFocus(); } }),
      h('div', { class: 'sv-menu' },
        (ph || small) && vlist ? item('versions', versionsText, showVersions) : null,
        ph ? item('why', 'Why it looks like this', () => openTab('why')) : null,
        (ph || small) && url ? h('a', { class: 'sv-item', fk: 'm:tab', href: url, target: '_blank', rel: 'noopener' }, 'Open in a new tab') : null,
        item('built', 'Built screen', () => { f.built = !f.built; drawFocus(); }, f.built),
        SNAP ? null : item('play', 'Try the links', () => { Object.assign(f, { play: !f.play, commenting: false, inspecting: false, pick: null, trail: [] }); if (f.tab === 'inspect') f.tab = ''; drawFocus(); }, f.play),
        names.length > 1 && !ph ? item('sizes', 'All viewports', () => { f.sizes = !f.sizes; drawFocus(); }, f.sizes) : null,
        SNAP || !versions.length ? null : h('label', {}, 'Compare with', sel('compare', ['', ...versions.map((v) => v[0])], f.compare, (v) => { f.compare = v; f.open.tools = false; drawFocus(); }, Object.fromEntries([['', 'No other version'], ...versions])))));
    menu.firstChild.addEventListener('click', () => { f.open.tools = !menu.open; });
    const backBtn = h('button', { type: 'button', class: 'sv-icon', fk: 'close', onclick: closeFocus, 'aria-label': 'Back to the board', title: 'Back to the board' }, ic('back'));
    const trailBtn = back ? h('button', { type: 'button', class: 'btn', fk: 'trail', 'aria-label': `Back to ${backTitle}`, onclick: () => { focusState = { ...focusState, key: back.key, state: back.state, scroll: 0, trail: f.trail.slice(0, -1) }; drawFocus(); syncHash(); } }, `← ${backTitle}`) : null;
    const modeNow = f.inspecting ? 'inspect' : f.commenting || (sheetOpen && tab === 'comments') ? 'comment' : 'view';
    const sub = L.subLine({ area: s.area, flow: s.flow, at: near.at, total: near.list.length, queue: near.kind === 'queue', touch: true, failing: total, open: openThreads.length,
      mode: !sheetOpen ? 'view' : tab === 'inspect' ? 'inspect' : tab === 'comments' ? (f.commenting ? 'comment' : 'comments') : tab });
    const slash = () => h('span', { 'aria-hidden': 'true' }, '/');
    // A side of a wide window closes and opens from the top bar. A closed dock leaves its mode.
    const railBtn = (name, what) => h('button', { type: 'button', class: 'sv-icon', fk: `rail:${name}`, 'aria-expanded': String(!rails[name]),
      'aria-label': `${rails[name] ? 'Show' : 'Hide'} ${what}`, title: `${rails[name] ? 'Show' : 'Hide'} ${what}`,
      onclick: () => {
        setRail(name, !rails[name]);
        if (name === 'dock' && rails.dock) Object.assign(f, { commenting: false, inspecting: false, pick: null, tab: f.tab === 'inspect' ? '' : f.tab });
        drawFocus();
      } }, ic(name === 'list' ? 'side-l' : 'side-r'));
    const stepBtn = (by) => {
      const to = by < 0 ? near.prev : near.next;
      return h('button', { type: 'button', class: 'sv-step', fk: `step:${by}`, disabled: !to, 'aria-label': to ? `${by < 0 ? 'Previous' : 'Next'} screen: ${titleOf(to)}` : `No ${by < 0 ? 'previous' : 'next'} screen`, onclick: () => step(by) }, ic(by < 0 ? 'back' : 'fwd'));
    };
    const soloBtn = SNAP ? null : h('button', { type: 'button', class: 'sv-icon', fk: 'solo', 'aria-label': 'Try it at full size', title: 'Try it at full size', onclick: () => enterSolo() }, ic('full'));
    // A list of one screen says nothing: there is none.
    const walks = near.list.length > 1;
    const top = ph
      ? h('header', { class: 'sv-top' }, backBtn, h('div', { class: 'title' }, h('h2', { tabindex: '-1', title: titleOf(s) }, titleOf(s)), h('div', { class: 'sub' }, sub)), trailBtn,
        sheetOpen ? h('button', { type: 'button', class: 'sv-done', fk: 'sheet:done', onclick: leaveMode }, 'Done') : [failPill, soloBtn, menu])
      // With little width there is no list of screens: two arrows walk them, and the menu holds the rest.
      : small ? h('header', { class: 'sv-top' }, h('div', { class: 'sv-lead' }, backBtn, h('div', { class: 'title' }, h('h2', { tabindex: '-1', title: titleOf(s) }, titleOf(s)), h('div', { class: 'sub' }, sub)), trailBtn, failPill),
        h('div', { class: 'sv-acts' }, stepBtn(-1), stepBtn(1), soloBtn, menu, fold ? null : railBtn('dock', 'the inspector')))
      : h('header', { class: 'sv-top' }, h('div', { class: 'sv-lead' }, backBtn, walks ? railBtn('list', 'the list of screens') : null,
        h('div', { class: 'sv-crumbs' }, near.kind === 'queue' ? [h('span', {}, 'Review queue'), slash()] : null, s.area ? [h('span', {}, cap(s.area)), slash()] : null, s.flow ? [h('span', {}, `${cap(s.flow)} flow`), slash()] : null,
          h('h2', { tabindex: '-1', title: metaOf(s) }, titleOf(s)), pill, failPill),
        trailBtn),
        h('div', { class: 'sv-acts' },
          vlist ? h('button', { type: 'button', class: 'sv-btn', fk: 'versions', onclick: showVersions }, versionsText) : null,
          url ? h('a', { class: 'sv-icon', fk: 'newtab', href: url, target: '_blank', rel: 'noopener', 'aria-label': 'Open in a new tab', title: 'Open in a new tab' }, ic('out')) : null,
          soloBtn,
          menu,
          near.next ? h('button', { type: 'button', class: 'sv-next', fk: 'step:1', title: `${titleOf(near.next)} (→ or ])`, onclick: () => step(1) }, `Next: ${titleOf(near.next)}`) : null,
          railBtn('dock', 'the inspector')));
    // A chip shows its value; the native list of its select opens over it.
    const chip = (name, text, values, value, on, labels, label, dot = null) => h('label', { class: 'sv-chip', title: label }, dot, h('span', {}, text), ic('down'), sel(name, values, value, on, labels, label));
    const modes = inspect?.modes() || [];
    const themeNow = inspect?.mode() || '';
    const chips = [
      chip('viewport', `${cap(f.viewport)} ${size.width}`, names, f.viewport, setViewport, Object.fromEntries(names.map((n) => [n, `${cap(n)} ${vp(n).width}×${vp(n).height}`])), 'Viewport'),
      chip('state', cap(f.state), data.states, f.state, setFState, Object.fromEntries(data.states.map((n) => [n, `${cap(n)} state`])), 'State'),
      modes.length ? chip('theme', themeNow ? cap(themeNow) : 'System', modes, themeNow, (v) => { inspect.setMode(v); drawFocus(); }, Object.fromEntries(modes.map((n) => [n, n ? `${cap(n)} theme` : 'System theme'])), 'Theme',
        h('span', { class: `sv-dot${/dark|night/i.test(themeNow) ? ' dark' : themeNow ? ' light' : ''}`, 'aria-hidden': 'true' })) : null];
    const modeBtn = (m, text, n = 0) => h('button', { type: 'button', fk: `mode:${m}`, 'aria-pressed': String(modeNow === m), onclick: () => setMode(modeNow === m ? 'view' : m) },
      text, n ? [h('span', { class: 'sv-badge', 'aria-hidden': 'true' }, String(n)), h('span', { class: 'sr' }, `, ${plural(n, 'open comment')}`)] : null);
    const modeSeg = h('div', { class: 'sv-seg', role: 'group', 'aria-label': 'Mode' }, modeBtn('view', 'View'), past ? null : modeBtn('comment', 'Comment', openThreads.length), inspect ? modeBtn('inspect', 'Inspect') : null);
    const zoomBox = h('div', { class: 'sv-zoom', role: 'group', 'aria-label': 'Zoom of the screen' },
      h('button', { type: 'button', fk: 'z:out', 'aria-label': 'Zoom out', onclick: () => zoomTo2(scaleNow * 0.8) }, '−'),
      h('button', { type: 'button', fk: 'z:fit', 'aria-label': f.zoom === 'fit' ? 'Zoom. Fit the whole screen in the window' : 'Zoom. Show the screen at its size, fitted to the width', title: f.zoom === 'fit' ? 'Fit the whole screen in the window' : 'Show the screen at its size, fitted to the width',
        onclick: () => zoomTo2(f.zoom === 'fit' ? 'whole' : 'fit') }, h('output', {}, `${Math.round(scaleNow * 100)}%`)),
      h('button', { type: 'button', fk: 'z:in', 'aria-label': 'Zoom in', onclick: () => zoomTo2(scaleNow * 1.25) }, '+'));
    // The screens of the flow, the area or the queue, with one dot for what waits on each.
    const dotOf = (x) => (failTotal(x) ? ['bad', L.failText(failTotal(x))] : unseenOf(x) ? ['new', unseenOf(x) === 'new' ? 'New' : 'Changed'] : x.openComments ? ['note', plural(x.openComments, 'open comment')] : null);
    const listPane = ph || small || !walks ? null : h('nav', { class: 'sv-list', 'aria-label': near.kind === 'queue' ? 'Screens of the review queue' : `Screens of ${near.name}` },
      h('div', { class: 'sv-list-head' }, `${near.name} · ${plural(near.list.length, near.kind === 'flow' ? 'step' : 'screen')}`),
      ...near.list.map((x, i) => {
        const d = x.key === s.key && !past ? (total ? ['bad', L.failText(total)] : null) : dotOf(x);
        return h('button', { type: 'button', fk: `go:${x.key}`, 'aria-current': x.key === s.key ? 'page' : null, onclick: () => goScreen(x.key) },
          h('span', { class: 'n' }, String(i + 1)), h('span', { class: 't' }, titleOf(x)), d ? h('span', { class: `dot ${d[0]}`, role: 'img', 'aria-label': d[1], title: d[1] }) : null);
      }));

    // ---- the dock: beside the stage in a wide window, a sheet from the bottom on a phone

    const tabBtn = (t, text) => h('button', { type: 'button', fk: `tab:${t}`, 'aria-pressed': String(tab === t), onclick: () => setTab(t) }, text);
    const tabs = ph ? null : h('div', { class: 'sv-tabs', role: 'group', 'aria-label': 'About this screen' },
      inspect ? tabBtn('inspect', 'Inspect') : null, tabBtn('comments', [openThreads.length ? `Comments · ${openThreads.length}` : 'Comments', tab === 'comments' ? null : newDot(unreadOf(s))]), tabBtn('checks', total && !past ? `Checks · ${total}` : 'Checks'), tabBtn('why', 'Why'));
    // The handle of the sheet: a tap makes it larger or smaller, a drag up or down moves it one size, and a drag down from the smallest closes it.
    const SIZES = ['peek', 'half', 'full'];
    let grabY = null;
    let dragged = false;
    const resize = (by) => { const i = SIZES.indexOf(f.size) + by; if (i < 0) { leaveMode(); return; } f.size = SIZES[Math.min(SIZES.length - 1, i)]; drawFocus(); };
    const grab = ph ? h('button', { type: 'button', class: 'sv-grab', fk: 'sheet:grab', 'aria-label': f.size === 'full' ? 'Make the sheet smaller' : 'Make the sheet larger', 'aria-expanded': String(f.size === 'full'),
      onpointerdown: (e) => { grabY = e.clientY; dragged = false; e.currentTarget.setPointerCapture?.(e.pointerId); },
      onpointerup: (e) => { const dy = grabY === null ? 0 : e.clientY - grabY; grabY = null; if (Math.abs(dy) > 24) { dragged = true; resize(dy < 0 ? 1 : -1); } },
      onpointercancel: () => { grabY = null; },
      onclick: () => { if (dragged) { dragged = false; return; } f.size = f.size === 'half' ? 'full' : 'half'; drawFocus(); } }, h('span')) : null;
    const dock = !ph || sheetOpen ? h('aside', { class: `sv-dock${ph ? ` size-${f.size}` : ''}`, tabindex: '-1', 'aria-label': { inspect: 'Inspect', comments: 'Comments', checks: 'Checks', why: 'Why it looks like this' }[tab] },
      grab, tabs,
      h('div', { class: 'sv-body', 'data-tab': tab }, tab === 'comments' ? commentsBody : tab === 'checks' ? checksBody : tab === 'why' ? whyBody : null),
      ph && tab === 'comments' && composer ? h('div', { class: 'sv-compose' }, composer) : null) : null;

    // ---- put the sheet together

    const sheet = kept && $('#focus .sheet');
    const cls = f.solo ? 'sheet solo' : `sheet ${ph ? 'narrow' : `wide${small ? ' mid' : ''}${rails.list || !walks ? ' list-off' : ''}${dockOff ? ' dock-off' : ''}`}${panes.length > 1 ? ' multi' : ''}${swiping(f) ? ' swiping' : ''}`;
    // A phone: the top bar, the chips, the screen, then the sheet or the bottom bar. A wide window: the top bar, the list, the stage with its toolbar, the dock.
    // Between the two: the top bar, the chips, then the stage beside the dock.
    const before = f.solo ? [] : ph ? [top, sheetOpen ? null : h('div', { class: 'sv-chips' }, chips, pill), sheetOpen ? null : cmpBar] : small ? [top, h('div', { class: 'sv-chips' }, chips, pill, zoomBox), cmpBar] : [top, listPane, cmpBar];
    const after = f.solo ? [h('button', { type: 'button', class: 'solo-leave', 'aria-label': 'Leave the full size', title: 'Leave the full size', onclick: leaveSolo }, '×')] : ph ? [dock, sheetOpen ? null : h('footer', { class: 'sv-bottom' }, stepBtn(-1), modeSeg, stepBtn(1))]
      : [h('div', { class: 'sv-float', role: 'toolbar', 'aria-label': 'View' }, modeSeg, small ? null : [chips, zoomBox]), dock];
    if (sheet) {
      sheet.className = cls;
      for (const c of [...sheet.children]) if (c !== view) c.remove();
      view.before(...before.filter(Boolean));
      view.after(...after.filter(Boolean));
    } else root.replaceChildren(h('div', { class: cls }, ...before.filter(Boolean), view, ...after.filter(Boolean)));
    root.dataset.mode = modeNow;

    // ---- sizes, marks, scrolls and focus, now that the sheet has its layout

    // An artboard is as tall as its page, and the stage scrolls.
    const bound = f.solo ? window.innerHeight : 0;
    const scale = focusScale(f);
    focusDrawn.scale = scale;
    for (const p of panes) {
      const wasBound = p.bound;
      p.scale = scale;
      p.bound = bound;
      if (p === live && kept && (bound || wasBound)) hug(p); else sizeShot(p);
    }
    $('#focus .sv-zoom output')?.replaceChildren(`${Math.round(scale * 100)}%`);
    placeSwipe();
    drawMarks();
    drawDiffs();
    if (scrolls) {
      const side = $('#focus .sv-body');
      if (side && scrolls.tab === tab) side.scrollTop = scrolls.side;
      // Another scale keeps the same part of the screen at the top.
      const grown = scrolls.scale ? scale / scrolls.scale : 1;
      view.scrollLeft = scrolls.viewX * grown;
      view.scrollTop = scrolls.viewY * grown;
    }
    if (fkWas) {
      const next = fkWas === '@' ? null : $(`#focus [data-fk="${CSS.escape(fkWas)}"]`);
      const to = next && !next.disabled ? next : $('#focus h2');
      to?.focus({ preventScroll: true });
      if (next && caret && next.setSelectionRange) { try { next.setSelectionRange(caret[0], caret[1]); } catch { /* not a text field */ } }
    }
    held();
  }
  /** On a phone, keep the selected element in the part of the stage that the sheet and the keyboard leave. */
  function keepPickInView() {
    if (!phone() || !focusState?.pick) return;
    const box = $('#focus .el-box.held:not([hidden])');
    const sc = focusScroller();
    if (!box || !sc) return;
    const r = box.getBoundingClientRect();
    const room = sc.getBoundingClientRect();
    const top = room.top + 8;
    const bottom = room.bottom - 8;
    if (r.top >= top && r.bottom <= bottom) return;
    sc.scrollTop += r.top - Math.max(top, (top + bottom - Math.min(r.height, bottom - top)) / 2);
  }
  /** Close the screen view, and show on the board the screens that use a token or a component. */
  function traceFrom(t) {
    closeFocus();
    ui.trace = null;
    traceTo(t);
  }
  /**
   * Why a screen looks as it does: the design decisions of its workflows, and the rules of the
   * visual contract for its slices. A decision names its workflow, not its screens, so a screen
   * shows every design decision of its workflows.
   */
  function whyView(s) {
    const decisions = data.decisions.filter((d) => (s.workflows || []).includes(d.workflow));
    const rules = [...new Set(data.cards.filter((c) => c.screens.some((x) => x.key === s.key)).flatMap((c) => c.rules || []))];
    if (!decisions.length && !rules.length) return null;
    const many = new Set(decisions.map((d) => d.workflow)).size > 1;
    return [...decisions.map((d) => h('div', { class: 'why' }, h('b', {}, d.question || d.id), h('p', {}, d.answer ?? ''), many ? h('small', {}, d.workflow) : null)),
      rules.length ? [h('h4', {}, 'Rules of the visual contract'), h('ul', { class: 'rules' }, ...rules.map((r) => h('li', {}, r)))] : null];
  }
  /** The check failures of one screen, one entry for each cause, with its viewports and states. The server groups them. */
  const groupsOf = (s) => (Array.isArray(s.failureGroups) ? s.failureGroups : []);
  /** One audit finding. In the panel, it also names its screen, which opens the screen. */
  function findingView(x, inPanel = false, row = null, selected = false) {
    const s = x.screen ? data.screens.find((q) => q.key === x.screen) : null;
    const where = [
      inPanel && s ? h('button', { type: 'button', class: 'linkish', onclick: () => openScreen(s.key, { state: x.state }) }, `${titleOf(s)}, ${x.state} state`) : null,
      x.file ? h('code', {}, `${x.file}${x.line ? `:${x.line}` : ''}`) : null,
    ].filter(Boolean);
    return h('div', { class: `check audit${selected ? ' sel' : ''}`, 'data-row': row, tabindex: row ? '-1' : null },
      h('b', {}, x.rule || DIMENSION_NAMES[x.dimension] || 'Finding'), h('span', { class: `sev ${x.severity}` }, x.severity),
      h('p', {}, x.message),
      x.fix ? h('small', {}, `Fix: ${x.fix}`) : null,
      where.length ? h('small', {}, ...where.flatMap((w, i) => (i ? [' · ', w] : [w]))) : null);
  }

  async function fetchAudit() {
    try {
      const r = await fetch(`${BASE}audit.json`, { cache: 'no-store' });
      audit = r.ok ? await r.json() : null;
    } catch { audit = null; }
  }
  /** While an audit runs, read its report again every 5 seconds. */
  function pollAudit() {
    clearTimeout(pollAudit.t);
    if (audit?.status !== 'running') return;
    pollAudit.t = setTimeout(async () => {
      await fetchAudit();
      if (audit?.status !== 'running') {
        say(audit?.status === 'done' ? 'The audit is done' : 'The audit failed');
        render();
        if (focusState && !typing()) drawFocus();
      }
      pollAudit();
    }, 5000);
  }
  async function runAudit() {
    audit = await send('audit', { workflow: ui.workflow || null });
    drawShell();
    pollAudit();
  }
  // ------------------------------------------------------------ seen screens

  // This browser keeps the fingerprint of each screen that the person saw. A screen whose fingerprint
  // differs carries the mark Changed until the person opens it in the screen view; a screen with no
  // fingerprint carries New. On the first visit, the board takes every screen as seen. Each device
  // keeps its own fingerprints.
  let seen = null;
  const seenKey = () => `wf-canvas-seen:${data.repo || location.pathname}`;
  function saveSeen() {
    try { localStorage.setItem(seenKey(), JSON.stringify(seen)); } catch { /* the marks last for this visit */ }
  }
  function seenInit() {
    if (SNAP || seen) return;
    try { seen = JSON.parse(localStorage.getItem(seenKey()) || 'null'); } catch { seen = null; }
    if (!seen || typeof seen !== 'object' || Array.isArray(seen)) {
      seen = Object.fromEntries(data.screens.map((s) => [s.key, s.fingerprint]));
      saveSeen();
    }
    try { read = JSON.parse(localStorage.getItem(readKey()) || 'null'); } catch { read = null; }
    if (!read || typeof read !== 'object' || Array.isArray(read)) {
      read = Object.fromEntries(data.screens.map((s) => [s.key, L.newestComment(s.threads)]));
      saveRead();
    }
  }
  // Beside the fingerprints, the time of the newest comment that the person saw on each screen.
  let read = null;
  const readKey = () => `wf-canvas-read:${data.repo || location.pathname}`;
  function saveRead() {
    try { localStorage.setItem(readKey(), JSON.stringify(read)); } catch { /* the marks last for this visit */ }
  }
  /** The comments of a screen that came after the last visit to its comments, from somebody else. */
  const unreadOf = (s) => (read ? L.unreadComments(s.threads, read[s.key], author.now || authorName()) : []);
  /** The comments of a screen show: they are read. */
  function markRead(key) {
    const s = read && data?.screens.find((x) => x.key === key);
    const at = s ? L.newestComment(s.threads) : '';
    if (!at || at <= String(read[key] || '')) return;
    read[key] = at;
    saveRead();
    render();
  }
  /** 'new', 'changed', or null when the person saw the screen as it is now. */
  function unseenOf(s) {
    if (!seen || !s.fingerprint || !s.exists) return null;
    const f = seen[s.key];
    return f === undefined ? 'new' : f === s.fingerprint ? null : 'changed';
  }
  const unseen = () => data.screens.filter((s) => unseenOf(s));
  function markSeen(...keys) {
    if (!data) return;
    let changed = false;
    for (const key of keys) {
      const s = data.screens.find((x) => x.key === key);
      if (!seen || !s?.fingerprint || seen[key] === s.fingerprint) continue;
      seen[key] = s.fingerprint;
      changed = true;
    }
    if (!changed) return;
    saveSeen();
    render();
  }

  // ------------------------------------------------------------ the shell

  const VIEW_TITLES = { screens: 'Screens', library: 'Library', tokens: 'Tokens', review: 'Review', sketches: 'Sketches', references: 'References' };
  /** The screens that the workflow and the area of the filters leave. */
  const inScope = (s) => (!ui.workflow || (s.workflows || []).includes(ui.workflow)) && (!ui.area || s.area === ui.area);
  /** The screens that wait for a look, as they are now, in the order of the board. */
  function liveQueue() {
    if (!data) return [];
    if (!M) measure();
    const list = data.screens.filter((s) => !ui.workflow || (s.workflows || []).includes(ui.workflow));
    const by = new Map(list.map((s) => [s.key, s]));
    const had = new Set();
    const order = autoLayout(list).places.map((p) => p.key).filter((k) => !had.has(k) && had.add(k));
    return L.reviewQueue(order.map((k) => factsOf(by.get(k))));
  }
  /**
   * The queue of a review, for the screen view: the keys of the screens to walk. During a review it
   * is the queue as it was at the start, so a screen that the person opened stays in the walk.
   */
  const reviewQueue = () => (ui.review ? ui.review.filter((k) => data.screens.some((s) => s.key === k)) : liveQueue());
  /** Start a review at one screen of the queue: the screen view walks the queue from there. */
  function startReview(key) {
    ui.review = liveQueue();
    if (!ui.review.includes(key)) ui.review.unshift(key);
    openScreen(key);
  }
  /** The other repos of the design server, for the switch: `[{ name, surface }]`. A snapshot knows none. */
  const otherRepos = () => (SNAP || !Array.isArray(data?.repos) ? [] : data.repos.filter((r) => r && typeof r.name === 'string' && r.name !== data.repo));
  const repoWord = (r) => (r.surface ? r.name : `${r.name} (no design yet)`);
  // In the list of a phone, a value with this start names a repo: a workflow slug has no colon.
  const REPO_VALUE = 'repo:';
  /** Go to the canvas of another repo of the server. */
  function openRepo(name) {
    if (!name || name === data.repo || !otherRepos().some((r) => r.name === name)) return;
    location.assign(`/r/${encodeURIComponent(name)}/`);
  }
  /** The link of the view that shows, at the address that a phone reaches the server at, or '' when it listens on this computer only. */
  function phoneLink() {
    if (SNAP || !data?.phone) return '';
    const search = ui.workflow ? `?workflow=${encodeURIComponent(ui.workflow)}` : '';
    return `${String(data.phone).replace(/\/$/, '')}${location.pathname}${search}${location.hash}`;
  }
  /** The control of the navigation that shows the link for a phone. A server that no phone can reach shows nothing. */
  function drawPhoneLink() {
    if (!data) return;
    const link = phoneLink();
    $('#phone-link').hidden = !link;
    if ($('#phone-url').value !== link) $('#phone-url').value = link;
  }
  /** Copy the link for a phone. A page of a plain http address has no clipboard: then the field is selected, and the browser copies it. */
  async function copyPhoneLink() {
    drawPhoneLink();
    const field = $('#phone-url');
    if (!field.value) return;
    let done = false;
    try { await navigator.clipboard.writeText(field.value); done = true; } catch { /* no clipboard here */ }
    if (!done) {
      field.focus();
      field.select();
      try { done = document.execCommand('copy'); } catch { done = false; }
    }
    say(done ? 'Link copied' : 'Not copied: select the link and copy it');
  }
  /** What waits for the person, in words: `2 questions, 1 approval and 3 screens wait for you`. */
  const waitWords = (screens, asks, approvals = approvalsReady().length) => { const all = [asks ? plural(asks, 'question') : null, approvals ? plural(approvals, 'approval') : null, screens ? plural(screens, 'screen') : null].filter(Boolean); return `${all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0]} wait${screens + asks + approvals === 1 ? 's' : ''} for you`; };
  /** True when a question, an approval or a screen waits for the person. */
  const anyWaits = (queue, asks) => queue.length + asks.length + approvalsReady().length > 0;
  // ---- the approval

  // The runs of the approvals, by workflow, and when a screen of each workflow changed last in this window.
  let approvals = {};
  const movedAt = new Map();
  const SETTLE_MS = 3000;
  /** The workflows of the board whose screens the canvas can approve now, in the scope of the navigation. */
  const approvalsReady = () => (SNAP ? [] : (data?.approvable || []).filter((a) => a.ready && approvals[a.workflow]?.status !== 'running' && (!ui.workflow || a.workflow === ui.workflow)));
  /** Keep when the pages of each workflow changed: an approval waits until the person could see the change. */
  function noteMoves(old) {
    if (!old || SNAP) return;
    const was = new Map(old.screens.map((s) => [s.key, s.fingerprint]));
    const sheets = old.sheets?.fingerprint !== data.sheets?.fingerprint;
    for (const a of data.approvable || []) {
      if (!sheets && !a.screens.some((k) => was.get(k) !== data.screens.find((s) => s.key === k)?.fingerprint)) continue;
      movedAt.set(a.workflow, Date.now());
      setTimeout(redrawApprovals, SETTLE_MS + 50);
    }
  }
  function redrawApprovals() {
    if (!data) return;
    render();
    if (focusState && !typing()) drawFocus();
  }
  async function fetchApprovals() {
    try { const r = await fetch(`${BASE}approvals.json`, { cache: 'no-store' }); if (r.ok) approvals = await r.json(); } catch { /* the next read brings them */ }
  }
  /** While an approval is recorded, read how it goes each second. */
  function pollApprovals() {
    clearTimeout(pollApprovals.t);
    const before = Object.entries(approvals).filter(([, r]) => r.status === 'running').map(([w]) => w);
    if (!before.length) return;
    pollApprovals.t = setTimeout(async () => {
      await fetchApprovals();
      const ended = before.filter((w) => approvals[w]?.status !== 'running');
      if (ended.length) {
        for (const w of ended) say(approvals[w]?.status === 'done' ? `Approved ${w} as ${approvals[w].version}` : `The approval of ${w} failed`);
        await load({ ifChanged: true });
        redrawApprovals();
      }
      pollApprovals();
    }, 1000);
  }
  /** Approve the screens of a workflow as this window shows them. The server refuses what changed since. */
  async function approve(a) {
    const seenNow = Object.fromEntries(a.screens.map((k) => [k, data.screens.find((s) => s.key === k)?.fingerprint]));
    const r = await send('approve', { workflow: a.workflow, screens: a.screens, seen: { screens: seenNow, sheets: data.sheets?.fingerprint } });
    approvals = { ...approvals, [a.workflow]: r.run };
    pollApprovals();
  }
  /** The checks of the screens of an approval, in one sentence. */
  function checkWords(a) {
    const openOn = (x) => { const c = x.screens.reduce((sum, k) => sum + (data.screens.find((s) => s.key === k)?.openComments || 0), 0); return c ? ` ${plural(c, 'comment')} ${c === 1 ? 'is' : 'are'} still open.` : ''; };
    if (a.check === 'none') return `No check has run on these screens.${openOn(a)}`;
    const n = a.screens.reduce((sum, k) => sum + failTotal(data.screens.find((s) => s.key === k) || {}), 0);
    return `${n ? `${L.failText(n)}. You can approve with ${n === 1 ? 'it' : 'them'}.` : 'Every check passes.'}${a.check === 'old' ? ' A screen changed after the last check.' : ''}${openOn(a)}`;
  }
  /** The approval of one workflow: the button, what it covers, why it is off, how it goes, and what comes next. */
  function approveBox(workflows) {
    if (SNAP || !data.writable) return null;
    const list = (data.approvable || []).filter((a) => (workflows || []).includes(a.workflow));
    const ended = (workflows || []).filter((w) => approvals[w]?.status === 'done' && !list.some((a) => a.workflow === w));
    if (!list.length && !ended.length) return null;
    return h('div', { class: 'approve' }, ...list.map((a) => {
      const key = `approve:${a.workflow}`;
      const run = approvals[a.workflow];
      const going = run?.status === 'running' || busy.has(key);
      const moved = Date.now() - (movedAt.get(a.workflow) || 0) < SETTLE_MS;
      const why = a.why || (moved ? 'A screen changed a moment ago. Look at it first.' : null);
      const names = a.screens.map((k) => titleOf(data.screens.find((s) => s.key === k) || { key: k }));
      return h('div', { class: 'approve-one' },
        h('p', { class: 'sub' }, a.workflow),
        h('p', { class: 'names' }, names.join(', ')),
        h('p', {}, going ? 'The approval is being recorded: the commit, the version and the pictures.' : why || (a.resume ? 'The last approval stopped part way. Press again to finish it.' : checkWords(a))),
        h('button', { type: 'button', class: 'btn primary', fk: key, disabled: going || Boolean(why), onclick: (e) => {
          // A press of the person, and no script of a design page that reaches this window.
          if (e.isTrusted) act(key, () => approve(a), redrawApprovals);
        } }, going ? 'Approving…' : a.resume ? 'Finish the approval' : `Approve ${plural(a.screens.length, 'screen')}`),
        !going && run?.status === 'failed' && !fails.has(key) ? h('p', { class: 'fail', role: 'alert' }, `Not approved: ${run.reason}`) : null,
        failLine(key, null, 'Not approved'));
    }), ...ended.map(nextLine));
  }
  /** After an approval on the canvas: the chat does not hear of it, so the person gives it the next command. */
  const nextLine = (w) => h('p', { class: 'how' }, `Approved ${w} as ${approvals[w].version}. Go on in the chat: `, h('code', {}, approvals[w].next), ' ',
    h('button', { type: 'button', class: 'linkish', fk: `next:${w}`, onclick: (e) => copyCommand(e.currentTarget.parentElement, approvals[w].next) }, 'Copy'));
  // An approval of today still shows its next command in Review.
  const freshRun = (r) => r?.status === 'done' && Date.now() - Date.parse(r.endedAt) < 12 * 3600 * 1000;
  function approvalCards() {
    const scope = (w) => !ui.workflow || w === ui.workflow;
    const names = [...new Set([...(data.approvable || []).map((a) => a.workflow), ...Object.keys(approvals).filter((w) => freshRun(approvals[w]) && data.workflows.includes(w))])].filter(scope);
    const box = approveBox(names);
    return box ? [h('section', { class: 'review-sec', 'aria-label': 'Approval' }, h('h3', {}, 'Approve the design'), box)] : [];
  }
  /** The questions that the workflows saved, with the command that resumes each one. */
  function askCards() {
    const asks = asksNow();
    if (!asks.length) return null;
    return h('section', { class: 'asks', 'aria-label': 'Questions for you' }, ...asks.map((a) => h('article', { class: 'ask' },
      h('p', { class: 'sub' }, [a.workflow, a.slice, a.at ? L.agoText(a.at) : null].filter(Boolean).join(' · ')),
      h('h3', {}, a.question),
      a.options?.length ? h('ul', {}, ...a.options.map((o) => h('li', {}, o, o === a.recommended ? h('span', { class: 'pill' }, 'Recommended') : null))) : a.recommended ? h('p', {}, `Recommended: ${a.recommended}`) : null,
      h('p', { class: 'how' }, 'Answer it in the chat: ', h('code', {}, a.command), ' ', h('button', { type: 'button', class: 'linkish', fk: `ask:${a.workflow}:${a.key}`, onclick: (e) => copyCommand(e.currentTarget.parentElement, a.command) }, 'Copy')))),
    h('p', { class: 'sub' }, 'These are the questions that a workflow saved. A question asked only in the chat does not show here.'));
  }
  /** Copy a command for the chat. A page of a plain http address has no clipboard: then the command is selected. */
  async function copyCommand(box, text) {
    try { await navigator.clipboard.writeText(text); say('Command copied'); } catch { getSelection().selectAllChildren($('code', box)); say('Select and copy the command'); }
  }
  /** The shell around the views: the names, the counts and the marks of the navigation, the chips, and the time of the last check. */
  function drawShell() {
    const name = viewName();
    document.body.dataset.view = name;
    for (const x of $$('#side [data-view], #tabs [data-view], #group [data-view]')) {
      const on = x.dataset.view === ui.view || (x.dataset.view === 'screens' && name === 'screens');
      if (x.tagName === 'A') { if (on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); } else { x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); }
    }
    const repo = data.repo || 'Design canvas';
    // With several repos on the server, the name of the repo is a switch. One repo has no switch.
    const others = otherRepos();
    $('#repo').textContent = repo;
    $('#repo').hidden = others.length > 0;
    $('#repo-pick').hidden = !others.length;
    fill($('#repo-select'), [[data.repo || '', repo], ...others.map((r) => [r.name, repoWord(r)])], data.repo || '');
    for (const o of $$('#repo-select option')) o.disabled = others.some((r) => r.name === o.value && !r.surface);
    $('#repo-m').textContent = others.length ? `${repo} ▾` : repo;
    $('#logo').textContent = repo[0].toUpperCase();
    // A repo with one workflow names it; a repo with several has a switch.
    const many = data.workflows.length > 1;
    $('#wf-pick').hidden = !many;
    // On a phone one list under the name holds the workflows and the other repos.
    $('#wf-pick-m').hidden = !many && !others.length;
    $('#switch-m-name').textContent = others.length ? 'Workflow or repo' : 'Workflow';
    const pickM = $('#workflow-m');
    const reposSig = JSON.stringify(others);
    if (pickM.dataset.repos !== reposSig || Boolean($('optgroup', pickM)) !== Boolean(others.length)) {
      pickM.dataset.repos = reposSig;
      const old = $('optgroup', pickM);
      if (old) pickM.removeChild(old);
      if (others.length) pickM.append(h('optgroup', { label: 'Other repos' }, ...others.map((r) => h('option', { value: `${REPO_VALUE}${r.name}`, disabled: !r.surface }, repoWord(r)))));
      pickM.value = ui.workflow;
    }
    drawPhoneLink();
    $('#wf-name').hidden = many;
    $('#wf-name').textContent = data.workflows[0] || 'No workflow yet';
    // On a phone the name is the switch: the line under it names the workflow that shows.
    $('#sub-m').textContent = [many ? `${ui.workflow || 'All workflows'} ▾` : data.workflows[0], plural(data.screens.length, 'screen')].filter(Boolean).join(' · ');
    $('#view-title').textContent = VIEW_TITLES[name] || 'Screens';
    const queue = liveQueue();
    const asks = asksNow();
    const counts = { screens: data.screens.length, library: data.components.length, tokens: data.tokens.length, review: queue.length + asks.length + approvalsReady().length, sketches: data.explore.length, references: data.references.length };
    for (const el of $$('[data-count]')) {
      const n = counts[el.dataset.count];
      el.textContent = String(n);
      if (el.classList.contains('badge')) el.hidden = !n;
    }
    for (const a of $$('#side [data-view="review"], #tabs [data-view="review"]')) a.setAttribute('aria-label', anyWaits(queue, asks) ? `Review: ${waitWords(queue.length, asks.length)}` : 'Review');
    $('#before-nav').hidden = !(data.explore.length || data.references.length);
    $('#opts').classList.toggle('set', Boolean(ui.state !== 'default' || ui.version || ui.area));
    // The mode switch of the inspector sits before the options of the bar.
    const mode = $('#mode-pick');
    if (mode && mode.nextElementSibling !== $('#opts')) $('#opts').before(mode);
    drawChips();
    drawChecked();
  }
  const CHIP_WORDS = { '': 'All', fresh: 'Changed', failing: 'Failing', open: 'Comments', waiting: 'Not approved' };
  /** The filter chips: one is on at a time, and each carries the count of its screens. */
  function drawChips() {
    const counts = L.filterCounts(boardScreens().filter(inScope).map(factsOf));
    const on = ['fresh', 'failing', 'open', 'waiting'].find((k) => ui[k]) || '';
    for (const b of $$('#chips [data-chip]')) {
      const k = b.dataset.chip;
      b.textContent = `${CHIP_WORDS[k]} ${counts[k || 'all']}`;
      b.setAttribute('aria-pressed', String(k === on));
    }
  }
  function setChip(k) {
    Object.assign(ui, { waiting: false, fresh: false, open: false, failing: false });
    if (k) ui[k] = true;
    drawChips();
    applyFilter();
  }
  /** Leave only the screens of one chip, on the board. */
  function showOnly(k) {
    Object.assign(ui, { waiting: false, fresh: false, open: false, failing: false, [k]: true });
    go('screens');
    if (!M.phone) { const cards = $$('#board > .card:not(.dim)'); if (cards.length) { fit(cards); if (ui.zoom < READABLE) { const { x0, y0 } = boundsOf(cards); readFrom(x0, y0 - LABEL_H); } } }
  }
  /** When the checks ran last. */
  function drawChecked() {
    const el = $('#checked');
    const at = data.checks?.at;
    el.textContent = at ? `Checked ${L.agoText(at)}` : 'No check yet';
    if (at) el.title = new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); else el.removeAttribute('title');
  }
  /** Under the search box: the components and the tokens that the words match, as links to the library and the token table. */
  function drawHits() {
    const box = $('#hits');
    const q = ui.q.trim().toLowerCase();
    const has = (v) => String(v || '').toLowerCase().includes(q);
    const comps = q.length > 1 ? data.components.filter((c) => has(c.key) || has(c.title)).slice(0, 4) : [];
    const toks = q.length > 1 ? data.tokens.filter((t) => has(t.name)).slice(0, 4) : [];
    const done = () => { ui.q = ''; $('#q').value = ''; applyFilter(); };
    box.hidden = !(comps.length || toks.length);
    box.replaceChildren(
      ...(comps.length ? [h('h3', {}, 'Components'), ...comps.map((c) => h('a', { href: `#component=${encodeURIComponent(c.key)}`, onclick: () => setTimeout(done, 0) }, c.title || c.key))] : []),
      ...(toks.length ? [h('h3', {}, 'Tokens'), ...toks.map((t) => h('a', { href: `#token=${encodeURIComponent(t.name)}`, onclick: () => setTimeout(done, 0) }, t.name))] : []));
  }
  /**
   * The picture of a row: the approval picture of the screen, else the newest capture of the built
   * screen, with its time. Null when there is none, and the row shows a plain placeholder: a row loads no page.
   */
  function rowPicture(s, past = null) {
    if (SNAP || past) return null;
    if (s.picture) return { src: s.picture, title: null };
    const c = (s.captures || [])[0];
    return c ? { src: c.url, title: `The built screen, slice ${c.slice}${c.at ? `, ${L.agoText(c.at)}` : ''}`, at: c.at } : null;
  }
  const rowThumb = (s, past = null, p = rowPicture(s, past)) => (p ? h('img', { class: 'thumb', src: `${BASE}${p.src}${p.at ? `?at=${Date.parse(p.at)}` : ''}`, alt: '', title: p.title, loading: 'lazy' })
    : h('span', { class: 'thumb ph', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
  /**
   * The board of a phone: a list. One section for each area, flow or slice, one row for each
   * screen with its picture, its title, its line and its one status. A row opens the screen view.
   * A card at the top says how many screens wait, and opens the review.
   */
  // The rows and the sections of the list stay between draws. A search then hides rows and
  // builds none: to build 500 rows again for each letter is what made the search slow.
  const listRows = new Map(); // section and key -> { words, el }
  const listParts = new Map(); // section -> { head, count, rows }
  /** Give `box` these children. Nothing moves when it has them in this order already. */
  function setChildren(box, els) {
    if (box.children.length === els.length && els.every((el, i) => box.children[i] === el)) return;
    box.replaceChildren(...els);
  }
  function drawList(list, shown) {
    const box = $('#list');
    const past = versionAt(ui.version);
    const stage = $('#stage');
    const top = stage.scrollTop;
    const fkWas = box.contains(document.activeElement) ? document.activeElement.dataset.fk : null;
    const byKey = new Map(list.map((s) => [s.key, s]));
    const labels = list.length ? autoLayout(list).labels : [];
    const queue = past ? [] : liveQueue();
    const facts = queue.map((k) => factsOf(data.screens.find((s) => s.key === k)));
    const asks = past ? [] : asksNow();
    const why = [[facts.filter((f) => f.fresh).length, 'changed'], [facts.filter((f) => f.failing).length, 'failing'], [facts.filter((f) => f.comments).length, 'with comments']]
      .filter(([n]) => n).map(([n, word]) => `${n} ${word}`).join(' · ');
    const used = new Set();
    /** A row is made again only when its words change. */
    const row = (id, s) => {
      const st = statusFor(s, past);
      const href = L.hashOf({ key: s.key, viewport: ui.viewport, state: ui.state });
      const title = detailText(s, past);
      const line = lineOf(s, st);
      const unread = past ? [] : unreadOf(s);
      const words = [href, title, unread.length, titleOf(s), line, st.kind, st.text, rowPicture(s, past)?.src ?? '', rowPicture(s, past)?.at ?? ''].join('\u0001');
      used.add(id);
      const kept = listRows.get(id);
      if (kept?.words === words) return kept.el;
      const el = h('a', { class: 'row', href, 'data-key': s.key, fk: `row:${s.key}`, title,
        onclick: (e) => { e.preventDefault(); openScreen(s.key); } },
      rowThumb(s, past), h('span', { class: 'row-text' }, h('b', {}, titleOf(s)), h('small', {}, line)), newDot(unread), pill(st));
      listRows.set(id, { words, el });
      return el;
    };
    const group = groupNow();
    const sections = labels.flatMap((l, i) => {
      const id = `${group}\u0001${i}\u0001${l.text}`;
      const keys = l.keys.filter((k) => byKey.has(k));
      if (!keys.length) return [];
      let part = listParts.get(id);
      if (!part) {
        part = { count: h('span'), rows: h('div', { class: 'rows' }) };
        part.head = h('div', { class: 'list-head' }, h('h2', {}, l.text), part.count);
        listParts.set(id, part);
      }
      used.add(id);
      const els = keys.map((k) => row(`${id}\u0001${k}`, byKey.get(k)));
      setChildren(part.rows, els);
      // A row that the search leaves out hides. The last row that shows has no line under it.
      let on = 0;
      let last = null;
      els.forEach((el, n) => {
        const hide = !shown.has(keys[n]);
        if (el.hidden !== hide) el.hidden = hide;
        if (!hide) { on += 1; last = el; }
      });
      if (part.last !== last) { part.last?.classList.remove('last'); last?.classList.add('last'); part.last = last; }
      const count = l.sub ?? plural(on, 'screen');
      if (part.count.textContent !== count) part.count.textContent = count;
      if (part.head.hidden !== !on) { part.head.hidden = !on; part.rows.hidden = !on; }
      return [part.head, part.rows];
    });
    // The card and the control at the top are made again only when their words change.
    const keep = (id, words, make) => {
      used.add(id);
      const was = listRows.get(id);
      if (was?.words === words) return was.el;
      const el = make();
      listRows.set(id, { words, el });
      return el;
    };
    setChildren(box, [
      queue.length || asks.length || (!past && approvalsReady().length) ? keep('@wait', `${queue.length} ${asks.length} ${approvalsReady().length} ${why}`, () => h('a', { class: 'waitcard', href: '#view=review', 'data-view': 'review', fk: 'review' },
        h('span', { class: 'wait-text' }, h('b', {}, waitWords(queue.length, asks.length)), why ? h('small', {}, why) : null),
        h('span', { class: 'wait-go' }, 'Review'))) : null,
      list.length ? keep('@group', group, () => h('div', { class: 'seg list-group', role: 'group', 'aria-label': 'Group the screens by' },
        ...GROUPS.map((g) => h('button', { type: 'button', fk: `group:${g}`, class: g === group ? 'on' : null, 'aria-pressed': String(g === group), onclick: () => setView(g) }, { grid: 'Areas', flow: 'Flows', slice: 'Slices' }[g])))) : null,
      ...sections,
      !list.length ? keep('@empty', '', () => h('div', { class: 'empty' }, h('b', {}, 'No screens yet'), 'The design stage draws the screens of this repo here. Start it in the chat with /wf design.')) : null,
      ...((data.explore.length || data.references.length) && !past ? [keep('@before', '', () => h('div', { class: 'list-head' }, h('h2', {}, 'Before the screens'))),
        keep('@before-rows', `${data.explore.length} ${data.references.length}`, () => h('div', { class: 'rows' },
          data.explore.length ? h('a', { class: 'row plain', href: '#view=sketches', 'data-view': 'sketches', fk: 'sketches' }, h('span', { class: 'row-text' }, h('b', {}, 'Sketches')), h('span', { class: 'n' }, String(data.explore.length))) : null,
          data.references.length ? h('a', { class: 'row plain', href: '#view=references', 'data-view': 'references', fk: 'references' }, h('span', { class: 'row-text' }, h('b', {}, 'References')), h('span', { class: 'n' }, String(data.references.length))) : null))] : [])].filter(Boolean));
    // What this draw did not use is of a screen or a section that left.
    for (const map of [listRows, listParts]) for (const id of map.keys()) if (!used.has(id)) map.delete(id);
    stage.scrollTop = top;
    if (fkWas && !box.contains(document.activeElement)) $(`[data-fk="${CSS.escape(fkWas)}"]`, box)?.focus({ preventScroll: true });
  }
  /**
   * The Review view: the queue of the screens that wait for a look, then the screens that wait
   * for a decision, then the design audit. A row opens its screen; Start review opens the first,
   * and the screen view walks the queue.
   */
  function drawReview() {
    const box = $('#review');
    const active = document.activeElement;
    const fkWas = box.contains(active) ? active.dataset.fk || '@' : null;
    const top = box.scrollTop;
    const queue = liveQueue();
    const asks = asksNow();
    const byKey = new Map(data.screens.map((s) => [s.key, s]));
    const fresh = unseen();
    const waiting = data.screens.filter((s) => (!ui.workflow || (s.workflows || []).includes(ui.workflow)) && waits(s));
    const row = (key) => {
      const s = byKey.get(key);
      const f = factsOf(s);
      // Which checks fail, with their counts: the row names the causes, and the pill has the total.
      const causes = f.failing ? L.failCauses(s.failureChecks || L.checkCounts(s.failures)) : '';
      return h('li', {}, h('a', { class: 'row', href: L.hashOf({ key, viewport: ui.viewport, state: ui.state }), fk: `open:${key}`, onclick: (e) => { e.preventDefault(); startReview(key); } },
        rowThumb(s), h('span', { class: 'row-text' }, h('b', {}, titleOf(s)), h('small', {}, [L.waitReasons(causes ? { ...f, failing: 0 } : f), s.area ? cap(s.area) : null].filter(Boolean).join(' · ')),
          causes ? h('small', { class: 'causes' }, `Failing: ${causes}`) : null), newDot(unreadOf(s)), pill(L.statusOf(f))));
    };
    box.replaceChildren(h('div', { class: 'review-wrap' },
      h('header', { class: 'review-head' },
        h('div', { class: 'review-title' },
          h('h2', { tabindex: '-1' }, anyWaits(queue, asks) ? waitWords(queue.length, asks.length) : 'Nothing waits for you'),
          queue.length || !anyWaits(queue, asks) ? h('p', { class: 'lede' }, queue.length ? 'New or changed since you last looked, with a failing check, or with an open comment. Opening a screen clears its Changed mark.'
            : data.checks ? 'No screen changed since you last looked, no check fails, and no comment is open.' : 'No screen changed since you last looked, and no comment is open. No check has run yet.') : null),
        h('div', { class: 'review-acts' },
          queue.length ? h('button', { type: 'button', class: 'btn primary', fk: 'start', onclick: () => startReview(queue[0]) }, 'Start review') : null,
          !SNAP && fresh.length ? h('button', { type: 'button', class: 'btn quiet', fk: 'seen:all', onclick: () => markSeen(...fresh.map((s) => s.key)) }, 'Mark all as seen') : null)),
      askCards(),
      ...approvalCards(),
      queue.length ? h('ul', { class: 'rows queue' }, ...queue.map(row)) : null,
      h('section', { class: 'review-sec' },
        h('h3', {}, waiting.length ? `Waiting for your decision: ${plural(waiting.length, 'screen')}` : 'Waiting for your decision'),
        waiting.length ? h('p', {}, 'These screens have a draft round, or no approval yet. ', h('button', { type: 'button', class: 'linkish', fk: 'only:waiting', onclick: () => showOnly('waiting') }, 'Show them on the board'))
          : h('p', { class: 'none' }, 'No screen waits for a decision.'),
        h('p', { class: 'how' }, 'To decide: comment on what must change. To approve, press Approve here, or answer the approval question of the agent in the chat.')),
      h('section', { class: 'review-sec' }, auditPanel())));
    box.scrollTop = top;
    if (fkWas) ((fkWas !== '@' && $(`[data-fk="${CSS.escape(fkWas)}"]`, box)) || $('h2', box))?.focus({ preventScroll: true });
  }
  /** The line of the navigation that says whether the canvas hears the server. */
  function setLive(on) {
    const el = $('#live');
    el.textContent = SNAP ? 'A snapshot · it does not update' : on ? 'Live updates' : 'Not connected';
    el.classList.toggle('down', !on || Boolean(SNAP));
  }
  function auditPanel() {
    const head = [h('h3', {}, 'Design audit'), h('p', { class: 'sub' }, 'A read-only agent checks the screens and the built code against DESIGN.md and the audit rules. It changes no file and writes no record.')];
    if (SNAP) return [...head, h('p', {}, 'The audit runs only on the design server.')];
    const runningNow = audit?.status === 'running';
    const starting = busy.has('audit');
    const scope = ui.workflow ? `the screens of ${ui.workflow}` : 'every screen';
    const sure = ui.confirm === 'audit';
    const redraw = () => { if (ui.view === 'review') drawReview(); };
    const run = h('div', { class: 'audit-run' },
      h('button', { type: 'button', class: 'btn primary', fk: 'audit:run', disabled: runningNow || starting || !data.writable, onclick: () => {
        // An audit is a paid run of some minutes: it starts on the second press.
        if (!sure) { ui.confirm = 'audit'; redraw(); return; }
        ui.confirm = '';
        act('audit', runAudit, redraw);
      } }, runningNow || starting ? 'Running…' : sure ? 'Confirm: start the audit' : 'Run audit'),
      sure ? h('button', { type: 'button', class: 'btn quiet', fk: 'audit:no', onclick: () => { ui.confirm = ''; redraw(); } }, 'Cancel') : null,
      h('span', { class: 'sub' }, sure ? `It audits ${scope}, takes a few minutes, and costs model use.` : `Audits ${scope}. The workflow of the navigation sets the scope.`));
    const failed = failLine('audit', null, 'The audit did not start');
    const when = (t) => (t ? new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');
    if (!audit || audit.status === 'none') return [...head, run, failed, h('p', { class: 'none' }, 'No audit has run.')];
    if (runningNow) return [...head, run, h('p', {}, `The audit of ${audit.workflow || 'every screen'} started at ${when(audit.startedAt)}. A run takes a few minutes. The report shows here when it is done.`)];
    if (audit.status === 'failed') return [...head, run, failed, h('div', { class: 'check' }, h('b', {}, 'The audit failed'), h('p', {}, audit.error || 'No reason.'), h('small', {}, when(audit.endedAt || audit.startedAt)))];
    const sc = audit.scores || {};
    const bySev = (n) => (audit.findings || []).filter((x) => x.severity === n).length;
    const counts = ['blocker', 'high', 'medium', 'low'].map((n) => [n, bySev(n)]).filter(([, c]) => c).map(([n, c]) => `${c} ${n}`).join(', ');
    return [...head, run, failed,
      h('p', {}, audit.summary || ''),
      h('p', { class: 'sub' }, `${audit.workflow || 'Every screen'}, ${audit.platform && audit.platform !== 'unknown' ? `${audit.platform}, ` : ''}${when(audit.endedAt)}${typeof audit.costUsd === 'number' ? `, $${audit.costUsd.toFixed(2)}` : ''}.`),
      h('h4', {}, 'Scores (0 to 4)'),
      h('div', { class: 'scores' }, ...Object.keys(DIMENSION_NAMES).flatMap((d) => [
        h('span', {}, DIMENSION_NAMES[d]),
        h('span', { class: 'meter', role: 'img', 'aria-label': `${DIMENSION_NAMES[d]}: ${sc[d] ?? 'no score'} of 4` }, ...[1, 2, 3, 4].map((i) => h('i', { class: sc[d] >= i ? 'on' : null }))),
        h('b', {}, sc[d] === null || sc[d] === undefined ? '–' : String(sc[d]))])),
      h('h4', {}, 'Findings', counts ? h('span', { class: 'sub' }, ` ${counts}`) : null),
      ...((audit.findings || []).length ? audit.findings.map((x) => findingView(x, true)) : [h('p', { class: 'none' }, 'No finding.')])];
  }

  // ------------------------------------------------------------ panels

  let panelFrom = null;
  function closePanel() {
    const p = $('#panel');
    const had = p.contains(document.activeElement);
    p.hidden = true;
    ui.panel = null;
    if (ui.confirm === 'audit') ui.confirm = '';
    for (const b of $$('[data-panel]')) { b.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); }
    if (had) (panelFrom?.isConnected ? panelFrom : $(phone() ? '#tabs [aria-current]' : '#side [aria-current]'))?.focus({ preventScroll: true });
    panelFrom = null;
  }
  function panel(name, redraw = false) {
    const p = $('#panel');
    if (!redraw && ui.panel === name && !p.hidden) { closePanel(); return; }
    const opening = !redraw || p.hidden;
    if (opening && !p.contains(document.activeElement)) panelFrom = document.activeElement;
    ui.panel = name;
    for (const b of $$('[data-panel]')) { b.classList.toggle('on', b.dataset.panel === name); b.setAttribute('aria-expanded', String(b.dataset.panel === name)); }
    const body = detailOf(name);
    if (!body) { closePanel(); return; }
    const active = document.activeElement;
    const fkWas = p.contains(active) ? active.dataset.fk || '@' : null;
    const top = p.scrollTop;
    const opened = new Set($$('details.more', p).map((d, i) => (d.open ? i : -1)));
    const close = h('button', { type: 'button', class: 'close', fk: 'close', 'aria-label': 'Close the panel', onclick: closePanel }, '×');
    p.replaceChildren(close, ...body.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
    $$('details.more', p).forEach((d, i) => { if (opened.has(i)) d.open = true; });
    p.hidden = false;
    p.setAttribute('aria-label', $('h2', p)?.textContent || 'Panel');
    if (!redraw || opening) { p.scrollTop = 0; $('h2', p)?.focus({ preventScroll: true }); return; }
    p.scrollTop = top;
    if (fkWas) ((fkWas !== '@' && $(`[data-fk="${CSS.escape(fkWas)}"]`, p)) || $('h2', p))?.focus({ preventScroll: true });
  }
  /**
   * The content of the panel: the detail of one sketch, one reference or one component
   * (`sketch:<key>`, `reference:<key>`, `component:<key>`). Null when the item is gone.
   */
  function detailOf(name) {
    const at = name.indexOf(':');
    const kind = name.slice(0, at);
    const key = name.slice(at + 1);
    const newTab = (href, text) => h('p', {}, h('a', { href, target: '_blank', rel: 'noopener', class: 'out' }, text));
    if (kind === 'sketch') {
      const x = data.explore.find((e) => e.key === key);
      if (!x) return null;
      return [h('h2', { tabindex: '-1' }, x.title || x.key), h('p', { class: 'lede' }, x.link ? `A sketch for ${x.link}, before any screen.` : 'A sketch from a brainstorm or an intake, before any screen.'),
        SNAP ? null : h('iframe', { class: 'part tall', title: x.title || x.key, sandbox: 'allow-scripts allow-same-origin', src: `${BASE}s/explore/${x.key}.html` }),
        SNAP ? null : newTab(`${BASE}s/explore/${x.key}.html`, 'Open the sketch in a new tab'),
        h('p', { class: 'sub' }, h('code', {}, x.file))];
    }
    if (kind === 'reference') {
      const r = data.references.find((e) => e.key === key);
      if (!r) return null;
      const src = `${BASE}ref/${encodeURIComponent(r.key)}`;
      return [h('h2', { tabindex: '-1' }, r.key), h('p', { class: 'lede' }, `${cap(r.kind || 'other')}${r.note ? `: ${r.note}` : ''}`),
        r.readable ? null : h('div', { class: 'check' }, h('b', {}, 'Unreadable'), h('p', {}, r.problem)),
        !SNAP && r.readable && L.refShape(r) === 'picture' ? h('img', { class: 'part', src, alt: r.note || r.key }) : null,
        !SNAP && r.readable && L.refShape(r) === 'page' ? h('iframe', { class: 'part tall', title: r.key, sandbox: 'allow-scripts', src }) : null,
        !SNAP && r.readable ? newTab(src, 'Open the file in a new tab') : null,
        r.link && /^https?:/i.test(r.link) ? newTab(r.link, 'Open the source') : null,
        r.file ? h('p', { class: 'sub' }, h('code', {}, r.file)) : null];
    }
    if (kind === 'component') {
      const c = data.components.find((e) => e.key === key);
      if (!c) return null;
      const t = { kind: 'component', key };
      const on = traceId(ui.trace) === traceId(t);
      const spec = c.spec;
      const themes = (spec?.themes?.length ? spec.themes : (data.themes || []).map((x) => x.name)).filter((x) => x && x !== 'default');
      let theme = ui.componentTheme && themes.includes(ui.componentTheme) ? ui.componentTheme : (themes.includes(data.defaultTheme) ? data.defaultTheme : themes[0] || null);
      const part = SNAP ? null : componentPart(c, theme);
      const out = SNAP ? null : h('a', { href: componentSrc(c.key, theme), target: '_blank', rel: 'noopener', class: 'out' }, 'Open the component in a new tab');
      const switches = !SNAP && themes.length > 1 ? h('div', { class: 'seg themes', role: 'group', 'aria-label': 'Theme' }, ...themes.map((name) => h('button', {
        type: 'button', fk: `theme:${name}`, 'aria-pressed': String(name === theme),
        onclick: (e) => {
          theme = name;
          ui.componentTheme = name;
          part.wfDraw(name);
          out.href = componentSrc(c.key, name);
          for (const b of e.currentTarget.parentElement.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
        },
      }, name))) : null;
      const dims = Object.entries(spec?.variants || {});
      const tokensOf = c.tokens || [];
      return [h('h2', { tabindex: '-1' }, c.title, ' ', componentMarks(c)),
        h('p', { class: 'lede' }, c.kind === 'layout' ? 'A page shell that the screens lay out their parts in. The code must use it.' : 'A component that the screens reuse. The code must use it.'),
        switches, part, out ? h('p', {}, out) : null,
        h('p', {}, h('a', { href: `#component=${encodeURIComponent(c.key)}`, class: 'out', fk: 'library' }, 'Open in the library')),
        c.code ? h('p', {}, h('code', {}, c.name), ' in ', h('code', {}, c.code)) : h('p', {}, 'New. The build makes it, and the code must use it.'),
        h('h3', {}, 'Variants', dims.length ? h('span', { class: 'count' }, String(dims.length)) : null),
        dims.length ? h('table', { class: 'spec' }, h('tbody', {}, ...dims.map(([dim, values]) => h('tr', {}, h('th', { scope: 'row' }, dim), h('td', {}, values.join(', '))))))
          : h('p', { class: 'none' }, spec?.declared ? 'One look: the spec declares no variant.' : 'The page declares no variants.'),
        h('h3', {}, 'States', spec?.states?.length ? h('span', { class: 'count' }, String(spec.states.length)) : null),
        spec?.states?.length ? h('div', { class: 'chips' }, ...spec.states.map((x) => h('span', { class: 'tag' }, x))) : h('p', { class: 'none' }, 'The page declares no states.'),
        (c.problems || []).length ? [h('h3', {}, 'What the spec lacks', h('span', { class: 'count' }, String(c.problems.length))),
          h('ul', { class: 'changes gaps' }, ...c.problems.map((x) => h('li', {}, x.message)))] : null,
        h('h3', {}, 'Tokens it uses', tokensOf.length ? h('span', { class: 'count' }, String(tokensOf.length)) : null),
        tokensOf.length ? h('div', { class: 'chips' }, ...tokensOf.map((name) => h('button', { type: 'button', fk: `tok:${name}`,
          title: `${data.tokens.find((x) => x.name === name)?.value ?? 'Not in the token model'}. Show the screens that use it.`, onclick: () => traceTo({ kind: 'token', key: name }) }, name)))
          : h('p', { class: 'none' }, 'The component sheet gives it no token.'),
        h('h3', {}, 'Used by', c.screens.length ? h('span', { class: 'count' }, String(c.screens.length)) : null),
        c.screens.length ? [h('ul', { class: 'changes' }, ...c.screens.map((k) => h('li', {}, h('button', { type: 'button', class: 'linkish', fk: `open:${k}`, onclick: () => openScreen(k) }, titleOf(data.screens.find((x) => x.key === k) || { key: k }))))),
          h('button', { type: 'button', class: 'btn', fk: 'trace', 'aria-pressed': String(on), onclick: () => { traceTo(t); panel(name, true); } }, on ? 'Show every screen' : 'Show only these screens')]
          : h('p', { class: 'none' }, 'No screen uses it yet.')];
    }
    return null;
  }

  // ------------------------------------------------------------ commands

  // Every command of the canvas, once: the keys, the search of Ctrl K and the list of the shortcuts
  // read this list. `when` says whether a command can run now; a command with no `when` always can.
  const onBoard = () => !focusState && viewName() === 'screens' && Boolean(M) && !M.phone;
  const inScreen = () => Boolean(focusState);
  const press = (sel) => $(sel)?.click();
  const has = (sel) => Boolean($(sel)) && !$(sel).disabled;
  /** The screen that a command means: the one with the focus, or the one under the pointer. */
  const selection = () => document.activeElement?.closest?.('#board > .card') || $('#board > .card:hover');
  /** The other screen of the walk: the view opens it, and the board moves the focus to it. */
  function stepTo(by) {
    if (focusState) { step(by); $(`#focus [data-fk="step:${by}"]`)?.focus({ preventScroll: true }); return; }
    const cards = walk().map((s) => $(`#board > .card[data-key="${CSS.escape(s.key)}"]`)).filter(Boolean);
    const at = cards.indexOf(document.activeElement?.closest?.('.card'));
    cards[at < 0 ? (by > 0 ? 0 : cards.length - 1) : (at + by + cards.length) % cards.length]?.querySelector('.frame').focus({ focusVisible: true });
  }
  const zoomKey = (board, screen) => () => (focusState ? (typeof screen === 'string' ? press(screen) : screen()) : board());
  const zooms = () => onBoard() || (inScreen() && !phone() && !focusState.solo);
  const COMMANDS = [
    { id: 'find', name: 'Search screens and commands', keys: ['Ctrl K'], run: () => openFinder() },
    { id: 'keys', name: 'Show the keyboard shortcuts', keys: ['?'], run: () => openKeys() },
    { id: 'filter', name: 'Filter the board by words', keys: ['/'], when: () => !focusState, run: filterBoard },
    { id: 'next', name: 'Next screen', keys: ['N'], when: () => inScreen() || onBoard(), run: () => stepTo(1) },
    { id: 'prev', name: 'Previous screen', keys: ['Shift N'], when: () => inScreen() || onBoard(), run: () => stepTo(-1) },
    { id: 'next2', name: 'Next screen', keys: ['ArrowRight', ']'], hidden: true, when: inScreen, run: () => stepTo(1) },
    { id: 'prev2', name: 'Previous screen', keys: ['ArrowLeft', '['], hidden: true, when: inScreen, run: () => stepTo(-1) },
    { id: 'fit', name: 'Fit every screen in the window', keys: ['Shift 1'], when: onBoard, run: () => fit() },
    { id: 'fit-one', name: 'Fit the screen with the focus or the pointer', keys: ['Shift 2'], when: () => onBoard() && Boolean(selection()), run: () => fit([selection()]) },
    { id: 'zoom-in', name: 'Zoom in', keys: ['+'], when: zooms, run: zoomKey(() => zoomBy(1.25), '#focus [data-fk="z:in"]') },
    { id: 'zoom-out', name: 'Zoom out', keys: ['-'], when: zooms, run: zoomKey(() => zoomBy(0.8), '#focus [data-fk="z:out"]') },
    { id: 'zoom-1', name: 'Zoom to 100%', keys: ['0'], when: zooms, run: zoomKey(() => zoomBy(1 / ui.zoom), () => { focusState.zoom = 1; drawFocus(); }) },
    { id: 'bare', name: 'Hide or show the interface', keys: ['Ctrl .'], when: onBoard, run: () => setBare(!document.body.classList.contains('bare')) },
    { id: 'undo', name: 'Undo the last move of a screen', keys: ['Ctrl Z'], when: () => canWalk(doneMoves), run: () => undoMove() },
    { id: 'redo', name: 'Do the move again', keys: ['Ctrl Shift Z'], when: () => canWalk(undoneMoves), run: () => undoMove(true) },
    { id: 'redo2', name: 'Do the move again', keys: ['Ctrl Y'], hidden: true, when: () => canWalk(undoneMoves), run: () => undoMove(true) },
    { id: 'links', name: 'Show or hide the links between the screens', keys: ['L'], when: () => onBoard() && ui.view === 'flow', run: () => setLinks(!linksOn) },
    { id: 'comment', name: 'Comment on this screen', when: () => has('#focus [data-fk="mode:comment"]'), run: () => press('#focus [data-fk="mode:comment"]') },
    { id: 'inspect', name: 'Inspect this screen', when: () => has('#focus [data-fk="mode:inspect"]'), run: () => press('#focus [data-fk="mode:inspect"]') },
    { id: 'solo', name: 'Try this screen at full size', when: () => has('#focus [data-fk="solo"]'), run: () => enterSolo() },
    { id: 'board', name: 'Back to the board', when: () => inScreen() && !focusState.solo, run: () => closeFocus() },
    { id: 'review', name: 'Start review', when: () => !focusState && liveQueue().length > 0, run: () => startReview(liveQueue()[0]) },
    ...[['screens', 'Screens'], ['library', 'Library'], ['tokens', 'Tokens'], ['review', 'Review']].map(([view, name]) => ({ id: `go-${view}`, name: `Go to ${name}`, when: () => (focusState ? !focusState.solo : false) || viewName() !== view, run: () => { if (focusState) closeNow(); go(view); } })),
    ...[['grid', 'areas'], ['flow', 'flows'], ['slice', 'slices']].map(([view, word]) => ({ id: `by-${view}`, name: `Group the screens by ${word}`, when: () => !focusState && viewName() === 'screens' && ui.view !== view, run: () => setView(view) })),
    ...[['', 'Follow the system theme'], ['light', 'Light theme of the canvas'], ['dark', 'Dark theme of the canvas']].map(([value, name]) => ({ id: `theme-${value || 'auto'}`, name, when: () => uiTheme !== value, run: () => setUiTheme(value) })),
  ];
  const canRun = (c) => Boolean(data) && (!c.when || Boolean(c.when()));
  /** Put the caret in the filter box of the board, which is an icon where the bar has little room. */
  function filterBoard() {
    if (viewName() !== 'screens') go('screens');
    setBare(false);
    const icon = getComputedStyle($('#search-btn')).display !== 'none';
    if (icon && !$('.bar').classList.contains('searching')) $('#search-btn').click(); else $('#q').focus();
  }
  /** Run the command of a key. A field keeps its keys: while one has the focus, no key is a command. */
  function commandKey(e) {
    const at = e.composedPath?.()[0] || e.target;
    if (at.closest?.('input, textarea, select, [contenteditable]') || $('dialog[open]')) return false;
    const name = L.keyName(e);
    const c = name && COMMANDS.find((x) => x.keys?.includes(name) && canRun(x));
    if (!c) return false;
    e.preventDefault();
    c.run();
    return true;
  }
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  const keyWords = (k) => k.replace('Ctrl', isMac ? '⌘' : 'Ctrl').replace('ArrowLeft', '←').replace('ArrowRight', '→');
  const kbds = (keys) => h('span', { class: 'kbds' }, ...(keys || []).map((k) => h('kbd', {}, keyWords(k))));
  /** A window over the canvas. The browser keeps the focus in it, closes it on Escape and gives the focus back. */
  function openDialog(id, label, ...kids) {
    $(`#${id}`)?.remove();
    const d = h('dialog', { id, class: 'dialog', 'aria-label': label }, ...kids);
    d.addEventListener('close', () => d.remove());
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    document.body.append(d);
    d.showModal();
    return d;
  }
  /** Search the screens and the commands: the arrows choose, Enter opens or runs. */
  function openFinder() {
    const items = [...COMMANDS.filter((c) => !c.hidden && c.id !== 'find' && canRun(c)).map((c) => ({ ...c, group: 'Commands' })),
      ...boardScreens().map((s) => ({ id: `s-${s.key}`, name: titleOf(s), words: `${s.key} ${s.area || ''} ${s.flow || ''}`, group: 'Screens', sub: [s.area ? cap(s.area) : null, stepOf(s)].filter(Boolean).join(' · '), run: () => (focusState ? goScreen(s.key) : openScreen(s.key)) }))];
    let shown = [];
    let at = 0;
    const list = h('div', { class: 'find-list', id: 'find-list', role: 'listbox', 'aria-label': 'Results' });
    const field = h('input', { type: 'text', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'find-list', 'aria-label': 'Search screens and commands', placeholder: 'Search screens and commands', autocomplete: 'off', spellcheck: 'false' });
    const pick = (x) => { d.close(); x.run(); };
    const mark = (n) => {
      at = shown.length ? (n + shown.length) % shown.length : 0;
      $$('[role="option"]', list).forEach((el, i) => { el.setAttribute('aria-selected', String(i === at)); if (i === at) el.scrollIntoView({ block: 'nearest' }); });
      if (shown.length) field.setAttribute('aria-activedescendant', `find-${shown[at].id}`); else field.removeAttribute('aria-activedescendant');
    };
    const draw = () => {
      const q = field.value.trim();
      const hits = L.findItems(items, q);
      // With words the screens come first: a name is what most searches are for.
      const groups = (q ? ['Screens', 'Commands'] : ['Commands', 'Screens']).map((g) => [g, hits.filter((x) => x.group === g).slice(0, q ? 12 : 30)]).filter(([, xs]) => xs.length);
      shown = groups.flatMap(([, xs]) => xs);
      list.replaceChildren(...(shown.length ? groups.flatMap(([g, xs]) => [h('div', { class: 'find-head', role: 'presentation' }, g), ...xs.map((x) => h('div', { class: 'find-item', id: `find-${x.id}`, role: 'option', onclick: () => pick(x) },
        h('span', { class: 't' }, x.name), x.sub ? h('small', {}, x.sub) : null, x.keys ? kbds(x.keys) : null))]) : [h('p', { class: 'none' }, 'No screen and no command matches.')]));
      mark(0);
    };
    field.addEventListener('input', draw);
    field.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') mark(at + 1); else if (e.key === 'ArrowUp') mark(at - 1); else if (e.key === 'Enter' && shown[at]) pick(shown[at]); else return;
      e.preventDefault();
    });
    const d = openDialog('finder', 'Search screens and commands', field, list);
    draw();
    field.focus();
  }
  /** The list of the keyboard shortcuts, from the commands. */
  function openKeys() {
    const rows = COMMANDS.filter((c) => c.keys && !c.hidden).map((c) => [c.name, [...c.keys, ...COMMANDS.filter((x) => x.hidden && x.name === c.name).flatMap((x) => x.keys)]]);
    const d = openDialog('keys', 'Keyboard shortcuts', h('h2', {}, 'Keyboard shortcuts'), h('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => d.close() }, '×'),
      h('dl', {}, ...[...rows, ['Close the menu, the mode, then the screen', ['Esc']]].map(([name, keys]) => h('div', {}, h('dt', {}, name), h('dd', {}, kbds(keys))))),
      h('p', { class: 'sub' }, 'Drag to move the board. Ctrl and the wheel, or two fingers, zoom it. With one finger: tap the board, then press and move up or down.'));
  }

  // ------------------------------------------------------------ controls

  /** True while a text field of the screen view has the focus: a redraw now would interrupt the typing. */
  function typing() {
    const el = document.activeElement;
    return Boolean(focusState && el?.closest?.('#focus') && el.matches('textarea, input[type="text"]'));
  }
  function wire() {
    // A link of the navigation shows its view, with no load of the page.
    document.addEventListener('click', (e) => {
      const a = e.target.closest?.('a[data-view]');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      go(a.dataset.view);
    });
    for (const b of $$('#group [data-view]')) b.addEventListener('click', () => setView(b.dataset.view));
    for (const b of $$('#chips [data-chip]')) b.addEventListener('click', () => setChip(b.dataset.chip));
    for (const b of $$('[data-panel]')) b.addEventListener('click', () => panel(b.dataset.panel));
    $('#trace').addEventListener('click', () => traceTo(null));
    $('#area').addEventListener('change', (e) => { ui.area = e.target.value; drawShell(); applyFilter(); });
    for (const id of ['#workflow', '#workflow-m']) {
      $(id).addEventListener('change', (e) => {
        // The list of a phone also holds the other repos.
        if (e.target.value.startsWith(REPO_VALUE)) { const name = e.target.value.slice(REPO_VALUE.length); e.target.value = ui.workflow; openRepo(name); return; }
        ui.workflow = e.target.value;
        $('#workflow').value = ui.workflow;
        $('#workflow-m').value = ui.workflow;
        drawVersions();
        render();
      });
    }
    $('#repo-select').addEventListener('change', (e) => { const name = e.target.value; e.target.value = data.repo || ''; openRepo(name); });
    $('#phone-link').addEventListener('toggle', drawPhoneLink);
    $('#phone-copy').addEventListener('click', copyPhoneLink);
    $('#phone-url').addEventListener('focus', (e) => e.target.select());
    addEventListener('hashchange', drawPhoneLink);
    $('#viewport').addEventListener('change', (e) => { ui.viewport = e.target.value; render(); });
    $('#state').addEventListener('change', (e) => setState(e.target.value));
    $('#ui-theme').addEventListener('change', (e) => setUiTheme(e.target.value));
    $('#version').addEventListener('change', (e) => { ui.version = e.target.value; drawPast(); render(); });
    $('#q').addEventListener('input', (e) => { ui.q = e.target.value; applyFilter(); });
    // On a phone the search box opens under the bar.
    $('#search-btn').addEventListener('click', () => {
      const open = !$('.bar').classList.contains('searching');
      $('.bar').classList.toggle('searching', open);
      $('#search-btn').setAttribute('aria-expanded', String(open));
      barHeight();
      if (open) $('#q').focus();
    });
    $('#zin').addEventListener('click', () => zoomBy(1.25));
    $('#zout').addEventListener('click', () => zoomBy(0.8));
    $('#zfit').addEventListener('click', () => fit());
    $('#links-on').checked = linksOn;
    $('#links-on').addEventListener('change', (e) => setLinks(e.target.checked));
    $('#find-btn').addEventListener('click', () => { $('#opts').open = false; openFinder(); });
    $('#show-ui').addEventListener('click', () => setBare(false));
    document.addEventListener('click', (e) => { for (const id of ['#opts', '#phone-link']) if (!e.target.closest(id)) $(id).open = false; });
    setInterval(() => { if (data) drawChecked(); }, 60000);
    document.addEventListener('keydown', (e) => {
      if (commandKey(e)) return;
      // An open window over the canvas closes itself on Escape.
      if (e.key !== 'Escape' || $('dialog[open]')) return;
      if (focusState?.solo) leaveSolo();
      else if (focusState) {
        // Escape never loses what was typed: it leaves the field and the comment mode, and the draft stays.
        const field = typing() ? document.activeElement : null;
        // Escape closes the menu, then the mode and its sheet, then the view.
        if (focusState.open.tools) { focusState.open.tools = false; drawFocus(); $('#focus [data-fk="sec:tools"]')?.focus({ preventScroll: true }); }
        else if (focusState.inspecting && !field) leaveMode();
        else if (focusState.commenting || focusState.pick) leaveMode();
        else if (field && field.value.trim()) { $('#focus h2')?.focus({ preventScroll: true }); held(); }
        else if (phone() && focusState.sheet) leaveMode();
        else closeFocus();
      } else if (document.body.classList.contains('bare')) setBare(false);
      else if ($('#phone-link').open) { $('#phone-link').open = false; $('#phone-link > summary').focus(); }
      else if ($('#opts').open) { $('#opts').open = false; $('#opts > summary').focus(); }
      else if (!$('#hits').hidden) { $('#hits').hidden = true; }
      else if (ui.panel) closePanel();
      else if (ui.trace) traceTo(null);
    });
    // A field of the screen view that loses the focus lets a change that waited load.
    document.addEventListener('focusout', () => { setTimeout(() => { if (pending && !holding()) applyChange(pending); else held(); }, 0); });
    addEventListener('popstate', fromHash);
    addEventListener('hashchange', fromHash);
    // Escape and the swipe of the system leave the full screen of the browser first: the full size ends with it.
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && focusState?.solo && focusState.soloFull) leaveSolo(); });
    // A resize comes many times a second, and on a phone also while the person scrolls. Once a
    // frame, the board redraws when its sizes change. The screen view redraws around its page.
    readFold();
    const layout = () => [phone() ? 'list' : mid() ? 'mid' : 'wide', ...Object.values(fold || {})].join(' ');
    let was = layout();
    let last = document.documentElement.clientWidth;
    let resizeFrame = 0;
    const onSize = () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        readFold();
        const now = layout();
        const turned = now !== was;
        const wider = turned || document.documentElement.clientWidth !== last;
        was = now;
        last = document.documentElement.clientWidth;
        barHeight();
        // The board is a list on a phone, and a canvas in any other window.
        if (data && M && M.phone !== phone()) { setBare(false); ui.fitted = false; render(); }
        // The bar of a phone browser comes and goes while the person scrolls: that changes no layout.
        // A device that folds or opens does, also while the person writes: the draw keeps the text and the caret.
        if (focusState && (turned || (!typing() && (wider || !phone())))) drawFocus();
      });
    };
    addEventListener('resize', onSize);
    // A device that bends with no change of its window says so here.
    for (const axis of ['horizontal', 'vertical']) matchMedia(`(${axis}-viewport-segments: 2)`).addEventListener('change', onSize);
    // The keyboard of a phone covers the bottom of the window: the composer sits above it.
    const vv = window.visualViewport;
    if (vv) {
      const lift = () => {
        document.documentElement.style.setProperty('--kb', `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`);
        keepPickInView();
      };
      vv.addEventListener('resize', lift);
      vv.addEventListener('scroll', lift);
    }
    panZoom();
  }

  // ------------------------------------------------------------ live updates

  // The server pushes each change of the repo: an agent wrote a page, a person commented from the
  // phone, a check ran. The canvas loads the new state and reloads only the pages that changed.
  // A drag, or a field that the person types in, holds the change until it ends; a line says so.
  let pending = null;
  let es = null;
  let downTimer = null;
  let reopenTimer = null;
  function listen() {
    if (SNAP || !window.EventSource) return;
    // A browser opens six connections to one server, and a stream holds one: a tab that nobody sees holds none.
    if (document.hidden) return;
    listen.tries ||= 0;
    clearTimeout(reopenTimer);
    es?.close();
    es = new EventSource(`${BASE}events`);
    // Each stream starts with the boot of the server. A stream that opens again missed the changes
    // made while it was down: the canvas reads the state, and reloads only what differs. A new
    // server runs new code: the canvas reloads, unless that would lose a draft or a drag.
    es.addEventListener('hello', (e) => {
      let hello = null;
      try { hello = JSON.parse(e.data); } catch { return; }
      clearTimeout(downTimer);
      downTimer = null;
      listen.tries = 0;
      unnotice('down');
      setLive(true);
      if (hello.writeToken || hello.token) token = hello.writeToken || hello.token;
      if (listen.boot === undefined) { listen.boot = hello.boot; return; }
      if (hello.boot !== listen.boot) {
        listen.boot = hello.boot;
        if (drafts.any() || ui.dragging) notice('restart', 'The server restarted: reload when you are ready. What you typed stays.', { text: 'Reload', run: () => location.reload() });
        else { location.reload(); return; }
      }
      applyChange(L.mergeChange(pending, { catchUp: true, all: false, pages: [], parts: [] }));
    });
    es.addEventListener('change', (e) => {
      let change = null;
      try { change = JSON.parse(e.data); } catch { return; }
      applyChange(L.mergeChange(pending, { all: Boolean(change.all), assets: Boolean(change.assets), pages: change.pages || [], parts: change.parts || [] }));
    });
    es.addEventListener('error', () => {
      // A short gap is a phone that woke up: the line shows only when the gap lasts.
      if (!downTimer) downTimer = setTimeout(() => { downTimer = null; setLive(false); notice('down', `Not connected: the board shows the screens as of ${clock(loadedAt)}.`, { text: 'Retry', run: () => { listen(); load().catch(loadFailed); } }); }, 4000);
      // A stream that the browser gave up on opens again.
      // The server refuses a stream when too many are open: each try waits longer than the last.
      if (es.readyState === 2) { clearTimeout(reopenTimer); reopenTimer = setTimeout(listen, L.reopenDelay(listen.tries)); listen.tries += 1; }
    });
  }
  /** A hidden tab closes its stream and says nothing about it. When it shows again, `hello` loads what it missed. */
  function rest() {
    if (!document.hidden) { if (!es) listen(); return; }
    clearTimeout(downTimer);
    clearTimeout(reopenTimer);
    downTimer = null;
    es?.close();
    es = null;
  }
  /** Reload the page of a frame in place, so the frame keeps its place and its state. */
  function reloadFrame(ifr) {
    try { ifr.contentWindow.location.reload(); } catch { const src = ifr.src; ifr.src = src; }
  }
  /**
   * Draw the page of a screen again from its files, in its place and its state. The mount forgot
   * the files before. A page that now has a script goes to a frame, and a page that lost its script
   * leaves the frame.
   */
  function reloadPage(el) {
    const p = el.wfPage;
    if (el.tagName !== 'IFRAME') {
      if (el.wfView) drawInTurn(pageUrl(p.key, p.at), () => el.wfView.reload({ fresh: false }).then((r) => { if (r.fallback) inFrame(el, r); }));
      else fillPage(el);
      return;
    }
    if (!p || !MOUNT || SNAP || mustFrame(p.key, p.at)) { reloadFrame(el); return; }
    MOUNT.load(pageUrl(p.key, p.at)).then((page) => {
      if (!page.ok || !el.parentNode) { reloadFrame(el); return; }
      const host = frameFor(p.key, el.dataset.state, p.at, p);
      host.style.cssText = el.style.cssText;
      el.replaceWith(host);
    });
  }
  const holding = () => Boolean(ui.dragging || typing() || applying);
  /** Say that updates wait, while they do. */
  function held() {
    if (pending && (ui.dragging || typing())) notice('held', ui.dragging ? 'Updates are waiting while you move a screen.' : 'Updates are waiting while you write.');
    else unnotice('held');
  }
  let applying = false;
  async function applyChange(change) {
    if (holding()) { pending = L.mergeChange(pending, change); held(); holdRetry(); return; }
    pending = null;
    held();
    applying = true;
    try {
      const before = data;
      let { all, pages, parts } = change;
      const named = Boolean(all || pages.length || parts.length);
      // The canvas was away: the state says what changed. The same state changes nothing.
      const fresh = await load({ ifChanged: Boolean(change.catchUp) && !named });
      if (!fresh) return;
      let lanes = false;
      // The sheets that every page links changed: every screen shows another design.
      const sheetsNew = Boolean(before && (before.sheets?.fingerprint ?? null) !== (data.sheets?.fingerprint ?? null));
      let sheets = sheetsNew;
      if (change.catchUp) {
        const d = L.diffStates(before, data);
        sheets = sheets || d.all;
        pages = [...new Set([...pages, ...d.pages])];
        lanes = d.lanes || (!d.pages.length && !d.all);
      }
      // A mounted page shares its sheets with the other pages: the mount gives the sheets their
      // new rules in place, and the pages keep their elements. `stale` are the pages that cannot
      // have it so; they are read again whole, like a page in a frame and like every page before.
      // The server says `all` for each file that the pages share, and `assets` when one of them is
      // no sheet (a picture, a font): then every page is read again. An older server does not say
      // `assets`: when no sheet has new rules and the sheets have the fingerprint they had, the
      // file is no sheet.
      let stale = [];
      if (all || sheets) {
        const r = MOUNT?.refreshSheets ? await MOUNT.refreshSheets() : null;
        if (r && !change.assets && !r.again && (r.renewed || r.stale.length || sheetsNew || !all)) { sheets = true; all = false; stale = r.stale; } else all = true;
      }
      const touched = (key, page) => all || pages.includes(key) || (sheets && (page.tagName === 'IFRAME' || stale.includes(page)));
      // The mount keeps what it read: a page changed, or a sheet that could not change in place, so
      // the next draw reads the files again.
      if (all || pages.length || stale.length) MOUNT?.forget();
      for (const card of $$('#board > .card')) {
        const page = pageIn(card.firstChild);
        if (page && touched(card.dataset.key, page)) reloadPage(page);
      }
      for (const ifr of $$('#before iframe')) {
        if (all || sheets || lanes || parts.some((p) => ifr.src.endsWith(`/s/${p}`))) reloadFrame(ifr);
      }
      // The page of a component in the panel is drawn again from its files.
      if (all || sheets || lanes || parts.length) for (const box of $$('#panel .part-box')) { MOUNT?.forget(); box.wfDraw(); }
      if (focusState) {
        // The page of the open screen is drawn again in its place; the sheet around it stays.
        for (const page of $$('#focus .view .wf-page, #focus .view iframe')) if (touched(focusState.key, page)) reloadPage(page);
      }
      const n = all || sheets ? 'every screen' : pages.length ? plural(pages.length, 'screen') : null;
      if (n) say(`Updated: ${n}`);
    } catch (e) { loadFailed(e); } finally {
      applying = false;
      if (pending) applyChange(pending);
    }
  }
  // A held change runs once the field loses the focus or the drag ends. The canvas also looks
  // again each second while a change waits.
  let retry = null;
  function holdRetry() {
    if (retry) return;
    retry = setTimeout(() => {
      retry = null;
      if (pending && !applying) applyChange(pending);
    }, 1000);
  }

  // What the views of the other canvas files use: the state, the controls and the drawing helpers.
  window.WF_CANVAS = Object.assign(window.WF_CANVAS || {}, {
    L, h, ui, BASE, SNAP, phone, cap, titleOf, TOKEN_KIND_WORDS,
    data: () => data,
    // The review: the keys of the screens to walk, and whether a review runs.
    reviewQueue: () => (data ? reviewQueue() : []),
    reviewing: () => Boolean(ui.review),
    go, setView, render, openScreen, traceFrom, closePanel, tokenSpecimen, tokenValue, componentMarks, componentSrc, say, inspect,
  });
  wire();
  setLive(!SNAP);
  listen();
  document.addEventListener('visibilitychange', rest);
  load().then(fromHash, loadFailed);
})();
