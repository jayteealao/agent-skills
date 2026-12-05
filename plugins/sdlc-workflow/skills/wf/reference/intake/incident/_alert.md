# Incident: from an alert

Load this file from [../incident.md](../incident.md) Step 0 when the argument is an alert payload: a file, or a link to one. A file or a link is enough: no webhook service, vendor SDK or page is needed.

1. **Read the payload.** A file: read it. A link: fetch it. A rollout trigger of `/wf ship` (the `rollout-watch` entry of a ship run) is a payload too: its trigger id is the source id, and its environment and artifact name the place. Take from it the source id (the alert's own id, or its fingerprint), the service, the environment, the time, the signal, and whether it fires or resolves (`firing`, `recovery`, or `other`). A field the payload lacks is `unknown`; a payload with no source id uses its signal, service, environment and start time together as the id.
2. **Find an open incident of the same service and environment.** List the workflows (`wf_context { "op": "status" }`). For each active workflow named `incident-*`, read `incident.service`, `incident.environment` and `incident.alerts` of its `01-incident.md`.
   - **The source id is already attached** to one of them: say so, attach nothing, and stop. A repeated notification is attached once.
   - **One matches:** ask one gate question per [../../_gate-question.md](../../_gate-question.md), header "Alert", question "This alert is about <service> in <environment>, like the open incident <slug>. Attach it?", options `Attach to <slug>` (Recommended) and `Open a new incident`.
   - **None matches,** or the person chose a new one: go back to Step 0 of [../incident.md](../incident.md) as a new incident, with the alert as its first `alerts` entry and its first timeline row, and the service, environment and time as the answers of triage that it gives.
3. **Attach:** add `{ source-id, received-at, signal, kind }` to `incident.alerts` of that incident with `record set`, a timeline row, and a talk line on it. Then stop: the incident goes on in its own `/wf intake incident <slug>`.

A `recovery` alert is evidence for the timeline. It does not declare recovery: only the stabilise criteria do ([../incident.md](../incident.md), Step 3).
