// The evidence that an open finding is gone: its lines changed in git since the run that last saw
// it. The resolve-sweep of lib/findings.mjs asks it for each entry that a review did not find
// again; with no change and no clear of its scout, the entry stays open.
import { spawnSync } from 'node:child_process';

// The lines around a finding that count as its lines: the same window as the match across runs.
export const TOUCH_WINDOW = 3;

const git = (root, args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
const lineNo = (l) => { const m = /\d+/.exec(String(l ?? '')); return m ? Number(m[0]) : null; };

/**
 * True when a hunk of a zero-context diff (`git diff -U0`) changes a line of the old file within
 * `window` lines of `line`. A hunk that only adds lines touches the line it adds after.
 */
export function hunksTouch(diffText, line, window = TOUCH_WINDOW) {
  for (const m of String(diffText ?? '').matchAll(/^@@ -(\d+)(?:,(\d+))? \+\d+(?:,\d+)? @@/gm)) {
    const start = Number(m[1]);
    const count = m[2] == null ? 1 : Number(m[2]);
    const from = start;
    const to = count === 0 ? start : start + count - 1;
    if (from <= line + window && to >= line - window) return true;
  }
  return false;
}

/**
 * A `touched(entry)` for mergeRun, over the git repo at `root`: true when the file of the entry was
 * removed, or a change since `last-seen-at` meets its lines. An entry with no file or no line, a
 * time before the first commit, or no git, is not touched: no change is shown.
 */
export function touchedSince(root) {
  const head = git(root, ['rev-parse', '--verify', '--quiet', 'HEAD']);
  if (head.status !== 0) return () => false;
  const atTime = new Map();
  const commitAt = (iso) => {
    if (!atTime.has(iso)) {
      const r = git(root, ['rev-list', '-1', `--before=${iso}`, 'HEAD']);
      atTime.set(iso, r.status === 0 ? r.stdout.trim() || null : null);
    }
    return atTime.get(iso);
  };
  return (entry) => {
    const line = lineNo(entry?.line);
    const since = entry?.['last-seen-at'];
    if (!entry?.file || line == null || !since) return false;
    const from = commitAt(String(since));
    if (!from) return false;
    const file = String(entry.file).replace(/\\/g, '/');
    // The file was there when the finding was seen, and is gone now: its lines changed.
    const then = git(root, ['cat-file', '-e', `${from}:${file}`]);
    const now = git(root, ['cat-file', '-e', `HEAD:${file}`]);
    if (then.status === 0 && now.status !== 0) return true;
    const d = git(root, ['diff', '-U0', '--no-color', from, 'HEAD', '--', file]);
    return d.status === 0 && hunksTouch(d.stdout, line);
  };
}
