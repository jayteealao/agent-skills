// scripts/lint-drift.mjs: the tree has no drift, and each check finds the drift it names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

import { PUBLIC_SKIP, WFDIR_SKIP, blockedCommand, checkForm, commandTexts, commentsOf, driverPointers, formsIn, hasStep, headingSlugs, lintCalls, lintCopies, lintDriverPointers, lintDrift, lintEnums, lintClimbs, lintHolds, lintImports, lintInternalPointers, lintRecordNames, lintWfDir, lintWholeReads, numberMarkers, numberingErrors, proseNumber, proseNumberErrors, planIdsIn, publicFiles, relativeImports, runWfInMessage, stepList, testTitlesOf } from '../../scripts/lint-drift.mjs';
import { loadRegistry } from '../../lib/registry.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const reg = loadRegistry(pluginRoot);

test('the tree has no drift', async () => {
  assert.deepEqual((await lintDrift(pluginRoot)).map((f) => `${f.check} ${f.file}:${f.line} ${f.message}`), []);
});

test('forms: a written form fits a form of its key, or the linter says why', () => {
  assert.equal(checkForm(reg, 'implement <slug> <slice> reviews'), null);
  assert.equal(checkForm(reg, 'retro <slug> deep'), null);
  assert.equal(checkForm(reg, 'loop goal'), null, 'a sub-key on its own names it');
  assert.equal(checkForm(reg, 'intake fix <description>'), null);
  assert.equal(checkForm(reg, 'keep going on export'), null, 'plain words go to the router');
  assert.match(checkForm(reg, 'brainstorm <topic>'), /`brainstorm` is not a key/);
  assert.match(checkForm(reg, 'implemnt <slug>'), /near `implement`/);
  assert.match(checkForm(reg, 'retro <slug> shallow'), /fits no form of `retro`/);
  assert.equal(checkForm(reg, 'verify is the one writer', { keyOnly: true }), null);
});

test('formsIn reads backticked forms and the lines of a code block', () => {
  const text = 'Run `/wf plan <slug>` first.\n\n```\n/wf verify <slug>          → 06-verify.md\n```\n';
  assert.deepEqual(formsIn(text).map((f) => f.form), ['plan <slug>', 'verify <slug>']);
});

test('links: heading slugs and Step pointers', () => {
  const slugs = headingSlugs('# Step 0 — Dispatch check\n## The `x` table\n## The `x` table\n');
  assert.ok(slugs.has('step-0--dispatch-check'));
  assert.ok(slugs.has('the-x-table') && slugs.has('the-x-table-1'));
  const text = '# Step 0 — Orient\n1. a\n3. b\n## Steps 11–14 — Index\n7.5. **Apply the gate**\n# Gate (Step 9)\n';
  for (const s of ['0', '0.3', '12', '7.5', '9']) assert.ok(hasStep(text, s), `Step ${s}`);
  for (const s of ['1', '0.4', '7.6', '15']) assert.ok(!hasStep(text, s), `no Step ${s}`);
});

test('public: the plan-id pattern finds the ids of internal plans and leaves product words alone', () => {
  const ids = ['WF-OPTIMIZE-PLAN', 'WIDE-VIEW', 'INTENT-FIDELITY', '§3.3', 'Part L', 'wave R', 'S-B1', 'S-B-22', 'P-B4', 'W4b', 'F6.9', 'T3.5', 'D33', 'R3', 'G9'];
  for (const id of ids) assert.deepEqual(planIdsIn(`the reason (${id}) in words`), [id], id);
  const words = ['AC1 and AC-NC1 are criteria', 'an H1 heading', 'ES2022 syntax', 'the V8 engine', 'UTF-8 text', 'a wave of slices', 'sha1 and base64', 'the runner.W3 field', 'a 2026-10-16 result'];
  for (const w of words) assert.deepEqual(planIdsIn(w), [], w);
});

test('public: the check reads comments and test titles, not code or strings', () => {
  // The source is built from parts, so this file does not trip the check itself.
  const src = [
    "const url = 'https://x.test/a'; /" + '/ a trailing note on D5',
    "const s = 'G4 in a string';",
    '/' + '**',
    ' * A block that cites W2.',
    ' */',
    'te' + "st('F3: a title', () => {});",
  ].join('\n');
  assert.deepEqual(commentsOf(src).flatMap((c) => planIdsIn(c.text)), ['D5', 'W2']);
  assert.deepEqual(testTitlesOf(src).map((t) => t.text), ['F3: a title']);
});

test('public: the files are the drivers, lib, scripts, hooks and tests, less the temporary skips', () => {
  const files = publicFiles(pluginRoot);
  assert.ok(files.includes('skills/wf/workflows/optimize.js') && files.includes('lib/proc.mjs') && files.includes('tests/run-all.mjs'));
  for (const skipped of PUBLIC_SKIP) assert.ok(!files.includes(skipped), skipped);
  assert.ok(!files.some((f) => f.endsWith('.md')), 'cards are out of scope');
});

test('holds and calls: a decide hold with no class, and a call whose placeholder a word split cut, are drift', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lint-holds-'));
  try {
    const ref = path.join(root, 'skills', 'wf', 'reference');
    mkdirSync(ref, { recursive: true });
    writeFileSync(path.join(ref, 'a.md'), [
      'Hold it: `wf.mjs decide hold . demo --key db --question "Which?" --stage plan`.',
      'Hold it: `wf.mjs decide hold . demo --key db --question "Which?" --stage plan --class intent`.',
      'Run `wf_job { "op": "talk job", "as": "<your", "name": "<short-name>" }`.',
      'Run `wf_job { "op": "talk job", "as": "<your name>" }`.',
      '',
    ].join('\n'));
    assert.deepEqual(lintHolds(root).map((f) => f.line), [1]);
    assert.deepEqual(lintCalls(root).map((f) => f.line), [3]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('climbs: a plugin root to work out, or a climb out of the reference folder, is drift', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lint-paths-'));
  try {
    const wf = path.join(root, 'skills', 'wf');
    mkdirSync(path.join(wf, 'reference'), { recursive: true });
    mkdirSync(path.join(wf, 'workflows'), { recursive: true });
    writeFileSync(path.join(wf, 'reference', 'a.md'), 'Run `node "<pluginRoot>/scripts/x.mjs"`.\nRun `node "<skill-dir>/scripts/x.mjs"`.\n');
    writeFileSync(path.join(wf, 'workflows', 'd.js'), 'const W = `${SKILL_DIR}/scripts/x.mjs`\nconst V = `${referenceRoot}/../../../scripts/x.mjs`\n');
    assert.deepEqual(lintClimbs(root).map((f) => `${f.file}:${f.line}`).sort(), ['skills/wf/reference/a.md:1', 'skills/wf/workflows/d.js:2']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('wfdir: a card or a driver that names the old workflow path is refused, and the defining card is not', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lint-wfdir-'));
  try {
    const ref = path.join(root, 'skills', 'wf', 'reference');
    const drivers = path.join(root, 'skills', 'wf', 'workflows');
    mkdirSync(ref, { recursive: true });
    mkdirSync(drivers, { recursive: true });
    // The old form is built from parts, so this file does not hold it.
    const old = '.ai/' + 'workflows/';
    writeFileSync(path.join(ref, 'a.md'), ['Write the draft `' + old + '<slug>/.draft/x.md`.', 'The registry `' + old + 'INDEX.md` stays.', ''].join('\n'));
    writeFileSync(path.join(ref, 'b.md'), 'Write the draft `<wf-dir>/.draft/x.md`.\n');
    writeFileSync(path.join(drivers, 'd.js'), 'const p = `${root}/' + old + '${slug}`\n');
    writeFileSync(path.join(ref, '_records.md'), 'The wf-dir is `<root>/' + old + '<slug>/`.\n');
    const found = lintWfDir(root).map((f) => `${f.file}:${f.line}`).sort();
    assert.deepEqual(found, ['skills/wf/reference/a.md:1', 'skills/wf/workflows/d.js:1']);
    assert.ok(WFDIR_SKIP.has('skills/wf/reference/_records.md'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('records: a record name of the prose with no place on disk is refused; a glob and a known name are not', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lint-records-'));
  try {
    const ref = path.join(root, 'skills', 'wf', 'reference');
    mkdirSync(ref, { recursive: true });
    writeFileSync(path.join(ref, 'a.md'), ['Read 04-plan-<slice>.md and 00-index.md.', 'Each 04-plan*.md, and the doc docs/12-notes.md.', 'Then 11-bogus.md.', ''].join('\n'));
    const found = lintRecordNames(root).map((f) => `${f.file}:${f.line}`);
    assert.deepEqual(found, ['skills/wf/reference/a.md:3']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('reads: a card that reads a growing store whole is refused; a bounded read or its wf read is not', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lint-reads-'));
  try {
    const ref = path.join(root, 'skills', 'wf', 'reference');
    mkdirSync(ref, { recursive: true });
    writeFileSync(path.join(ref, 'a.md'), [
      'Read `decisions.yaml` and keep the answers.',
      'Read the open findings with `findings list --open`, not `findings.yaml`.',
      'Read the last 40 lines of `commentary.md`.',
      'Write `talk.jsonl` by hand.',
    ].join('\n'));
    assert.deepEqual(lintWholeReads(root).map((f) => `${f.file}:${f.line}`), ['skills/wf/reference/a.md:1']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('copies: a driver copy of a lib function or constant that differs is drift', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-copies-'));
  try {
    mkdirSync(path.join(root, 'lib'));
    writeFileSync(path.join(root, 'lib', 'm.mjs'), 'export function twice(n) {\n  return n * 2\n}\nexport const MODES = Object.freeze([\'a\', \'b\']);\n');
    writeFileSync(path.join(root, 'driver.js'), 'function twice(n) {\n  return n * 2\n}\nconst MODES = [\'a\', \'b\']\n');
    const table = [{ lib: 'lib/m.mjs', driver: 'driver.js', functions: ['twice'], constants: { MODES: 'MODES' } }];
    assert.deepEqual(await lintCopies(root, table), []);
    writeFileSync(path.join(root, 'driver.js'), 'function twice(n) {\n  return n + n\n}\nconst MODES = [\'a\']\n');
    assert.deepEqual((await lintCopies(root, table)).map((f) => f.message), [
      'the copy of twice differs from lib/m.mjs: copy the lib body',
      'MODES differs from MODES of lib/m.mjs',
    ]);
    writeFileSync(path.join(root, 'lib', 'n.mjs'), 'export const keyOf = (id) => `t${id}`;\nexport const SPEC = { n: 3 };\n');
    writeFileSync(path.join(root, 'driver.js'), 'const keyOf = (id) => `t${id}`\nconst N = 3\n');
    const more = [{ lib: 'lib/n.mjs', driver: 'driver.js', arrows: ['keyOf'], constants: { N: (m) => m.SPEC.n } }];
    assert.deepEqual(await lintCopies(root, more), []);
    writeFileSync(path.join(root, 'driver.js'), 'const keyOf = (id) => `k${id}`\nconst N = 4\n');
    assert.equal((await lintCopies(root, more)).length, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('enums: a schema enum that is not the list of lib/enums.mjs, and a spelled-out set of roster statuses, are drift', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-enums-'));
  try {
    mkdirSync(path.join(root, 'lib'));
    mkdirSync(path.join(root, 'schemas'));
    writeFileSync(path.join(root, 'lib', 'enums.mjs'), (await import('node:fs')).readFileSync(path.join(pluginRoot, 'lib', 'enums.mjs'), 'utf8'));
    const schema = (status) => JSON.stringify({ properties: { status: { enum: status }, complexity: { enum: ['xs', 's', 'm', 'l', 'xl'] } } });
    writeFileSync(path.join(root, 'schemas', 'frontmatter.schema.json'), schema(['active', 'complete', 'closed', 'shipped']));
    writeFileSync(path.join(root, 'lib', 'a.mjs'), "import { SLICE_DONE } from './enums.mjs';\n");
    assert.deepEqual(await lintEnums(root), []);
    writeFileSync(path.join(root, 'schemas', 'frontmatter.schema.json'), schema(['active', 'complete', 'closed']));
    writeFileSync(path.join(root, 'lib', 'a.mjs'), "const DONE = new Set(['complete', 'skipped', 'dropped']);\n");
    assert.deepEqual((await lintEnums(root)).map((f) => f.file), ['schemas/frontmatter.schema.json', 'lib/a.mjs']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('driver pointers: a step list reads as its step numbers', () => {
  assert.deepEqual(stepList('4b and 4c'), ['4b', '4c']);
  assert.deepEqual(stepList('6–8'), ['6', '7', '8']);
  assert.deepEqual(stepList('0, item 11'), ['0.11']);
  assert.deepEqual(driverPointers('see verify.md Step 7.6 and Steps 2 and 3 of plan.md').map((p) => [p.file, p.steps]), [['verify.md', ['7.6']], ['plan.md', ['2', '3']]]);
});

test('driver pointers: a pointer to a missing step or file is a finding, and a file is found by its name', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lint-driver-'));
  try {
    mkdirSync(path.join(root, 'skills', 'wf', 'workflows'), { recursive: true });
    mkdirSync(path.join(root, 'skills', 'wf', 'reference', 'intake'), { recursive: true });
    writeFileSync(path.join(root, 'skills', 'wf', 'reference', 'intake', 'deps.md'), '# Step 1 — Read\n\n# Step 2 — Write\n');
    writeFileSync(path.join(root, 'skills', 'wf', 'workflows', 'd.js'), 'const a = `deps.md Step 2`;\nconst b = `deps.md Step 5`;\nconst c = `gone.md Step 1`;\n');
    assert.deepEqual(lintDriverPointers(root).map((f) => `${f.line} ${f.message}`), ['2 deps.md has no Step 5', '3 the prompt points into gone.md, which is not a reference file']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('internal pointers: a reference that names an internal doc is a finding', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'lint-internal-'));
  try {
    mkdirSync(path.join(root, 'docs', 'internal'), { recursive: true });
    mkdirSync(path.join(root, 'skills', 'wf', 'reference'), { recursive: true });
    writeFileSync(path.join(root, 'docs', 'internal', 'SOME-CONTRACT.md'), '# x\n');
    writeFileSync(path.join(root, 'skills', 'wf', 'reference', 'a.md'), 'Fine.\n\nSee SOME-CONTRACT.md.\n');
    assert.deepEqual(lintInternalPointers(root).map((f) => `${f.file}:${f.line}`), ['skills/wf/reference/a.md:3']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('numbering: a gap or a step out of order is a finding; a range heading and a range the prose names are not', () => {
  assert.deepEqual(numberingErrors('# Step 0\n# Step 1\n# Step 1b\n# Step 2\n').map((e) => e.line), []);
  assert.deepEqual(numberingErrors('# Step 1\n# Step 3\n').map((e) => e.line), [2]);
  assert.deepEqual(numberingErrors('# Step 2\n# Step 1\n').map((e) => e.line), [2]);
  assert.deepEqual(numberingErrors('# Steps 1–3\n## Step 1\n## Step 2\n## Step 3\n# Step 4\n'), []);
  assert.deepEqual(numberingErrors('Steps 1-4 live in the core.\n# Step 0\n# Step 5\n'), []);
});

test('commands: a blocked command in a span or a block is found; an example block, a file block and a forbidden span are not', () => {
  assert.equal(blockedCommand('grep -n foo src'), 'grep');
  assert.equal(blockedCommand('git log | grep x'), 'grep');
  assert.equal(blockedCommand('rg -n foo src'), null);
  const text = 'Run `sleep 5` now. Use no `find . -name x`.\n```bash\n# example, do not run\ngrep a b\n```\n```yaml\nrun: sleep 10\n```\n```bash\ntail -f log\n```\n';
  assert.deepEqual(commandTexts(text).map((c) => blockedCommand(c.text)).filter(Boolean), ['sleep', 'tail -f']);
});

test('messages: "Run `/wf" inside a quoted message is found, and outside one it is not', () => {
  assert.deepEqual(runWfInMessage('Stop: "Run `/wf plan <slug>` first."'), [7]);
  assert.deepEqual(runWfInMessage('Run `/wf plan <slug>` yourself.'), []);
});

test('imports: a relative import of an untracked or missing file is found and names the importer; a tracked one is not', () => {
  assert.deepEqual(relativeImports("import a from './a.mjs';\nexport { b } from '../lib/b.mjs';\nimport {\n  c,\n} from './c.mjs';\nimport './d.mjs';\nimport x from 'node:fs';\n").map((i) => `${i.line} ${i.spec}`),
    ['1 ./a.mjs', '2 ../lib/b.mjs', '3 ./c.mjs', '6 ./d.mjs']);
  const root = mkdtempSync(path.join(tmpdir(), 'lint-imports-'));
  try {
    const git = (...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(git('init', '-q').status, 0);
    mkdirSync(path.join(root, 'lib'));
    mkdirSync(path.join(root, 'scripts'));
    writeFileSync(path.join(root, 'lib', 'kept.mjs'), 'export const k = 1;\n');
    writeFileSync(path.join(root, 'lib', 'loose.mjs'), 'export const l = 1;\n');
    writeFileSync(path.join(root, 'scripts', 'run.mjs'), "import { k } from '../lib/kept.mjs';\nimport { l } from '../lib/loose.mjs';\nimport { m } from '../lib/gone.mjs';\n");
    assert.equal(git('add', '--', 'lib/kept.mjs', 'scripts/run.mjs').status, 0);
    const found = lintImports(root);
    assert.deepEqual(found.map((f) => `${f.file}:${f.line}`), ['scripts/run.mjs:2', 'scripts/run.mjs:3']);
    assert.match(found[0].message, /lib\/loose\.mjs.*does not track/);
    assert.match(found[1].message, /lib\/gone\.mjs.*does not exist/);
    assert.deepEqual(lintImports(root, null), [], 'outside a git work tree the check has nothing to compare');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('prose numbers: a marked number equals the export it names, or the linter says why', async () => {
  assert.equal(proseNumber('3'), 3);
  assert.equal(proseNumber('fourth'), 4);
  assert.equal(proseNumber('Two'), 2);
  assert.equal(proseNumber('rounds'), null);
  const values = { VERIFY_ROUND_CAP: 3, WHOLE_RUN_BLOCK_AT: 4 };
  const text = 'a\n| <!-- n:VERIFY_ROUND_CAP -->3 rounds | and a <!-- n:WHOLE_RUN_BLOCK_AT -->fourth run\n';
  assert.deepEqual(numberMarkers(text).map((m) => [m.name, m.written, m.line]), [['VERIFY_ROUND_CAP', '3', 2], ['WHOLE_RUN_BLOCK_AT', 'fourth', 2]]);
  assert.deepEqual(proseNumberErrors(text, values), []);
  const [wrong] = proseNumberErrors('at most <!-- n:VERIFY_ROUND_CAP -->2 rounds', values);
  assert.match(wrong.message, /says 2 where VERIFY_ROUND_CAP is 3/);
  const [unknown] = proseNumberErrors('<!-- n:NO_SUCH_CAP -->5', values);
  assert.match(unknown.message, /names no exported number/);
  const [bare] = proseNumberErrors('<!-- n:VERIFY_ROUND_CAP --> three', values);
  assert.match(bare.message, /not followed by a number/);
  const { VERIFY_ROUND_CAP } = await import('../../skills/wf/workflows/yolo/chain.mjs');
  const { FIX_SLOTS, AGENT_SLOTS } = await import('../../lib/enums.mjs');
  assert.ok(FIX_SLOTS <= AGENT_SLOTS, 'the fix agents run under the agent slots of the run');
  assert.equal(VERIFY_ROUND_CAP, 3);
});
