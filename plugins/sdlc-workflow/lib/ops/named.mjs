// Every operation of the registry is named where an agent learns it: in a reference or the skill,
// or in the prompt of a driver. An operation that no agent calls by hand (the engine of another
// operation, a call of a hook or a driver) is marked internal in lib/ops/registry.mjs INTERNAL,
// with its reason. lint:drift holds both to the registry.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { INTERNAL, registry } from './registry.mjs';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const words = (s) => esc(s).replace(/ /g, '\\s+');

function filesUnder(dir, keep) {
  const out = [];
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (keep(p)) out.push(p);
    }
  };
  walk(dir);
  return out;
}

/** The texts where an agent learns an operation: the references, the skill and the driver sources. */
export function namingTexts(root) {
  const wf = join(root, 'skills', 'wf');
  return [
    ...filesUnder(join(wf, 'reference'), (p) => p.endsWith('.md')),
    join(wf, 'SKILL.md'),
    // The built yolo.js is the join of its modules; the modules are read once.
    ...filesUnder(join(wf, 'workflows'), (p) => /\.m?js$/.test(p) && !/[\\/]workflows[\\/]yolo\.js$/.test(p)),
  ].map((file) => ({ file, text: readFileSync(file, 'utf8') }));
}

/**
 * Whether `op` is named in `texts`: as its words (`records push`, `"op": "records push"`), as the
 * line of its sibling script (`campaign.mjs" digest`), or after the placeholder of that script
 * (`<cmd> digest`, `<o> take-over`) or as its verb in backticks (`probe-open`) in a reference of
 * that script (campaign*.md, orchestrate/*.md).
 */
export function isNamed(op, texts) {
  const [first, ...rest] = op.split(' ');
  const plain = new RegExp(`(^|[^\\w-])${words(op)}(?![\\w-])`, 'm');
  const script = rest.length ? new RegExp(`${esc(first)}\\.mjs"?\\s+${words(rest.join(' '))}(?![\\w-])`, 'm') : null;
  const cmd = rest.length ? new RegExp(`<[a-z-]+>"?\\s+${words(rest.join(' '))}(?![\\w-])`, 'm') : null;
  const verb = rest.length ? new RegExp(`\`${words(rest.join(' '))}[\` ]`, 'm') : null;
  const ofScript = (file) => file.replace(/\\/g, '/').split('/').slice(-2).some((part) => part.startsWith(first));
  return texts.some(({ file, text }) => plain.test(text) ||
    (script && script.test(text)) ||
    (cmd && ofScript(file) && (cmd.test(text) || verb.test(text))));
}

/** The problems: an operation named nowhere and not internal, and an INTERNAL entry with no reason or no operation. */
export function namingProblems(root) {
  const texts = namingTexts(root);
  const ops = registry();
  const out = [];
  for (const op of ops.keys()) {
    if (Object.hasOwn(INTERNAL, op)) continue;
    if (!isNamed(op, texts)) out.push(`${op} is named in no reference and no driver: name it where an agent needs it, or mark it internal in lib/ops/registry.mjs INTERNAL with its reason`);
  }
  for (const [op, why] of Object.entries(INTERNAL)) {
    if (!ops.has(op)) out.push(`INTERNAL names ${op}, which is no operation`);
    else if (typeof why !== 'string' || !why.trim() || why.includes('\n')) out.push(`INTERNAL ${op} needs a one-line reason`);
  }
  return out;
}
