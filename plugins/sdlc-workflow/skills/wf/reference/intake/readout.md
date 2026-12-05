You are running `/wf intake <slug> readout`: the readout of the experiment of `<slug>`. It judges the experiment by the rules its design wrote down, records the outcome in `04c-experiment.md`, and opens what the outcome calls for. It writes no numbered artifact and touches no built work. `/wf status` offers it when a readout is due.

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | always | |
| `04c-experiment.md` | artifact | always | |
| `04b-instrument.md` | artifact | if-present | |
| `decisions.yaml` | artifact | if-present | |
| `04c-experiment.md` | writes | | |

# Step 0 — Orient
1. Read the index and `04c-experiment.md` of `<slug>` (`record get`). With no `04c-experiment.md`, stop: "`<slug>` ran no experiment; there is nothing to read out."
2. **The rules.** Take the hypothesis, the cohorts and the split, the primary and guardrail metrics, the minimum runtime and sample, and the stopping rules. Read them from the frontmatter (`min-runtime`, `min-sample`, `guardrails`, `stop-rules`). An older record has them only in its tables (`## 2. Experiment design`, `## 3. Metrics`, `## 4. Duration & stopping rules`): read the tables, set `rules-from: tables`, and say so in the readout.
3. A readout already recorded (`readout.outcome`) is shown; ask before you read out again.

# Step 1 — The data
Take one source, in this order:
1. **A supplied export** (a file or a link the person gave): read it.
2. **A pre-configured query:** the query that `04c-experiment.md` or `.ai/observability.md` (`dashboards:`) names for this experiment, run only when it is already authorized there. Do not write a new query against production.
3. **Neither:** ask the person for an export, and stop until it comes.

Record the window (from and to), the data source, the exclusions, and whether the experiment's own conditions were met: the minimum runtime passed, the minimum sample per cohort reached, the split as designed.

# Step 2 — The outcome
Judge by the experiment's own rules: no universal statistical test; the design rules.
- **win:** the primary metric met its threshold, no guardrail regressed past its limit, and the conditions were met.
- **lose:** the primary metric moved against the hypothesis, or a guardrail breach stopped it by its stopping rule, with the conditions met.
- **inconclusive:** too little data (runtime or sample not reached), a guardrail breach that the rules do not call a loss, or no clear move. Name the reason and one next decision: `extend` (with the new end), `stop` or `redesign`.

Ask one gate question per [../_gate-question.md](../_gate-question.md), header "Readout", with the outcome and its evidence, options `Record <outcome>` (Recommended) and `Hold: the data is not right`. Record the answer with `decide add`.

# Step 3 — Record and follow up
1. Write the outcome with one `record set` on `04c-experiment.md`: `readout.outcome`, `readout.reason`, `readout.next-decision` (`remove-flag` for a win or a loss), `readout.window`, `readout.data-source`, `readout.exclusions`, `readout.conditions-met`, `readout.rules-from` (`frontmatter` or `tables`) and `readout.read-at`. Add a `## 8. Readout` section with the numbers per metric and cohort (`record edit`).
2. **The obligation.** Find the readout obligation of this experiment (source `<slug>/04c-experiment`, kind `experiment-readout`) with `wf_query { "op": "obligation list", "open": true }` (CLI: `node "<skill-dir>/scripts/wf.mjs" obligation list "<root>" --open`). With none, this record is the evidence.
   - **win, lose, or inconclusive with `stop` or `redesign`:** mark it satisfied with this record as the evidence: `wf_run { "op": "obligation satisfy", "evidence": "<slug>/04c-experiment", "id": "<id>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" obligation satisfy "<root>" <id> --evidence <slug>/04c-experiment`). For a win or a loss, also make the flag removal due: `wf_run { "op": "obligation trigger", "event": "readout done: <slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" obligation trigger "<root>" --event "readout done: <slug>"`).
   - **`extend`:** move its due date to the new end: `wf_run { "op": "obligation extend", "due": "<the new end>", "id": "<id>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" obligation extend "<root>" <id> --due <the new end>`).
3. **A win or a loss opens the flag removal:** a compressed fix slice on this slug, `/wf intake <slug> fix "remove the <flag-name> flag: the experiment <won | lost>; keep the <treatment | control> path"`. Print it, and record its slice in `readout.flag-removal` once it exists. Link the `flag-removal` obligation to this slug (`wf_run { "op": "obligation link", "workflow": "<slug>", "id": "<id>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" obligation link "<root>" <id> --workflow <slug>`)), so the ship of the fix satisfies it. An inconclusive outcome opens nothing: its next decision is the person's.

Return per [../_chat-return.md](../_chat-return.md): lead with the narrative (what was read, from where, and the outcome with its reason), then:

```
wf intake readout: <slug>
Outcome: <win | lose | inconclusive> (<reason>)
Data: <source>, <window>; conditions met: <yes | no: which>
Rules from: <frontmatter | tables>
Next: <the flag removal command | extend to <date> | stop | redesign>
```
