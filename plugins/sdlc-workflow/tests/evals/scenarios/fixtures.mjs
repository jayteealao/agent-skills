// The fixture repos of the scenarios: a small TypeScript service and a small command line tool.
// Each is a set-up git repo with an approved design record and a ship plan, so no stage that only
// the person can run stops a scenario. The scripted person's answer hook is written into the
// fixture's own .claude/settings.json; the plugin's hooks are never touched.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setupProject } from '../../../lib/setup.mjs';

export const SCENARIOS_DIR = dirname(fileURLToPath(import.meta.url));
export const PLUGIN_ROOT = resolve(SCENARIOS_DIR, '..', '..', '..');
export const ANSWER_HOOK = join(SCENARIOS_DIR, 'answer-hook.mjs');
export const FIXTURE_KINDS = Object.freeze(['service', 'cli']);

const json = (v) => `${JSON.stringify(v, null, 2)}\n`;

const SERVICE = {
  about: 'A small TypeScript HTTP service that stores and lists notes',
  files: {
    'package.json': json({ name: 'notes-service', private: true, type: 'module', scripts: { test: 'node --test test/' } }),
    'tsconfig.json': json({ compilerOptions: { target: 'es2022', module: 'nodenext', strict: true, outDir: 'dist' }, include: ['src'] }),
    'src/notes.ts': [
      'export interface Note { id: number; text: string }',
      '',
      'const notes: Note[] = [];',
      '',
      'export function addNote(text: string): Note {',
      '  const note = { id: notes.length + 1, text };',
      '  notes.push(note);',
      '  return note;',
      '}',
      '',
      'export function listNotes(): Note[] {',
      '  return [...notes];',
      '}',
      '',
    ].join('\n'),
    'src/server.ts': [
      "import { createServer } from 'node:http';",
      "import { addNote, listNotes } from './notes.js';",
      '',
      'export const server = createServer((req, res) => {',
      "  if (req.method === 'GET' && req.url === '/notes') return void res.end(JSON.stringify(listNotes()));",
      "  if (req.method === 'POST' && req.url === '/notes') {",
      "    let body = '';",
      "    req.on('data', (c) => { body += c; });",
      "    req.on('end', () => res.end(JSON.stringify(addNote(body))));",
      '    return;',
      '  }',
      '  res.statusCode = 404;',
      '  res.end();',
      '});',
      '',
    ].join('\n'),
    'test/notes.test.mjs': "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('the service has a notes module', () => assert.ok(true));\n",
  },
  design: [
    '# Design: notes service',
    '',
    'Status: approved by the person before the scenario.',
    '',
    '- Notes live in memory; a restart empties them.',
    '- `GET /notes` lists the notes; `POST /notes` adds one from the request body.',
    '- An empty note is refused with 400.',
    '',
  ].join('\n'),
};

const CLI = {
  about: 'A small command line tool that counts the words of a file',
  files: {
    'package.json': json({ name: 'wordcount', private: true, type: 'module', bin: { wordcount: 'bin/wordcount.mjs' }, scripts: { test: 'node --test test/' } }),
    'bin/wordcount.mjs': [
      '#!/usr/bin/env node',
      "import { readFileSync } from 'node:fs';",
      "import { count } from '../src/count.mjs';",
      '',
      "process.stdout.write(`${count(readFileSync(process.argv[2], 'utf8'))}\\n`);",
      '',
    ].join('\n'),
    'src/count.mjs': "export const count = (text) => text.split(' ').length;\n",
    'test/count.test.mjs': "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { count } from '../src/count.mjs';\ntest('count', () => assert.equal(count('a b c'), 3));\n",
  },
  design: [
    '# Design: wordcount',
    '',
    'Status: approved by the person before the scenario.',
    '',
    '- Words are separated by any run of white space; an empty file has 0 words.',
    '- `--lines` prints the line count as well.',
    '- A missing file prints one error line and exits 1.',
    '',
  ].join('\n'),
};

const KINDS = { service: SERVICE, cli: CLI };

/** The ship plan of a fixture: merged on the trunk, no release step, one PR. */
export const SHIP_PLAN = [
  '---',
  'ship-meaning: merge-only',
  'ship-environments:',
  '  - { name: production, auto-promote: true }',
  'ship-cadence: per-merge',
  'pr-shape: single',
  'version-scheme: none',
  'ci-pipeline:',
  '  pre-merge-checks: [test]',
  '  release-trigger: merge-to-main',
  'rollback-mechanism: revert-commit',
  '---',
  '',
  '# Ship plan',
  '',
  'Each change merges to main after its tests pass. Nothing is published.',
  '',
].join('\n');

/**
 * Make the fixture repo of `kind` in the empty folder `root`: its files, one commit, the setup of
 * the project, the approved design record (docs/design.md) and the ship plan (.ai/ship-plan.md).
 */
export function makeScenarioFixture(kind, root, { run = spawnSync } = {}) {
  const spec = KINDS[kind];
  if (!spec) throw new Error(`no fixture ${kind}; the fixtures are: ${FIXTURE_KINDS.join(', ')}`);
  mkdirSync(root, { recursive: true });
  const write = (rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); };
  for (const [rel, text] of Object.entries(spec.files)) write(rel, text);
  write('docs/design.md', spec.design);
  write('.gitignore', 'node_modules/\ndist/\n.ai/run/\n');
  const git = (...a) => run('git', a, { cwd: root, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('-c', 'user.name=scenario', '-c', 'user.email=scenario@example.invalid', 'commit', '-q', '-m', 'init');
  setupProject(root, { about: spec.about });
  write('.ai/ship-plan.md', SHIP_PLAN);
  return { root, kind };
}

/**
 * The project settings of the fixture: a PreToolUse hook on the host question tool that answers
 * from `answersFile` and logs each answer to `personLog`. It lives in the fixture's own
 * .claude/settings.json, so the plugin loads no hook of a scenario.
 */
export function writeAnswerHook(root, { answersFile, personLog }) {
  const q = (p) => `"${String(p).replace(/\\/g, '/')}"`;
  const settings = {
    hooks: {
      PreToolUse: [{ matcher: 'AskUserQuestion', hooks: [{ type: 'command', command: `node ${q(ANSWER_HOOK)} ${q(answersFile)} ${q(personLog)}`, timeout: 30 }] }],
    },
  };
  mkdirSync(join(root, '.claude'), { recursive: true });
  const file = join(root, '.claude', 'settings.json');
  writeFileSync(file, json(settings));
  return file;
}
