// What the person keeps for the artifacts of every project: their default look, their own styles
// and their templates. It lives beside the projects of the records, in `_person/artifacts/`, so
// each computer has it. Without a records home it lives in the wf home of this computer.
//
//   defaults.json          { look }
//   styles/<id>.json       a style of the person (artifact-styles)
//   templates/<id>.json    { name, kind, look, html, note }
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { writeJson } from './design-surface.mjs';
import { agentFix, refuse } from './fix.mjs';
import { sdlcHomeDir } from './home.mjs';
import { recordsHome } from './records-root.mjs';
import { commitPaths } from './records-sync.mjs';

export const PERSON_DIR = '_person/artifacts';
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,40}$/;
const isObject = (x) => x && typeof x === 'object' && !Array.isArray(x);
const readJson = (p) => { try { const j = JSON.parse(readFileSync(p, 'utf8')); return isObject(j) ? j : null; } catch { return null; } };

/** True when this computer keeps its records in a records repo. */
const shared = () => existsSync(join(recordsHome(), '.git'));
export const personalDir = () => (shared() ? join(recordsHome(), ...PERSON_DIR.split('/')) : join(sdlcHomeDir(), 'person', 'artifacts'));

const namesIn = (dir) => { try { return readdirSync(dir).filter((n) => n.endsWith('.json') && NAME_RE.test(n.slice(0, -5))).sort(); } catch { return []; } };
const folder = (name) => Object.fromEntries(namesIn(join(personalDir(), name)).map((n) => [n.slice(0, -5), readJson(join(personalDir(), name, n))]).filter(([, v]) => v));

let held = { key: '', value: null };
/** `{ look, styles }` of the person. It is read again when a file of it changed. */
export function readPersonal() {
  const dir = personalDir();
  const files = [join(dir, 'defaults.json'), ...namesIn(join(dir, 'styles')).map((n) => join(dir, 'styles', n))];
  const key = files.map((f) => { try { const s = statSync(f); return `${f}:${s.size}:${s.mtimeMs}`; } catch { return ''; } }).join('|') || dir;
  if (held.key !== key || !held.value) held = { key, value: { look: readJson(files[0])?.look ?? {}, styles: folder('styles') } };
  return held.value;
}
export const readTemplates = () => folder('templates');

function save(rel, value, message) {
  const file = join(personalDir(), ...rel.split('/'));
  if (value === null) rmSync(file, { force: true }); else writeJson(file, value);
  held = { key: '', value: null };
  if (shared()) commitPaths(recordsHome(), { paths: [`${PERSON_DIR}/${rel}`], message, pushArgs: ['records', 'push', process.cwd()] });
}
/** A name of the person as the name of a file. */
export function personalId(name) {
  const id = String(name ?? '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  if (!NAME_RE.test(id)) throw refuse('the name has no letter or digit', agentFix('Give a short name in letters and digits.'));
  return id;
}
export const saveDefaults = (look) => save('defaults.json', { look }, 'the default look of the artifacts');
export function saveStyle(name, style) { const id = personalId(name); save(`styles/${id}.json`, { ...style, id, name: String(name).slice(0, 60) }, `an artifact style: ${id}`); return id; }
export function saveTemplate(name, template) { const id = personalId(name); save(`templates/${id}.json`, { ...template, name: String(name).slice(0, 80) }, `an artifact template: ${id}`); return id; }
export function removePersonal(kind, id) {
  if (!['styles', 'templates'].includes(kind) || !NAME_RE.test(id)) throw refuse('there is no such style or template', agentFix('Name one of the list.'));
  save(`${kind}/${id}.json`, null, `remove an artifact ${kind.slice(0, -1)}: ${id}`);
}
