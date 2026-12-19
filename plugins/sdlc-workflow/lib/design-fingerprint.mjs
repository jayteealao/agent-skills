// The fingerprints of what a person sees on the canvas: one for each screen page, with the files
// of its folder, and one for the sheets that every page links. The canvas state carries them
// (design-state.mjs), and an approval on the canvas is held against them (design-approve.mjs).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { COMPONENTS_FILE, LAYOUT_SHEET, SCREENS_DIR, TOKENS_FILE, screenFile, surfaceDir } from './design-surface.mjs';

/**
 * The fingerprint of what a screen shows: its page and the files of its folder `screens/<key>/`.
 * The canvas keeps the fingerprint of each page that a person saw, and marks a page as changed
 * when its fingerprint differs.
 */
export function pageFingerprint(root, key, html) {
  const hash = createHash('sha1').update(html);
  const walk = (dir) => {
    let names = [];
    try { names = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const d of names.sort((x, y) => x.name.localeCompare(y.name))) {
      const p = join(dir, d.name);
      if (d.isDirectory()) walk(p);
      else { try { hash.update(`\n${d.name}\n`).update(readFileSync(p)); } catch { /* it went away */ } }
    }
  };
  walk(join(surfaceDir(root), SCREENS_DIR, key));
  return hash.digest('hex').slice(0, 16);
}

/** The fingerprint of the token, layout and component sheets together. A sheet that is missing counts as empty. */
export function sheetsFingerprint(root) {
  const hash = createHash('sha1');
  for (const f of [TOKENS_FILE, LAYOUT_SHEET, COMPONENTS_FILE]) {
    let text = '';
    // A checkout can change the line ends, and a change of line ends is no design change.
    try { text = readFileSync(join(surfaceDir(root), f), 'utf8').replace(/\r\n/g, '\n'); } catch { text = ''; }
    // A surface from before the layout sheet keeps the fingerprint it had.
    if (f === LAYOUT_SHEET && !text) continue;
    hash.update(`${f}:${text.length}:`).update(text);
  }
  return hash.digest('hex').slice(0, 16);
}

/**
 * What changed since a person looked: the keys of `keys` whose page has another fingerprint than
 * the one seen, and `sheets`, true when the shared sheets have another one. `seen` is
 * `{ screens: { <key>: <fingerprint> }, sheets }`. A page that was not seen counts as changed.
 */
export function changedSince(root, keys, seen) {
  const now = (key) => { try { return pageFingerprint(root, key, readFileSync(screenFile(root, key), 'utf8')); } catch { return null; } };
  return { screens: keys.filter((k) => !seen?.screens?.[k] || now(k) !== seen.screens[k]), sheets: !seen?.sheets || sheetsFingerprint(root) !== seen.sheets };
}

/** The time of the newest change of these pages and of the shared sheets, in milliseconds. */
export function newestChange(root, keys) {
  const files = [...keys.map((k) => screenFile(root, k)), ...[TOKENS_FILE, LAYOUT_SHEET, COMPONENTS_FILE].map((f) => join(surfaceDir(root), f))];
  return Math.max(0, ...files.map((f) => { try { return statSync(f).mtimeMs; } catch { return 0; } }));
}
