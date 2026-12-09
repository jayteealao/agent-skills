// lib/brief.mjs and `wf.mjs brief`: the brief of a stage agent, built from the records.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { BRIEF_BOUND, SECTION_CAP, absoluteLinks, boundSections, buildBrief, sectionLinesOf, sectionOf } from '../../lib/brief.mjs';
import { addDecision } from '../../lib/decisions.mjs';
import { actAsPerson } from '../helpers/person.mjs';

// The writes of the person in this file run with the proof of a confirmed wf_person call.
actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

test('sectionOf takes one ## section, keeps ### headings, and skips a heading inside a fence', () => {
  const text = [
    '---', 'type: plan', '---', '# Plan: x', '',
    '## Handover', '', 'files: a.js', '### Detail', 'more', '',
    '```', '## Not a heading', '```', 'after fence', '',
    '## Risks', 'none',
  ].join('\n');
  assert.equal(sectionOf(text, 'Handover'), 'files: a.js\n### Detail\nmore\n\n```\n## Not a heading\n```\nafter fence');
  assert.equal(sectionOf(text, 'risks'), 'none');
  assert.equal(sectionOf(text, 'Absent'), null);
  assert.equal(sectionOf('## `Card`\nrule\n', 'Card'), 'rule');
});

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-brief-'));
  const ref = path.join(root, 'reference');
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(ref, { recursive: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(ref, 'implement.md'), '# Implement\n\n## Card\n\n- Red before green.\n- One commit per step.\n\n## Requires\n\n| x |\n');
  writeFileSync(path.join(ref, 'plan.md'), '# Plan\n\n## Requires\n');
  writeFileSync(path.join(dir, '03-slice-api.md'), '---\ntype: slice\n---\n# Slice: API\n\n## Goal\n\nServe the list.\n\n## Why This Slice Exists\n\nskip me\n\n## Scope\n\nIn: GET.\n\n## Acceptance Criteria\n\n- Given a list When GET Then 200\n');
  writeFileSync(path.join(dir, '04-plan-api.md'), '---\ntype: plan\n---\n# Plan: API\n\n## Current State\n\nskip\n\n## Step-by-Step Plan\n\n1. **Route** — files: `api.js`. Done when: `npm test` passes.\n\n## Handover\n\n`api.js` → `list()`\n');
  writeFileSync(path.join(dir, '02-shape.md'), '---\ntype: shape\n---\n## Acceptance Criteria\n\n- The list shows.\n');
  writeFileSync(path.join(root, '.ai', 'sdlc-config.json'), JSON.stringify({ testProfile: {
    fast: { command: 'npm test', estimateSeconds: 30, measuredSeconds: 120 },
    affected: { command: 'npm test -- {files}', estimateSeconds: 60 },
    full: { command: 'npm run test:all', estimateSeconds: 900 },
  } }));
  return { root, ref, dir, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('buildBrief: card, slice sections, the plan sections of the stage, and the decisions of the slice only', () => {
  const f = fixture();
  try {
    addDecision(f.dir, { by: 'person', key: 'db', question: 'Which store?', answer: 'sqlite' });
    addDecision(f.dir, { by: 'person', key: 'cache', answer: 'none', scope: { slice: 'ui' } });
    addDecision(f.dir, { by: 'person', key: 'page', answer: '50 rows', scope: { slice: 'api' } });
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'implement', slice: 'api' });
    assert.deepEqual(b.missing, []);
    assert.equal(b.parts.card, '- Red before green.\n- One commit per step.');
    assert.match(b.parts.slice, /### Goal\n\nServe the list\./);
    assert.match(b.parts.slice, /### Acceptance Criteria\n\n- Given a list/);
    assert.doesNotMatch(b.parts.slice, /skip me/);
    assert.match(b.parts.plan, /### Step-by-Step Plan\n\n1\. \*\*Route\*\*/);
    assert.match(b.parts.plan, /### Handover/);
    assert.doesNotMatch(b.parts.plan, /Current State/);
    assert.deepEqual(b.parts.decisions.split('\n').map((l) => l.slice(2, 7)), ['D-001', 'D-003']);
    // The brief is read away from the reference folder: each reference file it names is an absolute path.
    const refAbs = String(f.ref).replace(/\\/g, '/');
    assert.equal(b.parts.tests, `- fast: \`npm test\` (120s measured)\n- affected: \`npm test -- {files}\` (60s estimated)\n- budget: not chosen; the person chooses it once for the repo (${refAbs}/_check-budget.md)\n\nTime box: 10 minutes. Longest check of this stage: 600s (from the time box). A longer command is a long run: follow ${refAbs}/_long-runs.md.`);
    assert.ok(b.text.includes(`${refAbs}/_workflow-rules.md`), 'the standing steer names the step rule by its absolute path');
    assert.doesNotMatch(b.text, /[ (]_(?:long-runs|check-budget|workflow-rules|source-modes)\.md/, 'no bare reference name');
    assert.match(b.text, /^# Brief: implement demo api\n\nwf-dir: [^\n]+\/demo\n\nskill-dir: [^\n]+\nEach `<skill-dir>` [^\n]+\nENV: [^\n]+\n\nOutput boundary:[^\n]+\nStanding steer: [^\n]+\n\nThis brief is \d+ characters, in this order: Rules, steers and notes, Card, Slice api, Plan, Tests, Context, Decisions\. It comes whole[^\n]+\n\n## Rules, steers and notes\n/);
  } finally { f.done(); }
});

test('buildBrief: the rules of the project never leave the steers out, and the steers of the slice come first', () => {
  const f = fixture();
  try {
    // Rules far over their budget: each is cut to a share, and every steer still has its room.
    const rules = Array.from({ length: 30 }, (_, i) => ({ key: `rule-${i}`, text: `Rule ${i}: ${'a long sentence of the rule. '.repeat(40)}`, at: '2026-12-01T00:00:00Z' }));
    writeFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), JSON.stringify({ rules }));
    addDecision(f.dir, { by: 'person', kind: 'steer', key: 'old-wide', answer: 'An old steer of the workflow.' });
    addDecision(f.dir, { by: 'person', kind: 'steer', key: 'mine', answer: 'The steer of this slice.', scope: { slice: 'api' } });
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'implement', slice: 'api' });
    assert.equal((b.parts.rules.match(/^- RULE /gm) ?? []).length, 30, 'every rule is named');
    assert.match(b.parts.rules, /… \(the whole rule: rule list\)/);
    assert.match(b.parts.rules, /\[mine\] The steer of this slice/);
    assert.match(b.parts.rules, /\[old-wide\] An old steer/);
    assert.ok(b.text.indexOf('## Rules, steers and notes') < b.text.indexOf('## Card'), 'what binds comes before the card');
  } finally { f.done(); }
});

test('buildBrief: the header carries the output boundary and the standing steer once', () => {
  const f = fixture();
  try {
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'implement', slice: 'api' });
    const ref = f.ref.replace(/\\/g, '/');
    assert.ok(b.text.includes(`(${ref}/_output-boundary.md)`), 'the boundary names its card');
    assert.equal(b.text.split('Standing steer: ').length, 2, 'the steer rule is in the brief once');
  } finally { f.done(); }
});

test('buildBrief: the decisions carry their keys, and one line says when a question is answered', () => {
  const f = fixture();
  try {
    addDecision(f.dir, { by: 'person', key: 'db', question: 'Which store?', answer: 'sqlite' });
    addDecision(f.dir, { by: 'person', kind: 'steer', key: 'standing:retry', answer: 'retry twice' });
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'implement', slice: 'api' });
    assert.match(b.parts.decisions, /^- D-001 \[db\] Which store\? → sqlite \(answer\)$/m);
    assert.match(b.parts.rules, /^- D-002 \[standing:retry\] retry twice \(steer\)$/m);
    assert.doesNotMatch(b.parts.decisions, /D-002/, 'a steer is listed once, above the answers');
    assert.ok(b.text.indexOf('## Rules, steers and notes') < b.text.indexOf('## Decisions'), 'the steers come before the answers');
    const rule = 'A question whose key is listed here is answered: use that answer. A question `<kind>:<case>` is also answered when a `[standing:<kind>]` entry is listed under ## Rules, steers and notes: use its answer, and record the case with `--by standing:<id>` of that entry.';
    assert.equal(b.text.split(rule).length, 2, 'the rule is in the brief once');
    assert.match(b.text, /## Decisions\n\nA question whose key is listed here/);
  } finally { f.done(); }
});

test('buildBrief: a stage with no plan sections, no slice, and the missing parts', () => {
  const f = fixture();
  try {
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'plan' });
    assert.equal(b.parts.plan, null);
    assert.doesNotMatch(b.text, /## Plan\n/);
    assert.doesNotMatch(b.text, /## Tests\n/, 'plan runs no suite');
    const r = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'review' });
    assert.match(r.parts.tests, /^- full: `npm run test:all` \(900s estimated\)\n- budget: not chosen.*\n\nTime box: 45 minutes\. Longest check of this stage: 2700s \(from the time box\)\./);
    assert.ok(r.missing.includes('the ## Card section of reference/review.md'));
    assert.match(b.parts.slice, /Acceptance Criteria \(02-shape\.md\)\n\n- The list shows\./);
    assert.deepEqual(b.missing, ['the ## Card section of reference/plan.md']);
    assert.match(b.text, /No live decisions in this scope\./);
    assert.doesNotMatch(b.text, /A question whose key is listed here/, 'no decisions, no rule');
    const v =buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'verify', slice: 'gone' });
    const wfDir = f.dir.replace(/\\/g, '/');
    assert.deepEqual(v.missing, ['the ## Card section of reference/verify.md', `${wfDir}/slice-gone.yaml#slice`, `${wfDir}/slice-gone.yaml#plan`]);
    assert.ok(v.text.includes(`\n\nwf-dir: ${wfDir}\n`), 'the brief carries the wf-dir line');
    assert.throws(() => buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'nope', stage: 'plan' }), /no workflow folder/);
  } finally { f.done(); }
});

test('buildBrief: a long section is cut and names its file', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, '04-plan-api.md'), `## Handover\n\n${'x'.repeat(SECTION_CAP + 10)}\n`);
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'implement', slice: 'api' });
    assert.ok(b.parts.plan.includes(`cut at 12000 characters: read ${f.dir.replace(/\\/g, '/')}/04-plan-api.md for the rest`), b.parts.plan.slice(-200));
  } finally { f.done(); }
});

test('a brief within its bound is not cut and says nothing of the bound', () => {
  const f = fixture();
  try {
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'implement', slice: 'api' });
    assert.ok(b.text.length <= BRIEF_BOUND, `${b.text.length}`);
    assert.equal(b.over, undefined);
    assert.doesNotMatch(b.text, /\[cut at/);
  } finally { f.done(); }
});

test('a brief over its bound cuts the parts that name their whole, keeps what binds, and says so', () => {
  const f = fixture();
  try {
    const steps = Array.from({ length: 120 }, (_, i) => `${i + 1}. **Step ${i + 1}** — files: \`src/f${i}.js\`. Done when: the check of step ${i + 1} passes.`).join('\n');
    writeFileSync(path.join(f.dir, '04-plan-api.md'), `---\ntype: plan\n---\n## Step-by-Step Plan\n\n${steps}\n\n## Handover\n\nnone\n`);
    for (let i = 0; i < 30; i += 1) addDecision(f.dir, { by: 'person', key: `q${i}`, question: `Question ${i}?`, answer: `answer ${i} `.repeat(12), scope: { slice: 'api' } });
    addDecision(f.dir, { by: 'person', kind: 'steer', key: 'keep-it', answer: 'Keep the list order stable.' });
    const bound = 12000;
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'implement', slice: 'api', bound });
    assert.ok(b.over, 'the bound was passed');
    assert.equal(b.over.bound, bound);
    assert.ok(b.over.size > bound);
    assert.ok(b.over.after < b.over.size);
    // The plan of an implement binds its work: it is never cut. The decisions are.
    assert.ok(!b.over.cut.includes('Plan'));
    assert.match(b.text, /Step 120\*\*/);
    assert.ok(b.over.cut.includes('Decisions'), b.over.cut.join());
    // Each cut names the read of its whole, with the marker of every cut text.
    assert.match(b.text, /\[cut at \d+ of \d+ characters: [^\]]+\]/);
    // The steer binds the stage: it is never cut.
    assert.match(b.text, /Keep the list order stable\./);
    assert.match(b.text, /- Red before green\.\n- One commit per step\./);
    // The guide does not say the brief is whole when a part of it was cut.
    assert.match(b.text, /It comes whole except the cuts it marks: read all of it/);
  } finally { f.done(); }
});

test('a brief within its bound says it comes whole, with no word of cuts', () => {
  const f = fixture();
  try {
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'implement', slice: 'api' });
    assert.match(b.text, /It comes whole: read all of it/);
  } finally { f.done(); }
});

test('the cut of a workflow section names the record its text came from', () => {
  const f = fixture();
  try {
    // No shape: the criteria come from the success criteria of the intake.
    rmSync(path.join(f.dir, '02-shape.md'));
    const lines = Array.from({ length: 400 }, (_, i) => `- Criterion ${i}: the list shows row ${i} in order.`).join('\n');
    writeFileSync(path.join(f.dir, '01-intake.md'), `---\ntype: intake\n---\n## Success Criteria\n\n${lines}\n`);
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'plan', bound: 6000 });
    assert.ok(b.over?.cut.includes('Workflow'), JSON.stringify(b.over));
    assert.match(b.text, /record get demo 01-intake --section "Success Criteria"/);
    assert.doesNotMatch(b.text, /record get demo 02-shape/);
  } finally { f.done(); }
});

test('boundSections keeps the sections that bind, and cuts the largest of the rest first', () => {
  const sections = [
    { heading: 'Rules, steers and notes', text: 'r'.repeat(5000), where: null },
    { heading: 'Plan', text: 'p'.repeat(6000), where: 'the plan' },
    { heading: 'Context', text: 'c'.repeat(700), where: 'the modes' },
  ];
  const over = boundSections(sections, 0, 8000);
  assert.deepEqual(over.cut, ['Plan']);
  assert.equal(sections[0].text.length, 5000);
  assert.equal(sections[2].text.length, 700);
  assert.match(sections[1].text, /\[cut at \d+ of 6000 characters: the plan\]$/);
  assert.equal(boundSections([{ heading: 'Plan', text: 'short', where: 'x' }], 0, 8000), null);
});

test('boundSections does not cut a section that the cut would make longer', () => {
  // The brief is just over the bound: a cut of a few characters costs more in its marker than it saves.
  const sections = [
    { heading: 'Rules, steers and notes', text: 'r'.repeat(6500), where: null },
    { heading: 'Plan', text: 'p'.repeat(1350), where: 'the plan' },
  ];
  const over = boundSections(sections, 0, 8000);
  assert.deepEqual(over.cut, []);
  assert.equal(sections[1].text.length, 1350);
});

test('the bound is 30000 characters, and an implement brief keeps its whole plan', () => {
  assert.equal(BRIEF_BOUND, 30000);
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, '04-plan-api.md'), `---\ntype: plan\n---\n## Step-by-Step Plan\n\n${'1. a step of the plan\n'.repeat(500)}\n`);
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'implement', slice: 'api' });
    // The plan section names no read of its whole, so the bound never cuts it.
    const plan = boundSections([{ heading: 'Plan', text: b.parts.plan ?? 'x'.repeat(40000), where: null }], 0, 1000);
    assert.deepEqual(plan.cut, []);
    assert.equal((b.text.match(/1\. a step of the plan/g) || []).length, 500);
    const r = spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'brief', f.root, 'demo', 'implement', 'api'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stderr, /cut Plan/);
  } finally { f.done(); }
});

test('a brief over its bound is logged in the driver journal, also when the MCP server reads it', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, '04-plan-api.md'), `---\ntype: plan\n---\n## Step-by-Step Plan\n\n${'1. a step of the plan\n'.repeat(700)}\n## Handover\n\n${'a line of the handover\n'.repeat(700)}\n## Slice Checks\n\n${'a check of the slice\n'.repeat(700)}\n`);
    const journal = path.join(f.dir, '.driver-journal.jsonl');
    writeFileSync(journal, '');
    const r = spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'brief', f.root, 'demo', 'implement', 'api'], { encoding: 'utf8', env: { ...process.env, SDLC_MCP_READ: '1' } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /over its bound of 30000/);
    const lines = readFileSync(journal, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.equal(lines.filter((l) => l.event === 'brief-over').length, 1, JSON.stringify(lines));
  } finally { f.done(); }
});

test('the context says to read the stage reference whole and a procedure by its sections, once', () => {
  const f = fixture();
  try {
    const b = buildBrief({ projectRoot: f.root, referenceRoot: f.ref, slug: 'demo', stage: 'implement', slice: 'api' });
    // The steps of a stage reference sit under its `#` headings: a map of its `##` sections would skip them.
    assert.match(b.parts.context, /Read the stage reference .*\/implement\.md whole\./);
    assert.doesNotMatch(b.parts.context, /The sections of .*implement\.md, by line/);
    assert.match(b.parts.context, /Read a named section of a procedure file by its lines/);
    assert.match(b.parts.context, /A file that this session already holds whole, and that did not change, is not read again\./);
    assert.deepEqual(sectionLinesOf(path.join(f.ref, 'implement.md')).map((s) => s.heading), ['Card', 'Requires']);
  } finally { f.done(); }
});

test('wf.mjs record get gives the outline of a whole record over 8 KB, and its sections on request', () => {
  const f = fixture();
  try {
    writeFileSync(path.join(f.dir, '02-shape.md'), `---\ntype: shape\n---\n## Acceptance Criteria\n\n- The list shows.\n\n## Notes\n\n${'a note line\n'.repeat(900)}`);
    const wfCli = path.join(pluginRoot, 'scripts', 'wf.mjs');
    const whole = spawnSync(process.execPath, [wfCli, 'record', 'get', f.root, 'demo', '02-shape'], { encoding: 'utf8' });
    assert.equal(whole.status, 0, whole.stderr);
    assert.match(whole.stdout, /is over 8 KB, so this is its outline/);
    const one = spawnSync(process.execPath, [wfCli, 'record', 'get', f.root, 'demo', '02-shape', '--section', 'Acceptance Criteria'], { encoding: 'utf8' });
    assert.match(one.stdout, /The list shows\./);
  } finally { f.done(); }
});

test('absoluteLinks makes a relative link absolute and leaves a URL, an anchor and an absolute path', () => {
  assert.equal(absoluteLinks('see [a](_a.md), [b](./verify/_b.md#x), [c](https://e.com), [d](#top), [e](/abs.md)', 'C:\\p\\reference\\'),
    'see [a](C:/p/reference/_a.md), [b](C:/p/reference/verify/_b.md#x), [c](https://e.com), [d](#top), [e](/abs.md)');
});

test('wf.mjs brief prints the brief of a real stage reference', () => {
  const f = fixture();
  try {
    const r = spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'brief', f.root, 'demo', 'implement', 'api', '--full', '--json'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const b = JSON.parse(r.stdout);
    assert.match(b.text, /^# Brief: implement demo api\n\nThe decision commands are `node "[^"]+\/skills\/wf\/scripts\/wf\.mjs" decide <verb> /);
    assert.ok(b.parts.slice.includes('Serve the list.'));
  } finally { f.done(); }
});
