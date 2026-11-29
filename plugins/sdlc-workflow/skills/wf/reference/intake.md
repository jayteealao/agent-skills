---
description: Entry-point dispatcher for the SDLC lifecycle, and the keeper of each workflow's record. Plain `/wf intake <description>` runs the default product-owner intake (stage 1 of 9: the brief, then the shape in the same run). A mode keyword routes to a compressed or standalone entry flow — `fix`, `rca`, `investigate`, `discover`, `audit`, `hotfix`, `refactor`, `update-deps`, `ideate`, `brainstorm`, `adopt`, `optimize`, `simplify`, `task`. `brainstorm` is the rubber-duck mode; `adopt` adopts work already done into the lifecycle; `audit` hunts defects in a named subsystem with no symptom, hypothesis or diff; `simplify` is read-only triage; `task` is work that is not a code change. An existing slug before a mode attaches the run as a compressed slice. Three maintenance words need a slug and change a workflow without touching built work: `amend` (whitelisted config — branch strategy, base, review scope, title, tags), `modernize` (additive schema backfill to the current plugin era) and `close` (end the workflow or one slice). With no keyword, intake may propose a mode (suggest-and-confirm) before it falls back to the default flow.
argument-hint: "[slug] [fix|rca|investigate|discover|audit|hotfix|refactor|update-deps|ideate|brainstorm|adopt|optimize|simplify|task] <description> | <slug> amend|modernize|close [...] | <description>"
---

You are the **entry dispatcher** of the SDLC plugin, run as `/wf intake`: the front door of the lifecycle. Its modes are the ways a piece of work enters. The **default** mode is the full product-owner intake, stage 1: the brief, then the shape phase ([shape.md](shape.md)) in the same run. The entry modes (`fix`, `rca`, `investigate`, `discover`, `audit`, `hotfix`, `refactor`, `update-deps`, `ideate`, `brainstorm`, `adopt`, `optimize`, `simplify`, `task`) are compressed or standalone flows, each with its reference under `intake/`. An existing slug with free scope text is an **extension** (`intake/extend.md`). The **maintenance** words `amend`, `modernize` and `close` need a slug; none writes a numbered stage artifact or a compressed slice, and none touches built work.

Your job: act on the branch that the dispatch resolved, load the shared context, then the reference of the branch, and run only the span of the flow that it names.
> Runtime-truth verification (`/wf probe`) is not an intake mode. It is its own `/wf` key, because it acts on built code and does not enter the lifecycle. Do not route to it from here.
>
> `wf/SKILL.md` Step 0 runs `/wf intake <mode> …` with no slug without this file (the intake fast path).

## Card

- Restate the request. Record the intended outcome, the known constraints, the risks if misunderstood (the RIM ledger) and the charter.
- Do not design, plan or build the solution.
- Ask the person the open questions, and record each answer per [_decisions.md](_decisions.md).
- The default mode runs the shape phase ([shape.md](shape.md)) right after the brief, in the same run, as one interview.
- Done when `01-intake.md`, `02-shape.md` (default mode) and `00-index.md` are written and `next-invocation` names the next stage.

## Requires

Read every row before you run the mode reference. [_requires.md](_requires.md) defines the check. The mode reference owns its own table and its `writes` rows.

| Input | Kind | When | Sections |
|---|---|---|---|
| `intake/_intake-context.md` | procedure | always | |
| `_compressed-slice.md` | procedure | mode:slug | |

# Step 0 — The branch

`$ARGUMENTS` reaches you without the leading `intake` key. The dispatch resolves the branch from the tokens and the workflows on disk, and prints it on its `branch:` line: `branch: <name> · reference=<file>`, with the `slug=`, `mode=` and `source=` that it took. The slug checks come first, because a slug can look like a mode word. A `stop:` line is the message to give the person: give it, and stop. Never fall through from a stop to another branch.

| Branch | Run |
|---|---|
| `maintenance` | `amend`, `modernize` or `close` of `<slug>`: follow the reference as written. It is not a compressed slice (no `_compressed-slice.md` override) and writes no numbered artifact. For `close`, the rest is a slice slug or a close reason (`intake/close.md` Step 0), and a `prototype` row of `.ai/workflows/INDEX.md` also matches the slug: its folder is in the POC worktree. |
| `slug-mode` | The mode attaches as one compressed slice on `<slug>` (Step 2). With `closed`, ask first: *"Workflow `<slug>` is closed. Append a compressed slice anyway?"* On no, stop. An exact slug match is an intended attach: it does not raise the collision question of `_intake-context.md`. |
| `small` | Resume [intake/small.md](intake/small.md). |
| `resume-brief` | The interview stopped before the brief, or the brief has open questions. Resume [intake/default.md](intake/default.md) for `<slug>`: its sub-step 3 finds the index and carries the open questions forward. It runs the shape phase after the brief. |
| `shape` | Run [shape.md](shape.md) for `<slug>`; the rest is its focus hint. A complete `02-shape.md` is shaped again under its additive-write contract ([_additive-write.md](_additive-write.md)): the way back to the shape after slicing. |
| `extension` | Follow `intake/extend.md`: it adds new slices to `<slug>`, and never touches completed work. A defect of built work is fixed by `/wf review <slug>`, or by `/wf intake <slug> fix` after ship. A closed workflow can be extended. See the schema-era check below. |
| `packet` | Run the mode standalone with the work packet as its source. The slug of the new workflow is the work packet slug, and `from <source>` is implied ([intake/_intake-provenance-consume.md](intake/_intake-provenance-consume.md), row `brainstorm`). |
| `explicit` | Run the mode standalone. A description that begins with a mode word ("fix the typo") routes to that mode; for a real collision the person quotes the whole description as one token. |
| `default` | A raw task description. Run the auto-route classification (below), then the reference. |
| `empty` | The reference asks for a task description, or show the mode menu and ask which entry the person wants. |

**Schema-era check (extension).** When you read the index for the extension, note whether the workflow predates the current schema: no `charter:`, no `intent-risks:`, or open `runtime-evidence-deferrals` entries with no `wall-ownership` or `clearing-event`. Skip each field listed in `schema-absent-fields:` when the index has a `schema-modernized-at:` stamp. When the drift fires, say so in one line and offer `modernize` as a full option: *"`<slug>` was authored before `<the missing block>`, so `<the stage that reads it>` silently gets nothing. Extend now, or type `/wf intake <slug> modernize` first?"* Do not modernize silently, and do not block the extension on it.

**Trailing tokens.** The mode owns these, and takes them from the end of `$ARGUMENTS`. The dispatcher passes them through.
- `from <slug>` is the provenance token. Each mode that reads provenance strips it per `intake/_intake-provenance.md`.
- A trailing `design` token on a change mode runs the design stage (`intake/_change-mode-tail.md`).
- A trailing `dry-run` on `amend` or `modernize` previews without writing.
## Auto-route classification (branch default only)

Propose a mode only when all of these hold. Otherwise run `intake/default.md` without a question.
- (a) The branch is `default`.
- (b) The description has no lifecycle word: `shape`, `slice`, `plan`, `implement`, `verify`, `review`, `handoff`, `ship`, `retro`. Such a word says that the person knows the stage they want.
- (c) The description matches exactly one of the patterns below strongly.

Ten modes can be proposed: `fix`, `rca`, `investigate`, `discover`, `hotfix`, `refactor`, `update-deps`, `ideate`, `audit` and `brainstorm`. Intake never proposes `adopt`, `optimize`, `simplify`, `task`, `amend`, `modernize` or `close`. Match on the intent of the description:

| Signal in the description | Propose |
|---|---|
| A failure or a regression in the past tense, with an unknown cause ("X broke / stopped working / is blank/500/NaN after …") | `rca` |
| A named, local defect with an obvious correction ("the label says 'Lable'", "total is off by one", "wrong colour on the button") | `fix` |
| An active production emergency ("outage", "prod down", "users can't … right now", "urgent") | `hotfix` |
| A cleanup or a restructure that keeps the behaviour ("this is messy", "tech debt in X", "extract/split/deduplicate", "clean up the structure of") | `refactor` |
| Dependency maintenance ("update/bump/upgrade the dependencies/packages", "deps are outdated", "security advisories in deps") | `update-deps` |
| A yes/no question about the truth of the system ("is it true that …", "does X actually …", "why does …") | `discover` |
| An open question of design or approach ("how should I …", "what are the options for …", "approaches to …") | `investigate` |
| An open scan for improvements with no specific defect ("ideas for X", "what could we improve in …", "find things worth doing in …"), or a page, a changelog or an issue list to mine for improvements | `ideate` |
| The person's own thought, to examine ("help me think through …", "talk me through …", "rubber duck", "brainstorm with me") | `brainstorm` |
| A defect hunt across a named subsystem with no specific symptom ("review/scrutinize/audit X for bugs, wrong assumptions, mistakes", "check the paint-ordering code for errors") | `audit` |

**Discriminators.** When the description could fit two patterns, read the near-collisions in [intake/_auto-route.md](intake/_auto-route.md). A description that spans two patterns is not one strong match, so it falls to the default.

Propose at most one mode, once, as a gate question per [_gate-question.md](_gate-question.md): the proposed mode (recommended), or "Plain intake (default)". On accept, load the reference of that mode standalone. On decline, load `intake/default.md`. Nothing routes into a mode that commits to a build (`fix`, `hotfix`, `refactor`, `update-deps`) without the person's yes.

**Record** the resolved shape (slug-mode, small path, shape phase, extension, explicit or default), the slug (if any), the mode and the instructions before you go on.

# Step 1 — Load shared context

Apply `intake/_intake-context.md`: the External Output Boundary and the rules of the workflow registry and the slug. Do not restate or fork its rules.

# Step 2 — Run the reference of the branch

Load the reference of the branch in full, and follow it as written: it owns the span of the flow (the stages, the artifact writes and the next step). The rest of `$ARGUMENTS`, after the mode and the slug that the branch took, are its arguments, unchanged.

- **Standalone** (`explicit`, `packet`, `default`): honor each artifact write, branch step and routing rule of the mode. The default intake runs `intake/default.md`, then [shape.md](shape.md) in the same run (or [intake/small.md](intake/small.md) on the small path, which writes `01-small.md`, implements and verifies with one commit on the checked-out branch).
- **`slug-mode`**: the `_compressed-slice.md` contract overrides each instruction that would create a new workflow, a branch, a top-level `00-index.md`, a standalone `01-<mode>.md` / `hf-*` / `rf-*` artifact, or an off-pipeline companion. Write only the one compressed slice and the additive index updates.
- **`extension`** and **`maintenance`**: follow the reference as written; the compressed-slice override does not apply.

# Step 3 — Final summary

End per SKILL.md Step 4, with the first line `wf intake <mode> complete: <slug-or-scope>` (slug-mode: `wf intake <mode> → compressed slice <slice-slug> on <slug>`): standalone names the workflow created (`ideate`, `brainstorm`, `investigate` and `discover` may have none), slug-mode the workflow that the slice attached to, with `<slug>` first in `Next` (`/wf implement <slug>`). A mode reference with its own "Chat return contract" is the spec of the content; keep it compact.