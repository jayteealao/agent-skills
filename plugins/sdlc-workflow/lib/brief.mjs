// The brief of a stage agent: the few parts of the records that the stage needs, built by code.
//
//   card       the `## Card` section of the stage reference: the short rules of the stage
//   slice      the goal, scope and acceptance criteria of the slice (03-slice-<slice>.md), or the
//              acceptance criteria of the workflow when there is no slice
//   plan       the sections of 04-plan-<slice>.md that the stage acts on
//   tests      the suites that the stage runs, from the test profile, and the time box
//   decisions  the live entries of the decision store in the scope of the slice
//   context    the row of the source mode of the workflow (_source-modes.md) for the stage, and
//              the procedure files of its ## Requires table that apply to this run
//
// The stage agent still reads its stage reference. The brief replaces the policy prose that a
// driver used to copy into each prompt, and the records that each agent used to read whole.
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';

import { decisionShort, decisionsOf, liveDecisions, wholeAnswerAt } from './decisions.mjs';
import { clip, fitLines } from './output-budget.mjs';
import { planDrift, planDriftLines } from './plan-drift.mjs';
import { readRules, ruleCheckLine, ruleLine } from './project-rules.mjs';
import { STAGE_SUITES, SUITES, budgetLine, checkLimit, profileLines, readProfile, timeBox } from './test-profile.mjs';
import { coverageLine, coveredAt } from './suite-runs.mjs';
import { INDEX_NAME, readDoc, redirectOf, sectionsOf } from './records.mjs';
import { resolveRequires } from './requires-resolve.mjs';
import { reviewBase } from './review-base.mjs';
import { stepCheckout } from './steps.mjs';
import { onShortBase, shortBaseOn } from './contracts.mjs';
import { workflowDir } from './records-root.mjs';
import { skillDirLine, skillDirOf } from './skill-dir.mjs';
import { carriedLines, readUnplaced } from './carried-reds.mjs';
import { readChecks, unmetLines } from './slice-checks.mjs';
import { deferredToVerifyLines } from './stage-gates.mjs';
import { actorOf, inboxOf, messageLine, readTalk } from './talk.mjs';
import { foldState, foldedInto, listSteersOf, packetOfWorkflow } from './packet-scope.mjs';
import { readLedger } from './findings.mjs';

// The budgets of a brief, in characters. Each binding kind has its own, so the rules of a project
// never leave its steers out: the project rules, the steers and notes, and the answers. A brief
// comes whole in one read (the MCP server does not page it), so these keep it near 30,000.
export const BRIEF_RULES_BUDGET = 8_000;
export const BRIEF_STEERS_BUDGET = 10_000;
export const BRIEF_DECISIONS_BUDGET = 5_000;
/** The fewest characters of a project rule when the rules are cut to fit their budget. */
export const BRIEF_RULE_MIN = 200;
/** The characters of the answer in one line of a brief. */
export const BRIEF_ANSWER = 160;

/** One line of a decision in a brief: the line of a list, with the answer cut to 160 characters and the read of the whole answer. */
export const briefLine = (e, slug = null) => decisionShort(e, { answer: BRIEF_ANSWER, where: (x) => wholeAnswerAt(x, slug) });

export const CARD_HEADING = 'Card';
// A section longer than this is cut, and the brief names the file to read for the rest.
export const SECTION_CAP = 12000;

// The plan sections that each stage acts on. A stage that is not named takes no plan section.
export const PLAN_SECTIONS = {
  implement: ['Likely Files / Areas to Touch', 'Step-by-Step Plan', 'Slice Checks', 'Handover'],
  verify: ['Verification Strategy', 'Test / Verification Plan'],
  review: ['Proposed Change Strategy', 'Handover'],
};

const SLICE_SECTIONS = ['Goal', 'Scope', 'Acceptance Criteria'];

const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : null);
const body = (text) => String(text).replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, '');

/** The text under a `## <heading>` of a markdown file, to the next `## ` or `# ` heading, or null. */
export function sectionOf(text, heading) {
  if (text == null) return null;
  const lines = body(text).split(/\r?\n/);
  const want = heading.toLowerCase();
  let fence = false;
  let at = -1;
  for (let i = 0; i < lines.length; i += 1) {
    if (/^(```|~~~)/.test(lines[i])) fence = !fence;
    if (fence) continue;
    const m = /^##\s+(.+?)\s*#*\s*$/.exec(lines[i]);
    if (m && m[1].replace(/`/g, '').toLowerCase() === want) { at = i; break; }
  }
  if (at < 0) return null;
  const out = [];
  fence = false;
  for (let i = at + 1; i < lines.length; i += 1) {
    if (/^(```|~~~)/.test(lines[i])) fence = !fence;
    if (!fence && /^#{1,2}\s/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join('\n').trim();
}

const capped = (text, file) => (text.length > SECTION_CAP
  ? `${text.slice(0, SECTION_CAP)}\n\n(cut at ${SECTION_CAP} characters: read ${file} for the rest)`
  : text);

/** The stages whose row of _source-modes.md has a column of their own. */
const SOURCE_STAGES = new Set(['implement', 'verify', 'review']);

/**
 * The row of the source mode of a `workflow-type` (reference/_source-modes.md) as lines: the lead
 * record, the acceptance source, the record names, and the action of the stage. Null when the file
 * or the row is missing.
 */
export function sourceModeLines(referenceRoot, workflowType, stage) {
  const text = read(join(referenceRoot, '_source-modes.md'));
  if (!text) return null;
  const cells = (l) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  const rows = text.split(/\r?\n/).filter((l) => l.trim().startsWith('|'));
  if (rows.length < 3) return null;
  const head = cells(rows[0]).map((h) => h.replace(/`/g, '').toLowerCase());
  const body = rows.slice(2).map(cells);
  const type = String(workflowType || 'feature');
  const row = body.find((c) => (c[0].match(/`([^`]+)`/g) ?? []).some((m) => m.slice(1, -1) === type));
  if (!row) return null;
  const col = (name) => row[head.indexOf(name)] ?? '';
  const out = [`- Source mode: ${row[0]}`, `- Lead record: ${col('lead record')}`, `- Acceptance source: ${col('acceptance source')}`, `- Record names: ${col('record names')}`];
  if (SOURCE_STAGES.has(stage)) out.push(`- ${stage}: ${col(stage)}`);
  return out;
}

/**
 * The lines of each `##` section of a markdown file, 1-based and inclusive, by heading: what the
 * offset and limit of a file read take. Null when the file cannot be read.
 */
export function sectionLinesOf(file) {
  const text = read(file);
  if (text == null) return null;
  const { sections } = sectionsOf(text);
  return sections.map((s) => ({ heading: s.heading, from: s.start + 1, to: s.end }));
}

/** The lines of one named section of a file, or null: the heading as it is written, its case aside, or a unique prefix. */
function linesOfSection(map, name) {
  const want = String(name).replace(/^#+\s*/, '').trim().toLowerCase();
  const exact = (map ?? []).filter((s) => s.heading.replace(/`/g, '').toLowerCase() === want);
  const hits = exact.length ? exact : (map ?? []).filter((s) => s.heading.replace(/`/g, '').toLowerCase().startsWith(want));
  return hits.length === 1 ? hits[0] : null;
}

/**
 * The procedure files of the ## Requires table of a stage that apply to this run, as lines; [] when
 * none. A named section carries its lines, so the stage reads that part of the file, not all of it.
 */
function procedureLines(projectRoot, referenceRoot, slug, stage, slice) {
  try {
    const r = resolveRequires({ projectRoot, referenceDir: referenceRoot, slug, stage, slice });
    if (!r.ok) return [];
    const base = String(referenceRoot).replace(/\\/g, '/').replace(/\/+$/, '');
    return r.procedures.filter((p) => p.read).map((p) => {
      const map = p.sections ? sectionLinesOf(join(referenceRoot, p.input)) : null;
      const named = (h) => { const at = linesOfSection(map, h); return at ? `${h} (lines ${at.from}-${at.to})` : h; };
      return `- ${base}/${p.input}${p.sections ? ` (sections: ${p.sections.map(named).join('; ')})` : ''} (${p.when})`;
    });
  } catch { return []; }
}

/**
 * The read of the stage reference, as one line; null when it is missing. The reference is read
 * whole: its steps sit under its `#` headings, past the `##` sections that a line map would name.
 */
function referenceMapLine(referenceRoot, stage) {
  if (!existsSync(join(referenceRoot, `${stage}.md`))) return null;
  return `Read the stage reference ${String(referenceRoot).replace(/\\/g, '/').replace(/\/+$/, '')}/${stage}.md whole.`;
}

/** How a stage reads the files that its brief names: the stage reference whole, a procedure by its sections, once. */
export const READ_ONCE = 'Read a named section of a procedure file by its lines (the offset and limit of the file-read tool), not the whole file. A file that this session already holds whole, and that did not change, is not read again.';

/** The card of a stage reference, or null when the reference has none. */
export function cardOf(referenceRoot, stage) {
  return sectionOf(read(join(referenceRoot, `${stage}.md`)), CARD_HEADING);
}

/** A relative markdown link of a reference, made absolute: the brief is read away from the folder. */
export function absoluteLinks(text, referenceRoot) {
  const base = String(referenceRoot).replace(/\\/g, '/').replace(/\/+$/, '');
  return String(text).replace(/\]\((?![a-z]+:|#|\/)([^)\s]+)\)/gi, (_, p) => `](${base}/${p.replace(/^\.\//, '')})`);
}

/**
 * Build the brief. Returns { text, parts, missing }: `parts` holds each part as text (or null),
 * `missing` names each part that the stage needs and the records do not hold.
 */
/**
 * The rules of the base that a stage on the short base reads here, not in the contracts of
 * SKILL.md: the dispatch names only _records.md for it (lib/contracts.mjs SHORT_BASE_KEYS).
 * Each rule keeps a pointer to the file that owns it.
 */
export function shortBaseText(referenceRoot) {
  const ref = String(referenceRoot).replace(/\\/g, '/').replace(/\/+$/, '');
  return [
    `This brief stands in for the contracts that the dispatch left out. Read the stage reference and ${ref}/_records.md; read another contract only where the reference sends you for a case that it names.`,
    `- Grounded progress (${ref}/_grounded-progress.md): report only work that a tool result of this run shows. A check that fails is reported as failing, with its output.`,
    `- Early stop (${ref}/_autonomy-guards.md): when your last paragraph is a plan, a question or a promise of work not done, do that work first.`,
    `- The person (${ref}/_decisions.md): when a driver runs you, hold an open question (\`wf_decide { "op": "decide hold" }\`) and wait for its answer (\`wf_wait { "op": "decide wait" }\`), per ${ref}/yolo/_questions.md; otherwise ask it with the host question tool, per ${ref}/_gate-question.md. Record an answer or a steer picked in the question tool with \`wf_decide { "op": "decide add", "by": "person" }\` and the question as asked. An answer or a steer typed in the chat, and an approval, go to \`wf_person\` in the main session; a sub-agent never writes one.`,
    `- Commits (${ref}/_workflow-rules.md): stage each file by its path (\`git add -- <path>\`), never \`git add -A\`, \`git add .\` or \`git commit -a\`, and check \`git diff --cached --stat\` first. The code of another commit runs only in a scratch worktree of \`wf_act { "op": "worktree add" }\`, removed before the stage ends.`,
    `- Sub-agents (${ref}/_subagents.md): give each one the \`skill-dir:\` and \`wf-dir:\` lines and the entries of ## Rules, steers and notes that bear on its work. Read the section of your host there before you start one.`,
    `- Host (${ref}/_host-invocation.md): when a call names a tool that your host does not have, read "Every host" and the section of your host.`,
    `- Chat return (${ref}/_chat-return.md): end with the block of SKILL.md Step 4: \`wf <key> complete: <scope>\`, the narrative, \`Deltas:\`, \`Artifacts:\` and one \`Next:\`.`,
  ].join('\n');
}

export function buildBrief({ projectRoot, referenceRoot, slug, stage, slice = null, wfCli = null, shortBase = shortBaseOn(), bound = BRIEF_BOUND }) {
  const dir = workflowDir(projectRoot, slug);
  if (!existsSync(dir)) throw new Error(`no workflow folder ${dir}`);
  const wfDir = dir.replace(/\\/g, '/');
  // A reference file that the brief names, as an absolute path: the brief is read away from its folder.
  const refBase = String(referenceRoot).replace(/\\/g, '/').replace(/\/+$/, '');
  const missing = [];
  // A record of either layout; a citation names its place in the record files.
  const doc = (name) => readDoc(dir, name)?.body ?? null;
  const rel = (name) => {
    const at = readDoc(dir, name);
    const place = at?.layout === 'md' ? name : at?.section ? `${basename(at.path)}#${at.section}` : redirectOf(name) ?? name;
    return `${wfDir}/${place}`;
  };

  const rawCard = cardOf(referenceRoot, stage);
  const card = rawCard == null ? null : absoluteLinks(rawCard, referenceRoot);
  if (!card) missing.push(`the ## ${CARD_HEADING} section of reference/${stage}.md`);

  let sliceText = null;
  // The record and section that the text of a workflow with no slice came from: its cut names that read.
  let sliceFrom = null;
  if (slice) {
    const name = `03-slice-${slice}.md`;
    const text = doc(name);
    if (!text) missing.push(rel(name));
    else {
      sliceText = SLICE_SECTIONS.map((h) => {
        const s = sectionOf(text, h);
        return s ? `### ${h}\n\n${capped(s, rel(name))}` : null;
      }).filter(Boolean).join('\n\n') || null;
    }
  } else {
    for (const name of ['02-shape.md', '01-intake.md']) {
      const heading = name === '02-shape.md' ? 'Acceptance Criteria' : 'Success Criteria';
      const s = sectionOf(doc(name), heading);
      if (s) { sliceText = `### Acceptance Criteria (${name})\n\n${capped(s, rel(name))}`; sliceFrom = { name, heading }; break; }
    }
  }

  let planText = null;
  const want = PLAN_SECTIONS[stage];
  if (want && slice) {
    const name = `04-plan-${slice}.md`;
    const text = doc(name);
    if (!text) missing.push(rel(name));
    else {
      // The steps under another name (`## Steps`) are the same section.
      const stepNames = ['Step-by-Step Plan', 'Steps', 'Implementation Steps', 'Plan Steps'];
      planText = want.map((h) => {
        const s = h === 'Step-by-Step Plan' ? stepNames.map((n) => sectionOf(text, n)).find((x) => x !== null) ?? null : sectionOf(text, h);
        return s ? `### ${h}\n\n${capped(s, rel(name))}` : null;
      }).filter(Boolean).join('\n\n') || null;
    }
  }

  let testsText = null;
  const suites = STAGE_SUITES[stage];
  if (suites) {
    let profile = {};
    try { profile = readProfile(projectRoot); } catch { missing.push('a readable .ai/sdlc-config.json'); }
    const mine = Object.fromEntries(suites.filter((s) => profile[s]).map((s) => [s, profile[s]]));
    if (!Object.keys(mine).length) missing.push(`the testProfile suites ${suites.join(', ')} in .ai/sdlc-config.json`);
    else {
      const box = timeBox(profile, suites);
      const budget = budgetLine(profile);
      const limit = checkLimit(profile, stage);
      // What the suite receipts cover: a covered suite does not run again, in any stage.
      let coverage = [];
      try {
        coverage = SUITES.filter((s) => profile[s]?.command && s !== 'affected').map((s) => coveredAt(projectRoot, s, null, { command: profile[s].command })).filter((c) => c.state !== 'not').map((c) => `- ${coverageLine(c)}`);
      } catch { coverage = []; }
      testsText = [
        ...profileLines(mine).map((l) => `- ${l}`),
        ...coverage,
        `- ${budget ?? `budget: not chosen; the person chooses it once for the repo (${refBase}/_check-budget.md)`}`,
        '',
        `Time box: ${Math.round(box.seconds / 60)} minutes. Longest check of this stage: ${limit.seconds}s (from the ${limit.from}). A longer command is a long run: follow ${refBase}/_long-runs.md.`,
      ].join('\n');
    }
  }

  const live = liveDecisions(decisionsOf(dir), slice ? { slice } : {});
  // The rules, the steers and the notes come first, apart from the answers: they bind the whole
  // stage, and an agent that reads the top of a long list must not miss them.
  // In full: every project rule, every steer, and every decision scoped to this slice. The other
  // notes and answers of the scope are capped, newest first, so a packet with hundreds of decisions
  // does not fill the brief of each stage; the rest are a command away.
  // Each part has a budget in characters, not in entries: the newest lines that fit come first,
  // and a last line names the read of the rest. Each line is the id, the key and the answer cut
  // to BRIEF_ANSWER characters.
  const bind = (e) => e.kind === 'steer' || e.kind === 'note';
  const own = (e) => Boolean(slice) && e?.scope?.slice === slice;
  const newest = (xs) => xs.map((e, i) => ({ e, i })).sort((a, b) => (Date.parse(b.e.at ?? '') || 0) - (Date.parse(a.e.at ?? '') || 0) || b.i - a.i).map((x) => x.e);
  // A packet of a list: the list steers of its brainstorm bind it too, read live here. A steer that
  // the slice stage folded into the shape is named by its key only: its words are in the shape.
  let packet = null;
  try { packet = packetOfWorkflow(dir); } catch { packet = null; }
  const folded = (e) => (packet ? foldedInto(e, packet.key) : null);
  const line = (e) => {
    const f = e.kind === 'steer' ? folded(e) : null;
    const tag = e.listOf ? `[list ${e.listOf}] ` : '';
    return f ? `- ${tag}${e.id}${e.key ? ` [${e.key}]` : ''} (folded into ${f}: its words are there)` : `- ${tag}${briefLine(e, slug)}`;
  };
  // The entries that fit, chosen in the order of priority and printed in the order of their ids.
  const fit = (entries, budget) => {
    const f = fitLines(entries.map(line), budget);
    return { lines: entries.slice(0, f.lines.length).sort((a, b) => String(a.id).localeCompare(String(b.id))).map(line), more: f.more };
  };
  const listRead = (kind) => `decide list${slice ? ` --slice ${slice}` : ''}${kind ? ` --kind ${kind}` : ''}`;
  const projectRules = readRules(projectRoot, { slug });
  // A rule with a check prints the check under it: the review applies it to the diff, so the
  // builder reads the same sentence before writing the code.
  // Rules over their budget are each cut to an equal share, with the read of the whole rule:
  // every rule is named, none is left out.
  const ruleText = (r, cut) => {
    const l = ruleLine(r);
    return cut && l.length > cut ? `${l.slice(0, cut).trimEnd()}… (the whole rule: rule list)` : l;
  };
  const ruleLinesAt = (cut) => projectRules.map((r) => [`- RULE ${ruleText(r, cut)} (project rule)`, ...(ruleCheckLine(r) ? [`  ${ruleCheckLine(r)} (the review applies it to the diff)`] : [])].join('\n'));
  let ruleLines = ruleLinesAt(0);
  if (projectRules.length && ruleLines.join('\n').length > BRIEF_RULES_BUDGET) {
    ruleLines = ruleLinesAt(Math.max(BRIEF_RULE_MIN, Math.floor(BRIEF_RULES_BUDGET / projectRules.length) - 60));
  }
  // The steers and notes have their own budget, the most specific first: those of this slice,
  // then those that name this stage or this slice, then the newest of the rest.
  const words = (e) => `${e.key ?? ''} ${e.answer ?? ''}`.toLowerCase();
  const near = (e) => words(e).includes(stage) || Boolean(slice && words(e).includes(String(slice).toLowerCase()));
  let listLive = [];
  try { listLive = packet ? listSteersOf(packet).map((e) => ({ ...e, id: `${packet.source}:${e.id}`, listOf: packet.source })) : []; } catch { listLive = []; }
  const steers = [...live.filter(bind), ...listLive];
  // A folded steer that changed or ended after the fold: the shape still holds its old words.
  let stale = [];
  try { stale = packet ? foldState(dir).stale : []; } catch { stale = []; }
  const staleLines = stale.length ? [`- FOLD STALE: ${stale.map((e) => `${e.from === 'list' ? `${packet.source}:` : ''}${e.id}${e.key ? ` [${e.key}]` : ''}`).join(', ')} changed or ended after the fold; where the shape says what they said, follow the live entries above, until the next fold.`] : [];
  const binding = [...newest(steers.filter(own)), ...newest(steers.filter((e) => !own(e) && near(e))), ...newest(steers.filter((e) => !own(e) && !near(e)))];
  const boundFit = fit(binding, BRIEF_STEERS_BUDGET);
  const rulesText = [...ruleLines, ...boundFit.lines, ...staleLines, ...(boundFit.more ? [`- ${boundFit.more} more steers and notes, older and further from this slice: \`${listRead('steer,note')}\``] : [])].join('\n') || null;
  const answersAll = [...newest(live.filter((e) => !bind(e) && own(e))), ...newest(live.filter((e) => !bind(e) && !own(e)))];
  const answerFit = fit(answersAll, BRIEF_DECISIONS_BUDGET);
  const moreLine = answerFit.more ? `- ${answerFit.more} more: \`${listRead(null)}\`` : null;
  const decisionsText = answerFit.lines.length || moreLine ? [...answerFit.lines, ...(moreLine ? [moreLine] : [])].join('\n') : null;
  // The rule of lib/decisions.mjs answeredBy: the key itself, or a standing answer of its kind.
  const answeredRule = 'A question whose key is listed here is answered: use that answer. A question `<kind>:<case>` ' +
    'is also answered when a `[standing:<kind>]` entry is listed under ## Rules, steers and notes: use its answer, and record the case with `--by standing:<id>` of that entry.';

  const cli = wfCli ? `\n\nThe decision commands are \`node "${String(wfCli).replace(/\\/g, '/')}" decide <verb> "${String(projectRoot).replace(/\\/g, '/')}" ${slug} ...\`.` : '';
  // The one folder of the workflow: each `<wf-dir>/` path of a reference is in it, the drafts too.
  const where = `\n\nwf-dir: ${wfDir}`;
  // The two rules that bind every stage. A stage agent reads the brief and its reference, not
  // SKILL.md, so the brief carries them; the stage references keep no copy.
  const refDir = String(referenceRoot).replace(/\\/g, '/').replace(/\/+$/, '');
  const rules = '\n\n' + [
    `Output boundary: write each commit message, PR text, doc and code comment in product language, with no workflow vocabulary ` +
      `(stage, command or skill names) and no \`.ai/\` paths, and leak-check it before you publish (${refDir}/_output-boundary.md).`,
    `Standing steer: each entry under ## Rules, steers and notes binds this stage: a project rule, a live \`steer\` of the person, or a \`note\` that an earlier stage left for this slice. Honor it, never above a mandatory gate. A steer or rule that asks for a test, guard set or measured run after each step is honored once in the checks after the last step, on the final code: a step runs only format, lint and type checks (${refDir}/_workflow-rules.md, "A step only writes"), ` +
      `and give the relevant entries to each sub-agent you start (${refDir}/_decisions.md).`,
  ].join('\n');
  // The folder of the skill: the stage reference says `<skill-dir>`, and this agent did not load the skill.
  const skill = `\n\n${skillDirLine(skillDirOf(referenceRoot))}`;
  const head = `# Brief: ${stage} ${slug}${slice ? ` ${slice}` : ''}${cli}${where}${skill}${rules}`;
  // What the implement left for verify, and what the other agents of the run posted for this slice.
  const unmet = stage === 'verify' && slice ? unmetLines(dir, slice) : [];
  // The red tests that the implement sent forward to this verify when its fix rounds ran out.
  let forwarded = [];
  try { forwarded = stage === 'verify' && slice ? deferredToVerifyLines(dir, slice) : []; } catch { forwarded = []; }
  // The reds carried into, out of and from the base of the slice (of every slice for the slug-wide review).
  let carried = [];
  try { carried = ['implement', 'verify', 'review'].includes(stage) && (slice || stage === 'review') ? carriedLines(dir, slice ?? null, readChecks(dir)) : []; } catch { carried = []; }
  // The reds of the project that no slice owns: the person places them; a stage only names one that is in its code.
  let waiting = [];
  try { waiting = ['implement', 'verify', 'review'].includes(stage) ? readUnplaced(dirname(dir)) : []; } catch { waiting = []; }
  if (waiting.length) carried.push(`- waiting for the person (owned by no slice, ${waiting.length}): ${waiting.slice(0, 8).map((u) => u.name).join('; ')}${waiting.length > 8 ? '; …' : ''}. When your work is in the code of one of them, name it in your report so the person can place it; do not fix or place it yourself.`);
  let posts = [];
  try { posts = slice ? inboxOf(readTalk(dir), actorOf(stage, slice)).map((m) => `- ${messageLine(m, { full: true })}`) : []; } catch { posts = []; }
  // The packet findings that the slice stage placed on this slice: work the slice owes.
  let placed = [];
  try { placed = slice ? readLedger(dir).findings.filter((x) => x.source === 'packet' && x['placed-slice'] === slice && x.status === 'open').map((x) => `- ${x.id} ${x.severity}${x.weight === 'person' ? ' (approved by the person)' : ''}: ${String(x.issue ?? '').replace(/\s+/g, ' ').slice(0, 300)}`) : []; } catch { placed = []; }
  // What came after the plan of the slice: a slice that is not built takes it up before it builds.
  let drift = [];
  try { drift = stage === 'implement' && slice ? planDriftLines(planDrift(projectRoot, slug, slice)) : []; } catch { drift = []; }
  // The context that every agent of the stage used to read from the same files: the row of the
  // source mode, and the procedures of the Requires table that apply to this run.
  let index = {};
  try { index = readDoc(dir, INDEX_NAME)?.frontmatter ?? {}; } catch { index = {}; }
  const source = sourceModeLines(referenceRoot, index['workflow-type'] ?? null, stage);
  const procs = procedureLines(projectRoot, referenceRoot, slug, stage, slice);
  const refMap = referenceMapLine(referenceRoot, stage);
  const contextText = [
    ...(source ? [`Source mode (the row of this workflow in ${refBase}/_source-modes.md):`, ...source] : [`Source mode: missing; read ${refBase}/_source-modes.md.`]),
    ...(procs.length ? ['', 'The procedure files of the ## Requires table that apply to this run:', ...procs] : []),
    ...(refMap || procs.length ? ['', ...(refMap ? [refMap] : []), READ_ONCE] : []),
  ].join('\n');
  // The slug-wide review diffs from a base that code finds: base-branch alone is empty when a
  // mode kept the current branch as its own base.
  let diffText = null;
  if (stage === 'review' && !slice) {
    try {
      const b = reviewBase(stepCheckout(projectRoot), dir);
      // With no base, the section is left out: _stage.md says what the review diffs then.
      diffText = b.range ? `\`git diff ${b.range}\` (base: ${b.why}).` : null;
    } catch { diffText = null; }
  }
  const parts = { card, slice: sliceText, plan: planText, tests: testsText, rules: rulesText, decisions: decisionsText, context: contextText, ...(diffText ? { diff: diffText } : {}) };
  // A section that the bound may cut names `where`: the read of its whole text. A section with no
  // `where` binds the stage (what to act on, the rules, the card) and is never cut.
  const sec = (heading, text, where = null) => ({ heading, text, where });
  const recordRead = (name) => `record get ${slug} ${name.replace(/\.md$/, '')}`;
  // The order is the order of what binds: what to act on first, then what the stage must obey
  // (most specific first), then how the stage works, then the work, then the background, and last
  // the answers already given, which the agent looks up when a question comes up.
  const sections = [
    // Act first: what other agents and stages left for this slice.
    ...(posts.length ? [sec('Messages for this slice', `Posted by other agents of the run (wf.mjs talk). A message informs or requests; it does not bind. Act on each one or reply with your reason, and close it when it is handled.\n\n${posts.join('\n')}`)] : []),
    ...(forwarded.length ? [sec('Red tests that the implement sent to this verify', `The implement ran out of fix rounds and sent these forward with its class of each (own bug / claim re-read for the new play / carry). Rule on each one as on any red of your run: fix it, re-read the claim for the intended play, or carry it to the slice that owns its code.\n\n${forwarded.join('\n')}`)] : []),
    ...(unmet.length ? [sec('Checks that the implement left not met', `Rule on each one: fix it, or record why it stands. A delegate decision never waives it.\n\n${unmet.join('\n')}`)] : []),
    ...(carried.length ? [sec('Carried reds', `A red carried in is owed: this slice fixes it and records it met with step check, and its verify does not pass before. A red carried out is fixed by the slice that it names. A red at the base was red before this slice started. An owed pass is a check of an earlier slice that passed at its verified head before a merge: run only the gap (a covered suite reuses its receipt; --unchanged when no code changed since that head); a red there came after that head, and this stage fixes it.${stage === 'review' ? ' Record an owed pass on the slice that owes it. A change in the code of a carried red that leaves it red, or worse, is a finding.' : ''}\n\n${carried.join('\n')}`)] : []),
    ...(placed.length ? [sec('Packet findings of this slice', `The slice stage placed these audit findings on this slice: the plan covers each one, and verify checks it. Read the whole finding with findings list --source packet --full.\n\n${placed.join('\n')}`)] : []),
    ...(drift.length ? [sec('Changed since the plan', `This plan was written before these. Bring the plan to them first, then build.\n\n${drift.join('\n')}`)] : []),
    // What binds the stage.
    sec('Rules, steers and notes', rulesText ?? 'None in this scope.'),
    sec('Card', card ?? `(none: reference/${stage}.md has no ## ${CARD_HEADING})`),
    ...(onShortBase(stage, shortBase) ? [sec('Short base', shortBaseText(referenceRoot))] : []),
    // The work.
    sec(slice ? `Slice ${slice}` : 'Workflow', sliceText ?? '(none)', sliceText ? (slice ? recordRead(`03-slice-${slice}.md`) : `${recordRead(sliceFrom.name)} --section "${sliceFrom.heading}"`) : null),
    ...(want ? [sec('Plan', planText ?? '(none)', planText && stage !== 'implement' ? `${recordRead(`04-plan-${slice}.md`)} --section "<the heading>"` : null)] : []),
    ...(diffText ? [sec('Diff', diffText)] : []),
    ...(suites ? [sec('Tests', testsText ?? '(no test profile)', testsText ? 'profile show' : null)] : []),
    // The background, and the answers already given.
    sec('Context', contextText, `${refBase}/_source-modes.md, and requires ${slug} ${stage}`),
    sec('Decisions', decisionsText ? `${answeredRule}\n\n${decisionsText}` : 'No live decisions in this scope.', decisionsText ? listRead(null) : null),
    ...(missing.length ? [sec('Missing', missing.map((m) => `- ${m}`).join('\n'))] : []),
  ];
  const over = boundSections(sections, head.length, bound);
  const blocks = sections.map((s) => `## ${s.heading}\n\n${s.text}`);
  const headings = sections.map((s) => s.heading).join(', ');
  const size = blocks.join('\n\n').length + head.length;
  const guide = `This brief is ${size} characters, in this order: ${headings}. It comes whole${over?.cut?.length ? ' except the cuts it marks' : ''}: read all of it before you act. What binds comes first.`;
  const text = [head, guide, ...blocks].join('\n\n');
  return { text: `${text}\n`, parts, missing, ...(over ? { over: { ...over, after: text.length + 1 } } : {}) };
}

/**
 * The bound of a brief, in characters. A stage agent starts from its brief, so the brief stays
 * near this size: past it, the sections that name the read of their whole text are cut, the
 * largest first, and each cut ends in the marker of that read. What binds the stage, and the plan of an implement, is never cut,
 * so a brief whose binding sections alone pass the bound stays over it; the bound is logged then too.
 */
export const BRIEF_BOUND = 30_000;
/** The fewest characters that a cut section keeps. */
export const BRIEF_PART_MIN = 1_200;
/** A cut must save more than this: its marker and pointer cost about as much. */
const CUT_GAIN_MIN = 300;

/**
 * Cut the sections that may be cut until the brief fits BRIEF_BOUND, in place. Returns null when
 * the brief was within the bound, else `{ bound, size, cut }`: the size before the cuts and the
 * headings of the sections that were cut.
 */
export function boundSections(sections, headLength = 0, bound = BRIEF_BOUND) {
  const total = () => headLength + 200 + sections.reduce((n, s) => n + s.heading.length + s.text.length + 7, 0);
  const size = total();
  if (size <= bound) return null;
  const cuttable = sections.filter((s) => s.where && s.text.length > BRIEF_PART_MIN + CUT_GAIN_MIN);
  // The room that the cuttable sections share: the bound less everything that is not cut.
  let room = Math.max(0, bound - (size - cuttable.reduce((n, s) => n + s.text.length, 0)));
  // Fill from the smallest: a section under its fair share keeps all of it, and gives the rest to the larger ones.
  const cut = [];
  const bySize = [...cuttable].sort((a, b) => a.text.length - b.text.length);
  bySize.forEach((s, i) => {
    const share = Math.max(BRIEF_PART_MIN, Math.floor(room / (bySize.length - i)));
    if (s.text.length > share + CUT_GAIN_MIN) {
      s.text = clip(s.text, share, s.where);
      cut.push(s.heading);
    }
    room = Math.max(0, room - Math.min(s.text.length, share));
  });
  return { bound, size, cut: sections.filter((s) => cut.includes(s.heading)).map((s) => s.heading) };
}
