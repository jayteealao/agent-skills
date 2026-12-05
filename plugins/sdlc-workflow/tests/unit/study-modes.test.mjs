// The study modes map, evaluate, research and reverse: their branch, their dispatch, their drive
// class, their schema types, and the codemod sampling that review gives a transform.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { dispatch } from '../../lib/dispatch.mjs';
import { DRIVE_CLASSES, classOf, driveClass } from '../../lib/drive-class.mjs';
import { STUDY_MODES, studyBranch } from '../../lib/intake-branch.mjs';
import { PLUGIN_ROOT, loadRegistry } from '../../lib/registry.mjs';
import { CODEMOD_SAMPLE, CODEMOD_SAMPLE_MAX, codemodScout } from '../../skills/wf/workflows/yolo/review.mjs';

const NEW = ['map', 'evaluate', 'research', 'reverse'];
const RECORDS = { legacy: { '00-index.md': { 'workflow-type': 'feature' } } };
const disk = {
  hasWorkflow: (s) => s in RECORDS,
  hasWorkflowDir: (s) => s in RECORDS,
  slicesOf: () => [],
  workflowsOfSlice: () => [],
  hasBranch: () => false,
  recordOf: (s, name) => RECORDS[s]?.[name] ?? null,
  packetOf: () => null,
  packetBySlug: () => null,
  nextOf: () => ({ invocation: null, closed: false }),
};
const reg = loadRegistry();

test('each new mode is a study mode with its reference on disk and its lead in the registry', () => {
  const study = reg.keys.find((k) => k.name === 'study');
  for (const mode of NEW) {
    assert.ok(STUDY_MODES.includes(mode), mode);
    const m = study.modes.find((x) => x.name === mode);
    assert.ok(m, `${mode} is in keys.json`);
    assert.equal(m.reference, `reference/study/${mode}.md`);
    assert.deepEqual(m.artifacts, [`01-${mode}.md`]);
    assert.ok(m.signals, `${mode} has routing signals`);
    assert.ok(existsSync(join(PLUGIN_ROOT, 'skills', 'wf', m.reference)), m.reference);
  }
  assert.equal(study.modes.find((x) => x.name === 'reverse').experimental, true, 'reverse starts experimental');
  assert.ok(!study.modes.filter((x) => x.name !== 'reverse').some((x) => x.experimental), 'only reverse is experimental');
});

test('a new mode runs standalone, and after a slug as a compressed slice', () => {
  for (const mode of NEW) {
    assert.deepEqual(studyBranch([mode, 'src/billing'], disk), { branch: 'explicit', reference: `reference/study/${mode}.md`, mode, seed: 1 });
    const b = studyBranch(['legacy', mode, 'src/billing'], disk);
    assert.equal(b.branch, 'slug-mode');
    assert.equal(b.slug, 'legacy');
    assert.equal(b.reference, `reference/study/${mode}.md`);
  }
});

test('the dispatch resolves each new mode to its reference, and after a slug through the study branch', () => {
  for (const mode of NEW) {
    const r = dispatch(reg, ['study', mode, 'src/billing'], disk);
    assert.equal(r.key, `study ${mode}`);
    assert.equal(r.reference, `reference/study/${mode}.md`);
    assert.equal(r.modeAlias, undefined, 'a new mode has no old intake form');
  }
  const s = dispatch(reg, ['study', 'legacy', 'map', 'src/billing'], disk);
  assert.equal(s.branch.branch, 'slug-mode');
  assert.equal(s.branch.reference, 'reference/study/map.md');
});

test('a new study workflow is terminal analysis: no driver runs it, and it names its route', () => {
  const root = mkdtempSync(join(tmpdir(), 'study-modes-'));
  try {
    for (const type of NEW) {
      assert.ok(DRIVE_CLASSES['terminal-analysis'].includes(type), type);
      assert.equal(classOf(type), 'terminal-analysis');
      const dir = join(root, type);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, '00-index.md'), `---\nslug: "q"\nworkflow-type: "${type}"\nstatus: "closed"\n---\n`);
      const d = driveClass(dir);
      assert.equal(d.drivable, false, type);
      assert.match(d.blockReason, new RegExp(`^${type} is terminal analysis`));
      assert.ok(d.route && !d.route.includes('<slug>'), `${type}: the route names the workflow`);
    }
    assert.match(driveClass(join(root, 'map')).route, /from q/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the schema accepts the new leads and workflow types, and the codemod augmentation', () => {
  const schema = JSON.parse(readFileSync(join(PLUGIN_ROOT, 'schemas', 'frontmatter.schema.json'), 'utf8'));
  const enums = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) (k === 'enum' && Array.isArray(x) ? enums.push(x) : walk(x));
  };
  walk(schema);
  const holding = (marker) => enums.find((e) => e.includes(marker)) ?? [];
  for (const type of NEW) {
    assert.ok(holding('close-record').includes(type), `lead type ${type}`);
    assert.ok(holding('small').includes(type), `workflow-type ${type}`);
  }
  assert.ok(holding('tune').includes('codemod'), 'augmentation-type codemod');
});

test('review samples a codemod: a bounded sample, and one judgement of the recipe per scout', () => {
  assert.equal(CODEMOD_SAMPLE_MAX, 12);
  assert.match(CODEMOD_SAMPLE, /04e-codemod\.md/);
  assert.match(CODEMOD_SAMPLE, /at most 12/);
  assert.match(CODEMOD_SAMPLE, /keep the recipe file/);
  const line = codemodScout('/ref');
  assert.match(line, /\/ref\/review\/_dispatch\.md/);
  assert.match(line, /recipe once/);
  const dispatchRef = readFileSync(join(PLUGIN_ROOT, 'skills', 'wf', 'reference', 'review', '_dispatch.md'), 'utf8');
  assert.match(dispatchRef, /^## Codemod sites$/m, 'the reference that the prompt names has the section');
  assert.match(dispatchRef, /at most 12/);
});
