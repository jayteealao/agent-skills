# Findings-ledger contract (shared)

This file is the single source for the **findings ledger** of a workflow. Three sources write
to it: the review stage (`review/_stage.md`), the audit intake mode (`intake/audit.md`) and the
PR-comment triage of handoff (`handoff/_pr-triage.md`). All three cite this file. None of them
restates it. A compressed audit slice does **not** write to the ledger: `_compressed-slice.md`
makes a slice-mode run one-shot, and the slice body says so.

The ledger exists so a re-run never loses history: prior findings keep their identity, cleared
findings are marked rather than deleted, and a reader can always distinguish what was
deliberately deferred from what was never seen.

## The ledger file

The ledger is `<wf-dir>/findings.yaml`. Only `wf.mjs findings` writes it. Never
edit `findings.yaml` by hand, and never copy its rows into a second ledger.

| Command | What it does |
|---|---|
| `wf_run { "op": "findings add", "slug": "<slug>", "source": "<s>", "dimensions": "<a,b>", "found": "<the JSON>" }` (CLI: `wf.mjs findings add <root> <slug> <found.json> --source <s> [--slice <x>] --dimensions <a,b> [--files <a,b>]`) | Merges the findings of one run by the merge law below. |
| `wf_run { "op": "findings set", "slug": "<slug>", "id": "<id>", "status": "<status>" }` (CLI: `wf.mjs findings set <root> <slug> <id> <status> [--reason <r>] [--commit <sha>] [--decision <D-id>] [--refuted-by <refuter>]`) | Records a triage decision or a fix outcome on one entry. `--commit` names the commit of a fix step. `--decision` dismisses a finding that goes against a live answer, steer or approval of the person. `--refuted-by` dismisses, with `--reason`, a finding that a refuter refuted against the code. |
| `wf_read { "slug": "<slug>", "items": [{ "op": "findings table" }] }` (CLI: `wf.mjs findings table <root> <slug> [--source <s>] [--slice <x>]`) | Prints the verdict and the findings table of a review file. |
| `wf_read { "slug": "<slug>", "items": [{ "op": "findings metrics" }] }` (CLI: `wf.mjs findings metrics <root> <slug> [--source <s>] [--slice <x>]`) | Prints the verdict, `commands-run` and the `metric-*` fields of a review file. |
| `wf_read { "slug": "<slug>", "items": [{ "op": "findings list" }] }` (CLI: `wf.mjs findings list <root> <slug> [--open] [--json]`) | Prints the entries. |

`<s>` is `review`, `audit`, `pr-bot` or `packet`. A run with no `--slice` is a run of the whole work
packet. `found.json` is `{ "dimensions": [...], "affectedFiles": [...], "findings": [...], "cleared": [...] }`.
`cleared` holds `{ "id", "reason" }` for each open finding that a scout checked again and found gone.
`affectedFiles` (or `--files`) is the scope of the run: the files of the work packet. The merge
drops a finding in any other file and counts it as `out-of-scope` in the `runs` entry. Each finding has
`dimension` (required: a finding with no dimension is refused), `severity` (BLOCKER, HIGH, MED, LOW or NIT), `file`, `line`, `issue`, and can have
`confidence`, `evidence`, `fix`, `key`, `preExisting`, `refuted` (the refuter's reason),
`changesAcceptance`, `needsRuntimeEvidence` (the experiment that settles the finding) and `rule` (the project rule whose check it breaks). Write `found.json` to `<wf-dir>/.draft/found.json`; the next run
replaces it. `dimensions` names every dimension that the run checked, also the clean ones: a
dimension that is not named clears nothing.

## The merge law

`wf_run { "op": "findings add" }` (CLI: `wf.mjs findings add`) applies these rules. They are in code so that no writer can skip one.

1. **Within-run dedupe.** Two findings of one run are one finding only when they have the same
   dimension, the same place (the same key, or the same file within 3 lines) and the same issue
   (the same words, or issue words that overlap by 0.6 or more). It keeps the higher severity
   and the other wording in `also-issues`. Two issues on one line are two rows, and so is a
   finding of another dimension at the same line.
2. **Re-surfaced finding.** A finding that matches an entry (the same source, scope and key, or
   the same file within 3 lines) keeps the entry's `id` and `surfaced-at`. `last-seen-at`
   moves, and so do `file` and `line`: the next run matches the entry where this run saw it. A
   `resolved`, `refuted` or `fixed` entry opens again and counts `reopened`. A `fixed` entry
   that a run finds again means that the fix did not hold: it opens, counts in the verdict
   again, and keeps the fix in `fixed-before` (`fixed-at`, `commit`, `reopened-at`).
3. **Net-new finding.** A finding with no match gets the next ID of its dimension prefix (the
   first three letters, upper case). An ID is never used again. The status is `open`, or
   `refuted` when the refuter refuted it.
4. **Resolve-sweep.** An `open` entry of the same source and scope, in a dimension that the run
   checked, that the run did not find again, becomes `resolved` only on evidence:
   - its scout listed it under `cleared` of `found.json`, with the reason it is gone; or
   - `git diff` from the commit at its `last-seen-at` to `HEAD` changes its file within 3 lines
     of its line, or removes the file.

   Otherwise it stays `open` and gets `unconfirmed-at`: a scout that missed a defect clears
   nothing. The command prints the ids that were not confirmed. An entry of a dimension that the
   run did not check stays as it is. A packet run resolves nothing.
5. **Triage decisions persist.** A run never changes `deferred`, `dismissed`, `could-not-fix`
   or `kept-by-person`. `fixed` is a claim, not a decision: it holds until a run finds the
   finding again (rule 2). Only `wf_run { "op": "findings set" }` (CLI: `wf.mjs findings set`) sets a triage status. A
   `deferred`, `dismissed`, `could-not-fix` or `kept-by-person` status needs a reason;
   `findings set` refuses `dismissed` and `kept-by-person` without `--decision`, a live answer of
   the person. A `dismissed` with `--refuted-by <refuter>` needs no person, unless the person
   kept or approved the finding. It refuses `resolved` and `refuted`, which only a review run writes.
6. **One `runs` entry per run**, with the dimensions, the raw count and the verdict.
7. **No row is deleted.** A refuted finding stays with the refuter's reason.

The verdict counts the open findings (status `open`, `deferred` or `could-not-fix`) that the
change made. A pre-existing finding is debt and is not a verdict input:

- An open BLOCKER → `dont-ship`.
- An open HIGH or MED, and no BLOCKER → `ship-with-caveats`.
- Otherwise → `ship`.

The severity counts of `findings metrics` (`metric-findings-blocker` to `-nit`) count the
change's own open findings; `metric-findings-pre-existing` counts the rest, so the six add up
to `metric-findings-total`.

## Packet findings

An audit of a work packet (a gap that its slices do not cover) is a packet finding, not a steer: `wf_run { "op": "findings add", "slug": "<slug>", "source": "packet", "found": "<the JSON>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" findings add "<root>" <slug> <wf-dir>/.draft/found.json --source packet`). A packet run adds and finds again, and never resolves an earlier packet finding. The person approves them in one call when they are work of the packet: `wf_person { "op": "findings approve", "slug": "<slug>", "all": true }`; each one then keeps the person's weight. The slice stage places each one (`findings place`): on a slice, whose brief lists it under Packet findings of this slice, on a later packet, or dropped with a reason. A finding with the person's weight leaves the packet only on an answer of the person.

## A fix that changes an acceptance check

When the fix of a finding changes an acceptance check of the slice, or a confirmed design board
or `02c-craft.md` line, set `changesAcceptance: true` on the finding. The review does not ask
the person. It applies the fix and rewrites the check and the plan step in the same fix step,
per rule 5 of [_decisions.md](_decisions.md). When the fix goes against a decision of the person,
the review dismisses the finding with `wf_run { "op": "findings set", "slug": "<slug>", "decision": "<D-id>", "id": "<id>", "status": "dismissed" }` (CLI: `wf.mjs findings set "<root>" <slug> <id> dismissed --decision <D-id>`).

## The review file

A review file (`07-review.md`, or `07-review-<slice>.md` for a per-slice run) is written
**whole** on every run, from the ledger, as a draft that you put per [_records.md](_records.md). Take the table from `wf_read { "items": [{ "op": "findings table" }] }` (CLI: `wf.mjs findings table`) and the
frontmatter metrics from `wf_read { "items": [{ "op": "findings metrics" }] }` (CLI: `wf.mjs findings metrics`). Do not merge into the old file and do not
edit rows in place: the ledger, not the file, keeps the history.

## What the law protects

- **Identity** — a finding's `id` and `surfaced-at` survive every re-run, so triage decisions
  and cross-run references stay attached to the same defect.
- **Honest clearing** — `resolved` is earned only by a re-run of the same dimension that no
  longer surfaces the finding, and gives evidence that it is gone: a clear with a reason, or a
  change to its lines. Deleting a row, skipping a dimension, missing the finding, or rewriting
  the file cannot clear anything.
- **Legible coverage** — because refuted and resolved rows are kept, a reader can tell a
  surface that was checked and found clean from a surface that was never read.
