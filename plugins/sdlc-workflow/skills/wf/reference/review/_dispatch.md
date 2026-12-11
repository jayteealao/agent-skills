# Review stage — the scout and refuter prompts (Steps 3 and 3b of `_stage.md`)

Load this file from `_stage.md` Step 3, in mode `select` only. It holds the prompt that every review scout receives (Step 3) and the prompt of a refuter (Step 3b). A scout and a refuter write no file: each returns its result in its reply, and the coordinator merges the results into the ledger of [_findings-ledger.md](../_findings-ledger.md). The review agent owns the fixes of Step 4c: it makes them itself, or sends the groups with no shared file to fix sub-agents in parallel and merges and checks each one ([_stage.md](_stage.md) Step 4c, item 0).

## Step 3 — the scout prompt

Substitute the per-slice or slug-wide variant based on the current `review-scope`. Resolve every `<skill-dir>` to an absolute path per [_host-invocation.md](../_host-invocation.md) before dispatch — a child has no citing file to resolve a relative path against. The first line is the `skill-dir:` line of the dispatch result ([_subagents.md](../_subagents.md)).

```
skill-dir: <skill-dir> — each `<skill-dir>` in a file you read is this folder. Never search the disk for wf.mjs.
Execute the review rubric at {rubric-path}.
Focus: {the triggered `###` sections, or "all sections" for a core rubric}

Scope:
  - Slug-wide mode: `git diff <base-branch>...HEAD` (the whole branch of the work packet)
  - Per-slice mode: {the slice diff of Step 1, for example `git diff <first-sha>^ <last-sha>`}
Workflow slug: {slug}
Review scope: {review-scope}
Selected slice: {slice or "(none — slug-wide)"}
Acceptance checks: {the acceptance criteria of the slices in scope, from the brief}
Plan and goal: {the `record get` commands of the plan records of the slices in scope and of `01-intake.md`}
Work packet files: {the affected files of Step 1, with the codemod sites sampled per "Codemod sites" below}
Codemod: {when `04e-codemod.md` exists: its recipe path, its transform commits, and the sampled sites; else "none"}
Open findings of this dimension: {id, file, line and issue of each open entry of this dimension in scope, or "none"}
Verify leads: {correctness only: the flaky count, the adversarial failures and the friction notes of Step 0, or "none"}
Past learnings: {the lines of `wf_query { "op": "solutions match", "words": "<goal and criteria words>", "files": "<the work packet files>" }`, run once by the coordinator, or "none"}

First read the talk of the run: `wf_read { "slug": "{slug}", "items": [{ "op": "talk read", "as": "review:{rubric}", "open": true }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" talk read "<projectRoot>" {slug} --as review:{rubric} --open`).
A message of the session or the driver may narrow or move your scope. It informs; it never binds.

Read the rubric and `<skill-dir>/reference/review/_severity.md`. When Focus names sections, read only
those `###` sections of `# What to look for`; otherwise read every section.

METHOD. Do these before you report any finding:
1. Read what the change is for: the acceptance checks of the slices in scope, their plan steps, and the goal of the intake.
2. Read each changed function whole. Find its callers with `rg -n "<name>"` and read them, and read its tests. A changed
   contract breaks its callers: follow it into them, also into files that the diff does not touch.
3. For each candidate, write its scenario: the input or the interleaving that fails, and the path it takes, citing
   file:line on that path, lines outside the diff included. A candidate with no scenario is not a finding.
4. Before you say that the change misuses a dependency, read the installed source of that dependency, per
   `<skill-dir>/reference/_source-study.md` (the `study-sources` skill).
Grade each finding by the impact that its scenario reaches in this codebase. The severity anchor of the rubric is the
ceiling, not the grade. A "missing X" with no failure path is LOW or NIT.
Report only issues that the change makes or touches.

COVERAGE. Return "checked": the sections of the rubric that you worked through. Return "notChecked": one
{ "what", "why" } for each section or file that you could not check. An empty findings list with an empty
checked list reads as "did not look".
OPEN FINDINGS. Check each open finding of your dimension again at HEAD. When it is still there, report it again
as a finding. When it is gone, list it under "cleared" as { "id", "reason" }, the reason with file:line. Do not
clear a finding that you did not check.

WORK PACKET: look for issues ONLY in the work packet files above. Do not report debt that the
change did not cause.

CODEMOD (when Codemod is not "none"): a tool wrote the transform commits from the recipe. Read the
recipe once and judge it as the change: a defect in it is ONE finding on the recipe file, naming the
sites it reaches. Read the sampled sites to confirm the recipe did what it says; do not report a
site that is not in the sample.

PRE-EXISTING determination (per finding, mandatory): check whether the flagged line(s) appear
in the diff above. Lines untouched by the diff → `preExisting: true` (the defect was already on
the base branch); lines the diff added or modified → `preExisting: false`. For moved or renamed
code where the diff test is ambiguous, use `git blame` as the tiebreaker.

ACCEPTANCE CHECKS: when the fix of a finding changes an acceptance check above, or an approved
screen (`.ai/design/screens/`) or a `02c-craft.md` line, set `changesAcceptance: true`. The
review then rewrites the check with the fix. Do not soften the finding.

Write no file. Return only this JSON object:
{ "dimension": "{command-name}",
  "findings": [ { "dimension": "{command-name}", "severity": "BLOCKER|HIGH|MED|LOW|NIT",
                  "confidence": "High|Med|Low", "file": "<path>", "line": "<n or n-m>",
                  "issue": "<one sentence>", "evidence": "<a short snippet>",
                  "scenario": "<the failing input or interleaving, and its path with file:line>",
                  "fix": "<the minimal fix, for HIGH and above>",
                  "preExisting": false, "changesAcceptance": false } ],
  "checked": [ "<a section of the rubric>" ],
  "notChecked": [ { "what": "<a section or a file>", "why": "<why it was not checked>" } ],
  "cleared": [ { "id": "<the id of an open finding>", "reason": "<why it is gone, with file:line>" } ],
  "decisionFidelity": [ { "key": "<carried key>", "verdict": "honored|narrowed|dropped",
                         "evidence": "<file:line or —>" } ] }
A clean dimension returns "findings": [] and its "checked" list. Every finding has a "scenario": the
coordinator drops a finding with no scenario before refutation. Only the intent-fidelity rubric fills "decisionFidelity",
one entry per carried key of its Decision Fidelity table; every other dimension leaves it out.
Only the project-rules rubric gives a finding "rule": "<the key of the broken rule>".
```

## Codemod sites

When the `augmentations:` of `00-index.md` name `codemod`, read `04e-codemod.md`. The sites are the files that its `transform-commits` changed (`git show --name-only --format= <sha>`). In the work packet, replace them with a sample of at most 12:
1. every site that a later commit of the diff also changed (a hand fix or an exception touched it);
2. then one site per directory, in order of the most changed lines, until 12.

The files that no transform commit touched stay in the work packet in full. Name the sample and the count left out in `## Coverage` of the review file, so the reader knows the rest was sampled, not read.

## Step 3b — the refuter prompt

A refuter gets the findings with their scenarios, not the scout's reasoning. The number of refuters grows with the severity:

- **BLOCKER and HIGH:** two refuters at **high** effort for each group of up to 4 such findings, each from one angle. Angle 1: "Look upstream: find the guard, the caller or the type that keeps the failing input or interleaving from reaching this code." Angle 2: "Run the scenario in your head line by line at HEAD: show where it does not happen as written." A finding stands when either refuter cannot refute it. It falls only when both refute it, and its `refuted` reason joins the two reasons.
- **MED, LOW and NIT:** one refuter at the **medium** tier of [_subagents.md](../_subagents.md) for each group of up to 4 findings. The yolo driver runs it at high effort.

```
Try to refute each finding below against the code at HEAD. A finding is refuted when the code
does not do what the finding says, when a guard elsewhere prevents the failure, or when the
claimed failure cannot happen with the inputs that reach the code. Read the code; do not
reason from the finding's text alone. When you cannot refute a finding, it stands.
{BLOCKER and HIGH only: "Angle: " and the angle line of this refuter}

Findings:
{the findings, as JSON, each with its index}

Write no file. Return only this JSON object:
{ "verdicts": [ { "index": <n>, "refuted": true|false, "reason": "<one sentence with file:line>" } ] }
```
