// The record layout of a workflow: YAML files that scripts write.
//
// A workflow folder holds these record files:
//
//   state.yaml         the hot fields of the workflow: stage, slice, branch, status, open
//                      questions, person tasks, next invocation, progress
//   meta.yaml          the cold fields: title, type, dates, branch strategy, base, PR, tags
//   intake.yaml        the brief of intake and its shape phase (01-*, 02-*)
//   design.yaml        the design brief, the craft contract and the design checks (02b, 02c, 07-design-*)
//   slices.yaml        the roster and the plan, implement and verify summaries of all slices
//   slice-<s>.yaml     one slice: the slice, plan, implement and verify sections
//   review.yaml        a review of the whole workflow; review-<s>.yaml a review of one slice,
//                      with one section for each review command
//   augment.yaml       the add-ons (04b, 04c, 05b-05z, 08b, 00-sync)
//   ship.yaml          the PR phase, the ship runs, the run log and the rollbacks (08, 09-*)
//   retro.yaml         the retro, the recap and the close record (10-*, 90-*, 99-*)
//
// A record file is { schema: sdlc/v2, type: record, file, slug, slice?, sections }. Each
// section is { name, frontmatter, body }: `name` is the file name of the old layout, so every
// reader and the redirect map can name a section by its old file. The frontmatter keeps the
// fields and the schema type of the old file.
//
// An agent does not write a record. It writes a draft (.draft/<old name>.md, Markdown with
// frontmatter), and `wf.mjs record put` checks the draft and writes its section.
//
// For one release, a reader reads the old layout too: readDoc gives the section when it
// exists, and else the old Markdown file. A file name of the old layout that has no place in
// this table stays a Markdown file.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { writeFileAtomic } from './atomic-write.mjs';
import { deriveFields } from './derive.mjs';
import { withFileLock } from './file-lock.mjs';
import { safeParseFrontmatter } from './frontmatter.mjs';
import { validateFrontmatter, formatValidationErrors } from './schema-validator.mjs';
import { parse, stringify } from './yaml.mjs';
import { undoGitBashPath } from './msys.mjs';
import { agentFix, refuse } from './fix.mjs';

export const RECORD_SCHEMA = 'sdlc/v2';
export const STATE_FILE = 'state.yaml';
export const META_FILE = 'meta.yaml';
export const DRAFT_DIR = '.draft';
export const OLD_DIR = '.old';
export const REDIRECTS_FILE = 'redirects.yaml';
export const INDEX_NAME = '00-index.md';
/** The header line of `.ai/workflows/INDEX.md`. */
export const INDEX_HEADER = '# .ai/workflows/INDEX.md — global workflow registry. Written by scripts only: wf.mjs rebuilds it (index, status) and refreshes the row of a workflow when its index changes (record put, record set, record stage-done). Do not edit it. Columns: slug<TAB>status<TAB>workflow-type<TAB>branch<TAB>updated-at. Sorted alphabetically by slug. Closed workflows are retained.';

// The fields of the index that change at each stage. The rest of the index is cold.
export const HOT_FIELDS = new Set([
  'status', 'current-stage', 'stage-number', 'selected-slice', 'branch', 'open-questions', 'person-tasks',
  'next-command', 'next-invocation', 'recommended-next-invocation', 'progress', 'updated-at',
]);
// The sections of a slice file, in the order of the lifecycle.
const SLICE_STEMS = ['slice', 'plan', 'implement', 'verify'];
const SLICE_FILES = { '03': 'slice', '04': 'plan', '05': 'implement', '06': 'verify' };

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

/** Every record file name of the layout, for the hooks: a script writes these, an agent does not. */
export const RECORD_FILE_RE = /^(state|meta|intake|design|slices|review|augment|ship|retro|redirects)\.yaml$|^(slice|review)-.+\.yaml$/;

/**
 * The place of a file name of the old layout: { file, section, slice } or null.
 * `slices` (the slice names of the roster) splits `07-review-<slice>-<command>.md`.
 */
export function locate(name, { slices = [] } = {}) {
  const n = basename(String(name ?? ''));
  if (n === INDEX_NAME) return { file: STATE_FILE, section: null, slice: null };
  const m = /^(\d{2})([a-z]?)-(.+)\.md$/.exec(n);
  if (!m) return null;
  const [, num, letter, rest] = m;
  if (num === '00' && rest === 'sync' && !letter) return { file: 'augment.yaml', section: 'sync', slice: null };
  if (num === '01' && !letter) return { file: 'intake.yaml', section: rest, slice: null };
  if (num === '02' && !letter) return { file: 'intake.yaml', section: rest, slice: null };
  if (num === '02') return { file: 'design.yaml', section: rest, slice: null };
  const stem = SLICE_FILES[num];
  if (stem && !letter) {
    if (rest === stem) return { file: 'slices.yaml', section: stem, slice: null };
    if (rest.startsWith(`${stem}-`)) {
      const slice = rest.slice(stem.length + 1);
      return { file: `slice-${slice}.yaml`, section: stem, slice };
    }
    return null;
  }
  if (num === '07' && !letter) {
    if (rest.startsWith('design-')) return { file: 'design.yaml', section: rest, slice: null };
    if (rest === 'review') return { file: 'review.yaml', section: 'review', slice: null };
    if (!rest.startsWith('review-')) return null;
    const tail = rest.slice('review-'.length);
    const known = [...slices].sort((a, b) => b.length - a.length).find((s) => tail === s || tail.startsWith(`${s}-`));
    if (known && tail !== known) return { file: `review-${known}.yaml`, section: tail.slice(known.length + 1), slice: known };
    return { file: `review-${tail}.yaml`, section: 'review', slice: tail };
  }
  if (letter && ['04', '05', '08'].includes(num)) return { file: 'augment.yaml', section: rest, slice: null };
  if ((num === '08' || num === '09') && !letter) return { file: 'ship.yaml', section: rest, slice: null };
  if (['10', '90', '99'].includes(num) && !letter) return { file: 'retro.yaml', section: rest, slice: null };
  return null;
}

/** The new place of an old path, as `<file>#<section>`, or null. The redirect map is made of these. */
export function redirectOf(name, opts) {
  const loc = locate(name, opts);
  if (!loc) return null;
  return loc.section ? `${loc.file}#${loc.section}` : `${STATE_FILE} + ${META_FILE}`;
}

/**
 * The place of a record name that was not found, for the not-found answer: ` (a record name, not
 * a file: its place is <file>#<section> of the wf-dir; read it with wf_read or record get)`, or ''
 * for a name that maps to no place.
 */
export function recordPlaceNote(name, opts) {
  const at = redirectOf(name, opts);
  return at ? ` (a record name, not a file: its place is ${at} of the wf-dir; read it with wf_read or record get)` : '';
}

// ---------------------------------------------------------------- files

function readYaml(file) {
  if (!existsSync(file)) return null;
  try { return parse(readFileSync(file, 'utf8')) ?? null; } catch { return null; }
}

/**
 * A record file that a write changes: null when it does not exist. A file that exists and does
 * not parse is refused, so a write never rebuilds it from nothing and drops what it held.
 */
function readYamlForWrite(file) {
  if (!existsSync(file)) return null;
  let value;
  try { value = parse(readFileSync(file, 'utf8')); } catch (e) {
    throw refuse(`${file} does not parse (${String(e?.message ?? e).split('\n')[0]}): repair it first`, agentFix('Repair the file that the error names so that it parses, then run the command again.'));
  }
  if (value != null && (typeof value !== 'object' || Array.isArray(value))) throw refuse(`${file} does not parse as a map: repair it first`, agentFix('Repair the file that the error names so that it holds one map, then run the command again.'));
  return value ?? null;
}

function writeYaml(file, value) {
  writeFileAtomic(file, `${stringify(value)}\n`);
}

// One write of the records of a workflow at a time: a read-modify-write of `record set` or
// `record put` holds the lock of the folder (`records.lock` in it), so two writers lose no field.
const withRecordLock = (dir, fn) => withFileLock(join(dir, 'records'), fn);

const slicesOfDir = (dir) => {
  const roster = readDoc(dir, '03-slice.md')?.frontmatter?.slices;
  return (Array.isArray(roster) ? roster : []).map((s) => (typeof s === 'string' ? s : s?.slug)).filter(Boolean);
};

const stripKeys = (o, keys) => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => !keys.includes(k)));

// ---------------------------------------------------------------- read

/** The index of a workflow as one frontmatter: state.yaml over meta.yaml, or the old 00-index.md. */
function readIndex(dir) {
  const state = readYaml(join(dir, STATE_FILE));
  const cold = readYaml(join(dir, META_FILE));
  if (state || cold) {
    const frontmatter = {
      ...stripKeys(cold, ['schema', 'type', 'body', 'index-type']),
      ...stripKeys(state, ['schema', 'type']),
      schema: 'sdlc/v1',
      type: cold?.['index-type'] ?? 'index',
    };
    return { frontmatter, body: cold?.body ?? '', layout: 'yaml', path: join(dir, STATE_FILE) };
  }
  return readOld(dir, INDEX_NAME);
}

function readOld(dir, name) {
  const path = join(dir, name);
  if (!existsSync(path)) return null;
  const parsed = safeParseFrontmatter(readFileSync(path, 'utf8'), { filePath: path });
  if (parsed.parseError) return { frontmatter: null, body: '', layout: 'md', path, parseError: parsed.parseError };
  return { frontmatter: parsed.data ?? {}, body: parsed.content ?? '', layout: 'md', path };
}

/**
 * One record, by its file name of the old layout: { frontmatter, body, layout, path }, or
 * null when neither layout has it. The new layout wins.
 */
export function readDoc(dir, name, opts = {}) {
  const doc = readDocRaw(dir, name, opts);
  return doc?.frontmatter ? { ...doc, frontmatter: repairCommands(doc.frontmatter) } : doc;
}

function readDocRaw(dir, name, opts = {}) {
  const n = basename(name);
  if (n === INDEX_NAME) return readIndex(dir);
  const loc = locate(n, { slices: opts.slices ?? (/^07-review-/.test(n) ? slicesOfDir(dir) : []) });
  if (loc) {
    const sec = readYaml(join(dir, loc.file))?.sections?.[loc.section];
    if (sec) return { frontmatter: sec.frontmatter ?? {}, body: sec.body ?? '', layout: 'yaml', path: join(dir, loc.file), section: loc.section };
  }
  return readOld(dir, n);
}

/** The frontmatter of one record, or null. */
export const frontmatterOfDoc = (dir, name, opts) => readDoc(dir, name, opts)?.frontmatter ?? null;

/** True when either layout has the record. */
export const hasDoc = (dir, name, opts) => readDoc(dir, name, opts) !== null;

/** The old-layout names of every record of a workflow, in either layout, sorted. */
export function listDocs(dir) {
  if (!existsSync(dir)) return [];
  const names = new Set();
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (!e.isFile()) continue;
    if (e.name === STATE_FILE || e.name === META_FILE) names.add(INDEX_NAME);
    else if (RECORD_FILE_RE.test(e.name) && e.name !== REDIRECTS_FILE) {
      for (const sec of Object.values(readYaml(join(dir, e.name))?.sections ?? {})) if (sec?.name) names.add(sec.name);
    } else if (/^\d{2}[a-z]?-.+\.md$/.test(e.name) || e.name === INDEX_NAME) names.add(e.name);
  }
  return [...names].sort();
}

// ---------------------------------------------------------------- write

function sectionOrder(file, sections) {
  if (!/^slice-/.test(file)) return sections;
  const keys = Object.keys(sections).sort((a, b) => {
    const ia = SLICE_STEMS.indexOf(a); const ib = SLICE_STEMS.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  return Object.fromEntries(keys.map((k) => [k, sections[k]]));
}

function writeIndex(dir, frontmatter, body) {
  const slug = frontmatter.slug ?? basename(dir);
  const hot = {}; const cold = {};
  for (const [k, v] of Object.entries(frontmatter)) {
    if (k === 'schema' || k === 'type') continue;
    (HOT_FIELDS.has(k) ? hot : cold)[k] = v;
  }
  writeYaml(join(dir, STATE_FILE), { schema: RECORD_SCHEMA, type: 'state', slug, ...stripKeys(hot, ['slug']) });
  const indexType = frontmatter.type && frontmatter.type !== 'index' ? { 'index-type': frontmatter.type } : {};
  writeYaml(join(dir, META_FILE), { schema: RECORD_SCHEMA, type: 'meta', ...indexType, ...cold, slug, ...(body && body.trim() ? { body } : {}) });
}

// The fields that hold a command. Git Bash turns `/wf ship x` into `C:/Program Files/Git/wf
// ship x` on the way in; each write stores the value with the Git install path taken off.
export const COMMAND_FIELDS = ['next-invocation', 'recommended-next-invocation', 'resume', 'resume-command'];

const ABSOLUTE = /^(?:[A-Za-z]:[\\/]|\/)/;

/**
 * A path of this computer as a path that holds on any computer, or the value as it is. An
 * absolute path into the folder of workflow `slug` becomes relative to that folder
 * (`verify-evidence/s1/`); one into another part of `.ai/` becomes relative to the project
 * (`.ai/evidence/demo`). Any other value stays: a worktree outside the project is a fact of this
 * computer. A reader still takes an old absolute path.
 */
export function portablePath(value, slug, wfDir = null) {
  if (typeof value !== 'string' || !ABSOLUTE.test(value)) return value;
  const p = value.replace(/\\/g, '/');
  // The wf-dir itself, wherever it is: in the clone of the records repo for a linked project.
  if (wfDir) {
    const d = `${String(wfDir).replace(/\\/g, '/').replace(/\/+$/, '')}/`;
    const same = process.platform === 'win32' || /^[A-Za-z]:/.test(d) ? p.toLowerCase().startsWith(d.toLowerCase()) || `${p}/`.toLowerCase() === d.toLowerCase() : p.startsWith(d) || `${p}/` === d;
    if (same) return p.slice(d.length) || './';
  }
  const at = p.toLowerCase().lastIndexOf('/.ai/');
  if (at < 0) return value;
  const rest = p.slice(at + 1);
  const own = `.ai/workflows/${slug}/`;
  if (slug && rest.toLowerCase().startsWith(own.toLowerCase())) return rest.slice(own.length) || './';
  return rest;
}

/** The frontmatter with every path of this computer made portable (portablePath), at any depth. */
export function portablePaths(frontmatter, slug, wfDir = null) {
  const walk = (v) => {
    if (typeof v === 'string') return portablePath(v, slug, wfDir);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return frontmatter && typeof frontmatter === 'object' ? walk(frontmatter) : frontmatter;
}

/** The frontmatter with each command field repaired (lib/msys.mjs). */
export function repairCommands(frontmatter) {
  if (!frontmatter || typeof frontmatter !== 'object') return frontmatter;
  let out = frontmatter;
  for (const k of COMMAND_FIELDS) {
    const { value, repaired } = undoGitBashPath(frontmatter[k]);
    if (repaired) out = { ...out, [k]: value };
  }
  return out;
}

/** Write one record into the new layout, by its file name of the old layout. Returns its place. */
export function writeDoc(dir, name, doc, opts = {}) {
  return withRecordLock(dir, () => writeDocLocked(dir, name, doc, opts));
}

function writeDocLocked(dir, name, { frontmatter: rawFrontmatter, body = '' }, opts = {}) {
  const n = basename(name);
  // The fields that the record itself determines (lib/derive.mjs) are filled on every write.
  const raw = portablePaths(repairCommands(rawFrontmatter), rawFrontmatter?.slug ?? basename(dir), dir);
  let prior = null;
  try { prior = n === INDEX_NAME ? null : readDoc(dir, n)?.frontmatter ?? null; } catch { prior = null; }
  const frontmatter = deriveFields(n, raw, { stepCount: opts.stepCount ?? null, prior });
  // A body ends with one newline: trailing blank lines carry nothing, and the YAML of the
  // last block of a file would not keep them.
  const text = String(body ?? '').replace(/\r\n/g, '\n').replace(/\n{2,}$/, '\n');
  if (n === INDEX_NAME) {
    writeIndex(dir, frontmatter ?? {}, text);
    retire(dir, n, opts);
    return { file: STATE_FILE, section: null };
  }
  const loc = locate(n, { slices: opts.slices ?? (/^07-review-/.test(n) ? slicesOfDir(dir) : []) });
  if (!loc) throw refuse(`${n} has no place in the record layout`, agentFix('Run the command again with the name of a record of the layout, such as 04-plan-<slice>.md.'));
  const file = join(dir, loc.file);
  const doc = readYamlForWrite(file) ?? {};
  const sections = { ...(doc.sections ?? {}), [loc.section]: { name: n, frontmatter: frontmatter ?? {}, body: text } };
  writeYaml(file, {
    schema: RECORD_SCHEMA,
    type: 'record',
    file: loc.file.replace(/\.yaml$/, ''),
    slug: frontmatter?.slug ?? doc.slug ?? basename(dir),
    ...(loc.slice ? { slice: loc.slice } : {}),
    sections: sectionOrder(loc.file, sections),
  });
  retire(dir, n, opts);
  return loc;
}

/**
 * Move the old Markdown file of a record, when there is one, to .old/ and add its line to
 * redirects.yaml. A record is written in one layout only, so no reader sees a stale copy.
 */
function retire(dir, name, { slices, now = nowIso() } = {}) {
  if (!existsSync(join(dir, name))) return null;
  mkdirSync(join(dir, OLD_DIR), { recursive: true });
  renameSync(join(dir, name), join(dir, OLD_DIR, name));
  const entry = { from: name, to: redirectOf(name, { slices: slices ?? slicesOfDir(dir) }) };
  const prior = readYaml(join(dir, REDIRECTS_FILE))?.redirects ?? [];
  writeYaml(join(dir, REDIRECTS_FILE), {
    schema: RECORD_SCHEMA, type: 'redirects', slug: basename(dir), 'updated-at': now,
    redirects: [...prior.filter((r) => r.from !== name), entry],
  });
  return entry;
}

/** Set or delete (null) the field at a dotted path, making the maps on the way. */
function setPath(obj, key, value) {
  const parts = key.split('.');
  let at = obj;
  for (const p of parts.slice(0, -1)) {
    at[p] = at[p] && typeof at[p] === 'object' && !Array.isArray(at[p]) ? { ...at[p] } : {};
    at = at[p];
  }
  if (value === null) delete at[parts.at(-1)];
  else at[parts.at(-1)] = value;
}

/**
 * Merge field changes into one record, in the new layout. A key with dots names a field in
 * a map (`progress.plan`). A null value deletes the field.
 */
/**
 * Throw when a file that a change of the record `name` would rewrite exists and does not parse:
 * the write would drop what the file held. `record set` checks it before it reads the record.
 */
export function assertWritable(dir, name, opts = {}) {
  const n = basename(name);
  if (n === INDEX_NAME) { for (const f of [STATE_FILE, META_FILE]) readYamlForWrite(join(dir, f)); return; }
  const loc = locate(n, { slices: opts?.slices ?? (/^07-review-/.test(n) ? slicesOfDir(dir) : []) });
  if (loc) readYamlForWrite(join(dir, loc.file));
}

export function setFields(dir, name, changes, { now = nowIso(), opts } = {}) {
  return withRecordLock(dir, () => {
    assertWritable(dir, name, opts);
    const doc = readDoc(dir, name, opts);
    if (!doc || !doc.frontmatter) throw refuse(`no record ${name}${recordPlaceNote(name, opts)} in ${dir}`, agentFix('Run the command again with the name of a record of the workflow.'));
    const fm = { ...doc.frontmatter };
    for (const [k, v] of Object.entries(changes)) setPath(fm, k, v);
    if (!Object.hasOwn(changes, 'updated-at') && Object.hasOwn(fm, 'updated-at')) fm['updated-at'] = now;
    writeDocLocked(dir, name, { frontmatter: fm, body: doc.body }, opts);
    return fm;
  });
}

/**
 * A read-modify-write of the frontmatter of one record under the lock of the folder: `fn(fm)`
 * changes a copy of the frontmatter that was read under the lock, and the copy is written. So a
 * change that builds on a list (`slices[api].status`, the open questions) loses no change of
 * another writer. `updated-at` moves unless `fn` sets it. `fn` may throw to refuse; nothing is
 * written then. Returns the written frontmatter, or the old one when `fn` returns false.
 */
export function updateFields(dir, name, fn, { now = nowIso(), opts, missing = null } = {}) {
  return withRecordLock(dir, () => {
    assertWritable(dir, name, opts);
    const doc = readDoc(dir, name, opts);
    if (!doc || !doc.frontmatter) throw missing ? missing() : refuse(`no record ${name}${recordPlaceNote(name, opts)} in ${dir}`, agentFix('Run the command again with the name of a record of the workflow.'));
    const fm = structuredClone(doc.frontmatter);
    if (fn(fm) === false) return doc.frontmatter;
    if (Object.hasOwn(fm, 'updated-at') && fm['updated-at'] === doc.frontmatter['updated-at']) fm['updated-at'] = now;
    writeDocLocked(dir, name, { frontmatter: fm, body: doc.body }, opts);
    return fm;
  });
}

// ---------------------------------------------------------------- decisions

/**
 * Mark every record that names a superseded decision. `superseded` lists the old ids and
 * `by` is the id of the new entry. A marked record gets `superseded-decisions.<old>: <new>`,
 * so a stage that reads it knows which of its decisions changed. Returns the marked names.
 */
export function markSuperseded(dir, superseded, by) {
  if (!superseded?.length) return [];
  const marked = [];
  for (const name of listDocs(dir)) {
    const doc = readDoc(dir, name);
    if (!doc?.frontmatter) continue;
    const text = `${JSON.stringify(doc.frontmatter)}\n${doc.body ?? ''}`;
    const hits = superseded.filter((id) => new RegExp(`\\b${id}\\b`).test(text));
    if (!hits.length) continue;
    setFields(dir, name, Object.fromEntries(hits.map((id) => [`superseded-decisions.${id}`, by])));
    marked.push(name);
  }
  return marked;
}

// ---------------------------------------------------------------- drafts

/** The draft path of a record. */
export const draftPath = (dir, name) => join(dir, DRAFT_DIR, basename(name));

// A draft that was put moves to .draft/.put/ and stays there until the stage ends
// (`record stage-done` clears the folder). So an agent can edit the same draft again and run
// `record put <name>` once more: put takes the kept draft when .draft/ has none of that name.
export const KEPT_DIR = '.put';

/** The kept draft of a record, beside its draft. */
export const keptPath = (dir, name) => join(dir, DRAFT_DIR, KEPT_DIR, basename(name));

/**
 * Delete the kept drafts of a workflow folder. Returns the number deleted. With `slice`, only the
 * kept drafts of that slice go (`*-<slice>.md`), so a parallel slice keeps its own.
 */
export function clearKept(dir, { slice = null } = {}) {
  const d = join(dir, DRAFT_DIR, KEPT_DIR);
  if (!existsSync(d)) return 0;
  // The slice of a draft is the slice of its record, from the roster: `-api` is not `-public-api`.
  const slices = slice ? slicesOfDir(dir) : [];
  const names = readdirSync(d).filter((n) => !slice || locate(n, { slices })?.slice === slice);
  for (const n of names) rmSync(join(d, n), { recursive: true, force: true });
  if (!readdirSync(d).length) rmSync(d, { recursive: true, force: true });
  return names.length;
}

/** After a put: a draft in .draft/ moves to .draft/.put/, a kept draft stays, any other file goes. */
function keepDraft(path) {
  const home = dirname(path);
  if (basename(home) === KEPT_DIR && basename(dirname(home)) === DRAFT_DIR) return;
  if (basename(home) !== DRAFT_DIR) { rmSync(path, { force: true }); return; }
  const to = join(home, KEPT_DIR, basename(path));
  mkdirSync(dirname(to), { recursive: true });
  rmSync(to, { force: true });
  renameSync(path, to);
}

/**
 * Check a draft and write it into its section, then move the draft to .draft/.put/. Returns
 * { name, file, section, errors }. A draft with errors stays, and nothing is written.
 */
export function putDraft(dir, path, { stepCount = null } = {}) {
  const name = basename(path);
  const errors = [];
  if (!locate(name) && name !== INDEX_NAME) errors.push(`${name} has no place in the record layout`);
  const text = existsSync(path) ? readFileSync(path, 'utf8') : null;
  if (text === null) errors.push(`no draft ${path}`);
  const parsed = text === null ? null : safeParseFrontmatter(text, { filePath: path });
  if (parsed?.parseError) errors.push(`frontmatter: ${parsed.parseError}`);
  // The derived fields are filled before the check, so a draft need not write them.
  let prior = null;
  try { prior = name === INDEX_NAME ? null : readDoc(dir, name)?.frontmatter ?? null; } catch { prior = null; }
  const fm = parsed?.data && Object.keys(parsed.data).length ? deriveFields(name, parsed.data, { stepCount, prior }) : parsed?.data ?? null;
  if (parsed && !parsed.parseError && (!fm || !Object.keys(fm).length)) errors.push('the draft has no frontmatter');
  if (fm && Object.keys(fm).length) {
    if (fm.slug && fm.slug !== basename(dir)) errors.push(`slug ${fm.slug} is not the workflow folder ${basename(dir)}`);
    const v = validateFrontmatter(fm);
    if (!v.valid) errors.push(formatValidationErrors(v.errors));
  }
  if (errors.length) return { name, file: null, section: null, errors };
  let loc;
  // A record file that does not parse refuses the put; the draft stays for the next try.
  try { loc = writeDoc(dir, name, { frontmatter: fm, body: parsed.content }, { stepCount }); } catch (e) {
    return { name, file: null, section: null, errors: [e.message] };
  }
  keepDraft(path);
  return { name, file: loc.file, section: loc.section, errors: [] };
}

// ---------------------------------------------------------------- parts of a record

// A heading of level 1 or 2 outside a code fence ends a `##` section; `###` and below belong to it.
const HEADING = /^(#{1,2})\s+(.*?)(?:\s+#+)?\s*$/;
const FENCE = /^\s*(```|~~~)/;

/**
 * The `##` sections of a body: [{ heading, start, end }], where `start` is the index of the
 * heading line and `end` the index after the last body line. `top` is the text before the first.
 */
export function sectionsOf(body) {
  const lines = String(body ?? '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let fence = null;
  for (let i = 0; i < lines.length; i += 1) {
    const f = FENCE.exec(lines[i]);
    if (f) { fence = fence === null ? f[1] : fence === f[1] ? null : fence; continue; }
    if (fence) continue;
    const h = HEADING.exec(lines[i]);
    if (!h) continue;
    if (out.length && out.at(-1).end === null) out.at(-1).end = i;
    if (h[1] === '##') out.push({ heading: h[2], start: i, end: null });
  }
  if (out.length && out.at(-1).end === null) out.at(-1).end = lines.length;
  return { lines, sections: out };
}

const plainHeading = (h) => String(h).replace(/^#+\s*/, '').trim().toLowerCase();

/** The one section whose heading is `heading` (the case aside; a unique prefix, or a unique heading that holds the words, fits too), or an error that names the headings. */
function findSection(body, heading, verb) {
  const { lines, sections } = sectionsOf(body);
  const want = plainHeading(heading);
  let hits = sections.filter((s) => s.heading.toLowerCase() === want);
  if (!hits.length) hits = sections.filter((s) => s.heading.toLowerCase().startsWith(want));
  // Then a heading that holds the words ("checks" fits "Slice Checks"), the punctuation aside.
  const words = (t) => t.toLowerCase().replace(/[`*_:()]/g, '').replace(/\s+/g, ' ').trim();
  if (!hits.length && want) hits = sections.filter((s) => words(s.heading).includes(words(want)));
  const list = sections.map((s) => s.heading).join(' | ') || 'none';
  if (!hits.length) throw refuse(`${verb}: no section "${heading}"; the ## headings are: ${list}`, agentFix('Run the command again with one of the headings that the error lists.'));
  if (hits.length > 1 && new Set(hits.map((s) => s.heading)).size === 1) {
    throw refuse(`${verb}: the heading "${hits[0].heading}" appears ${hits.length} times; read them with --full, or change one with --replace`, agentFix('Read the sections with --full, or change one of them with --replace <old> --with <new>.'));
  }
  if (hits.length > 1) throw refuse(`${verb}: "${heading}" fits ${hits.length} sections: ${hits.map((s) => s.heading).join(' | ')}; name one of them in full`, agentFix('Run the command again with one of the headings that the error lists, in full.'));
  return { lines, section: hits[0] };
}

/** The body under one `##` heading, without the heading line. */
export function sectionText(body, heading, verb = 'record get') {
  const { lines, section } = findSection(body, heading, verb);
  return `${lines.slice(section.start + 1, section.end).join('\n').trim()}\n`;
}

/** The body with the text under one `##` heading replaced; the heading stays. */
export function replaceSection(body, heading, text, verb = 'record edit') {
  const { lines, section } = findSection(body, heading, verb);
  const last = section.end >= lines.length;
  const middle = ['', ...String(text).replace(/\r\n/g, '\n').trim().split('\n'), ...(last ? [] : [''])];
  return [...lines.slice(0, section.start + 1), ...middle, ...lines.slice(section.end)].join('\n').replace(/\n*$/, '\n');
}

/** The body with one exact text replaced; an error when it matches zero times or more than once. */
export function replaceOnce(body, old, text, verb = 'record edit') {
  const b = String(body ?? '');
  if (!old) throw refuse(`${verb}: --replace needs a text`, agentFix('Run the command again with the old text after --replace.'));
  const n = b.split(old).length - 1;
  if (n === 0) throw refuse(`${verb}: the text of --replace matches nothing in the body`, agentFix('Read the record, then run the command again with a --replace text that is in its body.'));
  if (n > 1) throw refuse(`${verb}: the text of --replace matches ${n} times in the body; give more of the text, so that it matches once`, agentFix('Run the command again with more of the text after --replace, so that it matches once.'));
  const at = b.indexOf(old);
  return b.slice(0, at) + text + b.slice(at + old.length);
}

const bytes = (s) => Buffer.byteLength(String(s ?? ''), 'utf8');

/** The record as text, as `record get` prints it. */
export const docText = (doc) => `---\n${stringify(doc.frontmatter ?? {})}\n---\n${doc.body ?? ''}`;

/** The size of a record, its fields and its `##` sections: { bytes, fields: [{ name, bytes, items? }], top, sections: [{ heading, bytes }] }. */
export function outlineOf(doc) {
  const fm = doc.frontmatter ?? {};
  const fields = Object.entries(fm).map(([name, v]) => ({
    name, bytes: bytes(stringify({ [name]: v })), ...(Array.isArray(v) ? { items: v.length } : {}),
  }));
  const { lines, sections } = sectionsOf(doc.body);
  const top = bytes(lines.slice(0, sections[0]?.start ?? lines.length).join('\n').trim());
  return {
    bytes: bytes(docText(doc)),
    fields,
    top,
    sections: sections.map((s) => ({ heading: s.heading, bytes: bytes(lines.slice(s.start, s.end).join('\n')) })),
  };
}

/** Every draft of a workflow, oldest name first: the index last, so it sees the stage records. */
export function draftsOf(dir) {
  const d = join(dir, DRAFT_DIR);
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => f.endsWith('.md'))
    .sort((a, b) => (a === INDEX_NAME) - (b === INDEX_NAME) || a.localeCompare(b))
    .map((f) => join(d, f));
}

// ---------------------------------------------------------------- migration

/**
 * Move a workflow of the old layout into the new one. Each old record is written into its
 * section and moved to .old/; redirects.yaml maps each old path to its new place. A record
 * whose section exists already is moved only.
 */
export function migrateWorkflow(dir, { now = nowIso() } = {}) {
  const slices = slicesOfDir(dir);
  const moved = [];
  const kept = [];
  const old = readdirSync(dir).filter((f) => /^\d{2}[a-z]?-.+\.md$/.test(f)).sort((a, b) => (a === INDEX_NAME) - (b === INDEX_NAME) || a.localeCompare(b));
  for (const name of old) {
    const loc = locate(name, { slices });
    if (!loc) { kept.push(name); continue; }
    const doc = readOld(dir, name);
    if (!doc?.frontmatter) { kept.push(name); continue; }
    const sec = loc.section ? readYaml(join(dir, loc.file))?.sections?.[loc.section] : null;
    const hasNew = loc.section ? !!sec : existsSync(join(dir, STATE_FILE));
    // writeDoc retires the old file; a record whose section exists already is only retired.
    if (!hasNew) writeDoc(dir, name, doc, { slices, now });
    else retire(dir, name, { slices, now });
    moved.push({ from: name, to: redirectOf(name, { slices }) });
  }
  return { moved, kept };
}
