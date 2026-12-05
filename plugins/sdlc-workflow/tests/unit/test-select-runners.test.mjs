// lib/test-select.mjs: the command shape of the narrower set for vitest, jest, pytest and go, and
// the line of a runner that has no narrower set.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { NO_NARROWER, affectedTests, runnerOf } from '../../lib/test-select.mjs';

function repo(files) {
  const root = mkdtempSync(path.join(tmpdir(), 'sdlc-test-select-'));
  const git = (...a) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...a], { encoding: 'utf8' }).trim();
  git('init', '-q');
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    writeFileSync(path.join(root, rel), text);
  }
  git('add', '-A');
  git('commit', '-q', '-m', 'init');
  return { root, done: () => rmSync(root, { recursive: true, force: true }) };
}

test('runnerOf: names vitest, jest, pytest and go', () => {
  assert.equal(runnerOf('npx vitest run'), 'vitest');
  assert.equal(runnerOf('pnpm exec jest --ci'), 'jest');
  assert.equal(runnerOf('python -m pytest -q'), 'pytest');
  assert.equal(runnerOf('go test ./... -race'), 'go');
  assert.equal(runnerOf('npm test'), null);
});

test('affectedTests: vitest runs `vitest related <files> --run` with the launcher of the profile', () => {
  const sel = affectedTests('.', ['src/cart.ts', 'README.md'], { profile: { fast: { command: 'pnpm exec vitest run' } } });
  assert.equal(sel.runner, 'vitest');
  assert.equal(sel.command, 'pnpm exec vitest related src/cart.ts --run');
  assert.deepEqual(sel.scope, ['src/cart.ts']);
});

test('affectedTests: jest runs `jest --findRelatedTests <files>`', () => {
  const sel = affectedTests('.', ['src/a.js', 'src/b.tsx'], { profile: { fast: { command: 'npx jest --ci' } } });
  assert.equal(sel.runner, 'jest');
  assert.equal(sel.command, 'npx jest --findRelatedTests src/a.js src/b.tsx');
  assert.equal(affectedTests('.', ['src/a.js'], { profile: { fast: { command: 'jest' } } }).command, 'jest --findRelatedTests src/a.js', 'a bare jest stays bare');
});

test('affectedTests: pytest runs the test files that import a changed module, else the one named after it', () => {
  const r = repo({
    'app/cart.py': 'X = 1\n',
    'app/price.py': 'Y = 1\n',
    'app/tax.py': 'Z = 1\n',
    'tests/test_checkout.py': 'from app.cart import X\n',
    'tests/test_billing.py': 'from app import price\n',
    'tests/test_tax.py': 'def test_z():\n    pass\n',
    'tests/test_other.py': 'import os\n',
    'tests/conftest.py': '',
  });
  try {
    const p = { profile: { fast: { command: 'uv run pytest -q' } } };
    const one = affectedTests(r.root, ['app/cart.py', 'app/price.py'], p);
    assert.equal(one.runner, 'pytest');
    assert.equal(one.command, 'uv run pytest tests/test_billing.py tests/test_checkout.py');
    assert.equal(affectedTests(r.root, ['app/tax.py'], p).command, 'uv run pytest tests/test_tax.py', 'no importer: the test file named after the module');
    assert.equal(affectedTests(r.root, ['tests/conftest.py'], p).command, 'uv run pytest tests', 'a conftest.py runs its folder');
  } finally { r.done(); }
});

test('affectedTests: go tests the packages of the changed files, and every package on a go.mod change', () => {
  const p = { profile: { fast: { command: 'go test -race ./...' } } };
  const sel = affectedTests('.', ['internal/cart/cart.go', 'internal/cart/cart_test.go', 'cmd/app/main.go', 'pkg/x/testdata/in.json', 'main.go'], p);
  assert.equal(sel.runner, 'go');
  assert.equal(sel.command, 'go test -race . ./cmd/app ./internal/cart ./pkg/x');
  assert.equal(affectedTests('.', ['go.mod'], p).command, 'go test ./...');
});

test('affectedTests: a runner with no narrower set says so, and never that no test is affected', () => {
  const sel = affectedTests('.', ['src/a.rb'], { profile: { fast: { command: 'bundle exec rspec' } } });
  assert.equal(sel.command, null);
  assert.equal(sel.why, NO_NARROWER);
  assert.equal(sel.unknown, true);
  assert.doesNotMatch(sel.why, /no test to run/);
});
