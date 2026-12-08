// A fix commit of an implement that undoes part of a step of the plan: it removes lines that the
// step added, or adds back lines that the step removed. A fix that trades a planned change for a
// green test hides the red that the change was meant to cause; that red goes forward to verify.
import { spawnSync } from 'node:child_process';
import { readSteps } from './steps.mjs';

// Lines shorter than this, or with no word in them, are too common to say that a step was undone.
const MIN_LINE = 12;
const meaningful = (l) => l.length >= MIN_LINE && /[A-Za-z_]{3,}/.test(l);

/** The added and removed lines of a commit by file: `{ [file]: { add: Set, del: Set } }`, or null. */
export function commitLines(checkout, sha) {
  const r = spawnSync('git', ['-C', checkout, 'show', '--format=', '--no-color', '-U0', '--no-renames', sha], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) return null;
  const files = {};
  let file = null;
  for (const line of r.stdout.split(/\r?\n/)) {
    if (line.startsWith('+++ ')) { file = line.startsWith('+++ b/') ? line.slice(6) : null; continue; }
    if (line.startsWith('--- ')) { if (line.startsWith('--- a/')) file = line.slice(6); continue; }
    if (!file || line.startsWith('@@') || line.startsWith('diff ')) continue;
    const text = line.slice(1).trim();
    if (!meaningful(text)) continue;
    const f = (files[file] ??= { add: new Set(), del: new Set() });
    if (line[0] === '+') f.add.add(text);
    else if (line[0] === '-') f.del.add(text);
  }
  return files;
}

/**
 * The fix commits that undo part of a step: for each `{ sha }` of `fixes`, the lines it removes
 * that a step of `steps` (`{ n, sha }`) added, and the lines it adds back that a step removed.
 * Returns `[{ fix, step, file, lines }]`, one entry per fix, step and file, at most 3 lines each.
 */
export function undoneSteps(checkout, steps, fixes, { lines = commitLines } = {}) {
  const stepLines = steps.map((s) => ({ ...s, files: lines(checkout, s.sha) })).filter((s) => s.files);
  const out = [];
  for (const fix of fixes) {
    const fl = lines(checkout, fix.sha);
    if (!fl) continue;
    for (const s of stepLines) {
      for (const [file, d] of Object.entries(fl)) {
        const st = s.files[file];
        if (!st) continue;
        // Lines that the step removed and the fix puts back. A line that the fix both removes and
        // adds only moved. A fix that edits a line of the step (removes it and adds another) fixes the
        // step; only a fix that removes lines of the step in a file and adds nothing there undoes it.
        const back = [...d.add].filter((l) => st.del.has(l) && !d.del.has(l));
        const gone = d.add.size === 0 ? [...d.del].filter((l) => st.add.has(l)) : [];
        const hit = [...back, ...gone];
        if (hit.length) out.push({ fix: fix.sha, step: s.n, file, lines: hit.slice(0, 3) });
      }
    }
  }
  return out;
}

/**
 * The warning lines of `step check` for the current run of the steps of a slice: each fix commit
 * after the last step commit that undoes part of a step. Empty when nothing is undone, or when
 * git cannot tell.
 */
export function stepUndoLines(checkout, dir, slice) {
  try {
    const rows = readSteps(dir).filter((r) => r.slice === slice);
    const lastEnd = rows.map((r, i) => (r.event === 'complete' || r.event === 'retry' ? i : -1)).filter((i) => i >= 0).at(-1) ?? -1;
    const steps = rows.slice(lastEnd + 1).filter((r) => r.event === 'done' && !r.noChange && (r.sha || r.head)).map((r) => ({ n: r.step ?? r.n, sha: String(r.sha ?? r.head) }));
    if (!steps.length) return [];
    const last = steps.at(-1).sha;
    const r = spawnSync('git', ['-C', checkout, 'rev-list', '--no-merges', `${last}..HEAD`], { encoding: 'utf8' });
    if (r.status !== 0) return [];
    const own = (sha) => steps.some((s) => sha.startsWith(s.sha) || s.sha.startsWith(sha));
    const fixes = r.stdout.split(/\r?\n/).filter(Boolean).filter((sha) => !own(sha)).map((sha) => ({ sha }));
    if (!fixes.length) return [];
    return undoneSteps(checkout, steps, fixes).map((u) =>
      `fix ${u.fix.slice(0, 9)} undoes part of step ${u.step} in ${u.file} (${u.lines.map((l) => `"${l.slice(0, 60)}"`).join(', ')}). ` +
      'When this undoes the planned change, not a bug of the step, revert the fix: the red that the planned change causes goes forward to verify as not-met, with the step it is about.');
  } catch { return []; }
}
