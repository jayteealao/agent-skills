// The design server behind `tailscale serve`: one HTTPS link for this computer and for the phone.
//
// The person makes the entry once, for example `tailscale serve --bg --https=4711
// http://127.0.0.1:4711`. wf only reads the entries (`tailscale serve status --json`) and the
// login of the owner (`tailscale status --json`). It never adds, changes or resets an entry: the
// other apps of the computer have theirs in the same list.
//
// tailscaled takes the HTTPS request, and calls the server on 127.0.0.1. It keeps the Host that
// the browser sent, sets X-Forwarded-For to the address of the device, removes any
// `Tailscale-User-*` header that the browser sent and sets the real one, and marks a request that
// came from the public internet (Funnel). So these headers count only on a connection from this
// computer whose Host is the name of the entry. (`tailscale status --json --peers=false` names no
// user, so the login needs the whole status.)
import { execFile, spawnSync } from 'node:child_process';

/** The command that makes the entry, for the person. */
export const serveCommand = (port) => `tailscale serve --bg --https=${port} http://127.0.0.1:${port}`;

const LOCAL_TARGET = /^(?:https?:\/\/)?(?:127\.0\.0\.1|localhost|\[::1\]):(\d+)\/?$/i;
const isObject = (x) => x && typeof x === 'object' && !Array.isArray(x);
// A user id of Tailscale has 17 digits: a number of JavaScript would round it, so it is read as text.
const parse = (text) => { try { const j = JSON.parse(String(text ?? '').replace(/("UserID":\s*)(\d+)/g, '$1"$2"')); return isObject(j) ? j : null; } catch { return null; } };

/**
 * The entry of the server in the JSON of `tailscale serve status`: `{ host, url, funnel }`, or
 * null. `host` is the Host that a browser sends for it: the name of the computer, with the port
 * when it is not 443. Only an entry at the root path of a port counts, because the pages use
 * addresses from the root. `elsewhere` is the local port that the same HTTPS port leads to when it
 * is another one.
 */
export function serveEntry(status, port) {
  const web = isObject(status?.Web) ? status.Web : {};
  for (const [key, site] of Object.entries(web)) {
    const target = LOCAL_TARGET.exec(String(site?.Handlers?.['/']?.Proxy ?? ''));
    if (!target || Number(target[1]) !== port) continue;
    const m = /^([a-z0-9.-]+):(\d+)$/i.exec(key);
    if (!m) continue;
    const at = Number(m[2]);
    // A plain HTTP entry has no lock: it gives the phone no secure context, and it is not counted.
    if (status.TCP?.[at]?.HTTPS !== true) continue;
    const host = (at === 443 ? m[1] : `${m[1]}:${at}`).toLowerCase();
    return { host, url: `https://${host}/`, funnel: status.AllowFunnel?.[key] === true };
  }
  return null;
}

/** Where the HTTPS port of the same number leads when it is not this server: its target, or null. */
export function serveClash(status, port) {
  const web = isObject(status?.Web) ? status.Web : {};
  for (const [key, site] of Object.entries(web)) {
    if (!key.endsWith(`:${port}`)) continue;
    const to = site?.Handlers?.['/'];
    const proxy = String(to?.Proxy ?? '');
    if (LOCAL_TARGET.exec(proxy)?.[1] === String(port)) continue;
    return proxy || (to ? 'a file or a text' : 'a path below the root');
  }
  return null;
}

/** The login of the owner of this computer in the JSON of `tailscale status`, or null (a tagged computer has none). */
export function ownerLogin(status) {
  const self = status?.Self;
  if (!self || (Array.isArray(self.Tags) && self.Tags.length)) return null;
  const login = status.User?.[String(self.UserID)]?.LoginName;
  return typeof login === 'string' && login.includes('@') ? login.toLowerCase() : null;
}

const NONE = Object.freeze({ entry: null, owner: null, clash: null });
const OPTS = { encoding: 'utf8', windowsHide: true, timeout: 3000, maxBuffer: 16 * 1024 * 1024 };
function made(serveText, statusText, port) {
  const status = parse(serveText);
  if (!status) return NONE;
  const entry = serveEntry(status, port);
  return { entry, owner: entry ? ownerLogin(parse(statusText)) : null, clash: entry ? null : serveClash(status, port) };
}

/** The Serve entry of a port, read now: `{ entry, owner, clash }`. A computer with no Tailscale gives nulls. */
export function readServe(port, { run = spawnSync } = {}) {
  const ask = (args) => { try { const r = run('tailscale', args, OPTS); return r && !r.error && r.status === 0 ? r.stdout : null; } catch { return null; } };
  const serve = ask(['serve', 'status', '--json']);
  if (!serve || !serveEntry(parse(serve), port)) return made(serve, null, port);
  return made(serve, ask(['status', '--json']), port);
}

/** The same, with no wait of the server. Null when Tailscale did not answer: the caller keeps what it had. */
export async function readServeAsync(port, { run = execFile } = {}) {
  const ask = (args) => new Promise((ok) => { try { run('tailscale', args, OPTS, (e, out) => ok(e ? null : out)); } catch { ok(null); } });
  const serve = await ask(['serve', 'status', '--json']);
  if (serve === null) return null;
  if (!serveEntry(parse(serve), port)) return made(serve, null, port);
  const status = await ask(['status', '--json']);
  return status === null ? null : made(serve, status, port);
}

const LOOPBACK = /^(?:127\.|::1$|::ffff:127\.)/;
/** True when a request came through the entry: from this computer, with the name of the entry as its Host. */
export function viaServe(req, entry) {
  return Boolean(entry) && LOOPBACK.test(String(req.socket?.remoteAddress ?? '')) && String(req.headers?.host ?? '').toLowerCase() === entry.host;
}
/** True for a request from the public internet. tailscaled sets the header; a browser cannot remove it. */
export const viaFunnel = (req) => req.headers?.['tailscale-funnel-request'] !== undefined;
/** The address of the device of a request that came through the entry, or null. The last address is the one that tailscaled wrote. */
export const forwardedFor = (req) => String(req.headers?.['x-forwarded-for'] ?? '').split(',').pop().trim() || null;
/** The login of a request that came through the entry, or null for a tagged device. */
export function loginOf(req) {
  const l = String(req.headers?.['tailscale-user-login'] ?? '').trim().toLowerCase();
  return l && l.length <= 200 ? l : null;
}
