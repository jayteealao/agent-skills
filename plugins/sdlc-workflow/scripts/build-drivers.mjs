#!/usr/bin/env node
// scripts/build-drivers.mjs — joins the modules of a driver into the one Workflow script that the
// hosts run. skills/wf/workflows/yolo.js is built from skills/wf/workflows/yolo/ and the pure lib
// modules that those modules import. The Workflow runtime loads one script and gives it no import,
// so the joined file:
//   - starts with `export const meta`, a pure literal;
//   - leaves the Workflow globals (agent, parallel, phase, pipeline, log, args) free;
//   - keeps the top-level return of the run;
//   - has a `// --- module: <name> ---` banner before each module, and no import statement.
//
// Two kinds of module:
//   - `.mjs`: a real ES module of declarations only (functions and constants). Tests import it. It
//     may import other modules of the driver and pure lib modules; the import lines go, and so does
//     each `export` keyword. A name it does not import (the run state, the Workflow globals, the
//     functions of the stage modules) is a free name that the joined script defines.
//   - `.js`: a fragment of the run that reads `args` at load (the run state) or runs the walk. It is
//     never imported, and it imports only pure lib modules.
// A lib module that a driver module imports is inlined once, before the driver modules. It must be
// pure: no `node:` import, no import of an impure module, and nothing but declarations at the top.
//
//   node scripts/build-drivers.mjs           write every driver
//   node scripts/build-drivers.mjs --check   write nothing; exit 1 when a driver differs from its build
import { isMainModule } from '../lib/proc.mjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Each driver: its folder of modules, the script it builds, and the modules in the order of the script. */
export const DRIVER_BUILDS = Object.freeze([
  {
    name: 'yolo',
    dir: 'skills/wf/workflows/yolo',
    out: 'skills/wf/workflows/yolo.js',
    parts: [
      'meta.mjs', 'args.js', 'calls.js', 'watch.js', 'rules.js', 'state.js',
      'schemas.mjs', 'gates.mjs', 'digest.mjs', 'roster.mjs', 'questions.mjs', 'prompts.mjs',
      'stages.mjs', 'verify.mjs', 'review.mjs', 'update-deps.mjs', 'chain.mjs', 'issues.mjs',
      'merge.mjs', 'fanout.mjs', 'ship.mjs', 'run-end.mjs', 'main.js',
    ],
  },
]);

const BUILT_NOTE = (spec) => `// Built from ${spec.dir}/ by \`npm run generate\` (scripts/build-drivers.mjs): edit the modules, not this file.`;
const toPosix = (p) => p.replace(/\\/g, '/');
const lf = (t) => t.replace(/\r\n/g, '\n');

// `import { a, b } from '…'` at the top level, on one line or several.
const IMPORT_RE = /^import\s+(?:\{([^}]*)\}\s+from\s+)?(['"])([^'"]+)\2;?[ \t]*\n/gm;
// A line at column 0 that starts a statement other than a declaration.
const DECL_START = /^(export\s+)?(async\s+function|function|const|let|class)\b/;
// A comment, an indented line, a closing bracket, or the continuation of a string or an expression.
const NEUTRAL_START = /^(\/\/|\/\*|\*|\s|\}|\)|\]|[`'"+.?:]|$|import\s)/;

/** The imports of a module: [{ names, from, line }]. */
export function importsOf(text) {
  const out = [];
  for (const m of text.matchAll(IMPORT_RE)) {
    const names = (m[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
    out.push({ names, from: m[3], line: text.slice(0, m.index).split('\n').length, raw: m[0] });
  }
  return out;
}

/** The top-level names that a module declares (function, const, let, class, and destructured consts). */
export function declaredNames(text) {
  const out = [];
  for (const m of text.matchAll(/^(?:export\s+)?(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)/gm)) out.push(m[1]);
  for (const m of text.matchAll(/^(?:export\s+)?(?:const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) out.push(m[1]);
  for (const m of text.matchAll(/^(?:export\s+)?(?:const|let|var)\s+\{([^}]*)\}\s*=/gm)) {
    for (const n of m[1].split(',')) {
      const name = n.split(':').pop().split('=')[0].trim();
      if (name) out.push(name);
    }
  }
  return out;
}

/** The lines of a module that start a top-level statement other than a declaration (empty: declarations only). */
export function statementLines(text) {
  const out = [];
  lf(text).split('\n').forEach((l, i) => {
    if (!NEUTRAL_START.test(l) && !DECL_START.test(l)) out.push(i + 1);
  });
  return out;
}

/** The text of a module as it goes into the script: no import line, no `export` keyword (but on meta). */
export function stripModule(text, { keepMeta = false } = {}) {
  let t = lf(text).replace(IMPORT_RE, '');
  t = t.replace(/^export\s+(?=(?:async\s+function|function|const|let|class)\b)/gm, (m, at, all) => (keepMeta && /^export\s+const meta\b/.test(all.slice(at)) ? m : ''));
  return t.replace(/^\n+/, '').replace(/\n+$/, '');
}

/**
 * Build one driver. Returns { text, errors }: the joined script, and each reason it cannot be
 * built (an impure import, a statement in a module, a name declared twice, a parse error).
 */
export function buildDriver(spec, root = PLUGIN_ROOT) {
  const errors = [];
  const dir = join(root, spec.dir);
  const read = (abs) => lf(readFileSync(abs, 'utf8'));
  const rel = (abs) => toPosix(relative(root, abs));

  // The lib modules that the driver modules import, each once, a module before the modules that import it.
  const libs = [];
  const seenLib = new Set();
  const visitLib = (abs, by) => {
    if (seenLib.has(abs)) return;
    seenLib.add(abs);
    if (!existsSync(abs)) { errors.push(`${by} imports ${rel(abs)}, which does not exist`); return; }
    const text = read(abs);
    for (const imp of importsOf(text)) {
      if (!imp.from.startsWith('.')) { errors.push(`${rel(abs)}:${imp.line} imports ${imp.from}: a lib module that a driver inlines is pure, with no import of node or of a package`); continue; }
      visitLib(resolve(dirname(abs), imp.from), rel(abs));
    }
    const stmts = statementLines(text);
    if (stmts.length) errors.push(`${rel(abs)}:${stmts[0]} runs a statement at load: a lib module that a driver inlines holds declarations only`);
    if (/^export\s*\{/m.test(text) || /^export\s+default\b/m.test(text)) errors.push(`${rel(abs)} re-exports or has a default export: a lib module that a driver inlines declares each of its exports`);
    libs.push({ abs, name: rel(abs), text });
  };

  const parts = [];
  for (const file of spec.parts) {
    const abs = join(dir, file);
    if (!existsSync(abs)) { errors.push(`${spec.dir}/${file} is missing`); continue; }
    const text = read(abs);
    const isModule = file.endsWith('.mjs');
    for (const imp of importsOf(text)) {
      if (!imp.from.startsWith('.')) { errors.push(`${spec.dir}/${file}:${imp.line} imports ${imp.from}: a driver module imports only its own modules and pure lib modules`); continue; }
      const target = resolve(dirname(abs), imp.from);
      if (toPosix(dirname(target)) === toPosix(dir)) {
        if (!isModule) { errors.push(`${spec.dir}/${file}:${imp.line} imports a module of the driver: a fragment (.js) of the run imports only pure lib modules`); continue; }
        const other = toPosix(relative(dir, target));
        if (!spec.parts.includes(other)) errors.push(`${spec.dir}/${file}:${imp.line} imports ${imp.from}, which is not a module of the driver`);
        else if (!other.endsWith('.mjs')) errors.push(`${spec.dir}/${file}:${imp.line} imports the fragment ${other}`);
        else {
          const names = new Set(declaredNames(read(target)));
          for (const n of imp.names) if (!names.has(n.split(/\s+as\s+/)[0])) errors.push(`${spec.dir}/${file}:${imp.line} imports ${n}, which ${other} does not declare`);
        }
      } else visitLib(target, `${spec.dir}/${file}`);
      for (const n of imp.names) if (/\s+as\s+/.test(n)) errors.push(`${spec.dir}/${file}:${imp.line} renames ${n}: the joined script has one name for each binding`);
    }
    if (isModule && file !== spec.parts[0]) {
      const stmts = statementLines(text);
      if (stmts.length) errors.push(`${spec.dir}/${file}:${stmts[0]} runs a statement at load: a module (.mjs) holds declarations only; the run goes in a fragment (.js)`);
    }
    parts.push({ file, text });
  }
  if (spec.parts[0] !== 'meta.mjs' || !/^export const meta = \{/.test(parts[0]?.text ?? '')) errors.push(`${spec.dir}/meta.mjs must come first and start with export const meta = {`);

  // One name for each binding of the joined script.
  const owner = new Map();
  for (const m of [...libs.map((l) => ({ name: l.name, text: l.text })), ...parts.map((p) => ({ name: `${spec.dir}/${p.file}`, text: p.text }))]) {
    for (const n of declaredNames(m.text)) {
      if (owner.has(n) && owner.get(n) !== m.name) errors.push(`${n} is declared in ${owner.get(n)} and in ${m.name}`);
      else owner.set(n, m.name);
    }
  }

  const blocks = [];
  parts.forEach((p, i) => {
    if (i === 0) {
      blocks.push(stripModule(p.text, { keepMeta: true }), BUILT_NOTE(spec));
      for (const l of libs) blocks.push(`// --- module: ${l.name} ---`, stripModule(l.text));
      return;
    }
    blocks.push(`// --- module: ${p.file.replace(/\.m?js$/, '')} ---`, stripModule(p.text));
  });
  const text = `${blocks.join('\n')}\n`;

  if (/^import\s/m.test(text)) errors.push(`${spec.out} would hold an import statement`);
  try {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    // eslint-disable-next-line no-new
    new AsyncFunction('args', 'agent', 'log', 'phase', 'parallel', 'pipeline', text.replace(/^export const meta\b/m, 'const meta'));
  } catch (e) {
    errors.push(`${spec.out} does not parse as one Workflow script: ${e.message}`);
  }
  return { text, errors };
}

/** Build every driver. Returns { changed, errors }; writes each changed script unless `write` is false. */
export function buildDrivers({ root = PLUGIN_ROOT, write = true, specs = DRIVER_BUILDS } = {}) {
  const changed = [];
  const errors = [];
  for (const spec of specs) {
    const { text, errors: own } = buildDriver(spec, root);
    if (own.length) { errors.push(...own); continue; }
    const out = join(root, spec.out);
    const before = existsSync(out) ? lf(readFileSync(out, 'utf8')) : null;
    if (before === text) continue;
    changed.push(spec.out);
    if (write) writeFileSync(out, text);
  }
  return { changed, errors };
}

if (isMainModule(import.meta.url)) {
  const check = process.argv.includes('--check');
  const { changed, errors } = buildDrivers({ write: !check });
  for (const e of errors) console.error(`[build-drivers] ${e}`);
  if (errors.length) process.exit(1);
  if (check && changed.length) {
    for (const f of changed) console.error(`[build-drivers] out of date: ${f}`);
    console.error('[build-drivers] run npm run generate');
    process.exit(1);
  }
  console.log(check ? '[build-drivers] OK — every driver matches its modules' : `[build-drivers] wrote ${changed.length} driver(s)${changed.length ? `: ${changed.join(', ')}` : ''}`);
}
