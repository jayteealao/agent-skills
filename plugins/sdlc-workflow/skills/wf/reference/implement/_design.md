# Implement: the design context and the design build discipline

`implement.md` loads this file in mode `ui`: when the slice builds UI, or when `02b-design.md` or `02c-craft.md` exists. List `ui` in the `modes:` of the implementation record.

## The design planning artifacts

Apply them, apart from the augmentations ([_augment.md](_augment.md)):
- `02b-design.md`, the design brief: carry forward the design mode of each surface, the color strategy and the anti-goals.
- **Baseline design canon**, when the slice builds UI and neither `02b` nor `02c` exists: `design/_design-context.md` gives the design modes, the design laws and the motion summary. When the code touches motion, interface detail or typography, also read the `### In implement` block of `animate.md`, `polish.md` or `typeset.md`, and `_motion-build.md` when the code touches motion. Read them as judgment context: the steps that draw or approve screens belong to `/wf design`.
- **Recommended references**, when `02b-design.md` or `02c-craft.md` is present: take the union of `recommended-references:` of `02b-design.md` and `references-loaded:` of `02c-craft.md`, strip a trailing `.md`, remove duplicates, and read `design/<name>.md` for each name. An old reference name reads as its replacement: `quieter` and `distill` as `simplify`, `overdrive` as `bolder`, `delight` as `animate`. A reference is read-only judgment context: it settles a doubt about the visual contract and never widens the scope. When an entry names no file, log a one-line warning and go on.
- `02c-craft.md`, the visual contract. Each item of `## Mock fidelity inventory` is one more acceptance criterion: honour each one in the code. `## Implementation contract` names the token choices, the component decisions and the motion specs to follow.
- `## Component map` of `02c-craft.md` binds the build. Import each component that is in the code; do not build it again. Make each component of `components-to-build:` once, as a shared component, and run `wf_run { "op": "design component link", "code": "<file>", "name": "<its name in the code>", "key": "<key>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" design component link "<projectRoot>" <key> --code <file> --name <its name in the code>`). Do not add a second component for a part that the map names.
- With `screens:`, also read the screen pages of the slice from the paths that `wf_query { "op": "design approved" }` (CLI: `wf.mjs design approved`) prints, with the approval picture of each, and make the content of each `worst` state loadable in development (`design/_surface-later.md`).
- **Design moves.** For each move that the plan cites, read its playbook in `design/<name>.md` and apply it during the build. Then register it as a `design-<sub>` augmentation (`record set "<root>" <slug> index "augmentations+={type: design-<sub>, artifact: <file>}"`), and write `design-notes/<sub>-<timestamp>.md` (contract in `design/_output.md`, "Registration and the transformation artifact").
- When the contract cannot be built as drawn, stop per [../design/_lane.md](../design/_lane.md), and route to `/wf design <slug> amend`.

## Design build discipline

This section applies when the slice builds UI and a visual contract or the design canon applies.

1. List `ui` in the `modes:` of the implementation record.
2. Before the first edit of a UI file, load [../design/_craft-floor.md](../design/_craft-floor.md), once per slice. Check the result against its Refuse and Verify lists. A floor refusal that you introduce is a defect that review and verify send back.
3. When the deliverable is a reusable component (a primitive of the design system or a shared widget, not a one-off screen), apply [../design/_component-craft.md](../design/_component-craft.md): an API built for the developer first, good defaults, a memorable name, an example to touch.
4. **Contract-check pass**, when `02c-craft.md` was present. After you build against the visual contract, and before you write the implementation record, dispatch one fresh-context check agent. This is the blind pre-mortem pattern (`shape/_fidelity.md` Step 7), not a self-critique.
   - Give the agent only the contract inputs and the built surface: `02c-craft.md`, `02b-design.md`, the design-mode reference of each surface, and the screen pages and approval pictures of the slice, as the absolute paths that `wf_query { "op": "design approved", "slug": "<slug>" }` (CLI: `wf.mjs design approved "<projectRoot>" <slug>`) prints. A workflow from before the design surface has board PNGs instead.
   - Its charter: report each material departure from the mock fidelity inventory, the approved screens, the anti-goals and the design-mode rules, each with `file:line` evidence.
   - Fix each material defect that it reports. Record in `## Visual Contract Honored` what the pass caught, and the `file:line` where each fix landed.
   - With no sub-agent tool, run the check yourself against those inputs only ([../_subagents.md](../_subagents.md) "No sub-agent tool"), and write `contract-check: inline` in `## Visual Contract Honored`.
