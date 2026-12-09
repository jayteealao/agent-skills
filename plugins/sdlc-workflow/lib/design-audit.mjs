// The design audit of the canvas: one headless, read-only agent of the sonnet tier that runs the Diagnostic
// Scan of `design/audit.md` over the screens and the built UI of one repo.
//
// The Audit button of the canvas starts it through the design server. The agent reads files and
// changes nothing: its tools are Read, Glob and Grep, it loads no MCP server, and the SDLC hooks
// skip it. It runs through the runner of consult, so a failure names its class. Its report is one
// JSON file under the SDLC home, which the canvas reads and draws: a score for each dimension,
// and each finding as a box on its screen in each viewport. An audit of one workflow writes its
// token use as one cost row, key `design-audit`, to the cost ledger of that workflow, like each
// other external call; it writes no other record.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { isAbsolute, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { externalCostRow, runCli, buildClaudeArgs } from '../skills/consult/scripts/dispatch.mjs';
import { modelsOf } from './campaign.mjs';
import { appendCostRow } from './cost-ledger.mjs';
import { failureLines, openBrowser, selectorRect, surfaceViewports } from './design-check.mjs';
import { checksPath, readChecks } from './design-records.mjs';
import { KEY_RE, STATES, listScreens, readManifest, screenRel, screenUrl, writeJson } from './design-surface.mjs';
import { sdlcHomeDir } from './home.mjs';
import { clip, clipList } from './output-budget.mjs';
import { pidAlive } from './proc.mjs';
import { INDEX_NAME, frontmatterOfDoc, readDoc } from './records.mjs';
import { workflowDir } from './records-root.mjs';
import { stringify } from './yaml.mjs';

export const AUDIT_SCHEMA = 'sdlc/design-audit/v1';
export const AUDIT_MODEL = 'claude-sonnet-5-5';
export const AUDIT_DIMENSIONS = Object.freeze(['accessibility', 'performance', 'theming', 'responsive', 'integrity']);
export const SEVERITIES = Object.freeze(['blocker', 'high', 'medium', 'low']);
const MAX_TURNS = 80;
const TIMEOUT_MS = 20 * 60 * 1000;
const MAX_FINDINGS = 60;
const MAX_CONTRACT = 24 * 1024;
const MAX_MEASURED = 40;
const DESIGN_REF = fileURLToPath(new URL('../skills/wf/reference/design/', import.meta.url));

/** The report of one repo: under the SDLC home, never in the repo or its records. */
export const auditPath = (root) => join(sdlcHomeDir(), 'design-audits', `${createHash('sha1').update(resolve(root)).digest('hex').slice(0, 16)}.json`);

/** The runs of this process, by report path. */
const running = new Map();

function writeReport(root, report) {
  writeJson(auditPath(root), report);
  return report;
}

/** The last report of the repo, or `{ status: 'none' }`. A run of a server that stopped reads as failed. */
export function readAudit(root) {
  let report = null;
  try { report = JSON.parse(readFileSync(auditPath(root), 'utf8')); } catch { return { schema: AUDIT_SCHEMA, status: 'none' }; }
  if (report.status === 'running' && !running.has(auditPath(root)) && !(report.serverPid !== process.pid && pidAlive(report.serverPid))) {
    return { ...report, status: 'failed', error: 'the design server stopped during the run' };
  }
  return report;
}

/**
 * The model of the audit of a repo: `models.sonnet` of its `.ai/sdlc-config.json`, else AUDIT_MODEL,
 * the default. A tier alias names the default of that tier, which the CLI resolves.
 */
export function auditModel(root) {
  try {
    const cfg = JSON.parse(readFileSync(join(root, '.ai', 'sdlc-config.json'), 'utf8').replace(/^\uFEFF/, ''));
    return modelsOf(cfg).sonnet || AUDIT_MODEL;
  } catch { return AUDIT_MODEL; }
}

/** The argv of the headless agent: the read-only argv of consult, with the audit model and turns. Paths never go in argv. */
export const buildAuditArgs = (model = AUDIT_MODEL) => buildClaudeArgs({ model, maxTurns: MAX_TURNS });

const readText = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };

/** The platforms of the platform map, each with the name of its column. */
export const PLATFORM_COLUMNS = Object.freeze({ web: 'Web', ios: 'iOS', android: 'Android (Compose)', desktop: 'Desktop' });

/**
 * The platforms of the built UI, as keys of PLATFORM_COLUMNS: `stack.platforms` of the workflow,
 * or of the workflows of the screens when the audit names none. With no stack, the files at the
 * top of the repo: Gradle is Android, an Xcode project is iOS, `package.json` is the web. An empty
 * list is an unknown platform.
 */
export function auditPlatforms(root, { workflow = null, screens = [] } = {}) {
  const slugs = workflow ? [workflow] : [...new Set(screens.flatMap((s) => s.workflows ?? []))];
  const stack = slugs.flatMap((w) => {
    const p = frontmatterOfDoc(workflowDir(root, w), INDEX_NAME)?.stack?.platforms;
    return Array.isArray(p) ? p.map((x) => String(x).toLowerCase()) : [];
  });
  if (stack.length) return Object.keys(PLATFORM_COLUMNS).filter((k) => stack.includes(k));
  let files = [];
  try { files = readdirSync(root); } catch { files = []; }
  const found = [
    files.some((f) => /^(settings|build)\.gradle(\.kts)?$/.test(f)) && 'android',
    files.some((f) => /\.(xcodeproj|xcworkspace)$/.test(f)) && 'ios',
    files.includes('package.json') && 'web',
  ].filter(Boolean);
  return found.length === 1 ? found : [];
}

/**
 * The relative links of a reference made absolute against its folder, so that an agent whose
 * working folder is the product repo can open them. Web links and anchors stay as they are.
 */
export function absoluteLinks(text, base = DESIGN_REF) {
  return String(text ?? '').replace(/\]\(([^)\s#]+)(#[^)\s]*)?\)/g, (all, path, hash = '') => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(path) || isAbsolute(path)) return all;
    return `](${resolve(base, path).replace(/\\/g, '/')}${hash})`;
  });
}

/** A design reference as the audit agent reads it: its links absolute. */
const readRef = (name) => absoluteLinks(readText(join(DESIGN_REF, name)));

/**
 * The whole contract of a workflow: its fields and its body, and `where`, the file (and section of
 * a YAML record) that holds it. Null when it has none.
 */
function contractOf(root, workflow) {
  const dir = workflow ? workflowDir(root, workflow) : null;
  const doc = dir && existsSync(dir) ? readDoc(dir, '02c-craft.md') : null;
  if (!doc) return null;
  const fields = Object.keys(doc.frontmatter ?? {}).length ? `---\n${stringify(doc.frontmatter).trimEnd()}\n---\n` : '';
  const text = `${fields}${doc.body ?? ''}`;
  if (!text) return null;
  const file = String(doc.path ?? join(dir, '02c-craft.md')).replace(/\\/g, '/');
  return { text, where: doc.section ? `${file}, section ${doc.section}` : file };
}

/** The platforms of the platform map, each with the file of its forms. */
export const PLATFORM_FILES = Object.freeze({ web: '_platforms-web.md', ios: '_platforms-ios.md', android: '_platforms-android.md', desktop: '_platforms-desktop.md' });

/**
 * The platform map for the prompt: the index of the map, and the file of the forms of each
 * platform of `platforms`. With no platform, the file of every platform.
 */
export function platformMap(platforms, read = readRef) {
  const keys = (platforms ?? []).filter((p) => PLATFORM_FILES[p]);
  const files = (keys.length ? keys : Object.keys(PLATFORM_FILES)).map((p) => PLATFORM_FILES[p]);
  return ['_platforms.md', ...files].map(read).filter(Boolean).join('\n\n');
}

/** The instructions of the agent: the rules, the platform map, the screens and the contract. */
export function auditPrompt(root, { workflow = null } = {}) {
  const screens = listScreens(root, { workflow }).filter((s) => s.exists);
  const contract = contractOf(root, workflow);
  const keys = new Set(screens.map((s) => s.key));
  const measuredCut = clipList((readChecks(root)?.failures ?? []).filter((f) => keys.has(f.screen)), MAX_MEASURED, `design check holds them all, in ${checksPath(root)}`);
  const measured = measuredCut.items;
  const platforms = auditPlatforms(root, { workflow, screens });
  const columns = platforms.map((p) => PLATFORM_COLUMNS[p]).join(' and ');
  return [
    'You audit the design of one product repo. You are read-only: you read files and change nothing. Write no file.',
    '',
    'Your tools are Read, Glob and Grep. The rules below were written for a session with more tools: skip each step of them that runs a command, a browser or a tool other than these three, or writes a file or a record, and name in `summary` what that leaves unchecked. Their links are absolute paths that Read opens.',
    '',
    `The repo is the working folder. ${workflow ? `Audit the screens of the workflow \`${workflow}\` and the built UI of those screens.` : 'Audit every screen and the built UI of the screens.'}`,
    '',
    '## Steps',
    '',
    '1. Read `DESIGN.md`, `.ai/design/tokens.css` and `.ai/design/components.css`. They hold the design system, its tokens and its component styles.',
    platforms.length
      ? `2. The platform of the built UI is ${columns}. The platform map below holds only the file of ${platforms.length > 1 ? 'each of those platforms' : 'that platform'}.`
      : '2. Find the platform of the built UI from the repo: web, Android with Jetpack Compose, iOS, or desktop. The platform map below holds the file of each platform: use the file of the platform that you find.',
    '3. Read each screen page below. Each screen is an HTML mock with the states default, empty, loading, error and worst, each an element with `data-state`.',
    '4. Find the built UI code of each screen in the repo with Glob and Grep, and read it. When no built code exists, audit the screens only.',
    '5. Run the Diagnostic Scan of the audit rules below, sections 1 to 5, over the screens and the built code. Weigh most: a value that does not use a token, a target under the minimum of the platform, and drift from `DESIGN.md`.',
    '6. Also find these faults in the built code, which the screen check measures only on the mocks:',
    '   - a color written as a value, not taken from a token (a hex or rgb() literal in CSS, `Color(0xFF…)` in Compose, a hex brush in XAML); name the nearest token;',
    '   - a value from data that can be missing and is shown with no fallback, so the UI can show `undefined`, `null`, `NaN` or `[object Object]`;',
    '   - an image or asset path that names no file in the repo (check it with Glob);',
    '   - text that can overlap other text: an absolute position, a negative margin, or a fixed height over content that can grow;',
    '   - a script error: a call to a name that nothing defines, or an error that the code logs on a normal path.',
    '7. Do not write the report of the audit rules. Return the JSON below instead.',
    '',
    '## The screens',
    '',
    ...(screens.length ? screens.map((s) => `- \`${s.key}\` (${s.title || s.key}): \`${screenRel(s.key)}\``) : ['- No screen page exists. Audit the built UI only.']),
    '',
    ...(measured.length ? [
      '## The measured checks',
      '',
      '`wf design check` measured these failures on the screens. Do not report them again. When the built code has the same fault, report it at its file and line.',
      '',
      ...failureLines(measured).map((l) => `- ${l}`),
      ...(measuredCut.cut ? [`- ${measuredCut.cut}`] : []),
      '',
    ] : []),
    ...(contract ? ['## The visual contract of the workflow (`02c-craft.md`)', '', clip(contract.text, MAX_CONTRACT, `the whole contract is ${contract.where}`), ''] : []),
    '## The audit rules (`design/audit.md`)',
    '',
    readRef('audit.md'),
    '',
    '## The craft floor (`design/_craft-floor.md`)',
    '',
    'The audit rules cite these rules by number.',
    '',
    readRef('_craft-floor.md'),
    '',
    '## The platform map (`design/_platforms.md` and the file of each platform)',
    '',
    platformMap(platforms),
    '',
    '## Return',
    '',
    'End your answer with one fenced `json` block, and write nothing after it:',
    '',
    '```json',
    JSON.stringify({
      summary: 'Two sentences: the state of the design and the worst problem.',
      platform: 'web | android | ios | desktop | unknown',
      scores: Object.fromEntries(AUDIT_DIMENSIONS.map((d) => [d, '0-4'])),
      findings: [{
        severity: SEVERITIES.join(' | '), dimension: AUDIT_DIMENSIONS.join(' | '), rule: 'the rule of the audit rules, for example Hard-coded colors',
        screen: 'a screen key, or null', state: STATES.join(' | '), selector: 'a CSS selector of the element in the screen page, or null',
        file: 'the repo-relative path of the built code, or null', line: 'a line number, or null',
        message: 'the problem, with the measured or read value', fix: 'the fix, with the token or the value to use',
      }],
    }, null, 2),
    '```',
    '',
    `A finding on a screen names the screen key and a selector that matches the element in that screen page. A finding in built code names the file and the line. Give at most ${MAX_FINDINGS} findings, the most severe first.`,
  ].join('\n');
}

/** The JSON of the agent's answer: the last fenced json block, else the whole text. */
export function parseAuditAnswer(text) {
  const blocks = [...String(text ?? '').matchAll(/```json\s*\n([\s\S]*?)\n```/g)];
  for (const raw of [blocks.at(-1)?.[1], text]) {
    if (!raw) continue;
    try { const v = JSON.parse(raw); if (v && typeof v === 'object') return v; } catch { /* the next form */ }
  }
  return null;
}

const str = (v, max) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** Keep only well-formed fields: known screens, known states, repo-relative files. */
export function normalizeAudit(root, answer) {
  const screens = readManifest(root).screens;
  const scores = {};
  for (const d of AUDIT_DIMENSIONS) {
    const n = Number(answer?.scores?.[d]);
    scores[d] = Number.isInteger(n) && n >= 0 && n <= 4 ? n : null;
  }
  const findings = [];
  for (const f of Array.isArray(answer?.findings) ? answer.findings : []) {
    const message = str(f?.message, 600);
    if (!message) continue;
    const screen = typeof f.screen === 'string' && KEY_RE.test(f.screen) && screens[f.screen] ? f.screen : null;
    const file = str(f.file, 300);
    const safeFile = file && !isAbsolute(file) && !normalize(file).startsWith('..') ? file.replace(/\\/g, '/') : null;
    const line = Number(f.line);
    findings.push({
      severity: SEVERITIES.includes(f.severity) ? f.severity : 'medium',
      dimension: AUDIT_DIMENSIONS.includes(f.dimension) ? f.dimension : null,
      rule: str(f.rule, 80),
      screen,
      state: screen ? (STATES.includes(f.state) ? f.state : 'default') : null,
      selector: screen ? str(f.selector, 300) : null,
      file: safeFile,
      line: safeFile && Number.isInteger(line) && line > 0 ? line : null,
      message,
      fix: str(f.fix, 600),
    });
    if (findings.length >= MAX_FINDINGS) break;
  }
  findings.sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  return {
    summary: str(answer?.summary, 600),
    platform: ['web', 'android', 'ios', 'desktop'].includes(answer?.platform) ? answer.platform : 'unknown',
    scores,
    findings,
  };
}

/** The box of each finding's element, in each viewport: `rects[viewport]`. Findings with no box keep none. */
export async function screenRects(root, findings, { browser = undefined } = {}) {
  const targets = findings.filter((f) => f.screen && f.selector);
  if (!targets.length) return findings;
  const b = await openBrowser(root, browser === undefined ? {} : { browser });
  if (!b) return findings;
  try {
    for (const vp of surfaceViewports(root)) {
      const pages = [...new Set(targets.map((f) => `${f.screen}|${f.state}`))];
      for (const page of pages) {
        const [key, state] = page.split('|');
        await b.open(screenUrl(root, key, state), vp);
        for (const f of targets.filter((x) => x.screen === key && x.state === state)) {
          const rect = await b.evaluate(selectorRect(f.selector));
          (f.rects ||= {})[vp.name] = rect ?? null;
        }
      }
    }
  } finally { await b.close(); }
  return findings;
}

/** Run the agent through the runner of consult. Resolves `{ ok, text, costUsd, usage, error, errorKind }`. */
export function spawnClaude(prompt, { cwd, timeoutMs = TIMEOUT_MS, model = AUDIT_MODEL } = {}) {
  return runCli('claude', prompt, cwd, { model, maxTurns: MAX_TURNS, timeoutMs });
}

/** Write the token use of an audit of one workflow as one cost row of that workflow. A run with no usage, or no workflow folder, writes nothing. */
export function auditCostRow(root, workflow, r, { now = () => new Date(), model = auditModel(root) } = {}) {
  if (!workflow || !r?.usage) return null;
  const dir = workflowDir(root, workflow);
  if (!existsSync(dir)) return null;
  const row = externalCostRow([{ provider: 'claude', model, ok: true, usage: r.usage }], { slug: workflow, key: 'design-audit', now });
  if (!row) return null;
  try { appendCostRow(dir, row); } catch { return null; }
  return row;
}

/**
 * Start an audit in the background. Returns `{ started, report }`, or `{ started: false, reason }`
 * when a run of this repo is not done. `done` resolves when the report is final.
 */
export function startAudit(root, { workflow = null, repo = null, now = () => new Date(), run = spawnClaude, rects = screenRects } = {}) {
  if (workflow !== null && !KEY_RE.test(workflow)) return { started: false, reason: 'a bad workflow' };
  const path = auditPath(root);
  if (running.has(path) || readAudit(root).status === 'running') return { started: false, reason: 'an audit of this repo runs now' };
  const model = auditModel(root);
  const base = { schema: AUDIT_SCHEMA, repo, workflow, model, startedAt: now().toISOString(), serverPid: process.pid };
  const report = writeReport(root, { ...base, status: 'running' });
  const done = (async () => {
    try {
      const r = await run(auditPrompt(root, { workflow }), { cwd: root, model });
      auditCostRow(root, workflow, r, { now, model });
      if (!r.ok) return writeReport(root, { ...base, status: 'failed', endedAt: now().toISOString(), error: r.error ?? 'the agent failed' });
      const answer = parseAuditAnswer(r.text);
      if (!answer) return writeReport(root, { ...base, status: 'failed', endedAt: now().toISOString(), costUsd: r.costUsd ?? null, error: 'the agent returned no JSON report' });
      const result = normalizeAudit(root, answer);
      try { await rects(root, result.findings); } catch { /* the findings stay, with no boxes */ }
      return writeReport(root, { ...base, status: 'done', endedAt: now().toISOString(), costUsd: r.costUsd ?? null, ...result });
    } catch (e) {
      return writeReport(root, { ...base, status: 'failed', endedAt: now().toISOString(), error: String(e?.message || e) });
    } finally { running.delete(path); }
  })();
  running.set(path, done);
  return { started: true, report, done };
}
