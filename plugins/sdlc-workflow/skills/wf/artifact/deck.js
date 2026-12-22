// The runtime of a deck: each `<section data-slide>` is one slide of 16:9, and one shows at a time.
//
//   data-layout   title, section, split, quote, number or full; none is a heading with its proof
//   data-step     a part that comes with the next press, in the order of its number or of the page
//   data-notes    an <aside> for the speaker: hidden, the key N shows it
//   data-title    the name of the slide in the line of the viewer, else its first heading
//
// A slide is drawn on a sheet of 960 by 540 and scaled as a whole to its frame. So a line breaks at
// the same word on a phone, on a wall and on paper. A slide with too much on it is drawn smaller,
// down to a limit, and past the limit it says so.
(() => {
  'use strict';
  const D = document;
  const W = 960; const H = 540; const SMALLEST = 0.62;
  const root = D.documentElement;
  const listeners = new Set();
  let slides = []; let at = 0; let step = 0; let whole = false; let ready = false; let live = null; let count = null;

  const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const titleOf = (s, i) => {
    const own = squash(s.dataset.title || s.querySelector('h1,h2,h3')?.textContent); if (own) return own.slice(0, 120);
    const t = squash(s.querySelector('blockquote,p,strong,figcaption,li')?.textContent) || `Slide ${i + 1}`; return t.length > 60 ? `${t.slice(0, 59).trimEnd()}…` : t;
  };
  const found = () => (ready ? slides : [...D.querySelectorAll('[data-slide]')].filter((s) => !s.parentElement?.closest('[data-slide]')));
  /** The steps of a slide, in groups: parts with the same number come together. */
  const stepsOf = (s) => {
    const groups = new Map(); let last = 0;
    for (const e of s.querySelectorAll('[data-step]')) {
      if (e.closest('svg,.wf-chart')) continue;
      const n = Number(e.dataset.step); const k = e.dataset.step !== '' && Number.isFinite(n) ? n : last + 1; last = k;
      if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e);
    }
    return [...groups].sort((a, b) => a[0] - b[0]).map(([, list]) => list);
  };

  // ------------------------------------------------------------ the look of a slide

  // It goes into the layer of the page sheet, after it: the kit and the page itself stay stronger.
  const css = `@layer wf {
  @page { size: 10in 5.625in; margin: 0; }
  body:has([data-slide]) { margin: 0 !important; padding: 0 !important; position: fixed; inset: 0; min-height: 0; overflow: hidden; background: color-mix(in oklab, var(--ground) 93%, var(--ink)); }
  [data-slide], [data-slide] *, .wfd-bar *, .wfd-notes { box-sizing: border-box; }
  .wfd-on [data-slide] {
    position: absolute; left: 50%; top: 50%; width: calc(${W}px / var(--fit, 1)); height: calc(${H}px / var(--fit, 1)); zoom: var(--fit, 1);
    margin: 0; padding: 46px 60px 52px; overflow: hidden; display: flex; flex-direction: column; justify-content: flex-start; align-items: stretch;
    background: var(--ground); color: var(--ink); font-size: calc(21px * var(--text-scale)); line-height: 1.42; box-shadow: none;
    transform: translate(-50%, -50%) scale(var(--deck, 1)) translateX(var(--off, 0px)); visibility: hidden; opacity: 0;
    transition: opacity var(--turn, 0s) ease, transform var(--turn, 0s) cubic-bezier(.22, .8, .24, 1), visibility 0s var(--turn, 0s);
  }
  .wfd-on [data-slide][data-at="after"] { --off: var(--far, 0px); }
  .wfd-on [data-slide][data-at="before"] { --off: calc(-1 * var(--far, 0px)); }
  .wfd-on [data-slide][data-at="now"] { visibility: visible; opacity: 1; z-index: 1; transition-delay: 0s; }
  :root.wfd-still [data-slide], :root.wfd-still [data-slide] [data-step] { transition: none; }
  [data-notes] { display: none !important; }

  /* the type of a slide */
  [data-slide] > * { flex: none; margin: 0; max-width: none; min-width: 0; }
  [data-slide] > * + * { margin-block-start: calc(18px * var(--space-scale)); }
  [data-slide] :is(h1, h2, h3, p, ul, ol, figure, aside)::before { content: none; }
  [data-slide] :is(p, ul, ol, dl, blockquote) { max-width: 40em; font-size: 1em; line-height: 1.42; }
  [data-slide] li, [data-slide] dd { font-size: 1em; line-height: 1.42; }
  [data-slide] li + li { margin-block-start: .5em; }
  [data-slide] :is(h1, h2) { max-width: 24em; font-size: calc(38px * (.5 + .5 * var(--head-scale))); line-height: 1.12; letter-spacing: -.014em; text-align: start; justify-self: auto; rotate: none; }
  [data-slide] > :is(h1, h2):first-child { padding: 0; border: 0; }
  [data-slide] > :is(h1, h2) + p { max-width: 38em; margin-block-start: 8px; font-size: 1.05em; color: var(--quiet); }
  [data-slide]:not([data-layout]) > :is(h1, h2):first-child + :not(p), [data-slide]:not([data-layout]) > :is(h1, h2):first-child + p + :not(.stats, small, .source) { margin-block-start: calc(30px * var(--space-scale)); }
  [data-slide] h3 { font-size: 1.1em; line-height: 1.25; }
  [data-slide] h3 + * { margin-block-start: .3em; }
  [data-slide] :is(small, .source, .note, figcaption:not(:first-child)) { font-size: .68em; line-height: 1.4; color: var(--quiet); }
  [data-slide] > :is(small, .source):last-child { margin-block-start: auto; padding-block-start: 14px; }
  [data-slide] table { font-size: .86em; }
  [data-slide] pre { font-size: .72em; }
  [data-slide] aside { rotate: none; font-size: .95em; }
  [data-slide] > figure { flex: 0 1 auto; min-height: 0; }
  [data-slide] figure > :is(img, video) { max-height: 330px; object-fit: contain; object-position: left center; }
  [data-slide] .cols { grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 30px 36px; }
  [data-slide] .stats { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 24px 30px; }
  [data-slide] .stats > * { font-size: .8em; }
  /* A row of numbers that is the proof of a slide stands large in the middle of its room. */
  [data-slide]:not([data-layout]) > :is(h1, h2, p) + .stats { margin-block: auto; }
  [data-slide]:not([data-layout]) > .stats > * { font-size: .95em; }
  [data-slide]:not([data-layout]) > .stats :is(strong, b, dd) { margin-block-end: .1em; font-size: calc(74px * (.6 + .4 * var(--head-scale))); }
  [data-slide] .stats :is(strong, b, dd) { font-size: calc(54px * (.6 + .4 * var(--head-scale))); line-height: 1.04; }
  /* the number of the slide, on its lower edge */
  .wfd-on [data-slide]::after { content: attr(data-n); position: absolute; inset: auto 60px 20px auto; font: 500 13px/1 var(--font-body); font-variant-numeric: tabular-nums; color: var(--quiet); }

  /* a word of the style parts the heading from its proof */
  :root[data-rule="line"] [data-slide]:not([data-layout]) > :is(h1, h2):first-child { max-width: none; padding-block-end: 14px; border-block-end: 1px solid var(--quiet); }
  :root[data-rule="box"] [data-slide]:not([data-layout]) { box-shadow: inset 0 0 0 1px var(--line); }
  :root[data-rule="band"] [data-slide]:not([data-layout]) { border-block-start: 10px solid var(--accent); padding-block-start: 38px; }

  /* the layouts */
  [data-slide]:is([data-layout="title"], [data-layout="section"]) { justify-content: flex-end; padding-block-end: 74px; }
  [data-slide]:is([data-layout="title"], [data-layout="section"]) :is(h1, h2) { max-width: 15em; font-size: calc(68px * (.5 + .5 * var(--head-scale))); line-height: 1.02; letter-spacing: -.024em; }
  [data-slide]:is([data-layout="title"], [data-layout="section"]) :is(h1, h2) + p { max-width: 30em; margin-block-start: 18px; font-size: 1.2em; }
  [data-slide]:is([data-layout="title"], [data-layout="section"]) > :is(small, .source):last-child { margin-block-start: 26px; padding: 0; }
  [data-slide][data-layout="title"] > :first-child:is(h1, h2) { border: 0; }
  [data-slide][data-layout="section"], :root[data-rule="band"] [data-slide][data-layout="title"] { --quiet: color-mix(in oklab, var(--on-accent) 82%, var(--accent)); --line: color-mix(in oklab, var(--on-accent) 30%, var(--accent)); background: var(--accent); color: var(--on-accent); }
  [data-slide][data-layout="split"] { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.18fr); grid-auto-rows: min-content; column-gap: 48px; align-content: start; }
  [data-slide][data-layout="split"] > * { grid-area: auto; }
  [data-slide][data-layout="split"] > :is(h1, h2) { grid-column: 1 / -1; }
  [data-slide][data-layout="split"] > :is(h1, h2) + p { grid-column: 1 / -1; }
  [data-slide][data-layout="split"] > div { margin-block-start: 26px; }
  [data-slide][data-layout="split"] > div > * + * { margin-block-start: 14px; }
  [data-slide][data-layout="quote"] { justify-content: center; padding-inline: 96px; }
  [data-slide][data-layout="quote"] blockquote { max-width: 21em; padding: 0; font-size: calc(40px * (.6 + .4 * var(--head-scale))); line-height: 1.2; text-align: start; }
  [data-slide][data-layout="quote"] blockquote :is(footer, cite) { margin-block-start: 22px; font-size: 18px; }
  [data-slide][data-layout="number"] { justify-content: center; }
  [data-slide][data-layout="number"] > :is(strong, b):first-of-type { display: block; font: var(--head-weight) calc(190px * (.6 + .4 * var(--head-scale)))/.92 var(--font-head); letter-spacing: -.045em; color: var(--accent); font-variant-numeric: lining-nums; }
  [data-slide][data-layout="number"] > :is(strong, b) + * { margin-block-start: 22px; font-size: 1.35em; max-width: 26em; }
  [data-slide][data-layout="full"] { padding: 0; }
  [data-slide][data-layout="full"] > figure, [data-slide][data-layout="full"] > :is(img, video, picture) { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; outline: 0; border-radius: 0; }
  [data-slide][data-layout="full"] :is(img, video) { width: 100%; height: 100%; max-height: none; object-fit: cover; border-radius: 0; }
  [data-slide][data-layout="full"] > :is(h1, h2) { position: absolute; inset: auto auto 44px 44px; max-width: 17em; padding: 16px 22px; background: var(--ground); color: var(--ink); }

  /* what comes with a press */
  .wfd-on [data-slide] [data-step] { transition: opacity var(--turn, 0s) ease, translate var(--turn, 0s) cubic-bezier(.22, .8, .24, 1); }
  .wfd-on [data-slide] [data-step][data-wait] { opacity: 0; translate: 0 var(--rise, 0px); visibility: hidden; }

  /* the place of the deck when no viewer stands around it, and the notes */
  .wfd-bar { position: fixed; z-index: 5; inset: auto 0 10px; display: flex; justify-content: center; align-items: center; gap: 2px; width: max-content; margin: auto; padding: 0 4px; border-radius: 99px; background: var(--surface); color: var(--ink); box-shadow: 0 0 0 1px var(--line), 0 6px 20px -8px rgb(0 0 0 / 40%); font: 600 14px/1 var(--font-body); font-variant-numeric: tabular-nums; }
  .wfd-bar button { display: grid; place-items: center; width: 44px; height: 44px; min-height: 0; margin: 0; padding: 0; border: 0; border-radius: 99px; background: none; box-shadow: none; color: inherit; }
  .wfd-bar button:disabled { opacity: .35; } .wfd-bar svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
  .wfd-notes { position: fixed; z-index: 4; inset: auto 0 0; max-height: 42%; overflow: auto; padding: 18px 24px 66px; background: var(--surface); color: var(--ink); border-block-start: 3px solid var(--accent); font: 400 17px/1.5 var(--font-body); white-space: pre-line; }
  .wfd-said { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }

  @media print {
    :root:not(#wf):has([data-slide]) { font-size: calc(106.25% * var(--text-scale)); background: none; border: 0; }
    :root:not(#wf) body:has([data-slide]) { display: block; position: static; overflow: visible; background: none; padding: 0; }
    .wfd-on [data-slide] { position: relative; left: 0; top: 0; transform: none; visibility: visible; opacity: 1; break-after: page; break-inside: avoid; transition: none; }
    .wfd-on [data-slide]:last-of-type { break-after: auto; }
    .wfd-on [data-slide] [data-step][data-wait] { opacity: 1; translate: none; visibility: visible; }
    .wfd-bar, .wfd-notes, .wfd-said { display: none !important; }
  }
}`;

  // How long a turn takes, and how far the slide moves: by the pace of the style.
  const PACE = { still: [0.2, 0], measured: [0.42, 22], conveyed: [0.46, 60], crisp: [0.18, 12], stamped: [0.12, 0], cinematic: [0.85, 0], focused: [0.5, 10], hand: [0.36, 26], printed: [0.3, 34], springy: [0.44, 40] };
  const calmed = matchMedia('(prefers-reduced-motion: reduce)');
  const pace = () => {
    const m = root.dataset.motion; const [turn, far] = PACE[root.dataset.pace] ?? PACE.measured;
    const off = calmed.matches || m === 'off';
    root.style.setProperty('--turn', off ? '0s' : `${m === 'full' ? turn : Math.min(turn, 0.34)}s`);
    root.style.setProperty('--far', off ? '0px' : `${m === 'full' ? far : Math.min(far, 14)}px`);
    root.style.setProperty('--rise', off ? '0px' : m === 'full' ? '12px' : '5px');
  };

  // ------------------------------------------------------------ sizes

  const scale = () => root.style.setProperty('--deck', String(Math.max(0.05, Math.min(innerWidth / W, innerHeight / H))));
  const told = new Set();
  /** Draw a slide smaller until all of it is on the sheet. */
  const fit = (s) => {
    // The slide itself hides what runs over, and its scroll size still tells how much that is.
    const over = () => s.scrollHeight > s.clientHeight + 1 || s.scrollWidth > s.clientWidth + 1;
    s.style.removeProperty('--fit');
    if (s.dataset.layout === 'full' || !over()) return;
    let low = SMALLEST; let high = 1;
    s.style.setProperty('--fit', String(low));
    if (over()) {
      if (!told.has(s)) { told.add(s); const e = new Error(`Slide ${slides.indexOf(s) + 1} (“${titleOf(s, slides.indexOf(s))}”) holds more than one slide can show: split it or cut it.`); if (typeof reportError === 'function') reportError(e); else console.error(e.message); }
      return;
    }
    for (let i = 0; i < 6; i += 1) { const mid = (low + high) / 2; s.style.setProperty('--fit', String(mid)); if (over()) high = mid; else low = mid; }
    s.style.setProperty('--fit', low.toFixed(3));
  };
  const fitAll = () => { for (const s of slides) fit(s); };

  // ------------------------------------------------------------ moving

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const paint = () => {
    slides.forEach((s, i) => {
      s.dataset.at = i === at ? 'now' : i < at ? 'before' : 'after'; s.inert = i !== at;
      stepsOf(s).forEach((group, k) => { for (const e of group) e.toggleAttribute('data-wait', i === at ? k >= step : i > at); });
    });
    if (count) { count.said.textContent = `${at + 1} / ${slides.length}`; count.back.disabled = at === 0 && (step === 0 || whole); count.next.disabled = at === slides.length - 1 && step >= stepsOf(slides[at]).length; }
    if (notes) notes.textContent = noteOf();
  };
  const show = (i, k, still = false) => {
    const was = at; at = clamp(Math.round(i) || 0, 0, slides.length - 1); step = Math.min(k, stepsOf(slides[at]).length); whole = k === Infinity;
    root.classList.toggle('wfd-still', still || Math.abs(at - was) > 1);
    paint();
    if (at === was) return;
    if (live) live.textContent = `Slide ${at + 1} of ${slides.length}: ${titleOf(slides[at], at)}`;
    for (const fn of listeners) { try { fn(at); } catch (e) { console.error(e); } }
  };
  /** Go to a slide with all its parts: who jumps there has not pressed for each of them. */
  const go = (i) => { setup(); if (slides.length) show(i, Infinity); };
  const next = () => { if (step < stepsOf(slides[at]).length) show(at, step + 1); else if (at < slides.length - 1) show(at + 1, 0); };
  /** Take back the last press. A slide that came with all its parts goes away as a whole too. */
  const back = () => { if (step > 0 && !whole) show(at, step - 1); else if (at > 0) show(at - 1, Infinity); };

  let notes = null;
  const noteOf = () => squash(slides[at].querySelector('[data-notes]')?.textContent) || 'This slide has no notes.';
  const toggleNotes = () => { if (notes) { notes.remove(); notes = null; return; } notes = D.createElement('div'); notes.className = 'wfd-notes'; notes.setAttribute('role', 'note'); notes.textContent = noteOf(); D.body.append(notes); };

  // ------------------------------------------------------------ keys, taps and swipes

  const BUSY = 'a,button,input,select,textarea,summary,label,video,audio,dialog,[contenteditable]:not([contenteditable="false"]),[role="button"],[role="slider"],[tabindex],wf-ask,wf-tune,wf-check,wf-board,wf-sheet,wf-lanes';
  const keys = (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !slides.length) return;
    const t = e.target.closest?.(BUSY); if (t) return;
    const run = { ArrowRight: next, ArrowDown: next, PageDown: next, ' ': e.shiftKey ? back : next, ArrowLeft: back, ArrowUp: back, PageUp: back, Home: () => show(0, 0), End: () => go(slides.length - 1), n: toggleNotes, N: toggleNotes }[e.key];
    if (!run) return;
    e.preventDefault(); run();
  };
  let from = null;
  const pointing = () => /comment|inspect/.test(root.dataset.wfMode ?? '');
  const down = (e) => { from = e.isPrimary && e.button === 0 && !pointing() && !e.target.closest(BUSY) ? { x: e.clientX, y: e.clientY, t: e.timeStamp } : null; };
  const up = (e) => {
    const f = from; from = null; if (!f || pointing()) return;
    const x = e.clientX - f.x; const y = e.clientY - f.y;
    if (e.pointerType !== 'mouse' && Math.abs(x) > 36 && Math.abs(x) > 1.4 * Math.abs(y)) { if (x < 0) next(); else back(); return; }
    // A short press turns the slide too. A press that chose words does not.
    if (Math.hypot(x, y) < 8 && e.timeStamp - f.t < 500 && (getSelection()?.isCollapsed ?? true)) { if (e.clientX < innerWidth * 0.28) back(); else next(); }
  };

  // ------------------------------------------------------------ start

  const NS = 'http://www.w3.org/2000/svg';
  const button = (name, d, run) => { const b = D.createElement('button'); b.type = 'button'; b.setAttribute('aria-label', name); const s = D.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); const p = D.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); b.append(s); b.addEventListener('click', run); return b; };
  function setup() {
    if (ready || !D.body || D.readyState === 'loading') return;
    slides = found(); if (!slides.length) return;
    ready = true; root.classList.add('wfd-on', 'wfd-still');
    slides.forEach((s, i) => { s.dataset.n = String(i + 1); s.setAttribute('role', 'group'); s.setAttribute('aria-roledescription', 'slide'); s.setAttribute('aria-label', `${i + 1} of ${slides.length}: ${titleOf(s, i)}`); });
    live = D.createElement('div'); live.className = 'wfd-said'; live.setAttribute('aria-live', 'polite'); D.body.append(live);
    // The viewer has the line of the slides. A deck that is open on its own gets a small bar.
    if (window.parent === window) { const bar = D.createElement('div'); bar.className = 'wfd-bar'; count = { said: D.createElement('span'), back: button('Slide before', 'M15 5l-7 7 7 7', back), next: button('Next slide', 'M9 5l7 7-7 7', next) }; bar.append(count.back, count.said, count.next); D.body.append(bar); }
    const start = Number(/^#(\d+)$/.exec(location.hash)?.[1]) || 1;
    at = clamp(start - 1, 0, slides.length - 1); step = 0;
    scale(); pace(); paint(); fitAll();
    addEventListener('resize', scale); calmed.addEventListener('change', pace);
    new MutationObserver(() => { pace(); requestAnimationFrame(fitAll); }).observe(root, { attributes: true, attributeFilter: ['data-motion', 'data-pace', 'data-style'] });
    D.fonts?.ready.then(fitAll); addEventListener('load', fitAll);
    // Text that the person edits can become longer than its slide.
    let wait = 0; D.addEventListener('input', (e) => { const s = e.target.closest?.('[data-slide]'); if (s) { clearTimeout(wait); wait = setTimeout(() => fit(s), 200); } });
    D.addEventListener('keydown', keys); D.body.style.touchAction = 'pan-y pinch-zoom';
    D.body.addEventListener('pointerdown', down); D.body.addEventListener('pointerup', up); D.body.addEventListener('pointercancel', () => { from = null; });
    // A new version opens on the slide that the person was reading.
    window.wf?.hot?.snapshot(() => ({ slide: at, title: titleOf(slides[at], at) }));
    window.wf?.hot?.accept((was) => { const same = slides.findIndex((s, i) => titleOf(s, i) === was?.title); show(same >= 0 ? same : Number(was?.slide) || 0, Infinity, true); });
  }

  const style = D.createElement('style'); style.textContent = css; (D.head ?? root).append(style);
  // The bridge reads this object as soon as the page is parsed, and its own listener is the older
  // one. So the object stands from the first moment, and it finds its slides when it is asked.
  Object.defineProperty(window, 'wfDeck', { configurable: true, enumerable: true, value: Object.freeze({
    get titles() { setup(); return found().map(titleOf); },
    get index() { return at; },
    go,
    onMove(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  }) });
  // A page of the kind "deck" with no slide is no deck: the viewer then shows it as a page.
  const begin = () => { setup(); if (!slides.length) delete window.wfDeck; };
  if (D.readyState === 'loading') D.addEventListener('readystatechange', begin, { once: true }); else begin();
})();
