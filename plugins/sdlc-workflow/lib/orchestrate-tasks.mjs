// lib/orchestrate-tasks.mjs — the task file of one unit of /wf orchestrate, written by the script.
//
// The lead writes only the body of a unit: what to do, in its own words. The script writes the
// rest from the templates of skills/wf/reference/orchestrate/_tasks.md, read by heading, so the
// templates have one copy: the common head, the template of the role, and the common tail. It
// fills in the outcomes that the unit serves, the files that it may change, the steers and the
// rules, the result path and its check, the commit trailer, and, for the roles that read it only,
// the path of the holdout set.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { agentFix, refuse } from './fix.mjs';
import { ROLES } from './orchestrate.mjs';

const TASKS_FILE = join(fileURLToPath(new URL('..', import.meta.url)), 'skills', 'wf', 'reference', 'orchestrate', '_tasks.md');
const str = (v) => String(v ?? '').trim();
const list = (v) => (Array.isArray(v) ? v : []);

/** The template of each heading of _tasks.md: the text of the first ```text block under it. */
export function templates(text = readFileSync(TASKS_FILE, 'utf8')) {
  const out = {};
  const parts = String(text).replace(/\r\n/g, '\n').split(/^## /m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf('\n');
    const heading = part.slice(0, nl).trim();
    const m = /```text\n([\s\S]*?)\n```/.exec(part.slice(nl));
    if (!m) continue;
    // A heading names one role or several: "`builder` and `builder-hard`".
    const names = [...heading.matchAll(/`([a-z-]+)`/g)].map((x) => x[1]);
    for (const k of names.length ? names : [heading.toLowerCase()]) out[k] = m[1];
  }
  return out;
}

const fill = (text, values) => text.replace(/\{\{([a-z-]+)\}\}/g, (all, k) => (values[k] == null || values[k] === '' ? 'none' : String(values[k])));

const proofLine = (o) => {
  const p = o.proof ?? {};
  if (o.kind === 'measure') return `measured by \`${str(p.command)}\`${str(p.expect) ? `, which must print "${p.expect}"` : ''}${str(p.field) ? `, ${p.field} ${p.bar}` : ''}`;
  if (o.kind === 'behaviour') return `seen on ${str(p.surface)}: ${str(p.evidence)}`;
  if (o.kind === 'design') return `the approved design of ${str(p.record)}, screens ${list(p.screens).join(', ')}`;
  if (o.kind === 'artifact') return `the deliverable ${str(p.deliverable)}, judged against its questions and its sources`;
  return '';
};

/**
 * The whole task of a unit. `ctx` has what the script knows; `unit` is the stored unit with its
 * `body` (the lead's text). A role that does not read the holdout never gets its path.
 */
export function renderTask(unit, ctx, { tpl = templates() } = {}) {
  const role = ROLES[unit.role];
  if (!role) throw refuse(`${unit.role} is not a role`, agentFix('Correct role in the unit file.'));
  const head = tpl['the common head'];
  const tail = tpl['the common tail'];
  const own = tpl[unit.role];
  if (!head || !tail || !own) throw refuse(`the templates of ${unit.role} are missing in _tasks.md`, agentFix('Restore skills/wf/reference/orchestrate/_tasks.md from the plugin.'));
  const name = `${unit.role}:${unit.n}`;
  const outcomes = list(ctx.outcomes);
  const values = {
    'skill-dir': ctx.skillDir, root: ctx.checkout ?? ctx.root, 'records-root': ctx.root, slug: ctx.slug, branch: ctx.branch ?? 'the branch of the run', role: unit.role, n: unit.n, name,
    result: ctx.resultFile, check: ctx.checkCommand, steers: ctx.steers || 'none', contract: ctx.contractPath, evidence: ctx.evidenceDir,
    trailer: ctx.trailer ? `\n${ctx.trailer}` : '', range: unit.range ? `${unit.range.from}..${unit.range.to}` : `${ctx.base ?? '<the base of the run>'}..HEAD`,
    holdout: role.holdout && ctx.holdout ? ctx.holdout : null, working: role.holdout && ctx.holdoutSets ? ctx.holdoutSets.working : null,
    reserve: role.holdout && ctx.holdoutSets ? ctx.holdoutSets.reserve : null, checkout: ctx.checkout ?? ctx.root,
  };
  const sections = [fill(head, values), '', `## Unit ${unit.n}: ${str(unit.title) || unit.role}`, ''];
  if (outcomes.length) {
    sections.push('It serves these outcomes of the contract. Each one must be true when you are done:');
    for (const o of outcomes) sections.push(`- ${o.id}: ${str(o.says)} (${proofLine(o)})`);
    sections.push('');
  }
  if (role.builds || role.measures) {
    sections.push(`Files that you may change: ${list(unit.files).length ? list(unit.files).join(', ') : 'none'}. Change no other file. When the work needs another file, stop with status "blocked" and name the file in "left": the lead widens the unit.`, '');
  }
  if (str(unit.body)) sections.push('What to do:', str(unit.body), '');
  if (str(unit.extra)) sections.push('The rules of this milestone:', str(unit.extra), '');
  if (list(ctx.effects).length) {
    sections.push('Things in reach that you must not touch, with their guard. When you are about to touch one, stop and report it in your result:');
    for (const e of ctx.effects) sections.push(`- ${str(e.effect)}: ${str(e.guard)}`);
    sections.push('');
  }
  if (ctx.device) sections.push(`You may use the device ${ctx.device.serial}: the person allowed it in ${ctx.device.decision}. Use no other device, and never the physical phone of the person otherwise.`, '');
  sections.push(fill(own, values), '', fill(tail, values));
  return `${sections.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}
