# Auto-route signals

The one table of the phrases that point to a mode, read by the router ([route.md](../route.md), Step 3), by intake's auto-route ([intake.md](../intake.md)) and by study's classifier ([study.md](../study.md)). A description matches a row when it carries the row's intent, not its exact words. A description that matches two rows, or none strongly, is not one strong match.

<!-- generated from skills/wf/keys.json by npm run generate; edit keys.json -->
| Signal in the description | Route |
|---|---|
| A named, local defect with an obvious correction ("the label says 'Lable'", "total is off by one", "wrong colour on the button") | `/wf intake fix` |
| An active production emergency ("outage", "prod down", "users can't … right now", "urgent") | `/wf intake hotfix` |
| A cleanup or a restructure that keeps the behaviour ("this is messy", "tech debt in X", "extract/split/deduplicate", "clean up the structure of") | `/wf intake refactor` |
| Dependency maintenance ("update/bump/upgrade the dependencies/packages", "deps are outdated", "security advisories in deps") | `/wf intake update-deps` |
| A live incident to run: triage, mitigation and recovery before the fix ("we have an incident", "an alert fired", "I got paged", "errors are spiking in production", an alert file or link) | `/wf intake incident` |
| The result of an experiment whose readout is due ("read out the experiment", "did the test win", "the experiment results are in") | `/wf intake readout` |
| An open question of design or approach ("how should I …", "what are the options for …", "approaches to …") | `/wf study investigate` |
| A yes/no question about the truth of the system ("is it true that …", "does X actually …", "why does …") | `/wf study discover` |
| A defect hunt across a named subsystem with no specific symptom ("review/scrutinize/audit X for bugs, wrong assumptions, mistakes", "check the paint-ordering code for errors") | `/wf study audit` |
| A failure or a regression in the past tense, with an unknown cause ("X broke / stopped working / is blank/500/NaN after …") | `/wf study rca` |
| An open scan for improvements with no specific defect ("ideas for X", "what could we improve in …", "find things worth doing in …"), or a page, a changelog or an issue list to mine for improvements | `/wf study ideate` |
| The person's own thought, to examine ("help me think through …", "talk me through …", "rubber duck", "brainstorm with me") | `/wf study brainstorm` |
| A part of the code to understand before anyone changes it ("map the X module", "how is this codebase laid out", "walk me through the legacy X", "what calls what in …") | `/wf study map` |
| A build-or-buy choice, or a choice between outside libraries, services or products ("build or buy X", "which library should we use for …", "compare vendors for …", "X vs Y for …") | `/wf study evaluate` |
| A question to answer from sources, ending in an answer or a decision ("research …", "what is the current practice for …", "collect the evidence on …", "what do we know about …") | `/wf study research` |
| How a library, framework or SDK works, or its source ("study the source of <library>", "how does <library> work", "read the code of <dependency>") | the study-sources skill |

**Near-collisions.** When a description could fit two rows:

- `fix` vs `rca`: propose `fix` only when the correction is self-evident and local; `rca` when the cause is unknown.
- `fix` vs `hotfix`: `hotfix` only for an active production incident.
- `fix` vs `refactor`: `fix` changes behaviour; `refactor` keeps it.
- `refactor` vs `investigate`/`ideate`: `refactor` is a decision to restructure known code; the others are still open questions. "Messy, and I'm not sure how" spans two, so it goes to the default.
- `incident` vs `hotfix`: `incident` runs the response (triage, a reversible mitigation, recovery) and forks the code fix; `hotfix` is that code fix, when the cause is known and nothing needs mitigating first.
- `incident` vs `rca`: `rca` finds the cause of a problem that is not live; an incident that is live comes first.
- "Modernise / upgrade this legacy code" is `study map` (to understand it first) or `intake refactor` (to restructure it), not `modernize`: `modernize` backfills the records of a workflow.
- `readout` vs `study discover`: `readout` judges an experiment that the workflow ran, by its own recorded rules; `discover` tests a claim against the code.
- `ideate` vs `investigate`: `ideate` ranks improvement candidates with no target decision; `investigate` sketches approaches to a stated problem.
- `audit` vs `investigate`: `investigate` assumes that the problem is real and sketches approaches; `audit` decides whether problems exist at all.
- `discover` vs `rca` / `investigate`: `discover` tests a stated theory; `rca` starts from a symptom; `investigate` starts from a stated problem.
- `audit` vs `discover`: `discover` judges a stated hypothesis (yes or no); `audit` has none, and lists the defects that the lenses find.
- `audit` vs `rca`: `rca` when the description gives a specific symptom; `audit` when it names a subsystem to scrutinize and the defects are unknown.
- `brainstorm` vs `ideate`: who generates the ideas, the person (`brainstorm`) or a scan of the codebase (`ideate`). "Brainstorm ways to X", with no thought of the person's own, is `ideate`.
- `brainstorm` vs `investigate`: `investigate` has a stated problem; `brainstorm` has none yet.
- `map` vs `refactor`: legacy code that nobody knows yet starts with `study map`; once the target and the behaviour to keep are known, it is `intake refactor`.
- `map` vs `discover`: `discover` tests one claim; `map` charts an area and makes no claim.
- `evaluate` vs `investigate`: `evaluate` weighs outside options and building on criteria that you weight; `investigate` sketches ways to build it in this code.
- `research` vs `discover`: `discover` tests one claim against this code; `research` answers a question from every source, the code included.
- `research` vs `study-sources`: how one dependency works goes to the study-sources skill; `research` weighs several sources.
- `study-sources` vs `study`: a question about how a dependency behaves goes to the study-sources skill; a question about this project's own code goes to `study`.
<!-- end generated -->
