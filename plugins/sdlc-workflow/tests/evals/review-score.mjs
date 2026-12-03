// The score of one review of the planted fixture (tests/fixtures/review-planted/key.json).
// Pure: it reads nothing. tests/evals/wf-review.mjs calls it after each run, and
// tests/unit/review-score.test.mjs checks it.
//
// A finding matches an entry of the key when its file is the entry's file and its lines meet the
// entry's lines, widened by `slack` on each side. A finding that meets a planted defect counts for
// that defect, first; one that meets a decoy is a decoy flagged; any other finding is unmatched.
// A refuted finding never counts as found: a defect that only refuted findings meet is listed in
// `refutedHits`, since the refuter threw away a true defect.

/** A path as the key writes it: forward slashes, no leading `./`, relative to the repo root. */
export function normPath(p, root = '') {
  let s = String(p ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
  const r = String(root ?? '').replace(/\\/g, '/').replace(/\/+$/, '');
  if (r && s.toLowerCase().startsWith(`${r.toLowerCase()}/`)) s = s.slice(r.length + 1);
  return s;
}

/** The lines of a finding: "12", "12-15", "12:3", a number, or a number after the letter L. Null when it names none. */
export function lineRange(line) {
  const nums = String(line ?? '').match(/\d+/g);
  if (!nums) return null;
  const a = Number(nums[0]);
  const b = /^\s*L?\d+\s*[-–]\s*L?\d+/.test(String(line)) && nums[1] ? Number(nums[1]) : a;
  return [Math.min(a, b), Math.max(a, b)];
}

/** True when the finding meets one place of the key. */
export function meets(finding, place, slack = 2, root = '') {
  if (normPath(finding.file, root) !== normPath(place.file)) return false;
  const r = lineRange(finding.line);
  if (!r) return false;
  const [from, to] = place.lines;
  return r[0] <= to + slack && r[1] >= from - slack;
}

const hits = (finding, entry, slack, root) => entry.where.some((w) => meets(finding, w, slack, root));

/**
 * Score the findings of one run against the key.
 * `findings`: [{ file, line, severity?, refuted?, dimension?, issue? }], each refuted one with the
 * refuter's reason in `refuted`. `root`: the absolute repo root, cut from absolute paths.
 */
export function scoreRun(key, findings, { root = '' } = {}) {
  const slack = Number.isFinite(key.slack) ? key.slack : 2;
  const found = new Set();
  const refutedHits = new Set();
  const decoysFlagged = new Set();
  const unmatchedStanding = [];
  const unmatchedRefuted = [];
  for (const f of findings ?? []) {
    if (!f || typeof f !== 'object') continue;
    const defects = key.defects.filter((d) => hits(f, d, slack, root));
    if (defects.length) {
      for (const d of defects) (f.refuted ? refutedHits : found).add(d.key);
      continue;
    }
    const decoys = key.decoys.filter((d) => hits(f, d, slack, root));
    if (decoys.length) {
      if (!f.refuted) for (const d of decoys) decoysFlagged.add(d.key);
      continue;
    }
    (f.refuted ? unmatchedRefuted : unmatchedStanding).push({ file: normPath(f.file, root), line: f.line ?? null, dimension: f.dimension ?? null, issue: f.issue ?? '' });
  }
  for (const k of found) refutedHits.delete(k);
  const planted = key.defects.map((d) => d.key);
  return {
    recall: planted.length ? found.size / planted.length : 0,
    found: planted.filter((k) => found.has(k)),
    missed: planted.filter((k) => !found.has(k)),
    refutedHits: planted.filter((k) => refutedHits.has(k)),
    decoysFlagged: key.decoys.map((d) => d.key).filter((k) => decoysFlagged.has(k)),
    // False findings: the decoys that a standing finding flagged, and the findings that meet no
    // planted defect and that a refuter refuted.
    falseFindings: decoysFlagged.size + unmatchedRefuted.length,
    unmatchedStanding,
    unmatchedRefuted,
    total: (findings ?? []).length,
  };
}

/** The mean, the lowest and the highest of a list of numbers. */
export function spread(values) {
  const xs = values.filter((v) => Number.isFinite(v));
  if (!xs.length) return { mean: null, min: null, max: null };
  return { mean: xs.reduce((s, v) => s + v, 0) / xs.length, min: Math.min(...xs), max: Math.max(...xs) };
}
