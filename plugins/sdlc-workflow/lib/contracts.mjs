// The contracts that one /wf call reads before its reference (skills/wf/SKILL.md, "Role").
//
// Three bind every call: the host contract (only "Every host" and the section of the host), the
// steer contract of the decision store, and the shape of the chat return. The others load by
// need: a contract that the reference of the key, or an `always` procedure row of its
// `## Requires` table, links; a need that the key states below; or, for the talk, a run that has
// messages. The dispatch prints the list on its `contracts:` line, and scripts/lint-load.mjs
// measures the same list.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';

import { HOSTS, PLUGIN_ROOT } from './registry.mjs';
import { parseRequires } from './requires-tables.mjs';

export const REFERENCE_ROOT = join(PLUGIN_ROOT, 'skills', 'wf', 'reference');

/**
 * Each contract, in the order of reading, with the condition that loads it. `why` is the line of
 * the table of SKILL.md.
 */
export const CONTRACTS = [
  { file: '_host-invocation.md', when: 'always', why: 'the host contract' },
  { file: '_decisions.md', when: 'always', why: 'the steer contract' },
  { file: '_chat-return.md', when: 'always', why: 'the chat return' },
  { file: '_records.md', when: 'records', why: 'the stage reads or writes a record' },
  { file: '_requires.md', when: 'requires', why: 'the reference has a `## Requires` table' },
  { file: '_talk.md', when: 'talk', why: 'the run has messages' },
  { file: '_subagents.md', when: 'spawns', why: 'the stage starts sub-agents' },
  { file: '_workflow-rules.md', when: 'commits', why: 'the stage commits or makes a worktree' },
  { file: '_output-boundary.md', when: 'outside', why: 'the stage writes outside text (a PR, an issue, a release note)' },
];

const NEED_OF = Object.fromEntries(CONTRACTS.filter((c) => c.when !== 'always').map((c) => [c.file, c.when]));

/**
 * The needs that a key has beyond the links of its reference: a key whose reference loads a
 * further file that holds the work (a review command, the PR phase of ship) states them here.
 */
export const KEY_NEEDS = {
  review: ['spawns', 'commits'],
  ship: ['outside', 'spawns'],
  handoff: ['outside', 'spawns'],
  yolo: ['spawns', 'commits', 'talk'],
  campaign: ['spawns', 'commits', 'talk'],
  orchestrate: ['spawns', 'commits'],
  probe: ['spawns'],
  study: ['spawns'],
  docs: ['outside'],
  loop: ['records'],
  status: ['records'],
};

/**
 * The contracts that hold one section for each host: the section that binds every host, then
 * one section per host by its name (`Claude Code`, `Codex`, `pi`).
 */
export const HOST_SPLIT = {
  '_host-invocation.md': 'Every host',
  '_subagents.md': 'Rules that hold under every host',
};

/** The sections of a host-split contract for a host id (`claude`, `codex`, `pi`); every host section with no host. */
export function hostSections(host, file = '_host-invocation.md') {
  const common = HOST_SPLIT[file];
  if (!common) return [];
  const row = HOSTS.find(([id]) => id === host);
  return row ? [common, row[1]] : [common, ...HOSTS.map(([, name]) => name)];
}

const readRef = (rel) => {
  const abs = join(REFERENCE_ROOT, rel);
  return existsSync(abs) && statSync(abs).isFile() ? readFileSync(abs, 'utf8').replace(/\r\n/g, '\n') : '';
};

/** The `always` procedure files of the `## Requires` table of a reference text, relative to reference/. */
export function alwaysProcedures(text) {
  const { rows } = parseRequires(text);
  return (rows ?? []).filter((r) => r.kind === 'procedure' && r.when === 'always' && r.file).map((r) => posix.normalize(r.input));
}

/**
 * The needs of a call: the contracts that its references link, the needs of the key, and the talk.
 * @param {{ key?: string|null, references?: string[], talk?: boolean }} call
 *   `references` are paths relative to the plugin skill folder (`reference/implement.md`), or to reference/.
 */
export function needsOf({ key = null, references = [], talk = false } = {}) {
  const needs = new Set();
  let requires = false;
  for (const ref of references) {
    const rel = String(ref).replace(/^reference\//, '');
    const text = readRef(rel);
    if (!text) continue;
    if (/^##\s+Requires\s*$/m.test(text)) requires = true;
    const texts = [text, ...alwaysProcedures(text).map(readRef)];
    for (const t of texts) {
      for (const [file, need] of Object.entries(NEED_OF)) if (t.includes(`${file}`)) needs.add(need);
    }
  }
  // The requires contract loads with a table of the call's own; a link to it alone is a mention.
  if (requires) needs.add('requires');
  else needs.delete('requires');
  for (const n of KEY_NEEDS[String(key ?? '').split(' ')[0]] ?? []) needs.add(n);
  if (talk) needs.add('talk');
  return needs;
}

/**
 * The stages that can run on the short base: the brief of the stage states the rules of the
 * contracts that it leaves out, so the agent reads the brief, the reference and _records.md.
 * The switch is off unless SDLC_SHORT_BASE is 1, until an eval shows that the short base does
 * no worse (tests/evals/wf-short-base.mjs).
 */
export const SHORT_BASE_KEYS = ['implement', 'verify', 'review'];
export const shortBaseOn = (env = process.env) => env.SDLC_SHORT_BASE === '1';
/** Whether a call of a key runs on the short base. */
export const onShortBase = (key, on = shortBaseOn()) => Boolean(on) && SHORT_BASE_KEYS.includes(String(key ?? '').split(' ')[0]);

/**
 * The contracts of one call, in reading order: `[{ file, sections }]`, where `sections` is empty
 * for the whole file. On the short base, only _records.md: the brief states the rest.
 */
export function contractsFor({ key = null, references = [], host = null, talk = false, shortBase = false } = {}) {
  if (onShortBase(key, shortBase)) return [{ file: '_records.md', sections: [], shortBase: true }];
  const needs = needsOf({ key, references, talk });
  return CONTRACTS
    .filter((c) => c.when === 'always' || needs.has(c.when))
    .map((c) => ({ file: c.file, sections: hostSections(host, c.file) }));
}

/** The `contracts:` line of the dispatch. */
export function contractsLine(list) {
  const short = list.some((c) => c.shortBase) ? ' · short base: read the brief of the stage first; it states the rules of the other contracts' : '';
  return `contracts: ${list.map((c) => `reference/${c.file}${c.sections.length ? ` (${c.sections.join('; ')})` : ''}`).join(', ')}${short}`;
}

/** Whether the talk log of a workflow folder holds any message. */
export function talkOpen(wfDir) {
  if (!wfDir) return false;
  try {
    const p = join(wfDir, 'talk.jsonl');
    return existsSync(p) && statSync(p).size > 0;
  } catch { return false; }
}
