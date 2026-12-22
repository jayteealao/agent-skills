// The viewer: one artifact over the wall. The page stands in a frame with no origin, so the
// viewer never reads it. bridge.js in the page sends where its parts are, and this file draws the
// pins, the cards and the line around it. Each message of the page goes through `messageOf` and
// is untrusted: it moves things on the screen, and it never sends a comment.
W.viewer = (() => {
  'use strict';
  const { L, S, $, $$, A0, BASE, NATURAL, api, local, ic, small, wide, calm, dark, toast, copy } = W;
  const { esc, plural } = L;
  const fresh = () => ({ id: null, st: null, v: null, mode: 'view', cmp: null, at: 50, sel: null, hover: null, insp: null, on: null, marks: new Map(), film: null, slides: null, byVers: false, menu: '', look: null, tried: null, worn: null, high: 0, own: false, sending: false, changed: null, faults: [], narrow: false, draw: null, shapes: [], diffs: null, job: null, loop: false });
  let V = fresh();
  let frame = null; // The frame that shows. `next` is the frame of a version that still loads under it.
  let next = null; let old = null; let turn = 0;
  const post = (f, m) => f?.contentWindow?.postMessage({ wf: 1, ...m }, '*');
  const say = (m) => post(frame, m);

  const ver = (v = V.v) => V.st.versions.find((x) => x.v === v) ?? V.st.versions.at(-1);
  const live = () => V.st.versions.at(-1);
  const drafts = () => V.st.threads.filter((t) => t.state === 'draft');
  const lineKind = () => (V.byVers ? 'versions' : V.film ? 'time' : V.slides ? 'slides' : 'versions');
  const threadNumber = (t) => t.number;
  const lookNow = () => V.tried ?? V.look ?? V.st.look;
  const frameUrl = (v, look = null) => `${BASE}${V.id}/v/${v}/${look ? `?look=${encodeURIComponent(JSON.stringify(look))}` : ''}`;

  // ------------------------------------------------------------ the frame

  function makeFrame(v, cls = '') {
    const f = document.createElement('iframe');
    f.className = cls; f.title = `${V.st.title}, version ${ver(v).n}`; f.setAttribute('sandbox', 'allow-scripts'); f.dataset.v = v;
    f.src = frameUrl(v, V.look); f.style.height = `${V.high || 600}px`;
    return f;
  }
  const mine = (f) => { say({ type: 'mode', mode: V.mode === 'comment' || V.mode === 'inspect' ? V.mode : 'view' }); locate(); if (f && !f.dataset.ready) f.dataset.ready = 1; };
  /** Tell the page which parts to follow: the places of the comments, of the open card and of a change. */
  function locate() {
    const m = V.st.threads.filter((t) => !t.resolved || V.on === t.id).map((t) => ({ id: t.id, anchor: t.anchor }));
    if (V.sel?.anchor) m.push({ id: '#sel', anchor: V.sel.anchor });
    if (V.insp?.anchor) m.push({ id: '#insp', anchor: V.insp.anchor });
    say({ type: 'locate', marks: m });
  }

  /** Go to a version. Its page loads under the one that shows, takes its place when it is ready, and its parts slide there from where they were. */
  function toVersion(v, { ms = 700 } = {}) {
    if (v === V.v && frame) return;
    const from = frame; V.v = v; V.cmp = null; V.changed = null; V.faults = []; const me = ++turn;
    next?.remove(); old = null;
    const f = makeFrame(v, 'next'); next = f; $('.clip').append(f); bar(); lineNow();
    const ready = (parts) => { if (me !== turn) return; frame = f; next = null; f.className = ''; f.style.height = V.own ? '' : `${f.wfHigh || V.high}px`; from?.remove(); V.film = f.wfFilm ?? null; V.slides = f.wfDeck ?? null; V.marks = new Map(); mine(f); if (parts) say({ type: 'enter', parts: parts.parts, hot: parts.hot, ms }); if (V.film && from?.wfFilm) seek(Math.min(from.wfFilm.time, V.film.duration), false); size(); bar(); draw(); };
    f.wfReady = () => { if (!from) { ready(null); return; } let said = false; from.wfShown = (p) => { if (!said) { said = true; ready(p); } }; post(from, { type: 'shown' }); setTimeout(() => { if (!said) { said = true; ready(null); } }, 400); };
    // A page that never says it is ready still gets its turn.
    f.addEventListener('load', () => setTimeout(() => { if (me === turn && next === f) ready(null); }, 1500));
  }

  const FIT = 16 / 9;
  function widthNow() {
    if (V.narrow) return 390;
    const st = V.st;
    if (st.fit) return Math.max(280, Math.min(1500, (A0.clientHeight - (small() ? 230 : 200)) * (V.film ? V.film.width / V.film.height || FIT : FIT)));
    return { page: 860, checklist: 720, dashboard: 1240, diff: 1180, diagram: 1080, chart: 980, sheet: 1400 }[st.kind] ?? 860;
  }
  function size() {
    const sheet = $('.sheet'); if (!sheet || !V.st) return;
    $('.spread').style.setProperty('--mw', `${widthNow()}px`);
    if (!frame) return;
    if (V.st.fit) frame.style.height = `${Math.round(V.st.kind === 'board' || V.st.kind === 'sheet' ? A0.clientHeight - (small() ? 220 : 190) : sheet.clientWidth / FIT)}px`;
    else if (V.own) frame.style.height = `${A0.clientHeight - (small() ? 220 : 190)}px`;
    else frame.style.height = `${frame.wfHigh || V.high || 600}px`;
  }

  function onMessage(e) {
    const f = [frame, next, old].find((x) => x && x.contentWindow === e.source);
    const m = f && L.messageOf(e.data);
    if (!m || !V.st) return;
    const main = f === frame;
    switch (m.type) {
      case 'ready': f.wfReady?.(); if (main) mine(f); break;
      case 'loaded': if (main) locate(); break;
      case 'size': if (m.own) V.own = true; else if (m.height) { f.wfHigh = Math.max(200, m.height); if (main) V.high = f.wfHigh; } if (main) { size(); draw(); } else if (f === old) old.style.height = '100%'; break;
      case 'hover': if (main && (V.mode === 'comment' || V.mode === 'inspect')) { V.hover = m.rect ? m : null; draw(); } break;
      case 'picked': if (main && m.anchor) picked(m); break;
      case 'found': if (main) { V.marks = new Map(m.marks.map((x) => [x.id, x])); draw(); } break;
      case 'goto': if (main && m.rect) scrollTo(m.rect, true); break;
      case 'link': askLink(m.href); break;
      case 'key': if (main) key(m.key, null); break;
      case 'error': if (main && m.message) { if (!V.faults.some((x) => x.message === m.message)) V.faults.push(m); fault(); } break;
      case 'shown': f.wfShown?.(m); break;
      case 'entered': if (main) { V.changed = m.changed[0] ?? null; if (V.changed) { draw(); scrollTo(V.changed.rect, false); setTimeout(() => { V.changed = null; draw(); }, 3400); } } break;
      case 'film': f.wfFilm = m; if (main) { const first = !V.film; V.film = m; size(); bar(); draw(); if (first && !calm() && V.mode === 'view') say({ type: 'film', do: 'play' }); } break;
      case 'tick': if (f.wfFilm) Object.assign(f.wfFilm, m); if (main && V.film) tick(m); break;
      case 'deck': f.wfDeck = m; if (main) { V.slides = m; size(); bar(); } break;
      case 'slide': if (main && V.slides) { V.slides.index = m.index; lineNow(); locate(); } break;
      case 'answer': if (main) answered(m); break;
      // A page reads what it shows while it still loads under the old one, and it asks only once.
      case 'call': call(f, m, f !== old); break;
      case 'texts': f.wfTexts?.(m.parts); break;
      case 'under': f.wfUnder?.(m); break;
      default: break;
    }
  }
  addEventListener('message', onMessage);

  /** A call of the page: the server says whether the artifact may make it. A page that calls without end waits. */
  let calls = [];
  async function call(f, m, writes = true) {
    const reply = (x) => post(f, { type: 'result', id: m.id, ...x }); const now = Date.now(); calls = calls.filter((t) => now - t < 10000);
    if (calls.length >= 120) { reply({ error: { code: 'rate_limited', message: 'too many calls: wait a moment' } }); return; }
    calls.push(now);
    if (m.method === 'download') { if (f !== frame) return; if (!V.st.capabilities.includes('download')) { reply({ error: { code: 'not_granted', message: 'this artifact may not save files' } }); return; } offerFile(m.params); reply({ value: true }); return; }
    if ((!writes || V.v !== live().v) && /set|put|remove/.test(m.method)) { reply({ error: { code: 'read_only', message: 'an older version changes nothing' } }); return; }
    try { reply({ value: (await api(`${V.id}/call`, { method: m.method, params: m.params })).value }); } catch (e) { reply({ error: { code: e.code ?? 'unavailable', message: e.message, current: e.current } }); }
  }
  const offerFile = (p) => { const name = String(p?.name ?? 'file.txt').replace(/[^\w. -]/g, '_').slice(0, 80); toast(`The page wants to save ${name}.`, 'Save', () => save(new Blob([String(p?.text ?? '')], { type: 'text/plain' }), name)); };
  function save(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000); }
  function askLink(href) { const u = L.linkOf(href); if (u) toast(`Open ${u.host || u.pathname}?`, 'Open', () => window.open(u.href, '_blank', 'noopener,noreferrer')); }

  // ------------------------------------------------------------ open and close

  async function show(id, { still = false, v = null } = {}) {
    let st;
    try { st = await api(`${id}/state.json`); } catch (e) { toast(e.status === 404 ? 'That artifact is not in this project.' : e.message); history.replaceState(null, '', location.pathname); return; }
    const was = V.id; const from = () => (was ? $('#viewer .sheet') : $(`#room [data-open="${CSS.escape(id)}"]`)?.parentElement.querySelector('.fr0'));
    const change = () => {
      teardown(); V = Object.assign(fresh(), { id, st, v: v ?? st.versions.at(-1).v, high: 0 });
      const kept = local.get(`write:${id}`); if (kept?.text && kept.anchor) { V.sel = kept; V.mode = 'comment'; }
      build(); tint(); if (location.hash.slice(1) !== id) history.replaceState(null, '', `#${id}`);
    };
    if (still) change(); else await W.vt(from, change, () => $('#viewer .sheet'));
    const item = S.items.find((a) => a.id === id); if (item?.isNew) { item.isNew = false; api(`${id}/seen`, {}).catch(() => {}); W.shell(); }
  }
  function teardown() { turn += 1; frame = null; next = null; old = null; $('#viewer').innerHTML = ''; }
  function close() {
    if (!V.id) return; const id = V.id; const pick = () => $(`#room .open[data-open="${CSS.escape(id)}"]`)?.parentElement.querySelector('.fr0');
    W.vt(() => $('#viewer .sheet'), () => { teardown(); V = fresh(); $('#viewer').hidden = true; $('#room').inert = false; $('#shell').inert = false; history.replaceState(null, '', location.pathname); W.wall(); W.shell(); const e = pick(); if (e) { const r = e.getBoundingClientRect(); const a = A0.getBoundingClientRect(); if (r.bottom > a.bottom - 40 || r.top < a.top + 60) e.closest('.work').scrollIntoView({ block: 'center' }); } $(`#room .open[data-open="${CSS.escape(id)}"]`)?.focus({ preventScroll: true }); }, pick);
  }

  /** The parts that stand still while the page is open. The frame is made once, and never by a redraw. */
  function build() {
    const X = $('#viewer'); X.hidden = false; $('#room').inert = true; $('#shell').inert = true;
    X.className = 'viewer'; X.innerHTML = '<main class="stage"><div class="spread"><div class="pane"><div class="sheet"><div class="clip" id="pg"></div></div></div><div class="margin" id="margin" hidden></div><div class="layer" id="layer"></div></div></main><header class="top"></header><div id="under"></div>';
    $('.stage').addEventListener('scroll', onScroll, { passive: true });
    frame = makeFrame(V.v); $('.clip').append(frame); $('.spread').classList.toggle('fit', V.st.fit);
    redraw(); size();
  }
  let lastY = 0;
  function onScroll(e) { const y = e.target.scrollTop; const X = $('#viewer'); if (y > lastY + 4 && y > 90 && !drafts().length && V.mode === 'view') X.classList.add('reading'); else if (y < lastY - 4 || y < 60) X.classList.remove('reading'); lastY = y; }
  function redraw() {
    const X = $('#viewer'); X.classList.toggle('talking', V.mode === 'comment' || V.mode === 'inspect'); X.classList.toggle('looking', V.mode === 'look');
    head(); bar(); draw();
  }
  function head() {
    const d = drafts().length; const l = S.items.length > 1; const to = V.st.listener.state; const waits = V.st.threads.filter((t) => t.state === 'sent' || t.state === 'read'); const seen = waits.some((t) => t.state === 'read');
    $('.top').innerHTML = `<div class="isl ttl"><button class="ib" data-act="back" aria-label="Back to Artifacts">${ic('back')}</button><h1>${esc(V.st.title)}</h1></div>
      <div class="isl">${waits.length ? `<span class="busy" role="status"><span class="pill${to === 'none' && !seen ? '' : ' ok'}">${seen ? (to === 'none' ? 'Seen' : 'Working') : to === 'none' ? 'Waits' : 'Sent'}</span></span>` : ''}${l ? `<button class="ib pn" data-go="-1" aria-label="The one before">${ic('back')}</button><button class="ib pn" data-go="1" aria-label="The next one">${ic('fwd')}</button>` : ''}<button class="ib" data-vmenu="more" aria-label="More" aria-expanded="${V.menu === 'more'}">${ic('more')}</button>${d ? `<button class="go" data-act="send" ${V.sending ? 'disabled' : ''}>${V.sending ? 'Sending' : `Send ${plural(d, 'comment')}`}</button>` : ''}</div>`;
  }
  /** The room takes the light of the page. */
  async function tint(look = lookNow()) {
    const id = V.id; const key = JSON.stringify([look, dark()]);
    if (!tint.held.has(key)) tint.held.set(key, api(`look.json?scheme=${dark() ? 'dark' : 'light'}&look=${encodeURIComponent(JSON.stringify(look))}`).catch(() => null));
    const w = await tint.held.get(key); if (!w || V.id !== id) return; V.worn = w; if (V.mode === 'look') trayNow();
    const dk = w.dark || dark(); const white = dk ? '#0b0c0f' : '#e6e8ec'; const X = $('#viewer');
    X.style.cssText = `color-scheme:${dk ? 'dark' : 'light'};--sheet:${w.ground};--room:color-mix(in oklab, color-mix(in oklab, ${dk && !w.dark ? '#14161b' : w.ground} ${dk ? 80 : 92}%, ${w.accent}) ${dk ? 62 : 58}%, ${white})`;
  }
  tint.held = new Map();

  // ------------------------------------------------------------ the line

  function bar() {
    const U = $('#under'); if (!U) return; if (V.mode === 'look') { if (!$('.tray')) U.innerHTML = tray(); return; }
    const k = lineKind(); const n = V.st.versions.length; const at = V.st.versions.findIndex((x) => x.v === V.v); const timed = V.film || V.slides;
    const modes = [['view', 'View'], ['comment', 'Comment'], ['look', 'Look']];
    const tools = V.mode === 'comment' ? `<div class="tools" role="group" aria-label="Draw">${[['pen', 'Draw by hand'], ['box', 'Draw a box'], ['arrow', 'Draw an arrow']].map(([t, name]) => `<button class="ib" data-draw="${t}" aria-pressed="${V.draw === t}" aria-label="${name}" title="${name}" ${V.draw === t ? 'style="background:var(--accent-soft)"' : ''}>${ic(t)}</button>`).join('')}</div>` : '';
    U.innerHTML = `<div class="bar"><div class="modes" role="group" aria-label="Mode">${modes.map(([m, t]) => `<button class="tb${V.mode === m ? ' act' : ''}" aria-pressed="${V.mode === m}" data-mode="${m}">${t}</button>`).join('')}</div>${tools}
      ${k === 'time' ? `<button class="ib" id="playb" data-act="play" aria-label="Play or pause">${ic(V.film.playing ? 'pause' : 'play')}</button>` : ''}${k === 'slides' ? `<button class="ib" data-slide="-1" aria-label="Slide before">${ic('back')}</button>` : ''}
      <div class="lb"><div class="lt0"><b id="lab"></b><span id="lab2"></span></div>${line(k, n, at)}</div>
      ${k === 'slides' ? `<button class="ib" data-slide="1" aria-label="Next slide">${ic('fwd')}</button>` : ''}
      ${k === 'versions' && (at > 0 || V.cmp) && !V.st.fit ? `<button class="tb${V.cmp ? ' act' : ''}" data-act="cmp" aria-pressed="${Boolean(V.cmp)}">${V.cmp ? 'Stop' : 'Compare'}</button>` : ''}
      ${k === 'time' && (V.film.knobs.length || V.film.cuts.length > 1) ? `<button class="ib" data-vmenu="knobs" aria-label="Change the film" title="Change the film" aria-expanded="${V.menu === 'knobs'}">${ic('knobs')}</button>` : ''}
      ${k === 'time' ? `<button class="ib" data-act="loop" aria-pressed="${V.loop}" aria-label="Play again and again" title="Play again and again" ${V.loop ? 'style="background:var(--accent-soft)"' : ''}>${ic('loop')}</button>` : ''}
      ${timed ? `<button class="ib" data-act="vers" aria-pressed="${V.byVers}" title="${V.byVers ? 'Back' : 'Versions'}" aria-label="${V.byVers ? 'Back' : 'Show the versions'}">${ic(V.byVers ? 'play' : 'hist')}</button>` : ''}</div>${V.menu === 'knobs' ? knobs() : ''}`;
    lineNow();
  }
  function line(k, n, at) {
    if (k === 'versions') {
      // While the agent works on a comment, the line runs ahead to the version that is not there yet.
      const pend = V.st.threads.some((t) => t.state === 'read' || (t.state === 'sent' && V.st.listener.state !== 'none')); const N = Math.max(1, n - 1 + (pend ? 1 : 0)); const x = (i) => (n === 1 && !pend ? 0 : i / N);
      const said = new Set(V.st.versions.filter((v) => v.answers.length).map((v) => v.v)); V.st.threads.forEach((t) => t.answers.forEach((a) => a.version && said.add(a.version)));
      return `<div class="ln glide" data-n="${N}" style="--p:${x(at)}">${V.st.versions.map((v, i) => `<i class="stop${i <= at ? ' was' : ''}${said.has(v.v) ? ' ans' : ''}" style="left:${x(i) * 100}%"></i>`).join('')}${pend ? `<i class="pend" style="left:${x(n - 1) * 100}%;right:0"></i>` : ''}<i class="past"></i><input id="line" type="range" min="0" max="${n - 1}" step="1" value="${at}" ${n === 1 ? 'disabled' : ''} aria-label="Version" style="width:calc(${n === 1 ? 0 : (n - 1) / N * 100}% + 22px)"><i class="hd0"></i></div>`;
    }
    if (k === 'time') { const D = V.film.duration || 1; return `<div class="ln segd">${V.film.scenes.map((s) => `<span class="seg0" data-a="${s.start}" data-b="${s.start + s.dur}" style="left:${s.start / D * 100}%;width:calc(${s.dur / D * 100}% - 4px)"><i></i></span>`).join('')}${V.st.threads.filter((t) => t.anchor.t != null).map((t) => `<i class="mk" style="left:${timeOf(t.anchor) / D * 100}%"></i>`).join('')}<input id="line" type="range" min="0" max="${D}" step=".01" value="${V.film.time}" aria-label="Seconds"><i class="hd0"></i></div>`; }
    const T = V.slides.titles; return `<div class="ln segd">${T.map((_, j) => `<span class="seg0" data-s="${j}" style="left:${j / T.length * 100}%;width:calc(${100 / T.length}% - 4px)"><i></i></span>`).join('')}<input id="line" type="range" min="0" max="${Math.max(0, T.length - 1)}" step="1" value="${V.slides.index}" aria-label="Slide"></div>`;
  }
  /** The second of the film for an anchor: the place in its scene, so a longer scene before it moves nothing. */
  const timeOf = (a) => { const s = V.film?.scenes.find((x) => x.id === a.scene); return s ? s.start + Math.min(a.t ?? 0, s.dur) : a.t ?? 0; };
  const sceneNow = () => V.film.scenes.findLast((s) => V.film.time >= s.start - 1e-6) ?? V.film.scenes[0];
  function lineNow() {
    const A = $('#lab'); const B = $('#lab2'); const ln = $('.ln'); if (!A) return; const k = lineKind(); const v = ver();
    A.textContent = V.mode === 'comment' && !V.sel ? (V.draw ? 'Draw on the page' : 'Press what you want to change') : V.mode === 'inspect' ? 'Press a part to see its values' : k === 'versions' ? (V.cmp ? `v${ver(V.cmp).n} beside v${v.n}` : v.note || `Version ${v.n}`) : k === 'time' ? sceneNow()?.title ?? '' : V.slides.titles[V.slides.index] || `Slide ${V.slides.index + 1}`;
    B.textContent = k === 'versions' ? (V.st.versions.length === 1 ? `one version, ${L.ago(v.at)}` : `v${v.n}, ${L.ago(v.at)}`) : k === 'time' ? `${V.film.time.toFixed(1)} of ${V.film.duration.toFixed(1)} s` : `${V.slides.index + 1} of ${V.slides.titles.length}`;
    if (k === 'time') { ln.style.setProperty('--p', V.film.time / (V.film.duration || 1)); $$('.seg0').forEach((s) => s.style.setProperty('--f', Math.max(0, Math.min(1, (V.film.time - s.dataset.a) / (s.dataset.b - s.dataset.a))))); const i = $('#line'); if (i && document.activeElement !== i) i.value = V.film.time; }
    if (k === 'slides') { $$('.seg0').forEach((s) => s.style.setProperty('--f', +s.dataset.s <= V.slides.index ? 1 : 0)); const i = $('#line'); if (i) i.value = V.slides.index; }
  }
  function tick(m) { const was = V.film.playing; Object.assign(V.film, { time: m.time, playing: m.playing }); if (was !== m.playing) { const b = $('#playb'); if (b) b.innerHTML = ic(m.playing ? 'pause' : 'play'); if (!m.playing && V.loop && m.time >= V.film.duration - 0.05) say({ type: 'film', do: 'seek', t: 0 }), say({ type: 'film', do: 'play' }); } lineNow(); }
  const seek = (t, stop = true) => { if (!V.film) return; if (stop) say({ type: 'film', do: 'pause' }); V.film.time = t; say({ type: 'film', do: 'seek', t }); lineNow(); };
  const knobs = () => `<div class="pop knobs" role="dialog" aria-label="Change the film"><h2>Change the film</h2>${V.film.cuts.length > 1 ? `<div class="segs" role="group" aria-label="Length">${V.film.cuts.map((c) => `<button data-cut="${esc(c.id)}">${esc(c.label)}</button>`).join('')}</div>` : ''}${V.film.knobs.map((k) => `<label>${esc(k.label)}${k.type === 'select' || k.options.length ? `<select data-knob="${esc(k.id)}">${k.options.map((o) => `<option value="${esc(o.value)}"${o.value === String(k.value) ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}</select>` : k.type === 'color' ? `<input type="color" data-knob="${esc(k.id)}" value="${esc(k.value)}">` : k.type === 'switch' ? `<input type="checkbox" data-knob="${esc(k.id)}"${k.value ? ' checked' : ''} style="width:22px;height:22px;accent-color:var(--accent-fill)">` : k.type === 'text' ? `<input type="text" data-knob="${esc(k.id)}" value="${esc(k.value)}">` : `<input type="range" data-knob="${esc(k.id)}" min="${k.min ?? 0}" max="${k.max ?? 100}" step="${k.step || 1}" value="${esc(k.value)}">`}</label>`).join('')}<div class="cm-a"><button class="go" data-act="keepknobs">Ask for these values</button><button class="plain" data-act="shutmenu">Close</button></div></div>`;

  // ------------------------------------------------------------ comments beside their subject

  const hasMargin = () => wide() && V.mode !== 'look' && (V.cmp ? Boolean(V.diffs) : V.mode === 'comment' || V.mode === 'inspect' || V.st.threads.some((t) => !t.resolved));
  const scale = () => { const r = frame.getBoundingClientRect(); return { r, o: $('#layer').getBoundingClientRect() }; };
  /** A place in the page as a place in the layer over it. */
  const on = (rect) => { const { r, o } = scale(); return { x: r.left - o.left + rect.x, y: r.top - o.top + rect.y, w: rect.w, h: rect.h }; };
  const outline = (r, cls, label) => { const inn = r.y < 40; return `<div class="hov ${cls}${inn ? ' in' : ''}" style="left:${r.x - 4}px;top:${r.y - 4}px;width:${r.w + 8}px;height:${r.h + 8}px">${label ? `<span>${esc(label)}</span>` : ''}</div>`; };
  const pathOf = (s, w, h) => { const p = s.points.map(([x, y]) => [x * w, y * h]); if (s.type === 'box') { const [[a, b], [c, d]] = [p[0], p.at(-1)]; return `M${a} ${b}H${c}V${d}H${a}Z`; } if (s.type === 'arrow') { const [[a, b], [c, d]] = [p[0], p.at(-1)]; const t = Math.atan2(d - b, c - a); const q = (z) => `${c - 16 * Math.cos(t + z)} ${d - 16 * Math.sin(t + z)}`; return `M${a} ${b}L${c} ${d}M${q(.5)}L${c} ${d}L${q(-.5)}`; } return `M${p.map((x) => x.join(' ')).join('L')}`; };
  const drawn = (shapes) => { const { r, o } = scale(); return `<svg class="drawn" style="left:${r.left - o.left}px;top:${r.top - o.top}px;width:${r.width}px;height:${r.height}px">${shapes.map((s) => `<path d="${pathOf(s, r.width, r.height)}"/>`).join('')}</svg>`; };

  const placeName = (a) => a.label || a.key || 'The page';
  const composer = () => `<form class="cm" id="cform"><div class="cm-h"><b>${esc(placeName(V.sel.anchor))}${V.sel.anchor.t != null && V.film ? ` at ${timeOf(V.sel.anchor).toFixed(1)} s` : ''}</b></div>${V.sel.anchor.quote ? `<blockquote>${esc(V.sel.anchor.quote.slice(0, 200))}</blockquote>` : ''}<textarea id="ctext" maxlength="4000" aria-label="Your comment" placeholder="What should change?">${esc(V.sel.text ?? '')}</textarea><div class="cm-a"><button class="go" type="submit">${V.sel.reply ? 'Add reply' : V.sel.edit ? 'Keep' : 'Add comment'}</button><button class="plain" type="button" data-act="drop">Cancel</button></div></form>`;
  function card(t) {
    const m = V.marks.get(t.id); const done = t.state === 'answered' && !t.resolved; const open = V.on === t.id || t.state !== 'answered'; const last = t.answers.at(-1); const step = L.stepOf(t);
    const lost = m?.status === 'gone' ? 'This part is not in this version.' : m?.status === 'changed' && t.state !== 'answered' ? 'This part changed since.' : '';
    const words = [t.text, ...t.replies.map((r) => r.text)];
    return `<div class="cm${done ? ' done' : ''}${V.on === t.id ? ' sel' : ''}" data-cm="${esc(t.id)}"><div class="cm-h"><button class="num${done ? ' done' : ''}" data-pin="${esc(t.id)}" style="border:0" aria-label="Comment ${threadNumber(t)}, ${esc(L.stateText(t, { listener: V.st.listener.state }))}">${threadNumber(t)}</button><b>${esc(placeName(t.anchor))}</b><small>${esc(L.stateText(t, { listener: V.st.listener.state }))}</small></div>
      ${t.anchor.quote && open ? `<blockquote>${esc(t.anchor.quote.slice(0, 160))}</blockquote>` : ''}${words.map((x, i) => `<p${i ? ' class="then"' : ''}>${esc(x)}</p>`).join('')}${step && step < 4 ? `<div class="steps4" aria-hidden="true">${[1, 2, 3, 4].map((i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>` : ''}${t.state === 'sent' ? `<small>${esc(V.st.listener.text)}</small>` : ''}${lost ? `<span class="lost">${lost}</span>` : ''}
      ${last ? `<div class="rep"><p>${esc(last.text)}</p></div>` : ''}
      ${t.state === 'draft' && !t.answers.length ? `<div class="cm-a"><button class="lk" data-edit="${esc(t.id)}">Edit</button><button class="lk" data-del="${esc(t.id)}">Delete</button></div>` : open && last ? `<div class="cm-a">${last.version && V.st.versions.some((v) => v.v === last.version) ? `<button class="lk" data-ba="${esc(last.version)}">Before and after</button>` : ''}<button class="lk" data-reply="${esc(t.id)}">Reply</button><button class="lk" data-done="${esc(t.id)}">Close it</button></div>` : ''}</div>`;
  }
  const inspectCard = () => { const s = V.insp.style ?? {}; const row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`; return `<div class="cm"><div class="cm-h"><b>${esc(placeName(V.insp.anchor))}</b></div><dl class="insp">${row('Size', `${Math.round(V.insp.rect?.w ?? 0)} by ${Math.round(V.insp.rect?.h ?? 0)}`)}${row('Text', esc(`${s.font} ${parseFloat(s.size) || ''}, ${s.weight}`))}${row('Colour', esc(s.color))}${row('Ground', esc(s.ground))}${row('Corners', esc(s.radius))}</dl></div>`; };
  const diffCard = () => `<div class="cm"><div class="cm-h"><b>${V.diffs.length ? plural(V.diffs.length, 'change') : 'The words are the same'}</b></div><ul class="diffs">${V.diffs.map((d) => `<li><b>${esc(d.label)}</b>${d.was ? `<del>${esc(d.was)}</del> ` : ''}${d.now ? `<ins>${esc(d.now)}</ins>` : ''}</li>`).join('')}</ul></div>`;

  let queued = 0;
  /** Draw the pins, the outlines and the cards. Many places can change in one moment: it draws once. */
  function draw() { if (!queued) queued = requestAnimationFrame(() => { queued = 0; paint(); }); }
  function paint() {
    const layer = $('#layer'); if (!layer || !V.st || !frame) return;
    const marg = hasMargin(); const M = $('#margin'); if (M.hidden === marg) { M.hidden = !marg; $('.spread').classList.toggle('marg', marg); size(); draw(); return; }
    let h = ''; let wires = '';
    const cards = [];
    const add = (key, html, rect, fixed = false) => cards.push({ key, html, r: rect ? on(rect) : null, fixed });
    if (!V.cmp && V.mode !== 'look') {
      if (V.changed) h += outline(on(V.changed.rect), 'chg', 'Changed');
      if (V.hover && !(V.sel && V.hover.label === V.sel.anchor.label) && !V.draw) h += outline(on(V.hover.rect), '', V.hover.label);
      if (V.sel) { const r = V.marks.get('#sel')?.rect ?? V.sel.rect; if (r) h += outline(on(r), 'pick'); }
      if (V.insp) { const r = V.marks.get('#insp')?.rect ?? V.insp.rect; if (r) h += outline(on(r), 'pick'); }
      const { r: F, o: O } = scale(); const right = F.right - O.left;
      for (const t of V.st.threads) {
        if (t.resolved || (V.sel?.edit === t.id || V.sel?.reply === t.id)) continue;
        // A comment on a film shows near its moment, and one on a deck on its slide.
        const far = (V.film && t.anchor.t != null && Math.abs(timeOf(t.anchor) - V.film.time) > 1.5) || (V.slides && t.anchor.slide != null && t.anchor.slide !== V.slides.index);
        const m = V.marks.get(t.id); const r = far ? null : m?.rect ?? null;
        if (far && V.on !== t.id && t.state === 'answered') continue;
        add(t.id, card(t), r); const c = cards.at(-1);
        if (c.r) { c.px = small() ? Math.min(right - 6, c.r.x + c.r.w) : Math.min(right - 8, c.r.x + c.r.w); c.py = c.r.y + Math.min(c.r.h / 2, 60); h += `<button class="pin${t.state === 'answered' ? ' done' : ''}${V.on === t.id ? ' on' : ''}" data-pin="${esc(t.id)}" aria-label="Comment ${threadNumber(t)}" style="left:${c.px}px;top:${c.py}px"><span>${threadNumber(t)}</span></button>`; }
        if (V.on === t.id && t.anchor.shapes && t.version === V.v) h += drawn(t.anchor.shapes);
      }
      if (V.sel) add('comp', composer(), V.marks.get('#sel')?.rect ?? V.sel.rect, true);
      if (V.insp) add('insp', inspectCard(), V.marks.get('#insp')?.rect ?? V.insp.rect, true);
      if (V.shapes.length) h += drawn(V.shapes);
    } else if (V.cmp && V.diffs) add('diff', diffCard(), null);
    if (marg) {
      const have = new Map($$('[data-slot]', M).map((e) => [e.dataset.slot, e])); const keep = new Set();
      for (const c of cards) {
        keep.add(c.key); let e = have.get(c.key); if (!e) { e = document.createElement('div'); e.dataset.slot = c.key; M.append(e); }
        // The card that the person writes in is not made anew while the cursor is in it.
        const writing = c.key === 'comp' && e.contains(document.activeElement) && e.dataset.of === V.sel.key; if (e.wfHtml !== c.html && !writing) { e.innerHTML = c.html; e.wfHtml = c.html; e.dataset.of = V.sel?.key ?? ''; }
        c.e = e.firstElementChild;
      }
      have.forEach((e, k) => { if (!keep.has(k)) e.remove(); });
      const box = cards.map((c) => ({ y: (c.r ? c.r.y + Math.min(c.r.h / 2, 60) : 24) - 24, h: c.e.offsetHeight, fixed: c.fixed })); const tops = L.stack(box); const mx = M.getBoundingClientRect().left - $('#layer').getBoundingClientRect().left;
      cards.forEach((c, i) => { c.e.style.top = `${tops[i]}px`; if (!c.r) return; const t = V.st.threads.find((x) => x.id === c.key); const sx = c.px ? c.px + 10 : c.r.x + c.r.w + 4; const sy = c.py ?? c.r.y + Math.min(c.r.h / 2, 60); const ey = tops[i] + 24; const k = Math.max(12, (mx - sx) / 2); wires += `<path d="M${sx} ${sy}C${sx + k} ${sy} ${mx - k} ${ey} ${mx} ${ey}" fill="none" stroke="${t?.state === 'answered' || c.key === 'insp' ? 'var(--grab)' : 'var(--note)'}" stroke-width="${c.key === V.on || c.fixed ? 2.5 : 1.5}"/>`; });
      M.style.minHeight = `${cards.length ? Math.max(...cards.map((c, i) => tops[i] + c.e.offsetHeight)) : 0}px`;
    } else M.replaceChildren();
    const ink = $('.ink', layer); layer.innerHTML = `<svg class="w" aria-hidden="true">${wires}</svg>${h}`; if (ink) layer.append(ink); else if (V.draw) inkOn();
    pop(marg ? [] : cards);
    const see = cards.find((c) => c.key === 'comp'); if (see?.r && V.sel.shown !== true) { V.sel.shown = true; scrollTo(V.sel.rect, false, see.e?.offsetHeight ?? 0); }
  }
  /** With no margin, one card shows: beside its pin, or from the bottom on a phone. */
  function pop(cards) {
    let p = $('.pop.cmp'); const c = cards.find((x) => x.key === 'comp') ?? cards.find((x) => x.key === 'insp') ?? cards.find((x) => x.key === 'diff') ?? cards.find((x) => x.key === V.on);
    if (!c) { p?.remove(); return; }
    if (!p) { p = document.createElement('div'); p.className = 'pop cmp'; $('#viewer').append(p); }
    const writing = c.key === 'comp' && p.contains(document.activeElement) && p.dataset.of === V.sel.key;
    if (p.wfHtml !== c.html && !writing) { p.innerHTML = c.html; p.wfHtml = c.html; p.dataset.of = V.sel?.key ?? ''; }
    if (small()) { p.style.cssText = ''; if (c.r && p.dataset.at !== c.key + V.sel?.key) { p.dataset.at = c.key + V.sel?.key; const s = $('.stage'); const y = $('#layer').getBoundingClientRect().top + c.r.y - s.getBoundingClientRect().top; const room = s.clientHeight - p.offsetHeight; if (y + Math.min(c.r.h, 90) > room - 16 || y < 60) s.scrollBy({ top: y - Math.max(66, (room - Math.min(c.r.h, 200)) / 2), behavior: calm() ? 'auto' : 'smooth' }); } return; }
    const O = $('#viewer').getBoundingClientRect(); const Y = $('#layer').getBoundingClientRect(); const r = c.r ?? { x: 0, y: 40, w: 0, h: 0 }; const x = Math.max(12, Math.min(O.width - 352, Y.left - O.left + r.x + Math.min(r.w, 380) - 40)); let y = Y.top - O.top + r.y + r.h + 12; if (y + p.offsetHeight > O.height - 90) y = Math.max(70, Y.top - O.top + r.y - p.offsetHeight - 14);
    p.style.left = `${x}px`; p.style.top = `${Math.min(y, O.height - 90 - p.offsetHeight)}px`;
  }
  /** Bring a part of the page into sight, above the bar and below the top. */
  function scrollTo(rect, always, extra = 0) {
    const s = $('.stage'); if (!s || !frame || !rect) return; const y = frame.getBoundingClientRect().top - s.getBoundingClientRect().top + rect.y; const h = Math.max(Math.min(rect.h, 160), extra); const low = s.clientHeight - 110;
    if (always || y < 70 || y + h > low) s.scrollBy({ top: always ? y - 90 : y < 70 ? y - 90 : y + h - low, behavior: calm() ? 'auto' : 'smooth' });
  }
  function fault() { $('.fault')?.remove(); if (!V.faults.length || V.mode === 'look') return; const e = document.createElement('div'); e.className = 'fault'; e.innerHTML = `${V.faults.length === 1 ? 'Something in this page failed' : `${V.faults.length} things in this page failed`}: ${esc(V.faults[0].message.slice(0, 140))}<button data-act="report">Tell the agent</button>`; $('.sheet').append(e); }

  // ------------------------------------------------------------ writing a comment

  const newId = () => `c-${[...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
  const keep = () => local.set(`write:${V.id}`, V.sel ? { anchor: V.sel.anchor, rect: V.sel.rect, text: V.sel.text, id: V.sel.id, key: V.sel.key } : null);
  function picked(m) {
    if (V.mode === 'inspect') { V.insp = m; locate(); draw(); return; }
    if (V.mode !== 'comment') return;
    if (V.film?.playing) say({ type: 'film', do: 'pause' });
    const id = newId(); V.sel = { anchor: m.anchor, rect: m.rect, text: V.sel?.edit || V.sel?.reply ? '' : V.sel?.text ?? '', id, key: id }; V.on = null; keep(); locate(); lineNow(); paint(); focusText();
  }
  const focusText = () => { paint(); const t = $('#ctext'); if (t) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); } };
  async function change(body) { const r = await api(`${V.id}/comments`, body); if (V.id === r.state.id) { V.st = r.state; locate(); redraw(); } return r; }
  async function submit(form) {
    if (form.id !== 'cform' || !V.sel) return; const sel = V.sel; const text = $('#ctext').value.trim(); if (!text) { $('#ctext').focus(); return; }
    $('.go', form).disabled = true;
    try {
      if (sel.edit) await change({ do: 'text', thread: sel.edit, text }); else if (sel.reply) await change({ do: 'reply', thread: sel.reply, text }); else await change({ do: 'add', thread: sel.id, text, version: V.v, anchor: { ...sel.anchor, ...(V.shapes.length ? { shapes: V.shapes } : {}) } });
      V.sel = null; V.shapes = []; V.draw = null; keep(); V.on = wide() ? null : sel.edit ?? sel.reply ?? sel.id; locate(); redraw();
    } catch (e) { const g = $('.go', form); if (g) g.disabled = false; toast(e.message); }
  }
  async function send() {
    if (V.sending || !drafts().length) return; V.sending = true; head();
    try { const r = await change({ do: 'send' }); if (V.sel && !V.sel.text?.trim()) V.sel = null; V.mode = V.sel ? V.mode : 'view'; mine(); toast(r.delivery?.text ?? 'Sent.'); } catch (e) { toast(e.message, 'Send again', send); }
    V.sending = false; if (V.st) redraw(); W.refresh([]);
  }
  /** An answer that a control of the page proposes. It stands beside the page as a comment that is not sent. */
  async function answered(m) {
    if (!V.st.capabilities.includes('questions') && !V.st.capabilities.includes('tune')) return;
    const id = `a-${[...m.key].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7).toString(16).padStart(8, '0')}`; const text = m.label || m.value; if (!text) return; const t = V.st.threads.find((x) => x.id === id);
    clearTimeout(answered.t?.[id]); (answered.t ??= {})[id] = setTimeout(async () => { try { if (t && t.state !== 'draft') { if ([t.text, ...t.replies.map((r) => r.text)].at(-1) !== text) await change({ do: 'reply', thread: id, text }); } else if (t) await change({ do: 'text', thread: id, text }); else await change({ do: 'add', thread: id, text, version: V.v, from: 'page', anchor: { key: m.key, label: m.key } }); } catch (e) { toast(e.message); } }, 500);
  }

  // Drawing: the shapes are parts of the width and the height of the page, with the name of what lies under each.
  function inkOn() {
    const layer = $('#layer'); const { r, o } = scale(); const d = document.createElement('div'); d.className = 'ink'; d.style.cssText = `left:${r.left - o.left}px;top:${r.top - o.top}px;width:${r.width}px;height:${r.height}px;inset:auto;position:absolute;left:${r.left - o.left}px;top:${r.top - o.top}px`; d.innerHTML = '<svg><path/></svg>'; layer.append(d);
    let pts = null; const at = (e) => { const b = d.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)), Math.max(0, Math.min(1, (e.clientY - b.top) / b.height))]; };
    d.addEventListener('pointerdown', (e) => { d.setPointerCapture(e.pointerId); pts = [at(e)]; });
    d.addEventListener('pointermove', (e) => { if (!pts) return; const p = at(e); if (V.draw === 'pen') { if (pts.length < 190) pts.push(p); } else pts = [pts[0], p]; $('path', d).setAttribute('d', pathOf({ type: V.draw, points: pts.length > 1 ? pts : [pts[0], pts[0]] }, r.width, r.height)); });
    d.addEventListener('pointerup', async () => {
      const b = d.getBoundingClientRect(); const P = pts; pts = null; if (!P || P.length < 2) return; const far = Math.max(...P.map((p) => Math.hypot((p[0] - P[0][0]) * b.width, (p[1] - P[0][1]) * b.height))); if (far < 8) return;
      const type = V.draw; const xs = P.map((p) => p[0]); const ys = P.map((p) => p[1]); const box = { x: Math.min(...xs) * b.width, y: Math.min(...ys) * b.height, w: (Math.max(...xs) - Math.min(...xs)) * b.width, h: (Math.max(...ys) - Math.min(...ys)) * b.height };
      const aim = type === 'arrow' ? [P.at(-1)[0] * b.width, P.at(-1)[1] * b.height] : [box.x + box.w / 2, box.y + box.h / 2];
      const name = await new Promise((ok) => { const t = setTimeout(() => ok(null), 800); frame.wfUnder = (m) => { clearTimeout(t); ok(m.names[0]); }; say({ type: 'under', id: 'ink', points: [aim] }); });
      V.shapes = [...V.shapes, { type, points: P, ...(name?.label ? { on: name.label } : {}) }].slice(-12); V.draw = null; const id = V.sel?.id ?? newId();
      V.sel = { anchor: { key: name?.key ?? '', label: name?.label ? `Drawn on ${name.label}` : 'Drawn on the page', width: Math.round(b.width), ...(V.film ? { scene: sceneNow().id, t: V.film.time - sceneNow().start } : {}), ...(V.slides ? { slide: V.slides.index } : {}) }, rect: box, text: V.sel?.text ?? '', id, key: id }; d.remove(); keep(); locate(); bar(); focusText();
    });
  }

  // ------------------------------------------------------------ the look

  function tray() {
    const l = lookNow(); const w = V.worn; const p = S.list.styles.find((s) => s.id === l.style) ?? S.list.styles[0]; const seg = (k, names) => `<div class="segs">${names.map((n, i) => `<button data-lk="${k}" data-v="${i}" aria-pressed="${(l[k] ?? 1) === i}">${n}</button>`).join('')}</div>`; const swatch = w?.accents ?? [];
    return `<section class="tray" aria-label="Look"><div class="tr-h"><h2>Look<small id="sname">${esc(p.name ?? p.id)}: ${esc(p.line.toLowerCase())}</small></h2><div class="segs" role="group" aria-label="Light or dark">${[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([k, t]) => `<button data-lk="mode" data-v="${k}" aria-pressed="${(l.mode ?? 'auto') === k}">${t}</button>`).join('')}</div>${swatch.length ? `<div class="kn" role="group" aria-label="Accent"><span>Accent</span>${swatch.map((c, i) => `<button class="sw" data-lk="accent" data-v="${i}" aria-pressed="${(l.accent ?? 0) === i}" aria-label="Accent ${i + 1}" style="--c:${esc(c)}"></button>`).join('')}</div>` : ''}<div class="kn"><span>Space</span>${seg('space', ['Tight', 'Normal', 'Airy'])}</div><div class="kn"><span>Text</span>${seg('text', ['Small', 'Normal', 'Large'])}</div><div class="kn"><span>Motion</span>${seg('motion', ['Off', 'Calm', 'Full'])}</div><label class="kn"><span>Corners</span><input id="corners" type="range" min="0" max="24" value="${l.corners ?? w?.corners ?? 4}" aria-label="Corners"></label><button class="plain" data-act="savelook" style="margin-left:auto">Save as my style</button><button class="plain" data-act="reset" ${V.look || V.st.own ? '' : 'disabled'}>Reset</button><button class="go end" data-act="done">Done</button></div>
      <div class="strip">${S.list.styles.map((x) => `<button class="sty" data-lk="style" data-v="${esc(x.id)}" aria-pressed="${l.style === x.id}"><span class="fr0" inert style="display:block"></span><b>${esc(x.name ?? x.id)}</b></button>`).join('')}</div></section>`;
  }
  /** Each tile is this page in that style. The tiles in sight are made first. */
  function fillStrip() {
    const w = small() ? 132 : 158; const natural = V.st.fit ? 1280 : NATURAL[V.st.kind] ?? 860; const h = small() ? 142 : 158; const k = V.st.fit ? h * FIT : w; const id = V.id;
    const see = new IntersectionObserver((rows) => { for (const r of rows) { if (!r.isIntersecting || V.id !== id) continue; see.unobserve(r.target); const box = $('.fr0', r.target); const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.tabIndex = -1; f.title = ''; f.style.cssText = `width:${natural}px;height:${Math.ceil(h / (k / natural))}px;transform:scale(${(k / natural).toFixed(4)})`; f.src = `${frameUrl(V.v, { style: r.target.dataset.v, mode: lookNow().mode })}&bare`; box.append(f); } }, { root: $('.strip'), rootMargin: '0px 400px' });
    $$('.sty').forEach((b) => see.observe(b)); $('.sty[aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }
  let wearing = 0;
  async function wear(look, slow = true) { const me = ++wearing; try { const w = await api(`look.json?look=${encodeURIComponent(JSON.stringify(look))}`); if (me !== wearing || !V.id) return; say({ type: 'look', css: w.css, attrs: w.attrs, slow }); tint(look); } catch (e) { toast(e.message); } }
  function setLook(k, v) {
    const l = { ...lookNow() }; if (k === 'mode' && v === 'auto') delete l.mode; else l[k] = v;
    if (k === 'style') { delete l.accent; delete l.corners; delete l.from; Object.assign(l, S.list.styles.find((s) => s.id === v)?.look); }
    V.look = l; V.tried = null; wear(l); trayNow();
  }
  /** Draw the controls again, and leave the tiles as they are: each holds a loaded page. */
  function trayNow() {
    const t = $('.tray'); if (!t) return; const x = document.createElement('div'); x.innerHTML = tray(); const scroll = $('.tr-h').scrollLeft; const f = document.activeElement?.dataset ?? {}; $('.tr-h').replaceWith($('.tr-h', x)); $('.tr-h').scrollLeft = scroll; const l = lookNow(); $$('.sty').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === l.style)));
    if (f.lk) $(`.tr-h [data-lk="${f.lk}"][data-v="${f.v}"]`)?.focus({ preventScroll: true });
  }
  /** What the person chose over the look that the writer gave: only that is kept. */
  const chosen = (l) => Object.fromEntries(Object.entries(l).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(V.st.base[k])));
  async function done() {
    const l = V.look; mode('view'); if (!l) return;
    const own = chosen(l); try { const r = await api(`${V.id}/look`, { look: Object.keys(own).length ? own : null }); V.st = r.state; V.look = null; W.refresh([]); toast('The look is kept for this artifact.', 'Use it for all', async () => { try { await api(`${V.id}/look`, { look: own, keep: 'default' }); toast('New artifacts start with this look.'); } catch (e) { toast(e.message); } }); } catch (e) { toast(e.message, 'Try again', () => { V.look = l; done(); }); }
  }

  // ------------------------------------------------------------ compare

  async function compare(from, to = V.v) {
    if (to !== V.v) { toVersion(to, { ms: 0 }); }
    V.cmp = from; V.at = 50; V.diffs = null; V.sel = null; V.on = null; V.mode = 'view'; V.byVers = true; $$('.old,.wipe,.tag').forEach((e) => e.remove());
    const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts'); f.title = `Version ${ver(from).n}`; f.src = frameUrl(from, V.look); old = f;
    const box = document.createElement('div'); box.className = 'old'; box.id = 'old'; box.inert = true; box.style.setProperty('--at', '50%'); box.append(f);
    const wipe = document.createElement('div'); wipe.className = 'wipe'; wipe.style.setProperty('--at', '50%'); wipe.innerHTML = `<input id="wipe" type="range" min="0" max="100" value="50" aria-label="Wipe between version ${ver(from).n} and ${ver(to).n}">`;
    $('.sheet').append(box, wipe); $('.sheet').insertAdjacentHTML('beforeend', `<span class="tag a">v${ver(from).n}</span><span class="tag b">v${ver(to).n}</span>`); redraw();
    const words = (x) => new Promise((ok) => { x.wfTexts = ok; post(x, { type: 'texts' }); setTimeout(() => ok(null), 4000); });
    f.wfReady = async () => { const [a, b] = await Promise.all([words(f), words(frame)]); if (V.cmp === from && a && b) { V.diffs = L.wordChanges(a, b); draw(); } };
  }
  function uncompare() { V.cmp = null; V.diffs = null; old = null; $$('.old,.wipe,.tag').forEach((e) => e.remove()); redraw(); }

  // ------------------------------------------------------------ the menu and the files

  function menu() {
    $('.pop.vm')?.remove(); if (V.menu !== 'more') { head(); return; }
    const kinds = V.film ? [['mp4', 'Film as MP4'], ['gif', 'Film as GIF'], ['html', 'One HTML file'], ['sheet', 'Sheet of its scenes'], ['srt', 'Captions']] : V.slides ? [['html', 'One HTML file'], ['pdf', 'Slides as PDF'], ['png', 'This page as a picture']] : [['html', 'One HTML file'], ['png', 'This page as a picture'], ['pdf', 'PDF'], ...(V.st.kind === 'chart' || V.st.kind === 'dashboard' ? [['csv', 'The numbers as CSV'], ['svg', 'Charts as SVG']] : [])];
    const n = live().v !== V.v ? `<button class="one" data-act="restore">Make version ${ver().n} the newest</button>` : '';
    const h = document.createElement('div'); h.className = 'pop lst vm'; h.style.cssText = 'right:12px;top:66px;width:280px;z-index:45;max-height:calc(100% - 90px);overflow:auto';
    h.innerHTML = `<button class="one" data-act="link">Copy the link</button><button class="one" data-act="narrow">${V.narrow ? 'Show at full width' : 'Show at phone width'}</button><button class="one" data-mode="inspect">Inspect a part</button>${n}<button class="one" data-act="template">Save as a template</button><button class="one" data-act="rename">Rename</button><button class="one" data-act="archive">${V.st.archived ? 'Hang it again' : 'Take it off the wall'}</button><h2>Save a file</h2>${kinds.map(([k, t]) => `<button class="one" data-export="${k}">${t}</button>`).join('')}${V.job ? `<div class="job" role="status">${esc(V.job.text)}${V.job.progress != null ? `<progress max="1" value="${V.job.progress}"></progress>` : ''}</div>` : ''}<div class="who">${esc(V.st.workflow ? `Made in ${V.st.workflow}. ` : '')}${esc(V.st.listener.state === 'none' ? 'No session is open in this project now.' : `${W.HOST[V.st.listener.host] ?? 'The agent'} is open in this project.`)}</div>`;
    $('#viewer').append(h); head();
  }
  async function exportFile(kind) {
    if (V.job && !V.job.done) return; const id = V.id; V.job = { text: 'Making the file', progress: null }; menu();
    try {
      let j = (await api(`${id}/export`, { kind, version: V.v, look: lookNow() })).job;
      while (j.state === 'running') { await new Promise((ok) => setTimeout(ok, 900)); j = (await api(`${id}/job.json`)).job; if (V.id === id) { V.job = { text: j.text ?? 'Making the file', progress: j.progress ?? null }; if (V.menu === 'more') menu(); } }
      if (V.id === id) { V.job = null; V.menu = ''; menu(); } if (j.state !== 'done') throw new Error(j.reason || 'The file could not be made.');
      const a = document.createElement('a'); a.href = `${BASE}${id}/export/${encodeURIComponent(j.file)}`; a.download = j.file; a.click(); toast(j.note ? `Saved ${j.file}. ${j.note}` : `Saved ${j.file}.`);
    } catch (e) { if (V.id === id) { V.job = null; if (V.menu === 'more') menu(); } toast(e.message); }
  }

  // ------------------------------------------------------------ what the person does

  function mode(m) {
    if (V.cmp) uncompare(); const was = V.mode; if (was === 'look' && m !== 'look') { V.tried = null; if (V.look) wear(V.look, false); else if (was === 'look') wear(V.st.look, false); $('#under').innerHTML = ''; }
    V.mode = m; V.hover = null; V.insp = null; V.menu = ''; $('.pop.vm')?.remove(); V.draw = null; if (m !== 'comment') { V.sel = null; V.shapes = []; }
    if (V.film?.playing && m !== 'view') say({ type: 'film', do: 'pause' }); mine(); size(); redraw(); if (m === 'look') { fillStrip(); tint(); }
  }
  const ACTS = {
    back: close, send, cmp: () => (V.cmp ? uncompare() : compare(V.st.versions[Math.max(0, V.st.versions.findIndex((x) => x.v === V.v) - 1)].v)), vers: () => { V.byVers = !V.byVers; if (V.cmp) uncompare(); bar(); }, loop: () => { V.loop = !V.loop; bar(); },
    play: () => { if (V.film.playing) say({ type: 'film', do: 'pause' }); else { if (V.film.time >= V.film.duration - 0.05) say({ type: 'film', do: 'seek', t: 0 }); say({ type: 'film', do: 'play' }); } },
    drop: () => { V.sel = null; V.shapes = []; V.draw = null; keep(); locate(); redraw(); }, done, shutmenu: () => { V.menu = ''; bar(); },
    reset: async () => { V.look = null; V.tried = null; try { V.st = (await api(`${V.id}/look`, { look: null })).state; wear(V.st.look); trayNow(); } catch (e) { toast(e.message); } },
    savelook: () => ask('Name of the style', '', async (name) => { await api(`${V.id}/look`, { look: chosen(lookNow()), keep: 'style', name, full: lookNow() }); await W.load(); $('#under').innerHTML = tray(); fillStrip(); toast(`${name} is one of your styles now.`); }),
    link: () => { V.menu = ''; menu(); const at = S.list.phone && !/^https:/.test(location.protocol) ? S.list.phone.replace(/\/$/, '') : location.origin; copy(`${at}${location.pathname}#${V.id}`); },
    narrow: () => { V.narrow = !V.narrow; V.menu = ''; menu(); size(); draw(); }, template: () => { V.menu = ''; menu(); ask('Name of the template', V.st.title, async (name) => { await api(`${V.id}/template`, { name }); await W.load(); toast('Saved. Choose it under Ask for one.'); }); },
    rename: () => { V.menu = ''; menu(); ask('New name', V.st.title, async (title) => { V.st = (await api(`${V.id}/title`, { title })).state; head(); W.refresh([]); }); },
    archive: async () => { const id = V.id; const on = !V.st.archived; try { await api(`${id}/archive`, { archived: on }); await W.load(); if (on) { close(); toast('It is off the wall. Nothing was deleted.', 'Hang it again', async () => { await api(`${id}/archive`, { archived: false }); W.refresh([]); }); } else { V.st.archived = false; V.menu = ''; menu(); } } catch (e) { toast(e.message); } },
    restore: async () => { try { const r = await api(`${V.id}/restore`, { version: V.v }); V.st = r.state; V.menu = ''; menu(); toVersion(live().v); toast(`Version ${live().n} is the same as ${ver(V.v).note.replace(/\D+/g, '') || 'the old one'} again.`); } catch (e) { toast(e.message); } },
    report: async () => { const m = V.faults.map((f) => `${f.kind}: ${f.message}`).join('\n'); try { await change({ do: 'add', thread: newId(), text: `Something in the page failed.\n${m}`, version: V.v, anchor: { label: 'The page' } }); $('.fault')?.remove(); V.faults = []; } catch (e) { toast(e.message); } },
    keepknobs: async () => { const text = $$('[data-knob]').map((i) => `${i.dataset.knob}: ${i.type === 'checkbox' ? i.checked : i.value}`).join('\n'); V.menu = ''; bar(); try { await change({ do: 'add', thread: newId(), text: `Set the film to these values.\n${text}`, version: V.v, anchor: { label: 'The film' } }); } catch (e) { toast(e.message); } },
  };
  /** A small window with one field. */
  function ask(label, value, run) { const O = document.createElement('div'); O.className = 'veil'; O.style.zIndex = 60; O.innerHTML = `<form class="dlg ask" role="dialog" aria-label="${esc(label)}"><h2>${esc(label)}</h2><input class="one" maxlength="80" style="background:var(--sunk);font-size:16px" value="${esc(value)}" aria-label="${esc(label)}"><p class="bad" role="alert" hidden></p><div class="end" style="margin-top:16px"><button type="button" class="plain">Cancel</button><button class="go">Save</button></div></form>`; A0.append(O); const i = $('input', O); i.focus(); i.select(); const shut = () => O.remove(); O.addEventListener('click', (e) => { if (e.target === O || e.target.classList.contains('plain')) shut(); e.stopPropagation(); }); O.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } }); $('form', O).addEventListener('submit', async (e) => { e.preventDefault(); e.stopPropagation(); const t = i.value.trim(); if (!t) return; try { await run(t); shut(); } catch (x) { const b = $('.bad', O); b.hidden = false; b.textContent = x.message; } }); }

  function click(e, b) {
    if (!V.id) return false;
    if (!b) { if (V.menu && !e.target.closest('.pop')) { V.menu = ''; menu(); bar(); } if (V.on && !e.target.closest('.cm,.pop') && !hasMargin()) { V.on = null; draw(); } return false; }
    const d = b.dataset; if (!b.closest('#viewer')) return false;
    if (d.vmenu) { V.menu = V.menu === d.vmenu ? '' : d.vmenu; menu(); bar(); return true; }
    if (d.mode) { mode(d.mode === V.mode && d.mode !== 'view' ? 'view' : d.mode); return true; }
    if (d.draw) { V.draw = V.draw === d.draw ? null : d.draw; $('.ink')?.remove(); bar(); draw(); return true; }
    if (d.go) { const l = S.items.filter((a) => !a.asked).map((a) => a.id); const i = l.indexOf(V.id); show(l[(i + +d.go + l.length) % l.length]); return true; }
    if (d.pin) { const t = V.st.threads.find((x) => x.id === d.pin); V.on = V.on === d.pin ? null : d.pin; if (V.on && V.film && t?.anchor.t != null) seek(timeOf(t.anchor)); if (V.on && V.slides && t?.anchor.slide != null) say({ type: 'slide', index: t.anchor.slide }); const r = V.marks.get(d.pin)?.rect; if (V.on && r) scrollTo(r, false); draw(); return true; }
    if (d.edit || d.reply) { const t = V.st.threads.find((x) => x.id === (d.edit ?? d.reply)); V.mode = 'comment'; V.sel = { anchor: t.anchor, rect: V.marks.get(t.id)?.rect ?? null, text: d.edit ? t.text : '', key: `${t.id}${d.edit ? 'e' : 'r'}`, ...(d.edit ? { edit: t.id } : { reply: t.id }) }; V.on = null; mine(); redraw(); focusText(); return true; }
    if (d.del) { change({ do: 'delete', thread: d.del }).catch((x) => toast(x.message)); V.on = null; return true; }
    if (d.done) { change({ do: 'resolve', thread: d.done }).then(() => toast('Closed.', 'Open it again', () => change({ do: 'reopen', thread: d.done }).catch(() => {}))).catch((x) => toast(x.message)); V.on = null; return true; }
    if (d.ba) { const i = V.st.versions.findIndex((x) => x.v === d.ba); if (i > 0) compare(V.st.versions[i - 1].v, d.ba); return true; }
    if (d.lk) { setLook(d.lk, /^\d+$/.test(d.v) ? +d.v : d.v); return true; }
    if (d.slide) { say({ type: 'slide', index: Math.max(0, Math.min(V.slides.titles.length - 1, V.slides.index + +d.slide)) }); return true; }
    if (d.cut) { say({ type: 'film', do: 'cut', id: d.cut }); return true; }
    if (d.export) { exportFile(d.export); return true; }
    if (d.act && ACTS[d.act]) { ACTS[d.act](); return true; }
    return false;
  }
  function input(t) {
    if (!V.id) return;
    if (t.id === 'ctext') { V.sel.text = t.value; keep(); }
    if (t.id === 'wipe') { V.at = +t.value; $$('.old,.wipe').forEach((x) => x.style.setProperty('--at', `${t.value}%`)); }
    if (t.id === 'corners') { V.look = { ...lookNow(), corners: +t.value }; V.tried = null; clearTimeout(input.t); input.t = setTimeout(() => wear(V.look, false), 60); $('[data-act="reset"]').disabled = false; }
    if (t.dataset.knob) say({ type: 'film', do: 'knob', id: t.dataset.knob, value: t.type === 'range' ? +t.value : t.type === 'checkbox' ? t.checked : t.value });
    if (t.id === 'line') { const k = lineKind(); if (k === 'versions') toVersion(V.st.versions[+t.value].v); else if (k === 'time') seek(+t.value); else say({ type: 'slide', index: +t.value }); }
  }
  // Point at a style to try it on the page; leave it, and the page goes back.
  let over = null; let tryT = 0;
  document.addEventListener('pointermove', (e) => {
    if (!V.id || V.mode !== 'look' || e.pointerType !== 'mouse') return; const s = e.target.closest?.('.sty')?.dataset.v ?? null; if (s === over) return; over = s; clearTimeout(tryT);
    tryT = setTimeout(() => { const kept = V.look ?? V.st.look; V.tried = s && s !== kept.style ? { style: s, mode: kept.mode, space: kept.space, text: kept.text, motion: kept.motion } : null; wear(V.tried ?? kept); const p = S.list.styles.find((x) => x.id === (V.tried ?? kept).style); const n = $('#sname'); if (p && n) n.textContent = `${p.name ?? p.id}: ${p.line.toLowerCase()}`; }, s ? 140 : 70);
  });
  function key(k, e) {
    if (!V.id) return;
    if (k === 'Escape') { if (V.menu) { V.menu = ''; menu(); bar(); } else if (V.sel) ACTS.drop(); else if (V.cmp) uncompare(); else if (V.mode !== 'view') mode('view'); else if (V.on) { V.on = null; draw(); } else close(); return; }
    const c = k.toLowerCase(); if (c === 'c') mode('comment'); else if (c === 'v') mode('view'); else if (c === 'l') mode('look'); else if (k === '/' && !e) { S.menu = 'find'; W.over(); $('#q')?.focus(); }
    else if (k === ' ' && V.film && e?.target?.tagName !== 'BUTTON') { e?.preventDefault(); ACTS.play(); }
    else if (/^Arrow(Left|Right)$/.test(k) && V.mode !== 'look' && e?.target?.id !== 'line') { const by = k === 'ArrowLeft' ? -1 : 1; const K = lineKind(); if (K === 'time') seek(Math.max(0, Math.min(V.film.duration, V.film.time + by * 0.5))); else if (K === 'slides') say({ type: 'slide', index: Math.max(0, Math.min(V.slides.titles.length - 1, V.slides.index + by)) }); else { const i = V.st.versions.findIndex((x) => x.v === V.v) + by; if (V.st.versions[i]) toVersion(V.st.versions[i].v); } }
  }
  /** Something changed on the server. A new version comes in by itself, unless the person writes or looks at an older one. */
  async function changed(ids) {
    if (!V.id || (ids.length && !ids.includes(V.id))) return; const id = V.id; const was = live().v; let st; try { st = await api(`${id}/state.json`); } catch { return; } if (V.id !== id) return;
    const at = V.v === was; V.st = st; const now = live(); const lookNew = JSON.stringify(st.look);
    if (now.v !== was) {
      const n = st.threads.filter((t) => t.answers.some((a) => a.version === now.v)).length; const text = n ? `Version ${now.n} is here. It answers ${plural(n, 'comment')}.` : `Version ${now.n} is here: ${now.note}`; const before = st.versions.at(-2)?.v;
      if (at && !V.sel && V.mode !== 'look' && !V.cmp) { if (!V.film && !V.slides) V.byVers = false; toVersion(now.v, { ms: 1100 }); toast(text, before && !st.fit ? 'Before and after' : null, () => compare(before, now.v)); } else toast(text, 'Show it', () => { if (V.mode === 'look') mode('view'); toVersion(now.v); });
      api(`${id}/seen`, {}).catch(() => {});
    } else if (!V.look && V.mode !== 'look' && changed.look !== lookNew) wear(st.look);
    changed.look = lookNew; if (['data', 'state', 'queries'].some((c) => st.capabilities.includes(c))) push(); locate(); redraw();
  }
  /** The data of the page changed on another device or by the agent: the page reads what it watches again. */
  const push = () => say({ type: 'push', what: 'changed' });
  const resize = (full) => { if (!V.id) return; size(); if (full) { if (V.mode === 'look') tint(); redraw(); } else draw(); };

  return { get open() { return V.id; }, show, close, changed, click, submit, input, key, resize, tint };
})();
