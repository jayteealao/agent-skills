// The ship-plan templates: the kinds that `ship-plan init --from-template` accepts are the files
// of ship-plan-templates/, and the store templates carry the fields of a store release.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PLAN = path.join(PLUGIN_ROOT, 'skills', 'wf', 'reference', 'ship-plan');
const TEMPLATES = path.join(PLAN, 'ship-plan-templates');
const read = (p) => readFileSync(p, 'utf8');

test('the kinds of init Step 0 are the template files, each with its own template-kind', () => {
  const step0 = /validate `<kind>` ∈ \{([^}]+)\}/.exec(read(path.join(PLAN, 'init.md')));
  assert.ok(step0, 'init.md Step 0 lists the kinds');
  const kinds = [...step0[1].matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1]).sort();
  const files = readdirSync(TEMPLATES).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, '')).sort();
  assert.deepEqual(kinds, files);
  for (const f of files) assert.match(read(path.join(TEMPLATES, `${f}.md`)), new RegExp(`^---\\ntemplate-kind: ${f}\\n---`), f);
});

for (const kind of ['android-play', 'ios-appstore', 'desktop-signed']) {
  test(`the ${kind} template covers signing, the tracks, the review wait, the rollout, the halt and the notes`, () => {
    const text = read(path.join(TEMPLATES, `${kind}.md`));
    for (const field of ['required-secrets:', 'publish-cmd:', 'rollout-strategy: staged', 'rollout-stages:', 'rollback-mechanism:', 'irreversible-steps:', 'recovery-playbooks:',
      'id: mobile-app-store', 'tracks:', 'review-wait-days:', 'rollout-percentages:', 'halt-cmd:', 'release-notes-path:']) {
      assert.ok(text.includes(field), `${kind}: ${field}`);
    }
  });
}

test('an Android stack proposes the Play template, an iOS one the App Store, a desktop app the signed one', () => {
  const init = read(path.join(PLAN, 'init.md'));
  assert.match(init, /`android-play` for an Android app \(`com\.android\.application`/);
  assert.match(init, /`ios-appstore` for an iOS app/);
  assert.match(init, /`desktop-signed` for a desktop app/);
  const discovery = read(path.join(PLAN, 'init', '_discovery.md'));
  assert.match(discovery, /com\.android\.application[^\n]*suggests `mobile-app-store` and its template/);
  assert.match(read(path.join(PLAN, '_readiness-gate.md')), /an Android app→`android-play`/);
});
