# Plan: the augmentations

Load this file from [plan.md](../plan.md) → "The run, in order" when `augmentations-needed` of `02-shape.md` names a type (`mode:augmentations`).

Write the augmentations after the research. Read `augmentations-needed` from the frontmatter of `02-shape.md`; when it is absent or `[]`, skip this section. Run the artifact-writing mode of each type, in this order: `instrument`, `experiment`, `migrate`, `benchmark`, `profile`, `tune`, `codemod`. Each one has one record for the whole workflow: when its record exists (`record get` exits 0), do not write it again, but read it and fold its content into the steps of this slice.

| Type | Do |
|---|---|
| `instrument` | Write `04b-instrument.md` per `augment/instrument.md`. Fold the signals into the plan steps. |
| `experiment` | Write `04c-experiment.md` per `augment/experiment.md`. Fold the flag and cohort wiring into the plan steps. |
| `migrate` | Write `04d-migrate.md` per the plan mode of `augment/migrate.md`. Each phase becomes its own plan step. |
| `benchmark` | Capture the baseline into `05c-benchmark.md` per `augment/benchmark.md` in baseline mode. Add a "compare after implement" step for verify. A second slice adds its targets to the existing baseline; it never runs again a baseline that has a comparison. |
| `profile` | When shape flagged a hotspot, run [augment/profile.md](../augment/profile.md) on it, and add a plan step that acts on the hotspot it finds. Its record is the `profile` entry of `augmentations:`: when it exists, read its `artifact` and do not profile again. |
| `tune` | Run the feasibility spike of `augment/tune.md`: write `05d-tune.md` with its baseline, and plan the rounds as steps. |
| `codemod` | Write `04e-codemod.md` per the plan mode of `augment/codemod.md`, with its dry run. The transform is one step of its own, with no hand edit in its commit; each exception is a later step. |

Each augmentation reference registers its entry in `augmentations:` of `00-index.md` with `status: ready` (`profile`: `complete`). An augmentation run here gives no hand-off of its own: plan's return carries one line for each, and plan's route stands.
