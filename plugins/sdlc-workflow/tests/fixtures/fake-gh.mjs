// A fake gh for the tests: it logs each call to FAKE_GH_LOG and answers the few commands that
// the scripts run. `stack init|add <b>` create the branch with git, as gh-stack does.
//
// With FAKE_GH_STATE (a JSON file) it keeps PRs: `pr create` opens #1, #2, ... by head branch,
// `pr list --head` finds them, `pr view <n>` gives the stored PR, `pr ready`, `pr edit --base`
// and `pr merge` change it. A test sets a PR's checks by writing the file.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
if (process.env.FAKE_GH_LOG) appendFileSync(process.env.FAKE_GH_LOG, `${JSON.stringify(args)}\n`);
const [a, b, c] = args;
const say = (s) => process.stdout.write(`${s}\n`);
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : null; };
const STATE = process.env.FAKE_GH_STATE ?? null;
const load = () => (STATE && existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { prs: {} });
const save = (s) => writeFileSync(STATE, JSON.stringify(s, null, 2));
const headOid = (branch) => { try { return execFileSync('git', ['rev-parse', `refs/heads/${branch}`], { encoding: 'utf8' }).trim(); } catch { return null; } };

if (a === 'auth' && b === 'status') process.exit(0);
if (STATE && a === 'pr') {
  const s = load();
  if (b === 'create') {
    const n = Object.keys(s.prs).length + 1;
    const head = flag('head');
    s.prs[n] = { number: n, url: `https://github.com/o/r/pull/${n}`, state: 'OPEN', isDraft: args.includes('--draft'), headRefName: head, baseRefName: flag('base'), headRefOid: headOid(head), mergeable: 'MERGEABLE', statusCheckRollup: s.checks ?? [] };
    save(s);
    say(s.prs[n].url);
    process.exit(0);
  }
  if (b === 'list') {
    const head = flag('head');
    say(JSON.stringify(Object.values(s.prs).filter((p) => p.headRefName === head && p.state === 'OPEN').map((p) => ({ number: p.number, url: p.url }))));
    process.exit(0);
  }
  const pr = s.prs[c];
  if (!pr) { process.stderr.write(`no pull request ${c}\n`); process.exit(1); }
  if (b === 'view') { say(JSON.stringify({ ...pr, headRefOid: headOid(pr.headRefName) ?? pr.headRefOid })); process.exit(0); }
  if (b === 'ready') pr.isDraft = false;
  else if (b === 'edit' && flag('base')) pr.baseRefName = flag('base');
  else if (b === 'merge') {
    if (process.env.FAKE_GH_MERGE_FAIL) { process.stderr.write('merge refused\n'); process.exit(1); }
    pr.state = 'MERGED';
  }
  save(s);
  process.exit(0);
}
if (a === 'pr' && b === 'list') say('[]');
else if (a === 'pr' && b === 'create') say('https://github.com/o/r/pull/7');
else if (a === 'pr' && b === 'view') say(process.env.FAKE_GH_PR ?? '{"state":"MERGED","headRefName":"feat/x"}');
else if (a === 'issue' && b === 'create') say(process.env.FAKE_GH_ISSUE ?? 'https://github.com/o/records/issues/5');
else if (a === 'repo' && b === 'view') say(process.env.FAKE_GH_REPO ?? '{"nameWithOwner":"o/r","defaultBranchRef":{"name":"main"},"mergeCommitAllowed":true,"squashMergeAllowed":true,"rebaseMergeAllowed":false,"deleteBranchOnMerge":false}');
else if (a === 'api' && /\/rules\/branches\//.test(b)) say(process.env.FAKE_GH_RULES ?? '[]');
else if (a === 'api' && /\/protection$/.test(b)) process.exit(1);
else if (a === 'stack' && (b === 'init' || b === 'add')) execFileSync('git', ['switch', '-q', '-c', c], { stdio: 'ignore' });
else if (a === 'stack') process.exit(0);
process.exit(0);
