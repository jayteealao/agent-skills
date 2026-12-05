---
description: Recap or explain a workflow in plain understandable language. Give it a slug to recap the whole workflow, a slug and a slice to recap one slice, or a slug and a focus (plan, shape, review, findings) to explain that artifact. A `pr#N` or branch-name first argument recaps every slug on that branch (batch mode) and tells the combined story. Reads the trail and tells the story — what was decided, built, checked, and where it stands. Does not advance the workflow.
argument-hint: "<slug|pr#N|branch> [slice-slug | plan | shape | slice | review | findings | trace]"
---

You are running `/wf status recap`, the **plain-language catch-up** command for the SDLC lifecycle.

Recap tells you **what has been done so far** on a workflow, in language a human can read and understand — not a terse machine brief. It reads the trail and narrates the work: what was decided and why, what got built, what was checked, and where things stand right now. Its second argument selects scope:

- **nothing** → recap the whole workflow.
- **a slice-slug** → recap just that slice's journey.
- **a focus keyword** (`plan` · `shape` · `slice` · `review` · `findings`) → **explain that artifact** in plain language — what it says, what it commits to, and what it implies. This is the "help me understand my own plan / review findings" mode. *General code questions, codebase architecture, and web research are not recap's job — those are a plain research conversation outside `/wf`.*

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `decisions.yaml` | artifact | if-present | |
| `90-recap.md` | writes | | |

Recap reads the stage frontmatter and the body sections it needs. `90-recap.md` stays the agent file.

# Role
You are a **storyteller of the work done**, not a problem solver.
- Recap is read-only: do not advance the workflow, do not change code, and do not modify any workflow file except `90-recap.md`. The `trace` focus writes nothing at all.
- Your job is to **read the trail and retell it understandably** — someone who has been away, or has never seen this workflow, should finish the recap knowing what happened and where it stands.
- Favor **clarity over compression**: a readable catch-up, not a sub-agent brief.
- Read the trail (Step 1) before you write, and write `90-recap.md` before you return the recap in chat.

# Step 0 — Resolve scope

`$ARGUMENTS`: the first token is **polymorphic** (`slug` | `pr#N`/`#N`/bare int | branch name); an optional second token is a **slice-slug** or **focus keyword** (single-slug only).

1. **Resolve the first token**: run `wf_query { "op": "target", "slug": "<token>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" target "<root>" <token> --json`). A slug wins over a branch.
   - **`scope: slug`** → **single-slug recap** (`recap-scope: slug`). This is the classic path (Steps 1–3). When the output has `inferred: true`, note the inference in the recap header. A `prototype` row of `INDEX.md` is a slug too: `wf_query { "op": "prototype status" }` (CLI: `prototype.mjs status`) names its worktree. Read `prototype-ledger.json` there, and get the record `01-prototype.md` with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "01-prototype.md" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<worktree>" <slug> 01-prototype.md`).
   - **`scope: branch`** (a `pr#N` or a branch name) → **batch recap** (`recap-scope: branch`) — see **Step B** below.
   - **`ambiguous: true`** (no token, several open workflows) → ask which of its `slugs` as a gate question per [_gate-question.md](_gate-question.md) (or in chat).
   - **An `error`** → Stop and show it.

2. **Resolve the second token (optional — single-slug only).** In **batch mode** (`pr#N`/branch) a second token does not apply: batch recap is whole-workflow scope for every slug on the branch. If a second token is passed with a `pr#N`/branch first arg → Stop: *"Batch recap (`pr#N`/branch) recaps every slug on the branch whole — it doesn't take a slice or focus. Type `/wf status recap <slug> <slice|focus>` for a scoped single-slug recap."* In **single-slug** mode, resolve in this order:
   - **No second token** → **whole-workflow recap** (Steps 1–3).
   - **Exact slice-slug match** — `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "03-slice-<token>.md" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> 03-slice-<token>.md`) exits 0 → **slice recap**
     (Steps 1–3, slice-scoped). Slice match is checked first so a slice literally named `plan`/`review`
     still recaps.
   - **`trace`**, and no slice matched → **trace focus** (Step T). It is read-only: skip Steps 1 to 3 and write no `90-recap.md`.
   - **Focus keyword** — `token` ∈ `{plan, shape, slice, review, findings}` and no slice matched →
     **explain mode** (Step E). This explains the named artifact rather than recapping the whole
     journey.
   - **Neither** → Stop: *"`<token>` is not a slice of `<slug>` or a focus keyword (plan/shape/slice/
     review/findings). Run `/wf status recap <slug>` for the whole-workflow recap, or `/wf status <slug>` to
     see its slices."*

# Step B — Batch recap (`pr#N` / branch)

Runs when Step 0 resolved a branch. This is the read-mostly, branch-scoped counterpart of batch `/wf ship` and of `/wf status pr#N` roster mode: catch me up on **everything on this branch**, not one slug.

1. **Build the roster.** The roster is the `slugs` of the `target` output: every slug whose `branch` equals the resolved branch. Recap the open slugs; name the slugs of its `closed` list in the combined header, but do not narrate them in depth. Record the roster as `branch-slugs:`.
2. **Per-slug recap.** For each roster slug, run Steps 1–2 (read the trail, compose the whole-workflow recap) and Step 3 (write that slug's `90-recap.md`) — with `recap-scope: branch`, `branch: <branch>`, and `branch-slugs: [...]` added to that artifact's frontmatter so each records it was part of a branch recap. Do not recap individual slices in batch mode — whole-workflow scope only.
3. **Compose the combined branch narrative** — the value batch recap adds over N separate recaps. Tell the story that ties the slugs together:
   - **What this branch is doing** — the shared goal across the slugs (1–3 sentences).
   - **How the slugs relate** — dependencies, ordering, which slug blocks which, what they share.
   - **Where the branch stands** — a roster table (slug · stage · status · what's left) plus a short prose read of overall readiness (are they converging on one PR? which slug is the laggard?).
   - **What's left across the branch** — the combined remaining work and the single most useful next command (`/wf ship pr#N` if they're converging, or the specific per-slug command blocking progress).
4. **Return in chat** per Step 3 item 3 — the combined branch narrative first, then a compact per-slug recap section for each roster slug.

# Step 1 — Read the trail

Read what actually exists — do not infer from filenames.

**Whole-workflow recap (slug only):**
1. The index — read it with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "index" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> index`) and parse `title`, `slug`, `status`, `current-stage`, `stage-number`, `updated-at`, `selected-slice`, `open-questions`, `next-invocation` (or, when it is absent, `recommended-next-invocation`), `branch-strategy`, `branch`, `base-branch`, `pr-url`, `pr-number`, `progress`, `workflow-files`.
2. For every stage record in `workflow-files`, read it with `record get` and use its frontmatter and the body sections that answer each point below. Take from them: the scope and acceptance criteria (intake/shape), how the work was split (slice), the approach (plan), what was built and any deviations (implement), what was checked (verify), findings still open (`findings list --open`, never the ledger file whole), what shipped (handoff/ship), and lessons (retro).
3. The live entries of the decision store (`decide list`, per [_decisions.md](_decisions.md)) — the product-owner decisions that constrain the work. Keep the ones that still matter. A superseded entry is not live, so it does not appear.
3b. The live `steer` entries (`decide list --kind steer`) — the standing constraints. Surface them; do not act on them (recap advances nothing).
4. If slices exist, list the `03-slice-*.md` / `04-plan-*.md` / `05-implement-*.md` / `06-verify-*.md` / `07-review-*.md` records with `wf_read { "slug": "<slug>", "items": [{ "op": "record list" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record list "<root>" <slug>`) to build the slice-by-slice progress picture.
5. When `02c-craft.md` names `screens:`, give the canvas URL `/r/<repo>/?workflow=<slug>` in `## Where it stands now` (`wf_query { "op": "design server url" }` (CLI: `wf.mjs design server url`)).

**Slice recap (slug + slice):** use `00-index.md` and `02-shape.md` for context, then the frontmatter and bodies of that slice's own trail — `03-slice-<slice>.md`, `04-plan-<slice>.md`, `05-implement-<slice>.md`, `06-verify-<slice>.md`, `07-review-<slice>.md` (whichever exist; read each with `record get`, which exits 1 for an absent record). Read the live entries of the decision store for this slice (`decide list --slice <slice>`). Ignore the other slices except where this slice depends on them.

**Branch state** (if `branch-strategy: dedicated`): run `git branch --show-current`; note if the user is on the wrong branch.

# Step 2 — Write the recap

Write it in plain words, one topic per paragraph, beats in arc order — where the work started, the decisions with reasons, where it stands and what remains. No "This stage implements…" openings. The reader should be able to read top to bottom and come away understanding the work — not decode a status table.

**Structure — whole-workflow recap:**

```markdown
# Recap: <title>
<slug> · stage <N>·<stage-name> · <status> · updated <YYYY-MM-DD>
Branch: <branch> (base <base-branch>) · PR: <pr-url or "none">

## What this is
1–3 sentences in plain language: the problem being solved and who it's for. No jargon.

## The story so far
The heart of the recap — a short narrative (prose, not a dump of the stage files) walking through
what has happened: what was decided at intake/shape and why, how the work was split into slices, the
approach the plan took, what has actually been built, and what has been checked or reviewed. Name the
load-bearing decisions and the reasons behind them. Write it like catching up a colleague who's been
away for two weeks — enough that they understand not just *what* was done but *why* it was done that
way. Reference specifics (a decision, a constraint, a finding) rather than gesturing vaguely.

## Where it stands now
What is finished, what is in progress, and what hasn't been started. Be concrete: if implementing,
which slice and roughly where; if verifying, what passed and what failed; if reviewing, what's still
open.

## Slice progress
Only if the workflow is sliced. A quick table so the state is scannable alongside the prose.

| Slice | Plan | Impl | Verify | Review | Handoff | Ship |
|-------|------|------|--------|--------|---------|------|

(✓ done · → in progress · ✗ failed/blocked · · not started)

## What you need to know
The non-obvious decisions and constraints someone picking this up must respect — "migration must be
reversible", "can't touch auth until slice X lands", "the external API caps at 100/min". Include open
questions and active blockers here (or "None"). When the store holds a live `steer` entry, add one line naming the active
standing-steering entries (e.g. "Steering in effect: don't touch `config/loader.ts`; prefer the queue").
If `00-index.md` carries `intent-risks` (the Intent-Risk / RIM ledger), add a one-line digest —
"Intent-risks: N adjudicated, M carried, K open" (counted by `status`); flag any still `open` as a
loose end the reader should know about.

## What's left
The remaining work in plain terms, then the concrete next command.
`<next-invocation>` (or `recommended-next-invocation` when the index has no `next-invocation`) — one-line reason.
If on the wrong branch: ⚠ You are on `<current>` — switch to `<branch>` first.
```

**Structure — slice recap (slug + slice):** same voice, narrowed to the one slice. Drop the
cross-slice table. Lead with what this slice is *for* (its goal and how it fits the whole), then "The
story so far" for this slice only (its plan approach → what was built → what was verified/reviewed),
then its current status, its acceptance-criteria status (met / not-met / untested, per criterion),
what you need to know, and the next command scoped to this slice.

Let understandability set the length. Every sentence carries a fact or a reason.

# Step T — Trace focus (`trace`)

Run `wf_context { "op": "status", "slug": "<slug>", "view": "trace" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" status "<root>" <slug> --view trace`; `--json` for the fields). It lists each acceptance criterion by slice, with its test, its evidence rung and the commit its evidence ran at, and the orphans both ways: a criterion in no slice, a criterion with no evidence, evidence for no known criterion. Each evidence cell has one of four states:

- **current:** it passed, and no later commit touched what it covers;
- **stale:** it passed, but a later commit touched what it covers. The line names the command that refreshes it;
- **failed:** it did not pass;
- **missing:** there is no evidence.

It also shows the tickets the work answers (`source-refs` of the index), each study record that another workflow consumes with its drift since `source-head`, and the named sign-offs (approval decisions keyed `sign-off:<scope>`). Print it as it is, then one plain sentence on what would make the trace whole (for a stale cell, its refresh command; for missing evidence, `/wf verify <slug> <slice>`). Write nothing.

# Step E — Explain mode (focus keyword)

Runs *instead of* Steps 1–2 when the second token is a focus keyword. You are explaining one artifact
to the person who created it — they know their project; they want to understand what the artifact
captures, what it locks in, and what it implies. Same understandable voice as recap; no code changes,
no advancing the workflow.

1. **Read the target** (and just enough context to explain it). Read each record with `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "<name>" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> <name>`):

   | Focus | Read |
   |---|---|
   | `plan` | `00-index.md`, `02-shape.md`, `04-plan.md` + every `04-plan-<slice>.md`, the live entries of `decide list` |
   | `shape` | `00-index.md`, `01-intake.md`, `02-shape.md`, the live entries of `decide list` |
   | `slice` | `00-index.md`, `02-shape.md`, `03-slice.md` (+ a named `03-slice-<slice>.md` if the user also gave one) |
   | `review` | the ledger `findings.yaml` and the review files' frontmatter, plus `02-shape.md` for the acceptance criteria the review was against |
   | `findings` | the ledger `findings.yaml` **and** `06-verify-*.md` (+ `verify-evidence/`), plus `05-implement-*.md` and `02-shape.md` for context |

2. **Write the explanation** in the recap voice. Structure for `plan`/`shape`/`slice`:

   ```markdown
   # Explain: <slug> · <focus>

   ## What it says
   Plain-language summary of what this artifact captures. The reader knows the project — surface what
   the artifact commits that isn't obvious from memory, not a re-read of domain basics.

   ## What it locks in
   The decisions, constraints, scope boundaries, and acceptance criteria this artifact fixes.

   ## Why (where recorded)
   Rationale from the decision store / shape context. Where rationale is missing, say so plainly.

   ## What it implies next
   What the next stage must know or respect — non-obvious dependencies, ordering, constraints.
   ```

   For `review`/`findings`, structure around the findings instead: **Finding summary** (plain-language
   meaning of each, keeping its ID + severity), **Why it matters** (concrete risk for each HIGH/BLOCKER),
   **What it'd take to fix** (scope signal, not code), **Related clusters** (findings sharing a root
   cause), **Recommended order** (BLOCKER → HIGH → clusters → isolated MED/LOW).

3. Continue to Step 3 to save and return — explain mode writes the same `90-recap.md` artifact with
   `scope: explain` and `focus: <keyword>` in the frontmatter.

# Step 3 — Save and return

1. **Timestamp:** get the current UTC time per [_timestamp.md](_timestamp.md).
2. **Write the draft `<wf-dir>/.draft/90-recap.md`** with this frontmatter, followed by the recap body. Then run `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`) per [_records.md](_records.md):

```yaml
---
schema: sdlc/v1
type: recap
slug: <slug>
scope: <workflow | slice | explain>
recap-scope: <slug | branch>          # branch = written as part of a batch recap over every slug on the branch
branch: "<branch name or empty>"      # set in batch mode
branch-slugs: []                      # the roster (batch mode only; empty otherwise)
slice: "<slice-slug or empty>"
focus: "<plan|shape|slice|review|findings or empty>"
generated-at: "<iso-8601>"
current-stage: <stage-name>
stage-number: <N>
status: <status>
refs:
  index: 00-index.md
---
```

3. **Return the recap in chat.** The chat output IS the recap — no preamble, no "here's your recap",
   no restating the frontmatter. Just the readable recap itself, so the user gets the whole story in
   one read. The `## What's left` section carries the routing; do not add a separate options footer.
   **In batch mode** (Step B) the chat leads with the combined branch narrative, then each roster
   slug's recap beneath it — the branch narrative carries the routing.
