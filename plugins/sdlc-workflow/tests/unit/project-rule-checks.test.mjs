// The check of a project rule: one sentence that a reviewer applies to a diff. The person sets it
// with the rule, each brief prints it under the rule, the review runs the project-rules rubric
// whenever a live rule has one, and each break is a finding of the ledger with the rule key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { addRule, checkedRules, endRule, readRules, ruleCheckLine } from '../../lib/project-rules.mjs';
import { buildBrief } from '../../lib/brief.mjs';
import { mergeRun, prefixOf, verdictOf } from '../../lib/findings.mjs';
import { compile } from '../../lib/schema-check.mjs';
import { actAsPerson, personEnv } from '../helpers/person.mjs';

actAsPerson();

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REF = path.join(pluginRoot, 'skills', 'wf', 'reference');
const wf = path.join(pluginRoot, 'scripts', 'wf.mjs');
const cli = (args, env = personEnv()) => spawnSync(process.execPath, [wf, ...args], { encoding: 'utf8', env });
const CHECK = 'a decision value in the match code comes from player or game state, never a literal';

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-rule-check-'));
  const dir = path.join(root, '.ai', 'workflows', 'demo');
  mkdirSync(dir, { recursive: true });
  return { root, dir, config: () => JSON.parse(readFileSync(path.join(root, '.ai', 'sdlc-config.json'), 'utf8')), done: () => rmSync(root, { recursive: true, force: true }) };
}

test('a rule keeps its check; a check is set on a live rule by its key; a bad check is refused', () => {
  const f = fixture();
  try {
    addRule(f.root, { key: 'behaviour-from-play', text: 'Behaviour comes from play.', check: `  ${CHECK} ` }, { now: '2026-11-29T10:00:00Z' });
    addRule(f.root, { key: 'no-deps', text: 'No new runtime deps.' });
    assert.equal(readRules(f.root)[0].check, CHECK, 'the check is kept, trimmed');
    assert.equal(ruleCheckLine(readRules(f.root)[0]), `check: ${CHECK}`);
    assert.equal(ruleCheckLine(readRules(f.root)[1]), null);
    assert.deepEqual(checkedRules(f.root).map((r) => r.key), ['behaviour-from-play']);

    // A check on a rule that was written before it: the text stays.
    const set = addRule(f.root, { key: 'no-deps', check: 'the diff adds no package to a runtime dependency list' }, { now: '2026-11-29T11:00:00Z' });
    assert.equal(set.replaced, true);
    assert.equal(set.rule.text, 'No new runtime deps.');
    assert.equal(set.rule['check-at'], '2026-11-29T11:00:00Z');
    assert.deepEqual(checkedRules(f.root).map((r) => r.key), ['behaviour-from-play', 'no-deps']);

    assert.throws(() => addRule(f.root, { key: 'no-such-rule', check: 'x' }), /no rule no-such-rule/);
    assert.throws(() => addRule(f.root, { key: 'no-deps', check: 'one\ntwo' }), /one sentence on one line/);
    assert.throws(() => addRule(f.root, { key: 'no-deps', check: '   ' }), /a check needs its sentence/);
    assert.throws(() => addRule(f.root, { check: 'x' }), /a rule needs its text/, 'a check with no key and no text is not a rule');

    // The config with checks meets its schema.
    const schema = JSON.parse(readFileSync(path.join(pluginRoot, 'schemas', 'sdlc-config.schema.json'), 'utf8'));
    const v = compile(schema);
    assert.equal(v(f.config()), true, JSON.stringify(v.errors));
    assert.equal(v({ rules: [{ key: 'a', text: 'b', check: 'one\ntwo' }] }), false, 'a check of two lines does not meet the schema');

    // Replacing a rule replaces its check too; an ended rule leaves the checked list.
    addRule(f.root, { key: 'no-deps', text: 'No new deps at all.' });
    assert.deepEqual(checkedRules(f.root).map((r) => r.key), ['behaviour-from-play']);
    endRule(f.root, 'behaviour-from-play', 'the match code moved out');
    assert.deepEqual(checkedRules(f.root), []);
  } finally { f.done(); }
});

test('wf.mjs rule add --check-text writes the check, rule list prints it, and an agent of a run is refused', () => {
  const f = fixture();
  try {
    const add = cli(['rule', 'add', f.root, '--key', 'behaviour-from-play', '--text', 'Behaviour comes from play.', '--check-text', CHECK]);
    assert.equal(add.status, 0, add.stderr);
    assert.equal(add.stdout.trim(), `added [behaviour-from-play] Behaviour comes from play.\n  check: ${CHECK}`);
    assert.equal(f.config().rules[0].check, CHECK);

    const list = cli(['rule', 'list', f.root]);
    assert.equal(list.status, 0, list.stderr);
    assert.match(list.stdout, /^\[behaviour-from-play\] Behaviour comes from play\.\n {2}check: a decision value/);
    assert.equal(JSON.parse(cli(['rule', 'list', f.root, '--json']).stdout)[0].check, CHECK);

    const plain = cli(['rule', 'add', f.root, '--key', 'no-deps', '--text', 'No new runtime deps.']);
    assert.equal(plain.status, 0, plain.stderr);
    const setOnly = cli(['rule', 'add', f.root, '--key', 'no-deps', '--check-text', 'the diff adds no runtime dependency']);
    assert.equal(setOnly.status, 0, setOnly.stderr);
    assert.match(setOnly.stdout, /^replaced \[no-deps\] No new runtime deps\.\n {2}check: the diff adds no runtime dependency/);

    const agent = cli(['rule', 'add', f.root, '--key', 'no-deps', '--check-text', 'other'], { ...personEnv(), WF_ACTOR: 'implement:api' });
    assert.notEqual(agent.status, 0);
    assert.match(agent.stderr, /does not add a rule of the project/);
    assert.equal(f.config().rules[1].check, 'the diff adds no runtime dependency');
  } finally { f.done(); }
});

test('each brief prints the check under its rule', () => {
  const f = fixture();
  try {
    addRule(f.root, { key: 'behaviour-from-play', text: 'Behaviour comes from play.', check: CHECK });
    addRule(f.root, { key: 'no-deps', text: 'No new runtime deps.' });
    const b = buildBrief({ projectRoot: f.root, slug: 'demo', stage: 'implement', slice: 'api', referenceRoot: REF });
    assert.match(b.parts.rules, /^- RULE \[behaviour-from-play\] Behaviour comes from play\. \(project rule\)\n {2}check: a decision value in the match code comes from player or game state, never a literal \(the review applies it to the diff\)\n- RULE \[no-deps\] No new runtime deps\. \(project rule\)$/m);
  } finally { f.done(); }
});

test('the review selects project-rules whenever a rule has a check, in a hand-run review and a driven one', () => {
  const rubric = readFileSync(path.join(REF, 'review', 'project-rules.md'), 'utf8');
  assert.match(rubric, /Always read \[_severity\.md\]\(_severity\.md\)/);
  assert.match(rubric, /`rule: "<the key of the rule>"`, `severity: "HIGH"`/);
  assert.match(rubric, /It fails no outcome, no charter commitment and no other dimension/);
  assert.match(rubric, /within the round budget of `_fix-loop\.md`/);
  const select = readFileSync(path.join(REF, 'review', '_select.md'), 'utf8');
  assert.match(select, /### Always include when a project rule has a check[\s\S]*?- `project-rules` — every section[\s\S]*?With no rule that has a check, leave it out\./);
  const stage = readFileSync(path.join(REF, 'review', '_stage.md'), 'utf8');
  assert.match(stage, /- `project-rules` — \*\*always-on when a live project rule has a check\*\*/);
  assert.match(stage, /\*\*Maximum\*\*: 12/);
  assert.match(readFileSync(path.join(REF, 'review', '_ad-hoc.md'), 'utf8'), /\| `project-rules` \| `\/wf review project-rules` \|/);
  // The driven review: the selection agent reads the rules and includes the rubric on a check,
  // and a scout's finding schema carries the rule key.
  const yolo = readFileSync(path.join(pluginRoot, 'skills', 'wf', 'workflows', 'yolo.js'), 'utf8');
  assert.match(yolo, /rule list "\$\{projectRoot\}" --json`\)\}: when a live rule has a check, always include ` \+\s*`project-rules \(review\/project-rules\.md, the whole rubric\); when none has one, leave it out\./);
  assert.match(yolo, /\/\/ The key of the project rule whose check the line breaks[^\n]*\n\s*rule: \{ type: 'string' \}/);
  assert.match(yolo, /changesAcceptance, rule \}/);
  // The signal of the selection: a rule with a check, and none without one.
  const f = fixture();
  try {
    addRule(f.root, { key: 'no-deps', text: 'No new runtime deps.' });
    assert.deepEqual(checkedRules(f.root), [], 'a rule with no check does not select the rubric');
    addRule(f.root, { key: 'no-deps', check: 'the diff adds no runtime dependency' });
    assert.equal(checkedRules(f.root).length, 1, 'a rule with a check selects it');
  } finally { f.done(); }
});

test('a break of a rule check is a HIGH finding with its rule key, and counts like any other finding', () => {
  assert.equal(prefixOf('project-rules'), 'PRO');
  for (const other of ['performance', 'correctness', 'security', 'architecture', 'api-contracts', 'accessibility', 'interface-craft', 'docs', 'observability', 'infra', 'intent-fidelity']) {
    assert.notEqual(prefixOf(other), 'PRO', other);
  }
  const found = [
    { dimension: 'project-rules', rule: 'behaviour-from-play', severity: 'HIGH', file: 'src/match/pass.ts', line: '42', issue: 'The pass chance is the literal 0.7, not a value of the player.', evidence: 'const chance = 0.7', fix: 'Read the chance from the passing skill of the player.' },
    { dimension: 'project-rules', rule: 'behaviour-from-play', severity: 'HIGH', file: 'src/match/shot.ts', line: '9', issue: 'The shot power is a literal.', evidence: 'power = 12' },
  ];
  const r = mergeRun({ findings: [], runs: [] }, found, { dimensions: ['project-rules', 'correctness'], now: '2026-11-29T10:00:00Z' });
  assert.deepEqual(r.added, ['PRO-1', 'PRO-2'], 'two places are two findings');
  assert.equal(r.ledger.findings[0].rule, 'behaviour-from-play');
  assert.equal(r.ledger.findings[0].dimension, 'project-rules');
  assert.equal(r.ledger.findings[0].status, 'open');
  // A HIGH finding gives the verdict of any HIGH finding: it fails nothing else.
  assert.equal(r.verdict, 'ship-with-caveats');
  // A later run that no longer finds a break resolves it, as for any dimension.
  const again = mergeRun(r.ledger, [found[1]], { dimensions: ['project-rules'], now: '2026-11-29T11:00:00Z' });
  assert.deepEqual(again.resolved, ['PRO-1']);
  assert.deepEqual(again.resurfaced, ['PRO-2']);
  assert.equal(verdictOf(again.ledger), 'ship-with-caveats');
  // A finding of another dimension carries no rule key.
  const plain = mergeRun({ findings: [], runs: [] }, [{ dimension: 'correctness', severity: 'MED', file: 'a.ts', line: '1', issue: 'x' }]);
  assert.equal('rule' in plain.ledger.findings[0], false);
});
