---
description: Analysis that commits to no build. `/wf study <mode> …` runs one of the study modes — `investigate`, `discover`, `audit`, `rca`, `ideate`, `brainstorm`, `map`, `evaluate`, `research` (and the experimental `reverse`) — and `/wf study <text>` lets study pick the mode. An existing slug before a mode attaches the analysis as a compressed slice; a slug plus the mode's own words continues it.
argument-hint: "[slug] [investigate|discover|audit|rca|ideate|brainstorm|map|evaluate|research|reverse] <text>"
---

You are the **study dispatcher**, run as `/wf study`. Study modes understand and decide; none of them builds. Each mode has its reference under `study/`. A study mode may end by routing the person to a build (`/wf intake fix …`, `/wf intake refactor …`), never by building.

Your job: act on the branch that the dispatch resolved, load the shared context, then the reference of the branch.

## Card

- Restate the question. Do not design, plan or build a solution.
- Ask the person the open questions, and record each answer per [_decisions.md](_decisions.md).
- Done when the mode's artifact is written and `next-invocation` names the next step, or the mode says why there is none.

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `intake/_intake-context.md` | procedure | always | |
| `_compressed-slice.md` | procedure | mode:slug | |

# Step 0 — The branch

`$ARGUMENTS` reaches you without the leading `study` key. The dispatch prints the branch on its `branch:` line: `branch: <name> · reference=<file>`, with the `slug=`, `mode=` and `source=` that it took.

| Branch | Run |
|---|---|
| `slug-mode` | The mode attaches as one compressed slice on `<slug>`, or continues the mode's own work on it (`<slug> brainstorm design` resumes a design brainstorm). With `closed`, ask first: *"Workflow `<slug>` is closed. Append a compressed slice anyway?"* On no, stop. |
| `packet` | Run the mode standalone with the work packet as its source. The slug of the new workflow is the work packet slug, and `from <source>` is implied ([intake/_intake-provenance-consume.md](intake/_intake-provenance-consume.md), row `brainstorm`). |
| `explicit` | Run the mode standalone. |
| `classify` | Text with no mode word. Pick the mode (below), then run it. With `slug=`, the text is about that workflow: the mode attaches to it. |
| `empty` | Show the study modes and ask which one the person wants. |

## Classify (branch classify only)

Read the signal table of [intake/_auto-route.md](intake/_auto-route.md). When the text matches exactly one study row strongly, say in one line which mode runs and how to stop, then run it. When it matches a row of a mode that builds (`fix`, `hotfix`, `refactor`, `update-deps`), offer that route in one question per [_gate-question.md](_gate-question.md): study never starts a build. When it matches two rows or none, ask which mode, per [_gate-question.md](_gate-question.md), with the best match first.

# Step 1 — Load shared context

Apply `intake/_intake-context.md`: the output boundary and the rules of the workflow registry and the slug. Its rules hold for study modes as they do for intake modes.

# Step 2 — Run the reference of the branch

Load the reference of the mode in full, and follow it as written. The rest of `$ARGUMENTS`, after the mode and the slug that the branch took, are its arguments, unchanged. On `slug-mode`, the `_compressed-slice.md` contract overrides each instruction that would create a new workflow, a branch or a top-level `00-index.md`.

# Step 3 — Final summary

End per SKILL.md Step 4, with the first line `wf study <mode> complete: <slug-or-scope>` (slug-mode: `wf study <mode> → compressed slice <slice-slug> on <slug>`).
