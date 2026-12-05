// Plain questions: an id with no words beside it is found exactly, a workflow word with no gloss
// is a warning, and the texts come from a question tool call and from a reference file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { formatQuestionFindings, questionTextsIn, questionTextsOf, questionWarning, scanQuestion } from '../../lib/question-lint.mjs';
import { lintQuestions } from '../../scripts/lint-drift.mjs';

const kinds = (text) => scanQuestion(text).map((f) => `${f.kind}:${f.match}`);

test('an id with no words beside it is a bare id; an id with words is not', () => {
  assert.deepEqual(kinds('Accept D-12?'), ['bare-id:D-12']);
  assert.deepEqual(kinds('Reverse D-3, D-4?'), ['bare-id:D-3', 'bare-id:D-4'], 'a list of ids has no words');
  assert.deepEqual(kinds('Is AC-1.2 done?'), ['bare-id:AC-1.2']);
  assert.deepEqual(kinds('Close T-<n>?'), ['bare-id:T-<n>'], 'a placeholder id of a template');
  assert.deepEqual(kinds('Keep the database choice (D-12)?'), []);
  assert.deepEqual(kinds('Reverse the cache choices (D-3, D-4)?'), []);
  assert.deepEqual(kinds('D-12 (Postgres): keep it?'), []);
  assert.deepEqual(kinds('T-3: the flaky test. Fix it now?'), []);
  assert.deepEqual(kinds('R-4 - the slow build report. Close it?'), []);
});

test('an id inside a longer token is not an id', () => {
  assert.deepEqual(kinds('Run CI-R-1 again?'), []);
  assert.deepEqual(kinds('Use the AD-12 adapter?'), []);
  assert.deepEqual(kinds('Is D-12x the name?'), []);
});

test('a workflow word with no gloss is jargon; with a gloss it is not', () => {
  assert.deepEqual(kinds('Walk the slice again?'), ['jargon:Walk']);
  assert.deepEqual(kinds('Repin the run and carry on?'), ['jargon:Repin']);
  assert.deepEqual(kinds('Are the carried red tests yours?'), ['jargon:carried red']);
  assert.deepEqual(kinds('Run the walk (the check of each criterion) again?'), []);
  assert.deepEqual(kinds('Which database should the service use?'), []);
});

test('the warning names each finding with its fix, and is null for a plain question', () => {
  assert.equal(questionWarning(['Which database should the service use?']), null);
  const w = questionWarning(['Accept D-12?', 'Walk it again?']);
  assert.match(w, /`D-12` \(an id with no words: say in words what D-12 is/);
  assert.match(w, /`Walk` \(a workflow word/);
  assert.match(formatQuestionFindings(scanQuestion('D-1, D-2, D-3?'), { limit: 2 }), /\(\+1 more\)$/);
});

test('the texts of a question tool call: each question, header and option', () => {
  const input = { questions: [{ question: 'Accept D-12?', header: 'Choice', options: [{ label: 'Yes', description: 'Keep T-3' }, { label: 'No' }] }] };
  assert.deepEqual(questionTextsOf(input), ['Accept D-12?', 'Choice', 'Yes', 'Keep T-3', 'No']);
  assert.deepEqual(questionTextsOf(JSON.stringify(input)).length, 5, 'the JSON text of the input');
  assert.deepEqual(questionTextsOf({ questions: [{ id: 'q1', question: 'Go?', options: ['A', 'B'] }] }), ['Go?', 'A', 'B']);
  assert.deepEqual(questionTextsOf({}), []);
});

test('the static question texts of a reference file, with their lines; a placeholder is no text', () => {
  const md = [
    'question: "Apply D-3?"',
    'Run `decide hold . demo --key k --question "<the question>" --class intent`.',
    'Ask a gate question, header "Go", question "Ship `<branch>` now?".',
    '{ "question": "Keep T-2?" }',
  ].join('\n');
  assert.deepEqual(questionTextsIn(md), [
    { text: 'Apply D-3?', line: 1 },
    { text: 'Ship `<branch>` now?', line: 3 },
    { text: 'Keep T-2?', line: 4 },
  ]);
});

test('lint:drift finds a bare id in a reference question and only warns on jargon', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'question-lint-'));
  try {
    const dir = path.join(root, 'skills', 'wf', 'reference');
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'gate.md'), 'Intro.\n\nquestion: "Accept D-12?"\n\nquestion: "Walk the slice again?"\n');
    const warnings = [];
    const found = lintQuestions(root, { warn: (m) => warnings.push(m) });
    assert.equal(found.length, 1);
    assert.deepEqual([found[0].check, found[0].file, found[0].line], ['questions', 'skills/wf/reference/gate.md', 3]);
    assert.match(found[0].message, /D-12/);
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /gate\.md:5 .*Walk/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the question texts of the references are plain', () => {
  assert.deepEqual(lintQuestions(undefined, { warn: () => {} }), []);
});
