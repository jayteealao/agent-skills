# Output boundary & shared context
Apply `intake/_intake-context.md`: the External Output Boundary and the workflow-registry / slug rules. Do not restate them here.

You are running `/wf intake incident`, the response to a **live incident**: what is hurt, how to stop the hurt now, how to know it stopped, and the code fix after. The incident is run with the person. Triage asks and reads; every mitigation is confirmed by the person; no driver runs an incident (`/wf yolo` refuses it).

# Pipeline
`0·orient` → `1·triage` → `2·mitigate` → `3·stabilise` → `4·fix` → `5·hand off`

| | Detail |
|---|---|
| Requires | See [## Requires](#requires). Start from a description, an alert file or link, or resume an incident slug. |
| Produces | `00-index.md` (`type: index`, `workflow-type: incident`) and `01-incident.md` (`type: intake`): the facts in its `incident:` frontmatter, the timeline, the mitigations and the recovery in its body. |
| Skips | `shape`, `slice`, `plan`, `implement`, `verify`, `review` and `ship` are `skipped` in `progress:`: the code fix is a hotfix workflow of its own (Step 4). `retro` stays `not-started`. |
| Next | `/wf intake hotfix <description> from <slug>` for the fix; `/wf retro <slug> incident` after recovery. |

## Requires

| Input | Kind | When | Sections |
|---|---|---|---|
| `00-index.md` | artifact | on-resume | |
| `01-incident.md` | artifact | on-resume | |
| `decisions.yaml` | artifact | if-present | |
| `/.ai/ship-plan.md` | artifact | if-present | |
| `/.ai/observability.md` | artifact | if-present | |
| `intake/_intake-context.md` | procedure | always | |
| `intake/incident/_alert.md` | procedure | mode:alert | |
| `intake/incident/_separate-checkout.md` | procedure | mode:mitigate | |
| `intake/task.md` | procedure | mode:mitigate | Step 1 |
| `01-incident.md` | writes | | |

# Discipline
- **Unknown stays unknown.** A time, a cause or a number that nobody observed is written `unknown`, never a guess.
- **Mitigate with what can be undone.** Offer only the steps the ship-plan marks reversible, for the artifact and the environment it names. An irreversible step goes to the person with its runbook; you do not run it.
- **Recovery is an observation.** It is declared when the stabilise criteria were observed to hold, not when a change was made, and not when an alert says it resolved.
- **Escalation surfaces the action to the person.** Nothing is paged.
- **Every event goes on the timeline.** Post each phase change, mitigation and observation to the run's talk: `wf_run { "op": "talk post", "slug": "<slug>", "as": "session", "to": "all", "kind": "info", "text": "<…>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" talk post "<root>" <slug> --as session --to all --kind info --text "<…>"`).

# Step 0 — Orient
1. **Resolve the slug and the mode:**
   - The first token after `incident` names a workflow whose index has `workflow-type: incident`: **resume** at its `incident.phase`.
   - The argument is an alert payload (a file path, or a link): list `alert` in `modes:` and follow [incident/_alert.md](incident/_alert.md). It attaches the alert to an open incident of the same service and environment and stops, or seeds a new one here.
   - Otherwise a **new incident**. Name it per "New slug" of [_intake-context.md](_intake-context.md), with the form `incident-<service>-<short-description>`.
2. **Write the index first:** a conformant `type: index` (the field set of `intake/default.md`) with `workflow-type: incident`, the `progress:` of the table above, `intake: in-progress`, and `next-invocation: /wf intake incident <slug>`. Put it, so the incident resumes from any step.
3. **The timeline.** Read every event of this workflow once, with no wait: `wf_wait { "for": "run", "slug": "<slug>", "cursor": "E-0-0-0-0", "source": "all", "seconds": 0 }` (`lib/run-events.mjs`: driver journal lines, talk messages, job ends, watch events). `"seconds": 0` returns at once, with the events there are and the cursor; a new incident has none yet, so go on. When the deployed release is known (Step 1), read the workflow that shipped it the same way: its ship runs, its rollout watch jobs. Keep the returned cursor in `incident.timeline-cursor`; each later read starts from it, also with `"seconds": 0`, so the timeline stays live without reading twice and no read blocks the incident.

# Step 1 — Triage → `01-incident.md`
Triage reads and asks; it changes nothing. Ask at most 3 questions, and stop as soon as you have enough. Record each answer with `decide add` per [_decisions.md](../_decisions.md).
1. **What is hurt?** The service, the environment, the observed impact (who, how many, since when as far as known).
2. **When?** When it started, and when it was detected. Unknown is an answer.
3. **Who owns it?** The responsible person or role, and the escalation route.

**Severity:** in the scheme the ship-plan names (`incident-severities`, Block F), otherwise `low | medium | high | critical`; record the scheme in `severity-scheme`.

**The deployed release:** the newest `09-ship-run-*.md` whose `environment` is the incident's; else the deploy evidence (the version endpoint or the health check of Block D's `post-publish-checks`, the deploy tool's history, `git describe` of the deployed ref). Record `incident.deployed: { sha, environment, source }`, with `source` naming which.

**Stabilise criteria:** write them now, each measurable: a signal, its target, how long it must hold (`for-minutes`), and the `check` that reads it when one exists (a command, or a dashboard of `.ai/observability.md`). For example "error rate of checkout < 1% for 30 minutes", "the payments queue drained to 0".

Write the draft `<wf-dir>/.draft/01-incident.md`, then put it with `wf_run { "op": "record put", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record put "<root>" <slug>`). Its frontmatter is the intake set (`status`, `stage-number: 1`, `created-at`/`updated-at` per [_timestamp.md](../_timestamp.md), `tags`, `refs`, `next-command`, `next-invocation`, `recommended-routes`) plus:

```yaml
incident:
  service: <service>
  environment: <environment>
  impact: <observed impact, one line>
  severity: <value>
  severity-scheme: <ship-plan | default>
  detected-at: <iso-8601 | unknown>
  started-at: <iso-8601 | unknown>
  owner: <person or role>
  escalation: <route>
  phase: triage
  stabilise-criteria:
    - { signal: <signal>, target: <target>, for-minutes: <n>, check: <command or dashboard> }
  deployed: { sha: <sha | unknown>, environment: <environment>, source: <ship-run id | deploy evidence> }
  alerts: []
  mitigations: []
```

Body: `## Timeline` (`| Time (UTC) | Event | Source |`, oldest first, from Step 0 item 3 and the answers), `## Impact`, `## Stabilise Criteria`, `## Mitigations`, `## Recovery`.

# Step 2 — Mitigate
List `mitigate` in `modes:`. Set `incident.phase: mitigate`.
1. **The menu.** Build the options from `.ai/ship-plan.md`: Block E (`rollback-mechanism`, `rollback-cmd`, the `reversible-steps` of the stage that runs, a feature flag off when the mechanism is `feature-flag-off`) and Block F (each `recovery-playbooks` entry whose `triggers` match the symptom). Keep only the steps marked reversible, for the artifact and the environment the plan names for them. Class each by the blast-radius table of [task.md](task.md) (Step 1): a step on shared infrastructure is `shared-env`, and stops for the person's authorization.
2. **Ask** one gate question per [_gate-question.md](../_gate-question.md), header "Mitigate": each reversible step (with its command and its class), `Hand the irreversible steps to the person` (print each one with its runbook: you run none), and `No mitigation: go to the fix`. Record the answer with `decide add`. Triage never runs a step; only this confirmed answer does.
3. **Run the confirmed step:**
   - A rollback of a release with a `09-ship-run-*.md`: run `/wf ship <ship-slug> rollback <run-id>` ([../ship/rollback.md](../ship/rollback.md)), which keeps its receipts and its resume.
   - A rollback of a release with no ship run: `/wf ship <slug> rollback` on this incident, by the path "No ship run" of [../ship/rollback.md](../ship/rollback.md), which takes the sha and the environment from `incident.deployed`.
   - Another step (a flag off, a playbook step): run it. A step that changes the repository follows [incident/_separate-checkout.md](incident/_separate-checkout.md) first.
4. **Record** `{ step, source, reversible: true, confirmed-by, at, result }` in `incident.mitigations`, a row in `## Mitigations`, and a talk line.

# Step 3 — Stabilise
Set `incident.phase: stabilise`. Observe each criterion with its `check`; a wait between observations is a `talk job` that `wf_wait` waits on, never a `sleep`. A recovery notification of an alert is a timeline row, not an observation.
- **Met:** every criterion held for its `for-minutes`. Write the recovery declaration: `incident.recovery: { declared-at, observation, criteria-met }` and `incident.phase: recovered`, a `## Recovery` section with the readings, and a talk line. Recovery is not the fix: the time from `started-at` (or `detected-at`) to `declared-at` is the time to restore.
- **Not met:** say which criterion fails and by how much, and return to Step 2 with the next option, or escalate: surface the action and the owner to the person.

# Step 4 — Fix
The permanent fix is a hotfix of its own: `/wf intake hotfix <description> from <slug>`. It reuses this diagnosis: the symptom, the impact and the deployed release seed its brief, and it records `origin-incident`. Record `incident.fix: <hotfix-slug>` when it exists, and set `incident.phase: fix`. Run the hotfix in a separate checkout when the active one is busy ([incident/_separate-checkout.md](incident/_separate-checkout.md)).

# Step 5 — Hand off
Set `intake: complete`, `current-stage: retro`, and `next-invocation` to the hotfix while it is open, else `/wf retro <slug> incident`. The incident closes after its retro: `retro/_incident.md` reads this live timeline. Return per [_chat-return.md](../_chat-return.md): lead with the narrative, then:

```
wf intake incident: <slug>
Service: <service> in <environment> · severity <severity>
Phase: <triage | mitigate | stabilise | fix | recovered>
Mitigation: <step and result | none>
Recovery: <declared at <time> on <observation> | not yet: <criterion that fails>>
Fix: <hotfix-slug | /wf intake hotfix <description> from <slug>>
Next: <the command>
```
