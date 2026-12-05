# A new project (greenfield)

Load this file when the stack fingerprint of `00-index.md` is empty: no manifest and no platform (`stack.languages` and `stack.platforms` are absent or `[]`). The project has no code to build on, so the first slice must give it a skeleton that builds, tests and deploys. Intake and slice list `greenfield` in `modes:` when they load it.

## Intake

1. Say in one line that the repo has no stack yet, and that the stack is chosen in shape (the adoption matrix of [shape.md](shape.md), Step 6e).
2. **Offer the ship plan.** When `.ai/ship-plan.md` does not exist, offer it per [project/_offer.md](project/_offer.md), as one option of a gate that Batch A asks anyway; with offers off, name `/wf project ship-plan init` in the chat return as the step after shape. Intake does not run it. When the person declines, ship asks again when it needs the plan.
3. Write `greenfield: true` into the `stack:` block, so that slice finds it without a second probe.

## Slice

1. **The scaffold slice comes first.** Its scope: the project layout, the manifest and lockfile of the chosen stack (`USE` rows of `## Adoption Matrix`), one smallest path through the product (a page, an endpoint, a command), the test runner with one passing test, the lint and type check, and CI that runs them. It has no feature acceptance criteria beyond that path.
2. **The walking-skeleton deploy criterion.** Give the scaffold slice one acceptance criterion: "Given the scaffold, when it is deployed to the first environment, then the smallest path answers there", `observable: true`, with its `verify:` stub naming the environment. When the project has no ship plan or no environment yet, write the criterion against a local production build (`build` then `start`) and record the residual per the force-scope rule of [shape/_artifact.md](shape/_artifact.md): cleared by the first deploy.
3. Every other slice `depends-on` the scaffold slice.
