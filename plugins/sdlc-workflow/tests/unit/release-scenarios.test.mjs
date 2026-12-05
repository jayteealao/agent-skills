// The --scenarios flag of the release: an optional step of preflight that runs the scenario
// replay on each host CLI on PATH. Without the flag nothing of it runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';

import { SCENARIO_HOSTS, flagOptions, runScenarios } from '../../scripts/release.mjs';

test('--scenarios turns the step on; the other flags keep their meaning', () => {
  assert.equal(flagOptions([]).scenarios, undefined);
  assert.equal(flagOptions(['--no-ci', '--no-smoke']).scenarios, undefined);
  const o = flagOptions(['--scenarios', '--no-smoke']);
  assert.equal(o.scenarios, runScenarios);
  assert.equal(typeof o.smoke, 'function');
});

test('runScenarios runs the runner on each host on PATH, with this tree as the plugin', () => {
  const calls = [];
  const ctx = { root: '/plug', run: (cmd, args) => { calls.push([cmd, args]); return { status: args.includes('codex') ? 1 : 0, stdout: 'table\nFAIL: lines rose from 4 to 5\n', stderr: '' }; } };
  const results = runScenarios(ctx, { has: (h) => h !== 'nothing' });
  assert.deepEqual(results.map((r) => [r.host, r.ok]), [['claude', true], ['codex', false]]);
  assert.match(results[1].tail, /lines rose/);
  assert.deepEqual(SCENARIO_HOSTS, ['claude', 'codex']);
  const [cmd, args] = calls[0];
  assert.equal(cmd, process.execPath);
  assert.equal(args[0], path.join('/plug', 'tests', 'evals', 'scenarios', 'run.mjs'));
  assert.deepEqual(args.slice(1), ['--host', 'claude', '--yes', '--plugin-dir', '/plug']);
  const skipped = runScenarios(ctx, { has: () => false });
  assert.deepEqual(skipped.map((r) => r.skipped), [true, true]);
});
