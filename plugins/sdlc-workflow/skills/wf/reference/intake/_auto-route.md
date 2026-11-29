# Auto-route discriminators

Read this file when a description of the default branch could fit more than one pattern of the auto-route table of [intake.md](../intake.md). These are the near-collisions. A description that spans two patterns is not one strong match, so it falls to the default.

- `fix` vs `rca`: both describe something wrong. Propose `fix` only when the correction is self-evident and local. Propose `rca` when the cause is unknown and needs diagnosis.
- `refactor` vs `investigate`/`ideate`: `refactor` is a decision to restructure known code; `investigate` and `ideate` are still open questions. "Messy, and I'm not sure how" spans two, so it goes to the default.
- `ideate` vs `investigate`: `ideate` ranks improvement candidates with no target decision; `investigate` sketches approaches to a stated problem.
- `brainstorm` vs `ideate`: who generates the ideas, the person (`brainstorm`) or a scan of the codebase (`ideate`). "Brainstorm ways to X", with no thought of the person's own, is `ideate`.
- `brainstorm` vs `investigate`: `investigate` has a stated problem; `brainstorm` has none yet.
- `audit` vs `rca`: both hunt defects. Propose `rca` when the description gives a specific symptom ("X broke", "Y returns 500"). Propose `audit` when it names a subsystem to scrutinize and the defects are unknown.
- `audit` vs `discover`: `discover` judges a stated hypothesis (yes or no); `audit` has none, and lists the defects that the lenses find.
- `audit` vs `investigate`: `investigate` assumes that the problem is real and sketches approaches; `audit` decides whether problems exist at all.
- `fix` vs `hotfix`: propose `hotfix` only for an active production incident.
- `fix` vs `refactor`: `fix` changes behaviour; `refactor` keeps it.
- `discover` vs `rca` / `investigate`: `discover` tests a stated theory; `rca` starts from a symptom; `investigate` starts from a stated problem.
