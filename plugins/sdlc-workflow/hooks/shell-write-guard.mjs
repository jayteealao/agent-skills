#!/usr/bin/env node
/**
 * PreToolUse(Bash|PowerShell) shell-write guard.
 *
 * The write check of pre-write-validate sees Write, Edit and MultiEdit only. A shell command
 * writes files too: a redirect (`>`, `>>`, `>|`, `&>`, `&>>`), `tee`, `cp`, `mv`, `sed -i`,
 * `dd of=`, and in PowerShell `Out-File`, `Set-Content`, `Add-Content`, `New-Item`, `Copy-Item`,
 * `Move-Item` and `[IO.File]::WriteAllText(...)`. This guard reads the targets of those writes
 * and refuses:
 * - a target that is a local workflow path of a linked project (the file belongs in the wf-dir
 *   in the records repo clone, as the Write check says), and
 * - a target that is a store of the person: the answer log (answers.jsonl), the old logs
 *   `po-answers.md` and `steer.md`, the decision store, the settings of the project, a packet
 *   file, or a token of the person. These hold in every checks mode.
 * The command is read as words: a heredoc body and the inside of a quoted string are text, not
 * commands, so a command that only mentions a guarded path passes. A `cd <dir>` earlier in the
 * command moves the folder that later relative targets resolve against.
 * A command whose targets this guard cannot read passes: a target that holds a variable (`$f`,
 * `"$dir/x"`), or a relative target after a `cd` to a folder this guard cannot read.
 *
 * Exports `run(input)` for the folded `pre-tool-use-all` entry.
 */

import { isAbsolute, resolve } from 'node:path';
import { checksModeOf } from '../lib/config.mjs';
import { hookConfig, hookProjectRoot, isEntry, refuseWrite, runStandalone } from '../lib/hook-runner.mjs';
import { linkedLocalTarget } from '../lib/records-root.mjs';
import { commandAt, segmentsOf } from '../lib/shell-words.mjs';

const NOT_A_FILE = /^(?:&\d*|\/dev\/null|nul|\$null|NUL)$/i;

const PS_PATH_FLAG = /^-(?:FilePath|Path|LiteralPath)$/i;
const PS_VALUE_FLAG = /^-(?:Value|Encoding|InputObject|Width|ItemType|Name|Stream)$/i;
const IO_FILE_WRITE = /^\[(?:System\.)?IO\.File\]::(?:WriteAll(?:Text|Lines|Bytes)|AppendAll(?:Text|Lines)|Create|CreateText|AppendText|OpenWrite)$/i;

/** The targets that the command word of a segment writes, as words. */
function commandTargets(cmd, args) {
  const name = cmd.text;
  const plain = args.filter((w) => !w.quoted ? !/^-/.test(w.text) : true);
  if (/^tee$/i.test(name)) return plain;
  if (/^(?:cp|mv|copy|move|Copy-Item|Move-Item)$/i.test(name)) {
    const at = args.findIndex((w) => /^-Destination$/i.test(w.text));
    if (at >= 0) return args[at + 1] ? [args[at + 1]] : [];
    return plain.length >= 2 ? [plain.at(-1)] : [];
  }
  if (/^(?:Out-File|Set-Content|Add-Content|New-Item)$/i.test(name)) {
    if (/^New-Item$/i.test(name)) {
      const type = args.findIndex((w) => /^-ItemType$/i.test(w.text));
      if (type >= 0 && /^(?:Directory|SymbolicLink|Junction|HardLink)$/i.test(args[type + 1]?.text ?? '')) return [];
    }
    let target = null;
    let positional = null;
    let childName = null;
    for (let k = 0; k < args.length; k += 1) {
      const t = args[k].text;
      if (!args[k].quoted && PS_PATH_FLAG.test(t)) { target = args[k + 1] ?? null; k += 1; continue; }
      if (!args[k].quoted && /^-Name$/i.test(t)) { childName = args[k + 1] ?? null; k += 1; continue; }
      if (!args[k].quoted && PS_VALUE_FLAG.test(t)) { k += 1; continue; }
      if (!args[k].quoted && /^-/.test(t)) continue;
      if (!positional) positional = args[k];
    }
    const base = target ?? positional;
    if (!base) return [];
    if (childName && /^New-Item$/i.test(name)) {
      return [{ ...base, text: `${base.text.replace(/[\\/]+$/, '')}/${childName.text}`, variable: base.variable || childName.variable }];
    }
    return [base];
  }
  if (/^sed$/i.test(name)) {
    if (!args.some((w) => !w.quoted && /^(?:-i\S*|--in-place\S*|-[a-zA-Z]*i)$/.test(w.text))) return [];
    const files = [];
    let script = false;
    for (let k = 0; k < args.length; k += 1) {
      const w = args[k];
      if (!w.quoted && /^-(?:e|f)$|^--(?:expression|file)$/.test(w.text)) { script = true; k += 1; continue; }
      if (!w.quoted && /^-i$/.test(w.text) && args[k + 1]?.quoted && args[k + 1].text === '') { k += 1; continue; }
      if (!w.quoted && /^-/.test(w.text)) continue;
      if (!script) { script = true; continue; }
      files.push(w);
    }
    return files;
  }
  if (/^dd$/i.test(name)) {
    return args.filter((w) => w.text.startsWith('of=')).map((w) => ({ ...w, text: w.text.slice(3) }));
  }
  if (IO_FILE_WRITE.test(name)) return args[0] ? [args[0]] : [];
  return [];
}

const join = (dir, t) => (isAbsolute(t) || /^[a-zA-Z]:[\\/]/.test(t) ? t : `${dir.replace(/[\\/]+$/, '')}/${t}`);

/** The file targets that a shell command writes, as written in the command. */
export function shellWriteTargets(command) {
  const out = [];
  // undefined: the folder of the command; null: a folder this guard cannot read.
  let dir;
  const add = (w) => {
    const v = w.text;
    if (!v || NOT_A_FILE.test(v) || w.variable) return;
    const relative = !(isAbsolute(v) || /^[a-zA-Z]:[\\/]/.test(v));
    if (dir === null && relative) return;
    out.push(dir === undefined ? v : join(dir, v));
  };
  for (const seg of segmentsOf(command)) {
    for (const w of seg) if (w.redirect) add(w);
    const words = seg.filter((w) => !w.redirect);
    const at = commandAt(words);
    const cmd = words[at];
    if (!cmd) continue;
    const args = words.slice(at + 1);
    if (/^(?:cd|pushd|chdir|Set-Location|Push-Location|sl)$/i.test(cmd.text)) {
      const to = args.filter((w) => !(!w.quoted && /^(?:-(?:Path|LiteralPath)|\/d)$/i.test(w.text)))[0];
      if (!to || to.variable || /^[~-]/.test(to.text)) dir = null;
      else if (dir !== null) dir = dir === undefined ? to.text : join(dir, to.text);
      else if (isAbsolute(to.text) || /^[a-zA-Z]:[\\/]/.test(to.text)) dir = to.text;
      continue;
    }
    for (const w of commandTargets(cmd, args)) add(w);
  }
  return out;
}

const CLI = 'node <plugin root>/skills/wf/scripts/wf.mjs';

// The stores that only a command of wf, or the hook of the question tool, writes. A shell write to
// one of them would put words in the mouth of the person, or lower a check that the person set.
// `workflow`: the rule holds for the file in a workflow folder (.ai/workflows/ or the records clone).
const STORES = [
  { re: /(?:^|\/)\.ai\/(?:workflows|run)\/(?:[^/]+\/)?answers\.jsonl$/i, why: 'The question hook writes each answer event of the person; no shell writes it.' },
  { re: /(?:^|\/)(?:po-answers|steer)\.md$/i, workflow: true, why: `The answers of the person go into the decision store: \`${CLI} decide add <root> <slug> --answer "<answer>" --key <key> --question "<question>"\`, or \`decide add <root> <slug> --file <answers.json>\` for several. \`decide list\` reads them.` },
  { re: /(?:^|\/)decisions\.yaml$/i, workflow: true, why: `The decision store has one writer: \`${CLI} decide add\`, and decide end for an entry that no longer holds.` },
  { re: /(?:^|\/)\.ai\/sdlc-config\.json$/i, why: 'The settings of the project hold the rules, the standing answers and the check levels of the person: rule add, standing set and the person change them.' },
  { re: /(?:^|\/)work\/(?!changes\.md$)[^/]+\.md$/i, workflow: true, why: 'A packet file of a list has script writers only: campaign skip, campaign ahead and the campaign walk change it.' },
  { re: /(?:^|\/)sdlc-person-proof\//i, why: 'A token of the person is written by the wf server for a call that the host confirmed.' },
];

function inRecordsHome(n) {
  try {
    const home = recordsHome().replace(/\\/g, '/').replace(/\/+$/, '');
    const fold = (x) => (process.platform === 'win32' ? x.toLowerCase() : x);
    return Boolean(home) && fold(n).startsWith(`${fold(home)}/`);
  } catch { return false; }
}

/** Why a file is a store that no shell writes, or null. */
export function storeReason(abs) {
  const n = String(abs).replace(/\\/g, '/');
  const inWorkflow = /(?:^|\/)\.ai\/workflows\//i.test(n) || /(?:^|\/)\.sdlc\/records\//i.test(n) || inRecordsHome(n);
  const hit = STORES.find((s) => s.re.test(n) && (!s.workflow || inWorkflow));
  return hit ? hit.why : null;
}

/** A Git Bash drive path (`/c/x`) as a Windows path (`C:/x`). */
const nativePath = (t, platform) => (platform === 'win32' ? t.replace(/^\/([a-zA-Z])(?=[\\/]|$)/, (_, d) => `${d.toUpperCase()}:`) : t);

/** The refusal of a shell command as `{ text, store }`, or null when it writes no guarded file. */
function writeRefusal(command, cwd, projectRoot, platform = process.platform) {
  for (const written of shellWriteTargets(command)) {
    const t = nativePath(written, platform);
    const abs = isAbsolute(t) ? t : resolve(cwd, t);
    const why = storeReason(abs);
    if (why) return { store: true, text: `shell-write-guard: blocked a shell write to ${t}. ${why}\n` };
    const target = linkedLocalTarget(projectRoot, abs);
    if (target) {
      return { store: false, text: `shell-write-guard: blocked a shell write to ${abs}. This project keeps its workflows in the records repo clone, not in .ai/workflows/. ` +
        `A draft goes to <wf-dir>/.draft/.\nfix: write the file at ${target}.\n` };
    }
  }
  return null;
}

/** The refusal of a shell command, or null when it writes no guarded file. */
export function shellWriteRefusal(command, cwd, projectRoot, platform = process.platform) {
  return writeRefusal(command, cwd, projectRoot, platform)?.text ?? null;
}

export async function run(input) {
  const command = input?.tool_input?.command;
  if (typeof command !== 'string' || !command.trim()) return;
  // A command that writes no file has nothing to guard: no project root, no config.
  if (!shellWriteTargets(command).length) return;
  const projectRoot = hookProjectRoot(input);
  const refusal = writeRefusal(command, input?.cwd ?? projectRoot, projectRoot);
  if (!refusal) return;
  // A write to a store of the person is refused in every checks mode: the checks mode is itself
  // one of the settings that it guards.
  if (refusal.store) { refuseWrite('block', refusal.text); return; }
  const mode = checksModeOf(await hookConfig(input));
  if (mode === 'off') return;
  refuseWrite(mode, refusal.text);
}

if (isEntry('shell-write-guard')) runStandalone('shell-write-guard', run);
