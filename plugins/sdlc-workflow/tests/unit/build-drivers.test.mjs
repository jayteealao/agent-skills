// The driver scripts that the hosts run are built from modules (scripts/build-drivers.mjs): the
// committed script is the build, and the build refuses an import or a statement that would not be pure.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { DRIVER_BUILDS, PLUGIN_ROOT, buildDriver, buildDrivers } from '../../scripts/build-drivers.mjs';

test('the committed yolo.js is the build of its modules', () => {
  const spec = DRIVER_BUILDS.find((s) => s.name === 'yolo');
  const { text, errors } = buildDriver(spec);
  assert.deepEqual(errors, []);
  assert.equal(readFileSync(join(PLUGIN_ROOT, spec.out), 'utf8').replace(/\r\n/g, '\n'), text);
  assert.match(text, /^export const meta = \{/);
  assert.doesNotMatch(text, /^import\s/m);
  for (const part of spec.parts.slice(1)) assert.ok(text.includes(`// --- module: ${part.replace(/\.m?js$/, '')} ---\n`), part);
  assert.deepEqual(buildDrivers({ write: false }).changed, []);
});

function fixture(files) {
  const root = mkdtempSync(join(tmpdir(), 'build-drivers-'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  }
  return root;
}
const SPEC = { name: 'd', dir: 'skills/wf/workflows/d', out: 'skills/wf/workflows/d.js', parts: ['meta.mjs', 'run.js', 'a.mjs', 'main.js'] };
const META = 'export const meta = { name: "d" }\n';

test('a lib module that a driver module imports is inlined once, before the modules, with no export keyword', () => {
  const root = fixture({
    'lib/pure.mjs': "import { two } from './two.mjs';\nexport const one = () => two() - 1;\n",
    'lib/two.mjs': 'export function two() { return 2 }\n',
    'skills/wf/workflows/d/meta.mjs': META,
    'skills/wf/workflows/d/run.js': 'const N = args.n\n',
    'skills/wf/workflows/d/a.mjs': "import { one } from '../../../../lib/pure.mjs';\nimport { two } from '../../../../lib/two.mjs';\nexport function a() { return one() + two() + N }\n",
    'skills/wf/workflows/d/main.js': 'return a()\n',
  });
  try {
    const { text, errors } = buildDriver(SPEC, root);
    assert.deepEqual(errors, []);
    assert.equal(text.match(/\/\/ --- module: lib\/two\.mjs ---/g).length, 1);
    assert.ok(text.indexOf('module: lib/two.mjs') < text.indexOf('module: lib/pure.mjs'), 'a module comes before the modules that import it');
    assert.ok(text.indexOf('module: lib/pure.mjs') < text.indexOf('module: a ---'));
    assert.doesNotMatch(text, /^export (function|const one)/m);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the joined script runs: the free names of a module are the run state of a fragment', async () => {
  const root = fixture({
    'lib/two.mjs': 'export function two() { return 2 }\n',
    'skills/wf/workflows/d/meta.mjs': META,
    'skills/wf/workflows/d/run.js': 'const N = args.n\n',
    'skills/wf/workflows/d/a.mjs': "import { two } from '../../../../lib/two.mjs';\nexport function a() { return two() + N }\n",
    'skills/wf/workflows/d/main.js': 'return a()\n',
  });
  try {
    const { text } = buildDriver(SPEC, root);
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    assert.equal(await new AsyncFunction('args', text.replace('export const meta', 'const meta'))({ n: 10 }), 12);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the build refuses an impure import, a statement at load and a name declared twice', () => {
  const root = fixture({
    'lib/impure.mjs': "import { readFileSync } from 'node:fs';\nexport const x = 1;\n",
    'lib/loud.mjs': 'export const y = 1;\nconsole.log(y);\n',
    'skills/wf/workflows/d/meta.mjs': META,
    'skills/wf/workflows/d/run.js': "import { a } from './a.mjs';\nconst N = 1\n",
    'skills/wf/workflows/d/a.mjs': "import { readFileSync } from 'node:fs';\nimport { y } from '../../../../lib/loud.mjs';\nimport { x } from '../../../../lib/impure.mjs';\nexport function a() { return x + y }\nlog('loaded')\nexport const N = 2\n",
    'skills/wf/workflows/d/main.js': 'return a()\n',
  });
  try {
    const { errors } = buildDriver(SPEC, root);
    const has = (re) => assert.ok(errors.some((e) => re.test(e)), `${re}\n${errors.join('\n')}`);
    has(/d\/a\.mjs:1 imports node:fs/);
    has(/lib\/impure\.mjs:1 imports node:fs/);
    has(/lib\/loud\.mjs:2 runs a statement at load/);
    has(/d\/a\.mjs:5 runs a statement at load/);
    has(/d\/run\.js:1 imports a module of the driver: a fragment/);
    has(/^N is declared in .*run\.js and in .*a\.mjs/);
    assert.deepEqual(buildDrivers({ root, write: false, specs: [SPEC] }).changed, []);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
