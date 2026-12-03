import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Runs the migrations that have not run yet, in the order of their numbers.
// Each migration reads the schema that the one before it left, so they run one at a time.
export async function migrate(db, dir, done) {
  const names = (await readdir(dir)).filter((n) => /^\d{3}_.*\.mjs$/.test(n)).sort();
  const pending = names.filter((n) => !done.has(n));
  for (const name of pending) {
    const { up } = await import(pathToFileURL(join(dir, name)).href);
    await up(db);
    done.add(name);
  }
  return pending;
}
