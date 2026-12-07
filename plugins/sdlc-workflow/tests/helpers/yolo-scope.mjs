// The modules of the yolo driver (skills/wf/workflows/yolo/) for a test. Each module is an ES
// module of functions; a name that it does not import (the run state, the Workflow globals, a
// function of another module) is a free name that the built script defines once for all modules.
// A test gives those names as globals: scope() puts every function of the modules there, then the
// run state and the stubs of the test. Not a test.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { importsOf } from '../../scripts/build-drivers.mjs';

const DIR = join(import.meta.dirname, '..', '..', 'skills', 'wf', 'workflows', 'yolo');

const modules = {};
// The lib modules that the modules and the fragments import: the build inlines them into the same scope.
const libs = new Set();
for (const f of readdirSync(DIR).filter((n) => /\.m?js$/.test(n)).sort()) {
  for (const imp of importsOf(readFileSync(join(DIR, f), 'utf8'))) if (imp.from.includes('/lib/')) libs.add(resolve(DIR, imp.from));
  if (f.endsWith('.mjs')) modules[f.replace(/\.mjs$/, '')] = await import(pathToFileURL(join(DIR, f)).href);
}
const libExports = [];
for (const l of [...libs].sort()) libExports.push(await import(pathToFileURL(l).href));

/** Every export of the modules of the driver and of the lib modules it inlines, by name. */
export const yolo = Object.freeze(Object.assign({}, ...libExports, ...Object.values(modules)));

/** One module of the driver, by its file name without `.mjs`. */
export const yoloModule = (name) => modules[name];

/**
 * The scope of the built script for a test: every function of the modules, then `values` (the
 * run state that the fragments define, the Workflow globals, and the stubs), as globals.
 * Returns the functions, so a test can take the ones it calls.
 */
export function scope(values = {}) {
  // The run state that a fragment of the script defines, fresh for each scope; `values` may give its own.
  const state = { STOP_SEEN: { reason: null } };
  Object.assign(globalThis, yolo, state, values);
  return { ...yolo, ...state, ...values };
}
