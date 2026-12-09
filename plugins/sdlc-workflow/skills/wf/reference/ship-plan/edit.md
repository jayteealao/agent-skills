You are running `/wf project ship-plan edit`, the **block-editor for the project-level `.ai/ship-plan.md`**. This command edits the existing plan — it does not create a new one (use `/wf project ship-plan init` for that) and does not change a workflow's record (`/wf intake <slug> amend` edits a workflow's configuration).

---

## Step S0 — Orient

1. Verify `.ai/ship-plan.md` exists. If not, stop: *"No ship plan exists. Type `/wf project ship-plan init` first."*
2. Read the plan in full. Capture the current `plan-version` integer.

## Step S0.5 — Scoped invocation (when called as a sub-step, not by the user)

The readiness pre-check ([_ship-plan-readiness.md](../_ship-plan-readiness.md), Drift gate → *Amend now and continue*) may invoke this editor **as a sub-step of a running `/wf ship`**, passing the block letters its drift findings named. When it does:

- **Skip Step S1 entirely** — the blocks are given, not chosen. Amending anything outside them is out of scope; a drift about an unplanned secret does not license rewriting the rollback contract.
- Run Step S2 onward for **each** named block, in letter order.
- **Skip Step S3.** The person's *Amend now and continue* answer at the drift gate is the authorization ([_readiness-gate.md](_readiness-gate.md)), and the answers of Step S2 are the new values: asking to apply them again approves the same change twice. Show the diff summary in chat, then write (Step S4).
- Bump `plan-version` **once** for the whole scoped amendment, not once per block.
- Return the touched block letters and the before→after `plan-version` to the caller, which records them in its artifact and then **re-runs drift detection** — this editor does not decide that the amendment worked.
- **Do not touch `.ai/ship-plan-acks.yaml`.** The ledger is the pre-check's; invalidating it on a `plan-version` bump is *scoped* (plan-scoped entries die, branch-scoped ones survive — see that file's Step R2.5), and an editor that clears it wholesale re-opens every question the user already settled.

A user-typed `/wf project ship-plan edit <block>` (a block letter `A`–`K`, or an additional-contract `id`, as the audit routes) names its block: skip the question of Step S1 and run Step S2 onward for that block. A user-typed `/wf project ship-plan edit` with no block has no scope restriction and proceeds through Step S1 as normal — including one run after a readiness gate STOPped and told the user to amend. The ledger rule above holds either way.

## Step S1 — Identify which block to amend

When the command names a block, it is the block: do not ask. Otherwise ask a gate question per [_gate-question.md](../_gate-question.md):

```yaml
question: "Which block of the ship plan needs editing?"
header: "Plan block"
options:
  - { label: "Outbound core (A–D)",                        description: "A ship meaning + environments + cadence, B versioning contract, C CI/CD contract, D post-publish verification." }
  - { label: "Rollout, recovery, announce (E–G)",          description: "E rollout/rollback, F recovery playbooks, G announcements." }
  - { label: "Inbound (H–K)",                              description: "Code-quality gates (commit/PR-title convention, format/lint/type-check/coverage), local developer experience (git hooks, editorconfig, task runner), repo governance (branch protection, CODEOWNERS, templates, dependency automation, merge controls), or security & supply-chain gates (SAST, dependency-audit, secret-scanning, SBOM, license)." }
  - { label: "Additional contract",                        description: "An entry of additional-contracts[], by id." }
multiSelect: false
```

The question tool takes at most four options, so each option names a group. If the user picks "Outbound core (A–D)", run a follow-up freeform prompt: *"Which block? `A` (ship meaning, environments, cadence), `B` (versioning), `C` (CI/CD) or `D` (post-publish verification)."* If the user picks "Inbound (H–K)", run a follow-up freeform prompt: *"Which block? `H` (code-quality gates), `I` (local developer experience), `J` (repo governance + merge), or `K` (security & supply-chain gates)."* — and route accordingly. Note that GitHub Environment protection lives in Block A and CI-ergonomics in Block C — pick those blocks to edit them. If the user picks "Rollout, recovery, announce (E–G)", run a follow-up freeform prompt: *"Which block? `E` (rollout/rollback), `F` (recovery playbooks) or `G` (announcements)."* If the user picks "Additional contract", ask for the `id` of the entry. Route accordingly. Additional-contract amendments edit only the matching entry in `additional-contracts[]`; they do not bump `plan-version` differently from block amendments.

## Step S2 — Re-run the relevant block's questions

Load [init/_blocks.md](init/_blocks.md) and re-run **only the chosen block's hypothesis loop**: its `## Block <letter>` section (Block G also runs "Block G follow-up — Announcement template"). For an additional-contract amendment, load [init.md](init.md) and run only the sub-loop in Step 3 for the named `id`. Pre-fill each question with the plan's current value so the user only changes what's actually different.

When the amended block is one of the inbound blocks (H–K), remind the user that `/wf project ship-plan build` must be re-run to bring the repo's files (and branch protection) back into compliance with the new plan version.

**Skip the Discovery pass** — edit reuses the existing plan as ground truth. Discovery is only for fresh authoring via `/wf project ship-plan init`.

## Step S3 — Confirmation

Present a diff-style summary as gate questions per [_gate-question.md](../_gate-question.md):

```yaml
question: "Apply these changes to `.ai/ship-plan.md`?"
header: "Apply"
options:
  - { label: "Apply",   description: "Write the changes; bump plan-version." }
  - { label: "Cancel",  description: "Discard." }
multiSelect: false
```

## Step S4 — Write

Update only the changed block's frontmatter and corresponding markdown section. Bump `plan-version` by 1 and refresh `updated-at`. Do not touch other blocks — **with one exception for derived fields:**

**Re-derive after a Block H or C amendment.** Block H's enabled code-quality gates are the canonical source of the pre-merge check list; Block C's `ci-pipeline.pre-merge-checks[]` and Block J's `governance.branch-protection.required-checks[]` are *derived* from them. So when the amended block is **H** (gate added/removed/renamed) or **C** (pre-merge-checks edited directly), recompute the other two derived lists to match and write them in the same amendment. This is not "touching an unrelated block" — it keeps a single source of truth consistent. Note the cross-block update in the chat return.

## Step S5 — Chat return

Return per [_chat-return.md](../_chat-return.md) — narrative lead, then only this receipt:
- `wrote: .ai/ship-plan.md`
- `block-amended: <A|B|C|D|E|F|G|H|I|J|K | additional-contract:<id>>`
- `plan-version: <new value>`
- `derived-fields-updated: <C.pre-merge-checks + J.required-checks re-derived | none>` (only when H or C was amended)
- `next: any in-flight ship runs will record plan-version-at-run = <new value>`. If an inbound block (H–K) changed, re-run `/wf project ship-plan build` to bring the repo + remote settings back into compliance.

The next `/wf ship <slug>` invocation will read the amended plan and stamp the new `plan-version` into the run's `plan-version-at-run` field, which is useful for retro analysis ("did the rollout strategy change between v1.4.0 and v1.4.1?")
