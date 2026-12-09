// The small path of intake (skills/wf/reference/intake/small.md) in code: when a new intake may
// take it without the path question, the branch its commits go on, and where a small workflow
// resumes.
//
// A well-defined job of up to SMALL_MAX_SLICES slices takes the small path by default. The
// judgement of "well defined" and the slice count is the agent's, after the substance questions;
// this module holds the parts that the facts settle:
//   - never under a driver (yolo, campaign, orchestrate: their sub-agents carry WF_ACTOR, and a
//     driver process SDLC_DRIVER_PID), and never for a work packet: drivers cannot run small work;
//   - `intake.smallPath: "ask"` of .ai/sdlc-config.json keeps the path question for every job;
//   - the commits go on the checked-out branch, except when it is the base of the repo and the
//     standing answer `intake-dedicated` prefers dedicated branches: then on `small/<slug>`.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

import { projectConfigPath } from './records-root.mjs';
import { sameAnswerKey, standingRule } from './standing.mjs';

/** The most slices that the small path builds. A job with more takes the full lifecycle. */
export const SMALL_MAX_SLICES = 2;
/** The intake branches that start or resume the default interview, where the path is chosen. */
export const SMALL_PATH_BRANCHES = Object.freeze(['default', 'resume-brief']);
/** The values of `intake.smallPath`: auto takes the small path without the question; ask keeps it. */
export const SMALL_PATH_SETTINGS = Object.freeze(['auto', 'ask']);

/** The `intake.smallPath` setting of a project: 'auto' (the default) or 'ask'. */
export function smallPathSetting(root) {
  try {
    const file = projectConfigPath(root);
    if (!existsSync(file)) return 'auto';
    const v = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''))?.intake?.smallPath;
    return SMALL_PATH_SETTINGS.includes(v) ? v : 'auto';
  } catch { return 'auto'; }
}

/** Whether this process runs under a driver or as a sub-agent of one. */
export function underDriver(env = process.env) {
  return Boolean(String(env?.WF_ACTOR ?? '').trim() || String(env?.SDLC_DRIVER_PID ?? '').trim() || env?.SDLC_DRIVE_CHILD === '1');
}

/** Whether a standing answer of `intake-dedicated` prefers a dedicated branch. */
export function prefersDedicated(answer) {
  const a = sameAnswerKey(answer);
  return /^(dedicated|yes)\b/.test(a);
}

/**
 * The small path of one intake call, from its facts. Pure.
 * @param {{ branch?: string, env?: object, setting?: string, checkedOut?: string|null, base?: string|null, dedicated?: boolean }} f
 * @returns {{ mode: 'auto'|'ask'|'off', why: string, commitOn: string|null }}
 *   auto: a well-defined job of up to two slices takes the small path with no question;
 *   ask: the path question stays (the setting); off: the full path, with no path question.
 */
export function smallPathOf({ branch = 'default', env = {}, setting = 'auto', checkedOut = null, base = null, dedicated = false } = {}) {
  if (branch === 'packet') return { mode: 'off', why: 'a work packet keeps the full path', commitOn: null };
  if (!SMALL_PATH_BRANCHES.includes(branch)) return { mode: 'off', why: `the ${branch} branch does not choose a path`, commitOn: null };
  if (underDriver(env)) return { mode: 'off', why: 'a driver run keeps the full path', commitOn: null };
  const onBase = Boolean(checkedOut && base && checkedOut === base);
  const commitOn = onBase && dedicated ? 'small/<slug>' : checkedOut || null;
  if (setting === 'ask') return { mode: 'ask', why: 'intake.smallPath is ask', commitOn };
  return { mode: 'auto', why: `a well-defined job of up to ${SMALL_MAX_SLICES} slices`, commitOn };
}

const git = (root, args) => {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', windowsHide: true });
  return r.status === 0 ? String(r.stdout ?? '').trim() : '';
};

/** The base branch of a repo: the default branch of origin, else main or master when one exists. */
export function baseBranchOf(root) {
  const head = git(root, ['symbolic-ref', '--quiet', '--short', 'refs/remotes/origin/HEAD']);
  if (head) return head.replace(/^origin\//, '');
  for (const b of ['main', 'master']) if (git(root, ['rev-parse', '--verify', '--quiet', `refs/heads/${b}`])) return b;
  return null;
}

/** The small path of an intake call in a project: smallPathOf with the facts read from disk. */
export function smallPathAt(root, branch, env = process.env) {
  const checkedOut = git(root, ['rev-parse', '--abbrev-ref', 'HEAD']) || null;
  let dedicated = false;
  try { dedicated = prefersDedicated(standingRule(root, 'intake-dedicated')?.answer); } catch { dedicated = false; }
  return smallPathOf({ branch, env, setting: smallPathSetting(root), checkedOut: checkedOut === 'HEAD' ? null : checkedOut, base: baseBranchOf(root), dedicated });
}

/** The `small-path:` line of the dispatch. */
export function smallPathLine(p) {
  const parts = [`small-path: ${p.mode}`];
  if (p.commitOn && p.mode !== 'off') parts.push(`commit-on=${p.commitOn}`);
  parts.push(`(${p.why})`);
  return parts.join(' · ');
}

/** The slices of a small-path note (01-small.md): [{ slug, title, status, commit }], in order. */
export function smallSlices(note) {
  const list = Array.isArray(note?.slices) ? note.slices : [];
  return list.map((s) => ({
    slug: String(s?.slug ?? ''),
    title: s?.title == null ? null : String(s.title),
    status: String(s?.status ?? 'defined'),
    commit: s?.['commit-sha'] == null ? null : String(s['commit-sha']),
  })).filter((s) => s.slug);
}

/**
 * Where a small workflow resumes, from its note: the step of small.md and the slice it builds.
 * A note with no slice list is one change (the notes of earlier releases).
 * @returns {{ step: 'note'|'implement'|'verify'|'pr'|'done', slice?: string }}
 */
export function smallResume(note) {
  if (!note) return { step: 'note' };
  const slices = smallSlices(note);
  if (slices.length) {
    const open = slices.find((s) => s.status !== 'complete');
    if (open) return { step: 'implement', slice: open.slug };
  } else if (!(Array.isArray(note['commit-sha']) ? note['commit-sha'].length : note['commit-sha'])) {
    return { step: 'implement' };
  }
  if (note.result == null || note.result === '') return { step: 'verify' };
  if (note['pr-wanted'] == null) return { step: 'pr' };
  return { step: 'done' };
}
