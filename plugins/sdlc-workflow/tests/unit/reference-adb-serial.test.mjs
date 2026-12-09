// tests/unit/reference-adb-serial.test.mjs — every adb example of the references
// names its device, so no call can reach the physical phone of the person.
//
//   An example is a code span or a fenced line that runs `adb <command>`. Each
//   names the device with `adb -s <...>`; `adb devices` lists them and names none.
//   The android adapter says never to target the physical phone, and prefers the
//   `android` CLI where it can do the job.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const refRoot = path.join(pluginRoot, 'skills', 'wf', 'reference');

function mdFiles(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...mdFiles(p));
    else if (e.name.endsWith('.md')) out.push(p);
  }
  return out;
}

/** The commands of a file: its code spans, and the lines of its fenced blocks that start with a command. */
function codeOf(text) {
  const pieces = [];
  let fenced = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) { fenced = !fenced; continue; }
    if (fenced) { if (/^\s*(?:[A-Z_]+=\S+\s+)?adb\s/.test(line)) pieces.push(line); continue; }
    for (const m of line.matchAll(/`([^`]+)`/g)) pieces.push(m[1]);
  }
  return pieces;
}

const UNNAMED = /(^|[\s($&|;])adb\s+(?!-s\s)(?!devices\b)[a-z]/;

test('every adb example in reference/ names its device with -s', () => {
  const bad = [];
  for (const f of mdFiles(refRoot)) {
    for (const code of codeOf(readFileSync(f, 'utf8'))) {
      if (UNNAMED.test(code)) bad.push(`${path.relative(refRoot, f)}: ${code}`);
    }
  }
  assert.deepEqual(bad, [], `adb examples with no -s:\n${bad.join('\n')}`);
});

test('the android adapter keeps off the physical phone and prefers the android CLI', () => {
  const s = readFileSync(path.join(refRoot, 'runtime-adapters', 'android.md'), 'utf8');
  assert.match(s, /Never target the physical phone of the person/);
  assert.match(s, /`android input --device=<emulator-serial> tap <selector>`/);
  assert.match(s, /`android screen capture --device=<emulator-serial>/);
  assert.match(s, /`android emulator stop <emulator-serial>`/);
  assert.match(s, /-gpu swiftshader_indirect/);
  assert.doesNotMatch(s, /<serial>/, 'one placeholder for the device');
});
