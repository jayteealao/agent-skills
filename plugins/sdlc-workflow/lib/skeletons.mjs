// The skeleton of a stage record and the size limits of every record body.
//
// A skeleton (schemas/skeletons/<type>.json) names the `##` sections of a record of one type, in
// order, each with a one-line purpose, and a `when` for a section that only some runs write.
// `record draft <name>` of a record that does not exist yet writes the frontmatter template of the
// type (`stamp`) and the skeleton body, so the stage reference need not restate the schema.
//
// The size limits hold for every put: a record holds the result, and raw output (test logs, tool
// dumps, page captures) goes to an evidence file that the record cites. A body over the limit is
// refused when it grows past the stored body; a section over its limit is a warning.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { PLUGIN_ROOT } from './registry.mjs';

export const SKELETON_DIR = join(PLUGIN_ROOT, 'schemas', 'skeletons');
/** The characters of a record body, and of one `##` section of it. */
export const BODY_LIMIT = 60_000;
export const SECTION_LIMIT = 12_000;

/** Every skeleton, by its type. */
export function skeletons(dir = SKELETON_DIR) {
  const out = {};
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    const s = JSON.parse(readFileSync(join(dir, f), 'utf8'));
    out[s.type] = s;
  }
  return out;
}

/** The pattern of a record name of a skeleton: `05-implement-<slice>.md` → /^05-implement-([^.]+)\.md$/. */
const patternOf = (record) => new RegExp(`^${record.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('<slice>', '([^.]+)')}$`);

/** The skeleton of a record name, with the slice that the name carries: `{ skeleton, slice }`, or null. */
export function skeletonFor(name, all = skeletons()) {
  const n = String(name).endsWith('.md') ? String(name) : `${name}.md`;
  for (const s of Object.values(all)) {
    for (const record of s.records ?? []) {
      const m = patternOf(record).exec(n);
      if (m) return { skeleton: s, slice: m[1] ?? null, name: n };
    }
  }
  return null;
}

/** The body of a skeleton: the title, and each section heading with its purpose as a comment. */
export function skeletonBody(skeleton, { slice = null } = {}) {
  const limits = limitsOf(skeleton);
  const title = String(skeleton.title ?? `# ${skeleton.type}`).replace('<slice-name>', slice ?? '<slice-name>');
  const parts = [title, ''];
  for (const s of skeleton.sections ?? []) {
    parts.push(`## ${s.heading}`, '', `<!-- ${s.purpose}${s.when ? ` (only when ${s.when}; else leave the section out)` : ''}. At most ${limits.section} characters. -->`, '');
  }
  parts.push(`<!-- The whole body: at most ${limits.body} characters. Raw output goes to an evidence file that the record cites. Delete these comments. -->`, '');
  return parts.join('\n');
}

export function limitsOf(skeleton = null) {
  return { body: skeleton?.limits?.body ?? BODY_LIMIT, section: skeleton?.limits?.section ?? SECTION_LIMIT };
}

/** The `##` sections of a body with their sizes, outside code fences. */
export function sectionSizes(body) {
  const lines = String(body ?? '').replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let fence = false;
  let cur = null;
  for (const line of lines) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const m = !fence && /^##\s+(.+?)\s*$/.exec(line);
    if (m) { cur = { heading: m[1], chars: 0 }; out.push(cur); continue; }
    if (cur) cur.chars += line.length + 1;
  }
  return out;
}

/**
 * The size of a record body against its limits: `{ refusals, warnings }`. A body over the limit
 * is refused only when it is larger than the stored body, so a record that is already over the
 * limit takes a put that does not grow it.
 */
export function sizeProblems(name, body, { stored = null, all } = {}) {
  const found = skeletonFor(name, all);
  const limits = limitsOf(found?.skeleton);
  const size = String(body ?? '').length;
  const before = stored == null ? 0 : String(stored).length;
  const refusals = [];
  const warnings = [];
  const largest = sectionSizes(body).sort((a, b) => b.chars - a.chars).slice(0, 3).map((s) => `## ${s.heading} (${s.chars})`).join(', ');
  if (size > limits.body && size > before) {
    refusals.push(`the body of ${name} has ${size} characters, over the limit of ${limits.body}${largest ? `; the largest sections: ${largest}` : ''}. Keep the result in the record and move raw output (logs, dumps, captures) to an evidence file that the record cites by its path`);
  }
  for (const s of sectionSizes(body)) {
    if (s.chars > limits.section) warnings.push(`## ${s.heading} of ${name} has ${s.chars} characters, over ${limits.section}: a brief cuts it there; move raw output to an evidence file`);
  }
  return { refusals, warnings };
}
