// The routes of the artifacts in the one wf server (design-server.mjs hands `/a/…` and
// `/artifact/…` to this module).
//
//   GET  /artifact/<file>                 the files of the room, and the shared files of a page
//   GET  /a/<repo>/                       the room: the wall, and the viewer over it
//   GET  /a/<repo>/list.json              the artifacts of the project
//   GET  /a/<repo>/events                 the changes, as they happen
//   GET  /a/<repo>/look.json?look=…       the sheet of a look
//   GET  /a/<repo>/<id>/state.json        the head, the versions, the comments, who listens
//   GET  /a/<repo>/<id>/thumb.webp        the picture of a version in a look
//   GET  /a/<repo>/<id>/job.json          how far an export is, and /export/<file> its file
//   GET  /a/<repo>/<id>/v/<version>/…     a page or a file of a version, with no origin
//   POST /a/<repo>/ask                    a request for a new artifact
//   POST /a/<repo>/<id>/<change>          comments | look | seen | title | archive | restore | template | export | call
//
// A page of an artifact calls none of them. It sends a message to the viewer, and the viewer
// makes the call when the head of the artifact allows it.
import { createReadStream, existsSync, readFileSync, readdirSync, statSync, watch } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, join } from 'node:path';
import { Worker } from 'node:worker_threads';

import { ID_RE, KINDS, VERSION_RE, artifactDir, askArtifact, artifactsRoot, fileOf, listArtifacts, localDir, readHead, restoreArtifact, setHead, versionOf, versionsOf } from './artifacts.mjs';
import { deliver, listenerOf, listenerText, liveSessions, liveWaits } from './artifact-inbox.mjs';
import { FRAME, PAGE_ASSETS, ROOM_DIR, lookOf, pageHeaders, versionPage, wearLook } from './artifact-page.mjs';
import { readPersonal, readTemplates, saveDefaults, saveStyle, saveTemplate } from './artifact-personal.mjs';
import { STYLES, cleanLook, styleOf } from './artifact-styles/index.mjs';
import { lookMark, startExportOf } from './artifact-jobs.mjs';
import { answerCall } from './page-data.mjs';
import { cleanText, personChange, readThreads } from './page-comments.mjs';
import { writeJson } from './design-surface.mjs';
import { Refusal, agentFix } from './fix.mjs';
import { linkedProject } from './records-root.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.pdf': 'application/pdf',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.tsv': 'text/plain; charset=utf-8', '.srt': 'text/plain; charset=utf-8', '.vtt': 'text/vtt; charset=utf-8',
};
const typeOf = (p) => TYPES[extname(p).toLowerCase()] ?? 'application/octet-stream';
const ROOM_FILE = /^[a-z][a-z0-9-]*\.(?:css|js|woff2)$/;
const FONT_FILE = /^[a-z0-9][a-z0-9.-]*\.woff2$/;
const MAX_STREAMS = 64;
const EXPORT_FILE = /^[a-z0-9][a-z0-9._-]*\.(?:mp4|gif|png|html|srt|txt|csv|svg)$/;

/** The room keeps to its own files too: no script of a comment or a title ever runs in it. */
const ROOM_CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; frame-src 'self'; media-src 'self' blob:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'";

/** Send a file as a stream, or the part of it that a Range asks for: a player on a phone plays a film only this way. */
function stream(req, res, abs, headers) {
  const st = statSync(abs);
  const etag = `W/"${st.size}-${Math.round(st.mtimeMs)}"`;
  const base = { 'content-type': typeOf(abs), 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes', etag, ...headers };
  const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
  let from = 0;
  let to = st.size - 1;
  if (range && (range[1] || range[2])) {
    from = range[1] ? Number(range[1]) : Math.max(0, st.size - Number(range[2]));
    if (range[1] && range[2]) to = Math.min(to, Number(range[2]));
    if (from > to) { res.writeHead(416, { ...base, 'content-range': `bytes */${st.size}` }); res.end(); return; }
  } else if (req.headers['if-none-match'] === etag) { res.writeHead(304, { etag, ...headers }); res.end(); return; }
  res.writeHead(range ? 206 : 200, { ...base, 'content-length': st.size ? to - from + 1 : 0, ...(range ? { 'content-range': `bytes ${from}-${to}/${st.size}` } : {}) });
  if (req.method === 'HEAD' || !st.size) { res.end(); return; }
  createReadStream(abs, { start: from, end: to }).on('error', () => res.destroy()).pipe(res);
}

/** The address that the browser used. Behind Tailscale Serve the browser speaks HTTPS and this server does not. */
const originOf = (req, secure) => `${secure ? 'https' : 'http'}://${req.headers.host}`;

const schemeIn = (url) => (['light', 'dark'].includes(url.searchParams.get('scheme')) ? url.searchParams.get('scheme') : null);
const lookIn = (url) => { try { const v = JSON.parse(url.searchParams.get('look') ?? 'null'); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; } };

/* ───────────────────────── live changes ───────────────────────── */

// While a room is open, the server watches the artifacts of its project, and looks again every few
// seconds for what a watch misses. It sends the ids that changed, and the room reads those again.
const feeds = new Map();
let open = 0;
export const stampsOf = (root) => {
  const out = new Map();
  for (const a of listArtifacts(root, { archived: true })) {
    const bits = [''].concat('comments', 'versions', 'data').map((d) => { try { return statSync(join(artifactDir(root, a.id), d)).mtimeMs; } catch { return 0; } });
    try { bits.push(statSync(join(artifactDir(root, a.id), 'artifact.json')).mtimeMs); } catch { bits.push(0); }
    // Each key of the data has its own folder, and only that one changes with an item.
    const data = join(artifactDir(root, a.id), 'data');
    try { for (const k of readdirSync(data)) bits.push(k, statSync(join(data, k)).mtimeMs); } catch { /* no data */ }
    out.set(a.id, bits.join());
  }
  return out;
};
const tell = (f, event, data) => { for (const c of f.clients) { try { c.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); } catch { /* the stream closed */ } } };
/** Tell the open rooms of a project what changed. */
export function announceArtifacts(root, ids = null) {
  const f = feeds.get(root);
  if (!f) return;
  const now = stampsOf(root);
  const changed = ids ?? [...new Set([...now.keys(), ...f.stamps.keys()])].filter((id) => now.get(id) !== f.stamps.get(id));
  f.stamps = now;
  // Who listens can change with no file of an artifact: a session opened or ended, a wait began.
  const who = JSON.stringify([liveSessions(root).map((s) => s.sessionId), liveWaits(root).map((w) => w.session)]);
  if (changed.length || who !== f.who) { f.who = who; tell(f, 'change', { ids: changed }); }
}
function subscribe(root, res, hello) {
  let f = feeds.get(root);
  if (!f) {
    f = { clients: new Set(), stamps: stampsOf(root), who: '', timer: null, watcher: null };
    const nudge = () => { clearTimeout(f.timer); f.timer = setTimeout(() => { try { announceArtifacts(root); } catch { /* the next look finds it */ } }, 150); };
    if (existsSync(artifactsRoot(root))) { try { f.watcher = watch(artifactsRoot(root), { recursive: true }, nudge).on('error', () => {}); } catch { /* the poll covers it */ } }
    f.poll = setInterval(nudge, 4000);
    f.ping = setInterval(() => { for (const c of f.clients) { try { c.write(': ping\n\n'); } catch { /* closed */ } } }, 25000);
    feeds.set(root, f);
  }
  f.clients.add(res);
  open += 1;
  res.on('close', () => { open -= 1; f.clients.delete(res); if (!f.clients.size) { f.watcher?.close(); clearInterval(f.poll); clearInterval(f.ping); clearTimeout(f.timer); feeds.delete(root); } });
  res.write(`retry: 2000\n\nevent: hello\ndata: ${JSON.stringify(hello)}\n\n`);
}

/* ───────────────────────── commits ───────────────────────── */

// A comment is saved when its file is written. The commit into the records repo waits for a lock
// and runs git, so it runs on a thread, once for each artifact that changed in the last moment.
const due = new Map();
let chain = Promise.resolve();
const WORKER = new URL('./artifact-commit-worker.mjs', import.meta.url);
function commitSoon(root, id) {
  if (!linkedProject(root)) return;
  const key = `${root}\n${id}`;
  clearTimeout(due.get(key));
  due.set(key, setTimeout(() => {
    due.delete(key);
    chain = chain.then(() => new Promise((ok) => { let w; try { w = new Worker(WORKER, { workerData: { root, id } }); } catch { ok(); return; } w.once('exit', ok); w.once('error', ok); }));
  }, 1200).unref());
}

/* ───────────────────────── what the room reads ───────────────────────── */

const seenFile = (root) => join(localDir(root), 'seen.json');
const readSeen = (root) => { try { return JSON.parse(readFileSync(seenFile(root), 'utf8')) ?? {}; } catch { return {}; } };
const wallPicture = (root, id, v, mark, dark) => join(localDir(root, id), `wall-${v}-${mark}-${dark ? 'dark' : 'light'}.webp`);
const count = (threads, ...states) => threads.filter((t) => states.includes(t.state) && !t.resolved).length;

/** The list of the wall. `seen` is the version that the person opened last, on any device. */
export function roomList(root, { archived = false, scheme = null } = {}) {
  const seen = readSeen(root);
  const personal = readPersonal();
  return listArtifacts(root, { archived, asked: true }).map((a) => {
    const threads = readThreads(root, a.id);
    if (a.asked) {
      const to = listenerOf(root, a);
      const read = threads.some((t) => t.state === 'read');
      return { id: a.id, title: a.title, kind: a.kind, kindName: KINDS[a.kind].name, frame: a['kind-open'] ? 1.1 : FRAME[a.kind], workflow: a.workflow ?? null, tags: [], asked: true, working: read, askText: read ? 'The agent read it and works on it.' : to.state === 'none' ? 'It waits for the next session in this project.' : 'It waits for the agent.', at: a.at, v: null, n: 0, count: 0, isNew: false, drafts: 0, waiting: 0, asks: false, thumb: false };
    }
    const version = versionOf(root, a.id);
    const { look } = lookOf(readHead(root, a.id), version, null, personal);
    const worn = wearLook(root, look, personal, scheme);
    return {
      id: a.id, title: a.title, kind: a.kind, kindName: KINDS[a.kind].name, line: KINDS[a.kind].line, frame: a.frame ?? FRAME[a.kind], workflow: a.workflow ?? null, slice: a.slice ?? null, tags: a.tags ?? [], archived: Boolean(a.archived),
      v: a.live, n: a.n, count: a.count, at: a.at, note: a.note, isNew: seen[a.id] !== a.live, everSeen: Object.hasOwn(seen, a.id), drafts: count(threads, 'draft'), waiting: count(threads, 'sent', 'read'),
      // A page with questions waits for the person until one of them has an answer.
      asks: (a.capabilities ?? []).includes('questions') && !threads.some((t) => t.from === 'page' && t.version === a.live), style: look.style, ground: worn.ground, dark: worn.dark,
      lookId: lookMark(look), thumb: existsSync(wallPicture(root, a.id, a.live, lookMark(look), false)),
    };
  });
}

/** Everything that the viewer needs of one artifact. */
export function roomState(root, id) {
  const head = readHead(root, id);
  if (!head) return null;
  const versions = versionsOf(root, id);
  if (!versions.length) return null;
  const personal = readPersonal();
  const to = listenerOf(root, head);
  const base = lookOf({ ...head, look: {} }, versions.at(-1), null, personal).look;
  return {
    id, title: head.title, kind: head.kind, kindName: KINDS[head.kind].name, line: KINDS[head.kind].line, fit: KINDS[head.kind].fit, workflow: head.workflow ?? null, slice: head.slice ?? null, archived: Boolean(head.archived), capabilities: head.capabilities ?? [],
    versions: versions.map((v) => ({ v: v.v, n: v.n, at: v.at, note: v.note, answers: v.answers, machine: v.machine })), threads: readThreads(root, id),
    look: lookOf(head, versions.at(-1), null, personal).look, base, own: Boolean(Object.keys(head.look ?? {}).length),
    listener: { state: to.state, host: to.host, text: listenerText(to) },
  };
}

/* ───────────────────────── the routes ───────────────────────── */

/**
 * Answer a request below `/a/` or `/artifact/`. `kit` holds the parts of the server that this
 * module shares: `{ send, json, fail, fresh, readBody, writeAllowed, writeToken, deviceOf, secure,
 * publicText }`. Returns false when no route fits.
 */
export async function artifactRoutes(req, res, { url, parts, repos, kit }) {
  const { send, json, fail } = kit;
  const get = req.method !== 'POST';
  if (parts[0] === 'artifact') {
    if (!get) return fail(res, 405, 'method not allowed');
    const name = parts.slice(1).join('/');
    const free = { 'cache-control': 'no-cache', 'access-control-allow-origin': '*' };
    if (parts.length === 3 && parts[1] === 'fonts' && FONT_FILE.test(parts[2]) && existsSync(join(ROOM_DIR, 'fonts', parts[2]))) return stream(req, res, join(ROOM_DIR, 'fonts', parts[2]), { ...free, 'cache-control': 'max-age=604800' });
    if (Object.hasOwn(PAGE_ASSETS, name) && existsSync(PAGE_ASSETS[name])) return stream(req, res, PAGE_ASSETS[name], free);
    if (parts.length === 2 && ROOM_FILE.test(name) && existsSync(join(ROOM_DIR, name))) return stream(req, res, join(ROOM_DIR, name), { 'cache-control': 'no-cache' });
    return fail(res, 404, 'not found');
  }
  const repo = repos.find((r) => r.name === parts[1]);
  if (!repo || !existsSync(repo.root)) return fail(res, 404, 'no such project on this server');
  const root = repo.root;
  const id = parts[2];
  if (!get) return write(req, res, { root, id, kind: parts[3], rest: parts.slice(4), kit });
  if (parts.length === 2) {
    if (!url.pathname.endsWith('/')) return send(res, 301, '', { location: `${url.pathname}/` });
    return send(res, 200, readFileSync(join(ROOM_DIR, 'index.html')), { 'content-type': TYPES['.html'], 'content-security-policy': ROOM_CSP, 'referrer-policy': 'same-origin' });
  }
  if (parts.length === 3) {
    if (id === 'list.json') {
      const templates = Object.entries(readTemplates()).map(([key, t]) => ({ id: key, name: t.name, kind: t.kind }));
      return json(res, 200, { ok: true, repo: repo.name, repos: repos.filter((r) => existsSync(r.root)).map((r) => ({ name: r.name })), writeToken: kit.writeToken(), phone: kit.phone(), items: roomList(root, { archived: url.searchParams.has('archived'), scheme: schemeIn(url) }), styles: stylesNow(), templates, listener: (({ state, host }) => ({ state, host }))(listenerOf(root, null)) });
    }
    if (id === 'look.json') {
      const { look, problems } = cleanLook(lookIn(url) ?? {}, { styles: readPersonal().styles });
      const personal = readPersonal();
      const worn = wearLook(root, look, personal);
      const seen = wearLook(root, look, personal, schemeIn(url));
      // The four accents of the style, as the panel shows them.
      const accents = [0, 1, 2, 3].map((accent) => wearLook(root, { ...look, accent }, personal, schemeIn(url)).accent);
      return json(res, 200, { ok: true, look, css: worn.css, attrs: worn.attrs, dark: seen.dark, ground: seen.ground, accent: seen.accent, accents, corners: Number(/--radius:\s*(\d+)/.exec(worn.css)?.[1] ?? 4), problems });
    }
    if (id === 'events') {
      if (open >= MAX_STREAMS) return fail(res, 503, 'too many open pages: close one, then load this one again');
      res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-accel-buffering': 'no' });
      subscribe(root, res, { boot: kit.boot, writeToken: kit.writeToken() });
      return undefined;
    }
    return fail(res, 404, 'not found');
  }
  if (!ID_RE.test(id) || !readHead(root, id)) return fail(res, 404, 'there is no such artifact');
  const [, , , kind, ...rest] = parts;
  if (kind === 'state.json' && !rest.length) {
    const s = roomState(root, id);
    return s ? json(res, 200, { ok: true, ...s }) : fail(res, 404, 'this artifact has no version yet');
  }
  if (kind === 'thumb.webp' && !rest.length) {
    const mark = /^[0-9a-f]{8}$/.exec(url.searchParams.get('look') ?? '')?.[0] ?? '';
    const v = VERSION_RE.exec(url.searchParams.get('v') ?? '')?.[0] ?? '';
    const f = wallPicture(root, id, v, mark, url.searchParams.has('dark'));
    return mark && v && existsSync(f) ? stream(req, res, f, { 'cache-control': 'no-cache' }) : fail(res, 404, 'no picture yet');
  }
  if (kind === 'job.json' && !rest.length) return json(res, 200, { ok: true, job: (await startExportOf()).exportState(root, id) });
  if (kind === 'export' && rest.length === 1 && EXPORT_FILE.test(rest[0])) {
    const f = join(localDir(root, id), 'exports', rest[0]);
    // A file for the person: it is saved, never opened as a page of this server.
    return existsSync(f) ? stream(req, res, f, { 'cache-control': 'no-cache', 'content-disposition': `attachment; filename="${rest[0]}"`, 'content-security-policy': 'sandbox' }) : fail(res, 404, 'no such file');
  }
  if (kind === 'v' && rest.length >= 1) {
    let version;
    try { version = versionOf(root, id, rest[0]); } catch { return fail(res, 404, 'there is no such version'); }
    const base = `/a/${encodeURIComponent(repo.name)}/${id}/v/${rest[0]}/`;
    if (rest.length === 1) return url.pathname.endsWith('/') ? page(req, res, { root, id, version, path: 'index.html', base, url, kit }) : send(res, 301, '', { location: `${base}${url.search}` });
    const path = rest.slice(1).join('/');
    if (/\.html$/i.test(path)) return page(req, res, { root, id, version, path, base, url, kit });
    const abs = fileOf(root, id, version, path);
    // A file of a version never changes.
    return abs ? stream(req, res, abs, { ...pageHeaders(originOf(req, kit.secure(req)), base), 'cache-control': 'private, max-age=31536000, immutable' }) : fail(res, 404, 'not in this version');
  }
  return fail(res, 404, 'not found');
}

function page(req, res, { root, id, version, path, base, url, kit }) {
  const made = versionPage(root, id, version, { path, tried: lookIn(url), bridge: !url.searchParams.has('bare') });
  if (!made) return kit.fail(res, 404, 'not in this version');
  const etag = `"${createHash('sha256').update(made.html).digest('hex').slice(0, 24)}"`;
  const headers = pageHeaders(originOf(req, kit.secure(req)), base);
  if (kit.fresh(res, etag, headers)) return undefined;
  return kit.send(res, 200, made.html, { 'content-type': TYPES['.html'], 'cache-control': 'no-cache', etag, ...headers });
}

/** The styles that the look panel shows: the built-in ones, then those of the person. */
const stylesNow = () => [...Object.values(readPersonal().styles).map((s) => ({ id: s.id, line: s.line ?? s.name ?? s.id, name: s.name, look: s.look ?? {}, own: true })), ...STYLES.map((s) => ({ id: s.id, line: s.line }))];

async function write(req, res, { root, id, kind, rest, kit }) {
  const { json, fail } = kit;
  const refused = kit.writeAllowed(req);
  if (refused) return fail(res, 403, refused);
  const asks = id === 'ask' && kind === undefined;
  if (!asks && (!ID_RE.test(String(id)) || !readHead(root, id))) return fail(res, 404, 'there is no such artifact');
  if (rest.length) return fail(res, 404, 'no such write route');
  let body;
  try { body = await kit.readBody(req); } catch (e) { return fail(res, 400, e.message); }
  if (asks) {
    const text = cleanText(body.text);
    if (!text) return fail(res, 400, 'say what you want to see');
    const template = typeof body.template === 'string' ? readTemplates()[body.template] : null;
    const kind0 = Object.hasOwn(KINDS, String(body.kind)) ? String(body.kind) : template?.kind ?? null;
    const words = text.split(/\s+/).slice(0, 9).join(' ');
    const made = askArtifact(root, { title: words.length < text.length ? `${words.slice(0, 56).trimEnd()}…` : words.slice(0, 60), kind: kind0, look: template?.look ?? null });
    const thread = `c-${made.slice(-4)}ask`;
    personChange(root, made, { do: 'add', thread, text: `${text}${kind0 ? `\n(kind: ${kind0})` : ''}${template ? `\n(start from the template ${body.template})` : ''}`, anchor: { label: 'A new artifact' } }, { device: kit.deviceOf(req) });
    personChange(root, made, { do: 'send' }, {});
    const to = await deliver(root, made);
    commitSoon(root, made);
    announceArtifacts(root, [made]);
    return json(res, 200, { ok: true, id: made, delivery: { state: to.state, text: listenerText(to) } });
  }
  const done = (more = {}) => { commitSoon(root, id); announceArtifacts(root, [id]); return json(res, 200, { ok: true, ...more, state: roomState(root, id) }); };
  try {
    switch (kind) {
      case 'comments': {
        const version = body.version ? versionOf(root, id, body.version).v : versionOf(root, id).v;
        const r = personChange(root, id, body, { device: kit.deviceOf(req), version });
        const to = r.sent.length ? await deliver(root, id) : null;
        return done({ sent: r.sent, ...(to ? { delivery: { state: to.state, text: listenerText(to) } } : {}) });
      }
      case 'look': {
        if (body.look === null) setHead(root, id, { look: {} }, { commit: false });
        else {
          const { look } = cleanLook(body.look, { styles: readPersonal().styles });
          setHead(root, id, { look: Object.fromEntries(Object.entries(look).filter(([k]) => Object.hasOwn(body.look ?? {}, k))) }, { commit: false });
        }
        if (body.keep === 'default') saveDefaults(cleanLook(body.look ?? {}, { styles: readPersonal().styles }).look);
        if (body.keep === 'style') {
          const styles = readPersonal().styles;
          const full = cleanLook(body.full ?? body.look ?? {}, { styles }).look;
          const { line: _, look: __, ...pack } = styleOf(full.style, styles);
          const { style: ___, mode: ____, ...knobs } = full;
          saveStyle(body.name, { ...pack, line: `Your own, from ${full.style}`, look: Object.fromEntries(Object.entries(knobs).filter(([, v]) => v !== null)) });
        }
        return done();
      }
      case 'seen': { writeJson(seenFile(root), { ...readSeen(root), [id]: versionOf(root, id).v }); announceArtifacts(root, [id]); return json(res, 200, { ok: true }); }
      case 'title': setHead(root, id, { title: String(body.title ?? '') }, { commit: false }); return done();
      case 'archive': setHead(root, id, { archived: body.archived === true }, { commit: false }); return done();
      case 'restore': { const r = restoreArtifact(root, id, String(body.version ?? ''), { commit: false }); return done({ v: r.v, same: r.same }); }
      case 'template': {
        const v = versionOf(root, id);
        const f = fileOf(root, id, v, 'index.html');
        const head = readHead(root, id);
        return json(res, 200, { ok: true, template: saveTemplate(String(body.name || head.title), { kind: head.kind, look: lookOf(head, v).look, html: readFileSync(f, 'utf8'), from: id }) });
      }
      case 'export': return json(res, 200, { ok: true, job: (await startExportOf()).startExport(root, id, { kind: String(body.kind ?? ''), version: body.version ?? null, look: body.look ? cleanLook(body.look, { styles: readPersonal().styles }).look : null }) });
      case 'call': { const value = await answerCall(root, id, String(body.method ?? ''), body.params ?? {}); commitSoon(root, id); return json(res, 200, { ok: true, value }); }
      default: return fail(res, 404, 'no such write route');
    }
  } catch (e) {
    if (e instanceof Refusal) return json(res, e.fields?.status ?? 400, { ok: false, reason: kit.publicText(e.message, root), code: e.fields?.code ?? null, ...(e.fields?.current !== undefined ? { current: e.fields.current } : {}), fix: e.fix ?? agentFix('Load the page again.') });
    throw e;
  }
}
