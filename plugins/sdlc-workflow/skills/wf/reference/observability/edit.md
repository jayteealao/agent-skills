You are running `/wf project observability edit`, the block editor of the project-level `.ai/observability.md`. It edits the existing contract; it does not create one (`/wf project observability init` does) and does not build anything (`/wf project observability build` does).

It is the edit flow of the ship-plan, [ship-plan/edit.md](../ship-plan/edit.md) Steps S0 to S5, run on this contract. Follow those steps with the changes below; do not copy them here.

## The changes

- **S0.** The file is `.ai/observability.md`. With no file, stop: "No observability contract exists. Type `/wf project observability init` first."
- **S0.5.** A stage may call this editor inside its own gate ([project/_offer.md](../project/_offer.md)): a ship that changed an environment, or an incident retro that found a missing alert. It passes the blocks to amend: skip S1, as S0.5 of the ship-plan editor says.
- **S1.** Ask which block, with four options:
  - "Schema, emit, redaction (A–C)": the wide-event fields, the emit layer per unit, the redaction rules.
  - "Sampling, pipeline, backend (D–F)".
  - "Dashboards, provisioning (G–H)".
  - "Objectives": the journeys, their targets, the error budget, the alerts and the runbooks.
  Then ask for the letter in a follow-up, as S1 of the ship-plan editor does.
- **S2.** Re-run only that block's decision of [init.md](init.md) Step 3 (or the Objectives decision), each answer pre-filled with the current value. Skip the discovery pass.
- **S4.** Write only the changed block, bump `plan-version`, refresh `updated-at`. There are no derived fields.
- **S5.** The receipt is `wrote: .ai/observability.md`, `block-amended: <A–H | objectives>`, `plan-version: <new value>`. When the block is B, E, F, G, H or the Objectives, add: `next: /wf project observability build` brings the code, the pipeline, the alert rules and the runbooks in line with the contract.

Plain words reach this editor: "we now page on checkout errors" amends the Objectives; "move the traces to Honeycomb" amends Block F.
