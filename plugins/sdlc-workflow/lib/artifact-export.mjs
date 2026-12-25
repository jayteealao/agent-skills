// The files that the person takes out of an artifact: one HTML file that opens anywhere, a
// picture, a PDF, the numbers and the drawings of its charts, and the exports of a film.
//
// One HTML file holds everything: the look, the fonts, the runtime, the media, and what the page
// kept so far. It asks the network for nothing. Before it is written, its text is searched for
// secrets, and a hit stops it. wf puts no file on a public place: that is a step of the person.
import { spawn } from 'node:child_process';
import { createCipheriv, pbkdf2Sync, randomBytes, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import { serveProject } from './artifact-browser.mjs';
import { PAGE_ASSETS, ROOM_DIR, composePage, lookOf, wearLook } from './artifact-page.mjs';
import { artifactDir, fileOf, isTextFile, localDir, readHead, versionOf } from './artifacts.mjs';
import { openBrowser } from './design-check.mjs';
import { writeJson } from './design-surface.mjs';
import { exportFilm } from './film/export.mjs';
import { agentFix, refuse } from './fix.mjs';
import { SECRET_PATTERNS } from './orchestrate.mjs';
import { listOf, stateOf } from './page-data.mjs';
import { pidAlive } from './proc.mjs';

export const EXPORTS = Object.freeze({ html: 'html', pdf: 'pdf', png: 'png', csv: 'csv', svg: 'svg', mp4: 'mp4', gif: 'gif', sheet: 'png', srt: 'srt', transcript: 'txt' });
const FILM = new Set(['mp4', 'gif', 'sheet', 'srt', 'transcript']);
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.woff2': 'font/woff2', '.woff': 'font/woff', '.pdf': 'application/pdf', '.csv': 'text/csv', '.json': 'application/json', '.txt': 'text/plain' };
const dataUri = (file) => `data:${MIME[extname(file).toLowerCase()] ?? 'application/octet-stream'};base64,${readFileSync(file).toString('base64')}`;
/** A script inside a page ends at the first `</script`, wherever it stands. */
const inScript = (s) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const inStyle = (s) => s.replace(/<\/(style)/gi, '<\\/$1');

/* ───────────────────────── one file ───────────────────────── */

const NAMED = SECRET_PATTERNS.at(-1);
/** A name such as `max_tokens: 4096` is no secret: the value of a named one is long and mixes letters and digits. */
const realValue = (s) => { const v = s.split(/[:=]/).slice(1).join('=').trim().replace(/^["']/, ''); return v.length >= 12 && /[A-Za-z]/.test(v) && /\d/.test(v); };
/**
 * The lines of a text that look like a secret: `[{ line, about }]`. The value itself is never in
 * the answer. A long run of base64 is media, so it is left out.
 */
export function secretLines(text) {
  const plain = String(text).replace(/data:[a-z0-9/+.-]+;base64,[A-Za-z0-9+/=]+/gi, 'data:');
  const hits = [];
  plain.split('\n').forEach((l, i) => {
    for (const re of SECRET_PATTERNS) { const m = new RegExp(re.source, re.flags.replace('g', '')).exec(l); if (m && (re !== NAMED || realValue(m[0]))) { hits.push({ line: i + 1, about: `${m[0].slice(0, 4)}… (${m[0].length} characters)` }); break; } }
  });
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(plain)) hits.push({ line: plain.slice(0, plain.indexOf('-----BEGIN')).split('\n').length, about: 'a private key' });
  return hits.slice(0, 20);
}

/** What the page kept so far, for a page that is read with no viewer. */
function snapshot(root, id, caps) {
  const out = { state: {}, data: {} };
  if (!caps.includes('state') && !caps.includes('data')) return null;
  let keys = [];
  try { keys = readdirSync(join(artifactDir(root, id), 'data')); } catch { return null; }
  for (const k of keys) { const l = listOf(root, id, k); if (l.length) out.data[k] = l; const s = stateOf(root, id, k); if (s !== null) out.state[k] = s; }
  return out;
}

/** The whole artifact as one HTML text: `{ html, problems }`. */
export function oneFile(root, id, word = null, { look: tried = null } = {}) {
  const head = readHead(root, id);
  const version = versionOf(root, id, word);
  const at = (p) => { const clean = posix.normalize(decodeURIComponent(String(p).split(/[?#]/)[0])).replace(/^\.\//, ''); return Object.hasOwn(version.files, clean) ? fileOf(root, id, version, clean) : null; };
  const { look } = lookOf(head, version, tried);
  const worn = wearLook(root, look);
  const problems = [];
  const source = readFileSync(fileOf(root, id, version, 'index.html'), 'utf8');
  const page = composePage(source, { kind: head.kind, worn, read: (n) => { const f = at(n); return f ? readFileSync(f, 'utf8') : null; }, bridge: false });
  const asset = (p) => (p.startsWith('/artifact/fonts/') ? join(ROOM_DIR, 'fonts', basename(p)) : p.startsWith('/artifact/') ? PAGE_ASSETS[p.slice(10)] ?? null : at(p));
  const urls = (css) => css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (all, q, p) => { if (/^(?:data:|#)/.test(p)) return all; const f = asset(p); if (!f || !existsSync(f)) { problems.push(`${p} is not in the version`); return all; } return `url("${dataUri(f)}")`; });
  let html = page.html
    .replace(/@import\s+url\(\s*["']?([^"')]+)["']?\s*\)\s*layer\((\w+)\)\s*;/g, (all, p, layer) => { const f = asset(p); return f ? `@layer ${layer}{${inStyle(readFileSync(f, 'utf8'))}}` : all; })
    .replace(/<link\b[^>]*rel\s*=\s*["']?stylesheet["']?[^>]*>/gi, (tag) => { const p = /href\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1]; const f = p && asset(p); return f ? `<style>${inStyle(readFileSync(f, 'utf8'))}</style>` : tag; })
    .replace(/<script\b([^>]*)\bsrc\s*=\s*["']?([^"'\s>]+)["']?([^>]*)>\s*<\/script>/gi, (tag, a, p, b) => { const f = asset(p); return f ? `<script${`${a}${b}`.replace(/\s+/g, ' ').trimEnd()}>${inScript(readFileSync(f, 'utf8'))}</script>` : tag; });
  // Scripts and styles are set aside, so that a path in a script is not taken for an address of the page.
  const kept = [];
  html = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (s, tag) => { kept.push(tag.toLowerCase() === 'style' ? urls(s) : s); return `\u0000${kept.length - 1}\u0000`; });
  html = html.replace(/\b(src|poster|href)\s*=\s*(["'])([^"']+)\2/gi, (all, name, q, p) => { if (/^(?:data:|#|https?:|mailto:)/i.test(p)) return all; const f = asset(p); if (!f) { if (name.toLowerCase() !== 'href') problems.push(`${p} is not in the version`); return all; } return `${name}=${q}${dataUri(f)}${q}`; })
    .replace(/\bstyle\s*=\s*"([^"]*url\([^"]*)"/gi, (all, css) => `style="${urls(css.replace(/&quot;/g, "'")).replace(/"/g, "'")}"`)
    .replace(/\u0000(\d+)\u0000/g, (_, n) => kept[Number(n)]);
  const snap = snapshot(root, id, head.capabilities ?? []);
  // The same names as in the viewer, with what was kept until now. Nothing that changes here is saved.
  const alone = snap ? `<script>(()=>{const s=${inScript(JSON.stringify(snap)).replace(/\u2028|\u2029/g, ' ')};const no=()=>Promise.reject(Object.assign(new Error('this file keeps no changes'),{code:'read_only'}));window.wf={alone:true,state:{get:async(k)=>s.state[k]??null,set:no},data:{list:async(k)=>s.data[k]??[],put:no,remove:no,watch:(k,f)=>{f(s.data[k]??[]);return()=>{}}},query:no,watchQuery:(n,f,a,bad)=>{bad?.(new Error('this file shows no live data'));return()=>{}},answer(){},download:no,onLook:()=>()=>{},hot:{accept(){},snapshot(){}}}})()</script>` : '';
  const csp = "<meta http-equiv=\"content-security-policy\" content=\"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:; form-action 'none'; base-uri 'none'\">";
  html = html.replace(/<head\b[^>]*>|<!doctype[^>]*>(?![\s\S]*<head\b)/i, (m) => `${m}${csp}${alone}`);
  return { html, problems: [...new Set(problems)] };
}

const WORDS = 'amber anchor apple april arrow aspen autumn bakery basket beacon birch bottle bridge candle canyon carbon cedar cherry cinder circle clover cobalt comet copper coral cotton crater cricket daisy delta desert domino dragon ember engine falcon feather fennel ferry forest garden ginger glacier granite harbor hazel honey indigo island ivory jasmine jungle kettle ladder lagoon lantern lemon linen lobster magnet mango maple marble meadow mirror mosaic mustard nectar needle nickel nutmeg ocean olive onion opal orange orchid otter oyster paper parrot pebble pepper piano pilot planet plaza pocket prairie puzzle quartz rabbit raven ribbon river rocket saddle saffron sailor salmon sapphire shadow silver sparrow spruce summit sunset tango temple thunder timber tulip tunnel turtle valley velvet violet walnut willow window winter yellow zephyr'.split(' ');
/**
 * Lock a page with a passcode that this function makes: `{ html, passcode }`. The file holds only
 * the encrypted page (AES-256-GCM, a key of PBKDF2 with 600,000 rounds). The passcode is in no file.
 */
export function lockPage(html, title) {
  const passcode = Array.from({ length: 6 }, () => WORDS[randomInt(WORDS.length)]).join('-');
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', pbkdf2Sync(passcode, salt, 600_000, 32, 'sha256'), iv);
  const body = Buffer.concat([c.update(html, 'utf8'), c.final(), c.getAuthTag()]).toString('base64');
  const esc = (s) => String(s).replace(/[&<>"]/g, (x) => `&#${x.charCodeAt(0)};`);
  return { passcode, html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Locked page</title><style>:root{color-scheme:light dark;font:17px/1.5 system-ui,sans-serif}body{min-height:100vh;margin:0;display:grid;place-items:center;background:light-dark(#eef0f3,#111318);color:light-dark(#1b1e24,#e8eaee)}form{width:min(420px,calc(100vw - 40px))}h1{font-size:28px;line-height:1.15;margin:0 0 18px;text-wrap:balance}input,button{box-sizing:border-box;width:100%;height:50px;border:0;border-radius:14px;font:inherit;padding:0 16px}input{background:light-dark(#fff,#1c1f26);color:inherit}button{margin-top:10px;background:#2456c8;color:#fff;font-weight:600}p{min-height:1.5em;color:light-dark(#a3211b,#ff9d94)}:focus-visible{outline:3px solid #6d95ef;outline-offset:2px}</style></head><body><form><h1>${esc(title)} is locked</h1><input type="password" aria-label="Passcode" placeholder="Passcode" autocomplete="off" required autofocus><button>Open</button><p role="alert"></p></form><script>const D=${JSON.stringify({ s: salt.toString('base64'), i: iv.toString('base64') })},B="${body}",u=(x)=>Uint8Array.from(atob(x),(c)=>c.charCodeAt(0));document.forms[0].onsubmit=async(e)=>{e.preventDefault();const p=document.querySelector('p');p.textContent='';if(!crypto.subtle){p.textContent='Open this page over HTTPS.';return}try{const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(document.querySelector('input').value.trim()),'PBKDF2',false,['deriveKey']);const a=await crypto.subtle.deriveKey({name:'PBKDF2',salt:u(D.s),iterations:600000,hash:'SHA-256'},k,{name:'AES-GCM',length:256},false,['decrypt']);const t=new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:u(D.i)},a,u(B)));document.open();document.write(t);document.close()}catch{p.textContent='That is not the passcode.'}}</script></body></html>` };
}

/* ───────────────────────── one export ───────────────────────── */

// In the page: each chart as an SVG with its colours written out, and each table of numbers as CSV.
const CHARTS_SVG = `[...document.querySelectorAll('figure.wf-chart, figure.wf-diagram')].map((f) => {
  const s = [...f.querySelectorAll('svg')].find((x) => x.getBoundingClientRect().width > 40); if (!s) return null;
  const c = s.cloneNode(true), from = [s, ...s.querySelectorAll('*')], to = [c, ...c.querySelectorAll('*')];
  const P = ['fill','fill-opacity','stroke','stroke-width','stroke-dasharray','stroke-linecap','stroke-linejoin','opacity','font-family','font-size','font-weight','text-anchor','dominant-baseline','letter-spacing','display','visibility'];
  from.forEach((e, i) => { const v = getComputedStyle(e); for (const p of P) { const x = v.getPropertyValue(p); if (x) to[i].style.setProperty(p, x); } });
  const r = s.getBoundingClientRect(); c.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); c.setAttribute('width', Math.round(r.width)); c.setAttribute('height', Math.round(r.height)); c.style.background = getComputedStyle(document.body).backgroundColor;
  return { title: (f.querySelector('figcaption,h2,h3')?.textContent ?? '').trim(), text: new XMLSerializer().serializeToString(c) };
}).filter(Boolean)`;
const CHARTS_CSV = `(() => { const cell = (t) => { t = t.replace(/\\s+/g, ' ').trim(); if (/^[=+@\\t]|^-(?![\\d.])/.test(t)) t = "'" + t; return /[",\\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const own = [...document.querySelectorAll('figure.wf-chart table')], all = own.length ? own : [...document.querySelectorAll('table')];
  return all.map((t) => ({ title: (t.caption ?? t.closest('figure')?.querySelector('figcaption,h2,h3'))?.textContent?.trim() ?? '', text: [...t.rows].map((r) => [...r.cells].map((c) => cell(c.dataset.value ?? c.textContent)).join(',')).join('\\n') })); })()`;

const slugOf = (s) => String(s).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'artifact';

/**
 * Write one export of a version. Returns `{ file, path, bytes, note, passcode }`. `kind` is a name of
 * `EXPORTS`. `out` names another place for the file. `at` is the second of a still of a film.
 */
export async function exportArtifact(root, id, kind, { version: word = null, look = null, out = null, lock = false, cut = null, at = null, onProgress = null } = {}) {
  if (!Object.hasOwn(EXPORTS, kind)) throw refuse(`there is no export ${String(kind).slice(0, 30)}`, agentFix(`Use one of: ${Object.keys(EXPORTS).join(', ')}.`));
  const head = readHead(root, id);
  const v = versionOf(root, id, word);
  const film = head.kind === 'film';
  if (FILM.has(kind) && !film) throw refuse(`${kind} is an export of a film, and this artifact is a ${head.kind}`, agentFix('Use html, png or pdf.'));
  if (lock && kind !== 'html') throw refuse('only the HTML file can have a passcode', agentFix('Export html with --lock.'));
  const file = `${slugOf(head.title)}-v${v.n}${kind === 'sheet' ? '-scenes' : ''}.${EXPORTS[kind]}`;
  const dir = join(localDir(root, id), 'exports');
  mkdirSync(dir, { recursive: true });
  const path = out ?? join(dir, file);
  const end = (more = {}) => ({ file: basename(path), path, bytes: statSync(path).size, ...more });
  if (kind === 'html') {
    const made = oneFile(root, id, v.v, { look });
    // What the writer and the person put in. The runtime of wf is known, and holds none.
    const texts = Object.keys(v.files).filter((p) => !v.files[p].media || isTextFile(p)).map((p) => [p, readFileSync(fileOf(root, id, v, p), 'utf8')]);
    texts.push(['the kept data', JSON.stringify(snapshot(root, id, head.capabilities ?? []) ?? {}, null, 1)]);
    const hits = texts.flatMap(([p, t]) => secretLines(t).map((h) => ({ ...h, p })));
    if (hits.length) throw refuse(`no file was written: ${hits.length} place${hits.length === 1 ? '' : 's'} of the page look${hits.length === 1 ? 's' : ''} like a secret: ${hits.map((h) => `${h.p} line ${h.line}, ${h.about}`).join('; ')}`, agentFix('Take the secret out of the artifact and publish it again. When it is an example, change it so that it cannot be taken for a real one.'));
    const locked = lock ? lockPage(made.html, head.title) : null;
    writeFileSync(path, locked?.html ?? made.html);
    return end({ note: made.problems.length ? `Not in the file: ${made.problems.slice(0, 4).join(', ')}.` : 'It opens in any browser, with no server.', ...(locked ? { passcode: locked.passcode } : {}) });
  }
  const site = await serveProject(root);
  const url = site.url(id, v.v, look ? `?look=${encodeURIComponent(JSON.stringify(look))}` : '');
  let browser = null;
  try {
    if (film && kind !== 'pdf') {
      const r = await exportFilm({ url, out: path, kind, cut, ...(kind === 'png' ? { from: at ?? undefined } : {}), root, onProgress });
      return end({ note: (r.notes ?? []).join(' ') || null });
    }
    browser = await openBrowser(root);
    if (!browser) throw refuse('no browser starts on this computer, and it makes this file', agentFix('Install Google Chrome, or export html.'));
    const width = head.kind === 'dashboard' ? 1280 : head.kind === 'deck' ? 1600 : 1000;
    await browser.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await browser.open(url, { width, height: head.kind === 'deck' ? 900 : 1000 }, 20000);
    if (kind === 'csv' || kind === 'svg') {
      const parts = await browser.evaluate(kind === 'csv' ? CHARTS_CSV : CHARTS_SVG);
      if (!parts.length) throw refuse(kind === 'csv' ? 'the page has no table of numbers' : 'the page has no chart', agentFix('Export html or png.'));
      if (kind === 'csv') writeFileSync(path, `\uFEFF${parts.map((p) => (parts.length > 1 && p.title ? `# ${p.title.replace(/\s+/g, ' ')}\n` : '') + p.text).join('\n\n')}\n`);
      else if (parts.length === 1) writeFileSync(path, parts[0].text);
      else {
        // Several charts are one drawing, one under the other.
        let y = 0; let wide = 0;
        const body = parts.map((p) => { const [, w, h] = /width="(\d+)" height="(\d+)"/.exec(p.text) ?? [0, 800, 400]; const s = p.text.replace('<svg ', `<svg x="0" y="${y}" `); y += Number(h) + 40; wide = Math.max(wide, Number(w)); return s; });
        writeFileSync(path, `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${y - 40}">${body.join('')}</svg>`);
      }
      return end({ note: parts.length > 1 ? `It holds ${parts.length} ${kind === 'csv' ? 'tables' : 'charts'}.` : null });
    }
    if (kind === 'pdf') {
      const deck = head.kind === 'deck';
      const { data } = await browser.send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, ...(deck ? { paperWidth: 13.333, paperHeight: 7.5, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 } : { paperWidth: 8.27, paperHeight: 11.69 }) });
      writeFileSync(path, Buffer.from(data, 'base64'));
      return end();
    }
    const high = deckHigh(head) ?? await browser.evaluate('Math.ceil(Math.max(document.body.getBoundingClientRect().bottom, document.documentElement.scrollHeight))');
    // Two device pixels for one, as long as the picture stays inside what a browser can draw.
    const scale = high * 2 < 16000 ? 2 : 1;
    await browser.send('Emulation.setDeviceMetricsOverride', { width, height: Math.min(high, 16000), deviceScaleFactor: scale, mobile: false });
    await new Promise((ok) => setTimeout(ok, 300));
    const { data } = await browser.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path, Buffer.from(data, 'base64'));
    return end({ note: high > 16000 ? 'The page is very long: the picture ends after 16,000 pixels.' : null });
  } finally { await browser?.close(); await site.close(); }
}
const deckHigh = (head) => (head.kind === 'deck' ? 900 : null);

/* ───────────────────────── an export that the viewer starts ───────────────────────── */

const SCRIPT = fileURLToPath(new URL('../scripts/artifact.mjs', import.meta.url));
const jobPath = (root, id) => join(localDir(root, id), 'export.json');
/** The export that runs or ran last: `{ state: 'running' | 'done' | 'failed', … }`, or null. */
export function exportState(root, id) {
  let j = null;
  try { j = JSON.parse(readFileSync(jobPath(root, id), 'utf8')); } catch { return null; }
  if (j.state === 'running' && j.pid && !pidAlive(j.pid)) return { ...j, state: 'failed', reason: 'The export ended before the file was ready.' };
  return j;
}
/** Start an export in its own process. One runs at a time for each artifact: a second press gets the running one. */
export function startExport(root, id, { kind, version = null, look = null }) {
  const now = exportState(root, id);
  if (now?.state === 'running') return now;
  if (!Object.hasOwn(EXPORTS, kind)) throw refuse('there is no such export', agentFix('Load the page again.'));
  const child = spawn(process.execPath, [SCRIPT, 'export', root, id, kind, '--version', versionOf(root, id, version).v, ...(look ? ['--look', JSON.stringify(look)] : []), '--job'], { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  const j = { state: 'running', kind, pid: child.pid, text: 'Making the file', progress: null, at: new Date().toISOString() };
  writeJson(jobPath(root, id), j);
  return j;
}
/** The body of that process: it writes how far it is, and how it ended. */
export async function runExportJob(root, id, kind, opts) {
  const base = { kind, pid: process.pid, at: new Date().toISOString() };
  let last = 0;
  const onProgress = ({ done, total, phase }) => { if (Date.now() - last < 400) return; last = Date.now(); writeJson(jobPath(root, id), { ...base, state: 'running', text: phase === 'encode' ? 'Writing the file' : `Drawing the frames, ${done} of ${total}`, progress: total ? done / total : null }); };
  try {
    writeJson(jobPath(root, id), { ...base, state: 'running', text: 'Making the file', progress: null });
    const r = await exportArtifact(root, id, kind, { ...opts, onProgress });
    writeJson(jobPath(root, id), { ...base, state: 'done', file: r.file, note: r.note ?? null });
    return r;
  } catch (e) {
    writeJson(jobPath(root, id), { ...base, state: 'failed', reason: `${String(e.message)[0].toUpperCase()}${String(e.message).slice(1, 600)}${/[.!]$/.test(e.message) ? '' : '.'}` });
    throw e;
  }
}
/** Remove the exports of an artifact from this computer. */
export const dropExports = (root, id) => rmSync(join(localDir(root, id), 'exports'), { recursive: true, force: true });
