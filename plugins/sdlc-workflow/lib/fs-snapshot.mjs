// A snapshot of folders, put back on a failure: a change of several files is all or nothing.
// `keepFiles` keeps the bytes of the files directly in each folder (not their sub-folders), and
// `putBack` rewrites each kept file that changed, removes each file that the change added, and
// removes a folder that the change made once it is empty. `skip(name)` leaves a file out of both:
// a file that another process writes meanwhile (the journal of a running driver) keeps its bytes.
import { readdirSync, readFileSync, rmdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { writeFileAtomic } from './atomic-write.mjs';

/** The files directly in each folder of `dirs` (not their sub-folders), with their bytes; `skip(name)` leaves a file out. */
export function keepFiles(dirs, { skip = null } = {}) {
  const kept = [];
  for (const d of dirs) {
    let names = [];
    try { names = readdirSync(d, { withFileTypes: true }); } catch { names = null; }
    kept.push({ dir: d, existed: names !== null, skip, files: new Map((names ?? []).filter((n) => n.isFile() && !skip?.(n.name)).map((n) => [n.name, readFileSync(join(d, n.name))])) });
  }
  return kept;
}

/** Put the folders of `keepFiles` back as they were: each kept file rewritten, each new file removed (a skipped one stays). */
export function putBack(kept) {
  for (const { dir, existed, files, skip } of kept) {
    let now = [];
    try { now = readdirSync(dir, { withFileTypes: true }).filter((n) => n.isFile() && !skip?.(n.name)).map((n) => n.name); } catch { now = []; }
    for (const n of now) if (!files.has(n)) rmSync(join(dir, n), { force: true });
    // A folder that the change made goes too, when nothing else is left in it.
    if (!existed) { try { rmdirSync(dir); } catch { /* not empty, or gone */ } continue; }
    for (const [n, bytes] of files) {
      let same = false;
      try { same = readFileSync(join(dir, n)).equals(bytes); } catch { same = false; }
      if (!same) writeFileAtomic(join(dir, n), bytes);
    }
  }
}
