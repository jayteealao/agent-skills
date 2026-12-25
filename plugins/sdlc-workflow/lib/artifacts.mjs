// The artifacts of a project: pages, dashboards, decks, boards, diagrams and films that wf keeps.
//
// An artifact is a folder of plain files in the records, `<records>/_artifacts/<id>/`:
//
//   artifact.json                 its head: title, kind, look, links to the work, the last session
//   versions/<n>-<machine>/…      one version: its files, and version.json (note, hashes, answers)
//   media/<sha256>.<ext>          pictures, film and fonts, one copy for all versions
//   comments/<stamp>-<id>.json    one event for each comment change (page-comments.mjs)
//   data/<key>/<stamp>-….json     what the page keeps (page-data.mjs)
//
// Everything but the head is only ever added, so two computers never change one file. The live
// version is derived from the versions on disk: no counter exists that two computers could fight
// over. A version never changes after it is published: a small edit, a restore and an answer to a
// comment each make the next version.
//
// Drafts, thumbnails and exports are files of one computer. They live in the wf home, not here.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { writeFileAtomic } from './atomic-write.mjs';
import { withDesignLock } from './design-surface.mjs';
import { agentFix, refuse } from './fix.mjs';
import { machineName, sdlcHomeDir } from './home.mjs';
import { linkedProject, recordsHome, workflowsRoot } from './records-root.mjs';
import { commitPaths } from './records-sync.mjs';

export const ARTIFACTS_DIR = '_artifacts';
/** The kinds of an artifact, with the shape of its frame and the line under it (versions, seconds or slides). */
export const KINDS = Object.freeze({
  page: { name: 'Page', line: 'versions', fit: false }, dashboard: { name: 'Dashboard', line: 'versions', fit: false },
  chart: { name: 'Chart', line: 'versions', fit: false }, diagram: { name: 'Diagram', line: 'versions', fit: false },
  diff: { name: 'Diff', line: 'versions', fit: false }, tool: { name: 'Tool', line: 'versions', fit: false },
  film: { name: 'Film', line: 'time', fit: true }, deck: { name: 'Deck', line: 'slides', fit: true },
  board: { name: 'Board', line: 'versions', fit: true }, checklist: { name: 'Checklist', line: 'versions', fit: false },
  sheet: { name: 'Sheet', line: 'versions', fit: true },
});
/** What a page may ask of the viewer (page-bridge.mjs). `artifact.json` names them: a page cannot give itself one. */
export const CAPABILITIES = Object.freeze(['state', 'data', 'questions', 'tune', 'queries', 'download']);

// The controls of a page say what it needs, so that the writer does not have to name it as well.
const NEEDED = [['data', /<wf-(?:check|lanes|board|sheet)\b|<wf-live\b(?:"[^"]*"|[^>"])*?\sdata\s*=/i], ['state', /\bdata-edit\s*=/i], ['questions', /<wf-ask\b/i], ['tune', /<wf-tune\b/i], ['queries', /<wf-live\b(?:"[^"]*"|[^>"])*?\squery\s*=/i]];
/** The capabilities that the controls of a page use. */
export const neededBy = (html) => NEEDED.filter(([, re]) => re.test(String(html))).map(([c]) => c);

export const ID_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*-[0-9a-f]{4}$/;
export const VERSION_RE = /^(\d{1,5})-([a-z0-9][a-z0-9._-]*)$/;
export const MAX_PAGE = 1024 * 1024;
const WARN_PAGE = 300 * 1024;
const MAX_MEDIA = 60 * 1024 * 1024;
const MAX_FILES = 200;
const MEDIA_RE = /\.(?:png|jpe?g|webp|gif|avif|mp4|webm|mp3|wav|woff2?|pdf)$/i;
/** A data file above this size is stored once by its hash, as a picture is, and does not count in MAX_PAGE. */
export const LARGE_DATA = 16 * 1024;
const DATA_RE = /\.(?:json|csv|tsv|svg|js|mjs|css)$/i;
const TEXT_RE = /\.(?:html|css|js|mjs|json|csv|tsv|svg|txt|md|srt|vtt)$/i;
const PATH_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]*(?:\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$/;
const VERSION_FILE = 'version.json';

/** True for a file that holds text, whatever its size. */
export const isTextFile = (path) => TEXT_RE.test(path);
/** True for a file that is stored once by its hash: media, and data that is large. */
const storedOnce = (path, bytes) => MEDIA_RE.test(path) || (DATA_RE.test(path) && bytes.length > LARGE_DATA);

const isObject = (x) => x && typeof x === 'object' && !Array.isArray(x);
const readJson = (p) => { try { const j = JSON.parse(readFileSync(p, 'utf8')); return isObject(j) ? j : null; } catch { return null; } };
const writeJson = (p, v) => writeFileAtomic(p, `${JSON.stringify(v, null, 2)}\n`);
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const iso = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
// eslint-disable-next-line no-control-regex
const line = (s, max) => String(s ?? '').replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, ' ').replace(/ {2,}/g, ' ').trim().slice(0, max);

export const artifactsRoot = (root) => join(workflowsRoot(root), ARTIFACTS_DIR);
export const artifactDir = (root, id) => join(artifactsRoot(root), id);
/** The files of this computer for the artifacts of a project: thumbnails, checks, exports. */
export const localDir = (root, id = '') => join(sdlcHomeDir(), 'artifacts', sha256(resolve(root).toLowerCase()).slice(0, 12), id);

/** A new id: the day, the title in short, and four hex digits, so that two computers never make the same one. */
export function newId(title, now = new Date()) {
  const slug = String(title).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36).replace(/-+$/, '') || 'artifact';
  return `${now.toISOString().slice(0, 10)}-${slug}-${randomBytes(2).toString('hex')}`;
}

const noArtifact = (id) => refuse(`there is no artifact ${line(id, 80)}`, agentFix('Name an artifact of the list, or a part of its name that fits one only.', 'artifact.mjs list <root>'));

/** The id that a word names: the id itself, or the one artifact whose id or title holds the word. */
export function findId(root, word) {
  const w = String(word ?? '').trim();
  if (ID_RE.test(w) && existsSync(artifactDir(root, w))) return w;
  const q = w.toLowerCase();
  const hits = q ? listArtifacts(root, { archived: true }).filter((a) => a.id.includes(q) || a.title.toLowerCase().includes(q)) : [];
  const exact = hits.filter((a) => a.title.toLowerCase() === q);
  const one = exact.length === 1 ? exact : hits;
  if (one.length === 1) return one[0].id;
  if (!hits.length) throw noArtifact(w);
  throw refuse(`${line(w, 80)} names ${hits.length} artifacts: ${hits.slice(0, 6).map((a) => a.id).join(', ')}`, agentFix('Give the whole id of the one you mean.'));
}

/** The head of an artifact, or null. */
export function readHead(root, id) {
  if (!ID_RE.test(String(id))) return null;
  const h = readJson(join(artifactDir(root, id), 'artifact.json'));
  if (!h) return null;
  return { title: id, kind: 'page', look: {}, capabilities: [], ...h, id, ...(Object.hasOwn(KINDS, h.kind) ? {} : { kind: 'page' }) };
}

/** Change fields of the head. The caller holds the lock of the artifact, or needs none. */
function writeHead(root, id, fields) {
  const { id: _, ...was } = readHead(root, id) ?? {};
  writeJson(join(artifactDir(root, id), 'artifact.json'), { ...was, ...fields });
}

/**
 * The versions of an artifact, the oldest first: `[{ v, n, machine, dir, at, note, files, … }]`.
 * `v` is the name of the version (`3-dragon`). Two computers can both make a version 3: the
 * later one is then the newer. A folder with no readable version.json is no version.
 */
export function versionsOf(root, id) {
  const dir = join(artifactDir(root, id), 'versions');
  let names = [];
  try { names = readdirSync(dir); } catch { return []; }
  const out = [];
  for (const name of names) {
    const m = VERSION_RE.exec(name);
    const j = m && readJson(join(dir, name, VERSION_FILE));
    if (!j || !isObject(j.files)) continue;
    out.push({ note: '', answers: [], parent: null, ...j, v: name, n: Number(m[1]), machine: m[2], dir: join(dir, name) });
  }
  return out.sort((a, b) => a.n - b.n || String(a.at).localeCompare(String(b.at)) || a.machine.localeCompare(b.machine));
}

/** The version that a word names: `3-dragon`, `3`, `v3` (the latest 3), `live` or nothing (the newest). */
export function versionOf(root, id, word = null, list = versionsOf(root, id)) {
  const w = String(word ?? 'live').toLowerCase().replace(/^v(?=\d)/, '');
  const hit = w === 'live' || w === '' ? list.at(-1) : list.find((x) => x.v === w) ?? list.findLast((x) => String(x.n) === w);
  if (!hit) throw refuse(`${id} has no version ${line(word, 40)}`, agentFix(`Name one of its versions: ${list.map((x) => x.v).join(', ') || 'none yet'}.`));
  return hit;
}

/**
 * Every artifact of a project, the newest change first: its head, with `live`, `count` and `at`.
 * With `asked`, the ones that the person asked for and that have no version yet stand there too,
 * with `asked: true`.
 */
export function listArtifacts(root, { archived = false, asked = false } = {}) {
  let ids = [];
  try { ids = readdirSync(artifactsRoot(root)).filter((x) => ID_RE.test(x)); } catch { return []; }
  const out = [];
  for (const id of ids) {
    const head = readHead(root, id);
    const list = head ? versionsOf(root, id) : [];
    if (!head || (head.archived && !archived)) continue;
    if (!list.length) { if (asked && head['asked-at']) out.push({ ...head, asked: true, live: null, n: 0, count: 0, at: head['asked-at'], note: '' }); continue; }
    const live = list.at(-1);
    out.push({ ...head, live: live.v, n: live.n, count: list.length, at: live.at, note: live.note });
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)) || b.id.localeCompare(a.id));
}

/* ───────────────────────── the files of a version ───────────────────────── */

/** The files of a folder by their path with `/`. A dot file, a link and `node_modules` are left out. */
export function filesOfFolder(folder) {
  const base = resolve(folder);
  const out = new Map();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) out.set(relative(base, p).split(sep).join('/'), p);
      if (out.size > MAX_FILES) throw refuse(`the folder ${folder} holds more than ${MAX_FILES} files`, agentFix('Give a folder that holds only the files of the artifact.'));
    }
  };
  walk(base);
  return out;
}

// A page fetches nothing from the network, so each of these would stay empty in the viewer.
const OUTSIDE = [
  [/<script\b[^>]*\bsrc\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)/gi, 'a script'],
  [/<link\b[^>]*\bhref\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)[^>]*>/gi, 'a sheet or a font'],
  [/<(?:img|video|audio|source|iframe)\b[^>]*\bsrc\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)/gi, 'a picture, a film or a frame'],
  [/@import\s+(?:url\()?\s*["']?((?:https?:)?\/\/[^"')\s]+)/gi, 'a sheet'],
  [/url\(\s*["']?((?:https?:)?\/\/[^"')\s]+)/gi, 'a picture or a font'],
];

/**
 * What is wrong with the files of a version: `{ problems, warnings }`. A problem stops the
 * publish. `files` is a Map from the path to its bytes.
 */
export function fileProblems(files) {
  const problems = [];
  const warnings = [];
  const seen = new Map();
  let page = 0;
  if (!files.has('index.html')) problems.push('there is no index.html: it is the page that the viewer opens');
  for (const [path, bytes] of files) {
    if (!PATH_RE.test(path) || path === VERSION_FILE) { problems.push(`${line(path, 120)}: a file name has letters, digits, dots, dashes and _ only, and is not ${VERSION_FILE}`); continue; }
    // Windows and macOS keep one of two names that differ only in their case.
    const twin = seen.get(path.toLowerCase());
    if (twin) problems.push(`${path} and ${twin} differ only in the case of a letter: rename one`);
    seen.set(path.toLowerCase(), path);
    if (MEDIA_RE.test(path)) {
      if (bytes.length > MAX_MEDIA) problems.push(`${path} has ${Math.round(bytes.length / 1048576)} MB: a media file has at most ${MAX_MEDIA / 1048576} MB`);
      continue;
    }
    if (!TEXT_RE.test(path)) { problems.push(`${path}: this kind of file is not served. Use html, css, js, json, csv, svg, txt, md, or a picture, film, sound or font file`); continue; }
    if (!storedOnce(path, bytes)) page += bytes.length;
    else if (bytes.length > MAX_MEDIA) problems.push(`${path} has ${Math.round(bytes.length / 1048576)} MB: a data file has at most ${MAX_MEDIA / 1048576} MB`);
    if (/\.(?:html|css)$/i.test(path)) {
      const text = bytes.toString('utf8');
      for (const [re, what] of OUTSIDE) for (const m of text.matchAll(re)) problems.push(`${path} loads ${what} from ${line(m[1], 120)}: a page loads nothing from the network. Put the file in the folder, or take it out`);
    }
  }
  if (page > MAX_PAGE) problems.push(`the page has ${Math.round(page / 1024)} KB without its media and large data files: the most is ${MAX_PAGE / 1024} KB. Move large data out of the HTML into a JSON or JS file`);
  else if (page > WARN_PAGE) warnings.push(`the page has ${Math.round(page / 1024)} KB without its media, and each version keeps a copy: move data into a CSV file, or leave out what the page does not show`);
  const html = files.get('index.html')?.toString('utf8') ?? '';
  if (html && !/<title>\s*\S/i.test(html)) warnings.push('index.html has no <title>');
  return { problems: [...new Set(problems)].slice(0, 20), warnings };
}

const RETRY = new Set(['EPERM', 'EACCES', 'EBUSY', 'ENOTEMPTY']);
/** Move a new folder to its place. On Windows a scan of the new files can hold the folder for a moment. */
function moveNew(from, to) {
  for (let i = 0; ; i += 1) {
    try { renameSync(from, to); return; } catch (e) {
      if (!RETRY.has(e.code) || i >= 50 || existsSync(to)) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
}

/** The absolute path of a file of a version, or null: its bytes in the version, or the media file of its hash. */
export function fileOf(root, id, version, path) {
  const f = Object.hasOwn(version.files, path) ? version.files[path] : null;
  if (!f || !PATH_RE.test(path)) return null;
  const abs = f.media ? join(artifactDir(root, id), 'media', String(f.media).replace(/[^a-z0-9.]/gi, '')) : join(version.dir, ...path.split('/'));
  // The real path decides: a link that leads out of the artifact is refused.
  try {
    const rel = relative(realpathSync(artifactDir(root, id)), realpathSync(abs));
    return rel && !rel.startsWith('..') && !isAbsolute(rel) ? abs : null;
  } catch { return null; }
}

/** The files of a version with their bytes: a Map from the path. */
export function readVersion(root, id, version) {
  const out = new Map();
  for (const path of Object.keys(version.files)) {
    const abs = fileOf(root, id, version, path);
    if (!abs) throw refuse(`${id} ${version.v} lacks its file ${path} on this computer`, agentFix('Sync the records, then try again.', 'wf.mjs records sync <root>'));
    out.set(path, readFileSync(abs));
  }
  return out;
}

/** What differs between two versions: `{ added, changed, removed }`, each a list of paths. */
export function changedFiles(before, after) {
  const a = before?.files ?? {};
  const b = after.files;
  return {
    added: Object.keys(b).filter((p) => !a[p]).sort(), removed: Object.keys(a).filter((p) => !b[p]).sort(),
    changed: Object.keys(b).filter((p) => a[p] && a[p].sha256 !== b[p].sha256).sort(),
  };
}

/* ───────────────────────── publish ───────────────────────── */

/**
 * Stop a publish that would undo the work of another session: the writer built on a version that
 * is no longer the live one, or never read the version that another session made.
 */
function checkExpected(id, live, expect, session, list) {
  if (!live) return;
  const by = `${live.v} is live: ${line(live.note, 120) || 'no note'}, by ${live.session && live.session === session ? 'this session' : 'another session'} at ${live.at}`;
  const read = agentFix(`Read ${live.v}, put its changes into yours, then publish with --expect ${live.v}.`, `artifact.mjs show <root> ${id}`);
  if (expect) {
    const want = String(expect).replace(/^v(?=\d)/, '');
    if (want === live.v || (want === String(live.n) && list.filter((x) => x.n === live.n).length === 1)) return;
    const base = list.find((x) => x.v === want) ?? list.findLast((x) => String(x.n) === want);
    const d = base ? changedFiles(base, live) : null;
    const files = d ? [...d.changed, ...d.added, ...d.removed] : [];
    throw refuse(`you built on ${line(expect, 40)}, but ${by}${files.length ? `. It changed ${files.slice(0, 8).join(', ')}` : ''}`, read);
  }
  if (live.session && session && live.session !== session) throw refuse(`another session made the live version: ${by}`, read);
}

/**
 * Publish the next version of an artifact, or a new artifact when `id` is null. `files` is a Map
 * from the path to its bytes. Returns `{ id, v, n, created, same, warnings, changed }`. The same
 * files as the live version make no version (`same: true`): nobody would see a difference.
 * `change` gets the files of the live version under the lock and returns the files to publish.
 */
export function publish(root, { id = null, title = null, kind = null, files = null, change = null, note = '', expect = null, answers = [], look = null, workflow = null, slice = null, capabilities = null, session = null, host = null, now = new Date(), commit = true } = {}) {
  if (kind !== null && !Object.hasOwn(KINDS, kind)) throw refuse(`there is no kind ${line(kind, 40)}`, agentFix(`Use one of: ${Object.keys(KINDS).join(', ')}.`));
  const caps = capabilities === null ? null : [...new Set(capabilities.map(String))];
  const badCap = caps?.find((c) => !CAPABILITIES.includes(c));
  if (badCap) throw refuse(`there is no capability ${line(badCap, 40)}`, agentFix(`Use of: ${CAPABILITIES.join(', ')}.`));
  const created = !id;
  if (created && !line(title, 120)) throw refuse('a new artifact needs a title', agentFix('Give --title "<a short name>".'));
  const at = created ? newId(title, now) : id;
  if (!created && !readHead(root, id)) throw noArtifact(id);
  const dir = artifactDir(root, at);
  const out = withDesignLock(join(dir, 'artifact.json'), () => {
    const list = versionsOf(root, at);
    const live = list.at(-1) ?? null;
    checkExpected(at, live, expect, session, list);
    const next = change ? change(live ? readVersion(root, at, live) : new Map(), live) : files;
    const { problems, warnings } = fileProblems(next);
    if (problems.length) throw refuse(`nothing was published: ${problems.join('; ')}`, agentFix('Repair each point, then publish again.'), { problems });
    const rows = {};
    for (const [path, bytes] of [...next].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const hash = sha256(bytes);
      rows[path] = { sha256: hash, bytes: bytes.length, ...(storedOnce(path, bytes) ? { media: `${hash}${extname(path).toLowerCase()}` } : {}) };
    }
    const lookNow = look ?? live?.look ?? {};
    const have = caps ?? (created ? [] : readHead(root, at)?.capabilities ?? []);
    const add = caps ? [] : neededBy(next.get('index.html') ?? '').filter((c) => !have.includes(c));
    const same = live && JSON.stringify(live.files) === JSON.stringify(rows) && JSON.stringify(live.look ?? {}) === JSON.stringify(lookNow);
    const head = {
      ...(title ? { title: line(title, 120) } : {}), ...(kind || created ? { kind: kind ?? 'page' } : {}), ...(workflow ? { workflow: line(workflow, 120) } : {}), ...(slice ? { slice: line(slice, 120) } : {}),
      ...(caps || add.length ? { capabilities: [...have, ...add] } : {}), ...(session ? { session, host: host ?? 'claude', machine: machineName(), root: null } : {}), ...(created ? { 'created-at': iso(now) } : {}),
    };
    delete head.root;
    if (same) { if (Object.keys(head).length) writeHead(root, at, head); return { id: at, v: live.v, n: live.n, created: false, same: true, warnings, changed: { added: [], changed: [], removed: [] } }; }
    const n = (live?.n ?? 0) + 1;
    const v = `${n}-${machineName()}`;
    const record = {
      at: iso(now), note: line(note, 200) || (created ? 'First version' : ''), parent: live?.v ?? null, answers: [...new Set(answers.map(String))], session, host,
      ...(Object.keys(lookNow).length ? { look: lookNow } : {}), files: rows,
    };
    // Made beside its place under a name that no sync sends, then moved: a reader never sees half a version.
    const draft = join(dir, '.draft', randomBytes(6).toString('hex'));
    try {
      mkdirSync(draft, { recursive: true });
      for (const [path, bytes] of next) {
        const media = rows[path].media;
        const to = media ? join(dir, 'media', media) : join(draft, ...path.split('/'));
        if (media && existsSync(to)) continue;
        mkdirSync(dirname(to), { recursive: true });
        if (media) writeFileAtomic(to, bytes); else writeFileSync(to, bytes);
      }
      writeFileSync(join(draft, VERSION_FILE), `${JSON.stringify(record, null, 2)}\n`);
      mkdirSync(join(dir, 'versions'), { recursive: true });
      moveNew(draft, join(dir, 'versions', v));
    } finally { rmSync(join(dir, '.draft'), { recursive: true, force: true }); }
    writeHead(root, at, head);
    return { id: at, v, n, created, same: false, warnings, changed: changedFiles(live, record) };
  });
  if (!out.same && commit) commitArtifact(root, out.id, `artifacts: ${out.created ? 'a new artifact' : `version ${out.n}`} of ${out.id}`);
  return out;
}

/**
 * Change the live version by exact text, all edits or none: `edits` is `[{ file?, old, new }]`.
 * Each `old` must stand in its file exactly once.
 */
export function editArtifact(root, id, edits, opts = {}) {
  if (!Array.isArray(edits) || !edits.length) throw refuse('there is no edit', agentFix('Give edits as [{ "file": "index.html", "old": "<exact text>", "new": "<text>" }].'));
  return publish(root, {
    ...opts, id,
    change: (files) => {
      const next = new Map(files);
      edits.forEach((e, i) => {
        const file = String(e?.file ?? 'index.html');
        const old = typeof e?.old === 'string' ? e.old : '';
        if (!next.has(file) || MEDIA_RE.test(file)) throw refuse(`edit ${i + 1}: there is no text file ${line(file, 100)}`, agentFix(`Name one of: ${[...next.keys()].filter((p) => !MEDIA_RE.test(p)).join(', ')}.`));
        const text = next.get(file).toString('utf8');
        const count = old ? text.split(old).length - 1 : 0;
        if (count !== 1) throw refuse(`edit ${i + 1}: its old text stands ${count} times in ${file}, and it must stand there once. No edit was made`, agentFix(count ? 'Take more of the text around it, so that it fits one place.' : 'Copy the old text from the live file, spaces and line breaks included.'));
        next.set(file, Buffer.from(text.replace(old, () => String(e.new ?? ''))));
      });
      return next;
    },
  });
}

/** Publish an older version again as the newest one. The versions between stay. */
export function restoreArtifact(root, id, word, opts = {}) {
  const from = versionOf(root, id, word);
  return publish(root, { note: `Version ${from.n} again`, ...opts, id, expect: versionOf(root, id).v, look: from.look ?? {}, change: () => readVersion(root, id, from) });
}

/** Change what the head says: the title, the links, the tags, or `archived`. Nothing is deleted. */
export function setHead(root, id, fields, { commit = true } = {}) {
  if (!readHead(root, id)) throw noArtifact(id);
  const clean = {};
  if (fields.title !== undefined) { clean.title = line(fields.title, 120); if (!clean.title) throw refuse('a title has text', agentFix('Give a short name.')); }
  for (const k of ['workflow', 'slice']) if (fields[k] !== undefined) clean[k] = line(fields[k], 120) || null;
  if (fields.archived !== undefined) clean.archived = fields.archived === true;
  if (fields.tags !== undefined) clean.tags = [...new Set([].concat(fields.tags).map((t) => line(t, 40)).filter(Boolean))].slice(0, 12);
  if (fields.look !== undefined) clean.look = isObject(fields.look) ? fields.look : {};
  if (fields.session !== undefined) Object.assign(clean, { session: fields.session, host: fields.host ?? 'claude', machine: machineName() });
  withDesignLock(join(artifactDir(root, id), 'artifact.json'), () => writeHead(root, id, clean));
  if (commit) commitArtifact(root, id, `artifacts: the head of ${id}`);
  return readHead(root, id);
}

/** Make the place of an artifact that the person asked for. It gets its first version from an agent. */
export function askArtifact(root, { title, kind = null, look = null, now = new Date() }) {
  if (kind !== null && !Object.hasOwn(KINDS, kind)) throw refuse(`there is no kind ${line(kind, 40)}`, agentFix(`Use one of: ${Object.keys(KINDS).join(', ')}.`));
  const name = line(title, 80) || 'A new artifact';
  const id = newId(name, now);
  writeHead(root, id, { title: name, kind: kind ?? 'page', ...(kind ? {} : { 'kind-open': true }), 'asked-at': iso(now), 'created-at': iso(now), ...(look ? { look } : {}) });
  return id;
}

/** Commit the files of an artifact when the project keeps its records in the records repo. */
export function commitArtifact(root, id, message) {
  const project = linkedProject(root);
  if (!project) return null;
  return commitPaths(recordsHome(), { paths: [`${project}/${ARTIFACTS_DIR}/${id}`], message, pushArgs: ['records', 'push', root] });
}

/** Copy the files of a version to a folder, for an agent that writes the next one. */
export function checkoutVersion(root, id, word, to) {
  const v = versionOf(root, id, word);
  for (const path of Object.keys(v.files)) {
    const abs = fileOf(root, id, v, path);
    if (!abs) continue;
    const target = join(to, ...path.split('/'));
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(abs, target);
  }
  return { v: v.v, folder: to, files: Object.keys(v.files) };
}

/** The bytes of all files of the artifacts of a project, for the status. */
export function sizeOf(root, id) {
  let bytes = 0;
  const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else bytes += statSync(p).size; } };
  try { walk(artifactDir(root, id)); } catch { /* gone */ }
  return bytes;
}
