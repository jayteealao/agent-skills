// The design audit of the canvas: the read-only argv of the agent, its prompt with the platform
// column of the stack, the parse and the clean-up of its answer, a run that writes one report under
// the SDLC home, and the cost row of an audit of one workflow.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { addScreen, initSurface } from '../../../lib/design-surface.mjs';
import { writeChecks } from '../../../lib/design-records.mjs';
import { AUDIT_MODEL, absoluteLinks, auditModel, auditPath, auditPlatforms, auditPrompt, buildAuditArgs, normalizeAudit, parseAuditAnswer, platformMap, readAudit, startAudit } from '../../../lib/design-audit.mjs';
import { readCostRows } from '../../../lib/cost-ledger.mjs';

function repo() {
  const top = mkdtempSync(join(tmpdir(), 'design-audit-'));
  const root = join(top, 'Shop');
  mkdirSync(root);
  execFileSync('git', ['init', '-q', root]);
  const saved = process.env.SDLC_HOME;
  process.env.SDLC_HOME = join(top, 'home');
  initSurface(root);
  addScreen(root, 'basket', { title: 'Basket', workflow: 'w1' });
  return { root, top, done: () => { if (saved === undefined) delete process.env.SDLC_HOME; else process.env.SDLC_HOME = saved; rmSync(top, { recursive: true, force: true }); } };
}

test('the agent is Sonnet 5.5 with read tools only, no MCP server and the plan permission mode', () => {
  const args = buildAuditArgs();
  const at = (flag) => args[args.indexOf(flag) + 1];
  assert.equal(at('--model'), AUDIT_MODEL);
  assert.equal(AUDIT_MODEL, 'claude-sonnet-5-5');
  assert.equal(at('--tools'), 'Read,Glob,Grep');
  assert.equal(at('--permission-mode'), 'plan');
  assert.ok(args.includes('--strict-mcp-config'));
  assert.ok(!args.some((a) => /Edit|Write|Bash/.test(a)), 'no write tool');
});

test('models.sonnet of the project config moves the audit agent', async () => {
  const { root, done } = repo();
  try {
    assert.equal(auditModel(root), AUDIT_MODEL, 'no config: the default');
    mkdirSync(join(root, '.ai'), { recursive: true });
    writeFileSync(join(root, '.ai', 'sdlc-config.json'), JSON.stringify({ models: { sonnet: 'claude-opus-5-5' } }));
    assert.equal(auditModel(root), 'claude-opus-5-5');
    const args = buildAuditArgs(auditModel(root));
    assert.equal(args[args.indexOf('--model') + 1], 'claude-opus-5-5');
    let seen = null;
    const run = async (_p, o) => { seen = o.model; return { ok: true, text: '```json\n{"summary":"ok","findings":[]}\n```' }; };
    const report = await startAudit(root, { run, rects: async () => {} }).done;
    assert.equal(seen, 'claude-opus-5-5');
    assert.equal(report.model, 'claude-opus-5-5');
  } finally { done(); }
});

test('the prompt names the screens, carries the audit rules and the platform map, and asks for JSON', () => {
  const { root, done } = repo();
  try {
    assert.doesNotMatch(auditPrompt(root, { workflow: 'w1' }), /## The measured checks/, 'no section with no check run');
    writeChecks(root, { at: '2026-10-28T10:00:00Z', passed: false, failures: [{ screen: 'basket', check: 'token', viewport: 'phone', state: 'default', message: 'The color #1a74e8 of .total is not a token', rect: null, move: 'colorize' }] });
    const p = auditPrompt(root, { workflow: 'w1' });
    assert.match(p, /`basket` \(Basket\): `\.ai\/design\/screens\/basket\.html`/);
    assert.match(p, /## The measured checks[\s\S]*basket \(phone; default\): token: The color #1a74e8/);
    assert.match(p, /`Color\(0xFF…\)` in Compose/);
    assert.match(p, /`undefined`, `null`, `NaN`/);
    assert.match(p, /## Diagnostic Scan/);
    assert.match(p, /platform map/);
    assert.match(p, /```json/);
    assert.match(p, /Write no file/);
  } finally { done(); }
});

test('the prompt fits the read-only tools: absolute links, the steps it cannot run as notes, and the whole contract', () => {
  const { root, done } = repo();
  try {
    mkdirSync(join(root, '.ai', 'workflows', 'w1'), { recursive: true });
    writeFileSync(join(root, '.ai', 'workflows', 'w1', '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: w1\n---\n');
    writeFileSync(join(root, '.ai', 'workflows', 'w1', '02c-craft.md'), '---\nschema: sdlc/v1\ntype: design-contract\nslug: w1\nsurface-modes:\n  basket: operate\n---\n# Contract\n\nThe body.\n');
    const p = auditPrompt(root, { workflow: 'w1' });
    assert.match(p, /Your tools are Read, Glob and Grep/);
    assert.match(p, /name in `summary` what that leaves unchecked/);
    assert.doesNotMatch(p, /\]\((?:\.\.\/)?_?[a-z-]+\.md[)#]/, 'no relative link stays');
    assert.match(p, /\]\([^)]*\/reference\/design\/_craft-floor\.md\)/);
    assert.match(p, /surface-modes:[\s\S]*basket: operate[\s\S]*The body\./, 'the fields of the contract come with its body');
  } finally { done(); }
});

test('absoluteLinks resolves a relative link against the folder of the reference, and keeps web links and anchors', () => {
  const base = join(tmpdir(), 'ref', 'design');
  const abs = (p) => resolve(base, p).replace(/\\/g, '/');
  const t = absoluteLinks('[a](a.md) [b](../b.md#x) [w](https://example.com/a.md) [h](#here)', base);
  assert.equal(t, `[a](${abs('a.md')}) [b](${abs('../b.md')}#x) [w](https://example.com/a.md) [h](#here)`);
});

test('the answer: the last json block, else the whole text, else nothing', () => {
  assert.deepEqual(parseAuditAnswer('notes\n```json\n{"a":1}\n```\nmore\n```json\n{"b":2}\n```'), { b: 2 });
  assert.deepEqual(parseAuditAnswer('{"c":3}'), { c: 3 });
  assert.equal(parseAuditAnswer('no report'), null);
});

test('the clean-up keeps known screens and states, safe files, and sorts by severity', () => {
  const { root, done } = repo();
  try {
    const r = normalizeAudit(root, {
      platform: 'android',
      scores: { theming: 2, responsive: 9, integrity: '3' },
      findings: [
        { severity: 'low', message: 'gap', screen: 'basket', state: 'nope', selector: '.total' },
        { severity: 'odd', message: 'raw hex', screen: 'ghost', selector: '.x', file: 'app/src/Color.kt', line: 12 },
        { severity: 'high', message: 'small target', file: '../outside.kt', line: 3 },
        { severity: 'blocker' },
      ],
    });
    assert.equal(r.platform, 'android');
    assert.deepEqual(r.scores, { accessibility: null, performance: null, theming: 2, responsive: null, integrity: 3 });
    assert.deepEqual(r.findings.map((f) => f.severity), ['high', 'medium', 'low'], 'a finding with no message is dropped');
    assert.deepEqual([r.findings[0].file, r.findings[0].line], [null, null], 'a path out of the repo is dropped');
    assert.deepEqual([r.findings[1].screen, r.findings[1].selector, r.findings[1].file], [null, null, 'app/src/Color.kt']);
    assert.deepEqual([r.findings[2].screen, r.findings[2].state, r.findings[2].selector], ['basket', 'default', '.total']);
  } finally { done(); }
});

test('a run writes one report under the SDLC home, refuses a second run, and writes no record', async () => {
  const { root, top, done } = repo();
  try {
    let release;
    const gate = new Promise((ok) => { release = ok; });
    const run = async () => { await gate; return { ok: true, costUsd: 0.42, text: '```json\n{"summary":"ok","scores":{"theming":3},"findings":[{"severity":"high","message":"raw","screen":"basket","selector":"h1"}]}\n```' }; };
    const rects = async (_, findings) => { for (const f of findings) f.rects = { phone: { x: 1, y: 2, width: 3, height: 4 } }; };
    const first = startAudit(root, { workflow: 'w1', repo: 'shop', run, rects });
    assert.equal(first.started, true);
    assert.equal(readAudit(root).status, 'running');
    assert.ok(auditPath(root).startsWith(join(top, 'home')));
    assert.deepEqual(startAudit(root, { run, rects }), { started: false, reason: 'an audit of this repo runs now' });
    release();
    const report = await first.done;
    assert.equal(report.status, 'done');
    assert.equal(readAudit(root).findings[0].rects.phone.width, 3);
    assert.equal(readAudit(root).costUsd, 0.42);
    assert.equal(existsSync(join(root, '.ai', 'workflows')), false, 'no workflow record');
    const failed = await startAudit(root, { run: async () => ({ ok: false, error: 'not logged in' }), rects }).done;
    assert.deepEqual([failed.status, failed.error], ['failed', 'not logged in']);
    assert.deepEqual(startAudit(root, { workflow: '../x' }), { started: false, reason: 'a bad workflow' });
  } finally { done(); }
});

test('the prompt sends the craft floor, the map index and the file of the stack platform; an unknown platform gets every platform file', () => {
  const { root, done } = repo();
  try {
    assert.deepEqual(auditPlatforms(root, { workflow: 'w1' }), [], 'no stack and no telling file');
    const whole = auditPrompt(root, { workflow: 'w1' });
    for (const heading of ['# Craft floor', '# Platform map', '# Platform forms: the web', '# Platform forms: iOS', '# Platform forms: Android', '# Platform forms: desktop']) assert.ok(whole.includes(heading), heading);
    assert.match(whole, /2\. Find the platform of the built UI/);

    const dir = join(root, '.ai', 'workflows', 'w1');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: w1\nstack:\n  platforms: [android]\n---\n');
    assert.deepEqual(auditPlatforms(root, { workflow: 'w1' }), ['android']);
    const one = auditPrompt(root, { workflow: 'w1' });
    assert.match(one, /2\. The platform of the built UI is Android \(Compose\)\. The platform map below holds only the file of that platform/);
    for (const heading of ['# Craft floor', '# Platform map', '# Platform forms: Android']) assert.ok(one.includes(heading), heading);
    assert.match(one, /\*\*cheap property\*\*[^\n]*\| `Modifier\.graphicsLayer/, 'the Android forms');
    for (const heading of ['# Platform forms: the web', '# Platform forms: iOS', '# Platform forms: desktop']) assert.ok(!one.includes(heading), `an Android stack gets no ${heading}`);
    assert.ok(whole.length - one.length > 10000, 'the map is much smaller');

    writeFileSync(join(dir, '00-index.md'), '---\nschema: sdlc/v1\ntype: index\nslug: w1\nstack:\n  platforms: [cli]\n---\n');
    assert.deepEqual(auditPlatforms(root, { workflow: 'w1' }), [], 'a platform outside the map is unknown');
    assert.equal(platformMap(['android', 'web'], (name) => `<${name}>`), '<_platforms.md>\n\n<_platforms-android.md>\n\n<_platforms-web.md>', 'the index, then the file of each platform');
  } finally { done(); }
});

test('with no stack, the files at the top of the repo tell the platform', () => {
  const { root, done } = repo();
  try {
    writeFileSync(join(root, 'package.json'), '{}');
    assert.deepEqual(auditPlatforms(root), ['web']);
    writeFileSync(join(root, 'settings.gradle.kts'), '');
    assert.deepEqual(auditPlatforms(root), [], 'two platforms are not one');
  } finally { done(); }
});

test('an audit of a workflow writes its token use as one design-audit cost row of that workflow', async () => {
  const { root, done } = repo();
  try {
    const dir = join(root, '.ai', 'workflows', 'w1');
    mkdirSync(dir, { recursive: true });
    const usage = { input_tokens: 1200, output_tokens: 300, cache_read_input_tokens: 50, cache_creation_input_tokens: 0 };
    const run = async () => ({ ok: true, costUsd: 0.2, usage, text: '```json\n{"summary":"ok","findings":[]}\n```' });
    const report = await startAudit(root, { workflow: 'w1', run, rects: async () => {} }).done;
    assert.equal(report.status, 'done');
    const rows = readCostRows(dir);
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].key, rows[0].slug, rows[0].host, rows[0].external], ['design-audit', 'w1', 'external', [{ provider: 'claude', model: AUDIT_MODEL, ...usage }]]);
    await startAudit(root, { run, rects: async () => {} }).done;
    assert.equal(readCostRows(dir).length, 1, 'an audit of the whole repo writes no row');
    await startAudit(root, { workflow: 'w2', run, rects: async () => {} }).done;
    assert.equal(existsSync(join(root, '.ai', 'workflows', 'w2')), false, 'no folder for a workflow that has none');
  } finally { done(); }
});
