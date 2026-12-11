// lib/test-profile.mjs and `wf.mjs profile`: the suites of a project and their times.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { BUDGET_PRESETS, TIME_BOX_FLOOR_SECONDS, readBudget, readProfile, recordRun, setBudget, suiteSeconds, timeBox } from '../../lib/test-profile.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function fixture(cfg) {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-profile-'));
  mkdirSync(path.join(root, '.ai'), { recursive: true });
  if (cfg) writeFileSync(path.join(root, '.ai', 'sdlc-config.json'), `${JSON.stringify(cfg, null, 2)}\n`);
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('suiteSeconds: the measured time wins over the estimate; an unknown suite has none', () => {
  const p = { fast: { command: 'a', estimateSeconds: 10, measuredSeconds: 40 }, full: { command: 'b', estimateSeconds: 300 }, heavy: { command: 'c' } };
  assert.equal(suiteSeconds(p, 'fast'), 40);
  assert.equal(suiteSeconds(p, 'full'), 300);
  assert.equal(suiteSeconds(p, 'heavy'), null);
  assert.equal(suiteSeconds(p, 'affected'), null);
});

test('timeBox: three times the suite time plus the work, never under the floor', () => {
  const p = { full: { command: 'b', estimateSeconds: 400 }, heavy: { command: 'c', measuredSeconds: 200 } };
  assert.deepEqual(timeBox(p, ['full', 'heavy']), { seconds: 1800, from: ['full', 'heavy'] });
  assert.deepEqual(timeBox(p, ['full'], { workSeconds: 100 }), { seconds: 1300, from: ['full'] });
  assert.deepEqual(timeBox({}, ['fast']), { seconds: TIME_BOX_FLOOR_SECONDS, from: [] });
});

test('recordRun writes the measured time and keeps the other settings', () => {
  const f = fixture({ checks: 'warn', testProfile: { fast: { command: 'npm test', estimateSeconds: 30 } } });
  try {
    assert.deepEqual(recordRun(f.root, 'fast', 41.6, { now: '2026-10-24T10:00:00Z' }), { command: 'npm test', estimateSeconds: 30, measuredSeconds: 42, measuredAt: '2026-10-24T10:00:00Z' });
    const cfg = JSON.parse(readFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), 'utf8'));
    assert.equal(cfg.checks, 'warn');
    assert.equal(readProfile(f.root).fast.measuredSeconds, 42);
    assert.throws(() => recordRun(f.root, 'full', 10), /no command for the full suite/);
    assert.throws(() => recordRun(f.root, 'slow', 10), /suite must be one of/);
    assert.throws(() => recordRun(f.root, 'fast', -1), /0 or more/);
    // A passing run records the commit that it checked.
    assert.equal(recordRun(f.root, 'fast', 12, { passedAt: 'abc1234' }).passedAt, 'abc1234');
    assert.equal(readProfile(f.root).fast.passedAt, 'abc1234');
  } finally { f.done(); }
});

test('setSuite writes the command and the estimate, keeps a measured time, and makes a missing config', async () => {
  const { setSuite } = await import('../../lib/test-profile.mjs');
  const f = fixture();
  try {
    assert.deepEqual(setSuite(f.root, 'full', { command: ' npm run test:all ', estimateSeconds: 600 }), { command: 'npm run test:all', estimateSeconds: 600 });
    recordRun(f.root, 'full', 500, { now: 'x' });
    assert.deepEqual(setSuite(f.root, 'full', { command: 'npm run test:all', estimateSeconds: 700 }), { command: 'npm run test:all', estimateSeconds: 700, measuredSeconds: 500, measuredAt: 'x' });
    assert.throws(() => setSuite(f.root, 'full', { command: '', estimateSeconds: 1 }), /needs a command/);
    assert.throws(() => setSuite(f.root, 'full', { command: 'x', estimateSeconds: 1.5 }), /whole number/);
  } finally { f.done(); }
});

test('discoverHookCommands reads a lefthook.yml pre-push command and the other hook sources', async () => {
  const { discoverHookCommands, suiteOfCommand } = await import('../../lib/repo-hooks.mjs');
  const f = fixture();
  try {
    writeFileSync(path.join(f.root, 'lefthook.yml'), [
      'pre-push:',
      '  parallel: true',
      '  commands:',
      '    coverage:',
      '      run: npm run coverage -- --ci',
      '    off:',
      '      skip: true',
      '      run: npm run never',
      '  jobs:',
      '    - group:',
      '        jobs:',
      '          - run: npm run e2e',
      'pre-commit:',
      '  commands:',
      '    fmt:',
      '      run: npx prettier --check {staged_files}',
      '',
    ].join('\n'));
    mkdirSync(path.join(f.root, '.husky'));
    writeFileSync(path.join(f.root, '.husky', 'pre-push'), '#!/usr/bin/env sh\n. "$(dirname -- "$0")/_/husky.sh"\n\nnpm run lint \\\n  --max-warnings 0\n');
    writeFileSync(path.join(f.root, '.pre-commit-config.yaml'), 'repos:\n  - repo: local\n    hooks:\n      - id: tests\n        entry: pytest -q\n        language: system\n        stages: [pre-push]\n      - id: black\n');
    mkdirSync(path.join(f.root, '.git', 'hooks'), { recursive: true });
    writeFileSync(path.join(f.root, '.git', 'hooks', 'pre-push'), '#!/bin/sh\nset -e\n./gradlew check\nexit 0\n');
    writeFileSync(path.join(f.root, '.git', 'hooks', 'pre-commit'), '#!/bin/sh\n# lefthook writes this file\nlefthook run pre-commit\n');
    assert.deepEqual(discoverHookCommands(f.root), [
      { hook: 'pre-push', command: 'npm run coverage -- --ci', source: 'lefthook.yml' },
      { hook: 'pre-push', command: 'npm run e2e', source: 'lefthook.yml' },
      { hook: 'pre-commit', command: 'npx prettier --check {staged_files}', source: 'lefthook.yml' },
      { hook: 'pre-push', command: 'npm run lint --max-warnings 0', source: '.husky/pre-push' },
      { hook: 'pre-push', command: 'pre-commit run --hook-stage pre-push --all-files tests', source: '.pre-commit-config.yaml' },
      { hook: 'pre-commit', command: 'pre-commit run --hook-stage pre-commit --all-files black', source: '.pre-commit-config.yaml' },
      { hook: 'pre-push', command: './gradlew check', source: '.git/hooks/pre-push' },
    ]);
    const profile = { fast: { command: 'npm test' }, heavy: { command: 'npm run e2e && npm run  coverage -- --ci' } };
    assert.equal(suiteOfCommand(profile, 'npm run coverage -- --ci'), 'heavy');
    assert.equal(suiteOfCommand(profile, 'npm test'), 'fast');
    assert.equal(suiteOfCommand(profile, './gradlew check'), null);
    const empty = fixture();
    try { assert.deepEqual(discoverHookCommands(empty.root), []); } finally { empty.done(); }
  } finally { f.done(); }
});

test('wf.mjs profile hooks and doctor: a pre-push command in no suite warns; in a suite it does not', () => {
  const f = fixture({ testProfile: { fast: { command: 'npm test', estimateSeconds: 30 } } });
  const cli = (...a) => spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), ...a], { encoding: 'utf8' });
  try {
    assert.equal(cli('doctor', f.root).stdout.trim(), 'ok: every pre-push command is in a suite');
    assert.equal(cli('profile', 'hooks', f.root).stdout.trim(), 'no push or commit hook');
    writeFileSync(path.join(f.root, 'lefthook.yml'), 'pre-push:\n  commands:\n    unit:\n      run: npm test\n    cov:\n      run: npm run coverage\n');
    assert.equal(cli('profile', 'hooks', f.root).stdout.trim(), 'pre-push: `npm test` (lefthook.yml) — in fast\npre-push: `npm run coverage` (lefthook.yml) — in no suite');
    const doc = cli('doctor', f.root);
    assert.equal(doc.status, 0);
    assert.equal(doc.stdout.trim(), 'warn: the pre-push command `npm run coverage` of lefthook.yml is in no suite of the test profile; add it to the heavy suite with profile set');
    cli('profile', 'set', f.root, 'heavy', '--command', 'npm run coverage', '--estimate', '10800');
    assert.deepEqual(JSON.parse(cli('doctor', f.root, '--json').stdout), { ok: true, warnings: [] });
  } finally { f.done(); }
});

test('wf.mjs profile: show, record and timebox', () => {
  const f = fixture({ testProfile: { fast: { command: 'npm test', estimateSeconds: 30 }, affected: { command: 'npm test -- {files}', estimateSeconds: 300 } } });
  const cli = (...a) => spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'profile', ...a], { encoding: 'utf8' });
  try {
    assert.equal(cli('show', f.root).stdout, 'fast: `npm test` (30s estimated)\naffected: `npm test -- {files}` (300s estimated)\n');
    assert.equal(cli('record', f.root, 'affected', '100').stdout.trim(), 'affected: 100s measured');
    assert.equal(cli('set', f.root, 'heavy', '--command', 'npm run e2e', '--estimate', '1200').stdout.trim(), 'heavy: `npm run e2e` (1200s estimated)');
    assert.equal(cli('timebox', f.root, 'implement').stdout.trim(), 'implement: 10 minutes (fast, affected)');
    assert.equal(cli('timebox', f.root, 'plan').stdout.trim(), 'plan: 10 minutes (no suite time; the floor)');
    assert.deepEqual(JSON.parse(cli('timebox', f.root, 'verify', '--work', '600', '--json').stdout).seconds, 990);
    const empty = fixture();
    try { assert.equal(cli('show', empty.root).stdout.trim(), 'no test profile'); } finally { empty.done(); }
  } finally { f.done(); }
});

test('the check budget: presets, the longest check of a stage, long runs, and the CLI', async () => {
  const { setBudget, checkLimit, overLongBudget, budgetLine } = await import('../../lib/test-profile.mjs');
  const f = fixture({ testProfile: { fast: { command: 'npm test', estimateSeconds: 60 } } });
  try {
    const p0 = readProfile(f.root);
    assert.deepEqual(checkLimit(p0, 'implement'), { seconds: TIME_BOX_FLOOR_SECONDS, from: 'time box' }, 'no budget: the time box');
    assert.equal(budgetLine(p0), null);
    writeFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), JSON.stringify({ testProfile: { fast: { command: 'npm test', estimateSeconds: 60 }, budget: { machines: ['desk-1'] } } }));
    const b = setBudget(f.root, { preset: 'fast-loop' });
    assert.equal(b.slice, 120);
    assert.equal(b.long, 3600);
    assert.equal('machines' in b, false, 'an old machines list goes: hosts are resources of the project');
    const p = readProfile(f.root);
    assert.equal(p.fast.command, 'npm test', 'the suites stay');
    assert.deepEqual(checkLimit(p, 'implement'), { seconds: 120, from: 'budget' });
    assert.deepEqual(checkLimit(p, 'verify'), { seconds: 120, from: 'budget' });
    assert.equal(checkLimit(p, 'review').from, 'time box', 'the review runs the packet suites');
    assert.equal('setAt' in b, false, 'no write time');
    assert.equal(overLongBudget(p, 4000), true);
    assert.equal(overLongBudget(p, 3000), false);
    assert.match(budgetLine(p), /^budget \(fast-loop\): slice checks up to 120s; one long run up to 3600s$/);
    setBudget(f.root, { long: 'none' });
    assert.equal(overLongBudget(readProfile(f.root), 99999), false, 'no limit');
    assert.equal(readBudget(readProfile(f.root)).preset, undefined, 'a long value off the preset drops the label');
    assert.throws(() => setBudget(f.root, { preset: 'fast' }), /preset must be one of/);
    assert.throws(() => setBudget(f.root, { slice: 1.5 }), /whole number/);
    const show = spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'profile', 'show', f.root], { encoding: 'utf8' });
    assert.match(show.stdout, /^budget: slice checks up to 120s; one long run up to no limit/m);
    const set = spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'profile', 'budget', f.root, '--preset', 'balanced', '--json'], { encoding: 'utf8' });
    assert.equal(set.status, 0, set.stderr);
    assert.equal(JSON.parse(set.stdout).slice, 600);
  } finally { f.done(); }
});

test('profile run warns when a run is over the long-run budget', () => {
  // The estimate fits the budget, so the run starts; it then takes longer than the budget.
  const f = fixture({ testProfile: { heavy: { command: 'node -e "setTimeout(()=>{},1200)"', estimateSeconds: 0 }, budget: { slice: 0, long: 0 } } });
  try {
    const r = spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'profile', 'run', f.root, 'heavy', '--json'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /^WARNING: the heavy suite took [\d.]+s, over the long-run budget of 0s/m);
  } finally { f.done(); }
});

test('profile run keeps the suite output in a log file and prints only the end of a failed log', () => {
  const noisy = (code) => `node -e "for (let i = 0; i < 200; i++) console.log('line ' + i); process.exit(${code})"`;
  const f = fixture({ testProfile: { fast: { command: noisy(0), estimateSeconds: 1 }, full: { command: noisy(3), estimateSeconds: 1 } } });
  try {
    const run = (suite, ...more) => spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'profile', 'run', f.root, suite, ...more], { encoding: 'utf8' });
    const pass = run('fast');
    assert.equal(pass.status, 0, pass.stderr);
    assert.doesNotMatch(pass.stdout, /line 0/, 'a passing suite prints none of its output');
    const log = /^log: (.+)$/m.exec(pass.stdout)?.[1];
    assert.ok(log && log.startsWith(path.join(f.root, '.ai', 'run', 'logs')), pass.stdout);
    assert.match(readFileSync(log, 'utf8'), /line 0\r?\n[^]*line 199/, 'the log holds the whole output');
    assert.match(readFileSync(path.join(f.root, '.ai', 'run', '.gitignore'), 'utf8'), /^\*$/m, 'git ignores the logs');

    const fail = run('full', '--json');
    assert.equal(fail.status, 1);
    const j = JSON.parse(fail.stdout);
    assert.equal(j.exit, 3);
    assert.equal(j.tail.split(/\r?\n/).length, 40);
    assert.match(j.tail, /line 199$/);
    assert.doesNotMatch(j.tail, /line 159\b/);

    for (let i = 0; i < 6; i++) run('fast');
    assert.equal(readdirSync(path.join(f.root, '.ai', 'run', 'logs')).filter((n) => n.startsWith('fast-')).length, 5, 'the newest five logs of a suite stay');
  } finally { f.done(); }
});

test('setBudget keeps the preset label only while slice and long match the preset', () => {
  const f = fixture({});
  try {
    const preset = BUDGET_PRESETS['fast-loop'];
    setBudget(f.root, { preset: 'fast-loop' });
    assert.equal(setBudget(f.root, { slice: preset.slice }).preset, 'fast-loop', 'the same slice keeps the label');
    const b = setBudget(f.root, { slice: preset.slice + 180 });
    assert.equal(b.preset, undefined, 'another slice drops the label');
    assert.equal(b.slice, preset.slice + 180);
    assert.equal(b.long, preset.long);
    assert.equal(readBudget(readProfile(f.root)).preset, undefined, 'the file has no label');
  } finally { f.done(); }
});

test('four sessions that record suite times at once all land, and a config with a byte order mark reads', async () => {
  const { spawn } = await import('node:child_process');
  const { pathToFileURL } = await import('node:url');
  const f = fixture({ other: 1, testProfile: Object.fromEntries(['fast', 'affected', 'full', 'heavy'].map((s) => [s, { command: 'x', estimateSeconds: 1 }])) });
  try {
    const file = path.join(f.root, '.ai', 'sdlc-config.json');
    writeFileSync(file, `﻿${readFileSync(file, 'utf8')}`);
    assert.equal(readProfile(f.root).fast.command, 'x', 'the mark is no parse error');
    const lib = pathToFileURL(path.join(pluginRoot, 'lib', 'test-profile.mjs')).href;
    const code = (s) => `const P = await import(${JSON.stringify(lib)}); for (let i = 1; i <= 15; i++) P.recordRun(${JSON.stringify(f.root)}, '${s}', i);`;
    const codes = await Promise.all(['fast', 'affected', 'full', 'heavy'].map((s) => new Promise((res) => spawn(process.execPath, ['--input-type=module', '-e', code(s)], { stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', res))));
    assert.deepEqual(codes, [0, 0, 0, 0]);
    const p = readProfile(f.root);
    assert.deepEqual(['fast', 'affected', 'full', 'heavy'].map((s) => p[s].measuredSeconds), [15, 15, 15, 15]);
    assert.equal(JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')).other, 1);
  } finally { f.done(); }
});

test('profile run passes when the suite passed, even if its time cannot be recorded', () => {
  const f = fixture({ testProfile: { fast: { command: 'node -e ""', estimateSeconds: 1 } } });
  try {
    // A config that cannot be written: the record of the time fails.
    const file = path.join(f.root, '.ai', 'sdlc-config.json');
    const locked = process.platform === 'win32' ? file : path.dirname(file);
    chmodSync(locked, process.platform === 'win32' ? 0o444 : 0o555);
    let r;
    try {
      r = spawnSync(process.execPath, [path.join(pluginRoot, 'scripts', 'wf.mjs'), 'profile', 'run', f.root, 'fast', '--json'], { encoding: 'utf8' });
    } finally { chmodSync(locked, process.platform === 'win32' ? 0o644 : 0o755); }
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stderr, /the time of the fast suite was not recorded/);
  } finally { f.done(); }
});

test('a config with the commit of the last passing run is valid against the config schema', async () => {
  const { validateConfig } = await import('../../lib/config.mjs');
  const f = fixture({ testProfile: { fast: { command: 'npm test', estimateSeconds: 5 } } });
  try {
    recordRun(f.root, 'fast', 12, { passedAt: 'abc1234' });
    const config = JSON.parse(readFileSync(path.join(f.root, '.ai', 'sdlc-config.json'), 'utf8'));
    const r = await validateConfig(config);
    assert.equal(r.valid, true, JSON.stringify(r.errors));
  } finally { f.done(); }
});

test('a suite with --env runs its command after its variables are exported, in the shell of the suite', async () => {
  const { parseSuiteEnv, setSuite, suiteCommand } = await import('../../lib/test-profile.mjs');
  const { shellOf } = await import('../../lib/agent-shell.mjs');
  assert.deepEqual(parseSuiteEnv('PATH=$HOME/.bun/bin:$PATH; GREETING=a "b" c'), { PATH: '$HOME/.bun/bin:$PATH', GREETING: 'a "b" c' });
  assert.throws(() => parseSuiteEnv('no-equals'), /NAME=value/);
  assert.throws(() => parseSuiteEnv('1BAD=x'), /not the name of a variable/);
  assert.equal(suiteCommand({ command: 'npm test' }), 'npm test', 'no variables: the command as it is');
  const f = fixture();
  try {
    let s = setSuite(f.root, 'fast', { command: 'echo "[$GREETING]"', estimateSeconds: 5, env: 'GREETING=a "b" $HOME' });
    assert.deepEqual(Object.keys(s.env), ['GREETING']);
    const sh = shellOf(suiteCommand(readProfile(f.root).fast));
    const r = spawnSync(sh.file, sh.args, { env: sh.env, shell: sh.shell, encoding: 'utf8' });
    assert.match(r.stdout, /\[a "b" \S+\]/, r.stderr);
    assert.doesNotMatch(r.stdout, /\$HOME/, 'a variable in a value expands');
    s = setSuite(f.root, 'fast', { command: 'npm test', estimateSeconds: 5 });
    assert.deepEqual(Object.keys(s.env), ['GREETING'], 'a set with no --env keeps the variables');
    assert.equal(setSuite(f.root, 'fast', { command: 'npm test', estimateSeconds: 5, env: '' }).env, undefined, 'an empty --env clears them');
  } finally { f.done(); }
});
