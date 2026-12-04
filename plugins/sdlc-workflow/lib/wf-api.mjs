/**
 * The wf library: the record operations of the CLI as functions, for the code of the MCP tools
 * wf_query and wf_run (lib/ops/code-host.mjs). The CLI and the library call the same functions
 * (lib/wf-ops.mjs, lib/wf-status.mjs, lib/decisions.mjs, lib/findings.mjs, lib/board-ops.mjs)
 * and the same step after a change (lib/after-change.mjs), so neither door has a rule that the
 * other door lacks. `wf.help(name)` in the code gives the functions of this header.
 *
 * API:
 *   wf.records.get(name)
 *             the frontmatter and the body of one record, or null. `index` names 00-index.md;
 *             each name may leave out .md and the number, or be a stage name (`implement`), and
 *             a name that fits several records throws with the list
 *             Example: const { frontmatter } = wf.records.get('index')
 *   wf.records.getMany(names)
 *             several records in one call, by their file names
 *             Example: const docs = wf.records.getMany(['06-verify-api', '06-verify-ui'])
 *   wf.records.fields(name, keys)
 *             only the frontmatter fields `keys` of a record; `a.b` reads a field of a map
 *             Example: wf.records.fields('06-verify-api', ['result', 'convergence'])
 *   wf.records.section(name, heading)
 *             the text under one ## heading of the body of a record
 *             Example: wf.records.section('04-plan-api', 'Steps')
 *   wf.records.field(name, path)
 *             one value of a record, by a path of record set
 *             Example: wf.records.field('03-slice', 'slices[api].status')
 *   wf.records.outline(name)
 *             the fields and the ## headings of a record, with the size of each in bytes
 *             Example: wf.records.outline('07-review').sections.map((s) => s.heading)
 *   wf.records.list()
 *             the names of the records of the workflow
 *             Example: wf.records.list().filter((n) => n.startsWith('06-verify-'))
 *   wf.records.set(name, path, value)
 *             change one field with a path form of record set; `list+` appends, `list-` removes
 *             Example: wf.records.set('03-slice', 'slices[api].status', 'in-progress')
 *   wf.records.put(name, { frontmatter, body })
 *             write a whole record with the checks of record put
 *             Example: wf.records.put('07-review', { frontmatter, body: '# Review\n' })
 *   wf.records.edit(name, change)
 *             change a body in place with the checks of record put: { section, text } replaces
 *             the text under one ## heading; { replace, with } replaces one exact text
 *             Example: wf.records.edit('05-implement-api', { replace: '- [ ] AC-2', with: '- [x] AC-2' })
 *   wf.records.draft(name)
 *             write the record as a draft in the local .draft/ folder, and return its path
 *             Example: const path = wf.records.draft('04-plan-api')
 *   wf.decisions.add(entry)
 *             record one answer or decision as decide add does; an answer settles its question
 *             Example: wf.decisions.add({ kind: 'answer', key: 'auth', question: 'Which auth?', answer: 'OAuth', by: 'person' })
 *   wf.decisions.addMany(entries)
 *             record several answers or decisions
 *             Example: wf.decisions.addMany(answers)
 *   wf.decisions.list({ all, slice, packet, by, kind })
 *             the live decisions in a scope; `all` gives every entry, also the superseded ones
 *             Example: wf.decisions.list({ slice: 'api' })
 *   wf.decisions.answered(keys)
 *             for each key, the decision that answers it, or null
 *             Example: wf.decisions.answered(['auth', 'storage'])
 *   wf.findings.list({ source, slice, open })
 *             the findings of the ledger; `open` keeps the findings that are not closed
 *             Example: wf.findings.list({ open: true })
 *   wf.findings.add(found, { source, slice, dimensions, run, files, cleared })
 *             merge one run of findings into the ledger; `files` is the work packet, and a
 *             finding in another file is dropped and listed in `outOfScope`; an open finding
 *             that the run did not find again resolves only when `cleared` names it ({ id, reason })
 *             or its lines changed, else it stays open and is listed in `unconfirmed`
 *             Example: wf.findings.add([{ dimension: 'correctness', severity: 'HIGH', issue: 'x' }], { source: 'review' })
 *   wf.findings.set(id, { status, reason, commit, decision, refutedBy })
 *             change the status of one finding
 *             Example: wf.findings.set('COR-1', { status: 'fixed', commit: '5fb0c03' })
 *   wf.status.summary()
 *             where the workflow stands, as status --brief prints it (async)
 *             Example: const s = await wf.status.summary()
 *   wf.steps.where(slice)
 *             the steps of the plan of a slice: done, current, next (read only)
 *             Example: wf.steps.where('api').next
 *   wf.board.items({ thread })
 *             the items of the brainstorm board
 *             Example: wf.board.items({ thread: 't1' })
 *   wf.board.add(kind, entries)
 *             add items, threads or areas to the board
 *             Example: wf.board.add('item', { key: 'i9', thread: 't1', text: 'x' })
 *   wf.board.move(keys, to, { newThread })
 *             move items to a thread, or to a new thread
 *             Example: wf.board.move(['i1', 'i2'], null, { newThread: { key: 't9', name: 'Sync' } })
 *             (or wf.board.move(['i1', 'i2'], 't9', { newThread: { name: 'Sync' } }))
 *   wf.board.regroup(threads, area)
 *             put threads in an area
 *             Example: wf.board.regroup(['t1', 't2'], 'a1')
 *   wf.board.remove(keys)
 *             remove items from the board
 *             Example: wf.board.remove(['i4'])
 *   open(slug)
 *             the same object for another workflow of the project
 *             Example: const other = open('add-tags')
 */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterChange } from './after-change.mjs';
import { boardAdd, boardItems, boardMove, boardRegroup, boardRemove } from './board-ops.mjs';
import { answeredBy, decisionsOf, liveDecisions } from './decisions.mjs';
import { OPEN_STATUSES, mergeRun, readLedger, setStatus, updateLedger, writeLedger } from './findings.mjs';
import { touchedSince } from './findings-evidence.mjs';
import { noteAnswer } from './github-layer.mjs';
import { getPath, parseSetArg } from './record-path.mjs';
import { putChecked } from './record-put.mjs';
import { DRAFT_DIR, draftPath, listDocs, outlineOf, readDoc, sectionText } from './records.mjs';
import { runDir, workflowDir } from './records-root.mjs';
import { ensureRunFolder } from './run-files.mjs';
import { lastSlice, stepCheckout, whereOf } from './steps.mjs';
import { checkDismissDecision, decideAdd, editRecord, noRecord, pick, recordName as plainName, resolveRecord, setRecordPaths } from './wf-ops.mjs';
import { statusBrief, stepGit } from './wf-status.mjs';
import { stringify as stringifyYaml } from './yaml.mjs';
import { appendRecord, writeFileAtomic } from './atomic-write.mjs';

/** The run log of the scripts, in the run folder of each workflow (<root>/.ai/run/<slug>/); it stays on this machine. */
export const API_LOG = '.api-log.jsonl';

const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

// ---------------------------------------------------------------- the snapshot of a run

// The evidence folders hold run output, and the drafts are local: no API call writes them.
const skipped = (name) => name === DRAFT_DIR || /evidence$/.test(name);

function filesOf(dir, rel = '', into = new Map()) {
  if (!existsSync(join(dir, rel))) return into;
  for (const e of readdirSync(join(dir, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (skipped(e.name)) continue;
    if (e.isDirectory()) filesOf(dir, r, into);
    else if (e.isFile()) into.set(r, readFileSync(join(dir, r)));
  }
  return into;
}

/** The paths whose bytes differ between two listings of a folder: changed, new or gone. */
function changedPaths(before, after) {
  const out = new Set();
  for (const [r, bytes] of after) if (!before.get(r)?.equals(bytes)) out.add(r);
  for (const r of before.keys()) if (!after.has(r)) out.add(r);
  return out;
}

const same = (a, b) => (a == null || b == null ? a == null && b == null : a.equals(b));

/**
 * Put the files that the run wrote back as the snapshot has them; a file that another session
 * wrote meanwhile stays. `touched` lists the paths of the run's own writes; without it, every
 * file goes back. `last` maps each touched path to the bytes that the run wrote last (null: it
 * removed the file): a path that holds other bytes now was written by another writer after the
 * run, so it stays, and its path goes to `kept`. Returns true when a file changed.
 */
function restore(dir, snap, touched = null, last = null, kept = []) {
  let changed = false;
  const theirs = (r) => {
    if (!last?.has(r)) return false;
    const file = join(dir, r);
    const now = existsSync(file) && statSync(file).isFile() ? readFileSync(file) : null;
    if (same(now, last.get(r))) return false;
    kept.push(r);
    return true;
  };
  for (const r of filesOf(dir).keys()) if (!snap.has(r) && (!touched || touched.has(r)) && !theirs(r)) { rmSync(join(dir, r), { force: true }); changed = true; }
  for (const [r, bytes] of snap) {
    if (touched && !touched.has(r)) continue;
    if (theirs(r)) continue;
    const file = join(dir, r);
    if (existsSync(file) && statSync(file).isFile() && readFileSync(file).equals(bytes)) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileAtomic(file, bytes);
    changed = true;
  }
  return changed;
}

function differs(dir, snap) {
  const now = filesOf(dir);
  if (now.size !== snap.size) return true;
  for (const [r, bytes] of now) if (!snap.get(r)?.equals(bytes)) return true;
  return false;
}

// ---------------------------------------------------------------- the API object

/**
 * The API of one workflow. `hooks.before(slug, dir)` runs before each write, and
 * `hooks.log(entry)` gets one entry for each operation; a code run uses them for the
 * snapshot and the run log. Without hooks, each write applies at once.
 */
export function openWorkflow(root, slug, hooks = {}) {
  const projectRoot = resolve(root);
  const dir = workflowDir(projectRoot, slug);
  if (!slug || !existsSync(dir)) throw new Error(`wf: no workflow folder ${dir}`);
  const log = (op, record = null, keys = [], write = false) => hooks.log?.({ slug, op, record, keys, write });
  const read = (op, record, keys, fn) => { const r = fn(); log(op, record, keys); return r; };
  const write = (op, record, keys, fn) => {
    hooks.before?.(slug, dir);
    try {
      const r = fn();
      log(op, record, keys, true);
      return r;
    } catch (e) {
      e.wfOp = `${op}${record ? ` ${record}` : ''}`;
      throw e;
    } finally {
      hooks.after?.(slug, dir);
    }
  };
  const recordName = (name) => resolveRecord(dir, name);
  const doc = (name) => readDoc(dir, recordName(name)) ?? null;
  const must = (name) => {
    const d = doc(name);
    if (!d) throw new Error(noRecord(name, slug, dir));
    return d;
  };

  const records = {
    get: (name) => read('records.get', recordName(name), [], () => doc(name)),
    getMany: (names) => read('records.getMany', null, names.map(recordName), () => Object.fromEntries(names.map((n) => [recordName(n), doc(n)]))),
    fields: (name, keys) => read('records.fields', recordName(name), keys, () => {
      const d = doc(name);
      if (!d) throw new Error(noRecord(name, slug, dir));
      return pick(d.frontmatter ?? {}, keys);
    }),
    section: (name, heading) => read('records.section', recordName(name), [], () => sectionText(must(name).body, heading)),
    field: (name, path) => read('records.field', recordName(name), [String(path)], () => getPath(must(name).frontmatter ?? {}, String(path))),
    outline: (name) => read('records.outline', recordName(name), [], () => outlineOf(must(name))),
    list: () => read('records.list', null, [], () => listDocs(dir)),
    set: (name, path, value) => write('records.set', recordName(name), [String(path)], () => {
      // `list+` and `list-` are the append and the remove of `list+=v` and `list-=v`; the
      // placeholder value is replaced, so the value is never read as YAML.
      // With no value, the path is a whole CLI form (`list+=v`, `a.b=v`): its value is parsed as
      // the CLI parses it. A form with no value is refused, never written as null.
      let change;
      if (value === undefined && /^[^=+-][^=]*?(\+=|-=|=)/.test(String(path))) change = parseSetArg(String(path));
      else if (value === undefined && /[+-]$/.test(String(path))) throw new Error(`wf.records.set: ${path} needs a value: wf.records.set(name, '${path}', <value>), or one string '${path}=<value>'`);
      else { change = parseSetArg(`${path}=x`); change.value = value === undefined ? null : value; }
      return setRecordPaths(dir, recordName(name), [change], { slug, root: projectRoot }).frontmatter;
    }),
    // A put may write a new record, so its name is never matched to another record.
    put: (name, { frontmatter, body = '' }) => write('records.put', plainName(name), Object.keys(frontmatter ?? {}), () => {
      const n = plainName(name);
      const tmp = mkdtempSync(join(tmpdir(), 'wf-put-'));
      try {
        const path = join(tmp, n);
        writeFileSync(path, `---\n${stringifyYaml(frontmatter ?? {})}\n---\n${body}`);
        const r = putChecked(dir, path, { root: projectRoot });
        if (r.errors.length) throw new Error(`record put: refused ${r.name}: ${r.errors.join('; ')}`);
        return { name: r.name, file: r.file, ...(r.warnings?.length ? { warnings: r.warnings } : {}) };
      } finally { rmSync(tmp, { recursive: true, force: true }); }
    }),
    edit: (name, change) => write('records.edit', recordName(name), [], () => {
      const r = editRecord(dir, recordName(name), change ?? {}, { slug, root: projectRoot });
      if (r.errors.length) throw new Error(`record edit: refused ${r.name}: ${r.errors.join('; ')}`);
      return { name: r.name, file: r.file };
    }),
    draft: (name) => read('records.draft', recordName(name), [], () => {
      const d = doc(name);
      if (!d) throw new Error(noRecord(name, slug, dir));
      const path = draftPath(dir, recordName(name));
      mkdirSync(dirname(path), { recursive: true });
      writeFileAtomic(path, `---\n${stringifyYaml(d.frontmatter ?? {})}\n---\n${d.body ?? ''}`);
      return path;
    }),
  };

  const answers = [];
  const decisions = {
    add: (entry) => write('decisions.add', 'decisions.yaml', [entry?.key].filter(Boolean), () => {
      const r = decideAdd(dir, entry ?? {});
      if (r.entry.answer && ['answer', 'approval', 'try-out', 'delegate'].includes(r.entry.kind)) answers.push({ question: r.entry.question ?? null, answer: r.entry.answer, by: r.entry.by ?? null });
      return r;
    }),
    addMany: (entries) => entries.map((e) => decisions.add(e)),
    list: ({ all = false, slice, packet, files, by = null, kind = null } = {}) => read('decisions.list', 'decisions.yaml', [], () => {
      const list = decisionsOf(dir, { all });
      return all ? list : liveDecisions(list, { slice, packet, files }, { by, kind });
    }),
    answered: (keys) => read('decisions.answered', 'decisions.yaml', [keys].flat(), () => {
      const list = decisionsOf(dir);
      return Object.fromEntries([keys].flat().map((k) => [k, answeredBy(list, k, {}) ?? null]));
    }),
  };

  const findings = {
    list: ({ source = null, slice = null, open = false } = {}) => read('findings.list', 'findings.yaml', [], () => readLedger(dir).findings
      .filter((f) => (!source || f.source === source) && (slice == null || f.slice === slice) && (!open || OPEN_STATUSES.has(f.status)))),
    // An entry that the run did not find again resolves only when `cleared` names it or its lines changed.
    add: (found, { source = 'review', slice = null, dimensions = [], run = null, files = null, cleared = [] } = {}) => write('findings.add', 'findings.yaml', [], () => {
      const evidence = source === 'packet' ? {} : { cleared: Array.isArray(cleared) ? cleared : [], touched: touchedSince(stepCheckout(projectRoot)) };
      return updateLedger(dir, (ledger) => {
        const r = mergeRun(ledger, found, { source, slice, dimensions, run, files, ...evidence });
        writeLedger(dir, r.ledger);
        return { added: r.added, resurfaced: r.resurfaced, resolved: r.resolved, unconfirmed: r.unconfirmed, outOfScope: r.outOfScope, verdict: r.verdict };
      });
    }),
    set: (id, { status, reason = null, commit = null, decision = null, refutedBy = null } = {}) => write('findings.set', 'findings.yaml', [id], () => {
      if (decision) checkDismissDecision(dir, decision, 'findings.set');
      return updateLedger(dir, (ledger) => {
        const e = setStatus(ledger, id, status, reason, { commit, decision, refutedBy });
        writeLedger(dir, ledger);
        return e;
      });
    }),
  };

  const status = { summary: async () => { const r = await statusBrief(projectRoot, slug); log('status.summary'); return r; } };

  const steps = {
    where: (slice = null) => read('steps.where', slice, [], () => {
      const target = slice ?? lastSlice(dir);
      return target ? whereOf(dir, target, stepGit(projectRoot, dir)) : { slice: null };
    }),
  };

  const board = {
    items: ({ thread = null } = {}) => read('board.items', 'board', [], () => boardItems(dir, { thread })),
    add: (kind, entries) => write('board.add', 'board', [kind], () => boardAdd(dir, kind, entries)),
    // move(keys, 'sync', { newThread: { name } }): the key of a new thread may come as `to`.
    move: (keys, to, { newThread = null } = {}) => {
      const fresh = newThread && !newThread.key && typeof to === 'string' ? { ...newThread, key: to } : newThread;
      return write('board.move', 'board', keys, () => boardMove(dir, keys, fresh ? null : to, { newThread: fresh }));
    },
    regroup: (threads, area) => write('board.regroup', 'board', threads, () => boardRegroup(dir, threads, area)),
    remove: (keys) => write('board.remove', 'board', keys, () => boardRemove(dir, keys)),
  };

  return { slug, dir, records, decisions, findings, status, steps, board, answersOf: () => answers.slice() };
}

// ---------------------------------------------------------------- a run of code

/**
 * Run `fn`, `async ({ wf, open }) => value`, with all or
 * nothing: the first write to each workflow takes a snapshot of its folder; when the script
 * throws, or with `dryRun`, every folder goes back to its snapshot. When the script returns,
 * `afterChange` runs once for each workflow that changed: one commit each. Each operation gets
 * a line in the run log. A file that another writer changed after the run wrote it is not put
 * back; `kept` names it. Returns `{ ok, value, error, failedOp, ops, changed, applied, kept? }`.
 */
export async function runScript(root, fn, { slug = null, dryRun = false, warn } = {}) {
  const projectRoot = resolve(root);
  const snaps = new Map();
  const ops = [];
  const opened = new Map();
  // The paths that the operations of this run wrote, by workflow: a restore puts back only these.
  const touched = new Map();
  // The bytes that the run wrote last to each of those paths, so a restore keeps a later write of another writer.
  const last = new Map();
  const beforeOp = [];
  const hooks = {
    before: (s, dir) => {
      if (!snaps.has(s)) snaps.set(s, { dir, files: filesOf(dir) });
      beforeOp.push(filesOf(dir));
    },
    after: (s, dir) => {
      const pre = beforeOp.pop();
      if (!pre) return;
      const set = touched.get(s) ?? new Set();
      const mine = last.get(s) ?? new Map();
      const post = filesOf(dir);
      for (const r of changedPaths(pre, post)) { set.add(r); mine.set(r, post.get(r) ?? null); }
      touched.set(s, set);
      last.set(s, mine);
    },
    log: (e) => ops.push({ at: nowIso(), ...e }),
  };
  const open = (s) => {
    if (!opened.has(s)) opened.set(s, openWorkflow(projectRoot, s, hooks));
    return opened.get(s);
  };
  let value;
  let error = null;
  let failedOp = null;
  try {
    value = await fn({ wf: slug ? open(slug) : null, open });
  } catch (e) {
    error = e;
    failedOp = e?.wfOp ?? null;
  }
  const apply = !error && !dryRun;
  const changed = [];
  const kept = [];
  for (const [s, { dir, files }] of snaps) {
    if (!apply) {
      const theirs = [];
      restore(dir, files, touched.get(s) ?? new Set(), last.get(s), theirs);
      kept.push(...theirs.map((r) => `${s}/${r}`));
      continue;
    }
    if (differs(dir, files)) changed.push(s);
  }
  for (const s of changed) {
    for (const a of opened.get(s)?.answersOf() ?? []) {
      try { noteAnswer(projectRoot, s, a); } catch { /* the layer queue is not the change */ }
    }
    afterChange(projectRoot, s, { label: `${s}: a code run`, ...(warn ? { warn } : {}) });
  }
  // The log names the fields of each operation, not their values.
  const bySlug = new Map();
  for (const o of ops) bySlug.set(o.slug, [...(bySlug.get(o.slug) ?? []), o]);
  for (const [s, list] of bySlug) {
    const file = join(runDir(projectRoot, s), API_LOG);
    try {
      ensureRunFolder(dirname(file));
      appendRecord(file, list.map((o) => JSON.stringify({ ...o, applied: apply })).join('\n').concat('\n'));
    } catch { /* the log is not the change */ }
  }
  return { ok: !error, value, error, failedOp, ops, changed, applied: apply, ...(kept.length ? { kept } : {}) };
}
