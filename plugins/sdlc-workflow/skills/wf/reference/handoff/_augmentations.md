# The augmentation inputs — handoff Step 0, item 8

Load this file from [handoff.md](../handoff.md) Step 0, item 8, when the index has `augmentations:` or the workflow has a design record (`mode:augment`).

8. **Use the augmentation inputs.** Use `02b-design.md` and `02c-craft.md` for the design modes, the anti-goals and the visual contract; each item of the mock fidelity inventory of `02c-craft.md` is a user-visible change that the PR description shows. Each entry of `augmentations:` in the index appears in `## Augmentations Applied`, `## Reviewer Focus Areas`, or both, in these words:

   | Type | Words |
   |---|---|
   | `design-harden` | "Accessibility improvements applied — N components updated, axe-core scan clean" |
   | `design-optimize` | "Performance improvements — measured Xms reduction in [metric]" |
   | `design-adapt` | "Improved mobile/tablet/dark-mode behavior" |
   | another `design-*` | "Visual refresh of [surface area]" or "Design quality review pass — N findings addressed" |
   | `instrument` | "Added observability — N signals for previously unobserved code paths" |
   | `experiment` | "Wrapped behind feature flag with cohort split for measured rollout" |
   | `benchmark` | "Performance baseline taken; verify-stage comparison: <within tripwires / regression>" |
   | `migrate` | "Schema change in <N> phases (expand, migrate, contract); run up and down on a scratch database: <passed / not run>" |

   Do not cite workflow artifact paths or sub-command names in an external field. One exception: when git tracks `.ai/design/`, the PR body may show each board and capture pair as images ([design/_surface.md](../design/_surface.md)).

## The section

- `## Augmentations Applied`, only when `augmentations:` is not empty: every augmentation in the user's words, grouped as Design improvements, Observability, Experimentation and Performance, each with the effect that a user sees and the path of its verification evidence. Do not cite workflow artifact paths or sub-command names.
