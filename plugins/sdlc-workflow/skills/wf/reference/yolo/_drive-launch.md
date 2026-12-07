# The detached drive launch (a mode file of yolo.md)

The launch of Step 1 of [yolo.md](../yolo.md) that runs the drive with `--detach`:

- `--answered` names a JSON file that holds the `answered` array.
- `--review-findings` is the `reviewFindings: true` of the other hosts. The campaign walk passes it when the slug-wide review fixes only the findings that the walk put in the ledger (campaign.md, the action `fix-run`). `--fidelity-missing <k1,k2>` is `fidelityMissing`.
- **The person can look at the run at any time** in a second terminal: `wf_wait { "op": "progress watch", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" progress watch "<projectRoot>" <slug>`) prints where the run stands, each running agent with its minutes and the command it is in, and the last lines of the commentary. It prints again every 5 seconds until the run ends.
- **The outcome.** The watch message of the run end names `result.json` of the run folder. Its `result` is the `outcome` of Step 2.
- When the run stops before its end, run the command again with `--resume <run>`. The agents whose prompts did not change return their recorded results.
- With no `--detach`, the command runs in the foreground until the run ends and prints the `outcome` as JSON. Use that form only when the person asks for it: the session can say nothing while it runs. With `"drive": { "detachDefault": true }` in `.ai/sdlc-config.json`, the command detaches with no `--detach` on a host whose session ends its turn while the run goes on; `--foreground` then keeps it in the foreground.
