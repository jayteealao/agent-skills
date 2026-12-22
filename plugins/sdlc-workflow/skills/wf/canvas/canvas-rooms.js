// The way from the canvas to the other room of the server: the artifacts of this project. The link
// stands with the views of the canvas, and has a mark when an artifact is new or waits for the
// person. A canvas that is a file, or a server with no artifacts, shows no link.
(() => {
  'use strict';
  if (typeof document === 'undefined' || !/^https?:$/.test(location.protocol)) return;
  const repo = /^\/r\/([^/]+)\//.exec(location.pathname)?.[1];
  if (!repo) return;
  const ICON = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="11" rx="2"/><path d="M3 20h8M15 20h6"/></svg>';
  const links = [document.querySelector('#side .nav:not(.before)'), document.getElementById('tabs')].filter(Boolean).map((nav) => {
    const a = document.createElement('a');
    a.href = `/a/${repo}/`;
    a.className = 'to-room';
    a.hidden = true;
    a.innerHTML = nav.id === 'tabs' ? `${ICON}Artifacts` : `${ICON}<span class="t">Artifacts</span>`;
    nav.append(a);
    return a;
  });
  async function look() {
    try {
      const r = await fetch(`/a/${repo}/list.json`, { cache: 'no-cache' });
      if (!r.ok) return;
      const { items } = await r.json();
      const n = items.filter((x) => x.isNew || x.drafts || x.asks).length;
      for (const a of links) { a.hidden = false; a.classList.toggle('news', n > 0); a.title = n ? `Artifacts: ${n} new or waiting for you` : 'Artifacts'; }
      document.body.classList.add('two-rooms');
    } catch { /* the server is gone: the canvas says so itself */ }
  }
  look();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
})();
