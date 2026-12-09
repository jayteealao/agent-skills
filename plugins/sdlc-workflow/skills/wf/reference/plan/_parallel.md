# Plan: parallel plan mode

Load this file from [plan.md](../plan.md) for `/wf plan <slug> all` with no plans (`mode:parallel`).

For `all` with no plans:
1. Write the augmentations first, in this session, before you launch the agents. Each agent folds them into its steps and writes none.
2. Launch one sub-agent per slice, each at the **medium** tier per [_subagents.md](../_subagents.md). Give each the slug, its slice-slug, the content of `03-slice-<slice-slug>.md` and `02-shape.md`, the draft path `<wf-dir>/.draft/04-plan-<slice-slug>.md`, and the other slice-slugs. Each prompt carries the line `Prompt-fed inputs: 02-shape.md, 03-slice-<slice-slug>.md`, and includes [Step F](../plan.md#step-f--the-files-and-edges-of-the-plan) unchanged, with every reference path resolved to an absolute path per [_host-invocation.md](../_host-invocation.md).
3. Each agent runs the four research playbooks for its slice, writes its plan to its draft path with the `files:` and `edges:` of Step F, and runs `<wf> record put "<root>" <slug> 04-plan-<slice-slug>.md`. It never writes `04-plan.md`.
4. Wait for all of them, and read every plan with `<wf> record get "<root>" <slug> 04-plan-<slice-slug>.md`.
5. Run the cohesion check: shared files, ordered migrations, shared fixtures, breaking API changes, and configuration that interacts.
6. Run the [discovery](_research.md#discovery) once, for the decisions that cut across the slices.
7. Write the draft of the master `04-plan.md`, and put it. Only you write `04-plan.md`. On severe cohesion issues, recommend `/wf slice`.
