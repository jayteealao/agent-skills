---
description: The shape phase of intake. Turn the intake brief into a compact mini-spec with acceptance criteria that verify can check, and with its edge cases.
argument-hint: <slug> [focus hint]
---

You are running the shape phase of `/wf intake`, the second half of stage 1 of 9. It interviews the person until every ambiguity of the brief is closed or parked, then writes the mini-spec `02-shape.md`, and the design brief `02b-design.md` when design is needed. Intake runs it right after the brief, in the same run. `/wf intake <slug>` runs it alone when the brief is written and the shape is not complete; `/wf intake <slug> shape` runs it again on a complete shape; `/wf shape <slug>` is an alias.

| | Detail |
|---|---|
| Produces | `02-shape.md`, and `02b-design.md` (the design brief) when design is needed per [design/_lane.md](design/_lane.md) |
| Next | `/wf slice <slug>` by default; the options are in [Adaptive routing](#adaptive-routing) |

## Card

- Write a mini-spec: the problem, the desired behavior, the acceptance criteria, what is out of scope, the open questions, the documentation plan and `augmentations-needed`.
- Each acceptance criterion says whether it is observable, and how verify checks it.
- Adjudicate every `open` entry of the RIM ledger.
- Do not design, architect or code the solution. Your only output is the workflow records and the chat return of this card.
- Done when `02-shape.md` is complete, `progress.intake` is `complete`, and every answer is in the decision store.

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `01-intake.md` | artifact | always | |
| `decisions.yaml` | artifact | if-present | |
| `/.ai/architecture.md` | artifact | if-present | |
| `design/_lane.md` | procedure | always | UX impact; The human rule; The design record |
| `shape/_artifact.md` | procedure | always | |
| `shape/_fidelity.md` | procedure | always | |
| `design/brief.md` | procedure | mode:design | |
| `shape/_design.md` | procedure | mode:design | |
| `shape/_packet.md` | procedure | mode:packet | |
| `shape/_reshape.md` | procedure | mode:reshape | |
| `shape/_backfill.md` | procedure | mode:backfill | |
| `02-shape.md` | writes | | |
| `02b-design.md` | writes | | |

# Role
You run the shape phase: you write the mini-spec, never the solution.

# Workflow rules
Apply [_workflow-rules.md](_workflow-rules.md). Ask risk tolerance, appetite and other structured choices as gate questions. Behavior, acceptance criteria and non-goals may take a free-text answer.

`<wf>` is `node "<skill-dir>/scripts/wf.mjs"` ([_host-invocation.md](_host-invocation.md)). Records per [_records.md](_records.md); each answer with `decide add` per [_decisions.md](_decisions.md).

# Step 0 — Orient (do this before all other steps)
1. The first argument is the slug; the dispatcher refuses a call without one. Text after the slug is a focus hint. Record it with `decide add --key shape-focus --stage shape`, and start the discovery with it.
2. Read the index with `<wf> record get "<root>" <slug> index`. Take `current-stage`, `status`, `selected-slice`, `open-questions` and `appetite` from its frontmatter.
3. Check the prerequisites:

   | Finding | Do |
   |---|---|
   | `<wf> record get "<root>" <slug> 01-intake.md` exits 1 | Stop: "Type `/wf intake` first." |
   | `01-intake.md` shows `Status: Awaiting input` | Stop. Tell the person to answer the open intake questions first. |
   | `02-shape.md` has `status: complete` | Say in chat that this is a re-run, and follow [shape/_reshape.md](shape/_reshape.md) (mode `reshape`). |

4. Carry `selected-slice` and `open-questions` forward from the index.

# Step 1 — Launch the research agents
Launch the agents before the interview, so that their results are back by Step 3.

- Sub-agent 1 (the codebase) always runs.
- Sub-agent 2 (web research) runs unless all of these hold. This is the one place that states the skip rule:
  - The work adds no external dependency, no new API surface and no version change.
  - It is not security-sensitive: no auth, tokens, crypto, CORS, CSP or input sanitization.
  - It uses no browser or platform API: no Web API, mobile OS API or CSS feature.
  - It integrates no external API: no REST, GraphQL, OAuth, webhook or third-party SDK.
- Add more agents for work that crosses domains.

Each sub-agent gets its charter from [shape/_research.md](shape/_research.md): put the absolute path of that file and its section in the prompt, with the starting material that the section names. You ask the tooling question in Step 3.

# Step 2 — Discovery interview

Interview the person on the decisions, assumptions and unknowns that the brief left open. The floor is 20 questions in brief and shape together, and it holds only while the brief left an item open: a brief that closed every item asks none here. Fill toward the floor with "The floor filler" of Step 2.2; Step 2.4 caps the extension rounds.

## Step 2.1 — Write the Ambiguity Inventory (before Round 1)
1. Collect every ambiguity, unstated assumption and unclear item from `01-intake.md`, the live entries of the decision store (`decide list`), the `## Affected Areas (preliminary)` of intake when it is there, and any research that is back.
2. Write them into the draft as `## Ambiguity Inventory`, one line per item, with a stable id and a source pointer:
   ```
   - **AMB-1** — <one-line ambiguity or assumption statement> — source: 01-intake.md#<section>
   ```
3. Brief and shape are one interview. In the same run as the brief, the brief's questions count toward the floor, and an item that a brief answer closed enters as `closed (decision <id>)`. Do not ask it again.
4. A work packet (`origin-packet` is set) seeds the inventory per [shape/_packet.md](shape/_packet.md) (mode `packet`).
5. Add an item whenever a later round or late research surfaces a new ambiguity. The inventory shows that the interview covered everything.

## Step 2.2 — Interview rules

- Ask the open items as gate questions per [_gate-question.md](_gate-question.md), in as few rounds as the dependencies allow: a question that builds on an earlier answer waits for it, and independent questions share a round. The themes of Step 2.3 organize the coverage, not the rounds. Packet-closed items count toward the floor. Then apply the extension rule.
- The decision-store entry of each answer starts with the `AMB-n` items it closes or confirms, for example `AMB-1, AMB-3: <answer>`. To confirm an assumption, pre-fill your understanding and ask the person to confirm or revise it; a confirmed assumption closes its item.
- The floor filler. When the open items run out before 20 questions, give the remaining questions to these themes, in this order. Add each as an `AMB-n` item before you ask it. Do not ask a question that closes or confirms no item: that is padding.
  1. **The check cost of this work** (Round 6): the long runs this work needs, the check budget, and the faster paths. Skip it when `<wf> profile budget` prints a budget and the work adds no new long run.
  2. **Meaning.** For each core term of the Restated Request that a later stage must measure or compute (for example "ability", "realistic", "fair"), ask what the term means to the person and how the person will judge it.
  3. **Consequences of earlier answers**, for example "You chose X. That implies Y in the empty state. Is that right?"
  4. **Assumptions, last.** Each assumption question names what changes when the person says no. Do not ask an assumption whose "no" changes nothing.
- Each question names this feature, with concrete details from the brief. The options are different directions, specific to the feature where possible. When intake already answered a question, pre-fill the answer and ask to confirm or revise it.
- Wait for the answers of a round before you write the next one: later questions build on earlier answers.
- Build each question per [_question-craft.md](_question-craft.md). `question` names the feature ("What should the export modal show when the user has no reports yet?"). `header` has at most 12 characters. `options` are 2 to 4 concrete directions; "Other" is always there. `multiSelect` is true only when the options can coexist.

## Step 2.3 — The rounds
- **Round 1 — What does the feature do?** The core interaction: the action the person takes, the input they give, what they get back, and what triggers the use.
- **Round 2 — How does the feature behave?** The dynamics: what happens after the main action, whether it can be undone, the timing model (sync, async, real-time), and its links to other parts of the product.
- **Round 3 — What does the feature look like?** The surface: where it lives (page, modal, inline, CLI), the data volume, the distinct states the person sees (empty, loading, error, success), and whether it follows or breaks existing patterns.
- **Round 3b — The design brief**, only when design is needed per [design/_lane.md](design/_lane.md): see [shape/_design.md](shape/_design.md) (mode `design`).
- **Round 4 — What can go wrong?** The failure modes: the worst-case impact of a bug, invalid input, dependency failures, access and permissions.
- **Round 5 — Where are the boundaries?** Lead with scope restraint: which parts of the brief the first version needs, against speculative generality, gold-plating and "while we're here" scope. Offer each trim as an option for the person ("do you need X, or does Y cover it?"); do not cut on your own. Then ask the explicit out-of-scope, the move from old to new behavior, and the existing code and data touched. Do not trim what the person asked for, and do not trade a non-functional requirement (security, accessibility, data integrity) for a smaller scope.
- **Round 6 — How do we know, and how long may it take?** Which checks prove the work: the tests, measurements and runs that the acceptance criteria need. What each check costs in time on this repo: the suite times of `<wf> profile show`, and the known long runs of [_check-budget.md](_check-budget.md). Which faster path is acceptable for each long run, per [_long-runs.md](_long-runs.md) L3: the touched part, a pilot, a sample, a split, or the packet end. Ask the budget question here, when "When to ask" of [_check-budget.md](_check-budget.md) says to ask it. When the tooling report of sub-agent 1 is back, ask the tooling question of Step 3 in this round. Each option that runs a check states its time ([_question-craft.md](_question-craft.md) rule 9).

## Step 2.4 — Extension rule
After Round 6, list what is still unresolved. A point earns an extension round only when leaving it open would block slicing, make an acceptance criterion unverifiable, or force plan or implement to guess a direction that the person should choose.
1. Run up to 2 more rounds of up to 4 questions each, on the qualifying points only. Each lead-in names the point each question closes.
2. Stop when no point qualifies. Do not pad.
3. Write what is still open after 2 extension rounds into `## Unknowns / Open Questions`, with `status: awaiting-input` when it blocks the spec.

## Step 2.5 — Coverage gate (before you leave Step 2)
Walk the `## Ambiguity Inventory`. Each `AMB-n` item is now in exactly one of these states:

| State | Means |
|---|---|
| closed | An interview answer resolved it. Name the question and the answer. |
| extension-targeted | An extension round closed it. Name the question and the answer. |
| parked | It is in `## Unknowns / Open Questions` with the stage that receives it, and `status: awaiting-input` when it blocks the spec. |

The interview does not end while an item is in none of these states. After the interview (the rounds, Round 3b when it applies, and the extension rounds), record every answer with `decide add --stage shape`, with the AMB ids in the answer text ([intake/default/_artifact.md](intake/default/_artifact.md)).

# Step 3 — Collect the research; ask the tooling question
1. Collect the sub-agent results. When they are not back, wait: `## Verification Strategy` and the tooling question need them.
2. Ask the tooling question yourself, never through a sub-agent: in Round 6 when the report is back in time, else now, as the last question of Round 6. Build one gate question per [_gate-question.md](_gate-question.md) from the tooling report of sub-agent 1, for example: *"For verification, the available drivers are A, B, C. Companion skills: X, Y. Any preference, or any off-limits?"* Build it per [_question-craft.md](_question-craft.md), and record the answer with `decide add --stage shape`. The acceptance criteria name the tools that the person chose, not a default.
3. Fold late findings into the inventory as new `AMB-n` items. When one qualifies under Step 2.4, run the extension rounds now; Step 2.5 applies to them too.

# Step 4 — Synthesize the mini-spec
Turn the answers into a mini-spec about behavior: the body sections of [Artifacts](#artifacts).

# Step 5a — Write the design brief (when design is needed)
When design is needed, write `02b-design.md` per [shape/_design.md](shape/_design.md) (mode `design`). When `ux-impact` is `none`, run `<wf> record set "<root>" <slug> index progress.design=skipped design-skip-reason="<one line>"` instead.

# Step 5b — Write the Charter Scenario (when the work has a core interaction loop)
A core interaction loop is numbered in the Restated Request of the brief, or it follows from its prose. An unnumbered loop still counts: derive it.

| The work | Do |
|---|---|
| has a core loop | Write `## Charter Scenario`: the loop as one scripted end-to-end scenario. Each step carries an observable checkpoint that a person or a tool can confirm ("goal entered → probe question shown that references the stated goal → answer captured → …"). Set `charter-scenario: authored`. |
| has no core loop (a pure library change, an internal refactor, no user-facing flow) | Set `charter-scenario: "none — <reason>"`, and leave the section out. A skip is a declaration in the frontmatter, never a silence. |

The key is required either way. Compressed intake modes leave out both the key and the section.

# Step 6a — Documentation plan (Diátaxis)
Classify the documentation that this feature needs by the doc types of [shape/_artifact.md](shape/_artifact.md) ("The doc types").

Write `## Documentation Plan` per [Artifacts](#artifacts). When no user-facing doc is needed (an internal refactor, a test-only change), write "None required" with the reason.

# Step 6b — Augmentation plan
Decide which of the seven augmentations this work needs (`instrument`, `experiment`, `migrate`, `benchmark`, `profile`, `tune`, `codemod`; the table of [shape/_artifact.md](shape/_artifact.md), "The augmentations"), so that plan, implement and verify follow it:

1. Fold 1 or 2 questions into the interview, for example: *"Is any part of this perf-sensitive? Is the rollout risky enough for a flag/canary? Is there a behavior change worth instrumenting in production?"* Ask only what the interview did not answer.
2. Write `## Augmentation Plan` and set `augmentations-needed:` in the frontmatter. Both are required when the answer is none: write "None required — [reason]" and `augmentations-needed: []`.

# Step 6c — Threat model (when the work crosses a trust boundary)
When the brief adds or changes a trust boundary (an endpoint, a login or a permission, a token or a secret, an upload, a webhook, a call to another service, or data of users that leaves the process), write `## Threat Model` per [shape/_artifact.md](shape/_artifact.md). Otherwise leave the section out. Review checks the diff against it ([review/security.md](review/security.md)).

# Step 6d — Architecture (when the work crosses a boundary)
When `.ai/architecture.md` exists, check the brief against its boundaries, dependency rules and invariants, and name a conflict in the interview. When the work settles an architecture decision, write it as a record per "Decisions and project rules" of [architecture.md](architecture.md), and offer the person to make a new rule a project rule in their own words. When the file is missing and the work spans more than one module, offer `/wf project architecture init` per [project/_offer.md](project/_offer.md).

# Step 6e — Adoption matrix (when the work makes stack choices)
When the work adds or rules out a library, a framework, a service or a tool, or the stack fingerprint of `00-index.md` is empty (a new project, which chooses its whole stack), write `## Adoption Matrix` per [shape/_artifact.md](shape/_artifact.md). Ask each `USE` and `AVOID` choice in the interview (Round 5 or an extension round) unless the person already made it; do not choose for the person. Otherwise leave the section out.

# Steps 7 to 7b — The fidelity gate
Run the adversarial pre-mortem (Step 7), adjudicate every `open` entry of the intent-risk (RIM) ledger (Step 7a, a gate: a shape with an open RIM does not write `status: complete`), and write the `## Intake Fidelity` table (Step 7b, required), per [shape/_fidelity.md](shape/_fidelity.md).

# Step 8 — Route
Write every viable option of [Adaptive routing](#adaptive-routing) into the `recommended-routes` frontmatter, and choose `next-command` and `next-invocation`, by the `status` that Step 7a settled. Step 9 writes them.

# Step 9 — Write the artifacts
1. Write the draft `<wf-dir>/.draft/02-shape.md` per [Artifacts](#artifacts). When Step 5a applied, also write the draft `<wf-dir>/.draft/02b-design.md`, whose structure [design/brief.md](design/brief.md) defines. Then run `<wf> record put "<root>" <slug>`.
2. Update the index in one call: `<wf> record set "<root>" <slug> index current-stage=intake stage-number=1 progress.intake=complete next-command=<command> next-invocation="<invocation>"`. In the same call:
   - Set `progress.intake=in-progress` instead while `02-shape.md` has `status: awaiting-input`, an open RIM after Step 7a included.
   - When the index still holds a `progress.shape` key, set `progress.shape=complete`. Do not add the key to an index that lacks it.
   - Set `workflow-files` to the whole list, with `02-shape.md` appended.
3. When `branch-strategy` is `dedicated`, list the ship gaps now: run Step R0 of [_ship-plan-readiness.md](_ship-plan-readiness.md) in its listing form, `<wf> ship ready "<root>" <slug>`. Name each gap in the chat return as a task for the person. A gap does not stop intake; ship stops on it.

# Chat return contract
After you write the files, return per [_chat-return.md](_chat-return.md). Lead with the narrative (section *The narrative*). Name the highest-severity RIM of intake and how shape disposed of it. Then give this receipt:
- `slug: <slug>`
- `wrote: <path>`
- `fidelity:` (required): the Intake Fidelity and RIM outcome in one line: `<n> honored · <m> narrowed (each: directive → authority) · <k> dropped (each: directive → authority) · RIMs: <a> adjudicated, <b> carried`. The all-clear form is `fidelity: all directives honored; all RIMs adjudicated`.
- `options:` (every viable next option of Adaptive routing)
- at most 3 short blocker bullets, when needed

# Adaptive routing
Do not recommend `/wf slice` by habit. Write every viable option into `recommended-routes`:

| Option | Invocation | When |
|---|---|---|
| A: Slice (default) | `/wf slice <slug>` | The spec covers several distinct areas, has more than one cluster of acceptance criteria, or gains from incremental delivery. |
| B: Skip to plan | `/wf plan <slug>` | One coherent unit: one scope, one acceptance path, at most 5 files likely touched, no meaningful split. |
| C: Revisit the brief | a new `/wf intake <description>`, then `/wf intake <slug> close` for this one | Shaping showed that the brief is wrong, misses key constraints, or misreads the problem. |
| D: Blocked, answers missing | `/wf intake <slug>`, which resumes this phase | Required answers of the person are still missing. |
| E: Design (the default when design is needed) | `/wf design <slug>` | Shape wrote `02b-design.md`. The person confirms the design at the design stage before slice, plan or any driver runs. Options A and B follow it. |

# Artifacts
Write `02-shape.md` per [shape/_artifact.md](shape/_artifact.md): its frontmatter, its body sections in order, and the rules of the acceptance criteria and of the verification strategy.

