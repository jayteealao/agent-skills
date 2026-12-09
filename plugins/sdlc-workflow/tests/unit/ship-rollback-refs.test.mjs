// tests/unit/ship-rollback-refs.test.mjs — the rollback references never
// remove the release the person rolls back to, and an aborted rollback stamps
// nothing.
//
//   ship-plan build — the generated rollback workflow runs the plan's
//     rollback-cmd with two named versions and never deletes a release.
//   npm-public template — its seed matches its own notes: deprecate, move the
//     dist-tag back, withdraw the GitHub release.
//   ship rollback — Steps 4.2–4.3 and the comms run only on status: complete.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ref = (...p) => readFileSync(path.join(pluginRoot, 'skills', 'wf', 'reference', ...p), 'utf8');

test('no ship-plan reference generates a release delete', () => {
  const dirs = [['ship-plan', 'build'], ['ship-plan', 'ship-plan-templates']];
  for (const d of dirs) {
    for (const f of readdirSync(path.join(pluginRoot, 'skills', 'wf', 'reference', ...d))) {
      if (!f.endsWith('.md') || f === '_audits.md') continue; // the audit names it as non-compliant
      assert.doesNotMatch(ref(...d, f), /gh release delete/, `${d.join('/')}/${f} deletes a release`);
    }
  }
});

test('the generated rollback workflow names both versions and runs rollback-cmd', () => {
  const s = ref('ship-plan', 'build', 'post-publish.md');
  const step6 = s.slice(s.indexOf('# Step 6'), s.indexOf('# Step 7'));
  assert.match(step6, /^\s+bad-version:$/m);
  assert.match(step6, /^\s+target-version:$/m);
  assert.doesNotMatch(step6, /^\s+version:$/m, 'one version input for both releases');
  assert.match(step6, /run: <plan\.rollback-cmd/);
  assert.match(step6, /rollback-cmd` is empty, write no rollback workflow/);
  assert.match(step6, /open-items/);
});

test('the npm-public template seeds a rollback command its notes describe', () => {
  const s = ref('ship-plan', 'ship-plan-templates', 'npm-public.md');
  assert.match(s, /npm dist-tag add "\$PKG@\$TARGET_VERSION" latest/);
  assert.match(s, /npm deprecate "\$PKG@\$BAD_VERSION"/);
  assert.doesNotMatch(s, /^rollback-cmd: ""$/m);
});

test('an aborted rollback stamps nothing', () => {
  const s = ref('ship', 'rollback.md');
  const nogo = s.slice(s.indexOf('On **No-Go**'), s.indexOf('# Step 3'));
  assert.match(nogo, /skip the stamps of Steps 4\.2–4\.3 and the comms of Step 5/);
  const step4 = s.slice(s.indexOf('# Step 4'), s.indexOf('# Step 5'));
  assert.match(step4, /Steps 4\.2 and 4\.3 run only when it is\s+`complete`/);
  assert.match(step4, /2\. \*\*Stamp the original run\*\* \(only on `status: complete`\)/);
  assert.match(step4, /3\. \*\*Update the `09-ship-runs\.md` index row\*\* \(only on `status: complete`\)/);
  const step5 = s.slice(s.indexOf('# Step 5'), s.indexOf('# Chat return'));
  assert.match(step5, /Only after a rollback with `status: complete`/);
});
