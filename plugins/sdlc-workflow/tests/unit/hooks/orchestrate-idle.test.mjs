// The orchestrate idle hook finds the run of its lead in the records folder of the project,
// also when the project keeps its records in a linked records repo.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { equal } from 'node:assert/strict';

import { leadRunOf } from '../../../hooks/orchestrate-idle.mjs';

function runFile(dir, session) {
  mkdirSync(join(dir, 'orchestrate'), { recursive: true });
  writeFileSync(join(dir, 'orchestrate', 'run.yaml'), `lead:\n  session: ${session}\nunits: []\n`);
}

test('leadRunOf finds the run of the session in the local records folder', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'wf-orch-idle-'));
  const prev = process.env.SDLC_HOME;
  try {
    process.env.SDLC_HOME = join(tmp, 'home');
    const project = join(tmp, 'proj');
    runFile(join(project, '.ai', 'workflows', 'demo'), 'session-local');
    equal(leadRunOf(project, 'session-local'), 'demo');
    equal(leadRunOf(project, 'another-session'), null);
  } finally {
    if (prev === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = prev;
    rmSync(tmp, { recursive: true, force: true });
  }
});

test('leadRunOf finds the run of the session in a linked records repo', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'wf-orch-idle-'));
  const prev = process.env.SDLC_HOME;
  try {
    const home = join(tmp, 'home');
    process.env.SDLC_HOME = home;
    const records = join(home, 'records');
    mkdirSync(join(records, '.git'), { recursive: true });
    runFile(join(records, 'proj', 'demo'), 'session-linked');
    const project = join(tmp, 'proj');
    mkdirSync(join(project, '.ai'), { recursive: true });
    writeFileSync(join(project, '.ai', 'sdlc-config.json'), JSON.stringify({ records: { project: 'proj' } }));
    equal(leadRunOf(project, 'session-linked'), 'demo');
  } finally {
    if (prev === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = prev;
    rmSync(tmp, { recursive: true, force: true });
  }
});
