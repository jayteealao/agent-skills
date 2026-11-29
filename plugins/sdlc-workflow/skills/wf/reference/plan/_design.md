# Plan: the design context

Load this file from [plan.md](../plan.md) Step 0, item 4, when design is needed (`mode:design`).

4. When design is needed, use the design context:
   - Read `design/_design-context.md` for its design modes, laws and motion summary. When the feature touches motion, interface detail or typography, also read `animate.md`, `polish.md` or `typeset.md`.
   - `02b-design.md` gives the design mode of each surface, the recommended references and the anti-goals.
   - `02c-craft.md` is the visual contract. Each `## Mock fidelity inventory` item becomes a plan step. When `screens:` is set, read the approved screen pages of the slice from the paths that `<wf> design approved "<root>" <slug>` prints; a step that builds a screen cites its screen key (`.ai/design/screens/<key>.html`, `design/_surface.md`). The `## Implementation contract` (tokens, components, motion specs) binds the plan; raise a conflict with it before implementation.
   - The design references are the union of `recommended-references:` in `02b-design.md` and `references-loaded:` in `02c-craft.md`, de-duplicated after you strip a trailing `.md`. An old reference name reads as its replacement: `quieter` and `distill` as `simplify`, `overdrive` as `bolder`, `delight` as `animate`. Every UI plan step cites its reference as a pointer ("follow `design/typeset.md` for type scale") that resolves to `design/<name>.md`.

## Design Components

- `## Design Components`, only when design is needed: the components of `## Component map` that the slice uses, and the component delta, per [design/_lane.md](../design/_lane.md). A component of `components-to-build:` gets its own plan step, before the first screen that uses it.
