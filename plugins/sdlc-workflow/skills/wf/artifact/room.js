// The room of the artifacts: the hall with the two rooms, the wall, the windows over it, and the
// live channel to the server. viewer.js opens one artifact over the wall. Both use the object `W`.
// Every text of an artifact or a person goes into the page through `esc`.

// eslint-disable-next-line no-var, no-unused-vars
var W = (() => {
  'use strict';
  const L = window.WF_ROOM;
  const { esc, plural } = L;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const A0 = $('#app');
  const REPO = decodeURIComponent(location.pathname.split('/')[2] ?? '');
  const BASE = `/a/${encodeURIComponent(REPO)}/`;
  const small = () => A0.clientWidth < 600;
  const wide = () => A0.clientWidth >= 1100;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  const P = {
    design: '<rect x="3" y="4" width="7" height="16" rx="2"/><rect x="14" y="4" width="7" height="16" rx="2"/>', artifacts: '<rect x="3" y="4" width="18" height="11" rx="2"/><path d="M3 20h8M15 20h6"/>',
    bell: '<path d="M4 13h4l2 3h4l2-3h4"/><path d="M6 5h12l2 8v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5z"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', back: '<path d="m15 18-6-6 6-6"/>', fwd: '<path d="m9 18 6-6-6-6"/>',
    more: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3.4"/>', play: '<path d="M8 5v14l11-7z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="3.6"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    hist: '<path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.500M4 4v4.500h4.500M12 8v4.500l3 1.800"/>', knobs: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', loop: '<path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>',
    pen: '<path d="M4 20l1-4L16 5l3 3L8 19l-4 1z"/>', box: '<rect x="4" y="5" width="16" height="14" rx="1"/>', arrow: '<path d="M5 19 18 6M10 5h9v9"/>',
  };
  const ic = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

  // ------------------------------------------------------------ state and server

  const S = { list: null, items: [], filter: 'all', group: 'new', menu: '', q: '', ask: '', askBad: '', tpl: null, toast: null, screens: null, token: '', boot: null, offline: false };
  /** Read or write. A write carries the token of the server; a new server has a new token, so a refused write is tried once more with it. */
  async function api(path, body = undefined, again = true) {
    let r;
    try {
      r = await fetch(BASE + path, body === undefined ? { cache: 'no-cache' } : { method: 'POST', headers: { 'content-type': 'application/json', 'x-wf-canvas': S.token }, body: JSON.stringify(body) });
    } catch { throw Object.assign(new Error('The server did not answer. What you wrote is kept on this device. Try again in a moment.'), { offline: true }); }
    const j = await r.json().catch(() => null);
    if (r.status === 403 && body !== undefined && again && /token/.test(j?.reason ?? '')) { await load(); return api(path, body, false); }
    if (!r.ok || !j?.ok) throw Object.assign(new Error(j?.reason ? `${j.reason[0].toUpperCase()}${j.reason.slice(1)}.` : `The server answered ${r.status}.`), { code: j?.code, current: j?.current, status: r.status });
    return j;
  }
  async function load() {
    const j = await api(`list.json?scheme=${dark() ? 'dark' : 'light'}`);
    Object.assign(S, { list: j, items: j.items, token: j.writeToken });
    document.title = `${REPO} · Artifacts`;
    return j;
  }
  /** The place on this device for what is not on the server yet. */
  const local = { get: (k) => { try { return JSON.parse(localStorage.getItem(`wf:${REPO}:${k}`)); } catch { return null; } }, set: (k, v) => { try { if (v == null) localStorage.removeItem(`wf:${REPO}:${k}`); else localStorage.setItem(`wf:${REPO}:${k}`, JSON.stringify(v)); } catch { /* private mode */ } } };

  // ------------------------------------------------------------ movement

  /** The page grows out of its frame on the wall, and goes back into it. */
  function vt(from, change, to) {
    if (!document.startViewTransition || calm() || document.hidden) { change(); return Promise.resolve(); }
    const a = from?.(); if (a) a.style.viewTransitionName = 'sheet';
    const t = document.startViewTransition(() => { if (a) a.style.viewTransitionName = ''; change(); const b = to?.(); if (b) b.style.viewTransitionName = 'sheet'; });
    t.ready.catch(() => {});
    return t.finished.catch(() => {}).finally(() => { const b = to?.(); if (b) b.style.viewTransitionName = ''; });
  }
  /** Each frame with a name slides from its old place to its new one. */
  function flip(change, ms = 480) {
    const root = $('#room'); if (calm()) { change(); return; }
    const old = new Map($$('[data-k]', root).map((e) => [e.dataset.k, e.getBoundingClientRect()])); change();
    for (const e of $$('[data-k]', root)) {
      const o = old.get(e.dataset.k); const n = e.getBoundingClientRect();
      if (!o) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms }); else if (Math.abs(o.left - n.left) + Math.abs(o.top - n.top) > 1) e.animate([{ transform: `translate(${o.left - n.left}px,${o.top - n.top}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.3,.9,.25,1)' });
    }
  }

  // ------------------------------------------------------------ the hall

  const waiting = () => S.items.filter((a) => a.isNew || a.drafts || a.asks).length + (S.screens?.length ?? 0);
  function shell() {
    const n = waiting(); const M = S.menu; const design = `/r/${encodeURIComponent(REPO)}/`;
    const rooms = (tag) => `<a href="${esc(design)}"${tag}>${ic('design')}Design</a><a href="#" data-act="home" aria-current="page"${tag}>${ic('artifacts')}Artifacts</a>`;
    $('#shell').innerHTML = `<header class="hall"><div class="isl"><button class="proj" data-menu="proj" aria-label="Project ${esc(REPO)}" aria-expanded="${M === 'proj'}"><span class="logo" aria-hidden="true">${esc((REPO[0] ?? 'w').toUpperCase())}</span><span>${esc(REPO)}</span></button><nav class="rooms" aria-label="Rooms">${rooms('')}</nav></div>
      <div class="isl"><button class="ib" data-act="find" aria-label="Search" title="Search ( / )">${ic('search')}</button><button class="ib" data-menu="you" aria-label="For you, ${n}" title="For you" aria-expanded="${M === 'you'}">${ic('bell')}${n ? '<i class="dot"></i>' : ''}</button><button class="go" data-act="ask">Ask for one</button></div></header>
      <nav class="tabs phn" aria-label="Rooms">${rooms('')}<button data-menu="you" aria-expanded="${M === 'you'}">${ic('bell')}For you${n ? '<i class="dot"></i>' : ''}</button></nav>`;
    const c = $('.rooms [aria-current]'); const r = $('.rooms'); if (c?.offsetWidth) { r.style.setProperty('--x', `${c.offsetLeft}px`); r.style.setProperty('--w', `${c.offsetWidth}px`); }
  }

  // ------------------------------------------------------------ the wall

  const NATURAL = { page: 860, checklist: 720, chart: 900, diagram: 1000, dashboard: 1200, diff: 1100, tool: 760, film: 1280, deck: 1280, board: 1280, sheet: 1280 };
  /** A picture of the page. With no picture yet, the page itself stands there, small and still. */
  const picture = (a, w, h, look = null) => {
    const natural = NATURAL[a.kind] ?? 860;
    return a.thumb && !look ? `<img src="${BASE}${a.id}/thumb.webp?v=${esc(a.v)}&look=${esc(a.lookId)}${dark() ? '&dark' : ''}" alt="" loading="lazy" decoding="async">`
      : `<iframe src="${BASE}${a.id}/v/${esc(a.v)}/?bare${look ? `&look=${encodeURIComponent(JSON.stringify(look))}` : ''}" sandbox="allow-scripts" tabindex="-1" loading="lazy" title="" style="width:${natural}px;height:${Math.ceil(h / w * natural)}px;transform:scale(${(w / natural).toFixed(4)})"></iframe>`;
  };
  function work(a, h) {
    const w = h * a.frame;
    if (a.asked) return `<article class="work ghost" data-k="w-${a.id}" style="width:${w}px"><button class="open" data-ghost="${a.id}" aria-label="${esc(a.title)}. ${esc(a.askText)}"></button><div class="lab"><i></i><b>${esc(a.title)}</b></div><div class="fr0" style="height:${h}px"><p role="status">${esc(a.askText)}</p></div></article>`;
    const mark = a.drafts ? '<i class="draft" title="A comment is not sent"></i>' : a.isNew ? '<i title="New"></i>' : a.live ? '<i class="live" title="Live"></i>' : '';
    return `<article class="work" data-k="w-${a.id}" style="width:${w}px"><button class="open" data-open="${a.id}" aria-label="Open ${esc(a.title)}. ${a.kindName}, version ${a.n}${a.isNew ? ', new' : ''}."></button><div class="lab">${mark}<b>${esc(a.title)}</b><span>${L.ago(a.at)}</span></div><div class="hang">${a.count > 2 ? '<i class="under2"></i>' : ''}${a.count > 1 ? '<i class="under1"></i>' : ''}<div class="fr0" inert style="height:${h}px;background:${esc(a.ground)}">${picture(a, w, h)}</div></div></article>`;
  }
  const sentence = () => L.saying(S.items.filter((a) => !a.asked), { making: S.items.some((a) => a.working) ? 'works' : S.items.some((a) => a.asked) ? 'waits' : null }).map((b) => (b.quiet ? `<em>${esc(b.text)}</em>` : `${b.link ? `<button ${b.open ? `data-open="${b.open}"` : `data-filter="${b.filter}"`}>${esc(b.link)}</button> ` : ''}${esc(b.text)}`)).join(' ');
  function wall() {
    const W0 = Math.min(1680, A0.clientWidth - (small() ? 32 : wide() ? 96 : 56));
    const filters = L.filtersOf(S.items); if (!filters.some(([k]) => k === S.filter)) S.filter = 'all';
    const list = S.items.filter(filters.find((f) => f[0] === S.filter)[2]);
    const flowOf = (a) => a.workflow || 'No workflow';
    const groups = S.group === 'new' ? [['', list]] : [...new Set(list.map(flowOf))].map((f) => [f, list.filter((a) => flowOf(a) === f)]);
    const top = $('.wall')?.scrollTop ?? 0;
    const foot = S.items.length ? `<div class="foot"><div class="isl filters" role="group" aria-label="Show">${filters.map(([k, t]) => `<button class="tb${S.filter === k ? ' on' : ''}" aria-pressed="${S.filter === k}" data-filter="${k}">${t}</button>`).join('')}</div>${S.items.some((a) => a.workflow) ? `<div class="isl grp" role="group" aria-label="Order">${[['new', 'Newest first'], ['flow', 'By workflow']].map(([k, t]) => `<button class="tb${S.group === k ? ' on' : ''}" aria-pressed="${S.group === k}" data-group="${k}">${t}</button>`).join('')}</div>` : ''}</div>` : '';
    $('#room').innerHTML = `<main class="wall"><div class="wall-in"><div class="mhead phn"><b>${esc(REPO)}</b><div><button class="ib" data-act="find" aria-label="Search">${ic('search')}</button><button class="ib" data-act="ask" aria-label="Ask for an artifact">${ic('plus')}</button></div></div><h1 class="say">${sentence()}</h1>${foot}
      ${list.length ? groups.map(([g, l]) => `<section>${g ? `<h2 class="band" data-k="g-${esc(g)}">${esc(g)}</h2>` : ''}${L.rowsOf(l, W0, { lead: !g }).map((r) => `<div class="rowx">${r.items.map((a) => work(a, r.height)).join('')}</div>`).join('')}</section>`).join('') : S.items.length ? '<p class="note-s">Nothing here yet. Press All to see the rest.</p>' : '<p class="empty">Press Ask for one, or type <code>/wf artifact</code> in a session of this project, with a few words about what you want to see.</p>'}</div></main>`;
    const f = $('.foot'); if (f && !small()) $('#room').append(f);
    $('.wall').scrollTop = top;
  }

  // ------------------------------------------------------------ the windows

  const row = (a, t, s) => `<div class="it"><div class="th" inert aria-hidden="true" style="position:relative;background:${esc(a?.ground ?? 'var(--sunk)')}">${a && !a.asked ? picture(a, 52, 40) : ''}</div><span><b>${esc(t)}</b><small>${esc(s)}</small></span><button ${a?.href ? `data-href="${esc(a.href)}"` : `data-open="${a?.id ?? ''}"`} aria-label="${esc(t)}. ${esc(s)}"></button></div>`;
  const screenRow = (s) => row({ href: `/r/${encodeURIComponent(REPO)}/#screen=${encodeURIComponent(s.key)}` }, s.title, 'A screen to approve');
  function over() {
    const O = $('#over'); const a = document.activeElement; const id = a?.id; const sel = a?.selectionStart; const M = S.menu; let h = '';
    if (M === 'you') {
      const rows = [...S.items.filter((x) => x.drafts).map((x) => row(x, x.title, `${plural(x.drafts, 'comment')} not sent`)), ...S.items.filter((x) => x.asks && !x.drafts).map((x) => row(x, x.title, 'Waits for your answer')), ...S.items.filter((x) => x.isNew && !x.drafts && !x.asks).map((x) => row(x, x.title, x.count > 1 && x.everSeen ? `Version ${x.n}: ${x.note}` : `New ${x.kindName.toLowerCase()}`)), ...(S.screens ?? []).map(screenRow)];
      h = `<div class="pop lst" role="dialog" aria-label="For you" style="right:12px;top:66px;max-height:calc(100% - 90px);overflow:auto"><h2>For you</h2>${rows.join('') || '<p>Nothing waits for you.</p>'}</div>`;
    }
    if (M === 'proj') h = `<div class="pop lst" style="left:12px;top:66px;width:300px;max-height:calc(100% - 90px);overflow:auto"><h2>Projects on this server</h2>${(S.list?.repos ?? []).map((r) => `<button class="one" data-href="/a/${encodeURIComponent(r.name)}/">${r.name === REPO ? `<b>${esc(r.name)}</b>` : esc(r.name)}</button>`).join('')}${S.list?.phone ? `<div class="who">On your phone, with Tailscale on:<br><button class="lk" data-copy="${esc(`${S.list.phone}a/${encodeURIComponent(REPO)}/`)}">Copy the link</button></div>` : ''}</div>`;
    if (M === 'find') {
      const q = S.q.toLowerCase().trim(); const all = [...S.items.filter((x) => !x.asked).map((x) => [x, x.title, [x.kindName, x.workflow, L.ago(x.at)].filter(Boolean).join(', ')]), ...(S.allScreens ?? []).map((s) => [{ href: `/r/${encodeURIComponent(REPO)}/#screen=${encodeURIComponent(s.key)}` }, s.title, 'Screen'])].filter((x) => `${x[1]} ${x[2]} ${(x[0].tags ?? []).join(' ')}`.toLowerCase().includes(q)).slice(0, 8);
      h = `<div class="veil" data-act="shut"><div class="dlg" role="dialog" aria-label="Search"><input id="q" placeholder="Search both rooms" value="${esc(S.q)}" aria-label="Search both rooms" autocomplete="off">${all.map((x) => row(...x)).join('') || '<p class="note-s" style="padding:0 14px 10px">Nothing has that name. Try a workflow, or a kind such as film.</p>'}</div></div>`;
    }
    if (M === 'ask') h = `<div class="veil" data-act="shut"><form class="dlg ask" id="aform" role="dialog" aria-label="Ask for an artifact"><h2>What do you want to see?</h2><textarea id="atext" maxlength="4000" aria-label="What you want to see" placeholder="How long each stage of the last ten runs took, as a chart">${esc(S.ask)}</textarea>${S.askBad ? `<p class="bad" role="alert">${esc(S.askBad)}</p>` : ''}<div class="ideas" role="group" aria-label="Kind">${[['', 'Let the agent choose'], ['page', 'Page'], ['chart', 'Chart'], ['diagram', 'Diagram'], ['dashboard', 'Dashboard'], ['film', 'Film'], ['deck', 'Deck'], ['board', 'Board']].map(([k, t]) => `<button type="button" data-askkind="${k}" aria-pressed="${(S.askKind ?? '') === k}">${t}</button>`).join('')}</div>${S.list?.templates.length ? `<div class="tpls" role="group" aria-label="Start from a template"><span>Start from</span>${S.list.templates.map((t) => `<button type="button" data-tpl="${esc(t.id)}" aria-pressed="${S.tpl === t.id}">${esc(t.name)}</button>`).join('')}</div>` : ''}<div class="end"><span>${esc(whoText())}</span><button class="go" type="submit">Ask</button></div></form></div>`;
    if (S.toast) h += `<div id="toast" role="status"><span>${esc(S.toast.text)}</span>${S.toast.label ? '<button data-act="toast">' + esc(S.toast.label) + '</button>' : ''}</div>`;
    if (S.offline) h += '<div class="offline" role="status">The server does not answer. This page tries again by itself.</div>';
    O.innerHTML = h;
    if (id && document.getElementById(id) && document.activeElement?.id !== id) { const e = document.getElementById(id); e.focus({ preventScroll: true }); try { if (sel != null) e.setSelectionRange(sel, sel); } catch { /* not a text field */ } }
  }
  const HOST = { claude: 'Claude', codex: 'Codex', pi: 'pi' };
  const whoText = () => { const l = S.list?.listener; const n = HOST[l?.host] ?? 'the agent'; return l?.state === 'none' || !l ? 'No session is open in this project now. The next one makes it.' : l.state === 'open' ? `${n} is open in this project, and starts at its next step.` : `${n} gets this in its session.`; };
  let timer = 0;
  /** A line at the bottom for a moment, with one action when `label` is set. */
  function toast(text, label = null, run = null, ms = label ? 9000 : 4600) { S.toast = { text, label, run }; clearTimeout(timer); timer = setTimeout(() => { S.toast = null; over(); }, ms); over(); }
  const shut = () => { if (!S.menu) return; S.menu = ''; over(); shell(); };
  async function copy(text, said = 'Copied the link.') { try { await navigator.clipboard.writeText(text); toast(said); } catch { toast(`Copy this link: ${text}`); } }

  /** The screens of the other room: the ones that wait for an approval, and all of them for the search. */
  async function readScreens() {
    try {
      const r = await fetch(`/r/${encodeURIComponent(REPO)}/state.json`, { cache: 'no-cache' }); if (!r.ok) return;
      const j = await r.json(); S.allScreens = (j.screens ?? []).map((s) => ({ key: s.key, title: s.title || s.key }));
      // A screen waits when nobody approved it, or when a draft came after the approval.
      const drafts = new Set(Object.values(j.versions ?? {}).flat().filter((v) => v.pending).flatMap((v) => v.changed ?? []));
      S.screens = (j.screens ?? []).filter((s) => s.exists !== false && (drafts.has(s.key) || !(s.approvals ?? []).length)).map((s) => ({ key: s.key, title: s.title || s.key }));
    } catch { /* the project has no screens */ }
    shell(); if (S.menu) over();
  }

  async function sendAsk() {
    const text = ($('#atext')?.value ?? S.ask).trim(); if (!text) { $('#atext')?.focus(); return; }
    S.ask = text; const b = $('#aform .go'); if (b) b.disabled = true;
    try {
      const r = await api('ask', { text, ...(S.askKind ? { kind: S.askKind } : {}), ...(S.tpl ? { template: S.tpl } : {}) });
      Object.assign(S, { menu: '', ask: '', askBad: '', askKind: '', tpl: null, filter: 'all' }); await load(); flip(wall, 600); shell(); $('.wall').scrollTo({ top: 0 }); toast(r.delivery.text);
    } catch (e) { S.askBad = e.message; over(); }
  }

  // ------------------------------------------------------------ live

  let es = null; let retry = 0;
  /** One stream for the page. A hidden page closes it, and reads everything again when it comes back. */
  function listen() {
    es?.close(); clearTimeout(retry); if (document.hidden) return;
    es = new EventSource(`${BASE}events`);
    es.addEventListener('hello', (e) => {
      const h = JSON.parse(e.data); S.token = h.writeToken; const back = S.offline || S.boot;
      if (S.boot && S.boot !== h.boot) { location.reload(); return; }
      S.boot = h.boot; if (S.offline) { S.offline = false; over(); } if (back) refresh([]);
    });
    es.addEventListener('change', (e) => refresh(JSON.parse(e.data).ids));
    es.onerror = () => { es.close(); retry = setTimeout(() => { S.offline = true; over(); listen(); }, 3000); };
  }
  let busy = null; let next = null;
  async function refresh(ids) {
    if (busy) { next = [...(next ?? []), ...ids]; return; }
    busy = true;
    try { await load(); if (!W.viewer?.open) flip(wall); shell(); if (S.menu) over(); await W.viewer?.changed(ids); } catch { /* the stream says it when the server is gone */ } finally { busy = null; if (next) { const n = next; next = null; refresh(n); } }
  }

  // ------------------------------------------------------------ what the person does

  const ACTS = {
    find: () => { S.menu = 'find'; S.q = ''; over(); $('#q').focus(); }, ask: () => { S.menu = 'ask'; S.askBad = ''; over(); $('#atext').focus(); }, shut, home: () => W.viewer.close(),
    toast: () => { const run = S.toast?.run; S.toast = null; over(); run?.(); },
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('button,a,[data-act="shut"]');
    if (!b || (b.classList.contains('veil') && e.target !== b)) { if (S.menu && !e.target.closest('.pop,.dlg')) shut(); W.viewer.click(e, null); return; }
    const d = b.dataset;
    if (b.tagName === 'A' && !d.act) return;
    if (b.tagName === 'A') e.preventDefault();
    if (d.href) { location.href = d.href; return; }
    if (d.copy) { shut(); copy(d.copy); return; }
    if (d.menu && !b.closest('#viewer')) { S.menu = S.menu === d.menu ? '' : d.menu; over(); shell(); if (S.menu === 'you' && !S.allScreens) readScreens(); return; }
    if (d.open) { shut(); W.viewer.show(d.open); return; }
    if (d.ghost) { const a = S.items.find((x) => x.id === d.ghost); toast(a.askText, 'Take it back', async () => { try { await api(`${a.id}/archive`, { archived: true }); await refresh([]); } catch (x) { toast(x.message); } }); return; }
    if (d.filter) { S.filter = S.filter === d.filter && d.filter === 'new' ? 'all' : d.filter; flip(wall); return; }
    if (d.group) { S.group = d.group; flip(wall); return; }
    if (d.askkind !== undefined) { S.ask = $('#atext').value; S.askKind = d.askkind; over(); return; }
    if (d.tpl) { S.ask = $('#atext').value; S.tpl = S.tpl === d.tpl ? null : d.tpl; over(); return; }
    if (W.viewer.click(e, b)) return;
    ACTS[d.act]?.();
  });
  document.addEventListener('submit', (e) => { e.preventDefault(); if (e.target.id === 'aform') sendAsk(); else W.viewer.submit(e.target); });
  document.addEventListener('input', (e) => { if (e.target.id === 'q') { S.q = e.target.value; over(); } else if (e.target.id === 'atext') S.ask = e.target.value; else W.viewer.input(e.target); });
  document.addEventListener('keydown', (e) => {
    const t = e.target; const typing = /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && t.type !== 'range');
    if (e.key === 'Escape') { if (S.menu) shut(); else W.viewer.key('Escape', e); return; }
    if (typing) { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') t.form?.requestSubmit(); if (t.id === 'q' && e.key === 'Enter') $('.dlg .it button')?.click(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); ACTS.find(); return; }
    W.viewer.key(e.key, e);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) es?.close(); else listen(); });
  let width = 0; let rt = 0;
  new ResizeObserver(() => { if (A0.clientWidth === width) { W.viewer?.resize(false); return; } width = A0.clientWidth; clearTimeout(rt); rt = setTimeout(() => { if (S.list) { wall(); shell(); W.viewer.resize(true); } }, 60); }).observe(A0);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (S.list) load().then(() => { wall(); W.viewer.resize(true); W.viewer.tint(); }).catch(() => {}); });

  async function start() {
    try { await load(); } catch (e) { $('#room').innerHTML = `<p class="boot" role="alert">${esc(e.message)}</p>`; setTimeout(start, 4000); return; }
    wall(); shell(); listen(); readScreens();
    const id = location.hash.slice(1); if (id) W.viewer.show(decodeURIComponent(id), { still: true });
  }
  addEventListener('hashchange', () => { const id = decodeURIComponent(location.hash.slice(1)); if (id !== (W.viewer.open ?? '')) { if (id) W.viewer.show(id); else W.viewer.close(); } });
  addEventListener('DOMContentLoaded', start);

  return { L, S, $, $$, A0, REPO, BASE, NATURAL, HOST, api, local, ic, vt, small, wide, calm, dark, toast, shut, copy, load, wall, shell, over, picture, refresh, viewer: null };
})();
