// Each wf read and write stays inside its budget of characters on a workflow of the size of a
// long run (tests/helpers/wf-enlarged.mjs). A read gives a summary by default; `--full` gives all
// of it. A write prints what it changed, in at most 300 characters.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { PLUGIN_ROOT } from '../evals/code-mode/fixture.mjs';
import { DECISIONS, SLUG as P, makeEnlarged } from '../helpers/wf-enlarged.mjs';

const WF = join(PLUGIN_ROOT, 'scripts', 'wf.mjs');
const WRITE_BUDGET = 300;

function cli(root, args) {
  return new Promise((resolve) => {
    const env = { ...process.env, SDLC_RECORDS_PUSH: 'off' };
    for (const k of Object.keys(env)) if (/^(CLAUDE|CODEX|PI_|WF_)/i.test(k)) delete env[k];
    const c = spawn(process.execPath, [WF, ...args], { cwd: root, env, windowsHide: true });
    let out = '';
    let err = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { err += d; });
    c.on('close', (code) => resolve({ code, out, err }));
  });
}

// [name, args, budget]
const READS = [
  ['brief implement s4', ['brief', '.', P, 'implement', 's4'], 24_000],
  ['brief review', ['brief', '.', P, 'review'], 16_000],
  ['decide list', ['decide', 'list', '.', P], 12_500],
  ['decide list --slice s4', ['decide', 'list', '.', P, '--slice', 's4'], 12_500],
  ['decide list --json', ['decide', 'list', '.', P, '--json'], 12_500],
  ['findings list', ['findings', 'list', '.', P], 9_000],
  ['findings list --json', ['findings', 'list', '.', P, '--json'], 12_000],
  ['talk list', ['talk', 'list', '.', P], 6_000],
  ['talk list --json', ['talk', 'list', '.', P, '--json'], 8_000],
  ['talk read', ['talk', 'read', '.', P, '--as', 'implement:s4'], 3_000],
  // The fixture lacks the shape, slice and plan records of s4, so requires stops (exit 1) and names them.
  ['requires implement s4', ['requires', '.', P, 'implement', '--slice', 's4'], 8_000, 1],
  ['record get index', ['record', 'get', '.', P, 'index'], 2_000],
  ['status', ['status', '.', P], 2_000],
  ['status --json', ['status', '.', P, '--json'], 4_000],
  ['design status', ['design', 'status', '.', P], 1_000],
  ['board digest', ['board', 'digest', '.', P], 2_000],
  ['describe', ['describe'], 8_000],
  ['describe --json', ['describe', '--json'], 10_000],
  ['help decide', ['help', 'decide'], 6_000],
];

test('each read of a long-run workflow stays inside its budget, and each write prints at most 300 characters', { timeout: 60_000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'wf-budget-'));
  try {
    makeEnlarged(root);
    const reads = await Promise.all(READS.map(([, args]) => cli(root, args)));
    const over = [];
    READS.forEach(([name, , budget, exit = 0], i) => {
      const r = reads[i];
      assert.equal(r.code, exit, `${name}: ${r.err.slice(0, 300)}`);
      if (r.out.length > budget) over.push(`${name}: ${r.out.length} > ${budget}`);
    });
    assert.deepEqual(over, [], 'the reads over their budget');
    // --full still gives all of it.
    const full = await cli(root, ['decide', 'list', '.', P, '--full']);
    assert.ok(DECISIONS.filter((d) => d.kind === 'answer').every((d) => full.out.includes(`[${d.key}]`)), 'decide list --full lists every answer');

    writeFileSync(join(root, 'more.json'), JSON.stringify(DECISIONS.map((d) => ({ ...d, key: `m-${d.key}` }))));
    const WRITES = [
      ['decide add --file (45)', ['decide', 'add', '.', P, '--file', 'more.json', '--by', 'stage']],
      ['decide add --json', ['decide', 'add', '.', P, '--key', 'zz1', '--question', 'One more?', '--answer', 'yes', '--json']],
      ['progress set', ['progress', 'set', '.', P, '--stage', 'implement', '--slice', 's4', '--status', 'running']],
      ['record set --json', ['record', 'set', '.', P, '03-slice', 'slices[s4].status=in-progress', '--json']],
      ['findings set --json', ['findings', 'set', '.', P, 'COR-1', 'fixed', '--commit', 'HEAD', '--json']],
      ['talk post', ['talk', 'post', '.', P, '--as', 'implement:s4', '--to', 's5', '--text', 'hello']],
      ['step start', ['step', 'start', '.', P, 's4', '7', '--title', 'More']],
    ];
    const big = [];
    for (const [name, args] of WRITES) {
      const r = await cli(root, args);
      assert.equal(r.code, 0, `${name}: ${r.err.slice(0, 300)}`);
      if (r.out.length > WRITE_BUDGET) big.push(`${name}: ${r.out.length}`);
    }
    assert.deepEqual(big, [], 'the writes that print more than 300 characters');
  } finally { rmSync(root, { recursive: true, force: true, maxRetries: 5 }); }
});
