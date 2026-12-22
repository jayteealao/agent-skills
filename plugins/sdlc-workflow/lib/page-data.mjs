// What a page may ask of the viewer: keep a value, keep a list, and read a named view of the
// work of wf.
//
// The head of the artifact names what the page may do (`capabilities`). The page cannot change
// the head, so it cannot give itself more. Each call is checked here, before any work.
//
//   state      one value for each key; the last write counts
//   data       a list of items with an id, for a board or a checklist. Two writers change
//              different fields of one item and keep both
//   queries    one of the views below. A page names a view and never sends a question of its own
//
// Each write is a file that is only added, `data/<key>/<stamp>-<machine>-<id>.json`, and a read
// folds them. The agent reads and writes the same data with `artifact data`.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

import { artifactDir, readHead } from './artifacts.mjs';
import { writeJson } from './design-surface.mjs';
import { agentFix, refuse } from './fix.mjs';
import { machineName } from './home.mjs';

const KEY_RE = /^[a-z0-9][a-z0-9._-]{0,60}$/i;
const ITEM_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,60}$/;
export const MAX_VALUE = 32 * 1024;
export const MAX_DATA = 1024 * 1024;
const isObject = (x) => x && typeof x === 'object' && !Array.isArray(x);
const no = (code, message, fix, more = {}) => refuse(message, agentFix(fix), { code, ...more });

const dirOf = (root, id, key) => join(artifactDir(root, id), 'data', key);
const needKey = (key) => { if (typeof key !== 'string' || !KEY_RE.test(key)) throw no('invalid', 'a key has 1 to 61 letters, digits, dots, dashes and _', 'Give a plain key, for example "board".'); return key.toLowerCase(); };

function eventsOf(root, id, key) {
  let names = [];
  try { names = readdirSync(dirOf(root, id, key)).filter((n) => n.endsWith('.json')).sort(); } catch { return []; }
  const out = [];
  for (const n of names) { try { const e = JSON.parse(readFileSync(join(dirOf(root, id, key), n), 'utf8')); if (isObject(e)) out.push(e); } catch { /* half a sync */ } }
  return out;
}
/** The value of a key, or null. */
export const stateOf = (root, id, key) => eventsOf(root, id, needKey(key)).findLast((e) => e.do === 'set')?.value ?? null;

/**
 * The items of a list: `[{ id, value, at, by }]`, in the order in which they came. An object keeps
 * the last write of each field, so a change of the person and one of the agent both stay. A field
 * that is null is gone. An item that was removed comes back only with a new whole value.
 */
export function listOf(root, id, key) {
  const items = new Map();
  for (const e of eventsOf(root, id, needKey(key))) {
    if (e.do === 'snapshot' && isObject(e.items)) { items.clear(); for (const [k, v] of Object.entries(e.items)) items.set(k, { id: k, value: v, at: e.at, by: e.by }); continue; }
    if (typeof e.id !== 'string') continue;
    if (e.do === 'remove') { items.delete(e.id); continue; }
    if (e.do !== 'put') continue;
    const was = items.get(e.id);
    const value = was && isObject(was.value) && isObject(e.value) ? Object.fromEntries(Object.entries({ ...was.value, ...e.value }).filter(([, v]) => v !== null)) : e.value;
    items.set(e.id, { id: e.id, value, at: e.at, by: e.by, seq: was?.seq ?? items.size });
  }
  return [...items.values()].map(({ seq: _, ...x }) => x);
}

function bytesOf(root, id) {
  let n = 0;
  const base = join(artifactDir(root, id), 'data');
  try { for (const k of readdirSync(base)) for (const f of readdirSync(join(base, k))) n += statSync(join(base, k, f)).size; } catch { /* no data yet */ }
  return n;
}
let last = 0;
function add(root, id, key, event, by) {
  const text = JSON.stringify(event);
  if (text.length > MAX_VALUE) throw no('too_large', `one value has at most ${MAX_VALUE / 1024} KB`, 'Keep less in one value, or split it into items.');
  if (bytesOf(root, id) + text.length > MAX_DATA) throw no('too_large', `the data of an artifact has at most ${MAX_DATA / 1024} KB, all its changes included`, 'Start a new key or a new artifact, or keep the data in a file of the version.');
  last = Math.max(last + 1, Date.now());
  const at = new Date(last).toISOString();
  writeJson(join(dirOf(root, id, key), `${at.replace(/[-:.]/g, '')}-${machineName()}-${randomBytes(3).toString('hex')}.json`), { ...event, at, by });
}
export function setState(root, id, key, value, by = 'person') { add(root, id, needKey(key), { do: 'set', value: value ?? null }, by); return value ?? null; }
export function putItem(root, id, key, item, value, by = 'person') {
  if (typeof item !== 'string' || !ITEM_RE.test(item)) throw no('invalid', 'the id of an item has letters, digits, dots, dashes and _', 'Give each item a plain id.');
  const was = listOf(root, id, key).find((x) => x.id === item);
  // A write that changes nothing makes no file.
  const next = was && isObject(was.value) && isObject(value) ? Object.entries(value).some(([k, v]) => JSON.stringify(was.value[k] ?? null) !== JSON.stringify(v ?? null)) : JSON.stringify(was?.value) !== JSON.stringify(value);
  if (next) add(root, id, needKey(key), { do: 'put', id: item, value: value ?? null }, by);
  return listOf(root, id, key).find((x) => x.id === item) ?? null;
}
export function removeItem(root, id, key, item, by = 'person') { if (listOf(root, id, key).some((x) => x.id === item)) add(root, id, needKey(key), { do: 'remove', id: item }, by); return null; }

/* ───────────────────────── the views of wf ───────────────────────── */

const QUERIES = {
  /** The workflows of the project: `[{ slug, title, stage, status, updated }]`. */
  workflows: async (root) => { const { artifactWorkflows } = await import('./artifact-queries.mjs'); return artifactWorkflows(root); },
  /** The slices of a workflow with their stage and state. */
  slices: async (root, args) => { const { artifactSlices } = await import('./artifact-queries.mjs'); return artifactSlices(root, args); },
  /** The open findings of a workflow, by severity. */
  findings: async (root, args) => { const { artifactFindings } = await import('./artifact-queries.mjs'); return artifactFindings(root, args); },
  /** Where the runs of the project stand. */
  runs: async (root) => { const { artifactRuns } = await import('./artifact-queries.mjs'); return artifactRuns(root); },
};
export const QUERY_NAMES = Object.freeze(Object.keys(QUERIES));

// The capability that each call needs. A call that is not here has no work behind it.
const NEEDS = { 'state.get': 'state', 'state.set': 'state', 'data.list': 'data', 'data.put': 'data', 'data.remove': 'data', query: 'queries' };

/** Answer one call of a page. The viewer sends it with the write token of the person. */
export async function answerCall(root, id, method, params) {
  const need = Object.hasOwn(NEEDS, method) ? NEEDS[method] : null;
  if (!need) throw no('not_found', `there is no call ${String(method).slice(0, 40)}`, `Use one of: ${Object.keys(NEEDS).join(', ')}.`);
  if (!(readHead(root, id)?.capabilities ?? []).includes(need)) throw no('not_granted', `this artifact may not use ${need}`, `Publish it with --capabilities ${need}.`, { status: 403 });
  const p = isObject(params) ? params : {};
  switch (method) {
    case 'state.get': return stateOf(root, id, p.key);
    case 'state.set': return setState(root, id, p.key, p.value);
    case 'data.list': return listOf(root, id, p.key);
    case 'data.put': return putItem(root, id, p.key, p.id, p.value);
    case 'data.remove': return removeItem(root, id, p.key, p.id);
    default: {
      if (!Object.hasOwn(QUERIES, String(p.name))) throw no('not_found', `there is no view ${String(p.name).slice(0, 40)}`, `Use one of: ${QUERY_NAMES.join(', ')}.`);
      const args = isObject(p.args) ? p.args : {};
      return QUERIES[p.name](root, { slug: typeof args.slug === 'string' && /^[a-z0-9][a-z0-9._-]*$/.test(args.slug) ? args.slug : null });
    }
  }
}
