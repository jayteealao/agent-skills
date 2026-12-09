// The triage gate of the audit ledgers (reference/_audit-ledger.md, Step 5) covers every
// ledger that uses those steps: ship-plan, observability, architecture and health.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { equal, match } from 'node:assert/strict';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = resolve(__dirname, '..', '..', '..');
const POST_WRITE = join(PLUGIN_ROOT, 'hooks', 'post-write-verify.mjs');

function ledger(kind, { triageStatus, triage } = {}) {
  const head = [`kind: ${kind}`, 'audited-plan-version: 1', 'last-run: 1', 'verdict: unsound'];
  if (triageStatus) head.push(`triage-status: ${triageStatus}`);
  const finding = [
    '  - id: boundary:src-api:imports-db',
    '    lens: boundary',
    '    target: src/api/index.ts:12',
    '    severity: HIGH',
    '    status: open',
    '    surfaced-at: 1',
    '    last-seen: 1',
  ];
  if (triage) finding.push(`    triage: ${triage}`);
  return `---\n${head.join('\n')}\nfindings:\n${finding.join('\n')}\n---\n## The Audit\nbody\n`;
}

for (const [kind, label] of [['architecture-audit', 'architecture'], ['health-audit', 'health']]) {
  test(`post-write-verify blocks an untriaged ${kind} ledger and passes a triaged one`, () => {
    const tmp = mkdtempSync(join(tmpdir(), 'wf-audit-gate-'));
    try {
      const rel = `.ai/${kind}.md`;
      const abs = join(tmp, '.ai', `${kind}.md`);
      mkdirSync(dirname(abs), { recursive: true });
      const run = () => spawnSync(process.execPath, [POST_WRITE], {
        cwd: tmp,
        input: JSON.stringify({ cwd: tmp, tool_input: { file_path: rel } }),
        encoding: 'utf-8',
        env: { ...process.env, CLAUDE_PLUGIN_ROOT: PLUGIN_ROOT },
      });

      writeFileSync(abs, ledger(kind, { triageStatus: 'pending' }));
      let r = run();
      equal(r.status, 2, r.stderr);
      match(r.stderr, new RegExp(`${label} audit triage gate BLOCKED`));
      match(r.stderr, /triage-status is `pending`/);

      writeFileSync(abs, ledger(kind, { triageStatus: 'complete', triage: 'accept' }));
      r = run();
      equal(r.status, 0, r.stderr);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
}
