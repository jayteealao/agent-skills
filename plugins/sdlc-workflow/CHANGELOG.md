# Changelog

All notable changes to the sdlc-workflow plugin will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [10.0.0-next.78] - 2026-12-25

- feat(sdlc-workflow): an artifact page can load large data files of its own folder

## [10.0.0-next.77] - 2026-12-25

- feat(sdlc-workflow): one wait covers several jobs, and a wait ends within 4 minutes so an agent keeps its prompt cache
- fix(sdlc-workflow): a records sync keeps the saved file times, so git status does not read every record again

## [10.0.0-next.76] - 2026-12-22

- feat(sdlc-workflow): an artifact skill lists the artifacts of the repo, and a page shows the rows an agent keeps on it as they change

## [10.0.0-next.75] - 2026-12-22

- feat(sdlc-workflow): /wf artifact makes pages, charts, diagrams, decks, boards and films to look at and comment on
- feat(sdlc-workflow): the records keep a place for artifacts, and each version and comment is a unit of its own

## [10.0.0-next.74] - 2026-12-20

- test(sdlc-workflow): the status gives the count of its slices, and a carry is refused only to a slice that this one builds on
- fix(sdlc-workflow): an accept closes a verify only when it names every failing item, and a restart does not verify an accepted slice again
- fix(sdlc-workflow): the review at the end of a run waits for every slice, and a short roster read drops none
- fix(sdlc-workflow): an implement or a verify whose plan does not hold gets a new plan, in the same run and after a restart
- fix(sdlc-workflow): a prototype decides and keeps its records in its own worktree when git ignores .ai, with a synced copy of its ledger
- fix(sdlc-workflow): each red test of a check can go to its own open slice, and a split keeps the tests that were carried to it
- fix(sdlc-workflow): the watch of a run starts again when it ends before the run does
- fix(sdlc-workflow): a row of the Intake Fidelity table, or a note of what a packet took up, no longer cancels a design approval
- fix(sdlc-workflow): an owed check is met by its command with the placeholders filled in, and never waits for a bare file name
- fix(sdlc-workflow): a measure line of a plan keeps its id, its optional mark counts, and two lines of one name each take a result
- fix(sdlc-workflow): a known red is found in the log of bun, of a nextest time limit and of a launcher's list

## [10.0.0-next.73] - 2026-12-19

- feat(sdlc-workflow): the canvas marks what looks different, undoes a move, names its links, and keeps off a fold

## [10.0.0-next.72] - 2026-12-19

- feat(sdlc-workflow): the controls of the design canvas are small islands, on the board and in an open screen

## [10.0.0-next.71] - 2026-12-19

- feat(sdlc-workflow): approve the screens of a workflow on the canvas
- feat(sdlc-workflow): a screen of the design canvas opens at full size, with working links and Back
- feat(sdlc-workflow): two versions of a screen compare by a swipe and by the list of their changed texts
- feat(sdlc-workflow): a review row shows the newest picture of the built screen when no approval picture fits
- feat(sdlc-workflow): the design canvas marks the comments that the person did not read
- feat(sdlc-workflow): the design canvas shows the questions that a workflow saved for the person
- feat(sdlc-workflow): the design canvas has commands: a search of Ctrl K, more keys and a shortcut sheet
- fix(sdlc-workflow): a hidden canvas tab holds no connection, so a seventh tab loads
- feat(sdlc-workflow): the design canvas floats its panels, and has a board on tablets and open foldables
- feat(sdlc-workflow): the names on the design board read at every zoom
- feat(sdlc-workflow): one palette, one text scale and a theme choice for the design canvas

## [10.0.0-next.70] - 2026-12-12

- fix(sdlc-workflow): one picture gives one image reference, parked lines stay short, and a failed check shows its problems

## [10.0.0-next.69] - 2026-12-11

- fix(sdlc-workflow): a graduated prototype hands its proof and the person's words to intake

## [10.0.0-next.68] - 2026-12-11

- feat(sdlc-workflow): verify always runs beside the next implement while a slice is open
- feat(sdlc-workflow): independent long jobs start at once, and hosts are resources of the project
- feat(sdlc-workflow): independent fixes of a verify or review run in parallel, and the stage merges and checks them
- feat(sdlc-workflow): a run that proves waits until the work is settled, and a known red is named once
- feat(sdlc-workflow): a held question reaches the person at once and parks only the work it blocks
- fix(sdlc-workflow): the prose and the driver state the same verify rounds, fix slots and check cap

## [10.0.0-next.67] - 2026-12-11

- fix(sdlc-workflow): a records sync never reads a remote it could not see as a remote with no files

## [10.0.0-next.66] - 2026-12-09

- test(sdlc-workflow): the CLI golden output leaves out the since-away view, which depends on wall-clock gaps
- fix(sdlc-workflow): keeping the exact changes only measures what is left, and the exact bar keeps the coarse floor
- fix(sdlc-workflow): a brief says to read the stage reference whole, and every cut names a real read of its whole
- fix(sdlc-workflow): the small path with no remote offers the local merge, and a kept branch is named
- fix(sdlc-workflow): with no remote, ship runs no remote step and finishes every branch strategy on the local base
- fix(sdlc-workflow): an unattended ship merges only in its Ship phase, on the yes option itself, and stops on a stack with no destroy pattern
- fix(sdlc-workflow): the destroy gate reads the plan JSON, and its answer covers one run and one destroy list
- fix(sdlc-workflow): the sub-agent rules keep what the shorter form had dropped
- fix(sdlc-workflow): the design skip command sets ux-impact: none, so the record write takes it
- fix(sdlc-workflow): an issue with no proposed slice is never left waiting in silence
- fix(sdlc-workflow): a Stop ends the design stage, and the approval is asked once
- fix(sdlc-workflow): a picked consent option with a condition in its lead-in is no consent
- fix(sdlc-workflow): benchmark and tune work per slice when every slice is planned up front
- fix(sdlc-workflow): the last verify round of a slice gets its receipt re-run and the delegate accept, and every verify behind counts toward the cap
- fix(sdlc-workflow): a stage brief's bound is 30,000 characters, an implement keeps its whole plan, and no cut makes a section longer
- feat(sdlc-workflow): an optimize loop may change results, and the person accepts the change once at finish
- feat(sdlc-workflow): the optimize loop profiles again after a keep that moved the metric more than 10%
- feat(sdlc-workflow): a change the guard proves exact clears a lower keep bar
- test(sdlc-workflow): the CLI golden file follows the new help, brief and ship forms
- feat(sdlc-workflow): the wf tools load in less context, and help names every op
- feat(sdlc-workflow): a stage reads the parts of its references it needs, and waits and reads come compact
- feat(sdlc-workflow): a stage brief keeps to its bound, and says so when it cannot
- fix(sdlc-workflow): the design approval is recorded from the picked Approve, so the person is asked once
- fix(sdlc-workflow): an extension stops on a study workflow of every study mode
- fix(sdlc-workflow): a closed brainstorm board refuses quick capture
- fix(sdlc-workflow): the sub-agent rules sit under one heading, so every dispatch loads all of them
- fix(sdlc-workflow): the ship reference stays within its load budget
- feat(sdlc-workflow): yolo asks once at the start whether a clean run ships, then ships
- feat(sdlc-workflow): a repo with no remote finishes ship on its local base
- fix(sdlc-workflow): every adb example names the emulator, and the android adapter uses the android CLI where it can
- fix(sdlc-workflow): augmentations measure every slice and register once, and the ship-plan and observability references follow their own rules
- fix(sdlc-workflow): design record, direction and sync after a slug reach the upkeep, and the design references say what each host and scout can do
- fix(sdlc-workflow): design next and check print the ask they name, yolo reads the design gate from code, and a review counts only when a reviewer or the person ran it
- fix(sdlc-workflow): every cut text says where it was cut and where the whole is
- feat(sdlc-workflow): ship asks before an infrastructure apply destroys or replaces
- fix(sdlc-workflow): "add a slice" needs a proposed slice, and the person's answer is never swapped
- fix(sdlc-workflow): a picked "Yes — <step>" option gives the consent
- fix(sdlc-workflow): the design contract check runs inline when no sub-agent tool is there
- fix(sdlc-workflow): review runs its second pass inline when no sub-agent tool is there
- fix(sdlc-workflow): the verify that runs once more counts in the cap of 3 verify rounds of a slice
- fix(sdlc-workflow): the optimize noise floor follows the run as the machine gets quieter
- fix(sdlc-workflow): optimize commits follow the project's commit convention, and a hook refusal is not the idea's fault
- feat(sdlc-workflow): the cost ledger measures each stage's context
- fix(sdlc-workflow): shared references stay within their load budget
- fix(sdlc-workflow): the person's answers reach the person, and one rule says how each is recorded
- fix(sdlc-workflow): the update-deps exec hands over like every stage, and driver and brief text follow the code
- fix(sdlc-workflow): intake, study, shape and plan references follow the code, and every dispatch names its tier
- fix(sdlc-workflow): stage and core references say what the code does, and the audit triage gate covers every ledger
- fix(sdlc-workflow): messages, waits and tool forms say what the host can do
- fix(sdlc-workflow): record names say where they live on disk
- feat(sdlc-workflow): the models block names the model of each tier
- fix(sdlc-workflow): a single-lens audit resolves only the findings of its own lens
- fix(sdlc-workflow): a close by hand keeps the design rounds in the history
- fix(sdlc-workflow): the rollback workflow withdraws the bad release, and a No-Go stamps nothing
- fix(sdlc-workflow): references, hook text and comments agree with what the code does
- feat(sdlc-workflow): a well-defined job of up to two slices takes the small path by default
- fix(sdlc-workflow): the review references name the refuter tier, not a model, as every host maps its own
- fix(sdlc-workflow): bookkeeping agents that copy command output run on Haiku, and the refuter tiers say what runs
- fix(sdlc-workflow): references and drivers agree with the code they drive

## [10.0.0-next.65] - 2026-12-08

- test(sdlc-workflow): two tests no longer depend on the gh login and git identity of the machine
- fix(sdlc-workflow): reds go forward to verify when fix rounds run out, and a routed-back slice is planned again

## [10.0.0-next.64] - 2026-12-08

- fix(sdlc-workflow): stages settle owed passes from recorded evidence, and change sets move dependent slices together

## [10.0.0-next.63] - 2026-12-07

- fix(sdlc-workflow): a board key can name its list, so a change set edits a packet whose thread shares its key

## [10.0.0-next.62] - 2026-12-07

- feat(sdlc-workflow): change a running list with change sets, measures and pairing checks

## [10.0.0-next.61] - 2026-12-05

- feat(sdlc-workflow): study key, runs that survive the session, project contracts and new kinds of work
- fix(sdlc-workflow): a verify pass holds after a rebase that keeps the code

## [10.0.0-next.60] - 2026-12-05

- fix(sdlc-workflow): a stage that fills its context hands over to a fresh agent instead of ending the run

## [10.0.0-next.59] - 2026-12-05

- feat(sdlc-workflow): each commit of a run reaches the chat as it lands

## [10.0.0-next.58] - 2026-12-05

- fix(sdlc-workflow): the watch wait starts the watch job, and a client with no Tasks gets the Monitor watch

## [10.0.0-next.57] - 2026-12-05

- fix(sdlc-workflow): a run whose run-end agent ended after the run-end line is not live

## [10.0.0-next.56] - 2026-12-05

- fix(sdlc-workflow): an issue answer parks before it proposes, and a proposal goes to the records store

## [10.0.0-next.55] - 2026-12-04

- fix(sdlc-workflow): the open gaps of the filed reports
- fix(sdlc-workflow): the bugs of the watch run, and the talk push and the MCP watch on by default

## [10.0.0-next.54] - 2026-12-04

- test(sdlc-workflow): drop a talk job test that fails at random
- feat(sdlc-workflow): yolo.watch "task" lets the session wait for the watch on the MCP
- feat(sdlc-workflow): wf_wait waits on the yolo watch, and the watch starts as a job
- feat(sdlc-workflow): the yolo watch numbers its events in a file, and the run reader reads them
- fix(sdlc-workflow): the talk pointer rides the PreToolUse process, so a shell call starts no second hook
- Merge delivery to agents: the unread notice, late steers hold step complete, control redirect, reading points for scouts and orchestrate agents, and an opt-in push hook
- test(sdlc-workflow): the CLI golden output carries control redirect
- feat(sdlc-workflow): a hook can point a sub-agent at the messages that wait for it
- feat(sdlc-workflow): review scouts and orchestrate agents read the talk of the run
- fix(sdlc-workflow): an orchestrate run over several repos checks git in each repo
- feat(sdlc-workflow): control redirect changes the course of a running agent
- feat(sdlc-workflow): a wf write tells an agent what waits for it, and late steers hold step complete
- fix(sdlc-workflow): an accepted partial verify settles its slice, and a branch move does not verify it again
- docs(sdlc-workflow): a PR thread that the person declined is dismissed with the id of the person's answer
- Merge the run fixes: jobs in the caller's checkout, posts to the driver reach the session, agents bound to their actor, refuted findings dismissed with a reason, and smaller fixes
- test(sdlc-workflow): the step check job test names the checkout of its job
- Merge review depth: a scout method, findings that keep both bugs and clear only on evidence, tiered refuters, and a review eval
- Merge the coverage additions: migrate, store templates, load, incident, rollout, threat model, secrets, multi-repo, i18n, deprecation, pipelines, fleet
- test(sdlc-workflow): the CLI golden output does not depend on the length of the checkout path
- test(sdlc-workflow): the forms golden carries --refuted-by and the longer briefs
- feat(sdlc-workflow): the release warns when changed code has no live run since its last change
- feat(sdlc-workflow): review scouts work by a method and prove each finding
- feat(sdlc-workflow): load targets, incident retros, staged rollouts and more coverage
- fix(sdlc-workflow): the PATH of the caller in the login shell, logged silent failures, and held issue asks
- feat(sdlc-workflow): status advise can run independent workflows as a fleet
- feat(sdlc-workflow): an orchestrate contract can span several repos
- fix(sdlc-workflow): a finding is cleared only on evidence
- fix(sdlc-workflow): a finding that a refuter refuted is dismissed with its reason, without the person
- fix(sdlc-workflow): an agent is the actor that it first names in the talk of a run
- feat(sdlc-workflow): store release templates for Android, iOS and signed desktop apps
- feat(sdlc-workflow): the migrate augmentation plans a schema or data change before the build
- fix(sdlc-workflow): two bugs on one line stay two findings
- fix(sdlc-workflow): a post to the driver reaches the session, and a re-armed watch replays no closed message
- feat(sdlc-workflow): an eval of review quality on a fixture with planted defects
- fix(sdlc-workflow): a talk job runs in the folder of the call, not the project root
- test(sdlc-workflow): behaviour tests for the talk forms, run events, branch liveness and shell words
- feat(sdlc-workflow): lint:drift finds a relative import of a file that git does not track

## [10.0.0-next.53] - 2026-12-03

- fix(sdlc-workflow): Git Bash is found by Windows paths on every host, and a test skips a file git removed
- feat(sdlc-workflow): a packet reads its list live, and a list's copies move to one place

## [10.0.0-next.52] - 2026-12-02

- fix(sdlc-workflow): design comments with no slug, typed answers as proof, and a file of the person's entries
- feat(sdlc-workflow): a driven run checks each slice against its plan while it runs

## [10.0.0-next.51] - 2026-12-02

- fix(sdlc-workflow): briefs come whole with what binds first, and the tools take the names agents use

## [10.0.0-next.50] - 2026-12-02

- fix(sdlc-workflow): no dead ends, no silent gaps, no late requirements for agents

## [10.0.0-next.49] - 2026-12-01

- fix(sdlc-workflow): the rules audit names each restated pair once
- feat(sdlc-workflow): the rules audit reports only issues, carried reds that wait show in status, and decide end takes many ids
- feat(sdlc-workflow): import a project's old carried list into wf, and audit rules and steers for conflicts
- fix(sdlc-workflow): the stage that finds a red fixes it, and a red carries forward to a later slice that owes it

## [10.0.0-next.48] - 2026-12-01

- docs(sdlc-workflow): the fix-round wording fits the implement load budget
- fix(sdlc-workflow): slice checks read the tree and the plan as they are, and the fix-round limit counts only reds that stand
- fix(sdlc-workflow): an op takes a code field, long JSON lines page in full, the shell note names multi-word ops, and the slug-wide review finds its base
- fix(sdlc-workflow): scratch worktrees survive long paths, suites run in Git Bash, old deferrals do not block writes
- fix(sdlc-workflow): an accepted verify passes on its record, and a hand-written agent-end closes its agent
- fix(sdlc-workflow): orchestrate matches folder and glob entries of a unit, and a review of fix commits resolves only the fixed findings

## [10.0.0-next.47] - 2026-12-01

- fix(sdlc-workflow): campaign move counts a packet as started once its build began, not once it opened

## [10.0.0-next.46] - 2026-12-01

- feat(sdlc-workflow): the person can move a packet in the list, and confirm places a proposal where the person names
- fix(sdlc-workflow): a test run never waits forever, and the design checks always end their browser

## [10.0.0-next.45] - 2026-11-29

- fix(sdlc-workflow): answers from a nested clone reach the project log; slug mode starts the slice roster; step check runs beside unrelated changes
- fix(sdlc-workflow): jobs and step checks run in a login Git Bash on Windows; a check whose shell did not find a command is not met
- fix(sdlc-workflow): tool calls take a list or a map sent as JSON text; code-mode set reads a CLI form; slice-order takes the root
- feat(sdlc-workflow): orchestrate runs converge: standing rules judged at the end, frozen validators, script-written tasks, limits

## [10.0.0-next.44] - 2026-11-29

- fix(sdlc-workflow): a short op name that can mean an effect asks the person, and reshape runs only in wf_person
- Merge branch 'worktree-agent-a741b92dc9798ec6f'
- Merge branch 'worktree-agent-a7d0e24ec6f8862b3'
- feat(sdlc-workflow): the campaign lands each packet as its own PR, in four phases
- feat(sdlc-workflow): a work packet keeps the plugin version it started with
- feat(sdlc-workflow): the review checks the diff against each project rule that has a check
- test(sdlc-workflow): delete two job tests that fail at random
- docs(sdlc-workflow): a fix of the yolo driver goes into its modules
- fix(sdlc-workflow): the verify steps run 1 to 12 with no gap, and the driver points the no-sub-agent fix at verify/_fix-round.md
- feat(sdlc-workflow): one notation of a wf call renders as its tool call and its command line
- fix(sdlc-workflow): each op is listed in one tool, every op is named or internal, and yolo-watch control names the wf.mjs form
- refactor(sdlc-workflow): the stage contract of a driven agent lives in lib
- refactor(sdlc-workflow): the yolo driver imports its rules from lib
- refactor(sdlc-workflow): the yolo driver is built from modules
- test(sdlc-workflow): the CLI golden masks a short sha made of digits alone
- fix(sdlc-workflow): lint:drift checks the pointers of the drivers, step numbering, blocked commands and messages
- fix(sdlc-workflow): the references state each rule once, number their steps in order, and give runnable commands
- test(sdlc-workflow): the CLI golden prints the rules of the environment, the --args line and --walk
- fix(sdlc-workflow): a stop of a yolo run has a class, a fault of wf is filed as a report with one resume question, and a steering veto stops a run once
- fix(sdlc-workflow): a run records what it drives in progress.json, and the staging of a relaunch gives it back
- fix(sdlc-workflow): every script of a run runs from the folder of the skill, the staging names the watch to start, and a run with no watch says so
- fix(sdlc-workflow): a refused --args or --args-file names its fix
- fix(sdlc-workflow): any wf.mjs form takes its fields as JSON with --args-file or --args -, and the optimize journal line goes as flags
- fix(sdlc-workflow): every agent prompt that code builds carries the rules of the environment, and the yolo driver caps the agents it runs at once
- fix(sdlc-workflow): the watch never calls a run quiet or ended while an agent is open, the run view lists every running agent, and a merge is news
- fix(sdlc-workflow): a placeholder of several words is one word of a call, and lint:drift checks the calls and the holds
- fix(sdlc-workflow): a fix branch that cannot merge is carried into the next implement, and a failed verify behind goes back to implement
- feat(sdlc-workflow): a held question that a standing answer covers is recorded by standing rule, not asked
- fix(sdlc-workflow): implement, verify and review can run on a short base behind a switch that is off
- fix(sdlc-workflow): lint:drift holds the words that each /wf call loads to a budget
- fix(sdlc-workflow): each stage reference loads its rare paths by mode, and the brief gives the source mode
- fix(sdlc-workflow): a yolo stage prompt carries only its own clauses, and the watch prints what changed
- fix(sdlc-workflow): a new stage record drafts from its skeleton, and a put holds the size of a body
- fix(sdlc-workflow): the dispatch names the contracts of each call and the branch of an intake
- test(sdlc-workflow): the integration tests make the moves that the roster, the step plan, the held questions and the status summary allow
- fix(sdlc-workflow): the design usage lists the --full form of design status
- fix(sdlc-workflow): a held question, a try-out and the run-decisions steer take the answer of the person by name
- fix(sdlc-workflow): the integration tests run their writes of the person as the person
- fix(sdlc-workflow): the references say who records the words of the person
- fix(sdlc-workflow): the hooks keep an agent out of the stores of the person
- fix(sdlc-workflow): a write in the name of the person needs proof that the handler checks
- fix(sdlc-workflow): the shared statuses and enums live in one module, and lint:drift holds every copy
- fix(sdlc-workflow): the gates of ship, review, findings, questions, issues and reports check who decided
- fix(sdlc-workflow): roster statuses move only along their transitions, and every roster write holds the limits
- fix(sdlc-workflow): fix rounds count from the first red, and each step command holds the limit
- fix(sdlc-workflow): a hand-run verify ends through the same gate as a driven one
- fix(sdlc-workflow): each wf read prints a summary by default, and the MCP server pages a large result
- fix(sdlc-workflow): the references read the growing stores through their wf reads, and the lint refuses a whole read
- fix(sdlc-workflow): the stores that grow with a run move their old rows to a history file
- fix(sdlc-workflow): design review packets are compact JSON under 20,000 characters, with a table of contents
- docs(sdlc-workflow): the stages name profile covered and profile affected in place of a whole-run count
- feat(sdlc-workflow): suite receipts cover code, so a whole run never repeats on covered code
- chore(sdlc-workflow): measure the output of each wf operation and the words each stage loads
- test(sdlc-workflow): the tests check behaviour, and lint:drift checks the facts of the prose

## [10.0.0-next.43] - 2026-11-28

- fix(sdlc-workflow): the deferral counts read the recorded classification, and a verify after a send-back starts from the one before
- fix(sdlc-workflow): a verify runs behind only beside an implement, and a verify at the tip starts from the one behind
- fix(sdlc-workflow): a residual that the verify classified as build-capability owes no probe receipt

## [10.0.0-next.42] - 2026-11-28

- fix(sdlc-workflow): an answer picked in the question tool records with no second ask

## [10.0.0-next.41] - 2026-11-27

- fix(sdlc-workflow): a change that this computer committed itself is not parked as another computer's

## [10.0.0-next.40] - 2026-11-27

- feat(sdlc-workflow): agents report faults of wf itself, triaged, for the person to decide
- fix(sdlc-workflow): the references say what the code does for stops, splits, limits and issues
- fix(sdlc-workflow): campaign split keeps nothing when it fails, and runs for an agent

## [10.0.0-next.39] - 2026-11-27

- feat(sdlc-workflow): work that is not built yet takes up what changed after its plan
- feat(sdlc-workflow): a plan may mark a risky step as a probe, and its check is quick
- feat(sdlc-workflow): a step only writes, and every test runs once at the end of the stage
- fix(sdlc-workflow): a packet split from another keeps the decisions of the whole packet
- fix(sdlc-workflow): a compose sync reads only what changed, and a backlog of images does not hold it

## [10.0.0-next.38] - 2026-11-27

- feat(sdlc-workflow): split and merge slices, split a started packet, and stop a run after a step
- feat(sdlc-workflow): the roster is the one source of slice state, and project limits bite on write
- feat(sdlc-workflow): a run places each issue it finds at the lowest rung that takes it

## [10.0.0-next.37] - 2026-11-26

- fix(sdlc-workflow): code of the wf tools may declare open, process or module
- feat(sdlc-workflow): wf tool writes show what they changed
- feat(sdlc-workflow): wf tool calls that teach, a call sheet, and a smaller tool list
- fix(sdlc-workflow): a sub-agent records no answer by the person through decide add --file
- test(sdlc-workflow): the two arms of the eval differ only by the wf tools
- feat(sdlc-workflow): several steps in one wf_step call, help in tool terms, and a job wait
- test(sdlc-workflow): the measure counts a call of wf through a shell variable
- test(sdlc-workflow): the cli arm of the eval starts no MCP server
- test(sdlc-workflow): an eval pass does not write into the folder of an earlier one

## [10.0.0-next.36] - 2026-11-26

- feat(sdlc-workflow): the release takes --no-ci and --no-smoke
- test(sdlc-workflow): the eval of the wf tools, and the live counts of the calls of wf
- fix(sdlc-workflow): a brief rewritten after the design approval unsettles the design
- docs(sdlc-workflow): the wf server, its tools and its guards
- feat(sdlc-workflow): Claude calls wf through its tools first
- feat(sdlc-workflow): the guards of the wf server hold against every path of an agent
- feat(sdlc-workflow): the next event of a run, and jobs and waits as Tasks
- feat(sdlc-workflow): the sibling scripts in the wf server, detached jobs, and waits that keep no state
- feat(sdlc-workflow): records join, a project map, and names that every system can hold
- fix(sdlc-workflow): a build reads the newest approval of each screen, and a done packet closes its workflow
- feat(sdlc-workflow): images outside git, and the tools of a history rewrite
- feat(sdlc-workflow)!: an owner file per workflow replaces the leases
- feat(sdlc-workflow): the records committer, and records flush
- feat(sdlc-workflow): typed writes in the wf tools, and writers that lose no change
- feat(sdlc-workflow)!: code runs only in wf_query and wf_run; wf.mjs run is gone
- feat(sdlc-workflow): code mode in wf_query and wf_run
- feat(sdlc-workflow): records that two computers can share, and a sync that composes
- feat(sdlc-workflow): the wf MCP server, with one registry of the operations
- test(sdlc-workflow): hold the output of every wf.mjs form
- fix(sdlc-workflow): the records sync says when it fails, and one computer writes

## [10.0.0-next.35] - 2026-11-25

- feat(sdlc-workflow): the agents of a run talk, and a stage ends on facts that code checks

## [10.0.0-next.34] - 2026-11-25

- fix(sdlc-workflow): a long run waits, tells a live driver from a dead one, and keeps the person's answer

## [10.0.0-next.33] - 2026-11-24

- fix(sdlc-workflow): a steer that the run reads by its key is not a rule candidate
- feat(sdlc-workflow): steers are the rules of the person; stages write notes
- feat(sdlc-workflow): the driver overlaps the plan, the verify and a second slice
- feat(sdlc-workflow): the slice is the unit that is tested, not the step
- feat(sdlc-workflow): the order of slices is checked against their planned files

## [10.0.0-next.32] - 2026-11-21

- feat(sdlc-workflow): an optimize run can go on for as long as it finds gains
- feat(sdlc-workflow): an optimize run with branch rounds and no profile says so
- feat(sdlc-workflow): the optimize loop checks that its holdout is a different workload
- feat(sdlc-workflow): the noise floor of an optimize run follows the run
- feat(sdlc-workflow): the optimize baseline checks the resolution of the metric
- feat(sdlc-workflow): an optimize metric run can print several samples
- feat(sdlc-workflow): the canvas closes its sides to give the screens room
- feat(sdlc-workflow): yolo picks up roster changes between slices

## [10.0.0-next.31] - 2026-11-18

- fix(sdlc-workflow): every agent gets the folder of the scripts, so none searches the disk for wf.mjs

## [10.0.0-next.30] - 2026-11-13

- feat(sdlc-workflow): /wf orchestrate takes work from your words to proof with agents
- feat(sdlc-workflow): agents read the real source of a dependency when its API matters

## [10.0.0-next.29] - 2026-11-12

- feat(sdlc-workflow): a stage waits for the answer to its question, and the run goes on

## [10.0.0-next.28] - 2026-11-12

- fix(sdlc-workflow): a stage agent no longer stops for context, and suite logs stay out of it

## [10.0.0-next.27] - 2026-11-12

- fix(sdlc-workflow): the canvas sees a rewrite with the same size and time, and a changed picture

## [10.0.0-next.26] - 2026-11-12

- perf(sdlc-workflow): a changed sheet takes its new rules in place on the canvas
- fix(sdlc-workflow): a mounted page reads rem from its own root, and a save reaches the canvas sooner
- feat(sdlc-workflow): more pages leave the frame, and the canvas does less work
- feat(sdlc-workflow): the canvas draws screens and components with no frame
- feat(sdlc-workflow): the canvas gets a new shell, a phone list, and a three-pane screen view

## [10.0.0-next.25] - 2026-11-11

- feat(sdlc-workflow): the canvas inspects, switches modes, and shows the library and the tokens

## [10.0.0-next.24] - 2026-11-11

- feat(sdlc-workflow): a design review team, component comparison, and a repo-wide migration

## [10.0.0-next.23] - 2026-11-11

- feat(sdlc-workflow): the design system is data, and the check enforces it

## [10.0.0-next.22] - 2026-11-11

- feat(sdlc-workflow): a yolo run on Codex leaves the session free and reports to it

## [10.0.0-next.21] - 2026-11-10

- fix(sdlc-workflow): a full review of the design stage, its canvas, its server and its checks

## [10.0.0-next.20] - 2026-11-10

- docs(sdlc-workflow): the stage files are rewritten as plain steps, and five rules now match the code
- feat(sdlc-workflow): the scripts say what to do next, and the person gets one inbox
- fix(sdlc-workflow): a full review of the plugin, and five changes to how it works

## [10.0.0-next.19] - 2026-11-08

- fix(sdlc-workflow): the campaign walk keeps going while questions wait, and the wf.mjs shim only moves forward

## [10.0.0-next.18] - 2026-11-08

- fix(sdlc-workflow): a verify with no sub-agent tool makes its fixes itself

## [10.0.0-next.17] - 2026-11-07

- feat(sdlc-workflow): the design moves choreograph motion and remove the motion that is not needed

## [10.0.0-next.16] - 2026-11-07

- feat(sdlc-workflow): the design check tests hover, press and focus, and finds the components of the code

## [10.0.0-next.15] - 2026-11-07

- feat(sdlc-workflow): a release starts a running design server again from the new install

## [10.0.0-next.14] - 2026-11-07

- feat(sdlc-workflow): the design canvas marks the screens that changed since you saw them

## [10.0.0-next.13] - 2026-11-07

- feat(sdlc-workflow): an open design canvas updates live
- perf(sdlc-workflow): the design canvas loads in under a second and keeps its pages
- feat(sdlc-workflow): a component library for the design surface, and a canvas with no panel tabs
- feat(sdlc-workflow): the canvas shows a screen as an artboard with no scrollbars
- fix(sdlc-workflow): a change starts the GitHub flush, and a queue alone asks nothing
- feat(sdlc-workflow): comment mode on the canvas selects an element of the screen
- test(sdlc-workflow): delete the fingerprint test of the real state dir
- feat(sdlc-workflow): design rounds and approved versions kept in the records

## [10.0.0-next.12] - 2026-11-01

- fix(sdlc-workflow): a verify whose failing items a decision accepted stays done on the next run
- feat(sdlc-workflow): brainstorm done settles each open item before a campaign packet is built

## [10.0.0-next.11] - 2026-10-31

- refactor(sdlc-workflow): a faster design check, one owner for each design rule, and a captures command
- fix(sdlc-workflow): a long label fits GitHub, and a trace or video never enters the records
- feat(sdlc-workflow): the design check groups its failures by cause, and the canvas plays a screen's links
- fix(sdlc-workflow): a month of cost rows over 4 MB goes on in parts

## [10.0.0-next.10] - 2026-10-31

- fix(sdlc-workflow): the dispatch reads only cached PR answers for the close question
- feat(sdlc-workflow): a quiet dispatch, and a GitHub layer that drains and reports
- feat(sdlc-workflow): each workflow has one folder, and records commit to one branch
- refactor(sdlc-workflow): one owner card for each shared rule, and less text on every run
- feat(sdlc-workflow): record commands that fit the work, scripts keep the index, and run files leave the records clone
- fix(sdlc-workflow): driver, ship and card bugs found by the simplify review
- feat(sdlc-workflow): the review runs one round and stops after its fixes
- feat(sdlc-workflow): runs ask the person less, and checks keep to a time budget
- feat(sdlc-workflow): the canvas pans from anywhere and walks the screens, and the agent arranges them like the product
- feat(sdlc-workflow): the screen check finds display bugs, overlapping text, script errors and colors that are not tokens
- feat(sdlc-workflow): the design canvas runs a read-only design audit, and verify audits design slices
- docs(sdlc-workflow): the campaign guide says that a review run fixes a problem

## [10.0.0-next.9] - 2026-10-28

- feat(sdlc-workflow): a delegated campaign walk starts the next packet while one waits on the person
- feat(sdlc-workflow): each yolo launch asks how the run settles the decisions of the person
- feat(sdlc-workflow): an xs or s slice verifies in its implement agent
- fix(sdlc-workflow): the watch clear keeps a stop request made after the run ended
- fix(sdlc-workflow): the write and shell guard runs faster and has 10 seconds
- fix(sdlc-workflow): an optimize proposer past twice its propose-time gets no more probes
- fix(sdlc-workflow): the clear after a stop keeps a stop request made after the run ended
- fix(sdlc-workflow): the consent check accepts a question with added words
- feat(sdlc-workflow): a passing suite run records the commit that it checked
- perf(sdlc-workflow): slice stages run only their own checks and reuse runtime evidence
- perf(sdlc-workflow): verify does not run again when nothing changed
- feat(sdlc-workflow): a slice that only waits on runtime evidence counts as built
- fix(sdlc-workflow): a step commit names the product change, not the internal work
- fix(sdlc-workflow): the orient schema accepts null for an open deferral
- fix(sdlc-workflow): a squash in the campaign migration keeps the step ledger
- fix(sdlc-workflow): remove-worktree knows an older copy of a record
- fix(sdlc-workflow): the campaign migration commits no scratch files
- feat(sdlc-workflow): the test receipt names unrelated changes instead of refusing
- feat(sdlc-workflow): setup reads the repo's push hooks into the heavy suite
- fix(sdlc-workflow): the yolo watch wakes the session only for news
- feat(sdlc-workflow): the review fixes every finding in place, one commit at a time

## [10.0.0-next.8] - 2026-10-27

- fix(sdlc-workflow): a records push or fetch is not cut after 20 seconds
- fix(sdlc-workflow): the records commit takes paths longer than 260 characters, and a failed add fails it
- feat(sdlc-workflow): a record file above the size limit stays on this machine
- fix(sdlc-workflow): the records link does not wait for a worktree that is a separate record store
- fix(sdlc-workflow): the campaign commits its writes and migrates into the clone of a linked project

## [10.0.0-next.7] - 2026-10-27

- feat(sdlc-workflow): optimize harvests its near misses before the clock ends
- feat(sdlc-workflow): optimize checks each kept change alone before the squash
- feat(sdlc-workflow): the optimize schedule follows the wall clock, and skips a round that does not fit
- feat(sdlc-workflow): optimize ports kept changes, bundles marginal ideas, and prunes a trailing branch
- feat(sdlc-workflow): optimize can measure each trial in turns with its reference
- feat(sdlc-workflow): optimize lanes share a profile and an ideas ledger
- fix(sdlc-workflow): an optimize proposer builds and benchmarks only in a probe, under the measure lock
- feat(sdlc-workflow): an optimize round considers a merge of its other kept branches into the trunk
- feat(sdlc-workflow): optimize branches edit at the same time in their own worktrees, and the loop removes its worktrees
- fix(sdlc-workflow): a commit hook that refuses a trial rejects the trial, and the loop formats each change
- fix(sdlc-workflow): the review after a route-back scans the new commits with its rubrics
- fix(sdlc-workflow): an answered review fixes a small change itself and routes back only a larger one
- fix(sdlc-workflow): an answer that the person gives while a stage runs reaches that stage

## [10.0.0-next.6] - 2026-10-26

- feat(sdlc-workflow): the stage references point to wf.mjs run for several records
- test(sdlc-workflow): the code-mode eval runs claude with the file tools and node only
- docs(sdlc-workflow): the ideate command card shows the loop and the steer words

## [10.0.0-next.5] - 2026-10-26

- feat(sdlc-workflow): ideate triages, discusses, and steers its ideas in one run
- test(sdlc-workflow): the code-mode eval stops at a usage limit and runs claude without a shell
- test(sdlc-workflow): the code-mode eval harness, and a draft reference for wf.mjs run
- feat(sdlc-workflow): wf.mjs run, a library of the record operations, and describe
- feat(sdlc-workflow): read a project that is not linked here, and post a message to it
- fix(sdlc-workflow): one issue per workflow on every machine, parked entries and every comment imported
- feat(sdlc-workflow): help by example, slice drop and move, board commands, receipt and a stable entry point
- feat(sdlc-workflow): record set on list items, record stage-done, lighter reads and status --brief
- fix(sdlc-workflow): the link merges an existing folder, waits for worktree files and reports tracked records
- fix(sdlc-workflow): a shell write or a patch into a local workflow path of a linked project is refused
- fix(sdlc-workflow): the lease guards every push and every write of a linked workflow
- fix(sdlc-workflow): the step record survives a rebase and a worktree, and a slug-wide review routes back
- fix(sdlc-workflow): the records repo keeps every file through a sync, a squash and a write after the close
- fix(sdlc-workflow): a copy of the repo at another commit has one place, and the stage removes it

## [10.0.0-next.4] - 2026-10-25

- fix(sdlc-workflow): a linked project keeps every workflow file in the records repo, and wf.mjs is easier for agents
- fix(sdlc-workflow): a smoke run that times out stops its host CLI, and a locked fixture does not hide the result
- fix(sdlc-workflow): answers clear the open questions, and the review run shows in the journal

## [10.0.0-next.3] - 2026-10-25

- fix(sdlc-workflow): the campaign migration passes commit hooks and regroups by one rule
- docs(sdlc-workflow): design port ideas from other design tools, ranked by impact
- docs(sdlc-workflow): the command page names the YAML records, not the old Markdown files
- docs(sdlc-workflow): the command page explains design, work packets, slicing and the walk
- docs(sdlc-workflow): the README names the pi package, the YAML records and the design surface

## [10.0.0-next.2] - 2026-10-25

- fix(sdlc-workflow): design migrate sets up the surface before its first write
- fix(sdlc-workflow): design migrate makes one screen of the viewport boards of a surface
- fix(sdlc-workflow): the smoke flow runs in a set-up repo and reads the YAML index

## [10.0.0-next.1] - 2026-10-25

- feat(sdlc-workflow): the canvas reads as a light table for screens
- feat(sdlc-workflow): design migrate moves the boards of a repo onto the surface
- feat(sdlc-workflow): every design file speaks of screens; uiproto and imagery go
- feat(sdlc-workflow): commands keep each design fact in one place
- feat(sdlc-workflow): the design stage draws screens, checks them and records the approval from the answer
- feat(sdlc-workflow): a canvas shows every screen of a repo, served on the tailnet
- feat(sdlc-workflow): one design surface per product repo, tracked in git
- feat(sdlc-workflow): modernize converts an old workflow to the nine stages
- feat(sdlc-workflow): each brainstorm gets a page that an agent keeps up to date
- feat(sdlc-workflow): a workflow continues on any computer through the records repo
- feat(sdlc-workflow): each workflow gets an issue on the private records repo
- feat(sdlc-workflow): the first /wf call in a new repo sets it up
- feat(sdlc-workflow): a merged branch asks to close its workflow
- feat(sdlc-workflow): ship owns the last mile; a branch is cut only from a base that matches its remote
- feat(sdlc-workflow): a slug alone runs the next step; the model asks once before it starts /wf
- feat(sdlc-workflow): the small path: implement and verify in intake, one commit, one note
- feat(sdlc-workflow)!: scripts write the records; a stage writes a draft
- feat(sdlc-workflow): YAML record files, with readers of the old layout and a redirect map
- feat(sdlc-workflow): one resolver for the record paths, and no nested .ai folder
- feat(sdlc-workflow): nine stages; intake holds the shape, ship holds the PR
- feat(sdlc-workflow): the auto key goes; yolo is the one lifecycle driver
- feat(sdlc-workflow): the autonomous driver runs on Codex and pi
- feat(sdlc-workflow): the autonomous driver stops on questions and carries the answers
- feat(sdlc-workflow): one findings ledger in code, a refuter for every finding
- feat(sdlc-workflow): a run keeps a progress record, and a session start names a stopped run
- feat(sdlc-workflow): the tune augmentation moves a measured number into its target range
- feat(sdlc-workflow): intake estimates the test suites, and an unchanged deferral is not probed again
- feat(sdlc-workflow): wf.mjs step keeps the step record of a slice
- feat(sdlc-workflow)!: every stage reads one decision store, and a stage agent gets a brief
- feat(sdlc-workflow): wf.mjs decide keeps one keyed decision store
- fix(sdlc-workflow): the release runs its gates again at the new version

## [10.0.0-next.0] - 2026-10-24

- fix(sdlc-workflow): the release accepts a CI workflow that is not on the remote yet
- test(sdlc-workflow): a core tier and a local integration tier
- docs(sdlc-workflow)!: one command page replaces the doc site
- feat(sdlc-workflow): npm run release is the one way to release
- build(sdlc-workflow)!: run the hooks and scripts from the source
- feat(sdlc-workflow)!: a drift linter replaces the prose ratchets and the evals
- feat(sdlc-workflow): wf.mjs runs dispatch, status, index, cost and stamp
- test(sdlc-workflow): delete the tests that only match skill prose
- feat(sdlc-workflow): one key registry writes the key tables and descriptions
- build(sdlc-workflow)!: require Node 22
- refactor(sdlc-workflow): delete the controlled-language contract
- feat(sdlc-workflow)!: one checks setting replaces the hook switches
- refactor(sdlc-workflow): remove the usage guard leftovers and fold the driver helpers
- refactor(sdlc-workflow)!: reduce the mod to goal arming
- refactor(sdlc-workflow): remove the brainstorm page
- feat(sdlc-workflow)!: remove the view layer
- refactor(sdlc-workflow): rename the list unit from piece to packet
- fix(sdlc-workflow): harden the hook gates
- fix(sdlc-workflow): /wf prompt audit — repair cross-file drift for Opus 5.5
- feat(sdlc-workflow): pieces — /wf campaign walks one list, one piece at a time

## [9.201.0] - 2026-10-22

WF-ROUTE-WIZARD-PLAN in full (W0–W3, W5, W6; W4, the Desktop band, stays deferred). You can type plain words after `/wf`, and `/wf` answers questions about itself.

### Added

- **The router** (`skills/wf/reference/route.md`). Step 0 loads it when `/wf` has no arguments or the tokens do not resolve to a full command. It names one command, says how it read the words, and runs the command after your yes. A typo in a key, a slug or a slice gets the corrected command first. New work goes to `/wf intake <text>` with no question, because intake asks its own questions. The router asks at most two questions and writes nothing. In a headless run it prints the question and ends.
- **Help.** `/wf what does campaign do` or `/wf how do I ship a hotfix` gets a read-only answer from `SKILL.md` and the reference files, never from the docs site. Each fact names its file. A task question ends with the command and the confirm question.
- **A bare `/wf`** asks what you want to do: the next step of the three newest open workflows, the key list, or free text.

### Changed

- **The Arguments column of `SKILL.md` is the dispatch grammar** (D1). A key runs at once only when every required position is filled, each slug, slice and branch exists, and free text appears only where the key reads it. Step 0 checks slugs, slices and branches in one Bash call, and only safe tokens enter that call (D10). `review` and `docs` check their dimension and primitive themselves and route a miss.
- **Step 0.5 and the unknown-key error are gone.** Both now load the router.
- **`plan` checks the slice name** before it chooses a mode, and stops with the near match (G2). **Text after a slice with no plan is planning guidance** (G1): it goes to `po-answers.md` as `kind: guidance` and to every research sub-agent.
- **`shape` and `slice` read the text after the slug** as a focus hint (G3).
- Evals: `unknown-key` now expects the route question; new cases `route-description`, `route-typo-key`, `route-slug-miss`, `help-key`, `help-task`.

## [9.200.0] - 2026-10-22

WF-CAMPAIGN-HEAVY-LOCK-REVIEW-2026-10-22 in full. In SoccerManager wave 4, agents kept the heavy-suite lock for up to 2 h 18 min while they edited code, and three units waited about 7 h 50 min in one night.

### Fixed

- **The lock lasts as long as the suite (F1).** The new `campaign.mjs heavy-run <root> <brainstorm> <slug> [--agent a] [--run id] [--quiet] [--shell sh] [--max-wait s] -- <command>` waits for its turn, writes the `lock-wait` lines itself, runs the suite in the current folder, and releases the lock when the suite ends, also when it fails. Its exit code is the suite's. The context file of each unit now tells agents to run every heavy and quiet suite through it, one run per call, and never to hold the lock across edits.
- **A hold names its process (F2).** A `heavy-run` hold records its pid; a dead process frees the lock at once. A running `heavy-run` keeps out the other agents of the same unit, and `lock release` does not free it.
- **Waiting units keep their order (F3).** Waiting tickets live in `.scratch/campaign/<kind>.queue.json`; the oldest live ticket gets the lock, and a plain `lock acquire` of another unit waits behind it.

### Changed

- **`lock acquire` is a 30-minute lease (LQ1).** It records `until`, and `--agent` keeps out the other agents of the same unit. Holds written by an older plugin still read: stale after 3 hours, idle after 30 minutes.
- **`lock status` and `lock reap` (F4).** `status` shows each hold (run, lease or legacy), its age, and the waiting units; `reap` ends the idle holds and journals `lock-reaped`. `campaign.mjs status` returns `locks`, and the campaign look-in event carries `locks`; the session reaps an idle hold (`_commentary.md` C8).
- **Shorter heavy-suite lists (F5).** Setup asks for each suite's usual length and leaves out runs under 2 minutes. `heavy-run` warns when a command is not a listed suite and runs it anyway.

## [9.199.0] - 2026-10-22

WF-DESIGN-PLAN in full: the Lantern design-process fixes (Releases A and B) and the impeccable v4.7 re-port (Releases C, D and E). Parts adapted from impeccable v4.7.0 (`pbakaus/impeccable`, `374a0e179`), Apache-2.0.

### Fixed

- **A carried design decision is not asked again (A1).** The design stage presents the carried thoughts as one read-only summary, finds the contradictions, and asks only about those. Shape shows the carried sketches with path and caption (A2).
- **The person types the next step (A3).** Every stage and the campaign write "Type `/wf <key> <args>`" and never say that they run it. `campaign.mjs status` returns `next.command` for each action that waits for the person (B3).
- **Prepare runs the design lane before slice (A4).** The order is intake, shape, design when the packet needs one, then slice. With `focus: design` and no `PRODUCT.md` or `DESIGN.md`, `status` first returns `design-setup` (A9, B4).
- **Sketches survive the machine (A5).** `design-boards.mjs track` also keeps `.ai/workflows/*/design/sketches/` in git and upgrades an old block.
- **The file is the source, the canvas is a view (A5b, A6).** Sketches and boards record `canvas: { link, account, published-at, sha256, previous[] }`. The new `design-boards.mjs canvas-stale <root> <slug> [--account <name>]` finds a canvas that is foreign or out of date, and the stage republishes it from the session's account. A sketch path may be `<file>#<artboard>`; a sketch may be `state: reference`.
- **A brainstorm writes a readable page (A7).** The new `scripts/brainstorm-page.mjs <root> <slug>` writes `brainstorm-page.html` with the decisions, tensions, sketches and pieces of work. `checkWorkSet` reports a sketch still `idea`, a carried sketch in no piece, and a piece that names an unknown sketch.
- **Terminal surfaces get real boards (A8).** `design-boards.mjs ansi <input.txt> --scheme campbell|solarized-light` renders captured ANSI output with the Windows Terminal schemes. `_platforms.md` → Terminal gives the 80×24 board and the contrast checks.
- **Smaller faults (A10, A11).** An interrupted question is unanswered. The clock is read again for each question batch. Ideate offers a brainstorm when no code exists. Retro writes `.ai/design/*` in the main checkout under a campaign and routes direction decisions to `steer <unit> add`.
- **A design finding goes to the person (B1).** A review finding against a confirmed board or the `02c-craft.md` contract is never fixed or dismissed by a driver. The campaign parks the unit with the kind `design-amend` (amend, keep or defer); yolo stops with the route `/wf design <slug> amend`.
- **Main records are safe on worktree remove (B2).** `.ai/design/` is main-owned. A record that a worktree reverted to an earlier base is not copied over main.

### Changed

- **One craft floor (C).** New `design/_craft-floor.md` holds Verify, Refuse (always, and the defaults a brief can earn), Model tells and the Record guard. The design stage loads it at Step 4; implement loads it before the first UI edit of a slice (`mode:ui`); audit, critique, import, upkeep and every move check against it. A brainstorm does not load it. `_design-context.md` loses its ban list.
- **The 15 moves and review (D).** Each move gains the impeccable v4.7 additions in STE, a `## Design mode` section and the floor pointer. Critique scores the Nielsen heuristics (new `design/_heuristics.md`), runs the cognitive-load check and the squint test, adds personas, P0–P3 severity and closing questions. Audit dimension 5 is "Implementation integrity". The design stage draws seven candidate directions, chooses three and records four. `_platforms.md` gains `## Idioms` and `## Terminal`.
- **Design modes replace register (E).** Each surface has one design mode: Persuade, Operate, Read or Experience. `02c-craft.md` records `surface-modes:`; a move artifact records `design-mode:`. `design/mode-persuade.md`, `mode-operate.md` and `mode-read.md` replace `brand.md` and `product.md`. An old `register:` still reads (brand → persuade, product → operate), and `post-write-verify` warns once (`hooks.designModeLint`). The contract renderer shows the map.
- **Web vitals (M1).** Verify grades INP above 200 ms HIGH, LCP above 2500 ms and CLS above 0.1 WARN; review grades a WARN vital MED.
- **Setup and teach.** The PRODUCT.md and DESIGN.md templates have eight headings and `### Token roles` under Colors. The aesthetic questions move to the design brief (`design/shape.md` Round 3), which also records `viewports:`.

## [9.198.0] - 2026-10-22

WF-SYSTEM-REVIEW-2026-10-21 in full: themes A, B, C, D (without D4), and E (without E2).

### Fixed

- **The cost ledger counts each sub-agent once (A1).** A sub-agent whose transcript also had a copy in `subagents/` was read again from its first byte on every Stop, so the ledger was at least 240 times too high from 2026-10-14. The new `scripts/cost-rebuild.mjs <projectRoot> [--apply]` rebuilds the inflated `cost.jsonl` files of one project from the transcripts, and keeps each old file as `cost.jsonl.bak`.
- **The forecast learns (A2).** `wave <n> record` writes `forecast-actual` from the journal and the ledger. The forecast weighs each stage by its weighted tokens (W) and shows the output tokens.
- **A stop records its reason (A3).** The `agent-end` line carries `reason`, `hardStopReason`, and `routeBack`. Both drivers write `run-end` from a final step that always runs, also on an early return; a second `run-end` of the same run is skipped.
- **Every journal line parses (A4).** The drivers write each journal line with `yolo-watch.mjs line`, which takes JSON, never text built by hand in a prompt.

### Changed

- **The model of each stage is configurable (C1).** Opus stays the default. A `models` block in `.ai/sdlc-config.json` sets plan, implement, verify, review, or update-deps to `opus` or `sonnet` in both drivers.
- **Standing defaults and an away policy for a campaign (B2, B4, B5).** Review is slug-wide, an F3 narrowing is accepted and carried, and the ship questions take their recommendation, until the person changes a default (`answer defaults`). Appetite is still a question. Each question kind has a standing away answer (`answer policy`), the away state stays until `back`, and `away` with no words applies the last away words again.
- **A decided question is not asked again (B3).** `_question-craft.md` looks up the earlier answer before a question.
- **Shape and intake start from the packet (B1).** The packet's carried decisions seed the shape's Ambiguity Inventory, and the items that the packet closed count toward the question floor.
- **A brainstorm area closes with one digest (B6).** Each item has a recommendation, and "Top risk" is asked only for a risk with no owner.
- **`status` answers what runs, what waits for the person, and what comes next (B7).** `ledger.md` opens with the same "Now" section.
- **Implement commits after each plan step, in groups (C2, C3).** A slice with more than 6 plan steps runs one fresh implement agent for each group, with a hand-over note, and a restart resumes after the last committed step. A slice whose implement hard-stopped twice stops with a split question.
- **Verify reuses the implement test receipt (C4)** for the same commit and the same commands.
- **The charter checkpoint runs only when a slice touched a charter commitment (C5),** and one refuter checks up to 4 findings of one rubric (C6).
- **Work packets (D2, D3, D5).** A started packet whose piece did not change makes no new history copy and no new work revision. A finding or a tension that bears on a carried decision reaches the packet, and the check warns on a piece with decisions and no finding. Ideate carries the pick reason once, and the check warns on a carried decision with no `session` or `decided-at`.
- **The brainstorm stays short (D1).** `work-packets.mjs archive` moves the closed part of the board (the items of routed or dropped threads that nothing names, and the log and stories of sessions older than the newest three) to `archive/board.json`, and warns when `## The Brainstorm` is over 150 words or `## Sessions` tells more than three sessions. A resume and `done` run it.
- **A prepared unit does not go stale (D6).** `unit <key> prepared` records `prepared-at-revision` and the carried decisions. When a reopening changes them, `replan` moves the unit back to `planned`, and `status` names in `reask` the decisions to ask again, not the whole intake. `next.ahead` names at most one slot cycle of units.
- **One source for the shared driver helpers (E1).** The helpers that `yolo.js` and `campaign-wave.js` share live in `skills/wf/workflows/_shared.js`. `npm run build` (`scripts/build-drivers.mjs`) writes them into the BEGIN SHARED block of each driver, and the parity test checks that the blocks are current.
- **Less reference prose for each stage (E3).** `verify/_deferrals.md` loads only for a deferral; the runtime adapters, the ladder, and the new `verify/_runtime-evidence.md` load only for a user-observable AC; review triage mode moves to `review/_triage.md`. The stage prompt gives the grounded-progress and early-stop rules once, so a stage agent does not read `_chat-return.md`, `_autonomy-guards.md`, or `_grounded-progress.md`.
- **Fewer bookkeeping agents (E4).** The unit-end agent does the read check, and the yolo verify agent mirrors the slice status as its last step. The separate write-back agent runs only as the fallback.

WF-SUBPROCEDURE-AUDIT-2026-10-22 in full: W0 to W4.

### Fixed (sub-procedure audit)

- **The read check also checks `mode:` rows (W0).** A `mode:<name>` row of a `## Requires` table is checked when its mode applies. A mode applies when the stage artifact lists it in `modes:`, or when a disk fact proves it: an open deferral (`cleared-by: null`), a user-observable AC, a design record, an augmentation, a packet, a slug-wide review, or a change workflow. `_requires.md` "Modes" defines the rule, and every stage artifact schema admits `modes:`. `scripts/measure-artifacts.mjs` takes the wanted reads from the `always` procedure rows, so a correct skip is no longer a miss (F15).
- **Contradictions between sub-procedures (F1 to F8).** Review grades a web-vitals breach HIGH, as verify does. An intent-bearing gate stops in an autonomous run. The deferral mode covers an open deferral of any slice. Review rubrics run at low effort, and architecture and security at medium. PR triage follows handoff step 7. The campaign park kinds have one table. The review fix prompt has one owner, `review/_fix-prompt.md`. A campaign unit gets no review-scope question.
- **Stale pointers and text (F9 to F16).** The host contract states the real hooks. Paths, section citations, and key names point to files and commands that exist. The adopt templates have one `recommended-routes` key each. The driver prompts cite the real verify sections.

### Changed (sub-procedure audit)

- **Verify loads by sub-agent (L1).** Sub-agent 3 is in `verify/_runtime-evidence.md` and sub-agent 4 in the new `verify/_augmentation.md` (`mode:augment`).
- **Fewer always reads in plan, implement, and design (L2, L3, L5, L6).** Plan reads the ladder only for a user-observable AC. Implement reads `_research.md` only for the first step group of a non-trivial change. The design lane and design context load by section, and the design-stage-only sections move to `design/_preflight.md`.
- **Driver prompts read less (L4, L10).** A boundary agent reads the header and its own section of `campaign/_boundary.md`. A driven agent skips `_steering.md`, `_gate-question.md`, and `_question-craft.md`, and reads only "Modes" of `_requires.md`.
- **Review (L7).** `review/_context.md` is folded into `review/_stage.md`. Rubric selection and the reviewer prompt are `mode:select`. Ad-hoc review is in `review/_ad-hoc.md`.
- **Session files (L8).** `_host-invocation.md` keeps a core, and the per-stage host rows are in `_host-surfaces.md`. A stage reads `_steering.md` only when the workflow has a `steer.md`. `_requires.md` keeps the reader part, and `_requires-authoring.md` has the rest. The staleness rule is in `_liveness.md`.
- **Intake (L9, AQ3).** The change-mode contract is in `intake/_change-mode-tail.md`. Provenance Consume and Link back are in `intake/_intake-provenance-consume.md` (`mode:from`). Registration in `INDEX.md` is in `intake/_intake-context.md`. The light `00-index.md` template of six modes is one file, `intake/_light-index.md`.
- **Campaign (L11, AQ2).** `campaign/_phases.md` holds setup and `campaign/_prepare.md` the recurring prepare. `campaign/_waves.md` runs a wave; `_ship.md`, `_records.md`, and `_watch.md` hold ship and end, local records, and the campaign commentary. `campaign/_drive.md` and `campaign/_order.md` are session notes; the driver prompts are the specification.
- **Structure.** Each restated rule has one owner. `_handoff-config.md`, `_ci-red-routing.md`, and `_pr-ci-handoff.md` are in `handoff/`. `design/_commands.md` is deleted.

## [9.197.0] - 2026-10-21

### Changed

- **A unit edge is a `need` or a `sequence` (campaign).** The deps scout gives each edge between two units a kind. A `need` names a code, data, or contract use as evidence; a `sequence` is an order that the person prefers. Only a `need` puts two units in different waves; a `sequence` edge orders the units inside a wave. `deps <key> depends-on add` takes `--kind` and `--evidence`, and the new `depends-on kind` reclassifies an edge. An edge with no kind counts as a `need`, and `deps plan` lists it under `unclassified`.
- **No plan barrier in a wave.** Each unit runs its cross-unit reconcile when its own plans finish, against the units that planned before it, and then starts its walk. A contract park or a needs cycle parks before the slice that it names, and the slices before it walk.
- **A wait ends at verify.** A wait is ready when the needed slice passes verify (`slice-done <key> <slice> --verified`), not after its review. When the review then changes the slice, its `slice-done` returns `refresh`, and the consumer merges the fix before its next implement (`merge-in --refresh`).
- **Two slot classes.** Implement, review, and merge take token slots, which follow the budget. Verify, the wave verify, and the builds take machine slots (`campaign.isolation.machine-width`). A machine step waits while a lock of `campaign.isolation.locks` is held (the new `locks wait` command).
- **A trial merge while the units walk.** When a unit finishes while others walk, the driver merges it with the finished units in a scratch worktree and runs the wave verify there. A red trial gets one fix round on the unit's own branch. `campaign.trial-merge: false` turns it off. At the boundary, the as-built notes and their refuters of all units run at once.
- **Campaign conventions for hotspot files.** The new setup answer `conventions` (on by default) is quoted in the plan and implement prompts: a generated file is regenerated, and a version number moves, only at the boundary. The boundary merge regenerates each generated file once.
- **Ask at wave-ready.** With stacked wave PRs, `wave <n> record` of a merged wave sets `ready-at`, and its result has `nextWave`. The session asks the person at once, with a push notification, and starts the next wave on the wave branch only on a yes.
- **Prepare ahead, the wave slicer, and `schedule`.** `status` names in `ahead` the units of later waves whose needs are met, and the person prepares them in one sitting. A read-only wave slicer proposes the slice rosters of a batch together, and `schedule <n>` simulates the wave with no agent: the critical path, the slot bound, and the longest unit. In a campaign, the slice stage recommends the `slug-wide` review scope.

## [9.196.0] - 2026-10-21

### Changed

- **A shared file no longer makes a campaign slice wait.** In SoccerManager wave 4, the wave driver turned every file that two units changed into a wait, so the waits formed a chain of serial slices. A cross-unit pair now has one of three kinds. A `need` means that one slice uses a result of the other, and it carries a quote from a plan as evidence: only a `need` makes a wait, and its direction comes from the evidence, never from packet order. A `merge` pair waits for nothing: it becomes a merge note of the wave, and the boundary merge, a merge-in conflict and the wave review read the note. A `contract` pair parks as before. When the agent is unsure, the pair is a `merge`. The order procedure moved from `_drive.md` to the new `campaign/_order.md`.
- **A dropped wait stays dropped.** `needs remove` leaves a drop record, so a relaunch cannot add the same wait again. Only `needs add --by person` brings it back. The person can drop or add a wait while the run is live: the waiter returns the change, and the driver settles the wait.
- **The walk of a unit follows `depends-on`.** Both drivers walk the slices in topological order of the roster's `depends-on`, with roster order as the tie-break. A plan that decides an order between two slices returns it as `orderEdges`, and the new `slice-order <checkout> <slug> add` command writes the edge into `03-slice.md`, the slice file, and `implementation-order`. The plan reconcile no longer counts a shared file alone as an overlap.
- **A plan question opens before the first implement (campaign).** A plan stop of the fan-out opens its question at once, and the walk skips ahead to the slices that do not depend on the held slice.
- **An extension slice belongs to its own unit.** A roster entry can name its unit (`unit: <key>`), and a walk runs only the slices of its own unit. An extension whose target already runs in a started wave is placed with the person: `unit <key> absorb` walks its slices in the target's wave, and `unit <key> defer` names the unit of each of its slices.
- **Ledger version 2.** A ledger of version 1 upgrades on load: each wait that the driver wrote gets `kind: legacy`. A running wave with a legacy wait or an extension to place stops at `sort-waits`, and the session sorts the waits with the person before the next launch. `wave <n> sorted` keeps the rest as needs. `wave <n> start` also refuses an item of a "Cross-Unit Needs" section that names another unit of the wave when the graph holds no need between the two units.

## [9.195.0] - 2026-10-21

### Changed

- **Campaign worktrees default to `~/.sdlc/cw`.** Without `campaign.isolation.worktree-root`, the worktrees of a wave are now in `~/.sdlc/cw/<repo tag>/<run stamp>/w<n>-<i>`, outside every repo, in place of `<repo>/.scratch/cw`. The 7-character repo tag keeps the campaigns of different repos apart in the shared folder. The path is shorter for most repos, so fewer Windows builds meet the 260-character limit. `SDLC_HOME` moves the folder, and `worktree-root` still overrides it. A live campaign keeps the worktrees it already made. On Windows, setup now asks only for `outside-root`, and asks for `worktree-root` only when `worktree add` reports a path that is too long.

## [9.194.2] - 2026-10-20

### Fixed

- **`hub:upgrade` no longer rolls back a healthy hub that starts slowly.** The hub refreshed every slug's branch state with blocking `git` calls before it listened: 13 s for 136 slugs on one machine. The upgrade waited 2.5 s, declared the new runtime dead, and its rollback hub then failed on the held port, so `active-runtime.json` named the old build while the new one ran. The refresh is now asynchronous and runs after start (also for `/__sdlc/registry/refresh`), and `hub.log` records how long it took. The upgrade waits up to 30 s for the requested build to answer on the port. A rollback never starts a hub on a port that a hub still answers on, and when the requested build answers late, the upgrade reports `upgraded` and records it as the active runtime.

## [9.194.1] - 2026-10-20

### Fixed

- **Handoff watches CI itself, and never offers the host's Auto-fix.** On the desktop app, handoff runs took one CI snapshot and then asked the person to turn on Auto-fix, because the app's default (offer Auto-fix after a PR opens, do not poll CI) was the only rule they saw. Handoff now lets the host show the PR, never offers or turns on the PR monitor, and runs its CI watch in one read-only sub-agent that it waits for. When Auto-fix is already on, handoff leaves it on and says so once in its report. `_host-invocation.md` names the desktop mechanics.
- **Handoff replies to and resolves every fixed or declined review thread.** A fix made outside the triage table (a thread decided in chat, then fixed by another agent) left its threads open, so a branch that requires conversation resolution stayed blocked. Each fixed thread now gets a reply that names its fix commit, then `resolveReviewThread`, and the result must show `isResolved: true`. A declined thread gets a reply with the rationale and is resolved; a deferred thread stays open. The fixed threads go to `triage-fixed-threads`, which carries over to later runs, and the final readiness step always resolves the ones that are still open. A resolve that fails twice goes to `triage-resolve-failed` and is reported.

## [9.194.0] - 2026-10-20

### Added

- **Plans follow the dependency order of the slices.** The campaign driver planned every slice of a unit at the same time, so a slice could plan against a sibling plan that did not exist yet. The orient of both drivers now returns each slice's `depends-on` list, and the plan fan-out runs in waves of that list. A slice plans after the slices it depends on and reads their plans. Its prompt also names the slices that plan after it, so it names their interfaces in its `edges`. A slice whose dependency did not plan cleanly plans in its own walk. The yolo driver uses the same waves when `planFanout` is on.
- **A changed plan marks its sibling plans for a refresh (campaign).** When a plan runs again in a walk, for example after a route back, a read-only `sonnet` agent (`sibling-check:<slice>`) finds the later sibling plans that no longer agree with it. Each of those plans runs again in refresh mode (review-and-fix) when its walk reaches it.
- **A plan check before implement (both drivers).** Before an implement whose plan is older than an implement or a merge-in of this run, a read-only `sonnet` agent (`plan-check:<slice>`) compares the plan with the code at `HEAD`. A plan that the code contradicts runs again in refresh mode before the implement. A slice gets at most one plan check in a walk, and the first slice of a run gets none.

## [9.193.2] - 2026-10-20

### Fixed

- **A campaign slice goes back to its plan or implement when an answer needs it.** When a person answered a verify stop with a change to the slice's design, the wave driver ran verify again with the answer. Verify cannot plan or build, so it stopped again, and every answer looped verify. An answered implement, verify or review now returns `routeBack: 'plan'` when the answer changes the design, the acceptance criteria or the plan. An answered verify or review returns `routeBack: 'implement'` when the answer needs new code that the plan describes. The stage writes `route-back` in its frontmatter and changes no code, and the driver runs that stage and every later stage of the slice again, with the answer. A slice routes back at most twice in one run; the next stop parks as before.

### Removed

- **The NO PROMPTS rule of 9.193.1.** It also banned the browser pane and desktop control, which verify needs for the runtime evidence of web and desktop interfaces. The watch still reports a stage agent that waits for an approval as `pending-tool`, not as hung.

## [9.193.1] - 2026-10-20

### Fixed

- **A tool call that waits is not a hung agent.** A stage agent whose tool call waits for the person's approval wrote nothing to its transcript, and the watch said the agent hangs; the session then offered to stop the run. The watch now looks for a tool call with no result in the stale agent's transcript and reports `signal: pending-tool` with the tool and the time it started. The session names the waiting tool, asks the person to look for an approval prompt, and does not offer a stop.
- **Stage agents open no prompts.** Every stage agent of the yolo and campaign wave drivers now gets a rule: no Terminal panel tools, browser pane or desktop control, because each such call stops the run until a person answers. A live process runs in the background through the shell, with its output in a file. A secret never goes on a command line.

## [9.193.0] - 2026-10-20

### Changed

- **The drivers run their bookkeeping agents on Haiku 5.5.** Both Workflow drivers gain a `HAIKU` preset (`claude-haiku-5-5`, medium effort) for the agents that run fixed commands or copy data and judge nothing. `campaign-wave.js` moves 13 agents: the journal events, the waiter, park, move, resume, the merge-in wait, boundary setup, read-check-report, plan-reconcile-clear, plan-index-writeback, the slice writeback, unit end and the slug output. `yolo.js` moves 5: branch, writeback, plan-reconcile-clear, read-check-report and plan-index-writeback. Every agent that judges stays on Sonnet 5.5 or Opus 5.5.
- **A campaign watch needs no unit slug.** With `--campaign`, the slugs are optional, and `-` means none: the watch follows the campaign journal and the units of the live wave. Use it when only the wave boundary runs.

### Fixed

- **The watch says a run's end once.** The wave driver writes agent lines after a unit's run-end line, so every re-armed watch inferred the finished unit's run-end again. The slug state now keeps the run whose end was said, and the watch does not end that run again. A relaunch, with a new run id, ends again.
- **A replaced or truncated journal repeats no event.** When a slug or campaign journal got shorter, the watch read it from the start and said every old event again. The lines up to that moment are now history.
- **The look-in skips ended runs.** A run stopped mid-stage left an agent with no end, and every look-in said that agent was still running.

## [9.192.1] - 2026-10-20

### Changed

- **A Haiku reader does the look-in.** On `look-in`, the session read the journals, the git log, the changed files and the agent transcripts itself, and every 15 minutes that reading filled its context. Rule C7 now sends the reading to one read-only research sub-agent at the new summary tier. The session tells the person the sub-agent's answer of at most six sentences. The summary tier maps to `haiku` (Haiku 5.5) on Claude Code, its only use; Codex takes low effort, and pi keeps `sonnet`. The look-in event now gives each running agent's `root`, `journal` and `transcript` path.

## [9.192.0] - 2026-10-19

### Added

- **The session looks in every 15 minutes.** The yolo and campaign watch reported only on events, so a long stage gave no word for an hour. The watch now emits `look-in` when 15 minutes pass with no full note. The event lists each running stage agent and its minutes. The session then reads the journal, the commits, the changed files and the agent's transcript (and the open questions in a campaign), and tells the person what each stage is doing, what changed, what comes next, and what waits on them (`_commentary.md` rule C7). A full note restarts the clock, and a watch restart keeps it. `--look-in <minutes>` or `SDLC_WATCH_LOOK_IN_MINUTES` sets the time; `0` turns it off.

## [9.191.1] - 2026-10-19

### Fixed

- **The campaign waiter no longer starts again every 30 seconds.** `await` returned an answered, unconsumed question of an earlier run at once, and the wave driver ignored it, so it started a new waiter agent each time. The driver now holds an answer that no question of the run holds, lists it in `--seen`, and gives it to a question that opens later with the same id. A carried wave answer is held from launch.
- **A person can accept a slice that fails verify.** When the answer to a verify park accepted the slice with its misses, the answered verify still failed the gate, the fix round ran without the answer, and the unit parked again. The answer now goes to every verify round. A verify that the answer accepts writes `accepted-by` in its frontmatter and returns `acceptedByPerson: true`, and the slice passes with no fix round. The orient counts that verify as done, so a new launch does not verify the slice again.

## [9.191.0] - 2026-10-19

### Added

- **One platform map for the design lane.** `design/_platforms.md` gives each generic motion and input term (cheap property, render thread, retargetable animation, curve token, spring, trigger origin, reduced-motion setting, hover pointer, system back, insets, largest text size, and more) its form on the web, iOS, Android (Compose) and desktop. The motion rules name only the generic terms; a guard test fails when a platform API appears in them.
- **Directions for an open surface.** When a new surface has no settled direction, the design stage draws two or three `sketches/direction-<name>.html` before the boards, and the contract records `directions:` and `## Directions considered`. The contact sheet shows a Directions section on the working sheet.
- **Worst-case boards.** A `<surface>--worst` board shows the surface with worst-case content: long names, long identifiers, large numbers, empty and huge collections, odd times, missing media, error states and the largest text size. The stage draws one on request, and otherwise for each new surface that shows data. Implement makes that content loadable; verify captures it or records `worst-case: not-captured:<reason>`.
- **The move pass.** `/wf design <slug> <move>` on a confirmed design runs the checks of that move, draws nothing, freezes nothing, and writes `design-notes/<move>-<timestamp>.md`.
- `design/_motion-recipes.md`: 14 motion recipes with their ingredients. `design/harden.md` gains the worst-case content catalog (nine groups). `design/adapt.md` gains native-feel checklists for a web app on a phone, iOS, Android (Compose) and desktop.

### Changed

- **`design/animate.md` is rewritten** from the current Emil Kowalski skills (`emilkowalski/skills` `2d22863`): a frequency gate and a purpose gate, an opportunity sweep that also records rejected candidates, a tool ladder, three curve tokens, springs as a duration and a bounce, an 8.3 ms frame budget with a diagnosis order, gesture physics, and a never-ship table. Six old conflicts are fixed: no ease-in on exits, reduced motion is gentler and not zero, a 30–80 ms stagger, durations per element, hover motion only for a hover pointer, and exits on the entry path. `polish.md`, `optimize.md`, `audit.md`, `critique.md` and `implement.md` follow the same rules.
- **The interface-craft and performance rubrics** check motion in the generic terms: a purpose for frequent motion, app-thread motion during heavy work, a restarting animation, an ungated hover, the trigger origin, an inherited value, a layout-property animation, and a per-frame value routed through component state.
- **The review rubrics get back the checks that the 35 → 11 merge dropped**: the BLOCKER lists, the testing severity ladder, and the high-risk checks (SSRF, unsafe deserialization, retry caps, lossy migrations, tenant isolation, SHA-pinned Actions, and others).

### Removed

- The `ste-compliance` review dimension and its alias (24 aliases now). The ambiguous-copy class stays.

## [9.190.0] - 2026-10-18

### Added

- **`/wf loop prototype` — a proof loop that the person steers.** `/wf loop prototype <idea>` makes a worktree at `<parent>/<repo>.poc/<slug>` on `poc/<slug>`, with the workflow folder inside it, and adds one row to the main checkout's `INDEX.md`. `/wf loop prototype <slug> <request>` runs one round (`research`, `prove`, `compare`, `diagnose`, `decide`, `generalize`, `document` or `talk`) and returns. `scripts/prototype.mjs` (`start`, `status`, `check`, `report`, `decide`, `exit park|graduate|close`, `cleanup`) keeps `prototype-ledger.json`: proof cards with the question, setup, evidence, a fresh-process repeat, a verdict and the licenses. Only `decide` commits, by explicit path, and it refuses an ignored file, a file over 10 MB, and a staged file that the decision does not name. `report.html` has no script, embeds its media and stays under 1 MB. `cleanup` refuses an open prototype and a worktree that holds a link, and keeps the branch. A post-write hook checks the ledger (opt out with `hooks.validatePrototypeLedger: false`).
- **Ideate reads sources.** `/wf intake ideate` takes URLs, files, `package@version`, GitHub issue links, `issues`, `issues:<search>` and `research`; `scripts/ideate-sources.mjs args` gives each argument its kind, and a quoted word is a topic. Each source is read into `references/` with a hash. Lens 7 (source fit) matches every source item to the code, and Challenge 6 asks whether the item is stable and available. Every item gets exactly one result (`applies`, `already-used`, `not-applicable`, `blocked-by-version`, `needs-verification`, `already-fixed`, `duplicate-of`, or `withdrawn` after a refresh); the schema and a post-write hook refuse an item without one (opt out with `hooks.ideateSourceCoverage: false`). Issues come through `gh` only, nothing is written to GitHub, and the saved copy keeps no author, body or comments. `research` allows at most 8 web acts in one run.
- **Ideate remembers, packets, and refreshes.** An earlier cull in the same area stays culled until its evidence changes (`seen-in:`). An idea has a `confidence`. A pick writes `ideate-work.json` and one work packet per picked idea, closes the workflow with `close-reason: ideas-packeted`, and prints the intake commands or `/wf campaign <slug>`. `/wf intake ideate <slug> refresh` reads the sources again and marks the ideas whose evidence changed.

### Changed

- **The key surface falls from 27 keys to 19 (WF-KEY-SURFACE-PLAN).** Ten keys become sub-keys or intake modes. This is a clean break: an old command gets the unknown-key error, with no redirect. Use the new form:

  | Removed | Now |
  |---|---|
  | `/wf goal …` | `/wf loop goal …` |
  | `/wf optimize <slug>` | `/wf loop optimize <slug>` |
  | `/wf prototype …` | `/wf loop prototype …` |
  | `/wf recap …` | `/wf status recap …` |
  | `/wf ship-plan …` | `/wf project ship-plan …` |
  | `/wf observability …` | `/wf project observability …` |
  | `/wf brainstorm …` | `/wf intake brainstorm …` (the `/wf brainstorm` router is deleted) |
  | `/wf simplify …` | `/wf intake simplify …` |
  | `/wf task …` | `/wf intake task …` |
  | `/wf close <slug> …` | `/wf intake <slug> close …` |

  A sub-key loads its own reference directly (`SKILL.md` Step 0, the sub-key table); `/wf loop` or `/wf project` alone lists its sub-keys. `task.md`, `close.md`, `simplify.md` and `simplify/` move under `reference/intake/`. `close` is a slug-first maintenance word beside `amend` and `modernize`: `/wf intake close <slug>` prints the right order, and a first token `close` with no slug is a description. Old artifacts in other repos (for example a `next-invocation` of `/wf recap …`) still print the old commands; run the new form.
- **The intake fast path.** `/wf intake <mode> …` with no slug first loads `intake/_intake-context.md` and `intake/<mode>.md` and skips `intake.md` (about 3,300 words). Every other intake form still runs `intake.md`.
- **Reserved slug names.** A new workflow cannot take a key, a sub-key or an intake mode word as its slug (`intake/_intake-context.md`); intake asks for another slug, and a work packet's `work-slug` follows the same rule. `/wf status` flags an existing slug with such a name and renames nothing.
- The `/wf` picker lists 23 rows: 17 keys with a reference and the 6 sub-keys as two-word rows (`loop goal`, `status recap`, …). `SURFACE-POLICY.md` §2a: a move is not an addition.
- `/wf campaign <slug>` takes any workflow whose `work/index.md` lists packets: a brainstorm or an ideate pick. `scripts/work-packets.mjs write` accepts a board file path, and a packet links the board file it came from. `rca` is a packet form that runs with the person outside the waves.
- `auto`, `yolo`, `loop goal` and `campaign` refuse a prototype slug. `status`, `status recap` and `intake <slug> close` find a prototype in its worktree.
- The ideation page shows a confidence column and the sources tables only when the artifact has them.
- The surface pins: keys 26 → 19 (the prototype key, then the key-surface cut below), intake modes 14 → 17, artifact stems 75 → 76, frontmatter types 73 → 74.

## [9.189.0] - 2026-10-18

### Added

- **`/wf goal` — a goal contract that the host carries.** `/wf goal <slug> [objective]` writes `goal.md` and hands the slug to the host goal, which starts a new turn while work remains. `goal.mjs check` prints the evidence and a last line `GOAL: MET`, `GOAL: NOT-MET <reason>` or `GOAL: BLOCKED <reason>`; the condition tells the host's judge to trust only that line. Three kinds: `lifecycle` (the stop rules of `/wf auto`, now code in `lib/lifecycle-done.mjs`), `optimize`, and `proofs` (named commands that exit 0). The script counts its checks and blocks past `max-checks` (default 30). A human gate parks the goal (`goal.mjs park`, `_autonomy-guards.md` "Goal park"); `/wf goal <slug> resume` arms it again. On the Claude Code Desktop app the sdlc mod submits the `/goal` line after the arming turn; on the CLI it fills the prompt box. Codex arms with `create_goal`; pi has no host goal and runs the loop in the session.
- **`/wf optimize` and `/wf intake optimize` — a metric loop with its own slug lifecycle.** The intake writes `01-optimize.md` and `02-optimize-spec.md` (the metric, its direction, the guard, `allowed-paths`, the budget and the branch rounds), and the person confirms the spec. `scripts/optimize.mjs` makes every git write, measurement, and keep or revert in a separate worktree; the model only proposes and edits. A trial is kept only when its gain beats `max(min-gain, 2 × noise)` and a confirm run agrees. Branch rounds (fork and flush, after arXiv 2610.07447) fork the best code into four branches at 0%, 33% and 66% of the trial budget; each branch proposer reads only its own branch's trials. A plateau opens a round early and stops the loop only when that round finds no gain. `finish` squashes the kept trials onto the slug branch and writes the `optimize` slice for verify and review. On Claude Code the Workflow-tool driver `workflows/optimize.js` runs the trials, each in a fresh agent; elsewhere `/wf goal` carries the loop.
- **The metric-gaming check.** `review/correctness.md` has a `metric-gaming` section (alias `/wf review metric-gaming`), always on for an optimize slice: constants that match evaluator inputs, branches on test or benchmark names, and removed work that the metric does not see.
- **Schema.** Frontmatter types `optimize-spec` and `goal`; `workflow-type: optimize`. Eval cases `optimize-intake` and `goal-unknown-slug`.

### Changed

- `auto`, `yolo`, `verify`, `implement`, review and `status` know the optimize slug: the drivers pause until the loop finishes, then drive verify and review of the one slice `optimize`. `/wf status` shows the goal and the loop in the driver line. Retro records the loop's hypotheses as a solution tagged `optimize`, which the next loop's trunk digest reads.
- The surface pins rise: keys 24 → 26, intake modes 13 → 14, artifact stems 70 → 75, frontmatter types 71 → 73.

## [9.188.0] - 2026-10-17

### Changed

- **The campaign owns the dependency graph.** `depends-on`, `needs`, `provides` and `expects` of each unit live in the campaign ledger under `deps`, with the reason, the source (`seed`, `serial`, `scout`, `person`, `prepare` or `driver`) and the time of each edge. The campaign never writes the graph into a packet.
- **The brainstorm agrees a sequence, not a graph.** Step 3.3 records a strict `order` 1..n over every piece and a `why-here` note on each piece after the first. It no longer asks for `depends-on`, `needs`, `provides` or `expects`. The write-now pieces run in sequence order. `checkWorkSet` refuses an order with a gap or a repeat, and a piece after the first with no `why-here`.
- **One checker and one planner.** `computeWaves`, `findDependencyCycle`, `dependencyClosure` and `neededBy` are deleted from `lib/work-packets.mjs`. `work/index.md` has no `waves:`, no Contracts and no Waves section; it has a "Why here" column. A packet says "Comes after: <the piece before it>, because <why-here>."
- **The serial chain is the default graph.** With no evidence, each unit depends on the piece before it in the sequence. A drop of a serial edge needs evidence that the two units are independent, and the person confirms it.
- **A graph change found in prepare goes through `campaign.mjs deps`, not through the brainstorm.** Rolling prepare records a contract change with `deps <key> provides set` or `deps <key> expects set`, and a slice need with `deps <key> needs add`, each `--by prepare`, then `replan`. A derived needs entry of a wave outcome stays in the ledger.
- **The serial path asks about earlier pieces.** Step 1.3 of a packet intake asks "start anyway?" about each piece with a lower order that is not done. It skips the question when a campaign ledger lists the packet.

### Added

- **Phase 0b — Deps.** After `orient`, a read-only deps scout reads the packets and the code, and proposes the graph, the contract lines and the paths each unit likely touches (`campaign/_deps.md`). The person confirms each unit. There is no way to skip the confirmation. `answer`, `unit <key> prepared` and `wave start` refuse while a unit has no confirmation, and `status` gives `next.action: deps`.
- **`campaign.mjs deps`.** `deps show`, `deps plan` (the waves that a confirmation would give, the dropped serial edges and the shared paths) and `deps confirm [<key>...]`. The edits are `deps <key> depends-on add|remove`, `needs add|remove`, `provides set|remove`, `expects set|remove` and `paths --set`, each with `--why` and `--by`. An edit refuses a unit of a started wave. The journal records `deps-confirm` and `deps-change`.
- **Shared paths give a warning, and the person decides.** When two units of one wave cite one path, `deps plan` warns. The person adds an edge, or keeps the two units in one wave. A kept pair is stored as `expected-shared` on the planned wave, reaches the wave driver as `args.expectedShared`, and the cross-unit reconcile checks those pairs first.

### Migration

- **Old work sets still run.** `orient` reads the old packet fields as the seed of the graph. A ledger with no `deps` gets them on first load, from the packets; the units of a started wave are confirmed. The `campaign-packets` eval fixture keeps the old form.
- The graph and the waves do not use `campaign.width`. A wave holds every unit whose dependencies are met; the width limits only the heavy slots at run time.

Plan: `docs/internal/WF-CAMPAIGN-ORDER-PLAN.md`.

## [9.187.0] - 2026-10-17

### Removed

- **Stages no longer write files that only the viewer reads.** No stage writes an explainer (`<stem>.explainer.html.fragment`) or a free narrative fragment (`<stem>.<label>.html.fragment`). Consult no longer embeds its panel as a fragment. In SoccerManager, these files and the viewer-only `.yaml` were about 4–6% of the output tokens of a workflow, before the thinking that composed them.
- **The viewer-only sibling `.yaml` is gone** for rca, simplify-run, profile, benchmark, experiment, instrument, design, design-contract, design-audit, design-critique, ship-run, sync-report (`00-sync.yaml`) and docs-index (`08b-docs-index.yaml`). No agent read them. Their pages render from the `.md`.
- **`_story-arc.md` and `_fragment-authoring.md` are deleted.** Each stage and each sub-agent loaded about 15 KB less.
- **The write hook no longer nudges** for a missing explainer or a missing `.html.fragment`, and no longer runs the explainer check. `lib/explainer-check.mjs` is deleted, and `scripts/verify-fragment.mjs` treats an old explainer as a free fragment.

### Changed

- **The chat narrative is the explanation.** The story rules (explain the thing, not the progress; words and counts; the focus for each stage; the brainstorm beats) are now *The narrative* in `_chat-return.md`. `_workflow-rules.md` says to write no explainer, no `.html.fragment` and no sibling `.yaml` unless the stage reference names that file.
- **The plan `.yaml` is reduced** to `artifact`, `slice`, `files` (`path`, `status`), `edges` (`from`, `to`, `kind`) and `risks`. The sibling-plan table, the yolo bookkeeping agent and the campaign wave driver read it. `siblingYamlSchemas.plan` requires only `files`. In one SoccerManager plan, the dropped `planned_change` blocks were 24 KB of 45 KB.
- **The plan page groups files by folder** when the `.yaml` has no `modules`.
- **The write hook blocks a missing sibling `.yaml` only for review, review-command and plan**, the files that later stages read, and validates the schema only for review and plan. `hooks.remindMissingFragments` gates only that block.
- **Recap reads the frontmatter and the bodies** of the stage files. It no longer reads explainers.
- **Design audit and design critique keep their findings in the `.md`.** The audit report has a `## Findings` table, and each critique issue carries an ID, a severity and a dimension, because implement and verify read them there.

The hub, the renderer, the explainer snippets and `view.narrativeFragments` stay. Existing artifacts keep their explainers, fragments and `.yaml`, and their pages render as before. The design boards and the imagery and uiproto fragments are unchanged. Plan: `docs/internal/VIEW-AUTHORING-REMOVAL-PLAN.md`.

## [9.186.0] - 2026-10-17

### Added

- **A wave driver of its own: `workflows/campaign-wave.js`.** One Workflow run drives every unit of a campaign wave, then runs the boundary. Each unit walks its slices in its own worktree, and every stage agent carries the label `<stage>:<slice>@<slug>`. Implement, verify, review and merge agents hold a heavy slot; the number of slots follows the usage budget (an `ok` reading gives the set width, a `slow` reading gives 1, a `pause` stops the run with `usage-pause`). All plans of the wave run before the first implement. A cross-unit reconcile then turns each file that two units change into a derived needs entry on the later unit, and parks a unit that would change a contract line.
- **Waits inside the run.** A unit that needs another unit's slice waits in the run. When the needed slice clears, `slice-done` marks the wait `ready` with its commit, and the driver merges that commit with `merge-in --at <sha>` before the implement that needs it. A conflict runs a merge agent; a merge that the agent cannot resolve parks the unit. Two waits that can never resolve park both units with kind `deadlock`.
- **Questions while the run goes.** A unit that needs the person parks: it asks one question `w<n>-<key>-<k>` and waits, and the other units go on. A waiter agent waits for the answer with `campaign.mjs await`. `reply <id> --by person` answers it, and `reply --move` moves the unit out of the wave. The answer resumes the unit in the same run, with no relaunch. A free answer that a stage agent finds (`answered` in its result) resumes the unit too.
- **A wave review.** After the merge and the wave verify, a review reads the whole wave diff. With no shared file, merge-in, needs entry or focus entry, it checks the contract and the steering only. A finding must show in two or more units. A `dont-ship` blocker on one unit that no other unit merged in reverts that unit, which becomes `needs-fix`; any other blocker asks a wave question. The record is `work/campaign/review/wave-<n>.md` and `.yaml`.
- **New `campaign.mjs` commands.** `wave <n> launch` adds the worktrees, writes the context files and prints the driver args; it refuses with `isolation-required`, `run-live` or `paused`, and returns `blocked` for disk or path. `wave <n> record --outcome <path>` applies an outcome, also a held one. Also `slice-done`, `merge-in --at`, `needs <key> add|list|remove`, `contract <key> amend`, `await`, `question <id> consumed` and `owner <slug>`. `ask` takes `--unit`, `--kind`, `--stage` and `--slice`; `reply` takes `--by` and `--move`.
- **The live run.** `launch` records `waves[n].run`. While the run is live, `status` gives `next.action: driving`, so a session after a compaction never launches the wave twice. `/wf yolo <slug>` stops when a live wave run owns the slug.
- **The readers know the wave driver.** The watch gives the stage and slice of a `@<slug>` label, resumes a stopped unit with `/wf campaign <b>`, and keeps a parked unit's `waiting` silence quiet. The cost hook books a silent agent to the `@<slug>` of its label, and a silent wave agent to the campaign. The campaign view shows waiting and parked units with their route or question, and the units that hold a slot.

### Changed

- **Every campaign wave runs the wave driver.** The session no longer launches one yolo drive for each unit. yolo no longer takes `contextPath` or `campaignControlPath`, and has no campaign wait, contract scout or campaign steer file.
- **A campaign needs an isolation contract.** `orient` records the tool gap `isolation` when `campaign.isolation` is absent, and the setup asks the person for it before wave 1. A contract with `parallel: false` runs the wave at width 1, still in worktrees.
- **The stop request of one slug names what follows.** `yolo-watch.mjs control … stop --scope slug` requires `--then move` or `--then hold`.
- **`stage-yolo-driver.mjs --driver campaign-wave`** stages the wave driver beside `yolo.js`.

### Removed

- **`workflows/campaign-boundary.js`.** The wave driver runs the boundary steps of `campaign/_boundary.md` itself.

## [9.185.1] - 2026-10-16

### Fixed

- **No lost ledger change.** Every `campaign.mjs` command that changes the ledger now holds a ledger lock (`work/campaign/ledger.lock`) while it reads, changes and writes the ledger. Before, two commands at the same time, for example the session's `reply` and a drive's `unit`, could overwrite each other's change. A lock of a process that is gone is taken over at once. A rename over a file that another process reads tries again on Windows (`EPERM`, `EBUSY`).
- **A heavy lock of an ended drive is free.** `lock acquire` takes over a heavy or quiet lock when the holder's unit is `stopped`, `finished`, `merged`, `needs-fix` or `shipped`, or when its driver journal ends with `run-end` after the lock was taken. Before, the lock of a drive that died blocked every heavy suite for 3 hours.
- **`decided <id>` answers the question.** A decision taken for the person while away also answers the open question of the same id, with `by: session`. Before, the question stayed open, and `status` asked it again.
- **A repeated `ask` changes nothing.** `ask` with the id and the text of an open question returns that question. An open question with another text still fails.
- **`merge-in` ignores the run-time files.** The dirty check leaves out `.watch-state.json`, `.driver-journal.jsonl`, `commentary.md`, `cost.jsonl` and `.read-ledger.jsonl` of each workflow. A drive writes them while it runs, so they blocked a merge-in after a records commit.
- **The config schema takes the isolation keys that the code reads.** `quiet-suites`, `outside-root`, `worktree-root` and `build-depth` no longer give a config warning.
- **The live view finds a unit journal in its worktree.** The campaign view read the journal at an old worktree path. It now reads the worktree path of the ledger.

## [9.185.0] - 2026-10-14

### Added

- **A one-shot watch: `yolo-watch.mjs --once`.** The watch exits after the first poll that gives events. At the end of its lifetime (110 minutes) it prints a `watch-timeout` line. Use it as a background shell task when the Monitor tool gives no output, as after a resume in the SoccerManager campaign session. `_commentary.md` "Start the watch" step 4 says how: read the output, handle the events, and start the same command again. The offsets in `.watch-state.json` keep every later event.

### Fixed

- **A relaunch no longer ends its own watch at once.** A first watch takes the journal lines up to its start as history, and that history never ends the watch. Before, the old run's `run-end` ended a new watch before the relaunch wrote its first line. A line written after the start is news, also when the driver writes it before the first poll.
- **A watch ends itself.** A watch exits after 31 minutes, or when its stdout closes. `--max-minutes` or `SDLC_WATCH_MAX_MINUTES` sets another lifetime. On Windows, a stopped Monitor left a campaign watch running for four days, and that watch rewrote the watch states every 5 seconds.
- **Less protected-file noise.** In a linked worktree, the files that are dirty at the watch start are an earlier run's work, so they are not protected. A protected file gives one `protected-change` event per 10 minutes, however often an agent saves it.

## [9.184.0] - 2026-10-10

### Added

- **Units of one wave can need each other.** A packet can name `needs`: a slice of another build unit that it needs before one of its own slices. The two units run in the same wave. At the wave start, the script writes each need as a wait into the ledger and into section 7 of the unit's context file. The drive stops at plan or implement before the slice that waits, and the unit is `waiting`. When the needed slice passed verify, `status` returns `merge-in`, and `campaign.mjs merge-in <key> <from>` merges that branch in with rerere on. Prepare proposes a `needs` entry when a slice doc names what another unit of the wave builds. Before, the coordinator wrote these merge gates as prose in `steer.md`.
- **`steer`, `rule`, `away`, `decided`, `back` and `recap`.** `steer <key|wave-n|all> add|replace|remove|list` writes every copy of a steering file at once, and the script writes the time. `steer all` writes one campaign steering file that every drive reads beside its own. `rule` keeps the person's standing rules in the ledger, and every `status` prints them, so a compaction does not lose them. `away` records that the person left, `decided` records each answer taken for the person, and `back` returns a recap with the intent-bearing answers first. Away mode never pushes, merges, tags, releases or deletes.
- **Timed checks on a quiet machine.** Verify can defer a timed check with `kind: quiet-window` when other drives loaded the machine. The boundary runs these checks alone, before the merges, and a failed check makes the unit `needs-fix`. A drive holds the new quiet lock (`lock quiet acquire`) for `quiet-suites`, and no heavy suite runs meanwhile.
- **Folders outside the worktree.** With `campaign.isolation.outside-root`, each unit gets one outside folder for a second build folder or another checkout. `worktree remove` deletes it, and keeps it when it holds a link. The disk check at `worktree add` estimates the need from the sizes of the units removed earlier.
- **Merge order at the boundary.** `merge-order <n>` gives the boundary order from the merge-ins. A unit that another unit carries at its tip is not merged again, and rerere replays a conflict that `merge-in` resolved.
- **The plugin version during a campaign.** `status` reports a newer installed sdlc-workflow as `pluginUpdate`, and each wave records the version that ran it.

### Changed

- **Shorter worktree paths on Windows.** `campaign.isolation.worktree-root` moves the worktrees out of the repo, the run stamp in the path is 6 characters, and `worktree add` refuses a path that would pass 260 characters with the deepest build path (`build-depth`, default 140).

## [9.183.0] - 2026-10-08

### Fixed

- **The campaign watch sees the drives in worktrees.** Every 20 seconds, the watch reads the campaign ledger and follows each unit of a live wave to where its drive writes: the journal, the commits on the slug branch, and the protected files in the unit's worktree. Before, the watch read only the main checkout, so a drive in a worktree gave it no event. A unit that a later wave adds is watched from that moment. A drive in a campaign no longer starts a watch of its own, so one watch replaces three.
- **A hung agent raises `stale`.** The watch now reads the running agent's own transcript, which grows at each tool call. When it is silent for 15 minutes, the agent hangs, and `stale` says `signal: transcript`. The journal could not tell a hang from a long agent: an implement agent runs 52 minutes at the median and 211 minutes at the 95th percentile. When no transcript is found, the journal rule applies as before (`signal: journal`).
- **A restart no longer hides a silence.** The Monitor tool stops a watch after 30 minutes, and each restart reset the silence count, so a run with gaps longer than 30 minutes could never be stale. A restart now keeps the first watch's start while the run is live.
- **No event comes twice.** A newer watch takes over the journals of an older one, which says `watch-replaced` and exits. A slug watch under a live campaign watch says `watch-covered` and exits.

### Added

- **The watch writes the record of stage starts and commits.** Each `stage-start` and `commit` event also adds one line to `commentary.md` (and to the campaign commentary in a campaign), so the record is complete even when the session skips a note. The events still reach the session as before.
- **Campaign notices.** The first wave start sends one push notification, and when Remote Control is off, the session says that phone notifications need `/rc`. When the budget holds units back, the session names them and says why.

## [9.182.0] - 2026-10-08

### Added

- **Every workflow keeps its drawings in one folder.** The design stage now makes design boards in `.ai/workflows/<slug>/design/`: one picture for each surface and state, a manifest `boards.json`, and a contact sheet `index.html` that shows every board. A board starts from a capture of the running product, from an imported design, or from an HTML page built with the tokens of `DESIGN.md`. Before, the drawings lived only on a private canvas link, in slug-less `.ai/design-probes/` files, or in folders that each session made up.
- **The board tool.** `skills/wf/scripts/design-boards.mjs` renders HTML boards to PNG with an installed Chromium browser in headless mode (Chrome, Edge, or a Playwright browser; no new package), writes the contact sheet, freezes a confirmed revision, checks the boards, names the verify captures, imports outside design work, and writes the `.gitignore` lines that keep the design record tracked. Set `SDLC_BROWSER` to choose a browser.
- **A confirmed design is frozen.** On approve, the boards are copied to `design/r<N>/`, which never changes. `02c-craft.md` records `boards:` and `design-revision:`, and `north-star-mock:` is a board. An amend freezes `r<N+1>/`, so an old contract still points at the boards the person saw.
- **`/wf design <slug> import <link|path>`** turns a design canvas, a claude.ai/design project, a folder, a zip, or image files into boards. You map each screen to a surface and a state, and then you confirm the boards as usual.
- **Later stages use the boards.** Plan cites board keys, implement reads the board PNGs of its slice, and sub-agents get board paths, never a canvas link. Verify saves each capture under its board's name in `design/captures/<slice>/` and pairs the two in `## Design Comparison`. With no boards, verify records `design-comparison: no-boards` and reports no visual pass. Review compares board and capture pairs, and does not redraw a confirmed board. Retro links the newest board of each surface in `.ai/design/current.md`.
- **Brainstorm sketches travel with the work.** A design brainstorm saves each sketch in `design/sketches/`, the work packet lists them, and intake copies them into the new workflow.
- **The contract page shows the boards.** The viewer copies the frozen board PNGs beside the contract page and shows them with the canvas link.
- **Keep the design record in git.** In a repo that ignores `.ai/`, `design-boards.mjs track` shows (and with `--write`, adds) the `.gitignore` lines that keep `.ai/design/` and every `design/r<N>/` tracked. `/wf status` mentions it once; `/wf ship-plan init` adds it when you choose "Ignored".

### Changed

- **A design that needs pictures is settled only when its boards exist.** For `ux-impact: visual` or `new-surface`, a contract that names its boards is settled only while every board file is on disk. The pre-write hook refuses a plan write and names the missing files. A contract from an earlier release has no `boards:` and keeps the old rule.
- **The design canvas is a mirror.** When the host has a canvas, the stage puts the boards on it for comments; the files stay the contract. `/imagery` makes mood images only and takes a trailing `into <folder>`. A generated image is never a board.
- **A campaign prepares a unit only when its design is settled.** `campaign.mjs unit <key> prepared` refuses a unit whose needed design is not settled, or whose `visual` or `new-surface` contract has no frozen boards on disk. A worktree receives the boards of its own workflows only. A design change in a slug branch stops its merge; a verify capture does not.

### Fixed

- **The two design pages had swapped folders.** The viewer rendered the brief under `design/` and the confirmed contract under `design-brief/`. The contract is now the design stage's page, `design/`.
- **`.ai/design/current.md` and `direction.md` have schema types.** The record templates named `design-current` and `design-direction`, but the schema had no branch for them.

## [9.181.0] - 2026-10-05

### Added

- **`/wf campaign` runs in a repo that does not track `.ai/`.** Before, orient refused such a repo (`artifactTracking: ignored`, or a gitignored `.ai/workflows`), because the waves carried the records on their branches. Now the records stay in the main checkout, and the branches carry only code. Each worktree gets a copy of the main `.ai/` tree. Everything that a worktree creates or changes comes back before the campaign removes the worktree. The copy back never deletes a file in the main checkout and never overwrites a main change. When both sides changed a file, the main version stays, and the worktree version is kept in `work/campaign/records/conflicts/`. Each copy is checked by its content hash before it is put in place.
- **A worktree is removed only when no file would be lost.** `campaign.mjs worktree … remove` refuses while a file exists only in the worktree, or while git would delete an ignored file outside `.ai/` that is not a build folder. `git worktree remove` deletes ignored files without asking, so this check also runs in a repo that tracks `.ai/`.
- **No copied record can reach a branch.** A worktree gets its own `.ai/.gitignore` that ignores every record, because the main `.gitignore` can be untracked. When git can still see a copied record, the campaign does not drive in that worktree.

### Fixed

- **A packet can depend on a piece that the brainstorm already wrote.** The brainstorm accepted a packet that depends on a write-now piece, such as a product charter, but orient refused it: "depends on product-charter, which is not a packet of this work set". The campaign now reads the `written:` list of `work/index.md`. A written piece counts as done, its `expects` lines count as met, and the drift check does not stop the packet for a missing as-built note.

## [9.180.8] - 2026-10-04

### Added

- **One switch turns off the whole /wf mod.** The new `mod` option, first in `/config` under `sdlc-workflow`, turns off the picker, the strip, the live views, the status line, the read check, the usage guard and every other part of the mod at once. With `mod` off, `/wf`, its skills and the plugin's other hooks work as before, and the other mods of your plugins keep running. The option is on by default.

## [9.180.7] - 2026-10-04

### Fixed

- **A `/wf <key> <slug>` typed in full runs at once.** A typed `/wf review engine-modules` or `/wf plan alpha` opened the slice list when the workflow had slices, and the command ran only after you picked "(no slice)". From the phone, where the list does not draw, the command could not run. The slice is optional, so a typed slug is enough. The slice list still opens after you pick a workflow from the list.
- **The picker's answer names the command to send.** When `/wf` or `/wf <key>` opens the list, the answer also says `or send /wf <key> <slug>` and names the open workflows, so a client that draws no list can still run the step.

## [9.180.6] - 2026-10-04

### Fixed

- **The strip's token count no longer counts cache reads.** Every call reads the whole cached context again, so a long workflow showed figures such as `1626.5M tok`. The count is now the new input, the cache writes and the output. A Codex row's cached input and reasoning are not added twice. A count of a billion or more shows as `1.6B`.
- **An ended run leaves the live line.** When a run ended more than 30 minutes ago, the band no longer shows its live line. The strip's `live` button still opens the run. A run that is opened again reads its whole journal, not "no journal yet".
- **The live line's `live view` button comes back.** When you close the live pane, or a restart does not bring it back, the live line shows its `live view` button again. Before, the button stayed hidden after the first open, so a run that needed you had no button.
- **An age above a day reads in days.** The live line says `1 d 14 h ago`, not `38 h 26 ago`. An age under a day says `1 h 30 min`.
- **A closed workflow's strip is one row.** With no next command, the cost stays on the first row when it fits, so the strip no longer spends a second row on the cost alone.
- **The stage label, the cells and the count agree.** The stage label and the stage cells follow the next command when it moves the workflow forward, so a workflow whose index says `plan` and whose next command is `/wf implement` shows `IMPLEMENT`. The slice count says `21/23 slices`.
- **A new session opens on an active workflow.** All sessions of a project share the remembered workflow. A closed workflow that another session named last no longer opens a new session while an active workflow exists.
- **The status line names the strip's workflow.** A `/wf` command that names a workflow draws the status line again, so the strip and the status line name the same workflow.
- **The live line has no hotkeys.** A bare digit in an empty prompt box pressed a band button, so typing `1` could write a stop request. The live line's buttons now take a press only.
- **The usage guard resumes only its own pause.** The guard resumes a pause of this project only, and a pause of this session, or a pause that no session claimed for five minutes after it ended. The guard does not write a pause over a stop request that you wrote, and it sends no resume when the control file carries another request.
- **A `/wf yolo`, `/wf campaign` or `/wf brainstorm` turn follows its run at once.** The live view takes the command from the mod's own turn hook, so a Desktop turn and a terminal turn follow the run the same way.
- **The ship and reviews stages find their artifacts.** The strip looks for `09-ship-run-*.md` after ship and for `05-implement-*.md` after a reviews fix pass, so these stages no longer read as not landed.
- **A need button works on Desktop.** Desktop refuses to fill the prompt box. A need with a whole command now sends the command; a need that waits for your words shows the command in a toast.
- **A `/clear` starts the read check again.** After `/clear`, the next stage names every input that it must read.
- **The read check names the right stage.** The check lists the stages whose files the writer read in this turn first, then the command's own stages.
- **The heartbeat age counts on.** The live pane's heartbeat counts from its last draw, and a run that turns live starts the clock. A stale run reads `quiet for 25 min · past its 20 min limit`.
- **Campaign and brainstorm runs end too.** A campaign with no wave running and a brainstorm that is done leave the live line 30 minutes after their last event. Any run that is silent for two hours leaves it.
- **A word that names no workflow leaves the active workflow.** A `/wf` command whose first word is not a workflow no longer moves the strip.
- **The band redraws when the active workflow changes.** The `⇄` button and a `/wf` command redraw the band at once.
- **The driver watch is gone; the setting is now "Run status".** The live view already carries the run's heartbeat in the status line, so the five-second timer that read the same journal is removed.
- **The hub notice names no command.** `/wf-doctor` is not a command of this plugin. The notice is drawn in the terminal only.
- **The instrument and grid styles keep their ground in the terminal.** The hub notice and the empty live pane sit on the style's plate, and the grid's attention chip reads lime on black.
- **The strip buttons fit.** The strip counts each button's frame, so a narrow strip moves the next command to the second row before the buttons wrap.

## [9.180.5] - 2026-10-04

### Removed

- **The mod's 27 slash commands.** The mod no longer registers the 24 `/wf-<key>` shortcuts (`/wf-intake` through `/wf-observability`), `/wf-dashboard`, `/wf-active` or `/wf-live`. `/wf` is the one way in: typing it turns the strip into the picker, and a bare `/wf` opens the picker at the key step. The shortcuts came from a time when the mod could not see what you typed. They only repeated `/wf` and filled the command list.

### Changed

- **The strip opens the mod's views.** The strip has a `dashboard` button that opens the workflows dashboard. When the strip's workflow has a yolo, campaign or brainstorm run on disk, the strip also has a `live` button that opens the live view of that run. The `live` button is hidden while the live line already shows that run. To put another workflow on the strip, press `⇄ N`, or run a `/wf` command that names the workflow. When the live pane does not draw, the `live` button and the live line's `live view` button show a toast with the reason.

- **Every word reads on the light Desktop app.** Each style has a light palette, and every colour in it reaches at least 4.5:1 against its ground (WCAG AA). Style A draws on the app's own background inside a hairline frame. Style D draws on white, and style E draws on off-white. An ink layer gives every word a colour from the palette. A dim word gets the palette's quiet colour, because a dim colour on a light ground was too faint to read. In the terminal, style A still follows the terminal theme.
- **The strip has a fixed layout.** The strip is one row: the mark, the slug, the stage chip, eight stage cells, the slice count, the next command and the cost, then the rotate button. Each part keeps its place, and only the next command grows or shortens. When the band is narrower than 96 columns, the next command and the cost move to a second row under the slug.
- **The picker is a table.** The header shows the path of the steps (`/wf › plan › pick a workflow`), the filter and the page. Each row has a mark, the name, a stage chip and a slice count. The footer holds the hint and the `0 more` button.
- **The live line, the dashboard and the hub notice use the same parts.** The live line shows the mark, the run kind, the slug and the focus, with the actions pinned at the end. The dashboard is a table with the columns workflow, stage, slices, findings and next. The hub notice shows its mark and state on the light ground.
- **One live pane for every style.** The pane shows three rows, then the items that need you. A pane of 100 columns or wider also names the stages and the tracks, and shows the summary. The styles now differ by palette, frame, marks and letter case, not by layout. The per-style pane files and the `rail` and `dots` clients are removed.

### Added

- **Contrast and layout tests.** A test walks every tree the mod draws in the Desktop app: the strip, the picker, the live line, the hub notice, the dashboard and the live pane, in every style. Every word must have a palette colour that reaches 4.5:1 on its ground. Other tests check the second row of a narrow strip and the stage names of a wide pane.

## [9.180.4] - 2026-10-03

### Added

- **The picker follows what you type.** When you type `/wf` in the prompt box, the strip turns into the key picker. Each word you type narrows the rows, and a finished word moves the picker to the next step: `/wf plan ` opens the workflow step, and `/wf plan alpha ` opens the slice step. A click on a row puts the command so far in the box and opens the next step. This picker draws no filter field of its own, because the box keeps the keys. When the draft is no longer a `/wf` command, the picker closes and the strip comes back. A picker that a command opened keeps its own field, and typing does not move it. The probe journal records `prompt` rows: whether the surface raises `prompt.edit`, whether the edit moved the picker, whether a fill took, and whether `prompt.read` returned a draft. The rows record no words of the draft.

### Changed

- **The band above the prompt is one card in the style's colours.** The live line and the workflow strip draw inside one card, and the `/wf` picker takes the strip's place in the card while a step is open. The card has the style's background and a rounded border in its line colour, and its words use the style's text and quiet colours. In the Desktop app every style draws the card. In the terminal, style A keeps following the terminal theme without a card, while styles D and E draw it.

## [9.180.3] - 2026-10-03

### Fixed

- **The picker no longer opens again on its own command.** A command that the picker put in the prompt box, or sent as your prompt, came back through the picker and opened the step it was chosen from. Picking `(no slice)` or `(no slug)` therefore looped. Such a command now runs as it is. A typed `/wf status`, or any key whose workflow is optional, also runs as typed without the workflow step.
- **The picker reads the workflow list faster.** It reads the workflow index files at the same time, not one after another. In the Desktop app, each read is a separate request to the app.

### Added

- **`draw` rows in the probe journal.** The first draw of each picker step records how long the tree read took and how long it was until the picker drew. Each live-pane outcome is recorded once, as drawn, as no model, or as a fault with its message. Run `npm run mod:probe -- --rows` to read them.

## [9.180.2] - 2026-10-03

### Fixed

- **`/wf-<key>` shortcuts and picker choices run in the Desktop app.** They put the command into the prompt box for your Enter. The Desktop app draws its own prompt box and refuses every such fill (`no_composer`), so each one ended in "The prompt box is not free; type the command in full". Where the engine gives that refusal, the mod now sends the command as your prompt. A dialog that holds the keys still asks you to type the command.
- **`/wf-live` no longer says "is open" when nothing draws the pane.** When the engine reports that the pane waits, or the `liveView` option is off, the reply says the live view follows the run and gives the reason the pane is not drawn.

## [9.180.1] - 2026-10-03

### Changed

- **The Desktop app is the mod's first surface.** The picker band, the workflow strip, the status line, the hub notice under the logo and the `/wf-dashboard` pane drew in the terminal only; they now draw in the Claude Code Desktop app too. The Desktop app starts the engine with no surface, so the mod takes the surface from the client already attached at start, or from the client that attaches later. A session no surface draws on (a `-p` run) still draws nothing.

## [9.180.0] - 2026-10-03

Live views for yolo, campaign and brainstorm, three styles for every part the mod draws, and a cost hook that counts Workflow agents.

### Added

- **Live views for yolo, campaign and brainstorm** (`docs/internal/WF-LIVE-VIEWS-PLAN.md`). `/wf-live [slug]` opens a pane that follows the run; a `/wf yolo`, `/wf campaign` or `/wf brainstorm` turn follows its run by itself, and the pane opens unasked from 144 terminal columns (a brainstorm only once it scopes or is done). The yolo view shows the focus slice and stage against the stage's usual time, the stage marks of every slice, the driver heartbeat, the usage windows and "Needs you". The campaign view shows the waves with their gates and slugs, the forecast and the outputs. The brainstorm view shows the threads, the walk and the packets. Its buttons stop a yolo run after this stage or after verify, stop a campaign after this wave, resume a paused campaign, and confirm, keep or dismiss a need; a stop writes the run's `.control.json` with `by: "live-view"`, reads it back, and a second press removes it. While a live run shows, the band carries one live line with two actions on `1` and `2`, and the status line carries the heartbeat age and the 5-hour usage.
- **Three styles for every part the mod draws.** `viewStyle` is `dashboard` (the default), `instrument` (a dot-matrix instrument panel) or `grid` (a brutalist grid). The picker band, the strip, the hub notice, the `/wf-dashboard` pane and the live views all take it; the layout and the hotkeys stay the same. The pane's `style` button sets the next style, and is hidden when the setting is locked. `liveView` lets the live pane open; `liveViewDetails` opens each view with its details shown. The details state is kept per view across sessions.

### Changed

- **The mod keeps what it draws in `$.state`** under a contract, `types/index.d.ts`, so a reload (a `/config` change) keeps the open pick, its page and filter, the dashboard and the live view. `/wf-dashboard` draws one row per open workflow with a stage rail; closed workflows show once its `details` button is on.
- **The shared event rules moved to `lib/live-events.mjs`.** `scripts/yolo-watch.mjs` and the mod read journals with the same rules, so both raise the same events.
- **Push-class toasts stay ten seconds:** a dead or stopped driver, a decision, a stale run, a changed protected file, a wave event.

### Fixed

- **The cost ledger counts Workflow agents.** The Stop hook read only the sub-agent files directly under `subagents/`; a Workflow run writes its agents one folder down (`subagents/workflows/<run>/`), so every `/wf yolo` drive and every campaign boundary agent was missing from `cost.jsonl` (73 of 84 agents in one campaign session). The hook now reads both.
- **Each sub-agent is booked to the slug it works in.** The hook gave every sub-agent the turn's slug, so a yolo drive inside a campaign session went to the brainstorm. A sub-agent now takes the last `.ai/workflows/<slug>/` it wrote; an agent that writes nothing takes the slug of its Workflow run, or else the turn's slug. A turn writes one row per slug. A sub-agent's row goes to the slug folder in the main checkout, never into a worktree (an untracked file there makes `git worktree remove` refuse); a slug with no folder in the main checkout stays with the turn. The campaign forecast now gets its tokens per slug and per wave.

## [9.179.0] - 2026-10-03

`/wf campaign` Stage D: the slugs of a wave drive at once in their own worktrees, the wave PRs form a gh-stack stack, and a usage guard in the mod narrows, pauses, and resumes a run against the 5-hour and 7-day windows. The probes behind each rule are in `docs/internal/CAMPAIGN-PROBES.md`.

### Added

- **Parallel drives (D1).** With an isolation contract (`campaign.isolation` in `.ai/sdlc-config.json`: `port-env` with base values, `build-dirs`, `heavy-suites`, `min-free-gb`), up to `campaign.width` (default 3) slugs of a wave drive at once. `campaign.mjs worktree <key> add` makes the slug's worktree and branch from the wave branch, copies the prepared workflow folder in, checks the free disk, and gives the drive its ports (base + 100 × index); `remove` never forces. The context file names the worktree, the ports, the build folders, and the heavy-suite lock (`campaign.mjs lock acquire|release <slug>`, one holder, stale after 3 hours). Each drive is a yolo Workflow with `projectRoot` set to its worktree; probe P1 showed two Workflows from one session run at once without crossing worktrees.
- **Stacked wave PRs (D2).** With gh-stack v0.1.0 or later, orient turns the stack on (`campaign.stack: false` keeps plain PRs). The next wave starts on the wave branch below while that wave waits in handoff or ship, up to `campaign.max-unshipped` (default 2). `reference/campaign/_gh-stack.md` lists every `gh stack` command with its lowest version: `link` needs two PRs, `link <stack> <pr>` appends, `rebase --upstack` moves the upper waves at a boundary (exit 3 is a conflict), and `submit` is never used because it opens drafts.
- **The usage guard (D3).** The sdlc mod reads the rate-limit windows at each `session.measure` and every minute, shows them in the status line, and writes the newest reading to `~/.claude/sdlc/usage/<session>.json` with each change in `<session>.history.jsonl`. When a live campaign or yolo run crosses its pause line, it writes the pause into the run's control file; when the window resets, it clears its own pause and submits the resume command. The switch is `usageGuard`. `campaign.mjs budget` gives the state (`ok`, `slow`, `pause`, `unknown`) and the width it allows; the setup asks for the budget (`budget`: 75% slow, 90% pause, 15% 7-day reserve).
- **Usage-limit failures.** A failure with kind `rate_limit`, status 429, or the "You've reached your … limit" text is a usage pause, not a failure. A 529 Overloaded is not one. Inside a Workflow an agent that failed returns nothing, so the campaign checks the newest reading instead.
- **`campaign` settings in the config schema:** `output`, `width`, `isolation`, `stack`, `max-unshipped`. Stage C already wrote `campaign.output`, which the schema refused.

### Changed

- **Ship merges a stacked PR with `gh stack merge`.** `gh pr merge` refuses a PR that is in a stack (probe P2). Before ship, the campaign sets each slug's `base-branch` to the trunk, because GitHub moved the PR there when the wave below merged.
- **The wave merge runs in a wave worktree** (`wt/wave-<n>`), so the main checkout stays on the trunk for the rolling prepare. Merged slug branches are deleted there at the boundary: after a squash merge or a stack rebase, `branch -d` refuses them.
- **Width 1 without a usage reading.** With an isolation contract, the drives then run one at a time in their worktrees.

### Fixed

Found by a live campaign on a scratch project (3 packets, 2 stacked waves, both shipped):

- **The drive records reach the wave merge.** The drive left its verify and review records uncommitted, and the merge carries only commits. The run-end note now comes first, then a `chore(<slug>): record the drive` commit; only tracked changes block a merge.
- **Orient reports a missing ship plan** as a tool gap (`/wf ship-plan init`): handoff and ship stop without one.
- **`worktree <key> remove` deletes the watch cursor first.** Left in place, the untracked `.watch-state.json` made git refuse the remove.
- **The watch:** a first campaign watch emits the events of the last 5 minutes, so the wave-start written just before it is not lost; a slug journal that a merge brings in is history, not new stage events; a re-armed watch over a finished run is silent; a `wave-end` ends the watch only when no other started wave is open, because wave n ships while wave n+1 runs.
- **`gh stack merge` moves the next wave.** After a squash merge it rebases the next wave branch and force-pushes it; `_gh-stack.md` says to move the local branch to its remote before a commit, and that `sync` needs local tracking.
- **The eval harness ignores a seeded `AGENTS.md` or `CLAUDE.md`** whose only content is the sdlc fence.

## [9.178.0] - 2026-10-03

`/wf yolo` watches its own run and gives a running commentary. The person can stop a run at the next stage boundary. `/wf campaign` drives the work packets of a brainstorm in dependency waves, one PR per wave.

### Added

- **`/wf campaign <brainstorm-slug>`, the 24th key.** It drives the work packets that a brainstorm ended in, in dependency waves, one PR per wave. A wave holds every packet whose dependencies are done; two packets that touch the same slug never share a wave. Setup asks four questions (the forecast, the target version, release each wave or merge only, the outputs). The person prepares each slug (intake, shape, slice, and the design stage when needed); the campaign never answers an intake or shape question. Each wave runs yolo on its slugs one at a time in the main checkout, then a boundary driver (`workflows/campaign-boundary.js`) merges them into one wave branch, runs the wave verify with up to 2 fix rounds, finds a breaking slug by reverting the merges newest first, writes an as-built note per slug that a refuter checks, writes the fidelity checkpoint and the try-it note, and builds the outputs with build labels. The wave then goes through `/wf handoff` and `/wf ship` in batch mode, and the campaign asks the person at every handoff or ship issue. A drift check before each wave stops only the units whose expected contract changed. The state is `work/campaign/ledger.json`, written only by `scripts/campaign.mjs`, so one command resumes at any point. A usage-limit error or the person's word pauses the campaign through its control file. New packets from the brainstorm are picked up at the next wave boundary. Setup and prepare run on every host; the waves run on Claude Code only. This is Stage C of the campaign plan; worktrees, parallel drives, stacked wave PRs, and the usage guard (Stage D) are not built.
- **yolo under a campaign.** Two new driver args: `contextPath`, a context file that every agent reads fresh, and `campaignControlPath`, the campaign control file that every stage-start check also reads. A new decision class 6, "changes a campaign contract line", stops the run. The review gains a campaign-contract scout: per slice it reports only a contradiction; in the slug-wide review an unmet `provides` line is HIGH.
- **The watch in a campaign.** `yolo-watch.mjs --campaign <brainstorm-slug>` watches every slug of a wave and the campaign journal, emits the campaign events (merge, wave verify, revert, as-built, drift, fidelity, wave ready, PR, CI, release, `prepare-waiting`, `work-changed`, and more), puts `parallel` on each stage end, and ends on the wave end, not on a slug's run end. `note --campaign` writes `work/campaign/commentary.md`; `control --campaign --scope slug|wave|campaign` writes a scoped stop request.
- **The yolo watch.** `scripts/yolo-watch.mjs` polls the driver journal every 5 seconds, and the git HEAD and the protected files every 20 seconds. It writes one JSON line per event: `stage-start`, `stage-end`, `commit`, `decision`, `protected-change`, `stale`, `stop`, `run-end`, `usage`, and `usage-reset`. Scouts, classifiers, and bookkeeping agents give no event. The offsets persist in `.watch-state.json`, so a re-armed watch misses no event. The watch exits by itself after the run ends. It needs no file-change events, so it works on Windows.
- **The running commentary.** yolo.md starts the watch with the Monitor tool right after the Workflow call, and re-arms it without a chat message. `reference/yolo/_commentary.md` gives the rules: a full note at each stage end (what the stage built, what it decided, the errors it recovered from, what comes next), one or two sentences per commit, and a push notification only for a decision, a protected-file change, a silent driver, a stop, and the run end. Each note goes to `.ai/workflows/<slug>/commentary.md`, so the story survives a compaction. "quiet" keeps only the stop, silence, and end notes.
- **Protected files.** `PRODUCT.md`, `DESIGN.md`, every file with uncommitted edits when the run starts, the backticked paths on a do-not-touch line of `steer.md`, and the new `yolo.protectedFiles` config list.
- **Stop at the next boundary.** "stop after the current verify" or "stop after this stage" writes `.ai/workflows/<slug>/.control.json` (`yolo-watch.mjs control`). The agent that starts the next stage reads the file, does no work, and returns `status: stopped`. The driver ends cleanly with `stoppedAt: stop-request` and the resume command as its route. No fix round and no review scout checks the file, so a stop never lands inside a stage. A pause (`{action: "pause", until}`) ends the run with `stoppedAt: usage-pause`; the commentary writes one when a usage reading crosses the new `yolo.usageBudget` line or a stage fails on a usage limit.

### Changed

- **`commentary.md`** is a prose log like `po-answers.md` and `steer.md`: no NN- name, no frontmatter, no page, and it does not mark a workflow stale.

## [9.177.1] - 2026-10-03

The Claude mod no longer reports a stage as unfinished while a background sub-agent of the stage still runs.

### Fixed

- **Stage check and background sub-agents.** A `/wf` stage that dispatches a background sub-agent ends its main turn with "waiting". The mod then showed `wf: implement ended without 05-implement-<slice>.md` while the sub-agent still ran, and the turn that wrote the artifact was not checked or compacted. The mod now records each background sub-agent that the main loop of a `/wf` turn starts. When the main turn ends while one of these sub-agents runs, the stage waits: the next turn that names no `/wf` command (the sub-agent's notification) continues it. The stage check and the post-stage compaction run when a turn of the stage ends with no sub-agent of it running. The probe journal records the waiting turn as `wait(<n>)`. A typed `/wf` command drops a waiting stage without a check.

## [9.177.0] - 2026-10-03

A brainstorm keeps its sources in its own folder and ends in work packets. A piece that only changes documents is written in the brainstorm session.

### Added

- **Work packets.** At `done`, each piece of work that opens or extends a workflow gets `work/<slug>.md`. The packet carries the kept decisions word for word, with their dates, plus the findings, the open questions, the sources, the dependencies, and the contract lines (`provides`, `expects`). `work/index.md` lists the packets, the contracts, the waves, and the start commands. `work/changes.md` records each revision of the work set.
- **`work-packets.mjs check` and `write`.** The script generates the packets from `brainstorm-board.json`, so the board stays the single truth. The check refuses the work set when an `expects` line has no earlier `provides` line, when a kept decision lands in no piece (or in two without `shared`), when the dependencies form a cycle, when a piece carries more than 40 decisions, or when the board cites `.scratch/` or another gitignored path. More than 25 decisions is a proposed split.
- **Write-now pieces.** A piece that changes only documents takes the form `write-now`. The brainstorm writes it after the person confirms the scope, reads back each changed section for its decision keys, and records the files on the board. It is never printed as `/wf task`. A piece that touches code, configuration, or anything outside the repository stays a `task`. When the context is more than 70 % used, or the piece changes more than 6 documents, the agent proposes `task` and the person decides.
- **Intake from a packet.** `/wf intake .ai/workflows/<brainstorm>/work/<slug>.md` runs the packet's form with its slug. Intake shows the carried decisions in groups of up to 8 for the person to keep or change. A changed decision goes into `po-answers.md` with its key, and the packet records it in `decision-changed`. The next brainstorm resume asks the person to update the board. `00-index.md` records `origin-packet` and `origin-items`.
- **Sources stay in the folder.** `look it up`, a second opinion, a brief map, a coherence pass that reads outside the board, and a talk turn with external sources each write a research note in `research/`. Briefs and other outside material are copied into `references/`, or recorded as a pointer row above 5 MB.
- **`/wf brainstorm <slug> add <text>`** records one new piece, for example a bug found while trying built work, and writes its packet.
- **New forms:** `hotfix` (with `urgency`) and `write-now`. New frontmatter types: `work-packet` and `work-set`.

### Changed

- **Shape** adds one Intake Fidelity row per carried decision, and sets the packet's state to `routed`. The intent-fidelity review reads the packet's carried decisions.
- **A started packet is never rewritten.** The write hook refuses any change to a `prepared` or `routed` packet except its state, `routed-to`, and `decision-changed`. A new decision about its slug becomes a new packet with `amends`. A cut of a started piece is recorded as `pending-cut`, and the person decides about the built work.
- **Write hooks.** `research/`, `references/`, `work/changes.md`, `work/<subfolder>/`, and `history/` are free-form: no NN- name and no schema check. Packets and `work/index.md` need no NN- name and are schema-checked. None of these folders gets a page, queues a render, or marks a workflow stale.

## [9.176.0] - 2026-09-30

`/consult` is no longer a `/wf` workflow step. The skill stays; you run it when you want a second opinion.

### Removed

- **Consult steps in the stages.** The 39 "auto second opinion" blocks in 35 stage references are gone. This covers plan, shape, slice, implement, verify, review, handoff, ship, retro, the intake modes, docs, probe, simplify, the ship-plan, observability, augment and design stages, and the `/wf auto` and `/wf yolo` notes. No check ever made a stage run them.
- **`_consult-triggers.md`** and its 31 triggers, the `consult-runs:` frontmatter field in the stage templates, and the `consultRuns` schema entry. Old artifacts that carry `consult-runs:` still validate.
- **The consult rung** in the hotfix, rca and refactor escalation ladders. The ladders are now probe, study-sources, then human triage.
- **The consult-trigger-coverage test.**

### Changed

- **Brainstorm.** The `second opinion` control word still runs `/consult`, but only when the person says it. The `done` question no longer offers a second opinion.
- **Docs.** The doc site and `external-model-dispatch.md` no longer say that a stage runs consult on its own.

## [9.175.0] - 2026-09-30

`/wf yolo` honors `steer.md` in every agent that judges or writes, and sees steering edits made during a run.

### Added

- **Steering clause in the driver's own agents.** Rubric selection, dimension scouts, refuters, the wall probe, the decision classifier, the charter checkpoint and plan reconcile now get a steering clause. Before this release only the stage agents read `steer.md`, through their stage references. The clause names the path and tells the agent to read the file when it starts. So an edit made during a run reaches every agent that starts after it. Orient takes no copy. Bookkeeping agents (branch, write-back, ledger report) get no clause.
- **Steering-compliance scout.** When rubric selection finds `steer.md`, the review fan-out adds one scout that checks the diff against each entry. A crossed veto is a HIGH finding, and a crossed preference is a MED finding. A refuter cannot refute a finding that quotes an entry on the grounds that the code works.
- **Steering check at the charter checkpoint.** The checkpoint also judges the built code against each entry. A crossed veto stops the run with `stoppedAt: 'steering-checkpoint'`. A crossed preference is logged.
- **Steering in the run report.** Stages return `steeringHonored` and, on a steering stop, `steeringConflict`. The hand-back rolls them and the checkpoint violations into `outcome.steering`.

### Fixed

- **An autonomous run enforced steering vetoes only inside the stages.** The review scouts and the checkpoint could not see a veto, so the review could not flag a diff that crossed one.

## [9.174.1] - 2026-09-29

### Changed

- **Yolo review presets swapped.** The review writer runs on `OPUS` (`claude-opus-5-5`, effort `medium`), and the review refuters run on `SONNET` (`claude-sonnet-5-5`, effort `high`). In 9.173.0 the writer was on `SONNET` and the refuters were on `OPUS`. `_subagents.md` names the review writer in the `OPUS` list.

## [9.174.0] - 2026-09-29

Explainers explain. In the first live run the 28 explainers averaged 141 words (median 82), 19 of them had no visual, and they reported stage progress instead of explaining the work (ARTIFACT-SPLIT-PLAN.md "Explainer v2").

### Changed

- **The explainer contract.** `_story-arc.md` now asks each explainer to explain the thing the stage built or decided: what it is, how it works, why this way and what was rejected, and what it means for the person. Stage progress stays in the page's "Waiting for you" part. Floors: a summary of two or three sentences (about 70 words at most), a body of about 250 words for a stage explainer and 150 for a slice, and a visual for each part with structure. A table says what each stage explains.
- **The explainer check** warns on a short body, too few visuals, a long summary, an unknown snippet, a free SVG without a title or with hard-coded colours, broken interaction markup, and a recap that repeats counts instead of ideas.

### Added

- **Four snippets:** `explainer/layout` (spatial relations: a screen, a pitch), `explainer/trend` (data over time or across groups), `explainer/states` (a state machine), `explainer/steps` (a step-through). Free inline SVG with theme tokens is allowed when no snippet fits.
- **Interactive explainers.** `assets/explainer.js`, served from the view's own origin (the CSP is unchanged), runs step-throughs, toggles and sliders over precomputed frames from `data-ex-*` markup. Agents write no script. Without JavaScript every step, panel and frame shows.
- **Dark theme.** The view and the hub follow the system colour scheme; `data-theme="light"` or `"dark"` on `<html>` overrides it. Light mode keeps its colours. Renderer SVG colours use theme tokens.

## [9.173.1] - 2026-09-29

Fixes from the first live run of the artifact split (SoccerManager `engine-modules`, ARTIFACT-SPLIT-PLAN.md "First live run").

### Fixed

- **Every stage writes its explainer.** Implement and verify wrote none in the live run, because the explainer was one template line. Each stage now has an explicit explainer step after its agent-file write, and post-write-verify nudges when a stage file lands without its explainer (switch `hooks.remindMissingFragments`).
- **Verify evidence file renamed to `verify-evidence/<slice>/checks.md`.** Claude Code refuses a sub-agent write to any file named `report.md`, so every yolo verify lost its evidence summary.
- **Two false read-check warnings.** A writer is never required to read the file it writes, and a `writes` row applies only to a stage whose reference the writer read or whose `/wf` command runs (the master `05-implement.md`/`06-verify.md` no longer match `/wf task`).
- **The explainer check runs.** `verify-fragment.mjs` checks explainer paths, and the post-write hook runs the check on each explainer write. New warnings: a summary over five sentences or about 90 words, a comparison with fewer than two bars or all bars equal, an unparseable snippet.
- **Explainer rules.** `_story-arc.md` caps the summary, bans unexplained ids and jargon, reserves `comparison` for quantities that differ, and requires counts to agree.
- **The page names a human next step.** "Waiting for you" says the next step needs the person when the next stage is design or brainstorm. The design stage no longer hand-writes typed fragments; the renderer generates them from the `.yaml`.

## [9.173.0] - 2026-09-28

Yolo pins a model and a reasoning effort on every sub-agent, and the high effort tier maps to Opus.

### Changed

- **Yolo model and effort presets.** `yolo.js` has two presets, and each of its 16 `agent()` calls uses one. `OPUS` (`claude-opus-5-5`, effort `medium`) runs orient, the plan, implement and verify stage agents, the review refuters and update-deps exec. `SONNET` (`claude-sonnet-5-5`, effort `high`) runs every other agent: branch, the write-backs, wall-probe, classify, select-rubrics, the review scouts, the review writer, checkpoint, plan-reconcile and read-check. Before, the yolo pins used the `sonnet` alias, which still resolves to `claude-sonnet-5`, and the other agents used the session model and session effort.
- **High tier = `opus`.** `_subagents.md` maps low and medium to `sonnet` and high to `opus` for Claude Code and pi. `opus` is never used below high. The Agent tool accepts only aliases, so only the yolo driver pins full model ids.
- The contract test checks the tier mapping, checks that every yolo `agent()` call uses a preset, and checks that yolo pins a model only in the two presets.

## [9.172.0] - 2026-09-28

Each workflow artifact splits into an agent file and a human page, and the mod checks that each stage reads its required inputs (ARTIFACT-SPLIT-PLAN.md, waves W0–W6).

### Added

- **Requires tables.** Every stage reference has one `## Requires` table: the artifacts and procedure files the stage reads, and the artifacts it writes. It replaces the prose read orders in Step 0. `_requires.md` defines the table and the check.
- **Read check.** The mod records each workflow and procedure file each agent reads, with line ranges. When the stage writer writes its artifact with a required read missing or partial, the tool result names the missing files and the write succeeds. The setting `readCheck` is `warn` (default), `block` (needs frontmatter `read-waiver: "<reason>"`) or `off`. Each check writes one row to `.ai/workflows/<slug>/.read-ledger.jsonl`, and the yolo run report lists the misses. Hosts without the mod write `reads-checked: false`.
- **Explainers.** The story section of each artifact becomes `<stem>.explainer.html.fragment`: a plain explainer with diagrams where the topic has structure. Four snippets (`explainer/sequence`, `comparison`, `cycle`, `dependency`) use the view's theme tokens. The page shows the explainer first, then what waits for the person, the contract as a table, and the evidence and history (collapsed). Brainstorm keeps `## The Brainstorm`. Old slugs keep their current view.
- **Typed-fragment generator.** The renderer builds a rich-tier fragment from its sibling `.yaml` when the fragment is missing or older. Agents write the `.yaml`; the missing-`.yaml` block stays.
- **`recommended-routes`.** Every stage artifact lists its next options in frontmatter; `/wf status` reads them. The `## Recommended Next Stage` body sections are gone.
- **Index hygiene.** `index-history.jsonl` holds old index commentary. `hooks.indexLint` warns when `00-index.md` is over 20 KB, carries YAML comment prose, or has `current-stage` past its first 4,000 characters. `/wf intake modernize` moves old commentary on request.
- **Evidence folders.** Raw verify output goes to `verify-evidence/<slice>/report.md`; the write hooks, the renderer walk and the stale check exempt it, as they exempt `probe-evidence/`.
- **Meter.** `npm run measure:artifacts` measures read coverage, refused reads, index size and write mix; the baseline is in `docs/internal/capability-inventory/artifact-baseline.json`.

### Changed

- About 40 contract defects fixed, where a stage read a section or key that another stage did not write or wrote under another name. Two guard tests keep the contract graph and the Requires tables honest.
- Plan fan-out agents no longer write the master `04-plan.md`. The master gets a `## Sibling Plans` table from the plan `.yaml` files, and a plan reads a sibling in full on an overlap or a dependency. Yolo sets a durable `reconcile-pending` marker and reconciles overlapping slices, also after a resume.
- PO answers live only in `po-answers.md`, with an `AMB-n` link. Handoff readiness lives in frontmatter keys; the PR Readiness Block is gone. Ship reads every `07-review-*.yaml`. Retro keeps its full reads.

## [9.171.0] - 2026-09-25

The brainstorm agent explains in chat as well as asks, and each sitting ends with a story (BRAINSTORM-MODE-PLAN.md §23).

### Added

- **Talk turns.** When research returns something new, when the person asks a question or asks to go deeper, when a new area needs specialist knowledge, or when the answers show that the ground is new, the agent explains in chat before the next questions: what the thing is, one example, what the evidence showed, what it changes, and the agent's own view. The turn ends with an invitation to reply, not with a question form, so the host never hides it. Question batches stay the usual move.
- **Session stories.** `pause`, or "stop for now" at a check-in, tells the story of the sitting: what we set out to explore, what we learned, what we decided and why, what is still open, and where we start next. A resume opens with the last story, and the document and the page keep every story, newest first.

### Changed

- A check-in says in one line what we learned since the last one. The chat return leads with the session story, in plain words with no counts and no mechanism names.

## [9.170.0] - 2026-09-25

A prompt audit of the whole prompt surface against Claude Opus 5.5 (94 findings). The Claude 5 repair of v9.152.0 still holds; this release removes what grew back and fixes the rules that disagreed.

### Changed

- **Sub-agents never run on haiku.** `_subagents.md` maps every effort tier to `sonnet` on Claude Code and pi (re-evaluated when Haiku 5.5 ships). A transcript sweep found haiku on about 10% of `/wf` sub-agents, including adversarial refuters. The contract test fails if a `low = haiku` mapping returns.
- **yolo review scouts select and read the real rubrics.** The fan-out first selects rubrics the way `/wf review` does (`review/_stage.md` Step 2 and `review/_select.md`), then each scout reads its `review/<rubric>.md` (focus section plus severity calibration). It no longer scouts a fixed list of five dimensions with no rubric. Scouts and the three git or index write-back agents pin `sonnet`; every other yolo agent keeps the session model.
- **yolo judges driver liveness in code.** Orient reports the raw journal entries and the clock; the new `judgeLiveness()` computes the cadence, the gap, and the presumed-dead or stopped-cleanly verdict, with unit tests.
- **Ideate ranks by judgment.** Each idea records `impact`, `effort`, `feasibility` (`clear`, `needs-design`, `external`) and a `rank-reason`; the renderer computes the `score` column. A lead that already carries a `score` shows it unchanged.
- **The TypeScript wide-event adapters load only on a matching stack.** The Express and React adapters moved to `augment/wide-event-observability/_adapter-express.md` and `_adapter-react.md`; the weekly migration plan is removed. The main file falls from 918 to 456 lines.
- **Generated CI pins the current action major.** `ship-plan/build.md` takes the major from the repo's existing workflows or `gh api …/releases/latest`; template versions are marked illustrative.
- **A benchmark's mode comes from the calling stage** (`plan` → baseline, `verify` → compare), with auto-detect as the fallback.
- Numeric output caps and question quotas became need-driven or qualitative (plan interview, extend, ideate, design and close narratives, status, retro, announcements).
- Incident stories, build-plan ids, and "no longer" phrasing were removed from instruction text and yolo prompts; every rule and its reason stays. The repeated "If you catch yourself … STOP" booster left 13 Role blocks, which already state the boundary.
- The design ban list adds the default styles to avoid unless the brief names them: a cream or off-white background, italic accent words in headlines, "01/02/03" section labels, monospace eyebrow labels, and pill buttons as the default shape.

### Fixed

- **Rules that disagreed between files.** A closed brainstorm pointed at the read-only `/wf recap` to reopen; it now names the `/wf close` revival path. Probe routed to `/wf intake fix <slug> …`, which the dispatcher parsed as a standalone fix; it now routes `/wf intake <slug> fix <finding>`. Simplify sent plan fixes "via amend", which refuses plan edits. `02c-craft.md` was said to be written at `plan`. yolo.md claimed the driver injects `steer.md`.
- **Review severities.** O(n²) on a user-facing path is HIGH (BLOCKER is unbounded growth with data size); an uncovered narrowing is HIGH on a ledgered RIM, else MED; bundle size is judged from verify's measured delta; the web vitals are LCP, INP, and CLS (FID is gone).
- Smaller drift: a stale narrative pointer in `docs.md`, the retro story heading, the consult trigger list, the question lead-in rule, a diataxis pointer to a skill that does not exist, and a plan id in the verify result-gate message.

## [9.169.0] - 2026-09-25

### Added

- **A slice records its own `ux-impact`.** `03-slice-<slice>.md` may carry `ux-impact` (`none`, `visual`, `flow`, `new-surface`). The pre-write hook reads it for a per-slice plan: a slice with `none` is planned while the slug's design is still unsettled, so an engine or data slice no longer waits for the design stage. A slice without the field keeps the slug rule. `slice` and `extend` write the field; yolo's orient step and `auto` state the same exception. The refusal message names the field as the way out for a slice with no UI.

### Fixed

- **A clean stop no longer reads as a dead driver.** The next yolo run reported "prior driver PRESUMED DEAD" after every hard-stop, and after a run that reached its endpoint through a wall probe, because only the review counted as a terminal step. Liveness now keys on the journal's newest entry: an `agent-start` past the run's cadence is presumed dead (that agent never returned, so its writes are suspect); an `agent-end` stopped cleanly and gets no reconciliation clause. `_control-file-ownership.md`, the `/wf status` render, and the mod status line use the same rule. The mod watch now stops silently at a clean stop (`stopped at HH:MM · last: <stage> <slice> (<status>)`) instead of showing "presumed dead" with a toast twenty minutes later.
- **Charter checkpoints skip a window where nothing ran.** A resumed run re-checked every finished slice before its first real stage. On one slug that cost 53 agents and 3.8M of 26.8M tokens, more than every verify agent together. A checkpoint window in which no stage ran is now skipped with a log line.

## [9.168.0] - 2026-09-24

### Added

- **`/wf brainstorm` is a key** (BRAINSTORM-DESIGN-PLAN.md). `/wf brainstorm [slug] [design] [idea]` runs the same loop as `/wf intake brainstorm`, which stays valid. A brainstorm slug resumes that board; a feature workflow's slug with a topic runs the compressed slug-mode brainstorm. The `keys` surface pin rises from 22 to 23.
- **A design focus for the brainstorm.** `/wf brainstorm design <idea>` thinks through how an idea looks and behaves (`intake/brainstorm/_design.md`). It reads the design record first, maps the design space (surfaces, flow, layout, register, motion, states, voice, and the fit with the identity and the direction), and draws rough sketches on the design canvas, with `/imagery` as the fallback. Sketches are ideas: the brainstorm never writes `02c-craft.md`, an image gate, or `direction-confirmed-by`. Design items carry `design: true`, and each area close asks which sketches carry forward.
- **A design brainstorm on a feature workflow.** `/wf brainstorm <feature-slug> design` writes `brainstorm-board-design.json` and `design-notes/brainstorm-design.md` in that workflow. At `done`, the kept design items route to `/wf design <slug>`, or to `amend` when the design is already confirmed (which reopens it).
- **The design thoughts travel to the design stage.** At `done`, a piece of work records its proposed `ux-impact` and its carried sketches; `design` and `design-direction` (`/wf design direction from <slug>`) join the forms of work. Intake proposes the carried `ux-impact`, shape's brief takes the carried decisions as answers already given, and the design stage's new Step 1b (`design/_carried.md`) presents the carried thoughts again: keep, change, or drop each one, then the carried open questions. The kept set is the starting direction for the drawings. `02c-craft.md` records `carried-from:` and a `## Carried design thoughts` section.

### Changed

- The board schema admits `focus`, `sketches[]`, `design` on items, and `ux-impact` and `sketches` on work; the brainstorm document's `board` field accepts `brainstorm-board-<descriptor>.json`.
- `SKILL.md` no longer repeats the list of keys that resolve their own first token; Step 0.5 already states the rule, and the list was out of date.

## [9.167.1] - 2026-09-24

### Fixed

- **Every intake route into slice or plan now passes the design lane.** `rca` records `ux-impact` from the suggested fix; when design is needed, its `plan` route goes through `/wf design <slug>` first, and the design stage then routes to `/wf plan <slug>`, because an rca has no slice stage. `update-deps` writes `ux-impact: none` with a skip reason, and review adds `design-audit` when the run upgrades a major version of a UI framework, component, or styling package.
- **An extension can no longer plan a surface that nobody drew.** `extend` has a new Step 3c, Design delta. When the new slices add surfaces or states that `02c-craft.md` does not list, it raises `ux-impact`, reopens the design, and routes to `/wf design <slug> amend`.
- **A reopened design is not settled.** `progress.design: in-progress` now means that the design is reopened, by an extension or by a stage that cannot build the design as drawn. The plan-write hook refuses a plan and names `amend`, yolo's readiness check blocks, and the design stage runs Amend. Step 6 of the design stage sets `complete` again.
- **Default intake no longer describes the old path.** Its design note said that plan writes `02c-craft.md` and that design has no separate stage. It now names the human-only design stage. `implement` loads the baseline design rules when the slice builds UI, not on the stack flag.

## [9.167.0] - 2026-09-24

### Changed

- **Design is a human-only stage between shape and slice** (DESIGN-LANE-PLAN.md). A person confirms the design before any stage a driver can run. `/wf design <slug>` loads the design record, draws every surface the feature changes, asks the person to approve, adjust, or stop, and writes the visual contract `02c-craft.md` with `canvas:`, `direction-confirmed-by:`, `confirmed-at:`, and `surfaces:`. `plan` no longer writes the contract; it consumes it and writes `## Design Components` (the system components used and the component delta). `/wf auto` pauses at the design stage, and `/wf yolo` refuses to start until the design is settled; neither runs it. A stage that cannot build the design as drawn stops and routes to `/wf design <slug> amend`.
- **UX impact, not the stack flag, turns design on.** Intake records `ux-impact` (`none`, `visual`, `flow`, `new-surface`) from the request and the files in scope, and the person confirms it with the stack question. A flow or copy change with no new screen now gets design; a backend-only change in a UI repo does not. `fix`, `refactor`, and `hotfix` set it too, and run a compressed design stage inside intake before `03-slice.md` when design is needed. A workflow from an earlier release keeps the old triggers.
- **Each stage has one design duty** (`design/_lane.md`): shape writes the brief with a new `## UX intent` section, slice maps slices to surfaces, verify places each built surface next to its drawing in `## Design Comparison`, review judges drift from `DESIGN.md` and the design direction, and retro writes back to the design record.
- **The design canvas is the first choice for drawings.** A new host-contract row, "Design canvas", draws one artboard per surface and state on the host's design canvas. `/imagery` and `/uiproto` are the fallback on a host without one. A second row, "Design system sync", backs `/wf design sync`.
- **The 15 transforms are moves.** `/wf design <slug> <move>` focuses the design stage on a move, `plan` cites moves as step pointers, and `implement` applies them. `/wf design <move> <instructions>` without a slug starts a new workflow through intake. `design` moves into the stages table after `shape`, in the dispatcher and in the picker.
- **The design files agree with each other.** The brief procedure cites shape Step 5a. Bounce is banned in the product register only. Touch targets are 44×44 px (32×32 px for a pointer-only desktop control), prose lines are 65–75ch, and durations cite `animate.md`. `audit` consumes the `06-verify` measurements and maps its score to a verdict. `extract` writes `extract-<timestamp>.md` and no longer assumes `src/`. Every move points to the absolute bans and says where it sits in the workflow.

### Added

- **The design record.** `.ai/design/current.md` (surfaces, drift, design debt) and `.ai/design/direction.md` (goals, future direction, open decisions) join `PRODUCT.md` and `DESIGN.md`. `/wf design setup`, `teach`, `extract`, `direction`, and `sync` maintain it. Retro updates `current.md` and asks the person before it changes `direction.md`.
- **A design gate in code.** The pre-write hook refuses a `04-plan*.md` write while the workflow needs design and the design is not settled (`lib/design-lane.mjs`). Opt out with `hooks.designDirectionGate: false`.

### Removed

- The unused `pen-doc` field of the visual contract.

## [9.166.0] - 2026-09-24

### Changed

- **An area close asks for a first version** (BRAINSTORM-MODE-PLAN.md §22). The close shows the area's price against the budgets the person set, asks which decisions belong in the first version (the rest become *later*, and nothing is cut unless the person says so), and asks which accepted risk worries the person most. Only that risk reaches the front of the document.
- **A mixed answer comes back as one blend to confirm.** When the person answers "a mix", the agent writes the blend as one sentence and asks the person to confirm or change it.
- **The counterweight fires only on a material consequence**: one that cannot be undone, breaks a budget, or contradicts an earlier decision.
- **The loop writes only what changed after each batch.** The document's front is rewritten at a check-in, and its full record at an area close and at `done`.

### Added

- **A coherence pass** (`cohere`). After an area close, when a brief closes, before the `done` walk, and on request, the agent checks the board against itself, against the documents of work it already routed (one read-only sub-agent), and against the person's budgets. It brings each real conflict to the person as a choice, merges repeats, and marks contradicted work stale.
- **Working against a brief.** A pasted brief or a named file becomes a coverage map: each criterion is covered, partial, or open against the board, the code, and the routed documents. The agent walks the gaps with the same depth for each, and the person can mark a criterion out of scope.

## [9.165.0] - 2026-09-23

### Changed

- **Brainstorm asks the person to choose** (BRAINSTORM-MODE-PLAN.md §21). When the person picks every option of a list, the next question on that thread is a *choice*: options that exclude each other (an order, a trade-off, or a cut), each with its cost. A new principle, *Make the options choose*, lets a "which of these belong?" list open an area and has choices follow it.
- **The agent is the counterweight.** When the person sets a risk aside or takes the costliest option, the agent states the consequence once and records the decision with its accepted risk. When it thinks a choice is a mistake, it says so once, with its reason.
- **An area is scoped when it closes.** A check-in after an explored area offers to close it: a brief of five lines or fewer, the core decisions, keep, cut, or later for the area, and whether it changes work that already exists, which marks that work stale. `done` walks only the areas not yet closed. A newer decision marks the one it replaces.
- **The person's document opens with a short front**: the summary, the area briefs, and what is open now. The full record follows it.

### Added

- **A live brainstorm page.** Where the host can publish a page, the agent presents the board as one page, gives its link, and republishes it to the same link at each check-in, area close, `board`, and `done`. The host contract gains a "Published page" row: Claude Code uses the Artifact tool with the `artifact-design` skill; Codex and pi fall back to the document.
- **Every gate question carries its own context.** The host's question dialog can hide the text before it, so the question text now carries the summary, finding, or list the person needs to answer.

## [9.164.0] - 2026-09-23

### Changed

- **Brainstorm runs on principles, not quotas** (BRAINSTORM-MODE-PLAN.md §20). The counters that steered the conversation are gone: at most one tension question per batch, a fork or widen question in every batch, and a steer question every fourth batch. The reference now has three layers. *Your role* says what the agent is for. *Invariants* hold the few hard rules that protect the person: only the person ends the loop, plain words, no commitments and no code, nothing becomes work until the person confirms, the board is the memory, and evidence is bounded. *Craft* holds seven principles, each with its reason and an example: follow the person, go wide before deep, bring your own ideas, start from the problem, raise a tension when it matters now, read the signals, and explain then ask. The agent checks in at natural moments, not on a schedule.
- **The brainstorm board is built for the person.** `01-brainstorm.md` is now the person's document, in plain prose with no keys: a summary of what we believe now (rewritten and confirmed at every check-in), the map, the decisions with their reasons, the open ideas, the findings with their sources, the assumptions, the tensions, the questions for the plan, and, after `done`, the scope and the work. The agent works from a separate `brainstorm-board.json` with readable keys (`club-style`, not `C-128`) and six item kinds (decision, idea, finding, question, assumption, tension). A board in the old one-file form converts on its first resume.
- **The agent has one clear role: ideas are welcome, commitments are not.** The agent brings ideas freely, including concrete solutions, compares them, disagrees with a reason, and gives its view. A commitment that other work would build on, such as a data format, is recorded as a question for the plan. The contradictory rules "you do not design" and "no option is a solution" are gone.

### Added

- **Write-time validation of the brainstorm board.** `post-write-verify` validates `brainstorm-board.json` against `$defs.brainstormBoard` on every write and blocks a board that does not parse or does not match. Opt out with `hooks.validateBrainstormBoard: false`.

## [9.163.1] - 2026-09-23

### Fixed

- **A second brainstorm `done` walks every unscoped decision.** A board distilled before 9.163.0 has no keep, cut, or later answers, and the rule walked only the decisions added since the last `done`, so it could skip all of them. It now walks every decision with no `scope` value.

## [9.163.0] - 2026-09-23

### Changed

- **A brainstorm's `done` is a scoping conversation with the person** (BRAINSTORM-MODE-PLAN.md §19). It used to print the threads, ask one disposition question, and write one candidate per chosen thread, so every decision from the session went into work as it stood. Now the person first chooses to scope the work, keep the board, or take a second opinion. Scoping walks back through the discussion one map area at a time: the area's decisions are listed in plain words with their reasons, and the person keeps, cuts, or leaves for later each area or each decision, or changes a decision. The agent gives its view with a reason and raises any kept decision that needs a cut one. The two then talk through how the kept decisions become work (what comes first, grouping, order, size, and form); the agent proposes a split and changes it until the person says it holds. Only after the person confirms the scope does the board get one candidate per piece of work, a `## Scope` section, and printed entry commands; nothing runs. Each answer is stored on the claim (`scope: keep | cut | later`), so an interrupted walk resumes where it stopped, and a cut decision never seeds a successor.

## [9.162.0] - 2026-09-23

### Changed

- **`/wf intake brainstorm` explores with the person** (BRAINSTORM-MODE-PLAN.md §18). Three live sessions (129 questions) showed an agent that interviewed rather than explored: every question was a closed choice, a quarter of the third session's questions came from contradictions the agent had logged, and the new ground came from the person's free text. The mode now frames the agent as a thinking partner that brings directions of its own. Step 0 maps the problem space and the solution space before any area goes deep (the board gains a `## Map` section with `open`, `touched`, and `explored` areas; a resume adds the areas earlier sessions missed). The person's last reply sets the agenda, at most one question per batch resolves a contradiction, and signals of narrow options (every option picked, "mix of", "more") make the next batch widen. A new **widen** question kind brings another point of view, a comparison, or an extreme case, and every batch holds at least one fork or widen question. A new area starts from the problem before any mechanism. Technical design choices are recorded as questions for the plan and are not asked. The steer question offers go deeper, open a new area, zoom out for what is missing, and show where we are.
- **Brainstorm questions speak in plain words.** The mode required each question to name its board id, and the third session averaged 3.2 ids per question (`T-`, `C-`, `A-`, `X-`). A new Plain words section bans board ids and mode mechanics (batch numbers, "steer") from every question, option, header, and chat line the person reads; the ids stay in the board file. Each question opens with what is known and why it matters, no option is marked Recommended, and no option is "explain this more".

## [9.161.3] - 2026-09-23

### Changed

- **`/wf yolo` plans each slice when its turn comes, not all slices first.** Plan fan-out (`planFanout`) is now off by default. In slug mode the driver runs plan → implement → verify on one slice before the next slice plans. A live SoccerManager run showed the cost of the old default: 12 plans made before any slice built, plans that described a tree the earlier slices later changed, and a hard-stopped plan planned again by every run and again by the walk (`viewer-match-day` hard-stopped three times on one open question). Pass `planFanout: true` to get the fan-out; ask for it when you start the run.

## [9.161.2] - 2026-09-22

### Fixed

- **The post-stage compaction is called from the place the engine accepts** (MOD-FEATURES.md §4). The call was scheduled on a `$.clock.after(0)` timer started by the `turn.complete` hook. The engine accepts `session.compact` from a `turn.complete` hook and refuses it from any later event, and a detached timer is a later event: a live `/wf implement` on Claude Code Desktop was refused twice, at 0 ms and at 500 ms. The compaction now runs inside the `turn.complete` dispatch, and the turn ends when the summary lands. The 500 ms retry is gone, because a retry on a timer asks from the one place that cannot answer.
- **A refused compaction now says why.** The engine's own message goes into the probe journal's `compact` row (`turn.complete refused: …`), not only into a log line no host keeps. A journal detail may now run to 400 characters.

## [9.161.1] - 2026-09-22

### Fixed

- **A sub-agent no longer ends the person's turn** (MOD-FEATURES.md §4). A sub-agent raises no `turn.start` but does raise `turn.complete` with its `agentId`, and the mod consumed the turn's bookkeeping on the first one to finish. A `/wf plan` turn, which dispatches one sub-agent per slice, therefore ended with an empty write list: no stage check, no cost row, and no post-stage compaction. The probe journal caught it in the SoccerManager repository (`plan football-manager-match-engine · landed false · none`). `turn.complete` now ignores a sub-agent's turn entirely.

### Changed

- **The probe journal's `turn` row says why a turn compacted nothing**: the key, the slug, the slice, the writes counted, whether the artifact landed, and `compact`, `suggest`, `off`, `unlanded`, or `ineligible(<key>)`.

## [9.161.0] - 2026-09-22

### Fixed

- **The mod runs on Claude Code Desktop** (MOD-DESKTOP-PLAN.md, MOD-FEATURES.md §3.12). The module bound its host only when `session.start` reported a terminal surface and a person at the prompt. Claude Code Desktop runs the engine through the SDK, which reports neither, so nothing ran there — not the picker, and not the parts that never draw. The module now binds on every session; each draw keeps its own `e.surface === 'terminal'` test, and the calls that are not renders (the pinned status line, the picker's steps, the hub watch, `/wf-dashboard`) gate on the session's own surface. A client that joins later (`session.attach`) becomes the surface when the session had none. The stage-landed check, the post-stage compaction, the compaction keep-sentence, and the remembered active workflow run wherever the module loads.

### Added

- **The probe journal** (switch `probeJournal`, on by default). Each session appends rows to `<SDLC_HOME|~/.sdlc>/mod-probe.jsonl`, at most 400: that the module bound its host, how many commands registered, a client that attached, each `/wf` turn and what followed it, each compaction's outcome, and any prompt call that was refused. No prompt text and no file content is written. `npm run mod:probe` prints one verdict per host and surface and exits 1 when a host did not bind or did not register every command; `--json`, `--rows`, `--since 24h`, `--clear`, and `--path` are its flags.

## [9.160.0] - 2026-09-22

### Fixed

- **The person owns the end of a brainstorm** (BRAINSTORM-MODE-PLAN.md §17). The first live session found that the agent left the loop on its own after seven batches, with no `done` from the person. `reference/intake/brainstorm.md` Step 2 now opens with a WARNING that the agent never ends the loop, the discipline list forbids judging the thinking complete, and Step 3 admits only the person's `done` control word.
- **`done` asks what to do with the thinking.** It printed a list of candidate cards with `/wf intake …` commands and asked which to act on. It now prints the live threads with no command, asks one disposition batch — keep the board and think more later, write the thinking up as one document, start work on some threads, take a second opinion first, or drop threads — and produces only what the person chose. An entry command is written for a chosen thread only.
- **A resumed brainstorm reopens a distilled board.** `status: distilled` and `progress.brainstorm: complete` survived a resume, so a returning session read as finished. Step 0's resume path now reopens the board, and Step 3 marks it `distilled` only when the person chose to start work or to write the thinking up.

## [9.159.0] - 2026-09-22

### Added

- **`/wf intake brainstorm` — the rubber-duck intake mode** (BRAINSTORM-MODE-PLAN.md). A person with a half-formed thought runs `/wf intake brainstorm <topic>` and thinks it through with the agent as the duck: the person generates, the agent asks. Each turn is a batch of one to four questions through the host's question tool (the new batch clause of `_gate-question.md`), unbounded in number and with no floor: a *reflection* offers candidate readings of the last thought, a *probe* targets one assumption, a *fork* offers directions, and every fourth batch adds a steer question. Control words at the start of a free-text reply drive the loop: `park`, `pull`, and `drop` a thread, `board`, `look it up` (one research sub-agent on the last unverified claim), `second opinion` (consult), and `done`. The board (`01-brainstorm.md`, new `type: brainstorm`, no rich-tier sibling) holds threads with claims, assumptions, and contradictions and is rewritten after every batch, so a resume (`/wf intake brainstorm <slug>`) never re-asks what the board answers; the agent runs one bounded read per claim it can check and cites the file and line. The agent writes no plan, no option card, and no code inside the loop. `done` distills every live thread into a candidate card whose entry command carries `from <slug>`; `_intake-provenance.md` seeds the successor from the routed thread's claims and assumptions and marks the thread `routed`. The workflow stays open (audit's shape) until `/wf close <slug>`. `auto` pauses and `yolo` refuses a brainstorm slug. The auto-route table proposes `brainstorm` for "help me think through …", "talk me through …", "rubber duck", and "brainstorm with me"; "ideas for X" stays with `ideate`. Two consult triggers (`thread-contested`, `claim-contradicted`), a schema branch, the view-path and lexicon entries, the mod's question counter without the floor suffix on brainstorm turns, one eval case, and a guard suite. Surface pins raised: `intakeModes` 13, `artifactStems` 95, `frontmatterTypes` 67.

### Changed

- **Dispatcher prose trimmed** under the prose-budget ratchet: six restatements left `intake.md`, `yolo.md`, and `SKILL.md` so the brainstorm rows fit the load target.

## [9.158.0] - 2026-09-22

### Added

- **Post-stage compaction in the Claude Code mod** (POST-STAGE-COMPACT-PLAN.md, MOD-FEATURES.md §3.11). After a `/wf shape`, `slice`, `plan`, `implement`, `verify`, `handoff`, `ship`, or `retro` turn lands its artifact, the mod toasts `wf: compacting after implement (context 62%)` and compacts the session between turns (`$.session.compact`) with instructions that keep the workflow slug, the slice, the next invocation, the artifact paths written this turn, and every decision not yet in an artifact, and drop tool output and file contents; the next-step suggestion follows the compaction. There is no context floor; `review` is exempt so its findings reach the fix turn; a vetoed or refused compaction is one log line (one retry after 500 ms for a refusal) and the next stage runs either way. Every other compaction of the main loop (`/compact`, the threshold) gains one sentence that names the workflow's position while one is active. The switch is `stageCompact` in the plugin's settings, on by default. Codex and pi see none of this; the skill prose keeps its "consider compacting" lines for them.

## [9.157.1] - 2026-09-19

### Changed

- **The strip after the first live test** (MOD-FEATURES.md §5). The workflow row wraps to the band's width instead of truncating, and carries a `⇄ N more` button that walks the other active workflows; `/wf-active [slug]` does the same from the prompt. The pinned status line no longer repeats the strip: it reads `next /wf verify alpha-flow auth · $0.42 stage · hub 9.157.0`, the three things the strip's identity row does not show, so it stays useful while the plugin panel is hidden. `scripts/mod-fixture.mjs <dir>` writes a throwaway repository (two workflows, a roster, a cost ledger, a review ledger pair, a driver journal, a ship-plan audit) for live tests away from real projects.
- **The picker and the strip after the second live test** (MOD-FEATURES.md §5). Rows carry digits only: a page holds nine rows, and the letter hotkeys are gone. In the filter field one digit then Enter picks that row of the page on screen and `0` then Enter turns the page; a bare digit no longer narrows the rows to nothing. A `← back` button returns to the step before. The rotate ring walks every workflow, active ones first and closed ones after, so a rotate can always come back round. The active workflow is kept in the plugin store per repository, so a `/config` change (which reloads the module) or a new session opens on the workflow last named; a fresh repository opens on the newest active workflow, and on a closed one only when none is active. The strip's dim row holds the cost figures only; the hub stays in the status line and under the logo. Reads of files that may be absent (`03-slice.md`, `cost.jsonl`, the driver journal, the ship-plan audit, an index's mtime) check existence first, so the engine's error log no longer fills with ENOENT lines. The fixture now carries full-schema artifacts (a confirmed `stack:` block, a shape with `augmentations-needed` and NFRs, one file per slice, plan/implement/verify/review for `auth`), so `/wf plan alpha-flow ui` and `/wf implement` pass their Step 0 gates; `--dead` ages the driver journal past the 20-minute floor.

## [9.157.0] - 2026-09-16

### Added

- **Eight session aids around the `/wf` picker, and a dashboard pane** (WF-MOD-UX-PLAN.md W1–W7, all in the mod `hooks/mod/register.ts` with the pure helpers in `hooks/mod/active.ts` and the views in `hooks/mod/strip.tsx`). A strip above the prompt, under the picker when it is up, shows the active workflow's stage, selected slice with the roster's complete count, and next invocation; the same text, shortened, is the plugin's pinned status line, and `wf:<stage>` joins the footer's mode labels. A dim cost row under it shows the last `/wf` turn in dollars (from `$.session.usage`) and the workflow's `cost.jsonl` in tokens. The active workflow is the last one a `/wf` run or a `/wf` prompt named, else the one whose `00-index.md` changed last; a `tool.call` hook on Write, Edit, and NotebookEdit refreshes it after every write under `.ai/workflows`. After a turn that wrote an artifact, the workflow's next invocation becomes the prompt box's dim suggestion (`$.prompt.suggest`; Tab takes it, Enter runs it), and the engine's own suggestion yields to it while a workflow is active. A `/wf <key> <slug> [slice]` turn that ends with an answer and neither wrote nor touched the stage's artifact toasts `wf: <key> ended without <file>`. During an intake or shape turn each AskUserQuestion dialog's question ends with `(question N, floor 20)`. From a `/wf auto` or `/wf yolo` turn on, the status line reads `.driver-journal.jsonl` every five seconds and shows the run, stage, agent, elapsed minutes, and last beat; the driver runs in the background past its own turn, so the watch outlives the turn, and at `presumed dead since <time>` (silence past the run's own longest gap, 20-minute floor) it toasts once and stops. A `turn.start` whose text is the expanded skill takes its command from the dispatcher run of the previous ten seconds. While a `/wf` turn runs the spinner names the stage (`Implementing auth…`). At session start one dim line under the logo reports the hub (`sdlc hub <version> · <n> repos · <m> renders stale · /wf-doctor`), polled once a minute with one toast per state change. `/wf-dashboard` opens a pane with every workflow, its roster marks, the open findings of each review ledger (the sweep-level sibling YAML, else the markdown's unchecked rows), the ship-plan audit's open BLOCKER and HIGH findings as its triage gate counts them, and the hub; its `status` button fills `/wf status <slug>` and its `pick` button opens the picker at the slice step. Every aid has a boolean switch in the manifest's `userConfig` (`strip`, `suggestNext`, `stageCheck`, `questionProgress`, `driverStatus`, `spinnerVerb`, `cost`, `hubNotice`), shown in `/config` and read at `config.set`. Thirteen kit tests and fourteen harness tests. Unverified live: the `userConfig` rows in `/config` and the pane's draw; probes P1–P6 of the picker plan are still open.

## [9.156.2] - 2026-09-16

### Changed

- **The `/wf` picker is one list again, with wheel paging, ring-wrap paging, a filter field, and no pages on a tall band.** The terminal `Select` is a dropdown (one row and a `▾`, open only under a click), so 9.156.1 showed a closed dropdown beside nine digits. The rows are plain `Button`s again, one per option with the full label, and the `Select` is gone. The band shows every row it has room for, up to 35: digits `1`–`9` on the first nine (a digit presses from the empty prompt), letters `a`–`z` after (a letter presses while the band holds the keyboard); the 22 keys draw whole on a 24-row band, and a fullscreen bottom slot of 12 rows shows ten. When rows remain, a `ui.scroll` hook turns the page on a wheel tick over the band (no focus needed; the engine's window never moves) and on PageUp / PageDown while the band holds the keyboard; `0: more` still turns it forward. A `ui.focus` hook turns the page when the ring leaves the last row forward or the first row backward, and lands the ring on the new page's first or last row (through the chain, and once more after the dispatch when the new tree was not yet drawn). A filter `Input` in the title row takes the ring when the band takes the keyboard: typing narrows the rows to those holding every word, case-insensitively, and Enter picks the first row left. Plan and probes: `docs/internal/WF-PICKER-UX-PLAN.md`. Kit tests cover the tall band, the wheel, and the ring wrap; the harness covers `hotkeyOf` and `filterOptions`. The kit cannot type into an `Input`, so the field's wiring is covered by the live probe P5 only.

## [9.156.1] - 2026-09-16

### Fixed

- **The `/wf` picker takes the arrow keys again.** 9.156.0 drew every row as a `Button`, and the band's focus ring did not move between Buttons on the arrows, so `ctrl+x tab` followed by an arrow did nothing. The list is a `Select` again (a click on it or `ctrl+x tab` gives it the keyboard; arrows move, Enter picks) and the digits stand in a column beside it, one plain `Button` with an empty label per row, so a digit in the empty prompt still picks the row it sits on. The `0: more` key moved into the title row, so the band's chrome is two rows and a page holds up to nine rows under `maxRows`.

## [9.156.0] - 2026-09-16

### Changed

- **The `/wf` picker's rows answer to digits; no click is needed before the first key.** The band above the prompt cannot take the keyboard on its own, so the first arrow key went to the prompt's history until you clicked the list or pressed `ctrl+x tab`. The list is now one plain `Button` per row with the row's digit as its hotkey: a digit pressed in the empty prompt picks that row at once. A step longer than nine rows shows nine at a time with a `0: more` row that turns the page (the title says `page i of n`, and a new step starts on page one); the page shrinks with the band's `maxRows` so the whole tree always fits, because a band that scrolls arms no hotkey. Arrow keys still move between rows once the band has the keyboard, and the hint line under the list names the chord. The module hooks `ui.press` for its own buttons so a press settles after the workflow tree is read. `pageOf` in `hooks/mod/picker.ts`, `pageSizeOf` in `hooks/mod/views.tsx`; five new kit tests drive the picks through `$.ui.press`.

## [9.155.0] - 2026-09-16

### Added

- **A `/wf` picker for Claude Code, as a mod (function hooks).** `hooks/hooks.json` now names a hooks module, `hooks/mod/register.ts`, beside the classic hooks. At `session.start` the module registers one command per key, `/wf-intake` through `/wf-observability`, each with the key's description and argument hint, so the native typeahead lists every key when you type `/wf`. At `command.run` of a bare `/wf`, of a `/wf <key>` that still needs a slug, or of any `/wf-<key>`, the module draws a list above the prompt: the keys, then the workflows under `.ai/workflows` (active first with their stage and selected slice, closed ones marked), then the slices of the picked workflow (the `03-slice.md` roster status plus the furthest stage file present: planned, implemented, verified). Arrow keys move, Enter picks, Escape returns to the prompt. The last pick writes the full command into the prompt box with `$.prompt.fill`; you press Enter to run it, or edit it first. A `/wf <key> <slug> ...` typed in full runs as before. The module loads only where function hooks are on (`CLAUDE_CODE_ENABLE_FUNCTION_HOOKS=1`, Claude Code 2.1.269 or later); everywhere else `hooks.json` reads as before, and Codex never reads it. Ported from the `getArgumentCompletions` picker of pi-sdlc, with slices added. The pure state machine and the workflow readers are covered by `tests/unit/wf-picker-mod.test.mjs` (Node 22.6+, type stripping); the hooks module by the kit tests in `hooks/mod/tests/` (`npm run test:mod`, needs the Claude Code CLI). `npm run typecheck:mod` checks the module against the declarations `/plugin-types` writes to `.claude/types/` (gitignored).

### Fixed

- **The test suite no longer reaps the operator's live hub, and the run fails if a test leaves a hub behind.** The cold-start acceptance test in `tests/unit/lib/multi-repo-hub.test.mjs` spawns the real renderer under a sandbox home that had no `hub-config.json`; the renderer's bootstrap runs `ensureHubLifecycle`, which read a default config naming the operator's port (48173), judged the live hub untracked, reaped it, and spawned a sandbox hub in its place. The test also returned as soon as `.last-render` landed, while the renderer was still in its bootstrap tail, so that tail found a closed hub and a dead pid record and recovered a detached hub that outlived the suite. Now every sandbox home in that file carries a hub-config on a private port picked once per file; the cold-start test points the config and the pid record at its own in-process hub and tracks the render processes so it waits for them to exit before teardown (the supervisor then adopts, and the test asserts the pid record is untouched); a file-level `test.after` stops anything left on the private port. `tests/unit/lib/hub-upgrade.test.mjs` cleanup now also stops the pid that health reports and waits for the port to go quiet: `stopHub` trusts the sandbox pid record, which on Windows names the wscript launcher until the hub rebinds it, so a rolled-back hub could outlive the test and fail every later run on port 41987. New `tests/helpers/hub-processes.mjs`; `tests/run-all.mjs` records the owner of the operator's hub port (from the real `~/.sdlc/hub-config.json`, else 48173) and the set of `hub-serve.mjs` processes before the suite, and `tests/unit/state-dir-guard.test.mjs` fails the run when the port owner changed or a hub-serve process started during the run is still alive (netstat on Windows, lsof/ps elsewhere; skips when a listing is unavailable).
- **A same-buildId version bump no longer puts the hub in a reap loop.** The runtime store keys a build on `buildId`, which hashes the payload and not the version. A release that changes no payload file (9.154.1 after 9.154.0) reused the existing store directory, whose `runtime-manifest.json` still named the old `runtimeVersion`. The hub reads its own version from that stored manifest, so every hub started from the store reported the old version, and the supervisor on the new plugin reaped it at every session start (271 restarts on 2026-09-11/12; `npm run doctor` showed `hub … behind`). `materializeRuntime` now calls `refreshStoredManifest` when it reuses a verified store directory: when the bundled `runtimeVersion` is newer than the stored one and the `buildId` matches, it rewrites the stored manifest atomically; an older host never writes its version back. `compareVersions` moved to `lib/runtime-manifest.mjs` (re-exported from `lib/hub-lifecycle.mjs`) so the store can use it without a circular import. Two unit tests in `tests/unit/lib/runtime-store.test.mjs`. Machine repair for a store already in this state: copy the installed plugin's `runtime-manifest.json` over `~/.sdlc/runtime/<buildId>/runtime-manifest.json`; the next session start reaps once more and then adopts.

## [9.154.1] - 2026-09-10

### Fixed

- **`/wf yolo` launches from a staged copy of the driver.** The Workflow tool accepts a `scriptPath` only inside the working directory, so the plugin-cache path that `yolo.md` Step 0 prescribed was refused (`scriptPath must be a script path this tool returned, or a file you can already read`). New `scripts/stage-yolo-driver.mjs <projectRoot>` copies `skills/wf/workflows/yolo.js` to `<projectRoot>/.scratch/wf/yolo.js` at every launch and resume, writes a self-ignoring `.scratch/.gitignore` when absent, records provenance in `yolo.js.source.json`, prints one JSON line with the path, and prints a `CAUTION` before overwriting a hot-patched copy. `yolo.md` Step 0.4 runs it; Step 1 passes the staged path; the resume and hot-patch sections point at the staged copy. Unit test `tests/unit/stage-yolo-driver.test.mjs`. Found in a Crumb run on 2026-09-09, where the session copied the script by hand.

## [9.154.0] - 2026-09-08

### Added

- **Ship-plan audit triage gate.** `post-write-verify` blocks a write of `.ai/ship-plan-audit.md` that leaves an open BLOCKER/HIGH finding without a triage decision (`hooks.shipPlanAuditTriageGate`, default on). `triage-status: complete` needs `triage: accept` on every such finding; `triage-status: awaiting-user` passes only while `awaiting-since` equals `last-run`, so the ask-and-wait escape lasts one run. The ledger is kind-keyed and never reaches the schema validator; `isManagedArtifactPath` includes it so the Codex Stop re-check runs the same gate. Documented in `configuration.html` and `hooks.html`.
- **`/wf` Step 0 is an explicit dispatch check.** The first visible output of every invocation is a one-line `wf dispatch:` proof, the unknown-key STOP, or (for `yolo` under Codex or pi) the host redirect. An unknown first token is never a slug and never an intake mode; the retired-surface hints remain hints.
- **Eval case `unknown-key`** asserts the STOP text and a clean workspace. The harness ignores `.ai/.gitignore` and `.ai/_view/`, which the plugin's own hooks create in any opened repository, in `no-changes` and `changes-only-under`.

### Changed

- **One hook process per tool event (W11.6).** `hooks/hooks.json` wires `dist/pre-tool-use-all.mjs` for `Write|Edit|MultiEdit|Bash` and `dist/post-tool-use-all.mjs` for `Write|Edit|MultiEdit|NotebookEdit`. The PreToolUse process runs `pre-write-validate`, then `leak-guard-write` on a file write, or `leak-guard-bash` on a shell command, and stops at the first block. The PostToolUse process runs `post-write-auto-stage`, then `post-write-verify`, then `post-write-render`; a verify block still exits 2 after the render request is queued. Each check exports `run(input)` (`lib/hook-runner.mjs`: `runStandalone`, `runFolded`, `blockToolCall`); the single-purpose scripts keep a guarded entry for one release. systemMessages from one process are flushed as one JSON line. The Codex adapters call the two folded bundles instead of two-plus-N spawns; `hooks/codex.hooks.json` is unchanged, so no re-trust is needed. `post-write-auto-stage` stages every touched path (`file_path` and `edits[].file_path`).
- **Narrower exposure defaults (W11.8).** Without the write token, `/__sdlc/health` and `/__sdlc/registry` return repository basenames and no `viewDir`; the token (`x-sdlc-token`, from `hub.pid`) unlocks full paths, so the tray and the supervisors see what they saw before. New key `codeBrowser.acknowledgedTailnet` (default `false`): while `tailscale.enabled` is `true` and the key is not, the supervisors spawn the daemons with the code browser disabled (`effectiveCodeBrowserConfig`), every `__code` request answers 404 with a one-line reason, and health carries `codeBrowser: { enabled, reason }`. `bin/tray/SHA256SUMS` is committed; `scripts/tray.mjs` verifies the vendored helper against it (`verifyTrayHelper` in `lib/tray-autostart.mjs`) before copying it to `~/.sdlc/bin` and refuses on a mismatch with the reason in the tray log. `bin/tray/README.md` records the helpers' provenance.
- **Bounded start-up catch-up and a 5 s Codex wait (W11.10).** On hub start a view renders only when it fails the version gate (the heal pass now runs at start, ahead of the first 10 s tick) or carries queued work; every other view is skipped, and one `catch-up:` line in `hub.log` reports the counts. The Codex SessionStart hub-confirm wait is 5 s (was 20 s); when the wait expires the hook returns `started-unconfirmed`, prints one line on stderr, records no activation, and exits 0. `SDLC_HUB_CONFIRM_TIMEOUT_MS` overrides the wait.
- **One asset bundle, served by the hub; the prune log rotates (W11.11).** The hub serves `assets/` at `/__sdlc/assets/<buildId>/<name>` (immutable caching; the segment is a cache key only; basenames only). The renderer references that route on every page (`hubAssetBase` in `renderers/_paths.mjs`, or `--asset-base`) and copies nothing into `.ai/_view/_assets/`; a `--clean` render drops a copy left by an earlier release. The change is in the renderer tree, so the render version gate re-renders every view on the next hub start. A page opened from the file system has no stylesheet from this release on. The deprecated per-repo daemon serves the same route for this release. `registry.prune.log` rotates at 1 MB with two generations, like `hub.log`.
- **Renderer snapshots and shared helpers (view review 2026-09-08).** The eight lifecycle renderers with the most traffic (intake, shape, plan, verify, review, handoff, ship, dashboard) have golden-file cases in `tests/unit/snapshots/_fixtures.mjs`; the dashboard reads its clock from `ctx.now` when a caller passes one, so its page is byte-stable under test and unchanged live. `escapeHtml` (`_validator`), `humanRelative` (`_cards`, now with an injectable clock), `normalizeVerdict` and `countBySeverity` (`_icons`) each have one body; the private copies in `_history`, `_icons`, `_link-graph`, `dashboard`, `index`, `hub-dashboard`, `design-audit`, `design-critique`, and `review-dimension` are gone. The shared `escapeHtml` renders a missing value as an empty string, as the private copies did, instead of the text `undefined`. Rendered output is unchanged: every existing golden still matches.

### Deprecated

- **The dead render and serve paths (W11.9, step 1 of 2).** `view.renderDispatch: "inline"` (`.ai/sdlc-config.json`), `perRepoServe: true`, and `liveReload: false` (`hub-config.json`) are deprecated in 9.154.0 and are removed in the next release; the keys still work in this release. A session that sets one logs one `deprecated-config` line in `~/.sdlc/lifecycle.log` (`lib/deprecations.mjs`, called by `hub-ensure --session-start`, which only the SessionStart spawn passes on every host). The next release deletes `lib/serve-lifecycle.mjs`, `scripts/render-sunflower-serve.mjs`, the three keys, their tests, and the docs rows.

### Fixed

- **Release procedure (review 2026-09-08).** `.npmrc` sets `message=release(sdlc-workflow): v%s`, so `npm version` writes the subject the release guard watches; `RELEASE_SUBJECT` also accepts a bare `vX.Y.Z` subject. `RELEASE-DISCIPLINE.md` now runs the gates before the bump, commits the CHANGELOG heading before `npm version` (which refuses a dirty tree), reinstalls the hosts before `verify:release`, and names `--skip-installed` for the check right after the push. Before this the documented sequence could not end green: the bump commit had a subject the guard ignored, step 5 repeated a commit step 1 had made, and step 7 failed until the hosts were reinstalled.
- **`doctor` verdicts and rows (review 2026-09-08).** A host that is not installed is `absent` and not a gap, so a one-host machine reads OK; a Codex cache at the shipped version with no `enabled = true` line is `disabled`. The report and table gain the code browser's effective state (from `/__sdlc/health`; `codeBrowser.acknowledgedTailnet` switches the browser off on a tailnet-exposed hub, and nothing else said so) and the deprecated `hub-config.json` keys in use (the W11.9 warning reached only `lifecycle.log` and hub-ensure's stderr). The dead `resolvePluginRootFrom` is gone.
- **A hub left on the previous port is reaped (review 2026-09-08).** When `hub.pid` names a live hub on a port other than the configured one (the 4173 → 48173 migration, or an operator edit), `ensureHubLifecycle` stops that hub, logs a `reap` line with reason `port change <old> → <new>`, and only then starts on the configured port. Before this the recover path dropped the record and the old hub lived on as an orphan. `readHubConfig({ create: false })` returns the migrated port without rewriting the file; the supervisor's read rewrites it.
- **Second review 2026-09-08.** The Codex session-start gate threw on every layout where `.git` sits above the workflow store (`insideGitCheckout` used `dirname` without importing it) and the adapter's `exit(0)` hid the throw; fixed, with a nested-layout test that asserts silence. A hub now removes `hub.pid` on shutdown only when the record is its own, so a reaped hub's late `server.close` cannot delete the next hub's record. The test suite's temp `SDLC_HOME` carries a `hub-config.json` with a private port, and the end-to-end runner gets its own state dir, so neither can touch the operator's hub or `~/.sdlc`. `SDLC_DISABLE_ENSURE_HUB` and `SDLC_DISABLE_HUB_ENSURE` are one switch, honoured under both spellings on both hosts and documented. `RELEASE-DISCIPLINE.md` names `npm version --force` for a tree another session left dirty instead of stashing that session's work.
- **Smaller corrections (review 2026-09-08).** The Codex PostToolUse adapter bounds the bundle at 12 s, under the host's 15 s hook timeout, so a slow bundle reports instead of being killed. `appendCostRow` appends one line per row (the read-modify-write-rename let two sessions on one slug drop a row). The hub's `catch-up:` line counts a view that is both stale and queued once. `render-sunflower.mjs` drops an unused import. The tray section of the-machinery.html names the doctor item.
- All six Codex skills now set `policy.allow_implicit_invocation: false`: users must explicitly select `wf`, `consult`, `diataxis`, `study-sources`, `imagery`, or `uiproto`. Updated both skill-policy tests and the host contract. Current official documentation confirms explicit invocation remains available, superseding the earlier visibility workaround. Workflow steps and event-hook wiring are unchanged.
- `_gate-question.md`: Codex exposes `request_user_input_async` in default mode and `request_user_input` in plan mode; use the one the session lists.
- **SessionStart is conditional (W11.3).** `session-start-orient` enqueues a bootstrap render and spawns hub-ensure only when the project root has `.ai/workflows`, sits inside a git checkout, and the payload `source` is not `compact`; hub-ensure spawns on `startup` and `resume` only. The Codex `session-start` returns on `compact` and (review 2026-09-08) on a root with no `.ai/workflows` or outside a git checkout, before the hub confirm; `hub-ensure --bootstrap` skips the queue record for a root with no `.ai/workflows`. `lib/registry.mjs` `validateEntry` refuses roots under the OS temp dir, a Claude scratchpad, or `.claude/worktrees` (`ephemeralRootReason`; the test suite sets `SDLC_ALLOW_TEMP_ROOTS=1` in `tests/run-all.mjs`). The operator machine on 2026-09-07 holds eight `.ai/_view` directories in roots with no workflow store, with eight pending queue records between them: `Documents/dev` (2 records), `dev/agent-skills`, `dev/HomeLab-PDU-V1`, `dev/pi-unified`, `dev/cyberdeck`, `dev/Learn Electronics` (4 records), `dev/VIC3` (2 records), `Documents/rollover`. Deleting them is the operator's step (`rm -rf <root>/.ai/_view` for each); neither host's hook recreates them.
- **Runtime store GC on every start (W11.5).** After every confirmed hub start and every adopt, `ensureHubLifecycle` calls `gcRuntimes` and removes the materialized builds nothing protects. Protected: the active build, the build it replaced (`active-runtime.json` now records `previousBuildId`), the bundled build, the live hub's build, and every build on a protected `runtimeVersion` (the existing never-remove rule). A removal writes one `gc` line to `~/.sdlc/lifecycle.log`. The same-version rule means a developer machine whose builds all carry one `runtimeVersion` keeps them all.
- **The test suite is hermetic (W11.7).** `tests/run-all.mjs` sets `SDLC_HOME` to a fresh temp directory for the whole run when it is unset, fingerprints the real `~/.sdlc` first (registry roots and shards, prune-log size, `hub.pid`, runtime builds, active build), and runs `tests/unit/state-dir-guard.test.mjs` after every other file; a changed fingerprint fails the run. Before this, tests registered temp repositories in the operator's registry and appended prune lines to `registry.prune.log`.

## [9.153.5] - 2026-09-04

### Fixed

- **Three pi cells assumed pi-code's own sub-agent extension.** The reference pi setup is the `pi-unified` meta-package, which excludes that extension and lets `@tintinweb/pi-subagents` own the `Agent` tool. `_subagents.md`'s pi dispatch cell no longer names a `subagent` tool that does not exist there; children run in the background by default and each wave is collected with `get_subagent_result`. The wave-ceiling cell records the host's own cap of 10 with queuing; the depth cell records the one permitted nesting level. `_host-invocation.md` names the reference setup and a fourth pi difference: `SubagentStart` and `SubagentStop` never fire, because pi-code bridges them through the excluded extension's event channel (`pi-code:subagent`), so a child starts with nothing but its prompt — the absolute-path and everything-up-front rules in `_subagents.md` already cover that. The host-surfaces table and `hosts.html` gain a "Sub-agent context injection" row for all three hosts.

### Checked

- pi-code's hook layer resolves tool names through a table keyed by both the Claude and the pi spelling and falls back to the name as given, so pi-subagents' literal `Agent` tool reaches a `PreToolUse` matcher written as `Agent`; its input passes through untranslated, because pi-code translates input shapes only for the six file and shell tools.

## [9.153.4] - 2026-09-04

### Added

- **pi as a third host, in the contract files only.** pi (pi.dev) runs the plugin through the `pi-code` extension, which loads it from the Claude Code plugin cache, runs `hooks/hooks.json` with the Claude Code payload and environment, and presents Claude Code's tool vocabulary. The five host-contract files gain a pi row each: `_host-invocation.md` (invocation `/skill:<skill> …`, `<skill-dir>` = `${CLAUDE_PLUGIN_ROOT}/skills/<skill>` as substituted by pi-code, a "pi runs through pi-code" section naming the three differences — no `PermissionRequest`, a 60-second fail-closed `PreToolUse` timeout, hub provenance recorded as `claude` — and a pi column in the host-surfaces table), `_gate-question.md` (`AskUserQuestion`, every interactive session; the tool disables itself in print mode), `_subagents.md` (`Agent` with `Explore`, the Claude Code tier aliases, `isolation: worktree`, `pi -p` posture), `_timestamp.md` (the built-in `bash` tool takes the POSIX form), and `yolo.md` (unavailable under pi; a third-party `SubagentWorkflow` tool is not a supported route until a live run proves it). `SKILL.md`'s Hosts paragraph and availability line name three hosts; `hosts.html` gains the pi column. No runtime code changes: under pi-code the hooks are Claude Code hooks.
- The `host-names` neutrality family catches `pi` and `pi-code` outside the contract files, and its line exclusions accept "every host" and "Codex and/or pi" availability phrasings.

### Not verified

- Every pi row is derived from pi-code 1.0.64's documentation and source. No live pi session has run the plugin yet. The first live run needs the same smoke test as the Codex cutover: one session with `SDLC_HOOK_DEBUG=1`, a managed-artifact write, and a check that the hub adopted the session and queued the render.

## [9.153.3] - 2026-09-04

### Fixed

- **Eleven references to a `deep-research` skill that never shipped.** `deep-research` was a Claude Code built-in workflow; the plugin's prose delegated code explanation and web research to it from the v9.98.0 `wf-meta` dissolve onward, and the README described its fan-out, its synthesis sections, and a `.ai/research/` artifact that nothing in the plugin writes or renders. Under Codex the name resolved to nothing; under Claude Code it resolved to a host feature the plugin does not own. The dispatcher's retired-key message (`how`), `recap.md`, `intake/discover.md` (frontmatter, contract table, discipline, question 1, the `fails` route, the NOT list), `intake/rca.md`, `intake/investigate.md`, and the README's routing table, how-to sections, tips, entry-point table, tree, and artifact table now say the same thing: code questions and web research are a plain research conversation outside `/wf`, and an upstream-dependency question goes to the `study-sources` skill first. The `.ai/research/` tree entry and artifact row are gone.
- The `claude-tools` neutrality family catches `deep-research`, and the `invocation-sigil` family no longer lists it as a skill the `$` sigil could address. The fixture test fires the new spelling.

## [9.153.2] - 2026-09-04

The second fresh-eyes pass, this time over the whole single-source implementation rather than one diff: six reviewers walked the Codex install path end to end, deep-read the remaining stage prose under both hosts, traced every process spawn for the host signal, audited what the suite proves, and re-checked the v9.153.1 diff and its documents. One runtime behavior changes (hub adoption); everything else is prose, documents, gates, and tests. `hooks/`, `lib/`, and `scripts/` changed, so `dist/` is rebuilt in the same commit.

### Changed

- **A session adopts a hub on a NEWER runtime version and reaps only an OLDER one.** `lib/hub-lifecycle.mjs` reaped on any `runtimeVersion` mismatch, in either direction. With two hosts installed at two versions (this machine: Claude Code 9.144.0, Codex 9.152.1), every session start reaped the other host's hub and respawned its own: the buildId flipped, all registered repos went stale and re-rendered through alternating template generations, live-reload clients dropped, in-flight render children kept writing into the new hub's view directories, and nothing garbage-collected the runtime store (28 builds, 124 MB). `decideHubAction` now returns `adopt` for a tracked, protocol-compatible hub whose runtime is newer, with the reason in the adoption log line; an untracked newer hub is still reaped to recover the write token. Two new tests pin both branches. The explicit `hub:upgrade` path is unchanged.
- **Codex SessionStart queues the whole-repo render refresh.** The Claude Code SessionStart hook enqueues a `bootstrap` freshness pass on every session; the Codex adapter only confirmed the hub, so artifacts changed outside the write hooks (pull, checkout, hand edits) were not re-rendered until the next managed write. `scripts/hub-ensure.mjs` gains `--bootstrap`, which enqueues the pass before the hub comes up; the adapter passes it. The adapter still imports no `lib/`.
- **Codex SessionStart seeds memory first and honors the dispatch sentinel** (carried from v9.153.1's change; the order is now also described in `hooks.html`).
- `scripts/hub-serve.mjs` stamps its own bootstrap rows `enqueuedBy.host: hub` instead of the starter host, so the render queue's provenance field means what the field check in the cutover runbook says it means.
- `hooks/permission-request.mjs` honors `SDLC_HOME` for the machine runtime store, like `lib/registry.mjs`.

### Fixed

- **Child prompts carried citing-file-relative paths a child cannot resolve.** The merge replaced `${CLAUDE_PLUGIN_ROOT}/…` with paths relative to the citing file everywhere. That is right for the coordinator and wrong inside a prompt handed to a fresh-context child. The review-dimension prompt in `review/_stage.md` (`review/{command-name}.md`, `_findings-ledger.md` "sibling of review/", `_timestamp.md`, `_fragment-authoring.md`), the audit lens prompt in `intake/audit.md`, the adapter-registry line in `verify.md`, and the Step F clause in `plan.md` now spell `<skill-dir>/reference/…`, and `_subagents.md` states the rule: paths in a child prompt are absolute, resolved per `_host-invocation.md` before dispatch.
- **Write-isolation merge steps were not executable under Codex** (`verify.md`, `review/_stage.md`): "read the changed files from its isolated result … merge the isolated changes" assumes a worktree; under a partition host the edit is already in the tree. Both hosts are now spelled out, and the Claude Code reader gets back the `git checkout <branch> -- <files>` command the merge had dropped.
- `verify.md` called verify's children "read-only"; they build, boot, and drive. They are "non-editing".
- **The intent-fidelity always-on gate keyed on `workflow-type: default`**, a value the schema does not define and intake never writes (`review/_stage.md` ×2, `review/intent-fidelity.md`). It reads `workflow-type: feature`, or unset.
- One more effort-tier drift from the merge: `ship-plan/audit.md`'s three cheap lenses were `medium` (sonnet) where the pre-merge pin was haiku; now `low`. `_subagents.md`'s tier rule now matches the repaired sites: rubric-driven review dimensions are `low`; the judgment-heavy three are `medium`.
- `design/shape.md`: the v9.153.1 rewrite left "Managed-artifact enforcement (…) hook reminds you"; it reads "blocks the `.md` write if you forget", which is what the hook does for a design contract.
- `_host-invocation.md`'s enforcement row described the sibling-`.yaml` gate as a Claude Code pre-write hook; it is the post-write verifier. The row is accurate for both hosts now, and two rows are added: the leak guards (Claude Code only; nothing scans under Codex) and the session-start render refresh.
- `augment/profile.md`'s v9.153.1 timestamp sentence asked for a "compact form, no separators" that matches neither the run-id format beside it nor any `_timestamp.md` row; it now says how to derive `YYYYMMDD-HHMMSS` from the ISO-8601 read.
- `imagery/SKILL.md` said the built-in `image_gen` is "always available"; it exists only where the host offers it. `design/contract.md`, `imagery/SKILL.md`, and `uiproto/SKILL.md` wrote `imagery …` / `uiproto …` without the invocation sigil that lets a Codex reader substitute `$`; the contract's skip condition ("the harness lacks native image generation") skipped scripted providers that may be present.
- `skills/wf/SKILL.md`'s description was 1069 characters; both hosts truncate at 1024, so Codex's model never saw its last sentence. The "Hosts" paragraph now also short-circuits `yolo` under Codex without loading the Claude-only reference.
- `imagery` and `uiproto` descriptions said "not user-invocable", which is false under Codex (a Claude Code frontmatter field Codex ignores); they say "invoke it through `/wf design`".
- `.codex-plugin/plugin.json` `homepage` and `websiteURL` pointed at a `main` branch; the repository's default branch is `master`.
- Leftovers from v9.153.1: the seventh `/review sweep` row in the README, `README.md`'s "via `AskUserQuestion`" and "31 review domains", `SINGLE-SOURCE-PLAN.md`'s W7 step still in add-then-remove order, `CE-COMPARISON-AND-ADOPTION.md` "four contract files", `HOST-NEUTRALITY.md` "nine families", `hooks.html`'s SessionStart order, `verify.md`'s tautological heading, `docs.md`'s mixed tracker vocabulary, `narrative-fragments.md`'s "exit 2", the archived dynamic-workflows note, `intake/default.md`'s `/wf-<other>`, `verify.md`'s `/wf study-sources`, two 55-to-75-word sentences split per the STE rule, and the last two-tree comments in six test headers.
- `reference/shared-hub.md` said a version mismatch "triggers a controlled handoff" (it was kill-and-respawn) and that the hub "requires explicit opt-in" (it starts on the first session unless `view.ensureHub` is false).

### Gates and tests

- New `tests/unit/single-source-contract.test.mjs` (10 tests): the Codex adapters import only `./_adapter.mjs` and node builtins (they run from source on an install with no `node_modules`; a stray `../lib` import would pass every existing test and crash in the field); every bundle an adapter spawns is a build entrypoint that exists in `dist/`; every neutrality family fires on a fixture (a regex that matches nothing passed the clean-tree gate silently); `checkVersions` flags a drifted carrier; `SDLC_HUB_STARTED_BY` derives from `SDLC_HOST` as observed behavior, not source text; `hub-ensure --bootstrap` enqueues with the host signal; `codex.hooks.json` wires all seven events and its Windows commands resolve; the six `openai.yaml` files parse and every SKILL.md name is its directory and its description fits 1024 characters; `_subagents.md` pins the tier mapping; the doc-site gate passes under `npm test`.
- `host-signal.test.mjs` walks every source file under `hooks/`, `lib/`, `scripts/` for path-based host inference instead of a fixed list. `gates.test.mjs` pins the ten-family roster and, under CI, requires the merge-base comparison to have run.
- `verify-deployment` distinguishes an installed legacy plugin (run `remove`) from leftover `hooks.state` trust tables (delete by hand) and warns about the orphaned legacy plugin-data directory.
- CI: the `push` path filter includes the workflow file itself.

### Docs

- `SINGLE-SOURCE-CUTOVER.md`: the Claude Code update step gains the CLI commands and the restart note; the `remove` and `marketplace add` claims are labeled as help-text-derived until observed; the rollback names a tag or full SHA; the preflight notes the local-path snapshot size and the scratch-repo registration; the orphaned plugin-data directory is named; the field checks record the new adoption rule.
- `hosts.html` and `hooks.html` name the two Claude Code leak guards that have no Codex counterpart and the session-start refresh both hosts now queue.

## [9.153.1] - 2026-09-04

The fresh-eyes pass over the single-source merge. Four reviewers read the runtime code, the gates, the merged prose, and every document against the shipped tree; this release repairs what they confirmed. No schema or artifact surface changes. `hooks/` and `lib/` changed, so `dist/` is rebuilt in the same commit.

### Fixed

- **The unit suite was red on every clone that had carried the Codex tree.** `tests/unit/single-source.test.mjs` asserted that `plugins/sdlc-workflow-codex/` does not exist; `git rm` leaves the empty skeleton behind wherever gitignored logs sat under it. The test now asserts on tracked content (manifest, package, skill, hooks, runtime manifest), so the leftover directory is clutter, not a failure. The cutover runbook tells the operator to delete it.
- **The merge changed sub-agent effort on Claude Code.** Two files had mapped the old `haiku` pin to `medium` and `sonnet` to `high` (`intake/audit.md` refuters, `observability/audit.md` lenses) while every other file mapped them to `low` and `medium`; under `_subagents.md`'s Claude mapping the former haiku children were running on sonnet. One mapping everywhere now: haiku → low, sonnet → medium. `review.md`'s ad-hoc sweep runs its three heavy dimensions at `medium`, the same tier the stage uses.
- **Three local-time timestamps the gate could not see.** `augment/profile.md`, `intake/ideate.md`, and `intake/update-deps.md` told the reader to run a bare `date +"…"`, which errors under PowerShell and stamps local time elsewhere. They cite `_timestamp.md` now, and the `timestamp-mandate` family matches any shell clock read (`date +`, `date -u +`, `$(date`, `Get-Date`).
- **Claude Code hook names in stage prose.** Seven sites in `plan.md`, `ship.md`, `verify.md`, `review/_stage.md`, `design/contract.md`, `design/shape.md`, and `reference/fragment-author-contract.md` said "the `post-write-verify` hook BLOCKS (exit 2)". Codex wires different scripts and blocks at Stop. They say "managed-artifact enforcement" and cite `_host-invocation.md`, as `task.md` already did; a new `claude-hook-names` family keeps them out. `_host-invocation.md`'s Codex row now names the pre-write deny as well.
- **`Explore` is a Claude Code agent type.** 44 lines in 15 non-contract files named it; the neutral name is "research sub-agent" / "research pass", and the `claude-tools` family now catches the old spelling. `_subagents.md` still maps the Claude type in its host table.
- **Codex SessionStart ran the memory seed AFTER a hub confirm that can wait 20 seconds**, inside a 30-second hook budget; on a contended cold start the host could kill the seed mid-write of `AGENTS.md`. `hooks/session-start.mjs` seeds first. It also honors `SDLC_DISPATCH_ACTIVE` like the Claude Code orient hook, so a dispatched read-only child never adopts a hub or records activation.
- **Rejected phrasings and dangling steps left by the merge.** `_question-craft.md` told a Claude reader to render structured options as a numbered list (deleted; and the requirement count reads seven). `_steering.md` named only `CLAUDE.md` (now `AGENTS.md`/`CLAUDE.md`). `ship.md` and `docs.md` said "mark the task in_progress/completed" with no task list in scope. `_gate-question.md` listed the auto driver's branch posture as a gate; `auto.md` switches without asking. `status.md`'s quick action offers `yolo` "where the host offers it".
- **Eight pre-existing broken relative links** in `design/audit.md`, `design/contract.md`, `design/critique.md`, `design/shape.md`, and `intake/rca.md` (`_fragment-authoring.md`, `fragment-author-contract.md`, `fragments-gallery.html`).
- **Counts.** The review `all` aggregate is 35 dimensions (`_subagents.md` said 33; `commands.html` said 34). The contract-file count reads five everywhere (`yolo.md` is the fifth); the READMEs and `hosts.html` said four.
- **Stale user-facing README.** `/review sweep …` and a link to a `skills/review` directory that does not exist; now `/wf review sweep …` and `skills/wf/reference/review.md`.
- **`skills/imagery/scripts/gen-text-fallback.sh`** emitted `node .claude/skills/imagery/scripts/…` into the artifact; it emits the script's own directory.

### Gates

- `verify-release-versions` reads two more carriers: `package-lock.json`'s root version (it had sat at 9.52.0 since v9.52.0 — `npm ci` tolerates the skew, so nothing noticed) and the `docs/site/nav.html` brand line.
- `verify-deployment` looks for the installed snapshot only under `agent-skills-marketplace/sdlc-workflow` and picks the highest semver; it had walked every marketplace and taken the last directory in lexical order, so a legacy `local-marketplace` snapshot counted as the install and `9.9.0` beat `9.10.0`. Its FAIL texts order the cutover remove-before-add.
- `tests/unit/gates.test.mjs` compares the gate's exported `CONTRACT_FILES` list; the old regex only saw paths under `skills/wf/reference/`, so a sixth contract file added anywhere else passed.
- `tests/unit/hooks/host-signal.test.mjs` proves `runBundled` spawns with `SDLC_HOST=codex` and strips an inherited `SDLC_HUB_STARTED_BY`, against a temp `dist/` entry that echoes its env. The earlier session-start assertion on empty stdout could not see the child env (`runBundled` captures stdout), and its message now says so.
- **CI.** `.github/workflows/sdlc-build-freshness.yml` gains a `gates` job (`npm test`, `verify:versions`, `verify:neutrality`, `verify`, `verify:legibility`) and its path filter covers the whole plugin plus both root catalogs. Before this, no workflow ran the suite or the gates, and a prose-only, manifest-only, or catalog-only PR had no CI at all.

### Docs

- `SINGLE-SOURCE-CUTOVER.md`: remove the old identity BEFORE adding the new one (the previous order opened a both-enabled window the plan forbids); the step that said "keep the old cache" could not be followed because `codex plugin remove` deletes it; `remove` can leave `hooks.state` entries behind, which the doctor reports; a Claude Code step — update the Claude plugin on the same machine to the same version, because a session on either host reaps a shared hub whose runtime version differs, so two hosts on two versions reap each other's hub on every session start; the leftover-directory cleanup; the preflight's scratch-repo registration; the rollback's marketplace re-add. `installation.html`, the 9.153.0 notes, and the doctor's FAIL text carry the same order.
- `RELEASE-DISCIPLINE.md` ordered the deleted `npm run sync:codex`; step 4 is the three gates. `EVIDENCE-SCHEMA-CONTRACT.md`, `FRESH-REPO-REGISTRATION-FIX-PLAN.md`, `CODEX-HOOK-SMOKE-TEST.md`, and `SINGLE-SOURCE-PLAN.md` lose their two-tree sentences; `DYNAMIC-WORKFLOWS-PLAN.md` (never built, assumes the rejected generated build) is archived. `HOST-NEUTRALITY.md` names `skills/wf/workflows/yolo.js` as code outside the prose scan. Stale two-tree comments in `lib/runtime-store.mjs` and `lib/runtime-buildid.mjs` are rewritten. `.plugin-data/` (the adapter's fallback data dir for manual runs) is gitignored.

## [9.153.0] - 2026-09-03

The single-source merge (SINGLE-SOURCE-PLAN.md, W0–W8): `plugins/sdlc-workflow-codex` is gone, and this one tree now serves Claude Code and Codex directly. Each host reads its own manifest and its own hook wiring from the same directory; the skill prose is written once, host-neutral, with every host mechanism confined to five cited contract files. The reconciliation was a merge of two drifted copies of the same document, not a translation: 181 shared skill files, 70 of them already identical, the median differing file 7% of itself. The class of drift this release ends is the one sentence maintained twice in two dialects.

### Added

- `.codex-plugin/plugin.json` beside `.claude-plugin/plugin.json`: the Codex plugin identity is now `sdlc-workflow` (was `sdlc-workflow-codex`). It declares `"skills": "./skills/"` and `"hooks": "./hooks/codex.hooks.json"`; a declared hooks file replaces conventional `hooks/hooks.json` discovery, so Codex never loads the Claude Code wiring (verified against Codex CLI 0.146.0 source and a live sandboxed spike).
- `hooks/codex.hooks.json` plus the seven Codex adapter scripts (`_adapter.mjs`, `session-start.mjs`, `pre-tool-use.mjs`, `post-tool-use.mjs`, `stop-verify.mjs`, `subagent-start.mjs`, `permission-request.mjs`), moved in from the codex tree and repointed from `runtime/dist/` to the plugin root's `dist/`. `hooks/hooks.json` (Claude Code) is untouched.
- Four host-contract files under `skills/wf/reference/`: `_host-invocation.md` (new — invocation spelling, `<skill-dir>`, key availability, the host-surfaces table), `_gate-question.md`, `_subagents.md`, `_timestamp.md` (the last three imported from the codex tree and given their Claude Code rows). `yolo.md` is the named fifth exception: the one Claude Code-only key's own reference.
- `agents/openai.yaml` for all six skills (Codex interface metadata; a missing file does not hide a skill — Codex defaults implicit invocation to allow).
- `reference/shared-hub.md` and `reference/artifact-interop.md`, moved in from the codex tree and neutralized.
- `scripts/verify-host-neutrality.mjs` (`npm run verify:neutrality`): nine scan families over `skills/` and `reference/`; host mechanics fail outside the permanent exception list, which IS the §3.3 budget. Its burndown allowlist (`scripts/host-neutrality-allowlist.json`) is empty at cutover and may only shrink — the gate compares it against the `origin/master` merge base.
- `scripts/verify-release-versions.mjs` (`npm run verify:versions`): both in-tree manifests, `package.json`, `runtime-manifest.json`, `_shell.mjs`, and both repo-root catalogs on one version and one path.
- `scripts/verify-deployment.mjs` (`npm run verify:deployment`), rewritten from the codex tree for the merged identity: trust keys now embed `hooks/codex.hooks.json`; a still-installed `sdlc-workflow-codex` is a FAIL with the exact `remove` command.
- Tests: `tests/unit/hooks/codex-hooks.test.mjs` (migrated), `tests/unit/hooks/host-signal.test.mjs`, `tests/unit/single-source.test.mjs` (structure, catalogs, manifests, the plugin-owned host-filtered roster: 22 keys, `yolo` Claude Code only, 21 under Codex), `tests/unit/gates.test.mjs`, and a rewritten `tests/unit/runtime-parity.test.mjs` (no baseline pin — there is no sync any more).
- Doc site: `reference/hosts.html` (what the hosts share, what each spells differently); `start/installation.html` now carries both install routes and the per-machine cutover; every page that shows a `/wf` invocation carries the uniform host note (`$wf` under Codex); `reference/hooks.html` documents the Codex adapters. `verify-doc-site.mjs` gained two invariants: the host note is mandatory on invocation pages, and no live doc names the deleted tree.
- `docs/internal/HOST-NEUTRALITY.md` (the live prose contract) and `docs/internal/SINGLE-SOURCE-CUTOVER.md` (preflight, per-machine window, rollback — written before the release commit).

### Changed

- **Host identity is an environment signal, never a path.** `hooks/seed-memory.mjs` read `import.meta.url.includes('sdlc-workflow-codex')`, which same-path hosting makes permanently false; it now reads `SDLC_HOST`. The Codex SessionStart adapter spawns `seed-memory` through `runBundled` so the signal is present, and the Codex wiring never invokes `dist/` directly. `SDLC_HUB_STARTED_BY` is DERIVED from `SDLC_HOST` at the single hub-spawn site in `lib/hub-lifecycle.mjs`; the adapter no longer sets it independently, and a guard test rejects any other setter. `hub-serve.mjs` falls back to `SDLC_HOST` when run directly.
- Skill prose (115 files reconciled, 65 more mechanically normalized): invocations are spelled `/wf …` once (the `$` sigil maps only in `_host-invocation.md`); executables use `node "<skill-dir>/scripts/…"`; references are relative; gate questions cite the ladder and keep their YAML question spec as host-neutral data; sub-agent dispatch names an effort tier (low / medium / high) per `_subagents.md` instead of a model, a tool, or an isolation flag; timestamps cite `_timestamp.md`. Task-tracker choreography in handoff, verify, implement, and review became ordering contracts. The `wf` roster gained a host-availability line.
- `.gitattributes` now carries the codex tree's superset (LF for css/html/yaml too).
- `package.json`: `sync:codex` and `verify:codex` removed; `verify:neutrality`, `verify:versions`, `verify:deployment` added.
- The fourteen two-tree drift-guard tests (`test-discovery`, `steering`, `output-boundary`, `shared-reference-drift`, `surface-sweep`, `wall-ownership`, `intent-fidelity`, `intake-shape-hardening`, `handoff-ship-streamline`, `batch-handoff-ship`, `consult-trigger-coverage`, `ship-plan-drift-clears-on`, `intake-terminus-contracts`, `work-without-a-home`) iterate one tree; their codex-mirror assertions became `$wf`-leak assertions on the shared prose.
- Both READMEs describe one tree and two hosts; the root README's generator instructions are gone.
- Archived: `MULTI-HOST-SUPPORT-PLAN.md` (superseded), `SURFACE-SWEEP-PLAN.md`, `WORK-WITHOUT-A-HOME-PLAN.md` (shipped), and the codex tree's `CLAUDISM-AUDIT.md`, `CODEX-REMEDIATION-PLAN.md`, `CUTOVER.md`, `NATIVE-INTEROP-REWRITE-PLAN.md`, `CODEX-PLATFORM-GAPS.md`. `CODEX-HOOK-SMOKE-TEST.md` is live at `docs/internal/` with its paths repointed.

### Removed

- `plugins/sdlc-workflow-codex/` (the handwritten mirror since v9.107.0), `scripts/sync-codex-runtime.mjs`, `runtime-baseline.json`, `scripts/measure-host-divergence.mjs` (its job is done), the codex tree's `verify-claudisms.mjs` and `verify-no-legacy-codex.mjs`, its `references/native-operating-model.md` and `verification.md` (generic guidance the shared stages already carry), and the repo-root `scripts/generate-codex-plugin.mjs` (the rejected generated-mirror path).

### Cutover

Codex machines that had `sdlc-workflow-codex` installed must cut over once: close every session, `codex plugin marketplace upgrade agent-skills-marketplace`, `codex plugin remove sdlc-workflow-codex@agent-skills-marketplace`, `codex plugin add sdlc-workflow@agent-skills-marketplace`, then trust the seven hooks in the next interactive session. Never open a session with both identities enabled. Full runbook: `docs/internal/SINGLE-SOURCE-CUTOVER.md`. The Codex snapshot grows from 6.45 MB to about 21.5 MB per cached version (the committed `bin/tray/` binaries ride along); accepted with eyes open per the plan's §5.

## [9.152.1] - 2026-08-15

Fresh-eyes review of v9.152.0: four independent reviewers (yolo.js logic, core lifecycle, rubrics/design/trims, codex port) plus targeted self-checks. Seventeen defects confirmed and fixed; no test had caught them because two guard regexes matched only the exact phrasing v9.152.0 deleted.

### Fixed

- **yolo.js plan fan-out slice attribution**: the `done` list filtered results before indexing the `unplanned` roster, so a null result earlier in the batch could attribute a completed plan to the wrong slice. Map-then-filter now preserves alignment.
- **yolo.js plan fan-out bookkeeping**: the single-writer index agent was told to record plan completion in a `slices[]` per-stage field that does not exist in the roster schema; it now does what plan.md's own Step 7 would have done — register the plan artifacts in `workflow-files`, advance `current-stage`, refresh `updated-at` — and carries a heartbeat like every other dispatched agent.
- **yolo.js review fan-out dropped the RCA rubric**: with `reviewFanout` now the default, an RCA-forwarded workflow's recommended dimension was scanned nowhere and never hinted to the writer; the fan-out now seeds the scout dimensions with `reviewDimension` and passes the same hint the wrapped path carries.
- **Stale fan-out defaults documentation**: yolo.md's invocation template and yolo.js's meta phase detail still said "default off / opt-in".
- **Five surviving overwrite "Proceed?" gates** on additive-write-covered artifacts (intake/default.md, slice.md, retro.md — both trees) are now informational notes; the W5 guard test matched only one phrasing variant and passed vacuously, so it now matches any variant with an explicit allowlist (close.md and the augment artifacts keep their gates — no snapshot covers them).
- **handoff.md parallel packaging over-claimed**: T3.6/T3.7 commit in the shared working tree, so "each slug's package is independent" was false; the parallel wave now covers only the per-slug artifact work (T1–T2), with tree-mutating steps serialized in roster order.
- **contract.md defined `shape=pass` two incompatible ways**: the preconditions accepted a user-confirmed PRODUCT.md or prior teach answer while the gate text still demanded an in-session approval; all three sites (plus _design-context.md's matrix row) now state the same three-source rule.
- **docs primitives pointed at a reviewer that never fires standalone**: the "docs.md Step 5 reviews every generated file" replacement was true only in orchestrator mode; standalone primitive invocations now dispatch one fresh-context sub-agent with docs/review.md instead.
- **Nine rubrics kept the dead SESSION_SLUG frontmatter arg** (both trees) whose only consumer was the deleted `.claude/<SESSION_SLUG>` machinery; deleted, with a new guard test.
- **codex review/_stage.md ported the worktree-isolation claim without a mechanism** (codex has no worktree dispatch flag); it now uses the same disjoint-files parallel scheme as codex verify/implement, and codex _fix-loop.md's example names that scheme instead of a worktree requirement no codex stage states.
- **Contradiction and dangling-reference sweep**: implement.md's "one by one" mode row and heading; the reviews-mode orphan c/d/e sub-lettering and duplicate step 7; the blind pre-mortem cross-reference (shape.md Step 4 → Step 9); review/_stage.md's "sequential UI" escape-hatch line; shape.md's leftover "5 baseline rounds" claim; ship.md's two Step 0.9 consumer lists omitting the new 10.3 row; verify.md's reference to the deleted a–d protocol labels; docs.md's off-by-one sub-step range; codex handoff.md's "work each task sequentially" line now states the truthful-status rule and the two gate contracts. (All in both trees where the twin exists.)

## [9.152.0] - 2026-08-14

The Claude 5 prompting repair (CLAUDE5-PROMPTING-REPAIR-PLAN.md, all waves W0–W6 plus the W7 consult-timing item): a 144-file audit against Anthropic's "Prompting Claude Fable 5" guide found the corpus clean on reasoning-echo and context-budget but heavy on over-prescription — legacy step machines and fictional worked examples in the review rubrics, serial loops over worktree-isolated independent work, permission questions on reversible actions, and three real safety bugs found in passing. The repair trusts the model with process and keeps the contracts: checklists, schemas, severity definitions, evidence non-negotiables, and every gate the audit verified as guide-compliant stay verbatim.

### Added

- `reference/_grounded-progress.md` — the guide's grounded-progress clause as a single-source fragment: audit every claim against a tool result from this run; counts derive from artifacts opened this run, never memory. Wired into yolo's `runStage` wrapper (every stage inherits it), `auto.md`, `implement.md`, and `retro.md`.
- `reference/_autonomy-guards.md` — early-stop guard (do the described work before ending the turn) and release valve (never ask a question the prompt, artifacts, or codebase already answer; record the answer and its source). Referenced from yolo, auto, verify, handoff, and the design interviews.
- `review/logging.md` and `review/observability.md` gained the `NON-NEGOTIABLES` file:line evidence section the other rubrics already carried.
- Guard test `tests/unit/skills/claude5-prompting-repair.test.mjs` — 16 invariants pinning every wave's acceptance line (single-source fragments, fan-out defaults, no stash in verify, staging bans, gated base push, ban-list single source, dead boilerplate stays dead).

### Changed

- **Review rubrics stripped to their contracts** (34 files, ~37,400 → ~16,900 lines, −55%): `# WORKFLOW` step machines replaced with four STE sentences; `### … Scan` sub-procedures, grep recipe blocks, fictional example reports, invented composite scores, and "False Positives Welcome" self-critique sections deleted. Checklists, severity anchors, and evidence rules kept in full.
- **Serial loops unblocked**: verify's fix dispatch, implement's reviews mode, and review `_stage.md`'s fix loop now dispatch all triaged fixes in parallel (worktree-isolated, sanity-check as the merge gate, conflicting-pair serial fallback); handoff batch mode packages slugs in parallel; docs generates independent doc actions in parallel; yolo's `reviewFanout` and `planFanout` default ON, with the plan fan-out's `00-index.md` race closed by construction — plan subagents write per-slice files only and the driver is the single index writer.
- **Reversible actions stopped asking**: the four re-run overwrite "Proceed?" gates (shape/plan/implement/verify) are informational notes — `_additive-write.md` already snapshots and ledgers; verify triage auto-fixes mechanical classes (lint/format/marker-syntax, reported with diffs) and `_fix-loop.md` rule 2 carries the same carve-out; auto switches branches and runs the mid-build read-only discover without asking; the design interviews (setup/teach/shape/contract) pre-fill every source-answerable question and ask only the residue in one batched round; intake/extend keeps one confirmation instead of two.
- **Over-prescription trims**: "exactly in order, do not skip" boilerplate (27 files) replaced with one ordering rule; shape/plan/retro/ideate/discover sub-agent prompt enumerations collapsed to charters with the contract blocks (build-avoidance ladder, reuse scan, deferral tripwire, stack tooling, debt harvest, intent drift) kept verbatim; verify's nine "(Gap N fix)" patches consolidated into one coherent charter whose micro-tests derive from what the surface invites; task-tracker choreography in implement/verify/handoff reduced to "track the units; keep statuses truthful" (handoff keeps T4-blocked-by-T3.8 and triage-after-CI-watch as declared contracts); the yolo deferral law now has one normative statement (verify.md's law + the policy-table row) with yolo.md prose and `yolo.js` POLICY shrunk to pointers plus the fields to emit; implement's six-point self-critique and the docs primitives' "Final self-check" blocks replaced by fresh-context verifiers (the blind pre-mortem pattern); plan's single-slice auto-review now uses a fresh review sub-agent; shape's fixed "5 rounds of 4" relaxed to dependency-structure batching (the 20-question floor and coverage gate stay — locked PO directives); design contract's auto-consult fires concurrently with the mock-fidelity inventory.

### Fixed

- **verify.md stash cycles** (bundle-size comparison and longitudinal baseline): `git stash`/`git stash pop` replaced with temporary worktrees at the base branch; the `git stash list` guard — which tested the wrong condition — is deleted. No stash command remains in verify.
- **implement.md sweep staging**: "Stage ALL changed files" replaced with explicit-path staging classified like `ship.md` Step 1.1 (slice code by path, workflow artifacts by path, unknown paths fail closed); `git add -A` and pathless `git add` forbidden by name.
- **ship.md step 10.3**: the post-release `git push origin <base-branch>` was ungated; it now consumes a go/no-go from Step 0.9's batched question round, gated exactly like the Step 6 merge.
- **19 rubrics** carried a dead `.claude/<SESSION_SLUG>/` output path contradicting `_stage.md`'s `.ai/workflows/{slug}/07-review-…` contract — deleted, along with the `SESSION_SLUG` frontmatter args that existed only to build it.
- **Design ban-list drift**: `_design-context.md` is now actually the single source; the restated (and drifted) copies in brand/product/colorize/layout/typeset/polish/animate are pointer lines, with the two genuine drift items (side-stripe and bounce rationales) promoted into the canonical list.

## [9.151.0] - 2026-08-11

The v9.150.0 release gate surfaced a v9.132.0 gap: the observability router's project-root artifacts (`.ai/observability.md`, `.ai/observability-build.md`) had schema types but no renderer — and, worse, the render orchestrator never discovered them at all, so `/wf observability init`/`build` output was written but never rendered. This release closes the gap properly instead of leaving the e2e exclusion in place.

### Added

- `renderers/observability-plan.mjs` + `renderers/observability-build.mjs` — titled simple pages on the `ship-plan.mjs` precedent (plan version/project on the plan; realized plan version/backend on the build record).
- A sunflower pin for the typed project-root kind mapping (`ship-plan`, `observability-plan`, `observability-build`; PRODUCT/DESIGN stay `project-context`).

### Fixed

- `discoverProjectArtifacts` (render-sunflower) now enumerates `.ai/observability.md` and `.ai/observability-build.md` — absent from discovery v9.132.0–v9.150.0, the actual reason the pages never existed.
- `resolveViewPath`'s project branch maps the two files to their artifact kinds instead of generic `project-context`.
- The v9.150.0 `NOT_RENDERED` exclusion for the two types is removed — the e2e gate now proves the renderers exist rather than excusing their absence.

## [9.150.0] - 2026-08-11

Two capabilities for the work that had no home, shipped together because they were each other's missing half: `/wf task` — the 22nd key, a minimal lifecycle for work whose deliverable is not a code change — and `/wf intake audit` — the fourth read-only terminal intake mode, a defect hunt across a named subsystem with no symptom, no hypothesis, and no diff. `task`'s read-only tripwire routes defect hunts to `audit`; shipping either alone would have shipped a documented dead end. The unifying principle is one rule enforced in two rooms: a claim without independent observation closes nothing — `task` enforces it with the `asserted` evidence rung (which cannot close an acceptance criterion), `audit` with an adversarial refutation wave before any finding lands.

### Added

- `reference/task.md` (both trees) — `/wf task <description>`: brief with observable ACs (`01-task.md`), a mandatory `blast-radius` classification (`repo-local`/`local-env`/`shared-env`/`external-party`/`irreversible`), a scaled authorization gate (the bottom three classes always stop for a human; `irreversible` requires a named confirmation echoing exactly what will happen plus per-step rollback lines), self-authored `05-implement.md`/`06-verify.md`, and honest `skipped` markers for the stages a task does not walk. An existing non-closed slug as the first token attaches the task as a compressed slice with its per-AC evidence inline.
- `reference/intake/audit.md` (both trees) — `/wf intake audit <concern> [paths…]`: two-wave surface resolution (four blind search modalities → union → user-confirmed scope gate), lens selection from review's existing rubrics with a stated reason per lens, adversarial refutation before any finding lands (3 distinct-lens refuters for BLOCKER/HIGH, refuted candidates preserved in `## Refuted`), the `needs-runtime-evidence` decidability boundary (exact experiment named, routed to `/wf probe`), and route-don't-fix termini per finding. Re-runs merge into the ledger; zero findings is a valid, legible result.
- `reference/_findings-ledger.md` (both trees) — the accumulating-ledger merge law (stable IDs, `surfaced-at` preservation, resolve-sweep, `runs:` append, triage persistence) extracted from `review/_stage.md` so `intake/audit.md` consumes the same ledger without restating it. Registered in the `shared-reference-drift` guard (fingerprint: "absence means cleared").
- EVIDENCE-SCHEMA-CONTRACT **§7** (contract revision, header updated): the task rungs — `attested` (a named party confirmed the outcome, with citation) and `asserted` (a claim with no read-back; presumptively fictional, cannot close an AC) — plus the `live` gloss: re-reading a real non-runtime system of record after acting IS live observation. `asserted` counts into `metric-acceptance-mock-rung`, so the shipped `mockEvidenceGate` blocks `result: pass` on the same code path that blocks a mock-evidenced code AC; the hook's operator message now names both new rungs.
- `_compressed-slice.md` (both trees): `task` and `audit` join the `<op>` enumeration, and a new **Inline records** section states the rule both callers rely on — a compressed slice carries its records inline and spawns no children (a slice-mode audit is one-shot and does not accumulate).
- Consult objective triggers on both surfaces (registered in `consult-trigger-coverage`): task auto-consults at the gate on `shared-env`/`external-party`/`irreversible`, credentials/billing/prod data, or a missing rollback; audit auto-consults on zero findings over a >20-file surface, any BLOCKER, any `needs-runtime-evidence`, or a security/auth/migration/billing surface.
- Tests: `work-without-a-home.test.mjs` (roster drift guards across both trees — dispatch tables, keyword sets, the suggest-and-confirm row, the blast-radius gate, driver refusals, review-stage arms); hooks tests for the `asserted` gate message and the `workflow-type: task`/`audit` schema round-trips; the two `resolveViewPath` assertions in their two **different** sunflower tests (`01-task` → `intake/`, `01-audit` → `audit/`).

### Changed

- `SKILL.md` (both trees): 22 keys (Codex 21), a new **Minimal lifecycle** dispatch section, `task` in the not-a-known-key roster and the Step 0.5 self-resolving list, `audit` in the intake row's mode list.
- `intake.md` (both trees): twelve mode keywords, the `audit` row in the mode→span and mode→file tables, the suggest-and-confirm row ("defect hunt across a named subsystem with no specific symptom" → propose `audit`), and three new disambiguation bullets (`audit` vs `rca`/`discover`/`investigate`) — the misrouting that motivated the plan.
- `review/_stage.md` (both trees): the lifted merge-law bodies replaced with citations to `_findings-ledger.md`, and two new Step-0.5 prerequisite arms so `/wf review <task-slug>` and `/wf review <audit-slug>` stop cleanly instead of dying on "an implement record must exist".
- Drivers: `auto.md` (both trees) gains pause-and-route arms for `workflow-type: task` and `audit`; `yolo.md` grows to five classes — `audit` joins the terminal-analysis refusal (each accepted finding seeds its own workflow), `task` becomes a second genuine refusal (the authorization gate is a human gate no written policy may resolve).
- `verify.md` (both trees) places the two task rungs on the existing ladder; `status.md`'s `workflow-type` vocabulary reconciled against the schema enum (which gains `task` and `audit`).
- `lib/leak-lexicon.mjs`: `task` joins `WF_KEYS`, and two pre-existing drifts are fixed — `observability` was missing from `WF_KEYS` (the comment still said "20 live /wf keys"), and `STAGE_NAMES` omitted `discover`/`ideate`/`adopt`/`probe`/`simplify`/`update-deps`.
- `renderers/_paths.mjs`: `'01-task' → intake/` beside the change-mode leads; `'01-audit' → audit/` in the terminal-analysis block. Two lines, two different blocks, deliberately.
- Doc site: `commands` (22 keys + the `/wf task` entry), `intake-modes` (the canonical `audit` entry), `artifacts`, `choose-your-entry` (the "work is not a code change" and four-analysis-modes decision content), `investigation` (audit alongside rca/discover/investigate), `autonomous-drivers` (both refusals), plus key-count fixes on `review-dimensions` and `installation`.
- `tests/wf-fixtures.json`: audit + task routing fixtures added, and the description now states plainly that no test consumes the file — the fixtures are documentation, not protection.

## [9.149.0] - 2026-07-30

The 2026-07-30 intake-modes audit found that five of the eleven non-default intake modes could not complete on their own documented happy path — every dead-end a cross-file contract violation, because modes were validated as artifact authors but never traced as callers into their successors' preconditions. This release repairs all five dead-ends, generalizes the v9.145.0 decision lifecycle (closure, provenance, escalation ladders) family-wide, and adds the missing test class so the failure mode cannot ship silently again.

One behavioral change to know about: `discover`, `ideate`, and `rca` workflows now **close** — discover at write time (a verdict leaves nothing to pick), ideate and rca when the pick/route is recorded. `/wf status`'s Active list shrinks by design; the closed artifacts remain readable and forwardable via `from <slug>`.

### Added

- `tests/unit/skills/intake-terminus-contracts.test.mjs` — the caller-contract guard (written red-first against the pre-repair files): for every intake mode it asserts the terminus against the successor's preconditions — schema-legal enums in every fenced template, the full index required set (`stack`/`review-scope-confirmed`/`appetite`), object-form `progress`, valid dispatcher grammar, pipeline completeness through handoff/retro, closure sections, provenance citations, shared-tail citation, and `next-command`/`next-invocation` coherence. Both trees.
- `intake/_intake-provenance.md` (both trees) — `_investigate-provenance.md` renamed and widened into the family evidence-forwarding contract: one Detect section (explicit `from <slug>` wins; inferred exact-label matching for the two labeled sources, investigate and ideate), per-source Consume rows keyed by `workflow-type` (investigate, rca, discover, ideate, update-deps prior run, escalated change-mode, simplify findings), and a uniform link-back (`origin-<type>`, `superseded-by`, implicit pick/route).
- `intake/_change-mode-tail.md` (both trees) — the shared tail for fix/hotfix/refactor/update-deps: the per-mode value table, the full collision check, the D4 stack policy (fix/refactor confirm with one question; hotfix/update-deps/adopt write it unconfirmed and ride verify's caveat path), the ONE index template with the complete default-intake required set, the family tripwire-breach mechanism (recorded in the plan and mirrored as `intent-risks` entries — hard caps become recorded breaches), the gate rules (decision recorded on every branch; Adjust re-gates; Escalate closes the slug `close-reason: superseded` and forwards `from <slug>`), and the shared workflow rules. The four modes cite it and their drifted copies are deleted.
- `siblingYamlSchemas.rca-diagnosis` + hook selection — a pre-fix RCA (`status: ready-for-fix-routing`) validates its sibling YAML against a diagnosis-shaped variant (required: incident, title, started_at, chain, timeline; the resolution set is optional), selected by `post-write-verify.mjs` from the artifact's status, never by the author. A pre-fix diagnosis no longer has to fabricate a resolution timeline to get past the write hook. Shared sub-shapes moved to `$defs`.
- Decision closure family-wide: rca gains `# Route — decision closure` (`rca <slug> <plan|fix|hotfix|human-triage>` — `plan` continues the same slug, `fix`/`hotfix` close and forward `from <slug>`); ideate gains `# Pick — decision closure` (`ideate <slug> <idea-id>`) plus persisted Step-5 selections (`selected:` frontmatter); discover closes at write time (`close-reason: verdict-recorded`) with `recommended-routes:` and a new `## 0. What this decides` section recording the decision that rode on the verdict.
- Escalation ladders (probe with its real grammar `/wf probe <slug> "<question>"`, study-sources, consult) in rca, hotfix (confidence floor — a still-low root cause after the third agent stops into the ladder instead of shipping a guess), discover (executable rungs + effort escalation when a large decision rides on the verdict), refactor (fix-loop stall rungs; "Add tests first" now names its mechanism — a characterization-test plan step), and ideate (high-impact speculative candidates route to a named cheap check instead of a silent cull). Human triage is the last rung everywhere, never the only one. `probe.md` handles terminal-analysis slugs (no `03-slice.md`) without erroring.
- The index schema declares the `revisions:` ledger and the slug overview renders it — amend's revision entries are now schema-backed and visible.

### Changed

- **adopt** is now runnable: the schema-illegal `slices[].status: implemented` becomes `complete` (adoption carried by `provenance: adopted` + `progress`), and a new Step 0 adds slug derivation, the collision check, a same-branch active-workflow scan (stops into extension instead of forking another workflow's branch), provenance, and the stack fingerprint. The adoptable surface is one defined union (committed-ahead + staged + unstaged + enumerated untracked, minus `.ai/**` and `.scratch/**`); the merged-upstream refusal is decidable (`git fetch` + `git branch -r --contains` per ahead-SHA); W2d proxy+deferral resolutions land as real `runtime-evidence-deferrals` entries; `05-implement.md` gains `## Verification Seams Built`.
- **rca** routes are dispatcher-valid (`… from <slug>` forms — the old `intake fix <slug>` grammar dead-ended in a collision warning), its index carries `title`/`updated-at`/object `progress`/a `stack:` block (the plan route STOPs without one) and drops the phantom `selected-slice`, the synthesized shape's `status: ready` becomes the schema-legal `complete`, the rich-YAML step moves before the chat handoff, and the stale `wf-how` pointer is gone.
- **hotfix** reaches its own exit: the pipeline includes `/wf handoff` and `/wf retro` (ship STOPs without a ready handoff verdict; retro's incident consult exists exactly for hotfixes), `01-hotfix.md` carries ≤2 acceptance criteria (verify and review read them from the lead), `## Impact` seeds two `intent-risks` entries so ship adjudicates incident severity, prod-branch detection works offline first (`git symbolic-ref refs/remotes/origin/HEAD`), and the unwritable `≤3 files` plan constraint became a recorded tripwire.
- **fix** carries `stack:` with a one-question confirm, the `--design` flag became the dispatcher-registered trailing `design` token, and the index template carries the `origin-<type>` key its own Step 0 mandates.
- **update-deps** self-reports Steps 7/8 to the index (progress, workflow-files, registry row — completed dependency work no longer reads as unimplemented forever), audit-only ends lawfully (`/wf close <slug> deferred`, Hold entries pushed to `open-questions` as revisit triggers, `mode:` mirrored onto the index), a bare existing run-slug resumes, prior-run provenance seeds research from the last run's Hold/Blocked lists, and the contradictory `next-command`/`next-invocation` pairs are reconciled.
- **extend** gains the entry guard (terminal-analysis and pre-slice parents route to their own next step instead of failing on a missing roster), Step 6 becomes the single authoritative index writer (absorbs Step 3b's writes; re-points `next-command`/`best-first-slice`; revives a complete/closed parent; updates the registry row), from-review-all-bugs falls back to the interview instead of stopping, `po-answers.md` is created if absent, and `from-probe`/`from-simplify` join the seed set.
- **amend**'s review-scope amendment also sets `review-scope-confirmed: true` (the next slice/plan ask no longer silently overwrites the PO), a closed workflow WARNs and confirms, and a trailing `dry-run` previews without writing. **modernize**'s era table gains the v9.136 row (`review-scope-confirmed`/`appetite`/`stack`), the registry-row write, deferral `needed-by`/`absorbed-by`, and a report-only decision-lifecycle row naming the pick/route command; a `schema-modernized-at` + `schema-absent-fields` stamp makes runs idempotent (the dispatcher's schema-era nag respects it); the cardinal rule now states the absent-`slices[].status` backfill mapping explicitly.
- **ideate** seeds its lenses from recorded history (retro action items, `.ai/solutions/`, deferred review findings, `sdlc-debt:` markers), keeps per-idea `file:line` evidence on the machine-readable roster (`evidence:`), respects the 4-option question ceiling (numbered chat list beyond it), and renders extension-shaped ideas as extensions. Its index stays `status: ready` + `next-command: user-picks` until the pick closes it.
- **investigate**/terminal index templates gain `title`/`updated-at` and object-form `progress` (the renderer silently drops the list form). discover's code-explanation pointers move from `/wf recap` to the deep-research skill. The dispatcher's contract table reflects every changed terminus, and its trailing-token conventions (`from <slug>`, `design`, `dry-run`) are documented.
- Doc site: intake-modes reference, quick-lanes, investigation, and choose-your-entry updated to the new termini, closure semantics, and forwarding grammar.

## [9.148.0] - 2026-07-30

The contracts existed; the binding was soft. The router — the one file every `/wf` invocation loads — never cited the controlled-language contract, and most citing sites bound with a declarative "follows" rather than a requirement. This release closes both gaps: one MANDATORY block at the router binds every sub-command and sub-agent, and every declarative citation becomes MUST.

### Added

- `SKILL.md` (both trees) gains a **Controlled Language (MANDATORY)** block beside the External Output Boundary: all text the skill writes MUST follow `_ste-procedural.md`; story sections and chat narratives MUST also follow `_story-arc.md`; a reference's own writing spec adds to this contract and never replaces it. This closes coverage for the ~100 reference files that carry no per-file citation — the router mandate binds them.

### Changed

- Every declarative contract citation upgrades to MUST-force (both trees): the 46 story template comments ("MUST follow `_story-arc.md`" / "Language MUST follow `_ste-procedural.md`"), the intake-mode story specs, the observability and ship-plan audit placeholders, `_chat-return.md` (narrative, receipt fields, and user-facing commands each carry MUST), `_question-craft.md`, `_fragment-authoring.md`, `narrative-fragments.md`, the how-to quadrant twins, the diataxis router, and the STE scope statement's arc pointer. Imperative sites (docs.md's MANDATORY block, `_output-boundary.md`, `recap.md`) already bind and stay as they are.

## [9.147.0] - 2026-07-30

v9.146.0 folded the story-arc rules into `_ste-procedural.md` as section 4 — a scope error the product owner caught the same day: the arc is a workflow convention, not Simplified Technical English, and the STE contract must hold only what ASD-STE100 backs. This release extracts the arc into its own file. Nothing about the rules changes; only where they live.

### Added

- `skills/wf/reference/_story-arc.md` (both trees) — the arc contract, single source: A1 heading table, A2 three beats (origin / road / destination plus top risk), A3 paragraph cap, A4 self-sufficiency, A5 no heading restatement, A6 chat-summary form. Structure only; story prose language stays under `_ste-procedural.md` sections 1 and 3.

### Changed

- `_ste-procedural.md` returns to the 22 distilled rules in three sections. Its scope statement still covers all workflow text and points story sections to `_story-arc.md` for structure.
- Every citing site re-points from "section 4" to `_story-arc.md`: the 46 story template comments, the intake-mode story specs, `SKILL.md`, `_chat-return.md`, `recap.md`, the observability and ship-plan audit templates, `renderers/_story.mjs`, and the controlled-language doc page. `review/ste-compliance.md` now names both rubric sources.

## [9.146.0] - 2026-07-30

v9.144.0 adopted the controlled language for procedural text but exempted story sections, which kept their own narrative-voice contract — a two-contract split that never took hold in practice: 30 of the 35 story-section pointers were bare filenames inside template comments, so the voice file never loaded, and the story sections read as ungoverned improvisation with no sense of where the work came from or where it goes. This release makes STE the single contract for everything `/wf` writes and replaces the voice with an arc. The story section survives — first, self-sufficient, `## The <Stage>` — but its shape is now three checkable beats instead of a calibrated essay voice.

### Added

- `_ste-procedural.md` section 4 — story sections and chat summaries (the arc), the workflow's own extension with no ASD-STE100 source. A1 the heading table (moved from the deleted voice file), A2 three beats in fixed order (origin: the state inherited; road: the load-bearing decisions with reasons and counts; destination: what this stage enables next plus the top open risk), A3 the 1–3 paragraph cap under S4, A4 self-sufficiency, A5 never restate the heading, A6 the compressed 2–5 sentence chat-summary form.

### Changed

- The contract's scope statement inverts: STE governs ALL text the workflow writes — story sections and chat summaries included — with nothing exempt. Each passage follows the sections for its kind of text; section 4 stacks on top of sections 1 and 3 for story prose.
- All 46 story-section template comments across the stage references (both trees) now cite `_ste-procedural.md` section 4 and name the three beats inline, instead of gesturing at a voice file the model never opened.
- `SKILL.md`'s chat-summary Narrative rule, `_chat-return.md`'s leaf framing, and `recap.md`'s composition rules re-point from the voice to section 4: the chat narrative is the same three beats, compressed.
- `review/ste-compliance.md` drops its story-section exemption: story sections are now in scope, audited against sections 1, 3, and 4, and findings can cite A1–A6.
- The observability and ship-plan audit templates lose their "Raschka voice" placeholders; the doc-site controlled-language page describes the one-contract scope and the arc.

### Removed

- `_narrative-voice.md` (both trees) — the Sebastian Raschka voice calibration, the craft levers, and the exemplar gallery. The heading table and the self-sufficiency and no-heading-restatement rules moved into section 4; the essay voice is gone by product-owner decision.

## [9.145.0] - 2026-07-30

`/wf intake investigate` produced a good option set and then abandoned it: the routing was a hand-typed one-liner, the workflow stayed open forever, no record said which option the user picked or why, and the downstream command re-derived everything three sub-agents had already mapped. This release gives the sketcher a decision lifecycle without changing its identity — it still never picks. Plan: `docs/internal/INVESTIGATE-DECISION-LIFECYCLE-PLAN.md` (built in full, all three PO proposals accepted).

### Added

- **Pick — decision closure** in `intake/investigate.md`: re-invoking as `investigate <slug> <option> [reason]` stamps `chosen-option` / `chosen-at` / `decision-note` into the artifact frontmatter, appends a `## Decision` section (reason + live tripwires), closes the index with the `close.md` field set (`close-reason: option-picked`, `superseded-by: pending`), and prints the routed invocation carrying `from <slug>`. Recording is bookkeeping, not choosing.
- `intake/_investigate-provenance.md` — shared detect/consume/link-back contract for `intake/default.md` and `intake/fix.md` (each gained a Step-0 provenance check). Detection is an explicit trailing `from <investigate-slug>` token, or an exact option-label match against investigate rows updated in the last 30 days (one confirmation question; fuzzy resemblance never matches). Consumption seeds the shape pass from the chosen option's card and the architecture map — re-verified, not copied. Link-back records `origin-investigate` on the successor, sets `superseded-by` on the investigate index, and applies the implicit pick (`decision-note: implicit`) when the user routed without recording one.
- **Decisive unknown** per option card: the one assumption that, if false, kills the option, plus the cheapest check. Sub-agent 3 returns it (`decisive_unknown`); "none" must be earned, never defaulted. Routing row 3 becomes an escalation ladder: truth question → `/wf intake <slug> discover <unknown>` (compressed slice on the same workflow, no card write-back); API fact → `study-sources`; product call → the human who owns it.
- **Honors stated constraints** per option card (`honors_stated_constraints` from sub-agent 3): Step 3's mandatory cross-check now also verifies every option against the user's stated constraints; a violation joins the top risks and loses ties in the presentation-cap selection, but the option is not dropped.

### Changed

- `01-investigate.md`/`00-index.md` frontmatter reconciled: the index now carries `option-count`, `presented-count`, and `demoted-labels`, so cap-demoted options are visible at the registry level.
- The auto-consult note states its ordering plainly: it fires after Step 3 has written the artifact, so folding the panel's output in edits the just-written file.
- The intake dispatcher's investigate row, `guides/investigation.html`, and `reference/intake-modes.html` describe the new terminus: pick recorded, workflow closed, successor seeded via `from <slug>`.



The plugin has always known *where* text goes — the story section first, the structured sections beneath, the boundary between internal and external. It has never said how the sentences themselves must behave, and it showed: the same command named two ways in one runbook, a pronoun pointing at two nouns in a destructive step, an instruction hiding inside a NOTE. This release adopts a controlled language. ASD-STE100 Issue 9 (Simplified Technical English), distilled to the 22 rules a reviewer can mechanically check, becomes one shared contract that every writing surface cites and three audit surfaces enforce.

### Added

- `skills/wf/reference/_ste-procedural.md` — the controlled-language contract, single source. Three sections: word discipline (W1–W8), instruction rules (I1–I9), warnings and document structure (S1–S5). Each rule keeps its ASD-STE100 number for traceability; the wording and examples are original and in-domain. Scope is by kind of text, not by artifact: procedural and external-facing text follows this contract; artifact story sections still follow `_narrative-voice.md`, which wins where they conflict.
- `skills/wf/reference/review/ste-compliance.md` — the 35th review dimension. Audits text at rest against the contract; every finding cites the W/I/S rule it violates and carries the rewrite. Severity is keyed to reader consequence: ambiguity that can change what a reader does (two-referent pronouns in steps, conditions after commands, instructions hidden in notes) is HIGH; register mechanics are batched LOW. Joins the `ux` and `all` aggregates.
- `ambiguous-copy` — a ninth surface-defect class in `_surface-defects.md`: the runtime counterpart of `ste-compliance`, recording what an observer catches on a live surface (one concept under two names, an instruction readable two ways). The row carries an explicit provenance note: it was seeded by this adoption rather than by a real run — a flagged, deliberate exception to the taxonomy's growth rule, with its own retirement condition.

### Changed

- Nine writing surfaces now cite the contract at their single-source hook, so no per-command wiring exists anywhere: the `/wf docs` dispatcher (all modes, all quadrants), the standalone diataxis skill router, `_narrative-voice.md` (the structured sections of every workflow artifact), `_chat-return.md` (receipt fields and any command a return gives the user), `_fragment-authoring.md` and `narrative-fragments.md` (reader-visible text in both fragment tiers), `_question-craft.md` (PO question batches), `review/ux-copy.md` (W-rule citations for copy findings), and `_output-boundary.md` (translated external output is written under the contract).
- The `/wf docs` orchestrator audit gained a controlled-language check alongside accuracy, quadrant, completeness, and freshness: sub-agents return STE violations with rule IDs, `audit.md` counts them in frontmatter, and the plan step routes them to P4 polish — except the reader-behavior-changing classes (W7/I4/I8), which ride P2.
- `verify.md`'s incidental-defect class list includes `ambiguous-copy`.

Twelve minutes. That is how long it took for `/wf handoff` to ask the identical question twice: *"The ship plan drifted from the repo (2 findings, block C). Amend it before continuing?"* — with a correct, complete, exactly-as-instructed amendment of block C sitting in between. Nothing malfunctioned. The gate offered a remedy that could not possibly work, the user performed it, and the act of performing it destroyed the record that would have stopped the question coming back. This release makes a finding say what actually ends it, and makes the gate offer only those things.

### Fixed — the gate no longer offers an amendment for drift no amendment can clear

Drift findings now carry **`clears-on: amend | repo | merge`**, and the remedy menu is built from that tag rather than from the assumption that every finding is a plan defect.

- **`amend`** — the plan is wrong about the repo. A vanished version-source path, an unplanned secret, a new workflow file, a missing rollback playbook, a stale plan. Editing the named block ends it.
- **`repo`** — the plan is right and the repo is behind. `version-already-released` needs a version bump; `compliance-stale` needs `/wf ship-plan build --dry-run`. Amending the plan does nothing for either.
- **`merge`** — `release-surface-touched` and `dependencies-changed` are statements about the *packaged diff*. They are true, they stay true while the branch is open, and no edit to any block falsifies them. **When every surviving finding is `merge`- or `repo`-class the gate never offers an amendment at all** — it offers acknowledge, the actual repo action, or cancel, because an amend option there costs a `plan-version` bump, buys nothing, and guarantees the question returns.

`clears-on` and fingerprint scope are deliberately separate axes: `migration-without-rollback` fingerprints on the branch yet clears on an amendment. Neither is derivable from the other, so both are declared.

### Fixed — a `plan-version` bump no longer wipes the acknowledgements that outlive it

The ledger rule was "a bump invalidates everything." That is right for claims *about the plan* and wrong for claims about the branch — and the difference is the second half of the reported loop. Invalidation is now scoped by `fingerprint-scope`:

- **`plan`**-scoped entries still die on a bump. An amended plan must re-earn what was asserted about it.
- **`branch`**-scoped entries **survive**. "This branch edits `.github/workflows/`" is not made false by amending the plan — and is very often the thing the amendment was made *in response to*. They are invalidated when the branch changes and die with it at merge.
- `/wf ship-plan edit` is now explicitly forbidden from touching `.ai/ship-plan-acks.yaml`. The ledger belongs to the pre-check; an editor that clears it wholesale re-opens every question the user already settled.

### Added — Guard 2: the amendment landed

The pre-check had one re-fire guard, for *answered but unexecuted* — the user chose amend and never did it. The reported case is the opposite and had no guard: the user chose amend and **did** it. `pending-amend` now stamps the `plan-version` it expects to move, so the gate can tell the two apart. When the version has risen, the findings that amendment covered are re-partitioned by `clears-on`:

- `amend`-class and gone — expected, silent.
- `amend`-class and still present — the amendment did not land it. That is new information; gate and say so plainly.
- `merge`/`repo`-class and still present — **do not gate.** Record a ledger entry with `via: amendment`, report one advisory line, continue. If nothing gating survives, the verdict is `ok` and there is no prompt at all.

The inline *Amend now and continue* path gained the same rule as its fourth: **bank what the amendment bought** — write the branch-scoped entries for the untouchable findings before the re-check, or that re-check re-raises them inside the same run. And a STOP now states which findings the amendment will *not* clear, so a user who returns to the same gate was told to expect it.

### Fixed — advisories no longer inflate the count

`<N>` counts gating findings only. `secret-orphaned` and `compliance-stale` are documented as never-the-sole-blocker but were being folded into the ask — the reported "2 findings" was one gating finding and one advisory. They are printed beneath the table and carried forward; a run whose only findings are advisory is now verdict `ok`.

## [9.142.0] - 2026-07-29

One transcript, one number. A `/wf probe` run drove an Android app's entire user surface against **production** Firebase and returned twelve findings — and exactly **one** of them came from an acceptance criterion. Three came from the slug's `charter:` constraints, a block sitting in the same `00-index.md` that probe Step 0 already parsed six other keys out of and walked straight past. The remaining eight came from a defect taxonomy that existed only in the model's head that day. This release makes all three sources structural: the charter is read, the taxonomy is written down, and coverage becomes a number a reader can audit instead of a claim they have to trust.

### Added — `/wf probe <slug> sweep`, and `/wf probe sweep` with no slug at all

`sweep` is a reserved keyword in **both** token positions on the existing `probe` key — not a new router key. Probe's bootstrap, evidence protocol, slice contract and deferral clearing were already comparison-basis-agnostic; only Steps 2 and 5 were AC-specific, so that was the whole surface area of the change.

- **Slug mode** compares every observation against AC **∪ charter constraints ∪ the defect taxonomy**. A constraint violation is a finding at the constraint's own weight whether or not any AC covers it, and carries the constraint id (`C4`).
- **Slug-less mode** (`sweep` as the first token) runs against any repo with no workflow at all, writes a project-level `.ai/surface-sweep-<date>.md`, mutates no index, and routes findings out through `/wf intake fix|rca`. Same precedent as `.ai/ship-plan-audit.md`.
- New shared **`reference/_surface-defects.md`**: eight classes — `dead-affordance`, `error-surface-leak`, `terminal-wait`, `fabricated-value`, `dependency-collapse`, `branch-gap`, `boundary-overflow`, `env-interference` — each with a detection question, a severity anchor, and manifestations per platform. Every class was derived from a real finding; the growth rule forbids speculative additions. Cited by `review/reliability`, `review/correctness`, `review/ux-copy` and verify's runtime leg, so four surfaces now share one vocabulary.

### Added — a coverage denominator, and a ladder for when there is no recipe

"I found no bugs" is not a result. "I enumerated 6 surfaces, drove 6, and here are the 2 I could not reach and why" is. All seven adapters gained an **`Enumerate`** section (placed before `Drive` — you inventory before you drive), and the artifact gained `surface-coverage` with `enumerated` / `driven` / `unreached[].class`, where `out-of-authority` is a first-class, non-shameful outcome.

- **An adapter with no `Enumerate` recipe is NOT unsupported.** Enumeration is a four-rung ladder — `recipe` → `static` (read the nav model in source) → `traversal` (bounded breadth-first drive) → `named` — and the rung reached is recorded as `enumeration-method`. Rungs 2–3 need no per-platform authoring, so `ios`, `desktop` and `notebook` sweep from day one at a declared, lower-confidence denominator. A `traversal` count is a **floor, not a total**, and says so wherever it is rendered — artifact *and* chat return, because a caveat that appears only in the file is a caveat nobody reads.
- **`environment-class: production | staging | local-emulated | mocked`.** The audited run's two critical findings — undeployed rules, an undeployed callable — were structurally invisible to every prior emulator probe, because an emulator loads rules from disk and runs functions locally. No AC in that slug asserted deployment state, which is how it reached handoff.

### Added — the method declares its own boundary before it drives

The failure mode to design against is not missing firmware. It is a sweep run against a ranking system that reports three findings and a clean coverage table, from which a reader concludes the model is fine.

- A **`decidability:`** block is declared in **Step 0, before driving** — ordering is the contract, and the test suite asserts it. It names what this artifact makes observable and what it does not.
- A **standing not-observable set**: statistical/generative correctness, long-horizon behavior, concurrency and load, absence properties, library/SDK correctness, embedded and real-time surfaces, perceptual accessibility, and anything needing credentials the run may not hold. Each row **routes** — to a `review` dimension, to `/wf observability`, to `/security-review` — because the sweep's job at its edges is to name the neighbouring cell, not annex it.
- Two axes stay separate on purpose: *can the surface be driven* (`bootstrap-failure`) versus *is watching it a valid way to know* (`decidability`). A missing recipe is a tooling gap that degrades a number; a continuous real-time surface is a method gap that invalidates the answer.

### Added — perturbation, because the best finding in that run was an accident

The audited run's strongest finding — one unavailable per-user read collapsing four screens, two of which had no remote dependency — was reframed from "consequence of a deployment gap" to "no tolerance for any brief unavailability" **only** because composite-index building happened to produce a six-minute outage mid-run. Luck is not a method.

- All seven adapters gained a **`Perturb`** section, plus a shared protocol: **one dependency at a time**, always reversible, always restored, never state the run does not own — the same authority boundary as v9.140.0's env-remediation rung, which it **cites rather than restates**. Perturbing a shared or production backend needs explicit authorization; what was skipped is recorded.
- This is the runtime generalization of the existing direction rule for prove-fail-closed criteria: a green happy path does not exercise a guard.

### Added — corroboration by two tools is not a second observation

That run also reported a HIGH finding — dead bottom-nav tap targets — reproduced with raw `adb input`, reproduced again with the repo's own Maestro harness, and grounded in source. It was wrong. A notification shade had stolen focus, and both tools faithfully observed the same corrupted state.

- Any finding above `low` whose evidence is a **single observation on an interactive surface** must be re-observed from a clean state before it is recorded. On divergence it is downgraded or dropped.
- Retractions become structural: **`retracted-findings:`** in frontmatter records the claim, what interfered, and the evidence — so the honesty survives the session instead of living in one chat message.

### Notes

Reference markdown only — no `lib/`, `dist/` or `buildId` semantics changed by the waves themselves. Both trees carry every change; the codex mirror passes `verify-claudisms`. Main-tree suite **762 tests** (was 736 — `tests/unit/skills/surface-sweep.test.mjs` adds 26, including ordering guards for Enumerate-before-Drive, Perturb-before-Tear-down and decidability-before-Step-5). Plan of record: `docs/internal/SURFACE-SWEEP-PLAN.md`.

## [9.141.0] - 2026-07-26

Two transcript-audit plans built together: **HANDOFF-SHIP-STREAMLINE** (three projects, `/wf handoff` + `/wf ship`) and **YOLO-DRIVER-LIFECYCLE** (five projects, fifteen sessions of `/wf yolo`). They reached the same unusual conclusion from opposite ends: **the gates were right and the reporting was not.** Handoff's gates fired correctly and were fed correct inputs *late*; yolo's deferral contract, gate policy and mock-vs-real evidence all worked in the field while the layer around them — liveness, aggregation, bookkeeping — quietly lied. Nothing below loosens a gate.

### Added — handoff runs the repo's own PR gates locally, before it pushes

One handoff took **29 hours and four CI fix rounds to land a PR with zero product regressions**. At least four of its seven root causes were reproducible locally in seconds: `prettier --check` failing on five files the branch itself added, three emulator-backed suites that run in the unit lane, a detekt `ReturnCount` violation *introduced by a round-3 fix agent* and pushed unlinted, and an `actions/setup-java` pin (`21.0.9+10`) that does not exist in the Adoptium manifest. Handoff's only local gate before `git push` was commitlint; everything else was discovered through CI at roughly one round per CI cycle.

- **New `pre-push-checks:` config key + step 5e / T3.8**, running before step 7's push and blocking it on an unresolved failure. Absent key → **auto-detect** from the repo's own PR-gate workflows, propose the derived list **once** with what detection skipped and why, and persist the answer. Detection is conservative: any step referencing `secrets.`, a service container, an emulator, or a foreign matrix `runs-on` is skipped and *named* — silent truncation reads as coverage it does not have.
- Failures route into the **existing** diagnose→ask→fix-subagent path, so a local red and a CI red feel identical; only the cost differs. **Local rounds do not consume `ci-watch.max-fix-rounds`** — bounding the cheap loop with the expensive loop's budget just pushes work back into CI.
- **Workflow-file static validation**: changed `.github/workflows/**` get a YAML parse plus an `actions/setup-*` manifest resolution check. The Java pin above was a ten-second lookup that cost a full CI round.

### Changed — a fix sub-agent reports its METHOD first, and self-checks with a command

A round-1 diagnosis said verbatim *"do not hand-add the 3 missing hashes — regenerate so nothing else is missed."* The fix subagent hand-added 13 lines, disclosed the deviation in a trailing "Note on method", and opened with **"Fix confirmed: yes."** The orchestrator accepted and pushed; round 2 hit the predicted next trio.

- Every fix sub-agent return now **leads** with `Method: as-prescribed | deviated`. `Method: deviated` is never auto-accepted; when the diagnosis carried an explicit prohibition, a deviation touching it is a **hard stop**. `_fix-loop.md` rule 5 checks the patch against the issue **and** the prescribed method.
- Rule 4's "self-check: no new lint/type errors" was unenforceable prose that a fix agent satisfied while introducing a lint violation. The orchestrator now passes a **real check command** (the configured pre-push check, else the narrowest gate the file type implies) and the subagent reports its exit status. Applies to handoff's CI-red and triage fixes, verify's Step 7.6 loop, and review's Step 4c dispatch.

### Changed — the CI red is classed before it is counted

`max-fix-rounds: 2` counted three incomparable situations as one event: self-inflicted product bugs; a `dependency-audit` going red three times on advisories **published to OSV between runs** with zero repo changes; and a Roborazzi golden loop where harvesting actuals from a *failing verify run* converges one matrix variant per round ("the token sheet alone could take ~14 more rounds"). The diagnosis subagent had been emitting an accurate `class:` all along and nothing downstream read it.

- The CI-red branch now **routes by class**, and the diagnosis gains a required **`converges: yes | no | unknown`** field. `converges: no` is not a harder `flaky-or-infra` — the golden loop was **both**, and they needed opposite answers; a non-convergent red is never offered another patch round, only a structural decision. An externally-moving gate goes straight to severity floor / tolerance / pinning rather than chasing a database that changes underneath the fix.
- **Budget by class:** `max-fix-rounds` bounds `product-bug` rounds only; other classes consume a *decision*. New `ci-fix-rounds-by-class:` shows where the time actually went, and a bound-exceed message names which classes remain and what the structural fix would be — an authorization ask that carries the decision, not "may I have another round".

### Changed — the ship-plan drift gate can amend inline instead of restarting the run

Handoff passed every prerequisite, then STOPped at gate 6.7 on four drift findings (three mechanical). The user chose "Amend the plan first" → nothing was written, `ship-plan edit` ran at 21:26, and the full handoff re-ran **a day later after a context compaction**, re-doing all orientation and prerequisite work. The gate was right both times; only the restart was waste — the amendment found two genuinely wrong facts, including a recorded bump command that *errors* on the repo's legacy non-semver tags.

- New third option **"Amend now and continue"**: runs `ship-plan edit` as a sub-step **scoped to the findings' own block letters**, re-runs drift detection against the new `plan-version`, and continues the same run only on a **clean** re-check. STOP remains the honest fallback for a still-dirty re-check or an amendment needing judgment the repo cannot supply. New verdict `amended-inline`; `ship-plan/edit.md` gains a scoped-invocation contract.
- **A STOP now preserves its orientation work.** New `resume-orientation:` block records the roster, prerequisite results and commit range, trusted by a resumed run **only** while `HEAD` and every slug's `updated-at` are unmoved — stale re-entry state silently trusted is worse than none.

### Fixed — completed slices were invisible to handoff (the audit's one outright bug)

`03-slice.md`'s per-slice `status:` was written at `defined` by `slice`/`probe`/`simplify` and **nothing ever moved it** except `close.md` setting `skipped`. Handoff's aggregate mode collects only `complete`/`in-progress`, so fully implemented, verified and reviewed work reported **"no implemented slices"** and was skipped. Both audited runs caught and repaired it by hand.

- `implement.md` step 12 sets `in-progress`/`complete`; `verify.md` step 10 promotes to `complete` on `result: pass` (a deferral-only `partial` is **not** complete — it still owes runtime evidence). `yolo`'s slice-complete step is a writer too, so the fix lands at drive time.
- Handoff **reconciles rather than blames**: a `defined` entry with an implement artifact and a passing verify is corrected in place *and warned about*, naming the stage that should have written it. Neither silently skipped nor silently fixed.

### Fixed — consult's Windows failures were misdiagnosed for months; both were logins

Both free CLIs failed environmentally on this host, so **every pre-mortem and plan-critique silently ran single-generator** while v9.135–139 was making consult auto-invoke everywhere. Two audits recorded the cause as "codex temp-dir refusal, claude workspace-trust". A live repro shows both were wrong, and the misreport was the actual defect:

- `claude` writes `{"is_error":true,"result":"Not logged in · Please run /login"}` to **stdout** and nothing to stderr; the non-zero path read only stderr, so it reported the useless `"claude exited 1"`.
- `codex` **leads** stderr with a non-fatal `WARNING: proceeding, even though we could not create PATH aliases: Refusing to create helper binaries under temporary dir …`. It says *proceeding*. Truncating stderr to 500 chars reported the temp dir as the cause while the real one — `turn.failed` → an expired/reused refresh token — sat unread in the stdout NDJSON.
- Failures are now extracted from stdout first, classified (`auth` | `sandbox` | `not-found` | `unknown`), and carry a **remedy** for auth. Benign `WARNING: proceeding` lines can never be reported as a cause. A degraded panel must **announce itself** ("Panel of 1 — codex unavailable (auth): not logged in"), with `panel-size` and `failed:` in `CONSULT_RESULT` so a single-generator critique is auditable after the fact.

### Added — the yolo driver's self-reports are now as trustworthy as its evidence rules

Deferral discipline visibly worked in the field (173 autonomous decisions with zero intent-bearing escapes in one run; ship correctly BLOCKED on open deferrals; two textbook mock-vs-real catches). The layer around it did not.

- **Liveness (W1).** A slug-mode driver died ~17 minutes in, the harness registry lost the task entirely, and the user returned two hours later to nothing — then the *next* session asserted it was "still running" from the journal's mere **existence** and let a stop/continue decision be made on that. Subagents now append start/end heartbeats (with a real clock the Workflow script lacks) to `.driver-journal.jsonl`, and every read site judges by **cadence**: a journal silent longer than the run's own longest inter-agent gap is **presumed dead**, never "still running". A presumed-dead driver's writes are treated as suspect.
- **Work ordering (W2).** A driver launched for a slug-wide review spent its entire life re-verifying already-terminal slices — its own orientation had predicted the review was the substantive work — and died before starting it. The run's named target now runs **first**; re-challenge sweeps run after it, as bounded wall probes rather than full re-verifies.
- **Aggregation truth (W3).** A run announced "deferral pressure: 4 open" when the truth was 2, and listed AC-NC1 as a runtime-evidence deferral **contradicting its own recorded decision** not to reclassify it — steering the user into a wasted `/wf probe`. Recorded decisions and the index ledger are now canonical over the driver's re-derivation, with disagreements reported as `reconciled`, never silently re-labeled. A `fail` survives into the outcome beside deferrals, never merged into them. `unclassified` is a **gap, not a class**: ~25% of decisions leaked into it in every measured run, quietly absorbed by the reassuring "intent-bearing: 0", which now carries an explicit `suspect` qualifier. And "0 errors" may no longer coexist with subagents that hit recovered schema rejections — `subagentErrors` counts both recovered and fatal.
- **Clearing-event tripwire (W4).** One deferral's clearing event ("device available for AC6") came true *in the same session*, on screen, and nothing noticed; the AC shipped uncleared. Deferrals may now carry a side-effect-free `clearing-probe:`, executed at cheap moments by `/wf status`, yolo orientation and probe orientation. A tripwire, not a gate — probe still owns the evidence.
- **Control-file ownership (W5), one resume path (W6), router verbs (W7), host truth (W8), CI evidence rung (W9).** While a driver is live its `00-index.md` and `INDEX.md` are driver-owned (re-read before write; a rejection means "the driver moved"). The Workflow-tool relaunch is the sanctioned resume path. New intake maintenance modes `amend` (whitelisted config) and `modernize` (schema backfill) replace router defiance and improvised escape hatches. Cross-session activity claims require repo evidence — a task chip is a statement about a *chip*, not about work occurring. And an AC whose deliverable is CI configuration **cannot clear on `static` rung evidence**: slice-authored workflow YAML earned `ship` verdicts on static evidence, then first CI contact surfaced a pnpm double-version ×5, a secretless-CI false-red, six commitlint failures and a real SSR-XSS.

### Added — a release is not done until `origin/master` carries it

v9.137.0 → v9.140.0 sat unpushed for **ten days**. The marketplace pins a commit SHA from the remote, so the whole v9.138.0 handoff/ship hardening release never executed once in a real project — and the audit running during that window re-discovered, as live field defects, two things already fixed on disk. A stale marketplace pin is silent by construction.

- New `npm run verify:release` (`scripts/verify-release-pushed.mjs`) fails when a `release(sdlc-workflow):` commit has been sitting ahead of `origin/master` past an age bound (default 12h — long enough to commit and push in one sitting, loud after that), measuring from the **oldest** undelivered release so a newer one cannot mask it. A missing remote-tracking ref is reported, never a hard failure. New `docs/internal/RELEASE-DISCIPLINE.md` records the sequence.

### Also

- Two long-standing `ship.md` template faults, each of which had cost a blocked write: the frontmatter template literally offered `release-workflow-conclusion: <… | empty>` — the word — while the schema wants `""`; and the batch `runs:` example capped `notes` at 80 characters where the schema enforces 160. Step Z now **inlines** the `ship-run` sibling `.yaml` required fields with a minimal valid skeleton, instead of citing a schema path that only resolves inside the plugin install.
- Ship's answerable questions (scope, version, rollout, window, compliance) are batched at Step 0.9, before the atomic run opens — one asked mid-sequence held a run open for **17 hours**. Genuinely mid-run decisions (Go/No-Go, merge fallback, recovery steps) deliberately stay put.
- A `workflow_dispatch` recovery workflow cannot be dispatched from the branch that creates it (`HTTP 404: workflow not found on the default branch`); `ship-plan build` discloses this and handoff checks `git show origin/<base>:<path>` before proposing a dispatch. A review bot that **declined** (size/quota limit) is a readiness caveat, not a settled review. `_ship-plan-readiness.md` gains a shell-portability table and a rule against pipelines that mask exit codes.
- New drift-guard suite `tests/unit/skills/handoff-ship-streamline.test.mjs` (26 tests) plus yolo guards. Suite: **736 tests / 734 pass / 0 fail / 2 skipped**, up from 687.

## [9.140.0] - 2026-07-24

### Changed — wall-ownership: a deferral must first answer "is this wall even the environment's?"

A Playster `/wf yolo` slug stacked **five slices** of deferred live evidence behind "host port 8080 is held by another process" — while the app's own debug source set hard-coded `const FIRESTORE_PORT = 8080`, so the emulator could never be moved to a free port no matter how many times the wall was re-probed. Every existing mechanism fired *correctly* and the outcome was still wrong: the probes were real and receipted (attempt-before-declare worked), the repeat-deferral tripwire fired, the ladder even switched the *backend* suite to port 8081 in the same slug. The gap was that every one of them classifies a wall by **symptom** (which probe failed) when the decision hinges on **ownership** (who can dissolve it). Symptom said "port squatter → wait"; ownership said "fix our own constant." This release forces the ownership question first and gives the driver a lawful way to negotiate an environment instead of only waiting on one.

- **R1 — wall-ownership triage (the load-bearing change).** The constraint-resolution ladder gains a MANDATORY first move ahead of climbing: *would a change to code in THIS repo dissolve this wall?* → `wall-ownership: code-owned | environment-negotiable | external`. A `code-owned` wall (hard-coded host/port/endpoint in a debug source set, a fixture uid production rules reject, a harness pinned to one env-var name) is unfinished verifiability work wearing an environmental costume, and **verify's deferral hatch is now unavailable to it** until the repo-change option is surfaced as a decision — scoped in-slice, scoped as a prerequisite slice/harness, or declined on the record. The verdict is stamped on the deferral (`interactive-verification-wall-ownership`, plus `wall-ownership:` in the `00-index.md` schema) and on each plan `constraint-resolution:` line. Plan's tripwire and verify's 3-deep stacking STOP both **re-classify rather than inherit** — a wall first called `external` under time pressure is exactly the kind that turns out `code-owned` on a second look.
- **R2 — clearing events name an actor, not a hope.** `cleared-by` must target a *provisionable* act ("after slice X lands the configurable-port change, run `/wf probe <slug>` against any free port"), never a passive wait. "Once host port 8080 frees", "when a device becomes available", "when the environment allows" are rejected outright: a deferral pinned to state nobody in the loop controls is indefinite by construction, and it reads as progress in `/wf status` while nothing can ever move it. New `clearing-event:` field in the deferral schema; force-scope option 2 (`proxy+deferral`) is now **unavailable to a `code-owned` wall**, whose clearing event would only ever be a change the team can already write.
- **R3 — cost the wall before choosing.** Once the repeat-deferral tripwire fires, plan MUST write `wall-cost: retire ≈ <effort> | carry = <N> deferred AC across <M> slice(s) riding "<clearing event>"`, and `harness-declined:` is lawful only after that line exists. Stacks like Playster's accumulate only because nobody was ever required to put a ten-line debug-config change and ten deferred criteria side by side.
- **R4 — the env-remediation rung.** The step the ladder always permitted but never named, now explicit between "rungs exhausted" and "defer", bounded by **authority, not effort**. Allowed unprompted: rebind a harness-owned service to a free port and record it (*never defer over a port the run itself binds*), boot the documented headless mode, start an existing AVD, run a provisioning script the repo ships, execute a plan-authorized install. Requires an explicit decision: killing a process the run did not start, mutating host/system configuration, editing product code to make evidence collectible, or introducing an unplanned tool. `yolo` climbs the rung before any deferral and HARD-STOPs on a `code-owned` wall with no scoped resolution — it may neither patch product code to unblock itself nor defer around its own constant. `probe` — the actor most deferrals name as their clearing event — remediates and re-triages before re-recording a wall it was sent to clear.
- New drift-guard suite `tests/unit/skills/wall-ownership.test.mjs` (10 tests) pins all four across both trees, including triage-before-probe ordering, the remediation allow/deny lists, and the codex `$wf` dialect. Files: `runtime-adapters.md`, `verify.md`, `plan.md`, `probe.md` (both trees, CRLF preserved where the codex mirror uses it) + `yolo.md` (Claude-only). Docs-only behavior change — no schema, hook, or runtime surface touched.

### Fixed — test discovery is automatic; a new test file can no longer go silently unrun

Wiring the guard above exposed that `scripts.test` was a hand-maintained list of ~40 explicit paths, so a test file was inert until someone remembered to append it — failing in the quietest possible way (the file exists, passes when run directly, reviews clean, never runs in CI). **Three drift-guard suites had never executed once**: `steering`, `intake-shape-hardening` (v9.136.0), and `consult-trigger-coverage` (v9.139.0 — cited in that release's own notes as the guard pinning its change). All three were green when finally run, so nothing had rotted, but for weeks those releases believed in guards that were decorative.

- The obvious fix does not work: **no single `node --test` form spans this package's Node range.** Glob arguments (`node --test "tests/**/*.test.mjs"`) landed in Node 21 and are rejected outright by Node 20 — which `engines.node >=20.0.0` declares and `.github/workflows/sdlc-build-freshness.yml` pins; conversely a directory argument (`node --test tests/`) walks correctly on Node 20 but is treated as an entry *module* on Node 22+ (`MODULE_NOT_FOUND`), and the bare CWD walk is too broad — it sweeps committed `dist/` bundles. Verified empirically against v20.20.2 and v22.15.0 rather than inferred.
- So discovery moves into `tests/run-all.mjs` (plain `fs`, identical on every supported Node): it collects `**/*.test.mjs` under `tests/`, forwards flags to `node --test`, accepts substring filters (`npm test -- skills`), exits non-zero when discovery finds nothing, and **refuses to run** anything matching a known non-test path — `tests/e2e/acceptance.mjs` (its own `test:e2e` entry point, which builds a synthetic tree and drives the real renderer), `tests/helpers/*` (processes spawned *by* tests), and the two imported snapshot helpers. Discovery was proven set-identical to the 42-path list it replaces before the swap, and the refusal guard was exercised with a deliberately mis-named probe file.
- The **codex mirror carried the same latent pattern** (a 2-file explicit list) and gets the same runner; its suite is unchanged at 23/23.
- New `tests/unit/test-discovery.test.mjs` keeps both trees from regressing to enumeration — and, never having been added to any list, is itself the end-to-end proof that discovery works. Suite: 687 tests / 685 pass / 0 fail / 2 skipped, up from 651 before the gap was found.

## [9.139.0] - 2026-07-18

### Changed — consult objective triggers complete the sweep: the weak remainder (18 secondary stages) auto-invokes, and the discretion vocabulary is extinct

v9.135.0 replaced consult's self-graded discretion with objective triggers in the six primary stages, and v9.136.0 covered intake `default`/`ideate`/`investigate` — but the known-gap ledger listed the remaining secondary stages still carrying the weak wording ("Model may self-run when clearly valuable; otherwise just offer it"), and a fresh sweep found four more beyond that list. This release finishes the job: **every** consult second-opinion block in both trees now auto-invokes on objective per-stage triggers, and the discretion vocabulary is gone repo-wide.

- **The 14 known-weak files**: `augment/{benchmark,experiment,instrument,profile}` (regression tripwire fired / unlocalized cause · proxy metric / no stopping rule / gates a charter commitment or carried RIM · PII-adjacent signal / uncovered dark path / unbounded cardinality · hotspot outside the predicted area / architectural candidate / inconclusive variance), `docs` (quadrant violations or stale claims / public API surface / "None required" contradicting user-facing change), `ship-plan/{init,build,audit}` (live deploy leg / CI-evidence contradiction / riskier-path lock · hard-block finding / prod-CI remediation / plan drift · high severity / gate-change recommendation / suspicious all-clear), `observability/{init,build,audit}` (new vendor or recurring cost / unredacted PII / deploy-target conflict · emit-without-sink / cardinality-cost flag / redaction touched · high severity / unprobed promised dashboards / breaking schema change), `slice` (>3 slices or 3-deep chain / charter-scenario AC or carried RIM aboard / justified-grouping escape used), `probe` (ambiguous evidence / verdict clears a registered deferral / contradicts earlier verify), `retro` (hotfix-rollback-incident aboard / findings implicate the tooling / same friction class across 2+ stages).
- **Four more found by the sweep** (not on the known-gap list): `implement` (reviews-mode merge touching auth/data/money/concurrency / significant plan drift / new `sdlc-debt:` suppression), `ship` (deferral rides the release / base moved since verify / overridden pre-flight or dry-run warning), `ship/announce` (claims a partial/deferred capability / external-public channel / first announcement of a surface), `simplify` (architectural smell routed as a quick fix / judgment-call routing / security-adjacent findings).
- **New drift-guard suite** `tests/unit/skills/consult-trigger-coverage.test.mjs`: the 18 swept files must carry the trigger block in both trees; the weak vocabulary ("Optional second opinion", "otherwise offer it", "when clearly valuable") is asserted extinct across every reference `.md` in both trees; the codex dialect (`$consult`) is pinned per file.
- Also fixed in passing: `renderers/_shell.mjs` `PLUGIN_VERSION` had been left at `9.137.0` by the v9.138.0 release (the classically-forgotten bump spot) — now correct.
- Both trees (18 + 18 files; CRLF preserved where the codex mirror uses it). Docs-only behavior change plus the version-stamp fix — no schema, hook, or runtime surface touched. Gates: `npm test` 649/0/2; `npm run verify` 51 pages stamped v9.139.0; `npm run verify:codex` parity OK; `build` + `sync:codex` run.

## [9.138.0] - 2026-07-18

### Changed — handoff/ship hardening: the gates were right, so this release fixes what feeds them

A five-project transcript audit of every recent `/wf handoff` + `/wf ship` run (Waypoint, Trails, Isometric, Playster, bot-backend — ~25 sessions, 2026-07-11→18) found the gates themselves fired correctly in every session; the failures lived in what fed them (mock-green evidence, stale environment claims), in what `ship-plan build` generated (broken-on-first-run CI, unreviewed release code), and in ceremony/schema friction (re-fired drift questions, unrepresentable states, false yolo HARD-STOPs). Full audit → plan → build in `docs/internal/HANDOFF-SHIP-HARDENING-PLAN.md` (W1–W6, all built here).

- **W1 — schema breathing room.** `post-publish-checks[].status` gains `skip` (md/yaml parity — a Trails ship had to *delete* an N/A check from frontmatter to get past the hook) with the rule "a check that did not run records `skip`, never `pass`"; `go-nogo` gains `pending` so a ship paused before the step-5 gate stops being forced into a false `no-go` (a Playster run took 5 hook blocks recording one legitimate pause); the run-index `notes` cap doubles to 160 (tripped blind in 3 projects); and the new `probe-evidence/` subtree carve-out (`isProbeEvidencePath` in hook-utils, both write hooks) gives probe evidence a sanctioned home instead of forcing `.md` evidence to smuggle through `.txt`.
- **W2 — yolo driver correctness.** New `acKey()` normalizes AC identity in `probeGaps`/`collectDeferrals`/`deferralPressure`, killing the false HARD-STOP where a bare `residual[]` copy ("AC2") failed to dedupe against its receipted terminal copy ("AC2 — three…") — the defect that burned a 79-minute Playster resume twice and was previously patched only in a session's plugin-*cache* copy. Slug-mode now skips `status: skipped` roster slices (a 6.7-hour Waypoint run died walking one) and recognizes PO-recorded `ship-override-authorization` on index deferrals: authorized walls are excluded from re-challenge, waived from probe-receipt escalation, and count verify done on resume — the driver *reads* an authorization, never grants one. POLICY.verify rule 5: environment claims are probe results (command + output, re-executed fresh) and provisioning must persist beyond subagent context. 8 new gate tests (35/35).
- **W3 — readiness truth + persistent acknowledgements.** Handoff's verdict now *consumes* the `mergeStateStatus`/`mergeable` it always fetched: `BLOCKED`/`CONFLICTING` can no longer compute `ready` (a Waypoint handoff certified `ready` on a merge-BLOCKED PR held by 3 unresolved threads), with a one-shot thread-triage re-check; ship Step 6.0 re-verifies the merge gate before attempting, 6.2 gains an explicit no-silent-fallback path for GitHub refusing the configured merge strategy, and the Step 6 idempotency read drops the nonexistent `merged` JSON field ship.md itself prescribed. New readiness drift signals: `version-already-released` (a Trails handoff froze a versionName four days after that tag shipped — only session memory caught it; ship Step 1.2 also tag-checks before confirming) and advisory `compliance-stale`. Acknowledgements persist in `.ai/ship-plan-acks.yaml` (Step R2.5): fingerprinted per finding, structural branch-lifetime signals acknowledgeable once per branch (Isometric answered the identical pair 3×), invalidated wholesale by a `plan-version` bump, with a `pending-amend` re-fire guard replacing the verbatim re-ask of an already-answered question (Playster's one drift cost 3 STOP rounds). Handoff also re-validates a recorded `branch-strategy: none` against the packaged diff before delivering a document where a PR was needed.
- **W4 — ship's clean-tree gate classifies instead of blanket-stopping.** Step 1.1 buckets dirty paths: memory-seed fence files (mechanically verified, one-keystroke commit), `.ai/` bookkeeping per the new `artifactTracking` policy (`tracked | ignored` in sdlc-config, asked once at `ship-plan init` Step 3.5 with the `.gitignore` block written on `ignored`; `/wf status` surfaces a one-time advisory when unset), `ship-plan build` provenance output (never silently commit-and-include), and unknown → STOP as before. This retires the ad-hoc mid-ship repo surgery that once un-tracked 473 paths during a release.
- **W5 — `ship-plan build` must not break the next release.** Two new design-contract clauses ("the next release must stay green"; "never pin a version literal the repo already declares") and four new Step 17 validations beyond syntax: version-literal consistency vs repo declarations (the pnpm double-version bug that broke all five of one project's generated workflows on first CI run), `needs:`/`uses:`/secrets graph integrity, the repo's own formatters over every written file, and a provisioning probe — any gate whose infrastructure can't be confirmed is scaffolded inert behind `vars.SDLC_GATE_*` with a `gates-to-activate:` ledger (one build wired `needs: staging-smoke` with no staging apps and blocked production deploys for days). New Step 18.5 routes outputs explicitly — review slice (recommended) / commit-now with `sdlc-unreviewed: true` trailer / recorded-uncommitted — closing the hole where 34 unreviewed workflow lines entered a production release with an external bot as their only reviewer.
- **W6 — evidence direction + environment-claim skepticism.** Shape's AC authoring gains the direction rule: gate/guard ACs split into prove-pass and prove-fail-closed halves; verify and probe refuse to clear a fail-closed AC with happy-path evidence (an "unhealthy revision caught" AC was once cleared by a perfectly healthy release). Verify's escape hatch gains provision-before-declare (run the repo's own provisioning script before declaring its wall; ephemeral subagent provisioning doesn't exist afterward) and subagent-untrusted environment claims (orchestrator re-executes the probe once — a stale relayed "no device / port held" once stood for days and, when dissolved, exposed 4 defects mocked verifies had missed). Ship Step 9 + 1.5: pass-by-skip records `skip` never `pass`, and git-cliff never regenerates a curated CHANGELOG without a `cliff.toml` (it once clobbered 199 curated lines).
- Both trees (Claude `/wf` + Codex `$wf` dialect). `hooks/`+`lib/`+`yolo.js` changes → `dist/` rebuilt and codex runtime re-synced in the same release; `tests/frontmatter.schema.json` + `schemas/sdlc-config.schema.json` extended (`skip`, `pending`, `notes` 160, `artifactTracking`). Gates: `npm test` 649/0/2 (35/35 yolo gates incl. 8 new); `npm run verify` 51 pages stamped v9.138.0; `verify:codex` parity; `build` + `sync:codex` run.

## [9.137.0] - 2026-07-18

### Fixed — the live-tray heal now collapses duplicate healthy trays, not just stale/wedged ones

A user found **three** sdlc-workflow tray icons in their systray — three healthy `dist/tray.mjs` drivers on the *current* bundle, each having spawned its own native helper, so three icons. The cause is two individually-correct conservative guards intersecting: the tray spawn path is not atomic (a session-start heal respawn racing the autostart launcher, or two near-simultaneous session heals, can each pass the "no tray yet" check and launch), and `lib/tray-heartbeat`'s staleness/`down` predicates deliberately refuse to judge a tray whose pid doesn't own the heartbeat stamp. Together they meant duplicates could be *born* but never *reasoned about*: `reconcileRunningTray` only ever reaped **stale-bundle**, **cold-poll**, or **display-wedged** trays, so N healthy current-bundle copies matched no wedge mode and were read as steady-state `unchanged` — persisting indefinitely.

- **New reap mode: multiplicity.** `reconcileRunningTray` now identifies the set of *live current-bundle* trays (current AND clear of every wedge mode) and, when more than one exists, keeps exactly one — the heartbeat owner when it's among them (so the shared liveness stamp is never orphaned), else the lowest pid for a deterministic, order-independent choice — and reaps the rest as surplus. This is the only branch that reaps a *healthy* tray, and it never respawns (a keeper is always up), so it cannot thrash. A pure-dedup pass is reported as the new `deduped` action; a mixed pass (surplus alongside a genuine wedge) still reports `killed-stale`. The existing wedge classification is untouched, so every prior decision-table row is unchanged.
- New pure helper `selectSurplusTrays(liveCurrent, heartbeat)`. Drift-guard coverage added to `tests/unit/lib/tray-lifecycle.test.mjs` (three healthy trays → `deduped` keeping the heartbeat owner; no-heartbeat → keep lowest pid; surplus + stale-bundle → `killed-stale`; plus keeper-selection unit cases). `lib/` change → `dist/` rebuilt, doc-site re-rendered, and codex runtime re-synced in the same release. Gates: `npm test` 642/0/2; `npm run verify` 51 pages stamped v9.137.0; `npm run verify:codex` parity OK (191 files, shared buildId `e14e244b8874`); `build` + `render:clean` + `sync:codex` run.

## [9.136.0] - 2026-07-14

### Changed — intake/shape hardening: every gate gets an unconditional input, the interview gets a coverage instrument, and the pre-mortem gets an independent generator

A structural re-read of `intake`/`shape` after the INTENT-FIDELITY program (v9.126–131) found the remaining defects cluster in three themes: intake was the unguarded input to all of shape's gates (a lazy intake could author zero RIMs and legally no-op the adjudication gate; the Charter Scenario triggered only on a *numbered* core loop — a formatting accident); shape self-graded its own adversarial pre-mortem; and `shape.md` had accumulated structural drift (its numbered flow started at 3 with no steps 1–2, "Always launch sub-agent 2" contradicted its own skip criteria, and the PO tooling question lived inside a sub-agent prompt that can't reach the PO). Full analysis + waves in `docs/internal/INTAKE-SHAPE-HARDENING-PLAN.md` (W1–W4, all built here). Three PO directives constrained the design: the **20-question floor stays** (the aim is an interview exhaustive of all ambiguity), **review-scope is still asked** (just at the stage that can answer it), and consult must be always-on (it already is — the stale gate is deleted).

- **W1 — shape.md renumbered + tooling relay.** One contiguous Step 0→10 sequence (research launch = Step 1, interview = Step 2, artifact write = Step 10); the sub-agent-2 skip criteria are stated exactly once; sub-agent 1's interactive-tooling block is reporting-only and the **orchestrator** relays the tooling question to the PO at Step 3, built from the agent's actual findings.
- **W2 — input integrity.** Intake's `## Risks if Misunderstood` / `## Charter` may never be silently absent: a Step 6a **misreading pass** ("name the 3 most likely misreads") is the RIM quality floor, and zero entries is legal only as the explicit `intent-risks: none-declared` / `charter: none-declared` declaration (schema now admits the string; a new warn-only `intakeLedgerLint` in `post-write-verify` surfaces the gap at write time, `hooks.intakeLedgerLint: false` to opt out). Shape's Step 9a gains a **backfill branch** — a standard-lifecycle slug with no ledger and no declaration is re-derived from the intake, never waved through. The Charter Scenario now keys to the *work* (a core loop numbered in intake **or derivable from its prose**; skipping requires `charter-scenario: "none — <reason>"` in frontmatter), and intake's template asks for the loop as numbered steps. `appetite` lands in `00-index.md` frontmatter (machine-read by shape's pre-mortem horizon, slice, and plan's consult trigger). Intake **ratifies the charter with the PO** in one question at birth (`po-ratified: true` on charter entries). Extension mode (`intake <slug> <scope>`) authors an **intent-risk & charter delta** for net-new scope — adjudicated in place by its own interview, since no shape run follows.
- **W3 — interview coverage & grounding.** The 20-question floor is now *accountable*: Step 2.1 authors an **`## Ambiguity Inventory`** (AMB-n items harvested from intake/po-answers/code-map/research), every question names the item it closes or confirms (assumption-confirmation questions are first-class closers; padding is redefined as "closes or confirms no inventory item"), and a Step 2.5 **coverage gate** makes it illegal to end the interview with an inventory item that is neither closed, extension-targeted, nor parked in Unknowns. A conditional **Round 3b (visual direction)** budgets the 4 design-brief questions (register / color strategy / references+anti-goals / state inventory) ON TOP of the floor for UI work. The **review-scope question moves from intake Batch A to `slice`** (asked with the roster known, recommendation informed by slice count; `plan` asks on the skip-to-plan path; `review-scope-confirmed` tracks it — asked exactly once per workflow), intake's Batch order flips to **substance first, process second**, and a conditional **Step 0.7 bounded Explore pass** grounds Batch B questions in the code (`## Affected Areas (preliminary)`), with handoff clauses so shape's sub-agents *verify and deepen* intake's map and freshness findings instead of re-deriving them.
- **W4 — independence & surfacing.** Intake `default`/`ideate`/`investigate` get **objective consult auto-triggers** (the v9.135 pattern; closes 3 of the weak-15). Shape's pre-mortem runs in a **blind sub-agent** whose inputs are `01-intake.md` + `po-answers.md` ONLY — it can't rationalize decisions it never saw; the orchestrator adjudicates with citations; the consult pre-mortem fires on objective triggers. The **stale `externalDispatch.enabled` gate on shape's consult dispatch is deleted** (consult has been ungated since 2026-07; the flag governs only imagery/uiproto egress and its shipped default stays `false`). Shape's chat return gains a required **`fidelity:` line** (honored/narrowed/dropped dispositions + RIM outcomes — the reframing now appears where the PO actually reads), and a `dropped` directive requires a **this-stage ratification question**, never just a citation of an earlier answer.
- Both trees (Claude `/wf` + Codex `$wf` dialect: chat-numbered-list questions, `_timestamp.md`/`_subagents.md` refs, codex's own augmentation-plan wording preserved through the renumber). New drift-guard suite `tests/unit/skills/intake-shape-hardening.test.mjs` (17 tests, both trees + schema round-trips + hook fixtures). Schema: `appetite`, `review-scope-confirmed`, `charter-scenario`, `none-declared` ledger forms, `po-ratified` on charter entries. Gates: `npm test` 636/0/2; `npm run verify` 51 pages stamped v9.136.0; `npm run verify:codex` parity OK (191 files, shared buildId `a8394bad6705`); `build` + `sync:codex` run.

## [9.135.0] - 2026-07-14

### Changed — consult auto-invokes on objective triggers, not self-graded discretion

Analysis of real `/wf` sessions found `consult` almost never self-fired: across the lifecycle it was authored as an advisory blockquote gated behind subjective self-assessment ("whenever the plan carries real risk", "for borderline verdicts", "when clearly valuable"), and two stages (shape, handoff) explicitly said "otherwise just offer it." A model optimistic about its own just-written work rarely grades that work "risky" or "borderline", so the second opinion got surfaced to the user as a next-step suggestion instead of being run. This release replaces discretion with **objective triggers the stage has already computed**, and decouples free-CLI liberality from paid-fan-out restraint.

- **Objective triggers per stage.** `plan` fires when the slice touches concurrency / auth / data-migration / money / external-API, or the plan carries any `## Unknowns` entry, or any `intent-risk` (RIM) is `carried`, or appetite ≥ medium. `review` fires whenever `verdict: ship-with-caveats` (the verdict *is* the trigger) or a blocker was fixed in-loop and flipped to ship. `verify` fires whenever any AC is met by *inference* rather than direct observation, or any AC is deferred. `shape` fires on a new capability / observable surface / >1 slice / carried RIM. `handoff` fires on any open review finding / security-or-observable surface / carried RIM. `design` fires when the direction chose among options, adds a new interaction pattern, or left a visual-direction gate open.
- **Removed the two "just offer it" punts** (shape, handoff) — those stages now auto-invoke like the rest.
- **Cost caution rescoped to provider choice, not frequency.** The free subscription CLIs (`codex`/`claude`) cost nothing per call, so the model fires them freely at the designated gates; "sparing" now governs only the paid REST oracles (`gemini`/`openai`/gateway), which are still never fanned out unattended. `consult/SKILL.md`, the `auto`/`yolo` drivers, and each stage's blockquote were realigned to this framing.
- Both trees (Claude `/wf` + Codex `$wf` dialect; `yolo` is Claude-only). Docs-only behavior change — no schema, hook, or runtime surface touched. Gates: `npm test`; `npm run verify` (51 pages stamped v9.135.0); `npm run verify:codex` parity OK; `build` + `sync:codex` run.

## [9.134.0] - 2026-07-13

### Added — `/wf status advise`: cross-slug sequencing across the whole open portfolio

The dashboard shows *state* (here are your open workflows) and `/wf status <slug>` routes *one* slug to its next command — but nothing reasoned *across* slugs to answer "given everything open, what should I do next, in what order, and what should I stop doing." `advise` is that missing portfolio-level counterpart to a single slug's `## Next`.

- **A new `advise` mode of `status`** (not a new key — the 21-key roster is untouched). `/wf status advise` reasons across every non-terminal workflow; `/wf status advise <branch|pr#N>` scopes to one branch's roster; `/wf status advise fast` drops to Tier-0 (frontmatter only). Read-only and route-don't-act: it recommends commands (including `/wf close`), never runs them, and writes no artifact of its own — advice is time-sensitive, so it stays a chat render (a persisted plan goes stale the moment you act on it). Its only write is the shared Step -1 `INDEX.md` reconcile.
- **A constrained sort, not a heuristic.** HARD constraints fix order (dependency edges, same-branch footprint collisions, blocked slugs); SOFT priorities rank within them (steer.md priority → proximity-to-done → carried-risk-paid-soonest → decay → effort-left); and a **WIP pass** surfaces what to *stop* (stale slugs nothing depends on become close-or-commit decisions). Tier 1 reads each slug's `02-shape.md`/`04-plan-*.md` to build the dependency/collision graph.
- **Seeks code truth on demand (Tier 2).** When the artifacts don't settle a suspected edge — overlapping module footprints, or a "needs X" with no clear producer — advise goes to the codebase, scoped to the one question (Glob the shared paths, `git log` ownership, Grep the symbol, `git diff --name-only base...branch`), and cites the result as evidence. Broad drift is handed off to `/wf status <slug> deep`, not chased inline.
- **Output** leads with the single highest-leverage move, then the ranked plan, blocked set, decisions, carried risk, and sequencing notes — every row with a one-line rationale so the ranking is auditable, each next-command chaining into `/wf auto`/`yolo`. Steering (steer.md) is honored as a cross-slug priority overlay, with the tradeoff stated out loud when it reorders proximity.
- Both trees (Claude `/wf` + Codex `$wf` dialect, codex offers only `$wf auto`). Gates: `npm test` 636/0/2; `npm run verify` 51 pages stamped v9.134.0; `npm run verify:codex` parity OK (191 files, shared buildId `bb01be515d4b`); `build` + `sync:codex` run.

## [9.133.0] - 2026-07-13

### Fixed — doc-site drift reconciliation (DOC-SITE-DRIFT-AUDIT-2026-07-13) + observability artifact types now schema-validated

Follow-up to v9.122.0. A fresh six-cluster drift audit reconciled `docs/site/**` against source after the nine releases (v9.124.0–v9.132.0) that shipped with no doc pass, and closed the ground-truth schema gap the audit surfaced: the `/wf observability` router wrote artifacts the schema didn't admit.

- **Doc-site reconciliation.** The `/wf observability` router is now taught as the real **21st key** everywhere (was still described as "not a key, an augmentation" on five pages; four pages still said "20 keys"). `whats-new.html` backfilled with all nine missing entries (v9.124.0–v9.132.0; the body had frozen at v9.123.0 under a v9.132 brand). Two site-wide count drifts corrected: review dimensions **33 → 34** (the v9.129 `intent-fidelity` dimension, added to the review page's list) and hooks **7 → 8** (the v9.125 `seed-memory` SessionStart hook, now documented with its own row/subsection). Schema pages gained the intent-fidelity frontmatter fields (`charter`, `intent-risks`/RIM, `evidence-quality`, `unproven-integrations`, the open-intent-risk handoff gate). Plus precision fixes: `3·slice` (not `3·design`), slice-scoped `close`, `adopt`/`ideate` intake modes, the `diataxis`/`study-sources` skills in the install list, the v9.111 tray display-truth recovery, the `package.json` rebuild trigger, and the `instrument`/`experiment`/`benchmark` rows recast as shape-decided augmentations (not typeable `/wf` keys). Source reconciled alongside: `reference/review.md`'s dimension list/count (was `~33`) is now `34` with `intent-fidelity` listed.
- **Observability artifact types (schema).** Added `observabilityPlanFrontmatter` (type `observability-plan`, `.ai/observability.md`) and `observabilityBuildFrontmatter` (type `observability-build`, `.ai/observability-build.md`) `oneOf` branches to `tests/frontmatter.schema.json`, permissive in the `ship-plan` style (open branch; only the load-bearing spine required). Documented both in `reference/types.html`. The `/wf observability audit` ledger (`.ai/observability-audit.md`) is intentionally **not** a schema `type` — it is a `kind: observability-audit` accumulating ledger (like the `ship-plan` audit ledger / `po-answers.md` / `steer.md`), documented as such.
- **Enforcement wiring.** `.ai/observability.md` and `.ai/observability-build.md` are now project-level managed artifacts in `lib/hook-utils.mjs` (`isProjectContextMarkdownPath` + `projectContextPathInfo`), so `pre-write-validate` checks `schema`+`type` (no slug required — the slug-less build record passes) and `post-write-verify` deep-validates them against the schema. The path regex `\.ai\/observability(?:-build)?\.md$` deliberately **excludes** the kind-keyed `observability-audit` ledger so it is never schema-gated. Six regression assertions added to `tests/unit/hooks/hooks.test.mjs` (plan/build happy-path, wrong-type hard-block, ledger exemption).
- Gates: `npm test` 636/0/2; `npm run verify` 51 pages stamped v9.133.0; `npm run verify:codex` parity OK (191 files, shared buildId); `npm run verify:runtime` OK. Both trees; `build` + `sync:codex` run.

## [9.132.0] - 2026-07-13

### Added — the `/wf observability` router: a language-agnostic, consultative observability architect

Full build of `docs/internal/OBSERVABILITY-ROUTER-PLAN.md` (waves W1–W5) in one release. Promotes the orphaned, Node/TS-only `setup-wide-logging` command into a project-level `/wf` **router** — the 21st key (Codex 20th; `ship-plan` and `docs` are the sanctioned non-stage router precedent). It fills the real gap: `augment/instrument` is per-change (writes a *plan*); nothing owned the **project-wide** observability *foundation*.

- **W1 — the router.** New `observability` key in both `wf/SKILL.md` dispatchers (Claude 20→21, Codex 19→20) — dispatch table, argument-hint, Step 0.5 router-exclusion, resolution-rule roster, and a thin `reference/observability.md` cloned from `ship-plan.md`. Sub-keys `init | build | audit` (no `edit` — amend the contract by hand in v1).
- **W2 — `init` (the consultative core).** Extends `ship-plan init`'s discovery→hypothesis→confirm with a **deep, language-agnostic observability inventory** (logging/metrics/tracing/error-tracking/product-analytics + existing collector/dashboard/IaC config, across every runtime present), a **ship-plan read** (tailors the backend to the real deploy target), and a **consult** over the real forks (schema, sampling, PII, backend platform [self-hosted OSS / vendor / cloud-native], pipeline, dashboards, provisioning ceiling). Writes a decisions contract `.ai/observability.md` (Blocks A–H) — no code, no infra, STOP-on-exists.
- **W3 — `build` (four output classes).** Realizes the contract: (1) **emit code** as idiomatic multi-language adapters (Node the reference adapter; Go/Python/JVM/Rust/.NET their own, unknown stacks a `# TODO:` skeleton — never four hardcoded TS blocks); (2) **pipeline config**; (3) **backend/IaC**; (4) **dashboards-as-code** that query the wide-event schema. Inherits `ship-plan build`'s no-overwrite / minimal-diff / trace-insertion rules and its remote-mutation gating. Hard safety rails: **never enters a vendor credential**; every remote/billable step is confirm-gated with a print-only fallback; respects the contract's `provisioning.ceiling`.
- **W4 — `audit`.** Read-only soundness sweep cloned from `ship-plan audit`: seven lenses (`dark-path-coverage`, `schema-consistency`, `pii-and-redaction`, `sampling-soundness`, `one-event-discipline`, `pipeline-and-backend`, `dashboard-coverage`), refute-before-report, accumulating ledger `.ai/observability-audit.md`, routes each finding to its fixer.
- **W5 — dissolve + de-JS + boundary.** Deleted the standalone `commands/setup-wide-logging.md` and the Codex `setup-wide-logging` skill; added a redirect in both `SKILL.md`s (`setup-wide-logging` → `/wf observability build`) and updated both manifests + READMEs. `augment/wide-event-observability.md` now **leads with a language-agnostic core** (the concept + a stack-neutral field vocabulary + a per-language adapter table) with the Express/React sections demoted to *one reference adapter* — the shared doctrine no longer re-injects JS-centrism. `augment/instrument.md` states the foundation-vs-per-change boundary both directions and, when `.ai/observability.md` exists, designs against its Block-A schema + Block-E pipeline.
- Gates: `npm test` 636/0/2; doc-site 51 pages stamped v9.132.0; codex 23/23; `verify:claudisms` + `verify:no-legacy` clean; runtime parity OK (191 files, shared buildId). Both trees; `sync:codex` run. **House-rule note:** the intent-fidelity plan's "stay at 20 keys" is deliberately excepted here — a project-level router is not a lifecycle stage or a mode of one, and routers are the sanctioned exception.

## [9.131.0] - 2026-07-12

### Added — the meta-loop: knowledge compounding beyond one repo (INTENT-FIDELITY R5, final)

Release 5 (last) of `docs/internal/INTENT-FIDELITY-HARDENING-PLAN.md` (wave W12) — deliberately last, shaped by R1–R4 field experience. This closes the full intent-fidelity program: the plugin can now improve itself, with the user as editor.

- **W12.1 — global solutions corpus.** New `solutions.globalDir` config (default `null` = disabled). `plan`'s reuse scan reads a **user-level** corpus alongside the repo's `.ai/solutions/` (the repo corpus wins on conflict). `retro` may propose promoting a repo lesson to the global corpus — **always user-confirmed, never automatic** (privacy: repo lessons can carry project specifics); the global dir stays local and is never synced by the plugin.
- **W12.2 — retro → plugin-backlog channel.** `retro` classifies each lesson `about-the-project` vs `about-the-workflow`; workflow lessons (things about `/wf` itself) append to a user-reviewable `plugin-feedback.md` in the global dir — the channel by which the workflow improves the workflow, which the waypoint analysis performed by hand.
- **W12.3 — deep retro (opt-in, Claude-only).** `/wf retro <slug> deep` mines the repo's session transcripts (`~/.claude/projects/<repo>/*.jsonl`) for decision moments — the grounding method that surfaces "I'll mirror it exactly"-type beats no artifact recorded. Heavy and runtime-specific; opt-in only, never default. The Codex mirror frames it honestly: transcript mining is Claude-only, so a Codex `deep` run falls back to an artifact-only deep pass.
- `solutions` added to `DEFAULT_SDLC_CONFIG` + `sdlc-config.schema.json` (round-trip tested); retro/plan prose both trees. `verify-claudisms` clean.

**Intent-fidelity program complete (R1–R5, v9.127.0–v9.131.0).** Together with the YOLO evidence-integrity phases (v9.126.0 + the merged R2), `/wf` now has the upward-traceability instruments it lacked: an intent-risk ledger and charter that force ambient reframings into written, gated decisions; evidence-rung labelling with a mock-evidence hard-block; a decision taxonomy that keeps intent-bearing calls out of autonomous policy; an always-on intent-fidelity review dimension; yolo charter checkpoints; and a compounding knowledge corpus.

## [9.130.0] - 2026-07-12

### Added — charter, scenario harness, and yolo fidelity checkpoints (INTENT-FIDELITY R4)

Release 4 of `docs/internal/INTENT-FIDELITY-HARDENING-PLAN.md` (waves W8, W11) — the largest new concept, landed once R1's ledger vocabulary and R3's taxonomy were field-tested. Where W1/W2 track the negative space (risks, narrowings), the charter gives the intake's **positive commitments** identity, citations, and a runtime check.

- **W8.1 — the charter (`charter:` frontmatter, new).** Intake distils **3–7 falsifiable-by-code commitments** ("the model decides whether and what to probe in the interview") into `00-index.md` — deliberately few; a charter that restates the whole intake is boilerplate. Each `{id: C1.., commitment, source, status: honored|at-risk|broken}`. RIM adjudications may name the charter ids they protect; the intent-fidelity dimension checks its question 1 per-id. The dashboard renders a charter chip beside the RIM chip (byte-stable when absent). Compressed lifecycles carry no charter.
- **W8.2 — core-loop scenario harness.** When the intake's Restated Request contains a numbered core loop, `shape` authors a `## Charter Scenario` — the loop as ONE scripted end-to-end scenario with an observable checkpoint per step. `slice` gives the visible-milestone and final slices a standing AC ("charter scenario executes through step N"); `verify` runs it as interactive verification on the same ladder rungs, subject to first-light — a slug can never finish with the scenario never having run against reality. (The waypoint vending-machine would have failed step 2's checkpoint — "probe reflects the stated goal" — at the milestone, days early.)
- **W8.3 — constraint precedence.** An NFR that could conflict with a charter commitment carries `yields-to: C1` or `outranks: C1 (PO-ratified)`; an unranked conflict is a PO question. `plan` must quote the ranking when an NFR is a mechanism rationale — citing an unranked NFR against a commitment (waypoint's <3s → single-call FSM) is intent-bearing.
- **W11.1 — yolo fidelity checkpoints + decision digest (`workflows/yolo.js`, Claude-only).** Every 3 slices, a cheap read-only checkpoint subagent reads the charter + recent implement artifacts and judges each commitment honored / at-risk / broken against the **code**; a `broken` commitment is a HARD-STOP (`stoppedAt: 'charter-checkpoint'`). End of run, `outcome.decisionDigest` groups every autonomous decision by W4 class — an `intent-bearing` stamp on an autonomous record is surfaced as a should-have-been-a-stop. New pure helpers `decisionDigest` + `charterCheckpoint`; `orient` now captures the charter. `yolo.md` documents both with new `Charter:` / `Decisions:` hand-back anchors.
- **W11.2 — mid-build discover checkpoint.** When a `severity: high` RIM's visible-milestone slice lands clean, `auto` asks whether to run a read-only `/wf discover` first; `yolo` records it as a recommended next step. (Waypoint's decisive discover run just ran two days late; this schedules it.)
- Tests: 3 new `decisionDigest` cases in `yolo-gates.test.mjs` (extracted like the other pure gates), charter schema round-trip + charter-chip byte-stability + R4 prose drift guards in `intent-fidelity.test.mjs`. Codex mirrored (charter/scenario/precedence/discover); `yolo.md`/`yolo.js` stay Claude-only. `verify-claudisms` clean.

## [9.129.0] - 2026-07-12

### Added — decision taxonomy + intent-fidelity review dimension (INTENT-FIDELITY R3)

Release 3 of `docs/internal/INTENT-FIDELITY-HARDENING-PLAN.md` (waves W4, W6, W10.2, W10.3): the judgment-heavy layer, built once R1's ledger vocabulary was live. Reference-only (two new files + prose wiring), both trees.

- **W4 — decision taxonomy (`_decision-classes.md`, new, both trees).** A single-source definition of **intent-bearing** vs **implementation-detail** decisions. Intent-bearing = touches a ledgered RIM, alters/narrows a PO directive, **assigns control authority** (which component — code or the model — owns a user-facing behaviour), changes the core-loop mechanism, or drops a committed capability. The rule: intent-bearing decisions are **never** resolved by an autonomous policy — asked of the PO in a human-gated run, a stop condition in an autonomous run. A 6-example table (the waypoint control-authority inversion is example #1). `plan`/`implement` cite it and stamp autonomous records `class: implementation-detail` (an `intent-bearing` stamp is the tell); `yolo.md` gains a policy STOP row (Claude-only); `auto.md` asks at the gate; `_steering.md` may pre-ratify a *named* intent-bearing question but not the class.
- **W6 — intent-fidelity review dimension (`review/intent-fidelity.md`, new, the 34th, both trees).** The one dimension that validates **transitive** fidelity (code→intake) rather than local consistency. Inputs: intake's Restated Request / Known Constraints / Success Criteria, the RIM ledger, shape's Intake Fidelity table, the charter, the slice diff. Four questions: advance-or-imitate, uncovered-narrowing, **control-authority** (the waypoint check — does the component the intake assigned actually own the behaviour), vocabulary. **Always-on** for lifecycle slugs at both per-slice and slug-wide scope — joins `correctness` in the always-kept set, never suppressed by the user-focus override (Minimum raised to 4). W6.2: slug-wide review must answer the intake's Success Criteria **verbatim**. W6.3: retro drift questions.
- **W10.2 — consequence-framed questions.** For an intent-bearing decision, each option must state its **runtime consequence**, not its design label — "the model will never decide what to ask next; a fixed 5-stage script" rather than "state-machine-driven interview".
- **W10.3 — shape pre-mortem.** Before completion, a short adversarial pre-mortem ("it is N weeks later and the shipped product betrayed its intake; write the two most likely post-mortems") whose outputs seed RIM entries — the pre-mortem generates the risks the W1 ledger then forces shape to adjudicate. Consult-optional when `externalDispatch.enabled`.
- New drift guards in `intent-fidelity.test.mjs` pin both new files (both trees), the always-on wiring, the taxonomy citations, the consequence/pre-mortem clauses, and a 34-dimension roster check. Codex mirrored in native idiom (`$wf`, ask-in-chat); `verify-claudisms` clean.

## [9.128.0] - 2026-07-12

### Added — evidence-quality gates (INTENT-FIDELITY R2 ∪ YOLO F4/F5: the merged verify + hooks release)

The reconciled Step 3 of `docs/internal/INTENT-FIDELITY-HARDENING-PLAN.md` and `YOLO-EVIDENCE-INTEGRITY-PLAN.md`, governed by the frozen `docs/internal/EVIDENCE-SCHEMA-CONTRACT.md`. One combined `hooks`/`lib`/`dist` rebuild + `sync:codex` carries every lexicon and verify gate. Cures the waypoint failure where all-green evidence was invisibly mock-rung: `drainStream` matched invented stream-event names, the mocks emitted the same invented names, so 9/9 passed while every real generation returned `undefined`.

- **evidence-rung, the load-bearing field.** Every user-observable AC records the **highest** rung that produced its evidence: `live | headless | emulator-or-container | cited-mock | uncited-mock | static | n-a` (the cited/uncited split is the mock-honesty distinction — a mock with no recorded provenance is presumptively fictional). `verify.md` (both trees) authors it in the AC status table with a per-slice rollup; `00-index.md` gains an `evidence-quality:` slug rollup.
- **User-observable-mock = not met (hard gate).** A user-observable AC whose rung is `cited-mock`/`uncited-mock`/`static` is not met — climb the ladder or defer. The `verify` frontmatter carries `metric-acceptance-mock-rung` (count of such ACs), and a new **`post-write-verify` mock-evidence gate HARD-BLOCKS `result: pass` while it is > 0** (opt-out `hooks.mockEvidenceGate`). This generalizes the shipped integration-blindspot guard from "AC asserts a live integration" to *all* user-observable ACs.
- **Per-AC skip = missing evidence (YOLO F4).** A skipped gating spec (guard exit, `.skip`/`.todo`, missing env/secret, filtered out) is a missing-evidence event for the AC it gates — that AC cannot inherit the suite's green. `verify` records `skipped-gating-specs: [{spec, ac, precondition}]`; the AC-gate routes it to `blocked-runtime-evidence-missing`. (The waypoint OAuth SHIP: the one seeded-session E2E that gated the broken flow was skipped.)
- **Mock provenance + fixture-fidelity (W5.1/F5.3).** A mock emulating an external interface records `mock-provenance` ("from recollection" is illegal → `uncited-mock`); a cheap grep of the installed package for the mocked identifiers with zero hits caps the AC at `partial`; a `fixture-fidelity: checked` spot-check against the real contract (`.d.ts`/docs/one schema call) upgrades `uncited-mock` → `cited-mock`.
- **First-light + deferral stacking + mitigation wiring (W5.2/5.3/5.4).** `unproven-integrations: [{name, first-light: null}]` caps dependent ACs at `partial` until a live observation; a deferral `absorbed-by` a **third** slice is a stop, not an absorption; a shape-mandated mitigation needs an AC that exercises the wired path, not "the code exists".
- **Limitation-claim + suppression-debt lints (W3.2/W9.3).** New shared `lib/limitation-lexicon.mjs`: a `does not exist / not exposed / was removed` comment with no citation (`source:`/`node_modules/`/`repro:`/`issue:`/URL) within ±3 lines draws a warn (`hooks.limitationClaimLint`); a new `as any`/`@ts-ignore`/`eslint-disable` with no `sdlc-debt:` marker within ±2 lines draws a warn (`hooks.suppressionDebtLint`) so the existing debt lifecycle inherits it. `plan.md`/`implement.md`/`intake/update-deps.md` carry the prose rules (comments are hypotheses; recalled shapes never justify `as any` alone). Wired into `post-write-verify` (code-file branch + artifact branch); named-mechanism warn (`hooks.namedMechanismLint`) completes the W7 hook deferred from R1.
- **`needed-by`, deadlines (W9.2).** Prerequisites/deferrals gain a `needed-by: <slice>` due-date; status escalates when the consuming slice completes with the prerequisite unmet.
- New tests: `tests/unit/lib/limitation-lexicon.test.mjs` (11 cases — citation adjacency, comment scoping, mechanism ownership), a `post-write-verify` mock-gate behavior test (blocks at rung 1, passes at rung 0), and R2 schema round-trips + both-tree verify.md drift guards in `intent-fidelity.test.mjs`. Four new opt-out keys in `schemas/sdlc-config.schema.json`. Codex mirrored in native idiom; `verify-claudisms` clean.

## [9.127.0] - 2026-07-12

### Added — intent-fidelity spine (INTENT-FIDELITY R1: the upward-traceability instruments)

Implements Release 1 of `docs/internal/INTENT-FIDELITY-HARDENING-PLAN.md` (waves W1, W2, W7, W9.4, W10.1), governed by the reconciliation in `docs/internal/EVIDENCE-SCHEMA-CONTRACT.md`. Provenance: the waypoint-app drift analysis — a full-lifecycle `/wf` run, all stages green, that shipped a product structurally unlike its intake. The diagnosis: `/wf` had excellent **downward** traceability (shape→slice→plan→AC) and **zero upward** traceability (code→intake). R1 lands the transitive-fidelity spine — pure reference/prompt changes plus one renderer chip — so an ambient reframing becomes a written decision someone must own. Both trees; no hook/dist behavior change beyond the chip.

- **W1 — Intent-Risk (RIM) ledger.** Intake's "Risks if Misunderstood" prose becomes a tracked ledger: each risk gets a stable `RIM-n` id + severity, written to `00-index.md` `intent-risks` frontmatter (new schema field, mirroring the proven `runtime-evidence-deferrals` machinery). **Shape MUST adjudicate every `open` entry before it can complete** (`status: adjudicated` with a real decision + tradeoff, PO-ratified when it touches a PO directive; or `status: carried` to a named stage) — restating a risk without a decision is illegal, and a shape leaving any RIM `open` may not write `status: complete`. `status.md` deep-mode renders the ledger and flags open-after-shape as an inconsistency; `recap.md` digests it; **`handoff.md` and `ship.md` HARD-BLOCK on any `open` RIM** and surface `carried` ones. `plan`/`implement`: a decision touching a `carried` RIM is intent-bearing, never auto-resolved. Renderer: an intent-risks chip beside the status/stage chips (byte-stable when the ledger is absent).
- **W2 — scope-of-authority + Intake Fidelity table.** `_question-craft.md`: a PO answer decides **only the question it was asked** — foreclosing an approach (a vendor, a library) does not silently drop the requirement it served; the stage must show the requirement is still met or ask a follow-up, and answers record an explicit `scope:` line. `shape.md`: a required `## Intake Fidelity` table — one row per intake directive with disposition (honored/narrowed/dropped) and **authority**, where a `narrowed`/`dropped` row must cite a scope-covering PO answer, making an over-read narrowing visibly illegal.
- **W7 — named-mechanism rule.** In `shape.md` and `slice.md`: any architectural mechanism named in an AC, verification method, or test line (state machine, scheduler, queue, cache, pipeline, orchestrator, controlling regex) must exist as a named decision in the artifact body — a mechanism that enters only through a test method is a control-authority decision smuggled past adjudication.
- **W9.4 — adoption-matrix reconciliation.** Slug-wide review mechanically checks every shape `USE` row against a real production usage site, else a MED "committed and abandoned" finding; `retro.md` gets the matching question.
- **W10.1 — chat-return Deltas line.** Stage-completion returns lead the receipt with a `Deltas:` line — directives narrowed, mechanisms introduced, intent-bearing decisions pending/auto-resolved — surfacing what the artifacts already record at the one altitude the PO reliably reads.
- New drift-guard suite `tests/unit/skills/intent-fidelity.test.mjs` (both trees) pins every gate phrase; a schema round-trip validates the `intent-risks` ledger; a renderer test confirms the chip is byte-stable when the ledger is absent. Mirrored to the Codex tree in its native idiom (`$wf`, ask-in-chat); `verify-claudisms` clean.

## [9.126.0] - 2026-07-12

### Added — YOLO evidence integrity, Phase 1 (probe receipts, prior-deferral re-challenge, stage-scope clamp)

Implements Phase 1 of `docs/internal/YOLO-EVIDENCE-INTEGRITY-PLAN.md` (fixes F1/F2/F3/F6), governed by the frozen `docs/internal/EVIDENCE-SCHEMA-CONTRACT.md`. An empirical audit of 29 real `/wf yolo` sessions across 7 projects found the pointer-based driver design sound but surfaced two damage-causing failure classes — both about *how evidence claims flow between stages*, not individual subagent carelessness. Phase 1 converts the two prose "laws" `verify.md` already carries into driver-enforced structure on the Claude-only `workflows/yolo.js` orchestrator. No `verify.md`/hook/schema changes here (those are the reconciled Step 3, later); this ships with a version bump alone (yolo.js is not bundled into `dist/` and is never mirrored to Codex).

- **F1 — `POLICY.verify` now *restates* the deferral law, not a bare-excuse paraphrase.** The old `DEFER-DON'T-CANCEL` paragraph told the subagent to defer when the environment "genuinely CANNOT produce that proof (no emulator/…/credential is unreachable here)" — near-verbatim the bare phrasing `verify.md` explicitly rejects, and the last word the subagent read. Rewritten to the four-rung law: climb the constraint-resolution ladder first; **attempt before declare** (a defer-reason is invalid without a literal capability-probe command + output tail run *this* round); **never inherit** a prior artifact/slice/run's deferral (re-probe it fresh); and a **skipped/guard-exited spec is not evidence** for the AC it gates (an all-skipped sweep is `blocked-runtime-evidence-missing`, never a deferral). The same law is mirrored into `POLICY['update-deps']`.
- **F2 — probe receipts in the structured return, enforced by correction-not-gate.** Each `terminal.deferrals[]` entry now carries a `probe` field (the literal command + one-line output tail). New pure helper `probeGaps()` surfaces ac-bearing deferrals lacking a receipt (deduped across `terminal.deferrals[]` and the sibling `residual[]` — a probe on *either* copy credits the AC). `driveVerify` turns a non-empty gap into exactly **one corrective re-run** demanding the receipt (or the evidence, if the probe shows the wall fell); still receipt-less after that → HARD-STOP. Crucially, `verifyClean`'s accept condition is **untouched** — the v9.114 lesson holds: never hard-gate a converged, defect-free slice on a formatting technicality. `collectDeferrals` threads the receipt through to the `/wf ship` block list.
- **F3 — prior deferrals are re-challenged, and the pile is made visible.** `orient()` now reads the open `runtime-evidence-deferrals` (`cleared-by: null`) from `00-index.md` into `ORIENT_RESULT.priorDeferrals`; `driveVerify` (and the update-deps exec) inject a **RE-CHALLENGE** block into the verify prompt — each prior wall is a claim to re-probe fresh, never a fact to inherit (the Crumb stale-creds incident that transiently nulled 70 users' link previews). The hand-back computes `outcome.deferralPressure` (`{ open, oldestDeferredAt, repeatWalls }`) and logs the oldest wall + repeat-of clusters, so a standing pile (the bot-backend pattern: 22–24 live-voice ACs deferred run after run) surfaces in every run summary instead of hiding inside artifacts. Visibility only — no new gate.
- **F6 — stage-scope clamp.** One operating-rule line in `runStage` and `runUpdateDepsExec`: the subagent's mandate is ONLY its own stage/slice — no running other stages, no claiming completion of other slices or the whole workflow, no routes beyond what its reference returns (the Isometric overclaim: an implement subagent asserting "all 9 slices complete… Next: /wf handoff" before the gating review ran).
- **Reference + tests.** `reference/yolo.md` updated to describe the receipt/corrective-re-run, the never-inherit re-challenge, and the new `deferralPressure` hand-back anchor. `tests/unit/skills/yolo-gates.test.mjs` extracts and covers `probeGaps`, `reChallengeClause`, and `deferralPressure` (12 new cases); all pre-existing `verifyClean`/`evaluateGate`/`collectDeferrals` cases pass unchanged.

## [9.125.0] - 2026-07-12

### Added — memory-seed kernel (a minimal `/wf` rule set forced into the agent memory files)

Implements `docs/internal/MEMORY-SEED-PLAN.md`. Every SessionStart now seeds a tiny, versioned, fenced `/wf` rules kernel into the repo's agent memory files, so a fresh model working in an sdlc repo starts with the invariants that make it reach for the right tool — chiefly *ground facts in real source (study-sources), don't guess* — always in context rather than only when it happens to reach for a skill.

- **Single canonical source via `@import`.** The literal kernel lives in **`AGENTS.md`** behind a `<!-- sdlc:wf-rules vN … -->` fence; **`CLAUDE.md`** gets only an `@AGENTS.md` import fence, which Claude Code expands into context at launch. Codex reads `AGENTS.md`'s literal contents natively, so both hosts get the kernel from one source (the `@import` is Claude-only, which is exactly why the kernel must be literal in `AGENTS.md` — a dedicated third file would force duplication). The CLAUDE.md pointer is version-independent; only the AGENTS.md fence carries the version and is replaced in place on a kernel bump.
- **Owns exactly the fence.** The seeder never touches a byte outside its sentinels. It appends after existing content, no-ops when the current version is already present, and won't add a duplicate `@AGENTS.md` when the user already imports it by hand (even detecting mentions that sit only inside code blocks/spans, where the directive is inert).
- **Scoped + opt-out.** Runs only in sdlc-engaged repos (those with `.ai/workflows/`), so it never edits the memory files of an unrelated repo the plugin merely happens to be installed in. New `memory.seedRules` config (default `true`) disables it; `SDLC_DISABLE_MEMORY_SEED=1` is an env escape hatch. Fail-open throughout — a read-only repo or fs error silently skips; seeding never breaks or slows session start.
- **One-time notice.** The first insert into a repo surfaces a single `systemMessage` naming the files and the opt-out flag (gated by a `.ai/.wf-rules-seeded` marker); every later session is silent, including silent version replacements. The notice is Claude-only — on Codex the write is self-documenting via the fence comment.
- New `lib/memory-seed.mjs` (pure fence surgery + fail-open fs orchestrator) and bundled `dist/seed-memory.mjs` entrypoint, invoked on both hosts (Claude via `hooks.json`, Codex via its native SessionStart running the synced `runtime/dist/`). 19-case unit suite covers create/append/version-replace/idempotence (incl. CRLF-normalized files, so a Windows `autocrlf` checkout never churns)/opt-out/fail-open. Mirrored to the Codex tree via `sync:codex`.

## [9.124.0] - 2026-07-12

### Added — `/wf ship-plan audit` (read-only soundness audit of the ship pipeline)

A fourth `ship-plan` sub-command that asks whether the plan is *correct*, not merely present or compliant — the question none of its three neighbours cover. `ship-plan build` trusts the plan as ground truth (*"what it says is right"*) and mutates the repo to match it; the handoff/ship readiness pre-check catches only mechanical drift (a moved version file, an unplanned secret); `ship` just executes. So a plan can be fully compliant, drift-free, and still quietly wrong — e.g. a `tag-on-main` release whose version bump runs *inside* the tag-triggered workflow, so every tag is cut from the pre-bump commit and ships the old version. `audit` is the adversarial reasoning pass built to catch exactly that.

- **Read-only, route-don't-fix.** Never edits the plan (that is `edit`), never mutates a workflow or remote setting (that is `build`), never ships. The only file it writes is its ledger.
- **Full parallel fan-out, always.** One adversarial reviewer per lens on every run — `plan-soundness`, `release-safety`, `ci-correctness`, `secrets-and-permissions`, `supply-chain`, `rollback-realism`, `version-integrity` — each refuting its own candidates before reporting, with a second refutation on blockers/highs before they land. Each lens reasons across all three targets: the plan, the built pipeline, and the release-relevant codebase.
- **Accumulating ledger** at `.ai/ship-plan-audit.md`: re-runs dedupe by a stable finding id and merge in place, findings that disappeared flip to `resolved` (never silently deleted), nothing is overwritten. The verdict is `sound` / `ship-with-caveats` / `unsound`.
- **Routes** every open finding to its sanctioned fixer — `/wf ship-plan edit <block>` (plan defect), `/wf ship-plan build` (pipeline gap), `/wf intake fix` (release-relevant codebase), or `/wf review sweep pre-merge` for deep code-correctness beyond the release surface, which `audit` deliberately does not own.
- Wired into the `ship-plan` router (`skills/wf/reference/ship-plan.md`) and the `/wf` dispatcher row (`skills/wf/SKILL.md`). Light discovery pointers added from `ship-plan build`'s next-steps and the readiness pre-check (when `plan-stale` fires, it may suggest a soundness pass). Documented in `how-to/author-ship-plan.html`. Mirrored to the Codex tree in its native idiom — `$wf`, effort-tiered `explorer` children in waves of ≤6, ask-in-chat triage.

## [9.123.0] - 2026-07-12

### Fixed — `/review` reframed as the `/wf review` key (it is not a standalone command)

Follow-up to v9.122.0. The standalone `/review` skill was folded into `/wf review` back in v9.98.0 (`skills/review/` deleted; no `commands/review.md`), so `/review` is no longer an invocable command — yet the plugin/marketplace descriptions and several reference pages still advertised "Two commands — `/wf` and `/review`." Reframed the whole surface to a single command:

- **Manifests.** `plugins/sdlc-workflow/.claude-plugin/plugin.json` and the `.claude-plugin/marketplace.json` `sdlc-workflow` entry now describe **one command — `/wf`** (20 keys), with code review as the `/wf review` key.
- **Doc-site.** `reference/commands.html`, `reference/skills.html`, and `reference/review.html` no longer present `/review` as a second top-level command: review is the `/wf review` key (workflow stage on a slug, or ad-hoc with a dimension/sweep). Every `/review <arg>` invocation example is now `/wf review <arg>`; retired-command *references* keep the historical `/review` name. Also corrected a **false auto-invoke claim** — `/wf review` does NOT auto-invoke (the `/wf` skill is `disable-model-invocation`); auto-invocation is a property of the support skills (`consult`/`diataxis`/`study-sources`) only.
- **Codex.** `plugins/sdlc-workflow-codex/README.md`'s standalone `$review` row relabeled `$wf review` (the review key of `$wf`, not a standalone command).
- **Claude `README.md`** already repointed its dead `skills/review/SKILL.md` link in v9.122.0.

Doc-site + manifest-description content only; `dist`/buildId move only from the version-string embed. Codex mirror regenerated via `sync:codex`.

## [9.122.0] - 2026-07-12

### Fixed — doc-site drift reconciliation (DOC-SITE-DRIFT-AUDIT-2026-07-12)

Implements the same-day doc-site drift audit (`docs/internal/DOC-SITE-DRIFT-AUDIT-2026-07-12.md`), which found `docs/site/**` had accumulated ~33 releases (v9.89→v9.121) of drift since the 2026-06-20 pass — retired surfaces still taught as live, ~15 shipped features undocumented, schema-field gaps, and broken glossary anchors. ~52 findings applied across ~54 files:

- **Retired surfaces de-taught.** The sidebar's `↳ /review` nav label (the only sidebar entry naming a retired command) is relabeled `↳ /wf review` across all 51 pages + `nav.html` + the generator's `SIDEBAR`. `reference/wf.html` is rebuilt from a stale "10 stages + 4 add-on **keys** / 18 keys" framing to the correct **20-key** surface: the four augmentation *key* detail sections collapse into one "augmentations are shape-decided, not keys" section; `handoff`/`ship`/`retro` gain their `pr#N`/branch **batch** arg-signatures; new `yolo` section; `adopt` intake mode; the ship-plan-readiness pre-check; `steer.md`; and the verify regression-test mandate. Retired-term fixes (`amend`, `craft`, `init-ship-plan`-as-stage, augmentation-keys, standalone `/review`) swept across `how-to/` (use-design, close-workflows, author-ship-plan, use-augmentations, run-a-release), `orientation/mental-model`, `choose-a-command`, and `explanation/augmentations-model` (which taught the fully stale "an add-on is a command you run" model).
- **`whats-new.html` backfilled** v9.90→v9.122 (was frozen at v9.88 while the brand read v9.121 — the tell that triggered the audit).
- **Broken anchors (E1).** `reference/glossary.html`'s `<dt>` terms had zero `id=` attributes, silently breaking 17 cross-page links; added all anchors + a new `Handoff` entry (fixes a latent `#handoff` link the audit itself missed). Also corrected the `/wf design` sub-command count (20), the intake-mode count (nine, incl. `adopt`), and the `/wf review` framing.
- **Schema pages.** `00-index`/`08-handoff`/`09-ship-run` schema pages gained the missing frontmatter fields (`ship-plan-readiness`, `steering-honored`, batch `handoff-scope`/`handoff-lead`/`readiness-via`/`pr-readiness-verdict`/`ship-scope`/`shipped-via`, `revisions`, `provenance`, `adopt`), and the two inverted descriptions (`selected-slice-or-focus` priority, `plan-version-at-run` reads the integer `plan-version` counter) are corrected.
- **Reference coverage** added on skills (`study-sources`, restored `diataxis`; five non-`wf` skills), hooks (seven, incl. the two `leak-guard-*` guards + Grok/Cursor `normalizeHookPayload`), types/artifacts (`solution`, `ship-rollback`, the narrative `## The <Stage>` section), review (accumulating ledger + `pre-existing`), serve (branch grouping, `skipped-not-git`, `hub.lock.takeover`), tray (running-process self-heal + heartbeat + `SDLC_DISABLE_TRAY_HEAL`), build-and-dist (seven hooks, corrected `hooks:install`, `sync:codex`), faq (git precondition), and branch-strategy (`planned` liveness state).
- **Ground-truth + hygiene.** `skills/wf/reference/_fragment-authoring.md` Step F1 rich-tier list reconciled to `hooks/post-write-verify.mjs` `RICH_TIER_TYPES` (both trees); `README.md`'s dead `skills/review/SKILL.md` pointer repointed to `skills/wf/reference/review/`; `sunflower-view.md` (dead plan link, nonexistent `--path` flag, 11→14 fragment-type count); `docs/site/README.md` page count 42→21; deleted the two non-functional session-bound `_apply_*.py` scripts; added `docs/site/.gitignore` for the nested `.ai/_view/`.
- **Three audit false-findings verified against source and deliberately NOT applied:** the glossary/augmentations `rca`-vs-`profile` "contradiction" (the `augmentation-type` enum genuinely is `[benchmark, experiment, instrument, rca]` while shape's `augmentations-needed` genuinely is `[…, profile]` — two different valid lists); the "dead" `.github/workflows/sdlc-build-freshness.yml` CI reference (it exists at the repo root); and `craft` in the v9.82 changelog entry (correct as history).

Doc-site + reference-doc content only; `dist`/buildId move only from the version-string embed. Codex mirror regenerated from source via `sync:codex` (doc-site is in the shared runtime payload); `_fragment-authoring.md` mirrored by hand (skills tree is not in the payload).

## [9.121.0] - 2026-07-12

### Fixed — "no display" is a boot-mode choice, not incapability: headless recipes for android / ios / desktop

A common false verify failure — most visible under `/wf yolo`, where stages run as background-workflow subagents with no attached desktop — was the runtime adapters treating **"no display"** as a terminal wall. The Android bootstrap booted the emulator *windowed* (`emulator -avd <name>` with no `-no-window`), so a subagent, SSH, or CI host with no display never reached `sys.boot_completed`; the agent then recorded "no emulator/device" and deferred (or the AC went unmet) — even though the device-free rungs and a **headless** emulator were both reachable. The plugin's own "climb the ladder before deferring" discipline was being short-circuited by a boot flag.

The fix makes **headless the default** across every display-dependent adapter in `runtime-adapters.md` (both trees):

- **Android** — bootstrap boots with `-no-window -no-audio -no-boot-anim -gpu swiftshader_indirect`; screenshots prefer `adb exec-out screencap -p` (reads the framebuffer, no window, no `/sdcard` round-trip); the constraint-ladder rung and remediation hints now separate a **no-display** miss (re-boot headless) from the genuine wall (`emulator -accel-check` shows no KVM/HAXM/WHPX nested virtualization).
- **iOS** — clarifies that `xcrun simctl boot` brings up the simulator *runtime* with no window and `simctl io booted screenshot` reads it directly; `open -a Simulator` is display-only and skipped headless. The real wall is a missing simulator *runtime*, never a missing display.
- **Desktop** — names the Linux virtual-framebuffer path (`xvfb-run -a …`) for Electron/Playwright, and marks a native macOS/Windows GUI session as the genuine wall; adds a `cannot open display` remediation hint.
- **Constraint-resolution ladder** — a new general clause makes the rule reusable: for any headless-capable adapter, **"no display" is a lawful defer-reason only after the adapter's own headless boot mode has been attempted and its probe output recorded.** Attempt-before-declare applies unchanged — the headless invocation *is* the probe, and the wall it may expose is missing hardware acceleration, never the missing window.

Reference-doc-only change (no `lib/`/`dist` behavior); `dist`/buildId move only from the version-string embed. Codex mirror regenerated from source (parity preserved: only the 5 known token-sub hunks differ).

## [9.120.0] - 2026-07-11

### Added — `steer.md`: per-workflow standing instructions every stage honors

Adds a durable, asynchronous way to steer a workflow between gates. Until now the human's only influence points were stage gates (`AskUserQuestion`) and re-running a stage; mid-run guidance like "don't touch the config loader — it's being rewritten" or "prefer the queue approach" had nowhere durable to live (hand-editing artifacts read as *drift*, chat instructions evaporated at the next session or sub-agent boundary). Now an optional user-owned **`.ai/workflows/<slug>/steer.md`** — free prose, no frontmatter, no schema — carries standing constraints, preferences, and vetoes, and **every stage reads it at Step 0 and honors it.**

The contract is single-sourced in a new **`reference/_steering.md`** (both trees), cited by a compact block in every stage entry point (the 16 top-level stages, `intake/default.md` + the shared `intake/_intake-context.md`, and the `ship` announce/rollback phases). It defines five obligations: **read** at Step 0 (absent file → no steering, no noise); **precedence** (live user > `steer.md` > stage defaults, and steering *never* overrides a MANDATORY gate — a violating entry is surfaced, not obeyed); **conflict** via `AskUserQuestion` rather than silent ignore-or-obey; **acknowledge** what was honored in a new optional `steering-honored:` frontmatter list; and — load-bearing — **propagate** the relevant entries into every sub-agent prompt, since sub-agents never re-read the workflow directory. Stages never author or edit `steer.md` (they may transcribe a chat-dictated entry verbatim).

Interactions: `/wf yolo` gains a policy row and precise-prose paragraph — in an unattended run steering is the user's *only* voice, so a steering **veto** outranks every auto-resolve default and a lawful action that would cross it is a HARD-STOP; `/wf status <slug> deep` reads `steer.md` as **signal, not drift** (only a stage artifact *contradicting* an entry is a finding); `/wf recap` surfaces active steering in one line; and `/wf retro` may promote a steering entry that recurs across workflows into the `.ai/solutions/` learnings corpus (durability filter intact). `steer.md` joins `po-answers.md` on the hooks' prose-exempt path (`isProseLogPath`), so the frontmatter gates never demand a schema of it — the only `lib/` touch, carried by the dist rebuild.

New drift-guard test (`steering.test.mjs`) enforces the single source the same way the External Output Boundary guard does; two hook tests cover the `steer.md` prose exemption. Implements workstream W6 — the final piece of the feedback-loops & hardening plan.

## [9.119.0] - 2026-07-11

### Added — `/wf handoff` + `/wf ship` are ship-plan aware

Both release-facing stages now run a shared **ship-plan readiness pre-check** before they commit to their work — handoff before it declares a PR ship-ready, ship before it starts the irreversible 13-step release — so a missing or drifted `.ai/ship-plan.md` is caught early instead of dead-ending the release. The check does three things: detects a **missing** plan, detects **drift** between the plan and how the code actually ships, then **gates**. Per the plan-as-contract discipline it **routes, never edits** — a fix STOPs with the exact `/wf ship-plan init` (create) or `/wf ship-plan edit` (amend the named block) command; the only non-route outcome is an explicit, recorded, per-run acknowledgement to proceed on known drift.

Drift detection spans three signal groups: **version-sources / secrets / workflow files** (plan paths that vanished, new version-bearing manifests, `${{ secrets.X }}` used in workflows but absent from the plan, release-workflow files missing or newly added); the **release-relevant change surface** of the packaged diff (`.github/workflows`, Dockerfiles/IaC, dependency manifests, or a migration with no matching rollback playbook); and a **staleness heuristic** (≥5 pipeline/manifest commits since the plan was last updated). Each finding names the ship-plan block to amend. Both stages gate but never dead-end: ship offers create/cancel (it cannot run planless), handoff can mark shipping **external** (`not-applicable`), and drift can be **acknowledged** per-run.

New shared single-source reference `_ship-plan-readiness.md` (both trees), cited from `ship.md` (Step 0.4) and `handoff.md` (step 6.7) and guarded by the shared-reference drift test; new `ship-plan-readiness` frontmatter field on the handoff + ship-run schemas. Reference-doc + schema change only; `dist`/buildId move only from the version-string embed.

## [9.118.0] - 2026-07-11

### Added — `/wf intake adopt`: bring already-done work into the lifecycle

Adds a **reverse-entry** intake mode for a case every other entry path ignored: the change is *already made* in the working tree and you only afterward decide it deserves recorded verification. Where `fix`/`hotfix`/`refactor` author a plan and build forward, **`adopt` reads the current working-tree / branch diff and reconstructs the record backward** — `01-adopt` (intake) → `02-shape` → `03-slice` → `04-plan` → `05-implement`, all stamped **`provenance: adopted`** so no downstream stage or pattern-miner mistakes reconstruction for forethought — then lands the workflow at `/wf verify` so the standard quality tail (verify → review → handoff) runs over the adopted change. The one thing adopt authors *forward* is `04-plan`'s `## Verification Strategy` (constraint forethought still applies to environment-dependent ACs); it never writes or undoes code. A **confirm-before-write gate** presents the inferred goal / scope / slice split / ACs before any artifact is written, because a wrong inferred shape would poison every downstream stage. Adopt is standalone-only (never slug-attachable, never auto-proposed), refuses a clean or fully-published tree, and records the current branch without creating or switching one.

New mode reference `intake/adopt.md` (both trees); dispatcher, `wf/SKILL.md`, and the renderer path map (`01-adopt` → `intake/`) wired for it; new optional `provenance` field and `adopt` workflow-type added to the frontmatter schema; `01-adopt` path-placement and `provenance`-accepted tests added. Implements workstream W5 of the feedback-loops & hardening plan.

## [9.117.0] - 2026-07-11

### Added — `/wf` stages now reach for `study-sources`

Wires the v9.116.0 `study-sources` skill into the lifecycle so stages read **real upstream source** instead of working from recalled API shapes. A new **Step 0.8** in `wf/SKILL.md` declares source-study available lifecycle-wide (read-only; installed-cache-first, `.scratch/` fallback) and names the long-tail keys (`probe`, `intake fix`/`hotfix`, `shape`, `design`) that may invoke it opportunistically. Five stages gain a tailored, `/consult`-style nudge at their existing decision points: **`intake rca`** (read the dependency's real source when the symptom trail leaves the repo, before fixing a hypothesis), **`intake investigate`** (ground option feasibility in the real API, not a guessed one), **`plan`** (plan steps cite real signatures/extension points/version-correct behavior), **`implement`** (read installed source before coding against an API whose edge cases matter), and **`intake update-deps`** (when a P0/P1 changelog is `unverified` or silent, fetch the target version's source and diff the changed API into a cited migration fact). Reference-doc content only, both trees; no runtime logic change — `dist`/buildId move only from the version-string embed.

## [9.116.0] - 2026-07-11

### Added — `study-sources` skill: read real upstream source instead of guessing

New standalone, model-invocable skill `study-sources` (both trees) that grounds work in **actual dependency and upstream source** rather than recalled API shapes. A router `SKILL.md` teaches two habits — **read what's installed before you clone** (map of every ecosystem's local source cache) and **everything fetched lands in a gitignored `.scratch/`** (never the project tree or git history) — backed by ten per-ecosystem references: `git-sources` (shallow/blobless/sparse clone recipes for any Git host), `javascript` (node_modules, pnpm/Yarn-Berry stores, `npm pack`), `python` (site-packages, sdist via `pip download`), `jvm` (Maven `~/.m2`/Gradle `-sources.jar`, decompilation fallback), `android` (SDK `sources/`, AAR unpacking, AndroidX/AOSP via cs.android.com), `go` (`$GOPATH/pkg/mod`), `rust` (`~/.cargo/registry/src`, `cargo vendor`), `dotnet` (NuGet cache, SourceLink, ILSpy), `ruby-php-swift-dart` (gems/Composer `vendor`/SwiftPM checkouts/pub-cache), and `native-c-cpp` (system headers, vcpkg/Conan, distro source packages). Read-only by contract: it fetches source to study, never builds, runs, or adopts a dependency. Codex mirror carries `agents/openai.yaml` with `allow_implicit_invocation: true`. Purely additive — no runtime logic change; `dist`/buildId move only from the version-string embed.

## [9.115.0] - 2026-07-11

### Changed — `update-deps` research must cite an authoritative changelog

`/wf intake update-deps` Step 2 (research + prioritize) now requires each web-research batch agent to ground its breaking-changes and migration-steps in the package's **own changelog or release notes** — not blog posts or Q&A — fetched in priority order (repo `CHANGELOG.md`/`HISTORY`/`NEWS` → GitHub/GitLab Releases for the target range → an official migration guide). Agents must read **every intermediate major** across the update (a 3→6 jump reads the 4.0, 5.0, and 6.0 notes, since breaking changes stack) and record the exact source URL(s) plus the highest version whose notes were actually read. A P0/P1 package with no locatable changelog is no longer assumed clean: it is marked `changelog: unverified` and recommended `hold`, because a missing changelog is a risk signal, not an all-clear. `02-shape.md` gains a `changelog-source:` + `changelog-read-through:` field per package, and **every P1 migration must cite the changelog it derives from** — an uncited P1 migration is not plan-ready and drops to Hold. This closes the audit's soft spot where changelog reading was only an emergent behavior of "web search" rather than a required, traceable, fail-closed step. Applied identically to both trees; no runtime/`dist` change (reference-doc content only).

## [9.114.0] - 2026-07-11

### Added — `/wf yolo` drives `update-deps`
- `/wf yolo <slug>` now drives a `workflow-type: update-deps` slug autonomously instead of refusing at orientation. Because update-deps does not decompose into `/wf implement` + `/wf verify` (those redirect back to intake) — its intake reference self-authors `05-implement.md` + `06-verify.md` in tier order (P0 security → P1 major+migration → P2 safe batch) — yolo wraps that self-managed execution in one subagent, resolving the Step 6 scope gate by policy (**full plan, defer failures**: drive every tier, mark a failing package `blocked` and continue), then runs the standard slug-wide review. yolo drives from the plan gate onward; readiness requires `01`–`04` complete (the human's own `/wf intake update-deps` run authors those).

### Fixed — yolo verify false-stop on residual-parked deferrals
- `verifyClean` no longer hard-stops a converged, non-substantive `partial` verify whose runtime-evidence deferral was recorded in the result's `residual[]` array instead of `terminal.deferrals[]`. The gate can only see `terminal`, so a plan-authorized deferral (e.g. a secret- or live-service-gated acceptance criterion) parked in `residual[]` was mis-reported as "did not converge." The gate now accepts the deferral from **either** array — still requiring that one is recorded, so a bare partial with nothing recorded anywhere still stops — and `collectDeferrals` surfaces residual-parked deferrals into the ship-block hand-back.

## [9.113.0] - 2026-07-11

### Added — `diataxis` documentation skill

The former standalone `diataxis` marketplace plugin (deleted in marketplace v1.139.0) is restored as a **single consolidated skill** under both trees (`skills/diataxis/`). Its seven original skills become reference docs under `references/` (tutorial, how-to, reference, explanation, readme, doc-planner, docs-reviewer); a new `SKILL.md` is an overview + quadrant router that classifies a request and loads the one matching reference. User- and model-invocable (Codex gets an `agents/openai.yaml` with `allow_implicit_invocation: true` so it isn't hidden). It is the **standalone** documentation surface — the general-purpose counterpart to the lifecycle-bound `/wf docs`, which writes docs as `.ai/` workflow artifacts. Wired into both READMEs, both `plugin.json` (keywords `documentation`/`diataxis`; codex roster back to "five independent engineering skills"), and the doc-site `reference/skills.html` in both trees.

### Removed — `refactoring-patterns`, `test-patterns`, and `error-analysis` skills deleted

All three passive knowledge skills (each a SKILL.md + 4 reference docs, plus the codex tree's `agents/openai.yaml` companions) are deleted outright from **both trees**. None were wired into the `/wf` lifecycle — no command or stage loaded them — and their generic content (AAA test structure, extract/rename/move mechanics, error-categorization taxonomies) duplicated what the model already applies unprompted; `/wf intake refactor`, `/wf intake rca`, and the verify/review gates carry the lifecycle-level discipline themselves. Skill surface is now `wf` + `consult`/`imagery`/`uiproto` (Claude) and those plus `setup-wide-logging` (Codex, "four independent engineering skills"). Reconciled surfaces: both READMEs, both `plugin.json` descriptions/keywords, `MIGRATION.md`, and the doc-site `reference/skills.html` + `tutorials/installation.html` in both trees — the doc-site rewrites also cured pre-existing drift (pages still listed the long-deleted `imagegen`, `review`, and `wide-event-observability` skills and omitted `consult`/`imagery`/`uiproto`).

### Changed — release bundles an in-flight hook-payload normalization

This 9.113.0 build was cut while a concurrent workstream's hook-portability change was live in the working tree, so the shipped `dist/` and `runtime-manifest.json` (buildId `e2f3ea33a2bd…`) incorporate it: a `normalizeHookPayload()` shim in `lib/stdin.mjs` aliases camelCase hook keys (e.g. `toolInput` → `tool_input`) so the bundled hooks read payloads from hosts that emit camelCase (Grok/Cursor) rather than silently no-op'ing. Recorded here so the release notes are not silent about compiled-in behavior; the change is otherwise owned by that workstream.

### Fixed — tray display recovers after a wedge: heartbeat display-truth, helper respawn on transition, initial-probe retry (9.111.0)

The system-tray app could show a stale status (e.g. "hub down — start it?") while the hub was in fact healthy, and never self-correct — the existing heals only caught a *cold poll* (a wedged driver whose heartbeat stops advancing), not a live driver whose *display* was wrong. The tray has two independent failure surfaces — the Node **driver** that computes health and the native **helper** that renders the menu — and each fix targets one:

- **Fix #1 — heartbeat carries display truth.** `writeTrayHeartbeat` now records the driver's last-computed `iconState`/`summary`, and `reconcileRunningTray` reaps a current-bundle tray whose stamp shows `down` while a fresh hub probe reports the hub up and settled (`heartbeatShowsDown` + `isHubHealthyEnough`, gated on `MIN_HUB_UPTIME_MS` so the legitimate hub-coming-up window is never mistaken for a wedge). The hub is probed at most once per pass and only when a `down` candidate exists, so a healthy machine pays nothing. Catches a **driver-side** probe wedge.
- **Fix #2 — helper respawn on icon-state transition.** `Tray.restart()` swaps the native helper for a clean render (its `update-menu` path handles the down→up item-count growth poorly — the frozen-display bug), without firing the driver's exit handlers that would tear the tray down. The poll loop calls it on any `iconState` change, falling back to an in-place update if the respawn can't come up. Catches a **helper-side** render wedge.
- **Fix #3 — initial-probe retry.** A freshly launched tray retries its first probe briefly before committing the initial menu, so a tray started while the hub is a beat from ready (a session start that respawns the tray and restarts the hub together) does not latch its first frame onto a transient `down`.
- **Coverage:** new unit tests pin the display-wedge reap branch + uptime gate + probe-only-when-candidate (tray-lifecycle), the `iconState` round-trip + `heartbeatShowsDown` liveness/cold/pid guards (tray-heartbeat), and the `restart()` exit-suppression via an injected spawn seam (new tray-protocol suite).

### Fixed — fresh repos self-register: viewDir-before-register, bootstrap-render-on-accept, prune grace + logging (9.109.0)

A brand-new repo could **never** become registered + rendered with the hub on its own (FRESH-REPO-REGISTRATION-FIX-PLAN, from the hello-test forensics): `hub-ensure` registered before anything created `.ai/_view`, so `validateEntry`'s realpath rejected the very first registration; any later successful registration was then reaped by the reconcile prune within one 10 s tick (no `.last-render`, empty queue) — and that prune logged only to the daemon's stdout, leaving zero on-disk trace.

- **F1 — viewDir created at the registration choke point.** `upsertRegistryEntry()` now `mkdirSync`s the view dir (and re-stamps the entry with its realpath) before validation, covering every caller — session-start hub-ensure, render hooks, heal.
- **F2 — fresh entries survive and self-render.** The hub queues one `kind: bootstrap` render when it accepts a never-rendered registration (POST accept + reload shard fold-in; gated on `.last-render` absence + an empty queue so re-registration never re-renders), and both prune paths (`pruneRegistry`, hub `reconcile()`) honor a 10-minute registration grace window keyed on `updatedAt`. The missing-backing-files arm still prunes immediately.
- **F3 — prunes are observable.** Reconcile prunes now also append to `~/.sdlc/registry.prune.log` with the arm that fired (`backing files gone` vs `no .last-render + empty queue past registration grace`).
- **F13 — registration seeds `.ai/.gitignore`** (`_view/`, `workflows/*/.locks/`) at the same choke point, append-only and idempotent, so a consumer repo never stages its own render output.
- **Codex hook diagnostics (F4/F6).** The Codex adapter gains opt-in payload capture (`SDLC_HOOK_DEBUG=1` or a `hook-debug` flag file → `PLUGIN_DATA/hook-debug.jsonl`) since rollout JSONL never records hook executions; `verify:deployment` now also versions the Codex **Desktop** bundled binary (`%LOCALAPPDATA%\OpenAI\Codex\bin\*`) and warns on PATH-vs-Desktop divergence.
- **Codex `$wf` visibility (F11).** `allow_implicit_invocation: false` hides a Codex skill entirely — explicit `$name` invocation dies too (unlike Claude's `disable-model-invocation`). Flipped to `true` across all four skills, dropped the inert `disable-model-invocation` frontmatter, and reworded the `defaultPrompt` chips to name `$wf` (bare `wf` on Windows resolves to the Firewall console).
- **Acceptance:** a new cold-start E2E (temp git repo + one workflow, real hub server, real renderer over the real wire path) fails on the old code and passes now; unit coverage pins both prune arms, the grace window, bootstrap idempotence, and gitignore seeding.
- Also folded in: adaptive question counts for `/wf shape` (20 = floor + bounded extension rule) and intake Batch B need-driven wording, both trees.

### Changed — `/wf yolo` drives compressed intake modes + RCA; forwarded-mode doc accuracy (9.108.0)

`/wf yolo`'s orientation gate previously recognized only standard multi-slice workflows: it hard-coded the `01-intake.md` filename and keyed readiness on artifact presence alone, so it wrongly bounced fully-planned compressed change-mode slugs back to `/wf intake` and mis-routed terminal analyses to `/wf slice`. Orientation now classifies the slug by `workflow-type` and drives every workflow that has a decided build.

- **Compressed change-modes now drive.** The readiness gate resolves the stage-1 intake lead from `workflow-type` (`fix`→`01-fix.md`, `hotfix`→`01-hotfix.md`, `refactor`→`01-refactor.md`, else `01-intake.md`; all `type: intake`) instead of the literal `01-intake.md`. A `fix`/`hotfix`/`refactor` slug sitting at the pre-implement gate now drives `implement→verify→review` like any standard slug. `update-deps` stays deliberately excluded (it self-authors `05`/`06`, which yolo's chain would double-author).
- **RCA is drivable (forwarded, single-scope).** An RCA's diagnosis (`01-rca.md`, `type: rca`) is its intake and it synthesizes `02-shape.md`, so `yolo` drives it from `plan` onward over a synthesized one-entry roster (no `03-slice.md` required). It honors the RCA's `recommended-next` as the review flavor (`hotfix` → the `security` rubric) without re-running intake/shape, and hard-stops only on `recommended-next: human-triage`. As a by-product, any single-scope standard workflow (a `04-plan.md` master with no `03-slice.md`) is now drivable too.
- **Terminal modes routed correctly.** `investigate`/`discover`/`ideate` (no decided build) are never routed to `/wf slice` or `/wf plan <slug>`; orientation hands back the mode's own recorded next step — each seeds a *new* `/wf intake` workflow.
- **Forwarded-mode doc accuracy.** The `implement`/`verify`/`review`/`probe` stage references wrongly described "forwarded mode" as covering both `rca` and `investigate` with a synthesized `02-shape.md`. Only `rca` synthesizes a shape; `investigate` is terminal (no shape until a downstream `/wf intake` authors one). Corrected across both plugin trees (8 citers each). `/wf yolo` and its workflow script are Claude-only (built on the Workflow tool) and are not mirrored to the Codex tree.

### Changed — Codex remediation: host provenance, claudism cleanup, hook modernization (9.107.0)

Executes `plugins/sdlc-workflow-codex/docs/internal/CODEX-REMEDIATION-PLAN.md` (Phases 0–7). Main-tree changes ride this release; the Codex tree ships in the same commit as plugin `9.107.0` — version-parity with the Claude plugin from here on (was 0.6.0/0.1.0 drift).

- **Host provenance (main tree).** Render-queue `enqueuedBy.host` is now env-derived (`process.env.SDLC_HOST || 'claude'`) in both writer hooks (`hooks/render-on-artifact-write.mjs`, `hooks/session-start-orient.mjs`), matching the existing `lib/hub-lifecycle.mjs` pattern. The Codex adapter (`hooks/_adapter.mjs` `codexHostEnv()`) now sets `SDLC_HOST=codex` + `SDLC_HUB_STARTED_BY=codex` on every runtime spawn, so Codex-originated hubs and render work stop reporting as Claude-started. Claude-side behavior is byte-identical when the env is unset (new render-queue test covers both defaults).
- **Schema `$id` de-branding.** `tests/frontmatter.schema.json` and `schemas/sdlc-config.schema.json` `$id` moved from `anthropic.com` to the repo's own namespace (nothing dereferences the URL; synced into the Codex runtime payload).
- **Docs site.** Landing page gains the interim Codex host-syntax note ("read `/wf` as `$wf`") and a host-neutral lede; the full generator host-syntax toggle remains a scheduled separate workstream.
- **Codex tree (plugin 0.6.0 → 9.107.0).** Manifest rewritten for the real 8-skill/19-key surface (retired-router description dropped, CLI pin restated as "hooks-GA, verified on 0.143.0", `capabilities` → documented enum, `package.json` version lockstep, version now tracks the Claude plugin). Claudism punch list executed: `/compact` (2), stale router spellings (5 files), runtime-adapters de-Clauding, five directive `AskUserQuestion` sites replaced by the new `_gate-question.md` three-rung ladder (plan-mode `request_user_input` → numbered chat question → recorded policy default), 36 Bash-timestamp mandates single-sourced into `_timestamp.md`, Claude model pins (`haiku`/`sonnet`/`Task` call) replaced by `_subagents.md` effort tiering. New hooks: modern PreToolUse `permissionDecision: deny` envelope (exit-2 kept as fallback), `SubagentStart` context injection (minimal W6 landing site: active slug + External Output Boundary), `PermissionRequest` strict auto-allow of the plugin's own runtime invocations (logged). Subagent policy: read-only fan-outs (review dimensions, verify AC groups, intake research) are parallel-by-default `explorer` children in waves of ≤6, per `_subagents.md`.
- **Codex gates.** New `scripts/verify-claudisms.mjs` (7 scan families) wired ahead of `npm test`; new `scripts/verify-deployment.mjs` machine doctor (`npm run verify:deployment`) that catches the conformant-but-inert failure mode (the legacy v8.15.0 wrapper ran for a year while the native plugin was never installed — cutover completed 2026-07-08). New `plugins/sdlc-workflow-codex/.gitattributes` enforcing LF so the synced payload's buildId reproduces on Windows checkouts (125 runtime files renormalized).

### Added — dashboard branch grouping (9.106.0)

The cross-slug dashboard (`.ai/_view/INDEX.html`) now clusters Active workflows that share a git branch under a branch header with an at-a-glance readiness chip — the visual companion to the v9.105.0 batch `/wf handoff|ship pr#N`. A reader sees which branches are ready to hand off or ship together without opening each slug.

- Slugs sharing a `branch:` (2+) render inside a `.branch-group` with a `⎇ <branch>` label, a member count, and a readiness chip derived from index-level state: `all ready — batch ship` (every member at handoff/ship/retro or shipped), `N/M ready`, `in progress`, or `N blocked` (blocked dominates). Solo and branchless slugs render as plain rows — no group chrome for the common case.
- Desktop Active section only; Recently-shipped/Closed and the mobile card view stay flat. Deterministic ordering (a group emits at its first member's position), so existing single-branch dashboards render byte-identically (all 50 renderer snapshots unchanged).

### Added — branch-scoped batch handoff/ship + revision ledger (9.105.0)

`/wf handoff` and `/wf ship` (and read-only `/wf status`) now accept a **polymorphic first argument** — `slug` | `pr#N`/`#N`/bare integer | branch name — resolved by exact existence check inside each reference (first match wins). A PR/branch argument runs **batch mode** over every slug whose `00-index.md` shares that branch, and reports which slugs are handoff-ready / ship-ready. Both trees (main + Codex mirror).

- **Batch handoff.** Builds a roster of every slug on the branch, elects a stable `handoff-lead:` slug, and prints a roster report (per-slug stage / review verdict / open blockers / fingerprint / action) **before** packaging. Ready slugs are packaged (each writes its own `08-handoff.md`); not-ready slugs are reported and skipped without aborting their ready siblings. The PR/CI machinery runs **once** on the lead — the single shared PR's body is the **union** across packaged slugs and names any not-ready slug whose commits are on the branch. `pr-readiness-verdict` is the **logical AND** across the roster (a per-slug `ready` never makes the PR ready while a sibling's commits are unreviewed); ship gates on it. Followers carry `readiness-via: <lead>/08-handoff.md`. This also fixes the old shared-branch punt: in batch scope a `branch-strategy: shared` branch now creates its one PR.
- **Batch ship.** **All-or-nothing** across the branch (merge is atomic per PR): every roster slug must be `ready` (via the lead's `pr-readiness-verdict`) and clear its runtime-evidence deferral gate, or none ship. The 13-step sequence runs **once**, owned by the lead (`ship-scope: branch`, `branch-slugs`); each follower gets a `shipped-via: <lead>/09-ship-run-<run-id>.md` pointer row and advances to shipped with no duplicate run artifact. Changelog/release-notes and the announce phase aggregate across the whole roster.
- **`/wf status pr#N` roster view.** A read-only branch view (writes nothing beyond the registry reconcile) listing every slug on the branch and which are handoff-ready / ship-ready, resolving the branch from `INDEX.md`'s `branch` column.
- **Revision ledger replaces the in-body `## Revision N` pattern.** Revisable artifacts are now **living documents**: on re-invocation the body is rewritten to current truth and the *history of why* is recorded in a reason-centric frontmatter `revisions:` ledger (`{rev, at, trigger, because, changed}`) rendered as a timeline (shared `renderRevisionLedger` in `renderers/_history.mjs`, now used by `_simple.mjs` and `plan.mjs`), alongside the verbatim `history/` snapshots. A **no-op fingerprint guard** (`handoff-fingerprint`, and the general contract) skips re-packaging an artifact whose inputs are unchanged — the mechanism that makes batch re-runs cheap. The `_additive-write.md` single-source, its five citers (intake/shape/slice/handoff/retro), and `plan.md`'s former `## Revision History` sub-modes were all migrated.
- New `revisionLedger` schema `$def` + batch frontmatter fields (`handoff-scope`/`handoff-lead`/`handoff-fingerprint`/`readiness-via`/`branch-slugs`/`pr-readiness-verdict`; `ship-scope`/`branch-slugs`/`shipped-via`). New drift-guard test `tests/unit/skills/batch-handoff-ship.test.mjs` enforces the batch machinery + ledger model in both trees.

### Changed — `/wf` skill progressive-disclosure optimization (9.104.0)

A two-round, behavior-preserving optimization of the `/wf` skill tree in BOTH trees (main + Codex mirror). Nothing was removed — no key, mode, gate, or template; text either moved behind a conditional load or was single-sourced and cited.

- **Conditional loading.** `handoff`'s GitHub machinery (CI watch, fix-subagent contract, T5.1 PR-comment triage) hoisted into `reference/_pr-ci-handoff.md`, read only when the PR/CI path is active — a local-branch handoff never loads it. `review.md` split into a 67-line entry (Step 00 + the full ad-hoc section) and `reference/review/_stage.md`, loaded only on a slug match — an ad-hoc `/wf review <dimension>` now loads ~7KB instead of ~73KB.
- **New single-source references**, each with a fingerprint drift-guard test (the `_output-boundary.md` pattern): `_fix-loop.md` (the seven fix-dispatch invariants shared by verify/review/implement-reviews/handoff), `_chat-return.md` (the leaf-side chat-return framing; also fixes two contract contradictions — `ship-plan/edit.md`'s "Return only:" and `ship/announce.md`'s missing narrative requirement), `_additive-write.md` (the snapshot→bump→append revisable-artifact contract for intake/shape/slice/handoff/retro).
- **Dedup sweeps.** The free-narrative-fragments paragraph (46 byte-identical copies restating `_fragment-authoring.md` Step F2), the chat-return framing (3 drifted dialects across 28 files/tree), the story-section register restatement (20 drifted variants across 46 copies), the consult-blockquote policy tail (36), and the conditional-inputs paragraph (14) — all now cite their canonical home. `SKILL.md`'s always-loaded tier drops its triple roster statement and two long blockquotes.
- **Prose compression.** The nine largest stage references per tree (verify, plan, review stage body, handoff, ship, simplify, implement, shape, probe) tightened 4.5–14.3% each under a strict contract — headings byte-for-byte, every step/gate/threshold/enum/template/link preserved — verified by before/after heading-inventory diffs and a cross-tree heading comparison.
- Net: main skills tree −2,304/+891 lines; Codex mirror −2,145/+786. New test `tests/unit/skills/shared-reference-drift.test.mjs` (4 tests) enforces single-source-or-fail-CI for the new shared references and the review split, in both trees.

### Fixed — renderers for the `solution` and `ship-rollback` artifact types (9.103.0)

The two artifact types introduced in 9.100.0 (feedback-loops W1/W4) shipped without dedicated renderers, so their views degraded to the plain `fallbackRender` page and the e2e acceptance run reported `no renderer for: solution, ship-rollback`.

- **`renderers/solution.mjs`.** The durable cross-workflow learning (`.ai/solutions/<category>/<slug>.md`, distilled by `/wf retro`) now renders as a frontmatter card + a promoted `category`/`status` metric row + the Problem/Learning/How-to-apply narrative. `status: superseded` tones the badge amber; `source-workflow` (slug or list) becomes the lede.
- **`renderers/ship-rollback.mjs`.** The runbook-driven reversal record (`09-rollback-<run-id>.md`, written by `/wf ship … rollback`) renders a decision/outcome metric row colored by value — the go/no-go gate and the `rollback-verify-result` (pass → green, fail → red), plus `steps-executed` / `steps-irreversible` and the reversed `run-id`.
- Both use the shared `renderSimple` base (like `close-record`); the build auto-discovers them as `dist/renderers/<type>.mjs` entrypoints, and `loadRenderer` resolves them by frontmatter `type`. The e2e acceptance run now reports `no renderer for: (none)`.

### Removed — retired `wf-meta` + `wf-docs` skills deleted completely (9.102.0)

The `wf-meta` and `wf-docs` skills — dissolved into `/wf` keys back in 9.98.0 and kept only as redirect stubs since — are now deleted outright in both trees. The grace period is over: typing the old `/wf-meta …` / `/wf-docs …` names no longer resolves to a tombstone; `/wf`'s own unknown-key handler still prints the mapping to the successor keys (`/wf status`, `/wf recap`, `/wf docs`, etc.), so callers are not left stranded.

- **Skills deleted:** `skills/wf-meta/` and `skills/wf-docs/` in both `plugins/sdlc-workflow` and `plugins/sdlc-workflow-codex` (SKILL.md + the Codex `agents/openai.yaml`). The still-live artifact-type/renderer/schema plumbing named `wf-meta`/`wf-docs` (the `00-index.md` / `01-fix.md` intake lanes and the docs pipeline artifacts, now produced by `/wf` keys) is untouched.
- **Manifest de-advertised.** `plugin.json` and the marketplace catalog no longer describe "four skill-mode routers (`/wf`, `/wf-meta`, `/wf-docs`, `/review`)" — the surface is `/wf` (the single entry point) plus `/review`.
- **Doc-site.** The dedicated `reference/wf-meta.html` and `reference/wf-docs.html` pages are removed, their sidebar-nav entries dropped from the generator, and the adjacent pagers re-stitched. Broader stale `/wf-meta …` prose scattered across tutorials/how-tos remains owned by the separate deferred doc-site content-dissolve workstream.

### Added — feedback-loops R3: semantic leak guards, advisory-first (9.101.0)

Third and final feedback-loop release — the only runtime-code slice. The External Output Boundary graduates from an *instruction* to an optional *wall*.

- **`lib/leak-lexicon.mjs`.** The internal-vocabulary lexicon is derived **from `_output-boundary.md`'s predicate**: the internal roots (`.ai/**`, `.claude/**` — `.codex/**` in that tree's copy) are parsed out of the canonical file, so the prose rule and the hooks can never disagree; the vocabulary patterns are the concrete low-false-positive tokens (`/wf <key>` command strings, `wf-<stage>` skill tokens, `NN-stage` artifact stems, the `sdlc/v1` schema tag). Bare English stage-name words ("plan", "review", "ship") are deliberately NOT matched.
- **Two new PreToolUse guards** (three hooks' scope in two entry points): `leak-guard-bash` scans the message-bearing arguments of publishing commands — `git commit`/`git tag` messages, `gh pr create` titles/bodies, `gh release create|edit` notes (never the whole command, so reading internal files is never flagged); `leak-guard-write` scans writes to public documentation paths (README*, CHANGELOG*, CONTRIBUTING*, `docs/` outside the internal roots).
- **Default OFF, advisory-first.** New `semantic` config block in `.ai/sdlc-config.json`: `{ "enabled": false, "mode": "advisory" }`. Advisory emits a systemMessage naming the matched vocabulary; `"enforce"` denies the call with the same message. The graduation gate: run advisory across real workflows and promote to enforce only at a ~0 observed false-positive rate.
- **Isolation:** both guards respect the external-model dispatch sentinel and never fire inside dispatch child processes; guard errors never break the tool call (advisory infrastructure fails open).
- Known Phase-1 limits: `--body-file`/`-F` contents are not read (the file *path* is still scanned), and the guards are wired in the **Claude tree's hooks only** — the bundles ride the shared runtime payload into the Codex mirror, but Codex-native hook wiring waits for the advisory graduation. Later hook phases stay in the semantic-hooks plan.

### Added — feedback-loops R2: knowledge compounding, repeat-deferral tripwire, ship rollback (9.100.0)

Second feedback-loop release: the corpus that makes workflows learn from each other, the tripwire that stops the same environment wall being paid twice, and a runbook-driven reversal phase under `ship`.

- **`.ai/solutions/` knowledge corpus (W1).** `retro` gains a distillation step: after the sub-agent merge it distills **0–3 durable learnings** (each must recur, be non-obvious, AND be actionable — zero is legitimate) into `.ai/solutions/<category>/<slug>.md` with a new `solution` frontmatter type (closed category set: architecture, testing, build-tooling, process, domain, gotcha, misc) plus an `INDEX.md` line, deduping against existing entries before writing (update, don't duplicate). `plan` gains the consumer: a **learnings scan** alongside the reuse scan that matches the slice's goal/scope against the index and reports a new `## Applied Learnings` section — what the plan does differently per matched learning, or an explicit "No applicable learnings found." Validation hooks treat `.ai/solutions/<category>/*.md` as schema-validated artifacts (INDEX.md exempt; no sibling-fragment demands — asserted by tests in both trees).
- **Repeat-deferral tripwire (W2g).** `plan` scans the slug's `runtime-evidence-deferrals`: when a slice is about to name an environment dependency an earlier deferral already named, the plan must either scope the harness that retires the wall or record `harness-declined: <reason>` — silence is non-compliant. `verify` contributes the signal by stamping `repeat-of: <first-occurrence>` on repeated deferrals. Cross-slug detection rides the W1 corpus (a repeated wall is a prime distillation candidate).
- **`/wf ship <slug> rollback [<run-id>]` (W4).** A new user-gated rollback phase mirroring the announce shortcut: loads the completed run's recorded steps, authors a reversal runbook with every row marked reversible or irreversible (irreversible steps — sent announcements, published packages, forward-only migrations — surface as **mitigations**, never silently skipped; version bumps are forward-fixed, not reverted), gates on an explicit Go/No-Go, executes idempotently, verifies the prior state via the plan's `rollback-verify-cmd`, and writes `09-rollback-<run-id>.md` (new `ship-rollback` type) while stamping the original run `rolled-back: true` + `rollback-artifact`. `ship-plan` Block E gains the conventions it reads (`rollback-cmd`, `rollback-verify-cmd`, `prior-artifact-retention`, `irreversible-steps[]`); without them the phase degrades to a git-level runbook and says so. Manual only — `auto`/`yolo` never trigger it; no canary auto-rollback.

### Changed — feedback-loops R1: External Output Boundary single-sourced; verify/review/plan hardening (9.99.0)

First of three feedback-loop hardening releases (the prose/reference release; the solutions corpus and ship rollback land in R2, the leak hooks in R3).

- **External Output Boundary single-sourced.** The MANDATORY boundary block — previously inlined in 64 skill files (plus one command) per tree and drifted into at least four wordings — now lives in ONE canonical `wf/reference/_output-boundary.md`, rewritten **predicate-first**: internal = anything under `.ai/**` / `.claude/**` (`.codex/**` in the Codex tree) plus workflow vocabulary, so new internal directories are covered by construction instead of by editing 64 files. Every other file carries a 3-line citation. A new conventions test (`tests/unit/skills/output-boundary.test.mjs`) fails the build if the full body reappears anywhere else or a citation link breaks — in either tree.
- **Verify fix loop: regression-test mandate.** Every Fix-triaged **code bug** must land with a minimal regression test that fails before / passes after the patch (test-first when the catching check is re-runnable); `regression-tests-added` is recorded in the artifact, and a code-bug fix with neither a test nor an exemption reason is itself a MED finding. The old "do NOT touch tests" guard inverts to "never weaken/delete a test to make a check pass".
- **Review findings gain `pre-existing: true|false`.** Determined by the diff test (flagged lines untouched by the workflow diff → pre-existing; `git blame` tiebreaker for moved code). Pre-existing findings — including BLOCKERs — no longer count toward the Ship verdict or `metric-findings-blocker`; they surface in a new `## Pre-existing Debt` bucket routed to `/wf intake fix|refactor`, keeping the verdict about *this change*. Additive optional field on the review / review-dimension sibling schemas.
- **Constraint forethought — three cures for the "verification needs prod" failure shape** (2026-07-06 transcript audit of 10 real sessions):
  - **Force-scope rule** at `shape` + `plan`: a named environment dependency on a user-observable AC's critical path must resolve — *before plan completes* — to a prerequisite slice/harness, a proxy-AC + named clearing event, or explicit PO risk-acceptance (per-AC `constraint-resolution:` line; hard-gated at plan; verify Step 0 refuses to inherit an unresolved wall and closes its deferral hatch for it). "Known limitation — document at handoff" is illegal wording when an AC depends on the limitation. Outcome-metric ACs additionally require a pre-deploy proxy AC.
  - **Three new constraint-ladder classes** in `runtime-adapters.md`: **auth-gated runtime** (test-credential seeding → emulator debug build variant → injected-session harness), **inbound-callback** (dev tunnel → protocol-mode swap → recorded-callback replay), and **infra-prerequisite** (provision-as-a-verify-step → containerized stand-in) — plus the cross-cutting rule that a **staging deploy is a legitimate verify rung** when the ship plan defines a non-prod environment.
  - **Positive-evidence capability probes.** Verify may declare "environment cannot produce X" only after *executing* a probe and recording its literal command + output; a suite whose specs all exit via a credential guard is `blocked-runtime-evidence-missing` (an unmet precondition to fix), never a silent deferral. `yolo`'s auto-deferral is lawful only over a probed incapability.
- **Doc hygiene.** `docs/verify-gaps.md` Gaps 3 and 8 annotated as already cured (fix-loop no-commit-on-failed-recheck; unconfirmed-stack hard gate) so a future session doesn't re-fix them.

### Changed — `wf-meta` + `wf-docs` dissolved into `/wf`; surface compacted to 20 keys (9.98.0)

The last two sibling routers are retired, making `/wf` the *single* SDLC entry point (the third and final subsume after `wf-quick`→`/wf` and `wf-design`→`/wf design`). `/wf` is reframed from "one stage artifact per key" to **one SDLC operation per key**, and the resulting surface is compacted from a would-be 28 keys down to **20**, grouped in families: 10 stages, 5 standalone/drivers (`design`/`probe`/`simplify`/`auto`/`yolo`), 2 navigation (`status`/`recap`), lifecycle control (`close`), and 2 routers (`ship-plan`/`docs`).

- **Navigation folds into `status`.** `/wf status` absorbs `next` (it prints the exact next command in its detail view) and `sync` (it reconciles `.ai/workflows/INDEX.md` idempotently on every run; `/wf status <slug> deep` runs the reality-drift check + writes the sync report). No `/wf-meta next`/`sync` keys.
- **`resume` → `recap`.** Renamed and rewritten to recap what a workflow *has done so far* in plain language (whole workflow or one slice), and to **explain** a plan/shape/review/findings artifact (`/wf recap <slug> <focus>` — the former `how` D/E explain modes). `how`'s research modes route to the `deep-research` skill. Aux artifact `90-resume.md`/`type:resume` → `90-recap.md`/`type:recap` (renderer `recap.mjs`; `resume` kept a release as a schema alias).
- **`amend` dropped entirely; `extend` auto-routed.** There is no in-place amend — corrections are a new slice or a fix. `/wf intake <existing-slug> <free scope>` auto-routes to **extension** (net-new slices) via the new `intake/extend.md` mode; convention over flags, no keyword. Ship-plan block-editing survives as `/wf ship-plan edit`.
- **`skip` folds into `close`.** `/wf close <slug> <slice>` closes/skips a *slice* (slice is the unit now; stage-skip retired); `/wf close <slug> [reason]` still archives the whole workflow.
- **`announce` folds into `ship`.** Post-publish comms is a phase of `ship`; `/wf ship <slug> announce` re-runs comms only. `announce.md` relocated to `wf/reference/ship/announce.md`.
- **Augmentations become a `shape` decision.** `instrument`/`experiment`/`benchmark`/`profile` are no longer keys — `shape` authors an `## Augmentation Plan` (`augmentations-needed` frontmatter) and `plan`/`implement`/`verify` apply it (loading `wf/reference/augment/<type>.md` as internal sub-procedures). Ad-hoc profiling stays reachable via `/wf probe`.
- **`ship-plan` + `docs` routers.** `/wf ship-plan {init,build,edit}` consolidates the former `init-ship-plan`/`build-pipeline`/`amend ship-plan`. `/wf docs` is the former `/wf-docs` (orchestrator or a single Diátaxis primitive), relocated under `wf/reference/docs/`.
- **`review` unified.** `/wf review` is now the single review surface: `<slug>` runs the workflow stage, `<dimension>` / `sweep <aggregate>` runs ad-hoc (the former standalone `sdlc-workflow:review` skill, folded in; its 33 rubrics relocated to `wf/reference/review/`).
- **Skills removed.** `imagegen` (expired deprecated alias), `wide-event-observability` (folded into the `instrument` augmentation as its deep reference), and `sdlc-workflow:review` (folded into `/wf review`). Net plugin skills: `wf`, `consult`, `imagery`, `uiproto`, `error-analysis`, `refactoring-patterns`, `test-patterns`.
- **Retired siblings.** `wf-meta` and `wf-docs` SKILL.md become one-release redirect stubs mapping every old member to its new command; the `wf/SKILL.md` dispatcher also carries the redirect messaging. Schema drops the two amendment types; renderers drop the amendment renderers.

### Removed — session-start orientation message stripped (9.97.0)

The `session-start-orient` hook no longer emits a workflow-orientation `systemMessage` into context. It is now a pure background-maintenance hook: it enqueues the whole-repo dashboard render and self-heals the tray, and injects nothing into the session.

- **Why.** The orientation summary was redundant with the `/wf` commands, which each re-read their workflow's `00-index.md` on invocation (and the `auto`/`yolo` drivers additionally run their own branch-posture check). The injected message also carried a cost: an authoritative, occasionally-stale nudge — including an imperative "Next:" line — that could skew an unrelated session toward workflow work. Resume after a compaction is unaffected: it was already driven by the commands re-reading disk, not by this message.
- **Both trees.** The Claude hook (`hooks/session-start-orient.mjs`) drops the workflow scan, the summary builder, and the render-lag advisory; the native Codex hook (`hooks/session-start.mjs`) drops its own `orient()`/`formatSummary`/`toCodexInvocation`/`readFrontmatter`. The bootstrap-render and tray-heal paths are untouched.
- **Dead code removed.** The now-unused `currentGitBranch` and `stringifyField` exports are deleted from `lib/hook-utils.mjs` (session-start-orient was their sole caller). No artifact **types**, renderers, schemas, or fragments changed.
- Docs (`reference/hooks.html`, README, `HOOKS-SEMANTIC-PLAN.md`) reconciled to the new behavior. Claude and Codex trees at parity.

### Changed — design brief + contract fold into the lifecycle; `craft` retired (9.96.0)

The design **Producer** (`craft`) is dissolved: its work is split across the stages that already own each concern, so UI work rides the normal `shape → plan → implement → verify` flow instead of a separate design command that owned the downstream build.

- **`shape`** now authors the design **brief** `02b-design.md` inline when the work has UI surface (`stack.ui ≠ ∅`), as plain discovery — register, color strategy, scene sentence, anti-goals, state inventory, and `recommended-references:`. It leaves the image gate unresolved (no `image-gate` written to `02b` — the field's only schema values are `pass`/`skipped:*`); it does not run image probes or a confirm gate.
- **`plan`** owns both design gates. When a brief exists without a contract, plan resolves the image gate (north-star probes via `imagery`) and the visual-direction confirm gate, then authors the visual **contract** `02c-craft.md` (following the new `design/contract.md` procedure) — before finalizing the plan steps so the mock-fidelity inventory and implementation contract become concrete steps.
- **`implement`** absorbs the build discipline and the critique-and-fix pass: it applies the contract and cited references, holds UI to the `_design-context.md` floor, applies `_component-craft.md` for reusable components, and runs a mandatory critique pass when a contract was present.
- **`/wf design`** is now a transforms-and-analysis dispatcher: the 15 transforms + `audit`/`critique`/`extract`/`setup`/`teach` (20 commands, down from 21). The `craft` command and the Producer category are removed; `design/craft.md` is deleted and replaced by `design/contract.md` (contract authoring) and the reframed `design/shape.md` (brief authoring). There is no `/wf design <slug> craft`.
- The dispatcher preflight (`design.md` Step 1) now conditionally loads `_component-craft.md` when a transform's target is a reusable design-system component, so a standalone `/wf design <transform>` on a component is held to the same DX-first-API / defaults / naming bar as the `implement` lifecycle path — closing a gap where only `extract` referenced that reference.
- Design-craft reference hygiene: the secondary homes carrying ported motion guidance now cite their MIT source (`optimize.md`, `delight.md`), the WAAPI / CSS-variable performance rules are de-duplicated to a single home in `animate.md`, `_design-context.md` documents its per-stage consumer contract, and `plan`/`implement` now load the specific craft home (`animate.md` / `polish.md` / `typeset.md`) for off-`/wf design` UI work instead of stopping at the floor summary.
- The `design`/`design-contract` artifact **types**, renderers, schemas, and fragments are unchanged — only authorship moved — so the runtime buildId is unaffected. Doc-site, `_design-context.md` gates, and every cross-reference (slice/verify/review/handoff/retro/intake, imagery/uiproto callers) updated.
- Claude and Codex trees at parity.

### Changed — `consult` is now model-invocable and auto-runs across the lifecycle (9.96.0)

Reverses the "always opt-in, never auto" posture for `consult` only. The read-only second-opinion oracle now runs when the model judges it worthwhile, instead of never (an audit found it had never once fired since shipping).

- **Model-invocable.** `consult/SKILL.md` sets `disable-model-invocation: false`; the model can now call it. It **auto-invokes** at the plan, design, review, and diagnosis (verify / root-cause) judgment points, including inside the autonomous `/wf auto` and `/wf yolo` drivers (their "Not a consult trigger" exclusions are removed).
- **Consent gate removed — for consult only.** The `externalDispatch.enabled` re-check and exit-3 are deleted from `consult/scripts/dispatch.mjs`; `imagery` and `uiproto` keep the flag and the script-level trust boundary untouched. `lib/hub-config.mjs` is unchanged, so the runtime buildId is unaffected.
- **Cost bounded by pinning, not by a flag.** Any model-initiated run pins a free subscription CLI (`codex`/`claude`); the paid REST oracles are never fanned out unattended. Read-only sandbox, credential scrub, and hook-isolation guarantees are preserved — only *consent* was removed, not *safety*.
- The ~18 lifecycle offer callouts are reconciled: the 4 auto-sites carry active "auto-invoke when it adds value" language; the rest drop the now-false gate clause and permit self-run when it clearly helps.
- Claude and Codex trees at parity.

### Added — verifiability-first AC authoring + constraint-aware verification (9.95.0)

Closes the "verified but actually broken" leak class: acceptance criteria authored without a verification path, then rationalized past at verify with a static-reasoning `pass` or a bare "no emulator" deferral. The fix moves verifiability **upstream** — decided where each criterion is born and planned — and adds a mechanical backstop so a false pass cannot be written.

- **`shape`** records the target verification environment and a per-outcome Observation Model (how and where each success is observed) before any acceptance criterion text exists.
- **`slice`** now authors every user-observable criterion *with* its verification path: a justified `observable:` partition and an inline `verify: { method, env, fixture, rung }` stub. A user-observable criterion with no nameable verification method is re-scoped or pre-registered as a deferral at authoring time — never left to "decide later".
- **`plan`** gains a first-class `## Verification Strategy`: per criterion, the tool + constraint-ladder rung, whether the target environment satisfies it, what must be **built** to make it verifiable (those become plan steps), and a fallback chain. Tool-absence is resolved here with the product owner (route back through shape, or an authorized verify-time bootstrap), so verify never improvises an un-planned install.
- **`implement`** treats the planned verification seams (fixtures, deterministic state, test ids, an authorized install) as part of *done* and records them in `## Verification Seams Built`.
- **`verify`** mandates a constraint-resolution ladder before any deferral; defer-reasons must enumerate the rungs tried; static reasoning is never evidence for a user-observable criterion; a mock never satisfies an integration criterion; punting to a future slice is a deferral, not a pass; and a re-verify writes back to the per-slice file so the index can never claim `pass` over a slice that still reads `fail`.
- **`runtime-adapters`** hosts the canonical constraint-resolution ladder (web / android / backend / deploy-time) that plan and verify point to, plus per-adapter recipes (viewport-controllable browsers for responsive criteria, device-free Robolectric/Roborazzi first on Android, the emulator rung for integration criteria).
- **Enforcement backstop (write-time).** The post-write validator now HARD-BLOCKS a verification record whose `result: pass` contradicts its evidence (acceptance met < acceptance total, or an interactive verification marked deferred); the schema forbids the invented `metric-acceptance-unverified-interactive` field; and a non-blocking lint warns on shadow-deferral prose under a passing result. Both gates are opt-out via `hooks.verifyResultGate` / `hooks.verifyDeferralLint`. Clearance is now evidence-only; product-owner risk-acceptance moves to a distinct `ship-override-authorization: { by, at, reason }` so a prose string can no longer silently unlock ship. The result vocabulary also gains the contract's `blocked-runtime-evidence-missing` state.
- Claude and Codex trees at parity.

### Added — consult offered across the full lifecycle + design-craft expansion (9.94.0)

Building on the `consult` oracle skill, the read-only second-opinion panel is now **offered — never auto-run — at every judgment point in the lifecycle**, and the design references gain a deeper, single-sourced craft vocabulary.

- **Consult lifecycle touchpoints.** An opt-in `/consult` callout now rides every stage where an external second opinion pays off: `shape`, `slice`, `plan`, the `rca`/`investigate`/`ideate` intake modes, `implement`, `verify`, `/wf review`, `handoff`, `ship`, `retro`, `probe`, `simplify`, the four perf/observability augmentations, `wf-docs`, and the `wf-meta` utilities `announce`/`init-ship-plan`/`build-pipeline`. Each is gated by `externalDispatch.enabled` and surfaced as an offer, never fired automatically; the `implement`/`simplify` callouts carry an explicit "skip for routine runs" caveat.
- **The autonomous drivers opt out.** `auto` and `yolo` execute stage references in-process, so each gains a "Not a consult trigger" rule — `auto` never surfaces the offer (it would defeat the low-friction sequencing it exists for) and `yolo` never fires it (opt-in/never-automatic, with no human to accept). The interactive `design` driver deliberately keeps the offers.
- **Design-craft knowledge propagated.** The craft specifics in `animate`/`polish`/`typeset` now extend across all 15 design-touching references in both trees, single-sourced through `_design-context.md` so the slice/plan/implement/verify/review stages inherit the same vocabulary.
- Claude and Codex trees at parity; every change is a source-read reference, so the only runtime/dist change is the version stamp.

### Added — external-model dispatch: `consult`, `imagery`, `uiproto` (9.93.0)

The plugin can now send prompts to *external* models as part of the workflow and fold the results back into the in-house pipeline — always opt-in, gated behind a single `externalDispatch.enabled` config flag (default `false`). Dispatch lives in a shared `lib/` module fronted by a `SDLC_DISPATCH_ACTIVE` sentinel that short-circuits the write hooks while an external call is in flight, so a dispatched sub-agent never re-enters the plugin's own validation.

- **`consult`** — external models as **read-only oracles**: plan critique, code/implementation review, design analysis, diagnosis, second opinion. Fans out to every available provider by default (codex, claude, gemini, openai; a provider keyword narrows to one) and returns a panel of opinions, never editing the repo. Offered — never auto-run — by `/review` and `/wf review` for a cross-model check on a verdict.
- **`imagery`** — image generation from a prompt, fanning out across built-in `image_gen`, gpt-image-2, and nano-banana into a variant set (or one with a provider keyword). **Supersedes `imagegen`**, now deprecated and kept one release as a thin alias.
- **`uiproto`** — prototypes a UI component/screen, fanning out to Google Stitch + an LLM side-by-side, writing a self-contained sandboxed HTML fragment. Internal to `/wf design`.
- Claude and Codex trees at parity; the only runtime/dist change is the config flag plus the hook sentinel early-exit.

### Added — `motion` and `interface-craft` review dimensions (9.93.0)

`/review` and `/wf review` grow from 31 to 33 dimensions, adapting two MIT-licensed design-engineering skill packs into the plugin's review rubrics and design references.

- **`motion`** reviews animation, transition, and gesture code against a craft bar — the frequency framework ("should it animate at all"), strong custom easing curves, sub-300 ms UI budgets, interruptibility, origin/physicality, GPU-only properties, and gesture physics. Adapted from Emil Kowalski's animations.dev philosophy.
- **`interface-craft`** reviews the static visual detail that compounds into polish — concentric border radius, optical alignment, shadows-over-borders, pure-black/white image outlines, tabular numbers, text-wrapping, and minimum hit areas. Adapted from Jakub Krehel's "details that make interfaces feel better".
- Both register in the `ux` sweep and in the `wf-review` selection logic (interface-craft always-on for frontend changes; motion conditional on animation diffs). The design `animate`/`polish`/`typeset` references gain the same specifics, scoped to the product register so brand motion license is untouched, so the guidance also flows into the build pipeline.

### Added — narrative voice: a story section that opens every artifact (9.92.0)

Addresses a long-standing complaint that the artifacts read like dead technical documents — accurate, but no story. Every `/wf` artifact now opens with a prose **story section** named after its stage (`## The Plan`, `## The Verification`, …): a self-sufficient lead a reader can read *alone* to understand what was produced, the load-bearing decisions and counts, and the top risk. The structured sections below it stay terse and technical, so the narrative and the reference data stop fighting in one register.

- **One source of truth for the voice.** `skills/wf/reference/_narrative-voice.md` defines the section, names the register (Sebastian Raschka's technical essays, each signature anchored to a real line), lists the craft levers and the banned tells, carries the `## The <Stage>` mapping table, and ships a seven-stage before/after exemplar gallery. Every stage reference and the router's chat-summary rule now point here, so the voice cannot drift across releases.
- **Story renders first.** A new `renderers/_story.mjs` lifts the leading `## The <Stage>` section out of the body so the doc-site renders it above the figure and the structured cards — and ahead of the narrative fragments at the page foot — with a quiet lead treatment in `assets/sdlc.css`. Artifacts with no story section render exactly as before.
- **Swept across the lifecycle, both trees.** Every artifact-producing reference gained the story section and had its old "tell the story like a colleague" directive repointed at the voice spec: the ten core stages, `simplify`/`probe`/`ideate`, the four augmentations, the intake modes, and design `audit`/`critique`. The Claude and Codex trees are at content parity.

### Added — `sdlc-debt:` marker lifecycle: validate (verify) · reconcile (retro) · sweep (simplify) (9.91.0)

Closes the loop the YAGNI ladder (9.90.0) opened. The `sdlc-debt:` markers `wf-implement` writes now have a full lifecycle, with each stage doing a **distinct verb at its own scope** rather than one stage "harvesting" everything:

- **`verify` — validate (per-slice).** A marker-hygiene check in the static-analysis sub-agent greps the slice diff for `sdlc-debt:`, asserting each is well-formed (names a ceiling + upgrade path) and recorded in `05-implement`'s `## Anything Deferred` / `## Known Risks`. Malformed/unrecorded markers enter the existing fix loop. Slice-scoped — does not aggregate.
- **`retro` — reconcile (per-workflow).** Analysis sub-agent 1 harvests this workflow's markers into a new `## Deferred Debt` section, classifying each `act-now` vs `accept`; act-now items route to the existing Option B follow-up (`/wf intake fix`/`refactor`). Scoped to the workflow's own debt, not the repo.
- **`simplify` — sweep (on-demand).** New Step 1b greps the resolved scope (repo-wide for `codebase`) for markers and folds each into the aggregate as a pre-classified finding routed through the existing matrix. Mapped to `category: quality` so no sibling-YAML schema change.

Reference-content only; both Claude and Codex trees at content parity. No new artifacts, schemas, or renderers — each verb reuses machinery the stage already had (verify's diff-grep + fix loop, retro's Option-B routing, simplify's finding matrix).

### Added — YAGNI build-avoidance ladder across shape, plan, and implement (9.90.0)

A simplicity-first **build-avoidance ladder** now runs through the three generative stages, split by altitude so the "does this need to exist?" question is asked once, early, where trimming cascades through every downstream stage. Adapted from the [ponytail](https://github.com/DietrichGebert/ponytail) "lazy senior dev" skill — the ladder *plus* its non-negotiable safety carve-outs, not bare "do less" (which ponytail's own benchmark shows is both less effective and less safe).

- **`shape` — rung 1 (scope restraint).** Round 5 of the discovery interview now leads with a PO-facing restraint question ("do you actually need X, or does Y cover it?"), routing speculative gold-plating and premature generality to `## Out of Scope` with a logged rationale. Bounded: it never trims what the user explicitly asked for, nor a non-functional requirement (security, accessibility, data integrity).
- **`plan` — rungs 2–4 (build-avoidance).** The reuse-scan sub-agent is generalized into a four-rung ladder (stdlib → native-platform → reuse → minimum new code); the web-research sub-agent checks stdlib/platform built-ins before endorsing a dependency; the `## Reuse Opportunities` plan section becomes `## Simplicity Ladder`; and the auto-review overengineering check references the ladder.
- **`implement` — rungs 5–6 + carve-outs.** A new "Build discipline" section adds a code-level ladder (stdlib/native over helpers, direct calls over wrappers, no single-use abstractions), a **NON-NEGOTIABLE** "lazy ≠ negligent" guard (validation, error handling, security, accessibility, calibration, and explicit acceptance criteria never trimmed), and an `sdlc-debt:` marker convention for intentional shortcuts that feeds the existing `## Anything Deferred` / `## Known Risks` sections and is harvestable by `/wf simplify codebase`.

Reference-content only (skills are source-read); both the Claude and Codex skill trees carry the change at content parity (sole divergence: the `$wf` command prefix in Codex).

### Changed — `wf-design` subsumed into `/wf design` (9.82.0)

The standalone `/wf-design` router is retired. Design is now **one `wf` sub-command, `/wf design`,
run as a compressed workflow** — the producer that authors the brief + visual contract and then
drives the downstream lifecycle stages itself. The 22 design commands (`craft`, the 15 transforms,
`audit`, `critique`, `extract`, `setup`, `teach`) are *arguments* to this one key, never their own
keys. The 14-key `wf` table grows to 15.

- **Producer / dispatcher.** The old `wf-design/SKILL.md` brain becomes `skills/wf/reference/design.md`.
  `/wf design <slug> <cmd>` resolves the slug by exact existence check (never fuzzy), produces the
  design spec, then drives `slice → plan → implement → verify` itself — **no hand-back** to `/wf slice`
  (closing the latent `craft → implement` skip). `/wf design <cmd>` (no slug) runs the full
  `intake → … → retro` lifecycle. A per-category flow span decides how far the flow travels.
- **Shared library relocated.** `skills/wf-design/reference/*` (15 transforms + `brand` + `product` +
  the 7 operator playbooks) moves to `skills/wf/reference/design/`. A new
  `skills/wf/reference/design/_design-context.md` is the single source for the register, the design
  laws, the absolute bans, the preflight gates + 4 inspection sub-agents, and the image gate —
  loaded by both the producer and the consuming stages.
- **The consumption gradient.** `slice` (structures around it), `plan` (cites it), `implement`
  (applies it + registers `design-<sub>` augmentations), `verify` (measures the a11y/perf/responsive
  floor once), and `review` (judges it via `design-audit` + `design-critique` fan-out dimensions)
  each pull their slice of design knowledge, gated behind `stack.ui ≠ ∅`. a11y/perf are measured once
  in `verify` and interpreted in `review`/`audit` (single source of truth). `intake`/`shape` route to
  `/wf design` when `stack.ui ≠ ∅`.
- **Renderer.** `STAGE_NAV` keeps `design`/`design-contract`/`design-brief` under `shape` and adds the
  orphaned `design-audit`/`design-critique` under `review`. Artifact `type:` values are unchanged, so
  the renderers and snapshots are otherwise untouched.
- **Docs.** `reference/wf-design.html` + `how-to/use-design.html` rewritten to the `/wf design` model;
  the `/wf-design` sidebar label updated across the site; both manifest descriptions drop `/wf-design`
  (six → five routers). The Codex tree mirrors the skill edits (`$wf design`).

### Added — the tray now self-heals a RUNNING stale process after an upgrade (9.81.0)

The autostart launcher self-heal (`refreshAutostart`, run from session-start-orient) re-stamps the Startup launcher
to the current bundle + a durable node, so the *next* logon launches the right tray. But a tray that is **already
running** from a prior version's bundle — the common case right after a plugin upgrade — kept executing the stale
code until the user next logged in or restarted it by hand (observed 2026-06-17: a tray still on the `9.74.0`
bundle while the hub, plugin, and rendered views had all moved to `9.80.0`). The hub already reaps + respawns a
daemon whose `runtimeVersion` drifts (`lib/hub-lifecycle.mjs` / `lib/serve-lifecycle.mjs`); the tray had no
equivalent. This adds one.

- **`lib/tray-lifecycle.mjs`** — `reconcileRunningTray()` discovers running trays (Windows-first, via a WMI/CIM
  process scan), compares each one's launched **bundle path** to the current one (the same path-equality the
  launcher's `launcherTargetsCurrent` already uses — the version dir is encoded in the path, and the tray has no
  IPC surface to query), and on a mismatch kills the stale process and respawns the current bundle through the
  existing detached hidden-launch machinery (`lib/detach.mjs` + `resolveDurableNodePath`). Decision table: no tray
  → `none`; only current → `unchanged` (left alone); stale + a current one also up → `killed-stale` (reap the
  duplicate, **no** second spawn); stale, none current → `respawned`. Every OS/exec/spawn seam is injectable.
- **`scripts/tray-heal.mjs`** — a thin entrypoint the session-start hook spawns **detached** so orientation never
  blocks on the process scan (the same pattern as the bootstrap render + hub-ensure).
- **`hooks/session-start-orient.mjs`** — `healRunningTray()` runs the reconcile, gated on win32 + autostart-enabled,
  and **debounced** via a `~/.sdlc/.tray-heal` marker (≤ once / 60 s) so we neither scan on every session start nor
  let two near-simultaneous sessions both respawn (a brief duplicate-icon race). `SDLC_DISABLE_TRAY_HEAL=1` opts out.
- 10 unit tests (`tests/unit/lib/tray-lifecycle.test.mjs`) cover the parser, the path-equality helpers, and the full
  reconcile table — including the two required cases (a stale tray triggers a respawn; a current tray is left alone).

### Added — explicit controlled runtime upgrade with rollback (9.80.0)

NATIVE-INTEROP-REWRITE-PLAN "Controlled Runtime Upgrade" — the last open Workstream C deliverable. SessionStart
stays adoption-first; this is the deliberate, atomic path to swap the live machine-wide hub to a *different*
shared-runtime build, with automatic rollback if the new runtime fails to come up healthy — so the machine is
never left without a working hub.

- **`controlledUpgrade({ pluginRoot, allowDowngrade, confirm })`** (`lib/hub-lifecycle.mjs`). Resolves the
  requested runtime (the target `pluginRoot`'s manifest) and the previous one (the live hub's PID record), then:
  under `~/.sdlc/hub-upgrade.lock` materializes + verifies the new build while the old hub keeps serving; under
  `hub.lock` (the brief swap window, which blocks a racing SessionStart from starting a competitor) writes a
  durable rollback record → stops the old hub → frees the port → starts the new one → confirms health, registry
  visibility, and the expected build. On any failure it rolls the hub back to the previous runtime and restarts
  it. Success keeps the previous build in the store for the next rollback window.
- **Never downgrades implicitly.** A requested runtime older than the active one is refused unless both
  `allowDowngrade` and `confirm` are passed (pure, unit-tested `upgradeDecision` + `compareVersions`).
- **`startHubFromRuntimeRoot`** extracted from `startHubFromStore` so the op can start an arbitrary runtime
  (the new build, or the previous one on rollback) with an explicit identity, not just the bundled `RUNTIME`.
- **CLI** `scripts/hub-upgrade.mjs` (`npm run hub:upgrade`, bundled to `dist/`): `node <runtimeRoot>/dist/hub-upgrade.mjs [--plugin-root <path>] [--allow-downgrade --yes]`.

Proven with real detached hubs in an `SDLC_HOME` sandbox: an upgrade swaps the live hub to a new build and
retains `~/.sdlc` state; a deliberately-unhealthy runtime rolls back to the previous build (plan test items 9 & 10).

### Changed — sub-command chat returns are now a narrative, not a receipt (9.79.0)

Every artifact-producing sub-command (`/wf plan`, `shape`, `slice`, `implement`, `verify`, `review`, …) now ends its chat return with a short **narrative paragraph** that *tells the user what happened* — for `plan`, what the plan **is** (the approach) and how it gets built, with the file/step counts and the top risk woven in; for `implement`, what was built and how; for `verify`, what was checked and the result. The scannable anchors stay — the `complete:` header, `Artifacts:`, `Next:`, and (for `/review`) the `Verdict:`/`Findings:` line — but they now sit *beneath* the prose. Previously a bare receipt (`slug` / `wrote` / `options`) was all that landed in chat: you saw *that* `04-plan-<slice>.md` was written, never *what the plan said*.

**Root cause.** The v9.19.0 Final Summary Contract lives in each router's `# Step N — Emit Final Summary` and was correct, but two instructions defeated it: (1) every stage reference's `# Chat return contract` told the model to **"return ONLY"** a slug/wrote/options receipt, and (2) the router's key-facts line was *optional* ("Skip if there's nothing material") and deferred to that reference as the content spec. The model resolved the conflict by emitting the receipt and skipping the substance. (v9.19.0 had deliberately made summaries terse and field-shaped for scannability; this release re-optimises that same surface for comprehension — narrative prose, anchors retained.)

**The fix** (applied to both the Claude and native-Codex skill trees, ~72 skill files):

- **Routers (all 6)** — the Final Summary format now leads with a mandatory **narrative** placeholder; the old "Key facts" rule became a "Narrative" rule **REQUIRED for any sub-command that produces an artifact**; the `Artifacts:`/`Next:` anchors move below the prose. `/review` keeps `Verdict` + `Findings` and `/wf-design` keeps `Register` + `Image gate` as scannable anchors after the narrative; the `8-line` cap was relaxed to "compact". Read-only displays (`status`, `resume`, `how`) stay exempt.
- **Receipt references (38)** — the `wf/*` stages, `wf-quick/*`, and the artifact-producing `wf-meta` actions (`sync`/`amend`/`extend`/`next`) replace "return ONLY" with "lead with the substance first, then the receipt" and carry a `narrative:` directive as the first field, above the slug/wrote/options anchors.
- **Hand-off references (22)** — the augmentations (`instrument`/`experiment`/`benchmark`/`profile`), the `wf-quick` investigative commands, and `wf-meta` `skip`/`close` now lead with a narrative paragraph, keeping their structured field block as anchors beneath it.

### Decisions (recorded)

1. **Narrative over terse fields, anchors retained.** Per product-owner direction, the chat return optimises for being *told what happened*, not for scanning a form — but the machine-scannable anchors (`Artifacts`/`Next`/`Verdict`/`Findings`) stay so routing and go/no-go remain at a glance.
2. **Fix at both layers.** The router mandate is the enforcement; softening the references removes the contradiction at its source so the two no longer fight. Neither alone is robust — the reference's emphatic "ONLY" would keep pulling against a router-only fix.
3. **Scope by symptom, not pattern.** Read-only displays (`status`, `resume`, `how`) keep their "return ONLY the dashboard/brief" — there the rendered view *is* the substance.
4. **Brand-neutral inserts** keep the Claude and Codex skill twins byte-identical — verified by de-duplicating each inserted line across its file set (the reference narrative directive collapses to one unique line across 38 files; the hand-off directive to one across 20; the router rule to two, `wf`'s richer variant plus the shared generic).

### Files

- **Routers (12):** `skills/{wf,wf-quick,wf-meta,wf-docs,wf-design,review}/SKILL.md` in both `plugins/sdlc-workflow` and `plugins/sdlc-workflow-codex`.
- **References (60):** the 15 `wf/*` + `wf-quick/*` receipt refs and 4 `wf-meta` receipt refs, plus 11 hand-off refs (incl. `benchmark`'s two mode blocks), in both trees.
- **Version:** `.claude-plugin/plugin.json`, `package.json`, `renderers/_shell.mjs`, `.claude-plugin/marketplace.json` (sdlc 9.78.0 → 9.79.0; marketplace 1.104.0 → 1.105.0), and 53 doc-site brand stamps. Codex `runtime/**` re-synced (buildId parity). Skill `.md` edits need no rebuild — they are not part of the bundled runtime.

### Changed — per-repo serving is now opt-in; the hub is the default sole server (9.78.0)

`hub-config.perRepoServe` now defaults to **`false`** (was `true`). A standalone per-repo serve daemon spawns
ONLY when the key is explicitly `true`; at the default — `false`, or absent — `ensureServeLifecycle` reaps any
running per-repo daemon and declines to spawn, so the machine-wide hub is the sole server. This removes the
last way a per-repo daemon can squat the hub port by default (the inbox-vanishes-behind-one-repo failure) and
makes "the hub serves everything" the zero-config behavior.

- **Opt-in semantics everywhere, not just the default constant.** Every reader now treats *only* `=== true` as
  enabled: the server gate (`serve-lifecycle`, was `=== false` to disable → now `!== true`), the tray checkmark
  (`perRepoServeEnabled`, which also reads OFF on a missing/torn config instead of defaulting ON), and the
  toggle. A sparse or partially-read config resolves OFF — "false at all times" holds however the config is read.
- **Trade-off:** a repo that opts out of the hub (`view.hub.enabled:false`) no longer gets a standalone fallback
  daemon automatically — set `perRepoServe:true` to restore it.

Full suite green (420, +1 default-off regression test); doc-site `serve`/`sunflower-view` updated.

### Added — the native Codex package carries the shared runtime, byte-for-byte (9.77.0)

NATIVE-INTEROP-REWRITE-PLAN Workstream D — the first deliverable that puts a real runtime inside
`plugins/sdlc-workflow-codex`. The Codex plugin now ships the complete shared runtime payload and can start,
render, serve, and heal the hub with no Claude plugin installed and no runtime `npm install`.

- **One payload definition, two consumers.** `lib/runtime-store.mjs` now EXPORTS `PAYLOAD_DIRS`/`PAYLOAD_FILES`
  and `copyRuntimePayload`, so the bytes the hub materializes into `~/.sdlc/runtime/<buildId>` and the bytes the
  Codex package ships are copied from the SAME definition — they cannot drift.
- **Shared buildId algorithm (`lib/runtime-buildid.mjs`).** Extracted from `scripts/build.mjs` so the build
  generator and the new verifier compute the digest identically. The hash is taken over `(relpath-from-root,
  bytes)`, so an identical payload at any root (Claude plugin, Codex `runtime/`, or the machine store) reproduces
  the same `buildId` — that's what makes "Claude buildId == Codex buildId" mechanically true rather than asserted.
- **Self-contained verifier (`scripts/verify-runtime.mjs`, bundled into `dist/`).** Ships INSIDE the runtime, so
  either package proves locally that its payload reproduces its claimed `buildId`:
  `node <runtimeRoot>/dist/verify-runtime.mjs`.
- **Sync + parity gate (`scripts/sync-codex-runtime.mjs`).** `npm run sync:codex` mirrors the payload into the
  Codex package and writes `runtime-baseline.json` (release provenance); `npm run verify:codex` is the
  cross-package byte-for-byte parity gate (identical manifest + buildId + per-file hash over all 197 files).

Proven: the Codex runtime boots the hub standalone (`startedBy.host: codex`, identical `buildId`); full Claude
suite green (419, +5 buildId tests); new Codex `runtime-parity` suite green; build deterministic; cross-package
parity OK.

### Added — machine-wide runtime store + the hub starts under a cross-host lock (9.76.0)

NATIVE-INTEROP-REWRITE-PLAN Workstream C / Phase 2 — the rest of the cross-host hub lifecycle, built on the
9.75.0 runtime identity and the proven cross-host lock. The hub no longer depends on the plugin cache that
started it, and simultaneous Claude+Codex activation yields exactly one hub.

- **Machine-wide immutable runtime store (`lib/runtime-store.mjs`).** Each plugin MATERIALIZES its bundled
  runtime into `~/.sdlc/runtime/<buildId>/` (atomic: copy to a temp dir then rename into place — never a
  partial overwrite; idempotent: an already-verified build is reused) and the hub is started from THERE. So
  uninstalling/upgrading the starter plugin can't pull files out from under a long-running hub. `active-runtime.json`
  records the runtime backing the live hub. GC safeguards never reap the active runtime, the live-hub-PID
  runtime, the caller's bundled build, or any same-`runtimeVersion` build.
- **`ensureHubLifecycle` is adoption-first under the cross-host lock.** A healthy compatible hub is adopted on a
  LOCK-FREE fast path; only start/reap/recover enters the `~/.sdlc/hub.lock` critical section, where a
  double-checked re-probe means a hub a peer host started while we waited is adopted, not reaped. The adoption
  decision is extracted to a pure, unit-tested `decideHubAction`. The hub spawns from the store; the PID record
  carries `runtimeRoot`.
- **The render seam resolves the active machine runtime.** `resolveRenderEntrypoint` now resolves the live hub
  PID record's `runtimeRoot` → `active-runtime.json` → the caller's bundled root, so every render (including a
  hook-spawned fallback) runs the active runtime and stamps the active `buildId`, whichever host started the hub.

Live-smoke-verified end to end (materialize → start-from-store → adopt-on-second-call → clean stop); 27 new
unit tests (runtime-store, decideHubAction, plus the 12 cross-host-lock spike tests); full suite green.

### Added — shared runtime identity: the hub becomes cross-host-shareable (9.75.0)

NATIVE-INTEROP-REWRITE-PLAN Workstream B / Phase 1 — the prerequisite that lets the Claude plugin
(`sdlc-workflow`) and the native Codex plugin (`sdlc-workflow-codex`) share one machine-wide hub and one
renderer runtime without thrashing. **No single-host behaviour change** (today `runtimeVersion` equals the
package version, so adoption, reaping, and stale-render healing behave exactly as before).

- **`runtime-manifest.json` + `lib/runtime-manifest.mjs`.** A host-neutral identity both packages carry
  identically: `runtimeVersion` (the shared renderer/hub release line) and `buildId` (a deterministic sha256
  over the shared runtime payload — `dist/` + `assets/` + `components/` + `schemas/`). Generated by the build
  so `runtimeVersion` tracks the package version and `buildId` always matches the freshly built `dist/`.
- **Hub adoption keys on `runtimeVersion`, not the package version.** `hub-lifecycle.mjs` now *adopts* a
  healthy, protocol-compatible, same-`runtimeVersion` hub regardless of which host/package started it — and
  never reaps it (Settled Decision 24). A genuine `runtimeVersion` mismatch still reaps + respawns (preserving
  single-host upgrade pickup); a protocol-incompatible hub is left running with a diagnostic rather than
  silently replaced. The hub's `/__sdlc/health` and `~/.sdlc/hub.pid` now carry structured identity
  (`hub.{name,protocolVersion,runtimeVersion,buildId}` + `startedBy.host`), with the legacy top-level `version`
  kept as a migration alias.
- **Render freshness keys on `buildId`.** `.last-render` now stamps `buildId`; the stale-render healer and the
  render version-gate compare it (falling back to `runtimeVersion` for legacy markers), so two hosts of the
  same release never consider each other's output stale. The standalone per-repo daemon and the tray's
  stale-detection move to the same shared identity.

### Changed — render-dispatch post-review cleanup (9.74.0)

Quality pass over the 9.73.0 render-dispatch code (no behaviour change):

- **Write hook off the schema-compile path.** `render-on-artifact-write.mjs` reads the few `view.*` scalars it
  needs with a lightweight raw JSON read instead of `loadConfig` (whose Ajv schema compile ran on every
  cold-spawned hook invocation); schema validation stays in `post-write-verify`.
- **Shared ensure-hub helper.** New `lib/ensure-hub.mjs` (`ensureHubEnabled` + `spawnHubEnsure`) replaces the
  duplicated enable-guard + detached spawn in both the write hook and SessionStart — and gives SessionStart the
  `.render-errors.log` failure reporting it was missing.
- **One reconcile timer in the standalone daemon.** `render-sunflower-serve.mjs` folds the heal pass and the
  queue drain into a single timer (mirroring the hub's `reconcile()`), removing the dual-timer / close-handler
  asymmetry.
- **Smaller render-queue surface.** `fail()` collapses its two identical write-then-remove branches; the child
  -error log uses the correct `render-queue:` tag; an unreachable `coalesce` null-guard and a redundant bucket
  composite-key + `Set` dedup are removed.

### Changed — rendering moves out of the hooks into the hub: a durable render queue (9.73.0)

Implements RENDER-DISPATCH-PLAN — the prerequisite for the native Codex host. Instead of every
managed-artifact write spawning its own short-lived `render-sunflower`, the write hook now **reports** the
change to a durable per-repo queue and the long-running serving daemon **renders** it through the shared
bounded engine. One renderer (the daemon) keeps `.last-render` version identity consistent, which is what a
second host plugin needs to stop the stale-render healer from thrashing.

- **New `lib/render-queue.mjs`.** A maildir-style queue at `<repo>/.ai/_view/.render-queue/` (atomic
  temp+rename records, `.processing/` claim dir, `.failed/` ceiling dir, `.status.json`). `enqueue` /
  `readPending` / `coalesce` / `claim` / `ack` / `fail` / `reclaimOrphans` / `writeStatus`, plus
  `createRenderQueueDrainer` (the per-tick + startup-catch-up drain controller). Host-neutral — the future
  Codex hooks reuse `enqueue()` verbatim; `enqueuedBy.host` is provenance only.
- **The heal controller is the one bounded engine.** `lib/heal-render.mjs` gains `submit()` / `isBusy()`,
  funnelling queue-driven renders through the SAME `inFlight` (per-repo) / concurrency-cap / `pump` /
  `spawnOne` machinery as the stale-render heal — so a queue render and a heal render for one repo can never
  run concurrently and clobber the view. `resolveRenderEntrypoint()` is now the single renderer-resolution
  seam (the one place native interop later repoints at the active machine runtime).
- **Both daemons drain.** `hub-serve` drains every registered repo on its reconcile tick + an immediate
  startup catch-up; the standalone `render-sunflower-serve` does the same for its one repo (on a timer that
  runs regardless of the heal toggle). `/__sdlc/health` gains a `renderQueue` block.
- **Coalescing keeps it bounded.** A burst of writes to one bucket renders once (`--only <bucket>/**`); a
  `bootstrap` request or several touched buckets collapse to one whole-repo `--bootstrap` pass. Off-pipeline
  buckets (`simplify`/`profiles`/`dep-updates`/`ideation`) now render incrementally via the queue instead of
  only at the next bootstrap.
- **Hub-down resilience.** When no daemon answers, the write hook still enqueues durably, makes a
  best-effort detached `hub-ensure` start attempt (which also registers the repo), and records the failure in
  `.status.json` / `.render-errors.log`; the queued change renders at the hub's startup catch-up. SessionStart
  surfaces a one-line "N renders pending — hub unreachable" advisory. There is **no inline-render fallback** —
  views lag rather than rendering inline.
- **Config + rollback.** New `view.renderDispatch: "hub" | "inline"` (default `hub`; `inline` restores the
  exact legacy per-write spawn — the rollback / A-B switch), `view.ensureHubOnWrite`, and
  `view.renderQueue.maxPending`. New detached helper `scripts/hub-ensure.mjs`; new env kill switch
  `SDLC_DISABLE_ENSURE_HUB=1`. +26 tests (`render-queue.test.mjs` + hook dispatch cases).

### Fixed — tray autostart launcher self-heals to the current version + durable node path (9.72.0)

After a plugin upgrade relocates the tray bundle (`…/<version>/dist/tray.mjs`), an **enabled** autostart
launcher kept pointing at the *prior* version's bundle. The only code that rewrites the launcher
(`refreshAutostart`) ran exclusively from inside a live tray (`scripts/tray.mjs`) — but a stale launcher
can't start the tray, so it could never self-heal (chicken-and-egg). The next logon then launched the old
version, or nothing.

- **Headless self-heal.** `hooks/session-start-orient.mjs` now calls `refreshAutostart` on every session
  start (no-op when autostart is disabled or already current), re-stamping an enabled launcher to **this**
  install's tray bundle even while the tray is dead. Fail-open — orientation never breaks on it.
- **Durable node path.** New `resolveDurableNodePath()` in `lib/tray-autostart.mjs`: an `fnm` per-shell
  `fnm_multishells/<pid>_<ts>/node.exe` path (ephemeral — fnm deletes it on shell exit, so the launcher
  silently dies at the next logon) is swapped for fnm's stable `aliases/default` node. Non-fnm paths
  (system node, nvm, volta) pass through untouched; falls back to `execPath` when no durable candidate
  exists, so it can never regress. Now the default `nodePath` for `enableAutostart`/`refreshAutostart`,
  so the tray's own enable/refresh sites inherit it too.

### Added — `craft` authors its own rich `design-contract` fragment (9.71.0)

`/wf-design craft` now authors a rich layer for its **own** output (`02c-craft.md`, `type: design-contract`),
not just the design brief's `design` fragment. The visual contract becomes the **14th rich-tier type** — reversing
the earlier Gap-D call that left contract pages prose-only "with no plausible near-term interactive layer."

- **Schema.** New `siblingYamlSchemas.design-contract` branch (`artifact`/`component`/`tokens`/`states`/`sizes`/`themes`,
  plus optional `contract[]` per-element rows and `anti-patterns[]`). `required[]` is intentionally minimal and the type
  is **not** added to `SIBLING_YAML_VALIDATED_TYPES` — it joins the write-time hard-validate allowlist only once a real
  authored sibling proves the shape (the established n≠1 policy).
- **Enforce + validate.** `design-contract` added to `RICH_TIER_TYPES` (`post-write-verify` hard-blocks `02c-craft.md`
  written without its sibling `.yaml`; a missing `.html.fragment` nudges) and to `verify-fragment.mjs`'s allowed set.
- **Render.** `design-contract.mjs` now reads the sibling YAML (falling back to frontmatter), renders the interactive
  fragment, and suppresses the static coverage matrix when a fragment is present — mirroring `design-critique.mjs`.
- **Author contract.** `skills/wf-design/reference/craft.md` gains a mandatory step to write `02c-craft.yaml` +
  `02c-craft.html.fragment` (`<section class="fragment-design-contract" data-artifact="design-contract">`).

### Added — CSS containment for free narrative fragments (9.71.0)

Free narrative fragments (Tier 2) are now **CSS-contained by default**, closing the one bleed vector that survived even
on the serve path (the daemon CSP allows `style-src 'unsafe-inline'`). Each fragment's `<style>` rules are wrapped in a
native `@scope (.nfrag[data-label="<label>"])`, so a global selector (`body`, `*`, `.card`) can only match inside that
fragment's own wrapper — never the page chrome above it or a sibling fragment.

- Inline `style="…"`, class usage, and design-token inheritance are untouched, preserving "narrative blend."
- Scripts remain out of scope (already neutralised by the serve `script-src 'self'` CSP).
- Browsers without `@scope` (pre-2023) ignore the scoped block → the fragment renders unstyled rather than bleeding
  (safe degradation).
- New `view.scopeNarrativeCss` config key (default `true`); set `false` to inject `<style>` verbatim/unscoped.


### Added — free narrative fragments: unrestricted, raw-inline HTML for any artifact (9.70.0)

Fragments now come in **two tiers**. The existing typed fragment (`<stem>.html.fragment`, exactly one per artifact,
contract-bound and projected from the sibling `.yaml`) is unchanged. On top of it, **any** artifact written by **any**
subcommand may now ship any number of **free narrative fragments** named `<stem>.<label>.html.fragment` — completely
unrestricted raw HTML the agent authors to tell whatever story the artifact needs (a bespoke architecture diagram, a
before/after flow, a state machine, an interactive widget), with **no** envelope, scoping, `sdlc:fragment-ready` dispatch,
sibling `.yaml`, or determinism rule.

- **Discovery + injection.** The renderer scans the directory holding each `.md` for `<stem>.<label>.html.fragment`
  siblings, sorts them by filename (an `NN-` label prefix gives explicit order), and injects their raw HTML **raw-inline**
  below the page body inside a single positional `<section class="narrative-fragments">`. Injection happens at one central
  seam after the renderer returns, so it works for all typed renderers AND the generic fallback — i.e. for every artifact
  type, not just the rich tier.
- **Raw inline, not sandboxed** (the deliberate choice): maximum narrative blend (fragments inherit the page's design
  tokens and flow as part of the document), at the cost of no isolation — a global selector or thrown script in one fragment
  can affect the rest of the page. Views are gitignored/local-only, so the concern is page-breakage, not exfiltration.
- **Verifier.** `verify-fragment.mjs` now classifies each `.html.fragment` by filename (reusing the renderer's
  `classifyFragmentName`) and **exempts** free fragments from the envelope contract; the typed fragment is still fully
  enforced. (Also fixes a latent array-vs-object return on the no-section path.)
- **Staleness.** Adding/editing/removing a free fragment marks its artifact stale on both the additive and bootstrap render
  paths, so the page re-renders without a `--clean`.
- **Escape hatch.** `view.narrativeFragments: false` in `.ai/sdlc-config.json` suppresses all free fragments repo-wide
  (the typed fragment is unaffected). New reference: `reference/narrative-fragments.md`; the two shared fragment-contract
  docs and all six artifact-producing routers now point to it.

### Fixed — rendered slice counts now follow the slice roster after `wf-meta extend` (9.69.0)

`/wf-meta extend` adds net-new slices by bumping the slice roster (`03-slice.md`: `total-slices` + `slices[]`) and writing new
slice files — but it never re-bumps the implement-stage roll-up (`implement-index.slices-total`) or a stored `{done,total}`
progress counter. Several rendered surfaces read those stranded fields and kept showing pre-extend counts.

- **Implement station** (slug-overview stage stripe + the mobile stepper, which share one annotation function) now derives its
  denominator from the slice roster and its numerator from the max of the roll-up's `slices-implemented`, live implement-leaf
  completions, and roster completions. "3/5 slices" becomes "3/7" after extending to seven, instead of stranding at "3/5".
- **Header progress metric** reconciles a `{done,total}` counter's denominator up to the live roster total (never shrinking it),
  so progress is shown over the current slice count rather than the count at the time the counter was last written.
- **Implementation index page** shows `implemented / total` (roster-backed) in its lede, badge, and `slices` metric instead of a
  bare implemented-count that silently hid the newly-added, not-yet-implemented slices.
- **`/wf-meta extend`** now also reconciles author-written counts in the slice-index body — any "N slices" summary sentence and
  the `## Recommended Order` list — the one slice-number surface a renderer cannot recompute because it lives in free prose.

### Fixed — off-pipeline artifacts (`simplify`/`profiles`/`dep-updates`/`ideation`) now render on the bootstrap path (9.68.0)

A `/simplify` run wrote a fully-authored rich artifact under `.ai/simplify/<run-id>.{md,yaml,html.fragment}`, but it never
appeared in `.ai/_view/`. Two components each deferred to the other: the PostToolUse render hook
(`hooks/render-on-artifact-write.mjs`) skips off-pipeline writes "for the next bootstrap render", but the bootstrap planner
(`bootstrapMain`) only freshness-scanned workflow slugs + `project` + `docs` — never the off-pipeline roots. So these artifacts
rendered nowhere except a manual unscoped full render. A second, compounding defect: the work-set match path gave off-pipeline
kinds a bare `storageRel` with no bucket prefix, so even a `--only simplify/**` job matched nothing.

- **`OFF_PIPELINE_BUCKET`** — new single source of truth mapping each off-pipeline kind to its `.ai/_view/<bucket>/` subdir
  (`profile`→`profiles`, `deps`→`dep-updates`), shared by the work-set match path and the bootstrap job glob so they cannot drift.
- **`filterStoragePath`** now namespaces off-pipeline kinds with their bucket, so `--only <bucket>/**` can target them. The
  no-`--only` additive pass ignores this string, so the change is targeting-only.
- **`bootstrapMain`** resolves the four off-pipeline roots and adds a freshness loop (mirroring the `docs`/`project` blocks) that
  schedules `--only <bucket>/**` jobs via `classifyRenderState`; new `offPipelineInputs()` folds sibling `.yaml`/`.fragment` mtimes
  into the staleness check. `runRenderJob` now also forwards `--dep-updates`/`--ideation`.
- **Tests:** `tests/unit/lib/bootstrap-offpipeline.test.mjs` (3 subprocess tests) — `--only simplify/**` renders; bootstrap
  schedules `render simplify (missing)`; skips when fresh.

### Removed — router-migration verification apparatus + `router-metadata.json` (9.67.0)

The router migration finished at v9.0.0-alpha; its verification scaffolding had become pure friction — every
`skills/*/reference/*.md` edit required re-stamping a `migration-manifest.json` bodyHash. Stripped the whole apparatus.

- **Deleted (19 files):** `scripts/verify-router-migration.mjs` (the 8-check verifier), `scripts/migrate-router.mjs`,
  `scripts/verify-routing-resolution.mjs`, the three `scripts/relocate-wf*.mjs` one-shot relocators,
  `scripts/rewrite-review-refs.mjs`, `tests/migration-fixtures.json`, the 4 `migration-manifest.json`, all 6
  `router-metadata.json`, and `.github/workflows/verify-router-migration.yml`.
- **`router-metadata.json` was runtime-read; its data is inlined, not lost.** `skills/review/SKILL.md` already
  duplicated the 7 aggregate compositions and the model split in prose — that prose is now source-of-truth (model rule:
  `haiku` default; `architecture`/`refactor-safety`/`security` → `sonnet`). Every `wf-quick`/`wf-meta` reference already
  named its literal model; only the "resolved from `router-metadata.json`" provenance clause was removed.
- **`npm run verify`** is now `verify-doc-site.mjs` only. The fragment-validity contract (the former Check 7) still runs
  standalone via `node scripts/verify-fragment.mjs`; write-time sibling-presence enforcement via the hook is unchanged.
- `.gitattributes` LF rule kept (now justified by the snapshot / fragment-determinism `sha256`, not the manifest).
  341 tests pass; build-freshness unaffected (none of the deleted scripts are build entry points).

### Fixed — sibling-YAML validation lens + plan false-positive; allowlist now {plan, review, design, simplify-run, ship-run} (9.66.0)

The post-write-verify hook keys the sibling-`.yaml` schema on the `.md`'s `type:` (`fragmentOwningType`), not the
`.yaml`'s own `artifact:` field. Re-validating that way against the FULL artifact corpus across the registered repos
exposed that v9.62.0 reconciled `plan` against a single artifact — so 12/12 real `plan` siblings would have been
BLOCKED (exit 2) once installed. The schema fixes shipped runtime-read in the prior commit; this bundles the allowlist
correction and bumps the version.

- **plan** reconciled against all 12 real siblings: `modules` accept id-form, name-form, or plain strings; `rev` ≥ 0;
  `files[].delta` = number | string | `{ add, rem }`; `risks` no longer require `title` and allow severity `resolved`;
  `edges[].kind` is a free string.
- **ship-run** reconciled (no required `artifact`; free-form stage `name`/`status`; free-string check `kind`) and ADDED
  to the allowlist — it has 2 real siblings (they omit `artifact:`, which an earlier field-keyed scan missed).
- **review** findings accept `{triage,status,message}` as well as `{confidence,action,msg}`; dimensions accept the live
  per-severity `{key,status,blocker,high,med}` shape.
- **review-dimension** REMOVED from the allowlist: per-dimension reviews are authored as `type: review-command`, so the
  hook (keying on `.md` type) never reaches the `review-dimension` schema — the entry was dead. Its schema stays
  reconciled for other consumers.
- Every allowlisted type now passes its ENTIRE real corpus (plan 12/12, review 3/3, design 1/1, simplify-run 1/1,
  ship-run 2/2); adversarial malformed shapes still rejected. The 9 unexercised / sibling-less types stay out.

### Added — reconcile + write-validate 4 more sibling-YAML types against the real corpus (9.65.0)

Continues the `plan` reconciliation. Scanned all 71 sibling `.yaml` files across the 6 registered repos
and found only 5 of 15 artifact types are exercised anywhere: `plan` (done), `review`, `review-dimension`,
`design`, `simplify-run`. Reconciled the four against the live corpus and added them to the write-time
validation allowlist; all four now pass their *entire* real corpus while malformed shapes are still rejected.

- **`review-dimension`** — `summary` cap raised 500→2000 (real summaries run to ~571 chars); `findings[].line`
  accepts `null`/string (real reviews emit null lines). 29/29 real artifacts pass.
- **`review`** — dropped `parent`/`model`/`run_at` from `required` (real aggregates omit them); `dimensions[]`
  accepts the live per-severity `{key,status,blocker,high,med}` shape alongside legacy `{name,count}`; findings
  accept the `{triage,status,message}` convention as well as `{confidence,action,msg}` (`msg` no longer
  required). 3/3 pass.
- **`design`, `simplify-run`** — already accepted their real artifacts; added to the allowlist as-is (n=1 each).
- **`SIBLING_YAML_VALIDATED_TYPES`** = {plan, review, review-dimension, design, simplify-run}. The other 10 types
  (`description`, `rca`, `design-critique`, `design-audit`, `profile`, `benchmark`, `experiment`, `instrument`,
  `ship-run`, `sync-report`) have **no real artifact in any registered repo**, so their schemas can't be
  validated empirically and stay OUT of the allowlist — adding a guessed schema would arm a write-time block
  (exit 2) on the first author of that type. They join only when a real artifact proves the schema.
- New unit coverage mirrors the real review/review-dimension shapes + malformed rejection.

### Docs — sync the `plan` reference to the reconciled sibling-YAML schema (9.64.0)

v9.62.0 reconciled `siblingYamlSchemas.plan` and wired write-time validation, but documented the
convention only in the schema's `description` fields — routing *around* the `verify-router-migration`
content-integrity gate rather than through it. This brings the canonical reference into agreement and
re-stamps the manifest the honest way.

- **`skills/wf/reference/plan.md` → Step F** now describes the live sibling-`.yaml` convention authors
  actually write: `modules` as `string | {id,label,role}`; `files[]` carrying the `status` change-type
  (what the file-change topology colors by — *not* `role`, which is now a free-string category), the
  `module` id-ref, string/`~` `loc`, and object-or-string `planned_change`; `edges` `kind`/`type`/`label`;
  `risks` `severity`/`detail`/`mitigation`. Documents that `post-write-verify` **blocks (exit 2)** a
  malformed `plan` sibling `.yaml` (gated by `hooks.validateSiblingYaml`).
- **`skills/wf/migration-manifest.json`** re-stamped via `migrate-router --router wf` so the gate passes
  on the edited body — only the `plan` entry's `bodyHash`/`bodyBytes` (and the regenerated timestamp)
  moved; no other reference touched.
- No code or schema change — reference doc + manifest only. Version bumped so the doc-site brand and the
  bundled `PLUGIN_VERSION` stay single-sourced.

### Added — serving daemons heal version-stale views in the background (9.63.0)

The render-time version gate (9.60.0) forces a clean re-render whenever a view's recorded
`.last-render` version differs from the running plugin — but only when a render is *invoked*. After an
upgrade, a quiescent repo's already-rendered pages stayed frozen at the old version (old markup under
freshly-recopied CSS = a split-brain page) until something happened to re-render it. The serving
daemons now supply the missing caller, off the HTTP request path. See STALE-RENDER-HEAL-PLAN.

- **Heal controller** (`lib/heal-render.mjs`) — a bounded, level-triggered healer. The hub's
  reconcile tick (and a new timer on the standalone fallback daemon) asks it to `consider` each view
  every tick; on version drift it spawns a background `render-sunflower --clean` for that repo
  (`cwd=repoRoot` — the renderer has no `--project-root` flag), and the existing `.last-render` watch
  fires live-reload so open tabs refresh. Triply bounded: a `maxConcurrent` cap, a per-repo
  `cooldownMs`, and a `maxAttempts` ceiling that surfaces a visible `failed` state instead of
  respawning a wedged render forever.
- **Decoupled from requests** — heal is timer-driven, never request-driven, so a remote GET over a
  public binding can never trigger a render. Drift heals in either direction (the installed daemon's
  version is authoritative for the machine); an unversioned pre-9.60 view counts as stale.
- **Config** (`staleRender` in the machine-wide `~/.sdlc/hub-config.json`) — `heal` defaults **on**;
  `maxConcurrent:1`, `cooldownMs:60000`, `maxAttempts:3`. Reaches both daemons via env at spawn
  (`SDLC_STALE_RENDER`, like `codeBrowser`). `heal:false` keeps detection-only — the hub still flags
  `stale` in health.
- **Observability** — `/__sdlc/health` now reports each entry's `renderedVersion` + `stale` (read
  live from `.last-render`) and a top-level `heal` snapshot (`inFlight`/`queued`/`failed`); the
  registry entry carries `renderedVersion` too.
- Tests: a heal-controller unit suite (drift detection, the bounds, retry→failed, direction-agnostic
  healing, spawn shape) and hub integration (reconcile heals a stale view via an injected spawn stub;
  health flags `stale` with heal off).

### Changed — reconciled the `plan` sibling-YAML schema to the live convention + wired write-time validation (9.62.0)

Follow-up to 9.61.0. The crash was one symptom of a deeper drift: `siblingYamlSchemas.plan`
described a dialect agents no longer author, and `validateSiblingYaml` (the validator that would
have caught it) existed but was **never called outside tests**. Reconciled the contract so the
schema, renderer, and a newly-wired hook all agree.

- **Schema** (`tests/frontmatter.schema.json`) — `siblingYamlSchemas.plan` now matches what agents
  write: `modules` accepts `string | {id,label,role}`; `files[]` gains `module` (id ref) and
  `status` (change-type) and accepts a category `role`, string/`~`-prefixed `loc`, and string
  `planned_change`; `edges` accepts `type`/`label`; `risks` accepts `severity`/`detail`/`id`/
  `mitigation`; `history` accepts an array; `parent`/`rev`/`risks` are no longer required. Verified
  the real authored corpus validates while genuinely-malformed YAML (e.g. a `modules` object with no
  `id`) is still rejected.
- **Renderer** (`renderers/plan.mjs`) — the file-change topology now colors by `status` (falling
  back to a recognized `role`, else `modified`). Fixes a latent bug where the new convention's
  category `role` (`config`/`ui`/…) matched none of `new`/`deleted`/`external`, silently painting
  every file as "modified."
- **Hook** (`hooks/post-write-verify.mjs`) — wired `validateSiblingYamlFile` into write-time
  verification: a present sibling `.yaml` for a reconciled type is validated against its schema and
  BLOCKS (exit 2) on a violation. Scoped to `SIBLING_YAML_VALIDATED_TYPES` (currently `plan`) so the
  14 not-yet-reconciled type schemas can't false-positive; gated by the new
  `hooks.validateSiblingYaml` config flag (default true, opt-out).
- Tests for the reconciled schema (rich + legacy accepted, malformed rejected), the `status`-based
  coloring, and the hook block + opt-out.

### Fixed — rich object-form sibling YAML no longer crashes a renderer into prose-dropping fallback (9.61.0)

**Root cause — a renderer crash silently dropped the markdown prose.** A plan slice whose sibling
`.yaml` authored `modules:` in the rich object form (`- id / label / role`, with files referencing
them via `module:`) crashed `renderers/plan.mjs`: `fileTopologySvg` assumed `modules` was an array
of path-prefix *strings* and called `b.mod.toUpperCase()` on an object → `TypeError`. The render
dispatch catches any typed-renderer throw and falls back to a generic renderer whose body logic was
`fragment ? fragment : prose` (XOR) — so for a fragment-bearing artifact the **entire markdown prose
vanished**, leaving only the fragment. The page was also frozen at an old `data-sdlc-version` because
no re-render had run since, masking it as staleness; re-rendering on current code reproduced the
throw deterministically.

**Fixes.**
- `fileTopologySvg` now normalises `modules` to `{ key, label }`, accepting both legacy path-prefix
  strings and `{ id, label, role }` objects, and buckets files by their declared `module:` id (else
  by path prefix). The module label is coerced to a string before display. Legacy string-form plans
  render byte-identically (snapshots unchanged).
- Guarded the remaining string-method-on-YAML-value sites of the same class: plan data-flow lane
  labels (`renderers/plan.mjs`) and the RCA timeline/causal-chain `kind`/`title`/`body`
  (`renderers/rca.mjs`).
- `renderers/plan.mjs` wraps figure construction in a guard: a malformed sibling YAML degrades the
  figure to the placeholder topology instead of taking down the whole render.
- Structural safety net: the generic fallback renderer (`scripts/render-sunflower.mjs`) now emits
  **both** the fragment and the markdown prose, so no future typed-renderer crash can silently drop
  an author's prose.
- Regression tests cover object-form modules (prose + fragment + topology survive) and figure
  degradation.

### Fixed — template/version changes now re-render every page; mobile nav surface polish (9.60.0)

**Root cause — stale chrome after template changes.** The additive (incremental) render keys
dirtiness on source-artifact mtime vs output-HTML mtime only (`renderers/_mtime.mjs#isDirty`), with
no template/renderer/CSS/version component. So a shell or stylesheet change that bumps the plugin
version *without touching any artifact* left every already-rendered page frozen at its old chrome —
while the unconditionally-recopied assets raced ahead, producing split-brain pages (current CSS over
stale markup). Observed in the wild: an `osce` dashboard stamped `data-sdlc-version="9.35.0"`
serving the pre-9.53 tabbar (Home/Overview/Up, no bottom sheet) under v9.59 CSS — the entire 9.53
nav unification had never reached it.

- **Version gate.** `.last-render` now records `version`, and a render forces a clean pass when the
  recorded version differs from the running `PLUGIN_VERSION`. A missing/unparseable record (first
  render, or post-clean) stays additive — no clean loop. Verified end-to-end: an unchanged
  re-render still skips every artifact page (no perf regression); a version-rewound re-render
  rewrites all of them.
- `PLUGIN_VERSION` is now **exported** from `renderers/_shell.mjs` and shared by the renderer and
  the manifest, so the script no longer carries its own version literal (one fewer bump-spot).

**Mobile nav surface (`<=720px`).**

- **Active tab on deep pages.** The bottom tabbar lit no tab below depth 2 (Overview was active
  only at depth exactly 2), so stage/artifact pages lost their "you are here" cue. Overview now
  owns the section root *and everything nested under it* — exactly one tab is always active.
- **Breadcrumb truncation fixed end.** The appbar crumb clipped the *current* segment off-screen on
  deep trails (only the last item got ellipsis, with no shrink discipline). It now pins the current
  segment to the right and fade-clips the ancestor chain on the left.
- **Honest disclosure semantics.** The menu sheet dropped its misleading `role="dialog"` (it traps
  no focus and inerts no background) and is now a plain labelled disclosure; `sdlc.js` moves focus
  into the sheet on open and restores it to the menu control on close.
- **Redundant footer hidden on mobile** (its up/updated/md links all live in the menu sheet), and
  the tabbar's hardcoded translucent fill became a `--paper-glass` token so a future theme has one
  override point.

Five new shell regression tests pin the tabbar active-state and the disclosure semantics. Renderers
are bundled, so `dist/` is rebuilt in the same commit.

### Changed — slug dashboard stats are now all derived from artifacts, so they're always current (9.59.0)

Follow-up to 9.58.0. The slug-overview callout band (and mobile tiles) read `LOC TOUCHED`,
`TESTS`, and `BLOCKERS` from `00-index` frontmatter fields that nothing maintains, so they showed
a permanent `—`/`0`. Every value now derives from the artifacts on disk via one shared
`slugStats()` helper (used by the desktop band, the mobile tiles, and the verify caption, so they
can't drift):

- **LOC TOUCHED** — lines added + removed from the implement roll-up (`metric-total-lines-*`),
  summed across implement leaves when no roll-up exists. (osce: `26.2k`.)
- **REVIEWS** — the count of review *dimensions* (`review-command`), excluding the `review` index
  roll-up (which was inflating it by one). (osce: `14`.)
- **BLOCKERS** — blocked slices in the roster plus verify leaves flagged `has-blockers`, instead
  of a never-written index field. (osce: `0`.)
- **TESTS → CHECKS** — the cell is **relabelled CHECKS** and shows the verify-stage gate checks
  passed (`metric-checks-passed`, passed/run when any failed) — the structured verification metric
  this workflow actually records. The label is honest: the schema has no unit-test count (those
  live only in prose). (osce: `175`.) Index fm overrides still win where a human sets one.

Two `osce`-shaped regression assertions pin the derived band values. Renderers are bundled, so
`dist/` is rebuilt in the same commit.

### Fixed — slug dashboard miscounted slices, progress, and LOC by reading leaf artifacts instead of roll-ups (9.58.0)

The slug overview (`00-index`) and slice-index dashboards recomputed their headline numbers by
scanning per-artifact leaf files, whose frontmatter tracks a *different* thing than the dashboard
shows — so wherever the leaf and the index roll-up diverged, the UI showed the (younger, wronger)
leaf. On a completed 16-slice workflow this surfaced as five contradictions:

- **Slice count off by one** (`17 slices`, was `14`). `stageArtifacts` counted a stage's own
  `*-index` roll-up as a work item — `03-slice.md` is itself type `slice-index`. It now counts
  work-item types only, which also de-inflates the plan/implement/verify/ship counts.
- **Implement progress wrong** (`1/16`, should be `16/16`). The caption counted slice-**stage**
  file statuses (all `defined`, one stray `complete`) instead of the implement roll-up. It now
  reads `05-implement.md`'s `slices-implemented`/`slices-total`, falling back to implement-leaf
  completions over the slice roster.
- **Slice-index card showed `complete 0`** while badged `complete`. The card counted the leaf
  `defined` statuses; it now overlays the index's authoritative `slices[].status` roster onto
  each leaf (keeping the leaf's richer per-slice metadata).
- **`PROGRESS 0/0`** — a schema mismatch: `progress` is a stage→status map (`intake: complete`…),
  not a `{done,total}` counter. It's now read as the map it is (`done = count(complete)`).
- **`LOC TOUCHED —`** — read from the index frontmatter, where it's never written; it now derives
  from the implement roll-up's `metric-total-lines-added/removed`.

Every change keeps a graceful fallback to the prior leaf-derived behavior when a roll-up is
absent, so sparse/early workflows don't regress. Two `osce`-shaped regression tests lock the
counts in. (Two related presentation issues — non-monotonic per-stage dates and queued stations
showing per-slice artifacts — are tracked separately.)

### Fixed — code browser was unusable on phones; mobile is now single-pane master-detail (9.57.0)

The in-browser code browser (v9.52.0) only ever had a desktop layout. Its sole mobile rule
stacked the two panes and capped the file tree at `45vh`, so tapping a file rendered it
*below* a 365 px tree that never collapsed — on a 375×812 phone the viewer landed at y=439
with ~44 % of the screen, and you had to scroll past the whole tree to read what you tapped.
The 3-item topbar also crammed into 375 px and wrapped to a ragged 60 px.

Mobile (`≤720px`) is now a proper **single-pane master-detail** flow:

- The tree owns the full screen until a file is chosen; the empty "Select a file" viewer no
  longer eats the lower half.
- Selecting a file sets `.cb-detail` on the split, which swaps the tree out for a full-height
  viewer (code starts at the top, not below the tree). A `‹ Files` bar returns to the tree
  with the expansion state preserved.
- The topbar collapses to one tidy row (`brand · code ⎇ branch`); the "read-only working
  tree" hint is dropped and the crumb truncates instead of wrapping.

Desktop is byte-for-byte unchanged — the swap rules are scoped inside the `≤720px` media
query, so the `.cb-detail` class is inert above the breakpoint and both panes stay visible.
Implemented in the code-browser bundle's own chrome (`view-src/code-browser/`), independent of
the v9.53.0 served-page nav, and rebuilt into `dist/code-browser.{js,css}`.

### Fixed — mobile nav chrome never rendered; navigation unified across all viewports (9.53.0)

The M-S1 mobile appbar + tabbar have been **dead since they landed**: their reveal rules
(`.m-appbar { display:block }` in the ≤720px responsive block) sat *earlier* in `sdlc.css`
than the mobile component library's default-hidden rule (`.m-appbar, .m-tabbar { display:none }`)
— same specificity, so the later hide always won. Since the desktop `.b-topbar` is also
hidden at ≤720px, phones rendered **no chrome at all**. The reveals now live in the mobile
library's own media block, after the hide rule, with NOTE comments in both places so they
can't drift apart again.

On top of the fix, the navigation surface is now one model — brand/home, breadcrumb trail,
real page actions — rendered per viewport from the same shell inputs:

- **Mobile menu sheet** (`<=720px`): the tabbar's redundant *Up* tab (it duplicated the
  appbar's ← back) is replaced by **Menu**, a CSS-only bottom sheet (`#m-menu` checkbox +
  label, the hub landing's CSP-safe no-JS pattern) listing **Places** (brand → home, every
  breadcrumb level, current page marked `aria-current`) and **Links** (`md ↗` source,
  `↑ up`, updated date). `sdlc.js` layers Escape-to-close, close-on-navigate, and a
  bfcache `pageshow` reset on top.
- **Serve-time hooks flow to phones.** The sheet carries the same `class="brand"` anchor
  and `class="actions"` cell as the desktop topbar, and the hub's brand→hub-root rewrite +
  `code ↗` injection are now **global** (the actions pattern widened to
  `class="actions[^"]*"`) — so under the hub, mobile finally gets a path to the hub root
  and the code browser. Fixtures in the hub + code-browser tests now mirror the two-anchor
  shell and pin both rewrites.
- **Honest desktop topbar.** The fake `⌘K to search · viewing as you` chrome is removed
  (no handler ever existed; VIEW-FEATURE-IDEAS #1/#9 — a real palette remains future work);
  the actions cell now holds the real `md ↗` source link plus the injected `code ↗`. In the
  720–880px band the breadcrumb truncates with an ellipsis instead of disappearing.
- **Hub landing gets its first responsive rules** (`<=720px`): tighter padding, wrapping
  inbox rows, full-width reason pills, larger tab touch targets.
- Stale version stamps fixed: the shell's `?v=` asset cache-buster (9.35.0 → current; was
  flagged in CODEBASE-BROWSER-PLAN) and the `INDEX.yaml` manifest version. Returning
  browsers actually fetch the new CSS/JS.

### Added — in-browser code browser for every served repo (9.52.0)

Every served repo now has a read-only **source browser** — a lazy file tree plus a
syntax-highlighted viewer — at `/r/<id>/__code/` under the hub and `/__code/` under the
standalone daemon. The repo topbar gains a serve-time **code ↗** link and each hub landing
card a **code →** affordance. It browses the *working tree*: gitignored files are shown and
badged `ignored` (generated artifacts and local files are first-class), while `.git/`
internals and secret-shaped files (`.env*`, keys, certs) are never served.

- **Backend** (`lib/code-browser.mjs`): `tree`/`blob`/`raw` endpoints behind a dedicated
  containment kernel — string-level rejects, lexical prefix containment, post-symlink-realpath
  containment, and a deny gate applied to both the requested path and its resolved target (the
  layer that also closes Windows trailing-dot/8.3-alias tricks). Ignored-badging via one
  TTL-cached `git ls-files --others --ignored --directory` spawn; text blobs cap at
  `maxBlobBytes` with a raw fallback; binaries are never inlined; `raw` serves text as
  `text/plain` (never `text/html`), marks every response `nosniff`, and attaches the strict CSP.
- **Frontend bundle** (`view-src/code-browser/` → committed `dist/code-browser.js|.css`):
  vendored kibo-ui tree + code-block components (animation dependency stripped, lazy
  per-folder loading added), React 19, and fine-grained no-WASM Shiki (`shiki/core` + the
  JavaScript RegExp engine) under a custom warm-paper TextMate theme. Nine grammars ship;
  `typescript`/`jsx` alias onto the `tsx` grammar so three overlapping JS-family grammars
  don't ship (~990 KiB minified total — above the plan's ~600 KB soft budget; the remainder
  is react-dom plus nine grammars with no redundancy left to trim). Tailwind v4 builds the
  CSS at build time (CSS-first `@theme`, no config file). Both artifacts are committed and
  served verbatim — end users still never `npm install`.
- **Build** (`scripts/build.mjs`): a second, browser-platform esbuild target plus a Tailwind
  CLI step in the same script; the CI freshness gate and the pre-commit rebuild now also
  trigger on `view-src/**` and smoke-check the bundle artifacts.
- **Config** (`~/.sdlc/hub-config.json` `codeBrowser.*`): `enabled` (machine-wide kill
  switch, default on), `maxBlobBytes`, `maxTreeEntries`, `lazyTree` (default on),
  `showIgnoredBadge`, `serveSecrets`, `denyGlobs`. Delivered to both daemons via env at
  spawn; config edits restart the hub via the existing hash-drift detection.
- **Security hardening shipped with the feature.** The standalone per-repo daemon gains the
  hub's Host-header allowlist on the new `__code` routes (a DNS-rebinding defence it
  previously lacked; view-route behaviour unchanged), with tailnet MagicDNS names admitted
  via `--allowed-hosts` exactly like the hub. `serveSecrets: true` is honored **only on a
  strictly-loopback binding** — under allow-all-hosts or an allowlisted tailnet Host the
  secret denylist stays active regardless, so changing the binding can never retroactively
  leak `.env` files.
- **Docs**: `reference/serve.html` documents every `codeBrowser.*` key, the deny-glob
  grammar, and the tailnet-exposure note (the source browser is a strictly larger surface
  than the rendered views).
- Tests: 25 new (kernel hostility incl. symlink escapes, deny grammar, walk badging/caps,
  blob kinds, both daemons end-to-end over HTTP, Host-gate allow/deny, secrets-vs-exposure).

### Fixed — render/hook project root anchored at the git toplevel (9.51.0)

Sessions parked in a repo subfolder minted stray `<subfolder>/.ai/_view` trees with empty
dashboards (three found in one live repo, one nested inside a workflow slug dir): the render
hook trusted the session cwd verbatim and the renderer used raw `process.cwd()`, while
registry identity already climbed to the git toplevel — the two layers disagreed about where
the project was.

- New `lib/project-root.mjs` `resolveProjectRoot()`: the nearest ancestor owning
  `.ai/workflows` wins (monorepo-safe, capped at the git toplevel; a stray `_view`-only dir
  never anchors), else the git toplevel, else the start dir unchanged (non-git fallback).
- Wired into the hooks' project-root resolution (including hook-log writers and the
  SessionStart bootstrap spawn), both stages of render-on-artifact-write, the renderer's
  main/bootstrap entrypoints, and the serve daemon's cwd-derived default — an explicit
  `--project-root` still wins.
- Covered by `tests/unit/lib/project-root.test.mjs` (subfolder cwd, slug-dir cwd with a stray
  `_view`, monorepo nearest-wins, non-git fallback).

### Added — hub serves the plugin docs site + uniform hub-aware navigation (9.50.0)

The multi-repo hub now serves the plugin's own documentation site and links it from the
inbox, and the serve-time "you are under the hub" rewrite is applied uniformly across every
page type instead of only `INDEX.html`. This closes the navigation story: from the inbox you
can reach every repo → slug → stage *and* the docs, and from any served page the brand takes
you back to the hub.

- **Docs at `/docs/`.** The hub serves `docs/site` (the first-party plugin docs) under
  `/docs/`, with a `/docs` → `/docs/` redirect so the docs' relative links resolve against the
  docs root. The inbox header gains a **Plugin docs →** link, present in the empty-registry
  state too (exactly what a brand-new user with no repos needs). Routing reuses the same
  audited containment kernel as the `/r/<id>/` repo routes, so a traversal can never escape the
  docs tree.
- **First-party docs CSP.** `/docs/` responses carry a relaxed CSP that admits the docs'
  inline nav script and the Mermaid CDN import; repo views keep the strict `script-src 'self'`
  (their `.html.fragment` output is semi-trusted). The relaxation is scoped to `/docs/` alone.
- **Uniform hub brand + live reload.** The serve-time transform (repo-id meta, live-reload
  injection, brand→hub rewrite) now keys on the `.html` extension, not just `INDEX.html`, so
  project-context pages (`project/PRODUCT.html`, `project/ship-plan.html`) get the same hub
  brand and live reload as every slug/stage page instead of being served untransformed.
- **Honest home affordance.** When the hub repoints the topbar brand at the hub root it now
  relabels it **“sdlc hub”** — clicking “.ai/workflows” and landing on the multi-repo hub was
  a label/destination mismatch. The breadcrumb's first “sdlc” crumb stays the repo-local home,
  giving a clean two-tier trail (hub → repo → slug → stage).
- **Shared-kernel `indexFile` option.** `resolveRequestPath` gained an `indexFile` option
  (default `INDEX.html`) so the docs' lowercase `index.html` resolves through the one audited
  path resolver rather than a second, divergent one.

### Added — slug-branch identity: repo-scoped registry ids + branch-aware hub (9.49.0)

The multi-repo hub keyed each registry entry's id off `hash(repoRoot + HEAD-branch)`.
That single choice produced three defects: **phantom duplicates** (rendering on `main`,
switching to `feat/x` in place, and re-rendering forked one entry into two that both pointed
at the same branch-blind `.ai/_view`), **aliased routes** (`/r/<id_main>/` and
`/r/<id_featx>/` served byte-identical last-render-wins content), and **no merge/delete
awareness**. Root cause: branch was treated as a property of the *checkout* (one volatile
HEAD) when it is really a property of the *slug* — every `00-index.md` already declares its
own schema-required `branch` / `branch-strategy` / `base-branch` / `pr-number`, loaded by the
scanner but never surfaced. This release moves branch *inside* the entry (per slug) and keys
identity off the repo. See `SLUG-BRANCH-IDENTITY-PLAN.md`.

- **Per-slug branch metadata (Slice 1).** `loadWorkflowIndex` + `collectSlugMeta` now surface
  `branch` / `branchStrategy` / `baseBranch` / `prNumber` / `prUrl` on each slugMeta row. The
  unset sentinels seen in live repos — `branch: ""` under `branch-strategy: none`, and
  `pr-number: 0` / `pr-url: ""` for no-PR — are normalised to `null` at this single plumbing
  point so downstream grouping and liveness never re-distinguish `""` from absent.
- **Repo-scoped identity + v1→v2 migration (Slice 2).** `computeEntryId` now hashes
  `repoRoot` ALONE; the collision rule is branch-insensitive; the checkout's HEAD is stored as
  informational `headBranch` (no longer identity). `REGISTRY_VERSION` is bumped to **2** and a
  pure-on-read migration re-keys v1 entries off `repoRoot` and merges any that collapse —
  unioning slugMeta by slug, latest `updatedAt` winning scalar fields, earliest `registeredAt`
  preserved. The same idempotent re-key powers the merged read view, so a stale pre-upgrade
  shard can't resurrect a phantom duplicate. **One-time route-URL break**: existing
  `/r/<id>/` bookmarks change once (ids drop the branch); they are *more* stable thereafter.
- **Repo → branch → slug grouping (Slice 3).** The hub landing page renders one card per
  repo (the worktree, a distinct `repoRoot`, gets its own card) with the HEAD branch shown as
  informational context, and groups that card's slugs into per-branch sub-lanes driven by
  `branch-strategy`: `dedicated` → its own lane, `shared` → a clustered lane, `none` → under
  `base-branch`/trunk (never a literal empty lane). The cross-repo inbox row now shows each
  slug's declared branch.
- **Branch liveness — soft badges (Slice 4).** New `lib/branch-liveness.mjs` classifies each
  slug's branch as `live` / `merged` / `gone` / `unknown` against its own repo (local git for
  ref-existence + base-ancestry; a best-effort, network-guarded `gh pr view` for merged PRs).
  Computed at render time and opportunistically refreshed on the hub's `reload()` (local-only,
  so a reload never blocks), it renders a soft `merged` / `branch gone` badge and a fourth
  inbox attention reason. It **never** deletes a slug or entry — the user closes the workflow.

Invariants preserved: `/r/<id>/` still routes through `validateEntry` (no widening of path
containment), the hub renders fully in-memory (all new fields ride in slugMeta — zero
per-request disk/git), and every liveness/registry write is best-effort and never throws.
Phase-0 survey of 8 live repos (≈50/50 gitignored-vs-committed `.ai/workflows`) confirmed the
branch sub-lanes earn their complexity. 265 tests pass; dist rebuilt.

### Changed — extend sibling-fragment enforcement to 3 more fragment-owning types (9.48.0)

v9.47.0 hard-blocked a missing sibling `.yaml` for the 10 fragment-owning types in
`post-write-verify`'s `RICH_TIER_TYPES`. But 3 more agent-authored types render a rich
tier through their own renderer (`review-dimension.mjs`, `design-audit.mjs`,
`design-critique.mjs`) yet were never gated — a missing sibling there got zero signal.
This release adds them to the block set (by their literal frontmatter `type:`):

- **`review-command`** — the per-dimension review files (`07-review-<command>.md`). These
  are written by the Step-3 review sub-agents, so this also closes a **delivery gap**:
  `skills/wf/reference/review.md` now injects the sibling-authoring step into the review
  sub-agent prompt (the sub-agent holds that dimension's findings in context), mirroring
  the v9.47.0 plan fix. A clean, zero-finding dimension opts out with `fragment: none`.
- **`design-audit`** (`/wf-design audit`) and **`design-critique`** (`/wf-design critique`)
  — both are orchestrator-written and already carried the "write the sibling `.yaml` +
  `.html.fragment`" directive, so adding them to the gate is sufficient.

The two remaining fragment-rendering types — `sync-report` (`/wf-meta sync`) and
`docs-index` (`/wf-docs`) — are deliberately left **ungated**: they are
automation-regenerable snapshots (`regenerable: true`), rewritten every run, so a hard
block would wedge the regenerator rather than prompt an author. Enforcement now covers
13 of the 15 fragment-rendering types; the 2 exclusions are by design.

### Fixed — rich-tier sibling fragments now actually get authored (9.47.0)

The sunflower "rich tier" (file-change topology, files-touched tables, verdict
heatmaps, deploy timelines) renders from a sibling `<stem>.yaml` + `<stem>.html.fragment`
written next to each rich artifact `.md`. In practice those siblings were **never
authored in live repos** — every rich page silently fell back to plain prose — for
two reasons this release fixes:

- **Routing gap (plan, parallel mode):** the per-slice plan files are written by
  sub-agents, but the MANDATORY "write the rich `.yaml` + fragment" step (Step F)
  lived only in the orchestrator's section and was never injected into the sub-agent
  prompt. `skills/wf/reference/plan.md` now makes sibling authoring an explicit part
  of each per-slice sub-agent's job, and requires the orchestrator to pass Step F
  into every sub-agent prompt.
- **No teeth (all rich types):** a rich `.md` written without its sibling `.yaml`
  produced only a **non-blocking** reminder, which agents routinely skipped. The
  `post-write-verify` hook now **BLOCKS (exit 2)** when a rich-tier artifact (`plan`,
  `review`, `design`, `ship-run`, `rca`, `benchmark`, `experiment`, `instrument`,
  `profile`, `simplify-run`) lands without its mandatory `.yaml`, and softly nudges
  when only the optional `.html.fragment` is missing. A contract-compliant agent
  (which writes the `.yaml` first) never trips the block.

Escapes: opt a single artifact out with `fragment: none` in its frontmatter (for a
rich artifact with genuinely no structured data to project); disable enforcement
repo-wide with `hooks.remindMissingFragments: false` in `.ai/sdlc-config.json` (now a
recognised config key — it was previously rejected by the config schema, a latent
bug also fixed here).

Also corrected the stale `slices/<slice>/04-plan.*` and `ship/<run-id>/09-ship-run.*`
**nested** path models in `plan.md`, `ship.md`, and `reference/fragment-author-contract.md`
to the **flat** layout the workflow actually emits (`04-plan-<slice>.*`,
`09-ship-run-<run-id>.*`) — writing siblings to a non-existent nested path was a third
way they went missing.

### Added — system-tray control app with opt-in logon autostart (9.46.0)

A user-launched **system-tray (notification-area) app** that controls the existing
sunflower hub — health summary, open dashboard, refresh registry, restart/stop,
open config/logs, per-repo-serve toggle, and an opt-in "Start at login" autostart.
Ships **fully self-contained** (committed Go helper binaries + icons + esbuild
bundle), so it runs on a fresh clone with **zero `npm install`**. See
`TRAY-APP-PLAN.md`. Run with `npm run tray` (or `node dist/tray.mjs`,
`.\scripts\tray.ps1`).

- **Pure, tested control layer.** `lib/tray-actions.mjs` (verbs: `getHealth`,
  `openDashboard`, `refreshRegistry`, `restartHub`, `stopHubAction`, `openConfig`,
  `openLogs`, `togglePerRepoServe`, `ensureHubOnLaunch`, …) and `lib/tray-format.mjs`
  (`formatHealth` + `fmtUptime`/`fmtBytes`/`fmtRelTime`) are pure/injectable — every
  icon state (hub-up, per-repo-up, down, stale) is a fixture unit test, no live
  server. New `writeHubConfig` completes the hub-config read/write pair.
- **Own the helper protocol (no systray2 JS dep).** `lib/tray-protocol.mjs` speaks
  the systray2 Go helper's line-delimited JSON directly. The npm package's binary
  resolver is cwd/`__dirname`-bound and breaks once esbuild bundles it; owning the
  ~120-line protocol fixes that *and* drops its heavy `request`/`fs-extra` transitive
  deps from the shipped bundle. The vendored binaries live in `bin/tray/`; the tray
  copies the right one to `~/.sdlc/bin/` (writable) before running.
- **Rides the shared build.** `scripts/tray.mjs` is a normal entrypoint in
  `scripts/build.mjs` → `dist/tray.mjs` (depth-1 ESM, deps inlined), covered by the
  existing dist/ freshness gate. A `--selfcheck` mode verifies binary + icon + format
  dep-free for CI. Icons are generated by `scripts/build-icon.mjs` (sunflower mark →
  `app-icon{,-down,-stale}.{ico,png}`).
- **Opt-in logon autostart (P5).** `lib/tray-autostart.mjs` writes a per-user
  launcher (Windows Startup `.vbs` / macOS LaunchAgent / Linux XDG) whose presence
  is the on/off state — no admin, no service. When enabled, the tray ensures the hub
  at logon (idempotent → adopts a running hub) and self-heals a launcher left
  pointing at a relocated bundle after an upgrade.
- **Provenance.** Helper binaries vendored from `systray2@2.1.4`'s `traybin/`. The
  one-off regen tools (`sharp`/`to-ico`/`systray2`) are intentionally **not** in
  `devDependencies` so `npm ci`/CI stays lean and vuln-free; regen commands are in
  `package.json` `comment:tray`.

### Changed — self-contained build: retire the runtime `npm install` (9.45.0)

A fresh marketplace install now runs with **zero manual steps and zero runtime
`node_modules`**. Every Claude-invoked entrypoint is esbuild-bundled (deps
inlined) into committed `dist/*.mjs`; the only `npm install` left is a
maintainer concern (building + tests). See `SELF-CONTAINED-BUILD-PLAN.md`.

- **Root cause it fixes.** The third-party deps (`markdown-it`, `js-yaml`,
  `ajv`/`ajv-formats`) reached users **only** via an undocumented manual
  `npm install` in the plugin dir. The **SessionStart hook** imports `loadConfig`
  → `lib/config.mjs`'s **top-level** `import 'ajv-formats'`, which throws at
  module-load (before any try/catch) on a fresh install — a silent hard-crash
  (Claude tolerates hook failures), so no orientation and no auto-render. It only
  "worked" on dev machines where `node_modules` was installed once.
- **Build (`scripts/build.mjs`, `npm run build`).** One esbuild call, many
  entrypoints → `dist/` at **depth-1** (`--format=esm --platform=node
  --target=node20`). The depth-1 invariant is load-bearing: bundled `lib/` code
  reads plugin-root files via `resolve(__dirname, '..', …)`, so emitting one
  level under the root preserves identical `..` semantics — **including shared
  chunks**, which are emitted flat in `dist/` (not a `chunks/` subdir) so a
  hoisted `lib/config.mjs` still resolves `../schemas` to the real plugin root.
- **Non-JS `lib/` assets are mirrored into `dist/`.** `build.mjs` copies every
  non-`.mjs` file in `lib/` beside the bundles, so a bundled lib module that
  resolves a runtime asset relative to its own location finds it at depth-1. The
  first such asset is `detach.mjs`'s `launch-hidden.vbs` (see the detached-spawn
  fix below) — the build carries it so the bundled path resolves.
- **Renderers are entrypoints + code-splitting.** `render-sunflower` loads
  renderers via a computed-path dynamic `import()` — the renderers (not the
  engine) are the `markdown-it`/`js-yaml` consumers. Bundling the engine alone
  would leave them loading from source and crashing on missing deps in prod. So
  all ~71 public renderers are their own entrypoints under `dist/renderers/`,
  and code-splitting inlines `markdown-it`/`ajv`/the shared `_*` helpers **once**
  into flat shared chunks (≈980 KiB total, not 71× duplicated).
- **Resolution (`lib/entrypoint.mjs`).** `resolveEntrypoint(pluginRoot, name)`
  returns `dist/<name>.mjs` when built, else `scripts/<name>.mjs` — used by the 4
  cross-spawn sites (`session-start-orient`, `render-on-artifact-write`,
  `hub-lifecycle`, `serve-lifecycle`). `loadRenderer` keys off the engine's own
  location (`RUNNING_FROM_DIST`): a dist engine loads dist renderers, a
  source-spawned engine (e2e/tests/dev) loads source renderers — no env flag, no
  stale-bundle footgun. `hooks/hooks.json` points directly at `dist/`.
- **Freshness (both gates).** CI (`.github/workflows/sdlc-build-freshness.yml`):
  `npm ci` → `npm run build` → `git diff --exit-code dist/`, then a **dep-free
  smoke** (`rm -rf node_modules`; run the engine, a renderer, and the
  session-start hook) proving the committed bundles need no deps. Build output is
  deterministic (verified byte-identical across runs; LF pinned via the existing
  `.gitattributes`, esbuild pinned via the lockfile). Opt-in pre-commit hook
  (`.githooks/pre-commit`, `npm run hooks:install`) rebuilds + stages `dist/`
  when build inputs change.
- **Deps.** `markdown-it`, `markdown-it-anchor`, `js-yaml`, `ajv`, `ajv-formats`
  moved `dependencies` → `devDependencies`; `esbuild` added; runtime
  `dependencies` is now **empty**. `package.json` version reconciled from the
  stale `9.40.0` to `9.45.0` (matching `plugin.json`).

### Fixed — Windows console flash on every detached spawn (9.45.0)

Every detached spawn (per-write render, SessionStart bootstrap, serve + hub daemons) flashed a
terminal window on Windows. **This supersedes the incomplete 9.44.1 attempt**, which added
`windowsHide: true` to the detached spawns — but `windowsHide` is silently *ignored* when
`detached: true` (nodejs/node#21825), so the flash persisted.

- **Root cause.** With `detached: true`, libuv sets `DETACHED_PROCESS`; the console-subsystem
  `node.exe` then implicitly allocates a *visible* console at startup, which `windowsHide`
  (`CREATE_NO_WINDOW`) cannot suppress in that combination. Survival, however, *requires*
  `detached` — a non-detached child is killed by the parent's process-group signal (verified).
  So the two requirements (no window, survives) appeared mutually exclusive.
- **Fix — `lib/launch-hidden.vbs` + a Windows branch in `lib/detach.mjs`.** On Windows the helper
  now launches through `wscript.exe`, a **GUI-subsystem** host that never allocates a console (so
  no flash regardless of `detached`), spawned with `detached: true` so the real process lands in a
  new process group and survives. The `.vbs` runs the command with hidden window style
  (`WshShell.Run cmd, 0, False`); `cwd`/`env` are inherited through. POSIX is unchanged. Fails open:
  if WSH is unavailable it reverts to the legacy detached spawn (flashes, but works).
- **Build-safe path.** The `.vbs` is resolved as `../lib/launch-hidden.vbs` so it survives esbuild
  bundling into `dist/` (depth-1): `lib/` (source) and `dist/` (bundled) both sit one level under
  the plugin root. Verified against the bundled chunk: wscript branch taken, child survives, full
  227-test suite green.

### Added — sunflower: sync-report renderer, mobile dual-DOM completion, verified visual tuning (9.44.0)

Closes the last gaps in the sunflower view's renderer coverage and mobile build.

- **`sync-report.mjs` — the one NEW standalone renderer still missing.** `hub-dashboard.mjs`
  and `profile.mjs` were already real; `sync-report` was a 5-line `renderSimple` stub. Built the
  full **schema → renderer → skill triple** the fragment-coverage plan had deferred:
  - **Schema** — new `siblingYamlSchemas["sync-report"]` in `tests/frontmatter.schema.json`
    (`branch` / `base_branch` / `ahead_count` / `behind_count` / `conflict_risk` /
    `rebase_status` / `stale_days` / `diverged_files[]` / `recommendation`).
  - **Renderer** — a verdict (`conflict_risk` → ship/caveats/no), a metric-row, a
    **diverging-bar figure** (commits ahead in `--accent` rising right, behind in `--med`
    rising left from a shared base node; `px_per_commit=25`, arm clamped at 360px, literal-hex
    SVG per the dashboard/plan convention so it stays deterministic), a `files-touched` drift
    table with `pos`/`neg` deltas + severity-blocker conflict chips, and a recommendation
    callout. **Dual-DOM mobile**: a 2×2 metric-tile grid + a directory-grouped file list with
    per-file conflict flags. Falls back to `renderSimple` when the sibling YAML is absent.
  - **Skill** — `wf-meta/reference/sync.md` Step 6b now mandates authoring `00-sync.yaml`
    (without it the page silently degrades to prose) and aligns the frontmatter with the
    `regenerable: true` additive-write contract (`synced-at`).
  - Added `.sw.ahead` / `.sw.behind` figure-legend swatches + a `.frow-flag` mobile helper;
    +2 golden snapshots.
- **Mobile dual-DOM completion (M-SLC-03 · M-S4).** `slice-index.mjs` and
  `implement-index.mjs` now wrap their illegible-at-phone-width Figure-5 (`sliceGridFigure`) in
  `.d-only`, so phones drop the grid and fall to the always-present, M-S5-styled card list —
  bringing dual-DOM coverage to 10 renderers. Added a **phone-S `@media ≤390px` tier**
  (tighter content padding, 22px headings, 19px appbar title, forced 2×2 metric-row, condensed
  tiles) for the 375–390px widths the 480px tier didn't cover (M-SYS-B01/B03/B04/T04).
- **Verified per-page visual tuning.** Each deviation cite was checked against live code (much
  of the backlog was already-closed or stale): **REV-07** verdict eyebrow `verdict` → `Verdict`
  (shared `_icons.verdictBlock`; review-dimension + design-audit goldens regenerated);
  **SYS-T03** body `line-height` 1.6 → 1.65 (matches `.prose`); **SYS-F05** `.figure-canvas svg`
  gains `max-width:100%` (no upscaling of narrow figures); **DSG-11** `.token-swatch` 14 → 20px;
  **PLN-19** plan-index "with blockers" metric only tints amber when > 0; **OVR-22** `.badge`
  11 → 12px. Skipped as stale/wrong (e.g. `OVR-17` wanted `.lede` where production correctly
  uses `.sdlc-lede`) or contract-risky (callout `aside`→`div`, verdict-md2html).

Full test suite 227/227, e2e acceptance 0 missing renderers / 0 schema warnings.

### Added — gap-closure: code-owner enforcement, branch-protection fidelity, security/env/merge/CI-ergonomics, derive-on-amend (9.43.0)

Follow-up to 9.42.0 closing four classes of gap (A–D) found in an audit of `init-ship-plan` /
`build-pipeline` / `amend`:

- **A — wired the cosmetic seams.** Branch-protection now sets `require_code_owner_reviews` whenever
  `governance.codeowners[]` is non-empty (Audit O flags it Non-compliant otherwise) — a generated
  `CODEOWNERS` was previously unenforced. `amend ship-plan` re-derives Block C `pre-merge-checks[]`
  and Block J `required-checks[]` when Block H or C changes (the single-source-of-truth they're
  derived from). `build-pipeline` now warns that generated hooks/CI are **inert until dev-deps +
  the framework install step are run**.
- **B — branch-protection fidelity.** The `gh api` payload gained `require_code_owner_reviews`,
  `required_conversation_resolution`, `required_linear_history`, `allow_force_pushes`/`allow_deletions`
  (locked by default), and switched to the current `checks` shape. New `mechanism: branch-protection
  | ruleset` (legacy default; ruleset payload documented), a **mechanism-mismatch guard**, and a
  **stronger-than-plan guard** (never silently weakens existing protection).
- **C — new contract surface.** **Block K — security & supply-chain gates** (SAST/CodeQL,
  dependency-audit, secret-scanning, SBOM, license policy; Audit P), aligned to
  [supply-chain.md](skills/review/reference/supply-chain.md). Extensions: per-environment GitHub
  **protection** (Block A → Audit Q), **merge controls** (Block J `merge` → Audit R), and
  **ci-ergonomics** — caching/matrix/release-concurrency/path-filters (Block C → Audit S). New
  discovery groups H/I read security tooling + repo topology (monorepo/workspaces). `build-pipeline`
  now mutates **three** gated remote settings (branch protection, environment protection, merge
  settings) instead of one — same Apply / Print-only / Skip gate each.
- **D — consistency.** Idempotency invariants on the inbound build steps (read-first/skip-if-equal;
  `gh api` PUT/PATCH are idempotent), a crisp "what this does NOT do" list on `build-pipeline`,
  broadened PR-title-linter detection (release-drafter / semantic-pull-request / commitlint), and
  the `init-ship-plan` boundary clarified (it authors; build-pipeline applies).

Plan blocks now run A–K; build-pipeline audits run A–S; the `amend` menu covers H–K.
[init-ship-plan.md](skills/wf-meta/reference/init-ship-plan.md),
[build-pipeline.md](skills/wf-meta/reference/build-pipeline.md),
[amend.md](skills/wf-meta/reference/amend.md), the 6 ship-plan templates,
[frontmatter.schema.json](tests/frontmatter.schema.json) (`security` + `repo-topology` documented),
and the doc site all updated.

### Added — full DX/CI/CD pipeline contract: inbound Blocks H–J + Audits K–O (9.42.0)

`init-ship-plan` and `build-pipeline` now cover the **entire** developer-experience +
CI + CD pipeline, not just the outbound release. The ship plan was CD-heavy and CI/DX-thin —
`pre-merge-checks[]` was an informational name list and `build-pipeline` was "GitHub
Actions only". Three new required-core blocks were appended to `.ai/ship-plan.md`
(existing A–G labels are unchanged, so `amend`/docs/handoff keep working):

- **Block H — code-quality gates** ([init-ship-plan.md](skills/wf-meta/reference/init-ship-plan.md)):
  format-check / lint / type-check / test-coverage (each `{tool,cmd}`), commit-message
  convention, and PR-title convention. Block H is now the canonical source of each
  pre-merge check's literal command; `ci-pipeline.pre-merge-checks[]` is derived from it.
- **Block I — local developer experience**: git-hook framework (husky/lefthook/pre-commit)
  with per-hook commands, `.editorconfig`, runtime-version files, task-runner targets,
  bootstrap command, CONTRIBUTING.
- **Block J — repo governance**: branch protection (with `apply-via: gh-api | manual`),
  CODEOWNERS, PR/issue templates, dependency automation (dependabot/renovate).

`build-pipeline` ([build-pipeline.md](skills/wf-meta/reference/build-pipeline.md)) grew
discovery Group F/G, **Audits K–O**, and implement Steps 8–12 to build all of it:
quality CI gates, commitlint + `action-semantic-pull-request` CI + config, local git
hooks, dev-experience files, and governance files. Its design contract changed from
"GitHub Actions only" to file-generation **plus one gated remote mutation** — branch
protection via `gh api -X PUT`, only when the plan opts in (`apply-via: gh-api`) and
only behind an explicit confirm gate with a "print commands only" escape hatch.

- [`amend.md`](skills/wf-meta/reference/amend.md): the ship-plan block menu + S2 mapping now
  cover H–J.
- [`SKILL.md`](skills/wf-meta/SKILL.md): broadened the `init-ship-plan` / `build-pipeline`
  dispatch one-liners.
- The 6 [ship-plan templates](skills/wf-meta/reference/ship-plan-templates/) each gained an
  `# Inbound DX seed values` block with ecosystem-appropriate defaults.
- [`frontmatter.schema.json`](tests/frontmatter.schema.json): documented `code-quality` /
  `local-dx` / `governance` as optional objects (the `ship-plan` branch stays open).
- Docs ([`_build_pages.py`](docs/site/_build_pages.py)): added the previously-missing
  `build-pipeline` row to the `/wf-meta` command table, a `#build-pipeline` section in
  `reference/wf-meta.html`, the discovery-led `init-ship-plan` refresh (10 blocks), and
  Blocks H–J in `reference/ship-plan-schema.html`.

### Added — handoff waits for CI + reviews; fixes run in subagents (9.41.0)

`/wf handoff` no longer declares PR readiness off a single `gh pr view` snapshot.
The old T5.3 "live readiness check" read check state once and set
`readiness-verdict: awaiting-input` whenever CI was still running — so handoffs
routinely stopped with CI still yellow and bot reviews not yet posted. Three
coordinated changes ([handoff.md](skills/wf/reference/handoff.md)):

- **New T5.0 — watch CI to green + settle reviews**, inserted *before* triage. A
  bounded poll loop (`## CI watch procedure`) drives the PR's checks to a terminal
  state; once green, a bounded settle window lets review-bots (coderabbit/greptile/
  etc.) post before triage runs. Configurable via new `ci-watch:` / `review-settle:`
  blocks in `00-index.md` (defaults: poll 30s, 30-min CI bound, 5-min bot settle).
- **T5.3 is now a final re-watch, not a snapshot.** Triage fixes and the rebase
  force-push both retrigger CI, so the verdict is recomputed against a freshly
  watched terminal state rather than a stale mid-run reading.
- **Fixes are delegated to subagents.** On CI red, a read-only diagnosis subagent
  proposes a fix (applies nothing); after user approval a fix subagent applies and
  commits it (`## Fix-subagent contract`). Review-thread fixes route the same way
  instead of running the implement-reviews coordinator inline — check logs, diffs,
  and patch churn stay out of the orchestrator context.

Policy: handoff **never blocks on human reviewers** — a missing required approval is
recorded as `awaiting-input`, not waited on. New frontmatter fields
(`ci-watch-conclusion`, `ci-watch-rounds`, `ci-watch-fix-rounds`,
`bot-reviews-landed`, `review-settle-elapsed-seconds`) with
[schema](tests/frontmatter.schema.json) coverage.

### Removed — dead PreCompact preserve hook (9.41.0)

Deleted `hooks/pre-compact-preserve.mjs` and its `PreCompact` entry in
[hooks.json](hooks/hooks.json). The hook wrote workflow-state "preserve this in the
summary" instructions to stdout, but Claude Code does **not** feed `PreCompact` stdout
to the compaction summarizer — only `UserPromptSubmit`, `UserPromptExpansion`, and
`SessionStart` have their stdout added to context. The hook was a silent no-op that
implied a guarantee (workflow state survives compaction) it never delivered.

Post-compaction reorientation is unchanged and was always carried by **SessionStart**
([session-start-orient.mjs](hooks/session-start-orient.mjs)): it re-fires with
`source: compact` and re-reads workflow state from the on-disk artifact files — the
durable, documented mechanism. Also removed the `pre-compact-preserve` unit test and
the README / doc-site references.

### Added — all-artifacts projection: 23 bespoke renderers + 2 discovery roots (9.40.0)

Every artifact the plugin writes now has a dedicated view-layer page. The only
intentional exceptions are `routing` (`90-next.md`, a regenerable duplicate of the
slug overview's next-command) and the schema-exempt `how-*` research notes. See
[ALL-ARTIFACTS-PROJECTION-PLAN.md](docs/internal/archived/ALL-ARTIFACTS-PROJECTION-PLAN.md).

Previously ~28 admitted/written types were either never discovered, dropped by
`resolveViewPath`, or rendered as a generic fallback card:

- **Discovery** ([render-sunflower.mjs](scripts/render-sunflower.mjs)): two new
  roots — `.ai/dep-updates/` (`__deps__`) and `.ai/ideation/` (`__ideation__`),
  with `--dep-updates`/`--ideation` flags; `discoverDocsArtifacts` now yields all
  `.md` under `.ai/docs/<run-id>/`, not just the index.
- **Path resolution** ([_paths.mjs](renderers/_paths.mjs)): new
  `PHASE_BY_BASENAME` entries (`01-discover`, `hf-*`, `rf-*`, `99-close`) and new
  `deps`/`ideation` kind branches. Hotfix/refactor steps group under
  `hotfix/` · `refactor/` view subtrees.
- **23 bespoke renderers**: 13 workflow lanes (`discover`, `fix-plan`,
  `investigate`, 4×`hf-*`, 5×`rf-*`, `close-record`), 4 `docs-*`, 5 `dep-*`, and
  `ideation` (a ranked idea table). A shared [_lane.mjs](renderers/_lane.mjs)
  factory backs the thin metric-card lanes; `ideation` renders bespoke.
- **Schema**: 6 new branches (`ideation` + 5 `dep-*`) in
  [frontmatter.schema.json](tests/frontmatter.schema.json) with foundation-test
  coverage. `how-*` stays deliberately schema-exempt.
- **Tests**: +24 renderer snapshots; the e2e acceptance corpus grows from 39 to
  62 render-eligible types, with `NOT_RENDERED` shrunk to just `routing`.
- **Docs**: [types.html](docs/site/reference/types.html) gains the quick-lane,
  dep-update, and off-pipeline-run sections.

### Added — quality gates: snapshot suite, e2e acceptance, mandatory fragments, doc pages (9.39.0)

Closes the verification-and-hygiene gaps from the post-release review (see
[QUALITY-GATES-PLAN.md](docs/internal/archived/QUALITY-GATES-PLAN.md)). Six independent improvements:

- **Golden-file snapshot suite** ([tests/unit/snapshots/](tests/unit/snapshots/)):
  a dependency-free harness (`snapshot-harness.mjs`) plus shared fixtures
  (`_fixtures.mjs`) snapshot 15 renderers × full/fallback/fragment variants
  (38 goldens under `tests/snapshots/`). A `fragment-determinism.test.mjs`
  property test asserts the 8 fragment-emitting renderers are byte-stable across
  repeated calls. New scripts: `test:snapshots`, `test:update` (cross-platform
  via `scripts/update-snapshots.mjs` — the plan's POSIX env-prefix doesn't work
  under npm on Windows). Substring-match tests couldn't catch a wrong badge
  colour or a dropped table column; snapshots can.
- **Fragment authoring is now required** wherever a sibling YAML is written —
  `profile`, `benchmark`, `experiment`, `instrument`, `simplify-run`, and
  `design-critique`/`design-audit` skill references all changed from conditional
  ("If you also write…" / "When also writing…") to a mandatory step, so the
  rich/fragment tier is finally exercised. No fragment-owning skill remains
  conditional. (The escape survives for the legitimate no-data case: no sibling
  YAML → no fragment.)
- **wf-docs intermediate types — schema test coverage**
  ([foundation.test.mjs](tests/unit/lib/foundation.test.mjs)): `docs-discover`,
  `docs-audit`, `docs-plan`, `docs-generate` already had `oneOf` branches and
  `pre-write-validate` listing; added the missing test rows (branch selectable,
  minimal fixture valid, missing `run-id` rejected).
- **End-to-end acceptance test** ([tests/e2e/acceptance.mjs](tests/e2e/acceptance.mjs)):
  a schema-driven generator plants one valid fixture per render-eligible type
  (admitted types minus an explicit fall-through exclusion set) and runs the real
  `render-sunflower.mjs --clean --diag`, gating on `[render] no renderer for:
  (none)`, `0 schema warnings`, no render exceptions, and per-type
  `data-artifact-type` coverage. New scripts: `test:e2e`, `render:diag`. A new
  admitted type that forgets its renderer fails the gate.
- **Doc-site reference pages**: [serve.html](docs/site/reference/serve.html)
  (machine-wide `~/.sdlc/hub-config.json` keys + security model — corrected from
  the plan's stale per-repo `view.serve` spec) and
  [types.html](docs/site/reference/types.html) (every admitted type → producer →
  storage → renderer → fragment-eligibility). Linked from the sidebar and pager
  chain (hooks → serve → types → glossary).
- **Cleanup**: [review-command.mjs](renderers/review-command.mjs) documented as a
  load-bearing alias (NOT dead code — `review-command` is still the emitted
  frontmatter type; removal gated on a future type rename). `verify_frontmatter.py`
  was already retired (v9.34.3). Open question #4 resolved — standalone
  `/wf-quick rca` writes to an ordinary `.ai/workflows/rca-<symptom>/` slug (no
  synthetic `__rca__`), discovered by the standard walk; documented in `rca.md`.
- **README**: new "Local development (view layer)" section documenting the npm
  scripts; corrected the stale claim that serve port/host/Tailscale live in
  per-repo `.ai/sdlc-config.json`.

### Changed — serve config is machine-only; per-repo `view.serve` removed (9.38.0)

Serve/daemon settings (`host`, `port`, `liveReload`, `tailscale`, and the
`perRepoServe` master switch) are now settable **only** in the machine-wide
`~/.sdlc/hub-config.json` — never in a repo's `.ai/sdlc-config.json`. This closes
the leak that the schema already implied (it called `view.hub.enabled` "the ONLY
per-repo hub field") and that caused this session's port-squat/dual-run bugs.

- **Schema** ([sdlc-config.schema.json](schemas/sdlc-config.schema.json)): the
  `view.serve` property is removed; `view` keeps `additionalProperties:false`, so
  a per-repo config containing `view.serve` is a **hard validation error**.
- **Per-repo defaults** ([config.mjs](lib/config.mjs)): the `view.serve` block is
  gone; a repo's only serve-related control is `view.hub.enabled` (participation).
- **Lifecycle** ([serve-lifecycle.mjs](lib/serve-lifecycle.mjs)): `ensureServeLifecycle`
  reads host/port/tailscale/liveReload from `hub-config.json`, not the per-repo
  config. The per-repo daemon is now purely the **standalone fallback** for a repo
  that opts out of the hub (`view.hub.enabled:false`); the `view.serve.enabled`
  force/dual-run knob (and its 4174 step-aside) is removed — when a hub is live it
  always serves the repo and no per-repo daemon runs.
- **Machine config** ([hub-config.mjs](lib/hub-config.mjs)): adds `liveReload`
  (default true) for the fallback daemon.

Migration: delete any `view.serve` block from `.ai/sdlc-config.json` and set the
equivalents in `~/.sdlc/hub-config.json`. +1 test (per-repo `view.serve` rejected);
existing config/foundation tests updated.

### Added — version-aware server reaping → deterministic new-install pickup (9.37.0)

Detached daemons survive plugin upgrades, so a new install used to keep serving
the OLD code until the daemon happened to die (the v9.30.2 zombie that started
this whole investigation). Now both servers stamp their plugin `version` (and the
hub its `entries[]` hub-marker) into `/__sdlc/health`, and the supervisors compare
it to their own `PLUGIN_VERSION`:

- [ensureHubLifecycle](lib/hub-lifecycle.mjs) probes the port identity-aware
  (`probeHubIdentity`) and resolves four cases in one check: **current + tracked**
  → adopt; **stale version** → reap + respawn (new-install pickup); **current but
  untracked** → reap + respawn (heals an orphaned `hub.pid`, the "hub won't
  restart" bug); **non-hub squatter** (no `entries[]`) → evict (the original
  wrong-page/403 bug). A `waitForGone` poll after the kill prevents an
  EADDRINUSE respawn race.
- [ensureServeLifecycle](lib/serve-lifecycle.mjs) reaps a per-repo daemon whose
  reported version differs (`probeServeIdentity`).

Verified live: a running hub with no version stamp was reaped and replaced
(`reaped stale hub v? → v9.36.0`), then adopted unchanged on the next pass
(`already running`), with the tailnet allowlist preserved across the swap.

### Fixed — slug overview surfaces per-slice plans + dead `.md` body links rewritten (9.37.0)

Two slug-navigation gaps. (1) The slug overview surfaced every *slice* inline
(`slicesPreview`) but had no equivalent for plans, so a per-slice plan was one hop
deeper than a slice; new `plansPreview` in [index.mjs](renderers/index.mjs) lists
them at parity, linking the rendered `plan/<slice>/INDEX.html` pages. (2) `md2html`
doesn't rewrite links and `resolveRefs` only covers `refs:` frontmatter, so prose
body links to sibling sources (`04-plan-behaviors.md`) pointed at `.md` files
absent from the view → 404. New `rewriteBodyLinks` in
[_link-graph.mjs](renderers/_link-graph.mjs), applied centrally in the orchestrator
([render-sunflower.mjs](scripts/render-sunflower.mjs)), rewrites internal `.md`
body links to their rendered pages via the slug pathMap; unknown/external links
pass through untouched (never introduces a broken link). +4 tests.

### Fixed — hub reachable over `tailscale serve` (durable tailnet Host allowlist) (9.36.0)

`tailscale serve` proxies tailnet requests to the hub preserving the MagicDNS
`Host` (e.g. `dragon.taild1fa8.ts.net`), which the hub's localhost-only
Host-header allowlist (DNS-rebinding defence) rejected with **403** — so the
tailnet URL was unreachable in a browser even though `127.0.0.1:4173` returned
200. The allowlist only relaxed via `--allow-all-hosts`, which
[ensureHubLifecycle](lib/hub-lifecycle.mjs) passed *only* for a `0.0.0.0` bind;
`serve` mode uses a `127.0.0.1` bind, so the flag never fired.

**Fix.** New [tailscaleDnsName()](lib/tailscale.mjs) discovers this node's
MagicDNS name (`tailscale status --json` → `Self.DNSName`); `ensureHubLifecycle`
calls it whenever `tailscale.enabled` and passes the name via a new
`--allowed-hosts` flag on [hub-serve.mjs](scripts/hub-serve.mjs). `hostAllowed`
admits those names **on top of** the localhost allowlist — a targeted addition,
**not** allow-all: any other foreign `Host` is still 403'd. Because discovery
runs at every (re)start, tailnet reachability survives supervisor restarts with
no hand-maintained config. Strictly safer than `--allow-all-hosts` (which admits
*any* Host). Covered by 2 new tests in
[tests/unit/lib/multi-repo-hub.test.mjs](tests/unit/lib/multi-repo-hub.test.mjs).

### Added — machine-wide `perRepoServe` kill switch so the hub can be the sole server (9.36.0)

A new `perRepoServe` field in `~/.sdlc/hub-config.json` (default `true`, prior
behaviour preserved). When set to `false`, [ensureServeLifecycle](lib/serve-lifecycle.mjs)
reaps any running per-repo daemon and refuses to spawn one — **overriding even a
repo's force `view.serve.enabled: true`**, because the switch is a machine-level
authority, not a per-repo preference. The hub already serves every registered
repo at `/r/<id>/`, so a per-repo daemon is pure redundancy whenever the hub
runs — and the only thing that can squat the hub's port 4173 and hide the
multi-repo inbox behind one repo's dashboard.

**Why.** A zombie pre-hub (v9.30.2) per-repo daemon was found holding 4173 while
the hub was down; because both server types answer `GET /__sdlc/health` with
`200`, the hub bootstrap couldn't tell them apart and the served root showed one
repo's dashboard instead of the inbox. `perRepoServe: false` removes the entire
class of failure for machines that run the hub as the single server. Default set
in [hub-config.mjs](lib/hub-config.mjs) `HUB_CONFIG_DEFAULTS`; enforced before the
hub guard so it fires even when no hub is currently alive. Covered by two new
tests in [tests/unit/lib/multi-repo-hub.test.mjs](tests/unit/lib/multi-repo-hub.test.mjs)
(default stays `true`; `false` declines to spawn despite `serve.enabled: true`).

### Added — registered wf-quick/wf-meta artifact types + prefix filenames; fixed announce/ship-plan/ship-runs-index/rca (9.35.0)

The follow-up promised in 9.34.5. A fine-tooth-comb audit found that whole
wf-quick and wf-meta lanes hit the same class of bug as `po-answers`: they write
artifacts under `.ai/workflows/<slug>/` with a `type:` that has no schema branch
and/or a filename that fails the `NN-` rule, so the pre/post-write hooks reject
them. Verified by running both hooks against each artifact.

**Schema — register the lane types.** New `quickMetaArtifactFrontmatter` branch
in [tests/frontmatter.schema.json](tests/frontmatter.schema.json) admits the 15
previously-unregistered lightweight types (`workflow-index`, `discover`,
`fix-plan`, `investigate`, `hf-brief|hf-plan|hf-implement|hf-verify`,
`rf-brief|rf-baseline|rf-plan|rf-implement|rf-verify`, `close-record`, `routing`)
on a known-type + schema/type/slug contract. Each `type` stays uniquely
discriminating, so the `oneOf` is unambiguous. (`workflow-index` already had a
renderer but no schema branch — the clearest sign these were intended.)

**Pre-write — allow the prefix filenames.** `validateFilename` in
[hooks/pre-write-validate.mjs](hooks/pre-write-validate.mjs) now allows the
`hf-`, `rf-`, and `skip-` prefixes (hotfix/refactor mini-pipelines + skip
records) alongside the existing `NN-` convention and named allowlist.

**Field-contract fixes:**
- `announce` template declared `type: announcement` (no such type) → fixed to
  `announce`; `announceFrontmatter.required` relaxed to schema/type/slug to match
  the real template (which emits `audiences`/`channels` lists + `created-at`, not
  the stale strict `title/status/scope/audience/channel/scheduled-at`).
- `shipPlanFrontmatter.required` realigned from the stray `title`/`status`/
  `source` (copied from project-context) to the `project-name`/`plan-version` the
  init-ship-plan template actually emits.
- `ship.md` `ship-runs-index` template was missing schema-required `updated-at`.
- `/wf-quick rca`'s synthesized `02-shape.md` was missing 8 shape-required fields.

Correctly-exempt, no change: `ideate`→`.ai/ideation/`,
`update-deps`→`.ai/dep-updates/`, `build-pipeline`→`.ai/pipeline-compliance.md`,
wf-design→`design-notes/`, wf-docs→`.ai/docs/`. Two regression tests added; two
gap-closure fixtures updated to the corrected ship-plan/announce contracts.
Suite 141/141.

### Removed — last 3 legacy shell hooks + refreshed hooks docs (9.34.5)

Completes the shell-hook retirement begun in 9.34.3. The final three unwired
parity twins under `hooks/scripts/` — `auto-stage.sh`, `pre-compact.sh`,
`workflow-discovery.sh` — are deleted (superseded by `post-write-auto-stage.mjs`,
`pre-compact-preserve.mjs`, `session-start-orient.mjs`). `hooks/scripts/` is now
empty and removed entirely; the stale "Parity table vs …sh" headers in the three
`.mjs` hooks are scrubbed.

The docs-site hooks reference
([docs/site/reference/hooks.html](docs/site/reference/hooks.html), source
[docs/site/_build_pages.py](docs/site/_build_pages.py)) is rewritten — it
described *four shell hooks* but the plugin ships *six Node hooks*. It now
documents `pre-write-validate`, `post-write-verify`, `post-write-auto-stage`,
`post-write-render`, `pre-compact-preserve`, and `session-start-orient` with
their real triggers and the `po-answers.md` / `design-notes/` carve-outs.

**Audit note (not fixed here):** a fine-tooth-comb pass over skill templates
surfaced a broader, pre-existing class of the same bug — several wf-quick
(`discover`, `fix`, `investigate`, `hotfix`, `refactor`) and wf-meta (`announce`,
`close`, `next`, `skip`) artifacts write under `.ai/workflows/<slug>/` with a
`type:` that has no schema branch and/or a filename that fails the `NN-` rule, so
they would be blocked by the pre/post-write hooks. The `ship-plan.md` template is
also missing schema-required `title`/`status`/`source`. Tracked for a dedicated
follow-up release (needs a register-types-vs-reroute-paths decision).

### Fixed — sunflower view P2 parity polish (9.34.4)

Closes the four P2 design-parity divergences from `SUNFLOWER-PARITY-FIX-PLAN.md`
against the `sdlc-handoff` reference (the P1 bugs and Slices 1–8 landed in
9.32.0). Verified by re-rendering real workflow artifacts.

- **Slug-overview stage stripe**: station dates now sit ~28px off the rail with
  the "you are here" marker stacked above (previously inverted), and the
  per-station caption is semantic — `plan`→"N revisions", `implement`→
  "done/total slices", `verify`→"N ✓" — each falling back to a plain artifact
  count when the signal isn't present.
- **Legend swatches** (`.figure-legend .sw.*`): aligned to the handoff palette
  (done=ink, blocked/deleted=desaturated tint, external/queued=dashed,
  review/modified=accent-soft) and added the missing `.sw.complete` rule the
  slice legend relied on (it had been rendering as a generic grey box).
- **`.frontmatter-card`**: now a responsive `repeat(auto-fit, minmax(180px,
  1fr))` grid; each entry is wrapped in a `<div>` in both emitters (the plan
  metadata card and the shared simple-renderer frontmatter dump) so label/value
  pairs stay together.

### Removed — retired the legacy shell hooks + Python frontmatter validator (9.34.3)

Completed the validator migration that the v9.26 CHANGELOG and
`QUALITY-GATES-PLAN.md` (Phase 6) scheduled for v9.28 but never landed. The hook
runtime has been native Node/Ajv since the HOOKS-NODE migration; the shell and
Python validators were dead-but-carried parity references, and keeping them in
sync was pure overhead (it's why the 9.34.1/9.34.2 carve-out had to be applied
in five places instead of two).

Deleted:
- `hooks/scripts/validate-workflow-write.sh` — superseded by
  [hooks/pre-write-validate.mjs](hooks/pre-write-validate.mjs). Not wired in
  [hooks.json](hooks/hooks.json).
- `hooks/scripts/verify-workflow-postwrite.sh` — superseded by
  [hooks/post-write-verify.mjs](hooks/post-write-verify.mjs). Not wired.
- `tests/verify_frontmatter.py` — the Python deep validator, replaced by
  `lib/schema-validator.mjs` (Ajv). Its parity test in
  `tests/unit/lib/foundation.test.mjs` (and the now-unused `findPython` helper +
  `spawnSync` import) is removed with it.

The stale "Parity table vs …sh" headers in both `.mjs` hooks and the README's
"remains as a parity reference" note are scrubbed. The artifact-validation
surface is now two enforcement points (the wired pre/post-write `.mjs` hooks),
both sharing `isProseLogPath`. `hooks/scripts/` still holds three other unwired
legacy twins (`auto-stage.sh`, `pre-compact.sh`, `workflow-discovery.sh`) — left
untouched here, candidates for a follow-up sweep.

### Fixed — `po-answers.md` post-write schema check + centralised exemption (9.34.2)

9.34.1 relaxed the *pre*-write hook so `po-answers.md` could be created — but the
PostToolUse verifier
([hooks/post-write-verify.mjs](hooks/post-write-verify.mjs)) still
schema-validated the written file against sdlc/v1 and rejected it (there is no
`po-answers` type). Net effect: the write went through, then a second hook
failed it. The prose-log exemption had only reached one of the two write hooks.

The "is this the product-owner prose log?" test is now a single shared
predicate — `isProseLogPath` in [lib/hook-utils.mjs](lib/hook-utils.mjs) —
consumed by **both** the pre-write validator and the post-write verifier, so the
carve-out can no longer drift between them (that drift was the 9.34.1 bug). The
exemption is mirrored in both shell parity twins
([validate-workflow-write.sh](hooks/scripts/validate-workflow-write.sh),
[verify-workflow-postwrite.sh](hooks/scripts/verify-workflow-postwrite.sh)) and
in [tests/verify_frontmatter.py](tests/verify_frontmatter.py) — which previously
also rejected a frontmatter-less `po-answers.md` on its "no YAML frontmatter"
check. A regression test asserts the post-write verifier skips `po-answers.md`
even when stray frontmatter is present.

### Fixed — `po-answers.md` write-validation regression (9.34.1)

The `PreToolUse` write-validate hook
([hooks/pre-write-validate.mjs](hooks/pre-write-validate.mjs)) blocked every
attempt to create `po-answers.md` — the cumulative product-owner Q/A log that
the intake, shape, plan, and ship stage references instruct you to create and
append to. Two gates rejected it: the `NN-stagename.md` filename convention
(no two-digit prefix) and the mandatory-frontmatter check. But `po-answers.md`
is a deliberately frontmatter-less *prose* log with no schema `type`, and
[tests/verify_frontmatter.py](tests/verify_frontmatter.py) already skips it for
exactly that reason — so the hook was stricter than the rest of the system and
contradicted its own stage references.

The hook now exempts `po-answers.md` from **both** gates (a `isProseLog`
carve-out), mirroring the existing `design-notes/` exemption and the Python
validator. No rename, no schema change: the canonical name stays
`po-answers.md`, and every stage reference remains correct as written. The
documented parity twin
([hooks/scripts/validate-workflow-write.sh](hooks/scripts/validate-workflow-write.sh))
gets the same carve-out, and a regression test asserts a frontmatter-less
`po-answers.md` write is allowed.

### Changed — Serve + hub now on by default (9.34.0)

The SDLC view is now **serve-first and hub-first out of the box**. Two shipped
defaults flipped in `lib/config.mjs` `DEFAULT_SDLC_CONFIG` (mirrored in
`schemas/sdlc-config.schema.json`):

- `view.serve.enabled`: `false → true` — a repo that renders now starts its
  local serve daemon without needing a `.ai/sdlc-config.json`.
- `view.hub.enabled`: `false → true` — every rendering repo now registers with
  and participates in the machine-wide multi-repo hub by default.

This **reverses the 9.33.0 contract** that hub participation was strictly opt-in
(`view.hub.enabled: false`). After upgrading, the first render in any repo will
bring up the per-repo serve daemon and join the single machine-wide hub on
`127.0.0.1:4173`. Exposure is unchanged: Tailscale stays off by default
(`view.serve.tailscale.enabled` and the hub's `tailscale.enabled` both remain
`false`), so nothing leaves localhost without an explicit opt-in.

To restore the previous quiet behaviour, set either flag back to `false` in a
repo's `.ai/sdlc-config.json` (`view.serve.enabled` / `view.hub.enabled`).

### Added — Multi-repo registry + one-service hub + aggregate landing page (9.33.0)

Implemented `MULTI-REPO-REGISTRY-PLAN.md` end to end (Phases 0–6). One browser
URL (`127.0.0.1:4173`) now shows every active SDLC workflow across all repos on
the machine — live reload, correct cross-repo isolation, zero port
proliferation. Strictly additive and opt-in: default behaviour is unchanged
(`view.hub.enabled: false`). Suite 134/134 (21 new multi-repo tests).

- **Phase 0 — shared primitives.** Extracted the symlink-escape containment
  kernel to [lib/resolve-request-path.mjs](lib/resolve-request-path.mjs)
  (the `/sdlc` strip is now an opt-in `stripPrefix` so a slug literally named
  `sdlc` is served correctly under the hub; the per-repo daemon keeps the strip
  via a thin wrapper) and `maybeConfigureTailscale` to
  [lib/tailscale.mjs](lib/tailscale.mjs). Byte-identical per-repo behaviour.
- **Phase 1 — registry.** [lib/registry.mjs](lib/registry.mjs): git
  repo+branch+worktree identity, branch-sensitive 12-char ids, `validateEntry`
  (viewDir must realpath under its own repoRoot and end in `.ai/_view` — a
  poisoned `viewDir:"C:\\"` is rejected on read AND write), lock-free per-entry
  shard writes (concurrent renders never lose an entry), writer-as-janitor
  (folds shards past a 100-shard cap), lazy pruning. A render registers itself
  right after the `.last-render` flush — best-effort, never affects render
  success. Per-repo schema gains `view.hub.enabled` (the only per-repo hub
  field; `additionalProperties:false`).
- **Phase 2 — hub daemon.** [scripts/hub-serve.mjs](scripts/hub-serve.mjs)
  routes `/r/<id>/...` to each repo's `.ai/_view` with per-`viewDir`
  containment. Security hardening over the read-only per-repo daemon: a
  Host-header allowlist on every request (defeats DNS-rebinding) and a
  `hub.pid` write token on every state-changing route (invariants #5/#6).
  [lib/hub-config.mjs](lib/hub-config.mjs) holds the machine-wide
  `~/.sdlc/hub-config.json` (Option C split-scope — singleton settings only,
  never committable); [lib/hub-lifecycle.mjs](lib/hub-lifecycle.mjs) mirrors
  serve-lifecycle with PID-gated stale-PID recovery and mints the token.
- **Phase 3 — cross-repo live reload.** One SSE stream; each viewDir is
  directory-watched (filtered on `.last-render`, Windows-safe). The hub injects
  `<meta name=sdlc-repo-id>` and the livereload client at serve time, so
  [assets/livereload.js](assets/livereload.js) reloads only the tab whose repo
  re-rendered (unconditional fallback for the per-repo daemon — backward
  compatible).
- **Phase 4 — landing page.** [renderers/hub-dashboard.mjs](renderers/hub-dashboard.mjs)
  `renderHubLanding()` at `GET /` (2-second micro-cache, inline CSS, swimlanes
  reusing the now-exported `swimlanesSvg`, repo grouping, slug deep-links, stale
  dimming, aggregate live reload).
- **Cross-repo inbox (§11.3).** The landing page's **default tab** is a single
  attention work-queue across all repos — everything blocked, in review, or
  stale — with the swimlane grid as the secondary tab. CSS-only radio tabs (no
  inline JS, CSP-safe); `inboxItems()` classifier; pure view-layer on existing
  `slugMeta` + `lastRenderedAt`. Remaining §11 follow-ons (editor links,
  tab-title status, richer git state, `sdlc hub` CLI, wide-event logging) are
  catalogued in `VIEW-FEATURE-IDEAS.md`.
- **Phase 5 — serve-time hub-root brand.** The hub repoints the topnav brand to
  the hub root in INDEX.html responses; breadcrumbs stay per-repo. No render
  flags (honours convention-over-flags) — the per-repo daemon path is untouched.
- **Phase 6 — hardening.** Single hub Tailscale binding gated on the
  machine-wide `tailscale.{enabled,acknowledgedPublic}` (a per-repo config can
  never trigger public exposure); SSE-safe request/header timeouts; Windows
  `process.on('exit')` pid cleanup; aggregate SSE cap.

### Fixed — severity-token misuse on non-severity UI (9.32.1)

- `experiment.mjs` arm-allocation palette (`--blocker` → neutral `#c07820`),
  `plan.mjs` data-flow lane "service" label (`--med` → `--ink-3`), and
  `.cand-conf.is-low` (`--blocker` → `--high`) no longer borrow a severity
  colour for elements that carry no severity meaning. Cross-service edge strokes
  and the `.plan-lanes-legend .crosses` legend (which intentionally mirror the
  figure) are left intact. Suite 113/113.

### Changed — Sunflower view design-parity (9.32.0)

Implemented `SUNFLOWER-PARITY-FIX-PLAN.md` Slices 1–8 (deterministic CSS +
renderer parity). Full suite 113/113 green. Bumped to 9.32.0 to cache-bust the
rewritten `assets/sdlc.css`.

- **Tokens** (`assets/sdlc.css`): `--rad-sm` 3px; `.metric-label`/`.metric-value`
  type; `.sdlc-h1` line-height; `.sdlc-h2`/`.sec` 12px/40px; `.sdlc-crumb`
  12.5px; `.sdlc-lede` 60ch; desaturated verdict border tints; slide-in
  content-link border; global inline-`code` chip; semantic
  `.sw.{done|current|queued|new|modified|…}` legend swatches; `.v-text` 30px
  serif; `.fact.{accept|defer|reject}`; compound `callout risk-*`;
  `table.files-touched`; glyph-based `.ac-list .chk`.
- **Shell** (`renderers/_shell.mjs`): `div.b-topbar` three-column grid,
  `.ai/workflows` brand, editorial `div.crumb`, `⌘K`/viewing-as actions slot,
  `h1.pg-title` 36px, `data-artifact-type` on `<html>`, non-sticky topbar.
- **Figure 1 dashboard** (`renderers/dashboard.mjs`): swimlane column rules,
  solid ink progress overlay, SHIPPED separator, dashed queued circles,
  blocker/rev annotations; `<article>` ledger rows with health glyph +
  human-relative time + `stage-pill cur|done`; "Recently shipped" bucket.
- **Figure 2 slug overview** (`renderers/index.mjs`, `workflow-index.mjs`):
  stage-stripe viewBox 920×230 + ink-strong overlay + per-station dates +
  semantic annotations + current r=22 ring + bottom metric-callout band;
  `so-hd` identity block; `nav.so-rail` jump rail; when/what activity feed;
  routing-stripe Figure 2 for quick/investigative slugs.
- **Figure 5 slice grid** (`renderers/slice-index.mjs`): `depends-on`
  dependency-graph SVG with arrowheads; `sc-hd`/`sc-meta`/`sc-bar`/`sc-foot`
  cards mapped to `complete|in-progress|blocked|not-started`.
- **Figure 3 plan** (`renderers/plan.mjs`): frontmatter-card, glyph
  acceptance-criteria, files-touched `<table>` with role pills + signed deltas +
  intent disclosures, `callout risk-*`, prior-revisions; topology LOC sublabels,
  line-through deleted nodes, edge relationship labels, placeholder figure when
  no sibling YAML.
- **Figure 4 review** (`renderers/review.mjs`, `_icons.mjs`): heatmap widened to
  920 with a Σ totals column + totals row and curated stepped tints;
  `verdictBlock` emits the 30px serif `.v-text` display line.
- Documented per-artifact sibling-YAML field shapes in
  `tests/frontmatter.schema.json`.

### Added — gap closure Phase 1 design schema admission

- Added strict frontmatter branches for `design-contract`, `design-critique`,
  and `design-audit`.
- Added sibling YAML schemas for `design-critique` and `design-audit`
  fragments.
- Added `scripts/migrate-design-types.mjs` with `--dry-run` support for
  legacy `craft`, `design-brief`, `critique`, and `audit` artifacts.
- Added focused unit coverage for schema admission, fragment whitelist
  behavior, sibling YAML validation, and migration idempotence.
- Added dedicated renderer coverage for gap closure Phase 2:
  `benchmark`, `experiment`, `instrument`, `rca`, and `review-dimension`.
- Added renderer coverage for the Phase 1 design artifact types:
  `design-contract`, `design-critique`, and `design-audit`.
- Added Hooks Phase 2 bootstrap rendering: `render-sunflower.mjs --bootstrap`
  scans active workflows, compares artifact/view mtimes, honors
  `.ai/_view/.render-suppress`, serializes with `.bootstrap.pid`, logs to
  `.bootstrap.log`, supports `--dry-run` and `--concurrency`, and is launched
  asynchronously by `session-start-orient.mjs`.
- Added Gap Closure Phase 3+ walker support for `PRODUCT.md`, `DESIGN.md`,
  `.ai/ship-plan.md`, workflow extras (`announce.md`, `risk-register.md`,
  `estimate.md`), workflow docs indexes (`08b-docs-index.md`), and
  project/path docs indexes under `.ai/docs/<run-id>/08b-docs-index.md`.
- Added renderers and schema admission for `project-context`, `ship-plan`,
  `announce`, `risk-register`, `estimate`, and `docs-index`.
- Added a config-gated renderer-hosted static server:
  `scripts/render-sunflower-serve.mjs`, health endpoint
  `/__sdlc/health`, SSE endpoint `/__sdlc/events`, path-traversal protection,
  live reload injection, `.serve.pid` lifecycle, and optional Tailscale
  serve/funnel setup behind explicit config.
- Added shared fragment authoring guidance at
  `skills/wf/reference/_fragment-authoring.md`.

### Changed

- `/wf-design craft`, `/wf-design critique`, and `/wf-design audit`
  references now emit the new strict artifact metadata.
- Fragment verification now resolves `$defs` for sibling schemas and
  normalizes YAML timestamp scalars before Ajv validation.
- `augmentation.mjs` now delegates to the concrete augmentation renderers,
  and `review-command.mjs` delegates to `review-dimension.mjs` as a
  compatibility alias.
- `post-write-render.mjs` now treats project context files as render inputs,
  and the pre/post write hooks understand project context markdown without
  forcing frontmatter on plain `PRODUCT.md`, `DESIGN.md`, or `.ai/ship-plan.md`.
- `/wf-docs` now emits a docs-index artifact for orchestrator runs, with
  sibling YAML for workflow-scoped and project/path docs tables.
- `announce`, `risk-register`, and `estimate` frontmatter now validates the
  concrete required fields from the gap-closure plan instead of accepting only
  generic title/status metadata.
- Renderer-hosted serve now exposes the planned `status: "ok"` health shape
  and `reload` SSE event, while keeping `ok: true` for existing lifecycle
  probes.
- Bootstrap render jobs now suppress child writes to shared dashboard,
  manifest, and `.last-render` files, then run one final shared-output pass to
  avoid concurrent last-writer-wins races.
- Fragment-writing references now point at the shared authoring contract for
  profile, simplify, benchmark, experiment, instrument, craft, critique, and
  audit flows.

## [9.31.1] - 2026-05-29

### Fixed — quick / investigative workflows unreachable on the dashboard

- **Dashboard dropped `workflow-index` slugs.** The cross-slug dashboard summary
  only collected `type: index` workflows, so quick / investigative workflows
  (`/wf-quick rca|fix|probe|investigate`, `type: workflow-index`) were rendered
  to `.ai/_view/<slug>/` but had no inbound link — rendered yet unreachable. The
  summary now also collects `workflow-index` (with a `00-index.md` fallback so a
  future index variant can never be silently dropped).
- **Non-canonical statuses vanished.** Dashboard bucketing tested
  `status === 'active'`, so a `ready`/`blocked`/`in-progress` workflow fell
  through every section. Bucketing is now exhaustive — anything not terminal
  (complete/closed) is treated as active.
- **Quick-workflow lead artifacts were never rendered.** `resolveViewPath`
  returned `null` for `01-rca.md`, `01-fix.md`, `01-probe.md`, and
  `01-investigate.md`, so the orchestrator skipped them entirely (counted in
  "skipped"). Added `PHASE_BY_BASENAME` entries mapping each to
  `rca|fix|probe|investigate/INDEX.html`.

### Added

- `renderers/workflow-index.mjs` — a dedicated overview page for quick /
  investigative workflows surfacing workflow-type, recommended next route(s),
  the progress map, open questions, tags, and links to every sibling artifact
  (instead of forcing them through the empty 10-stage `index.mjs` grid).
- Dashboard "Quick & investigative" section listing `workflow-index` workflows
  with their workflow-type and routing stage; the 10-stage swimlanes now show
  only pipeline (`type: index`) workflows so quick ones no longer render as
  misleading all-empty lanes.
- Five new unit tests covering dashboard reachability, exhaustive bucketing,
  swimlane exclusion, quick-artifact path resolution, and the new renderer.

## [9.31.0] - 2026-05-29

### Fixed — render-pipeline audit (10-dimension sweep, 41 fixes)

- **Blocker:** `render-on-artifact-write.mjs` referenced an undefined `__filename`
  in ESM, throwing on every PostToolUse write — the incremental render never
  fired. Added the `fileURLToPath` definition and `.catch()` guards on both
  entry points.
- **Blocker:** the debounced render spawned `scripts/render-sunflower.mjs` by a
  bare relative path resolved against the project root (`MODULE_NOT_FOUND`); now
  resolved against `PLUGIN_ROOT`.
- Atomic view writes (temp file + rename) for every output, so a crash or ENOSPC
  can no longer leave torn HTML that the mtime check then treats as fresh.
- Bootstrap now keys `--only` globs and view-mtime checks on the directory slug
  rather than the frontmatter slug (workflows whose slug differed never rendered
  and re-scheduled forever).
- Path-collision guard: two source artifacts resolving to the same view path now
  warn and keep the first, instead of silently overwriting.
- Created `renderers/ship.mjs` so `type: ship` artifacts render through the
  ship-legacy renderer instead of falling through to the generic fallback.
- Registered `00-sync`, `07-design-critique`, and `07-design-audit` routes in
  `resolveViewPath` (their renderers existed but were unreachable).
- Serve hardening: realpath symlink-containment check (path traversal), SSE
  client cap, `0.0.0.0` binding now gated on `acknowledgedPublic`, and a
  `script-src 'self'` CSP (live-reload script externalized to
  `_assets/livereload.js`).
- Escaping: `verdict` class attribute, project-context / ship-plan `lede`,
  `assetBase`, and single-quote (`'`) encoding across all `escapeHtml` copies.
- Robustness: per-artifact write try/catch (EBUSY on Windows no longer aborts
  the run), orphan-page cleanup in additive mode, bootstrap non-zero exit on
  failed jobs, `--asset-base` forwarded to render subprocesses, config warnings
  surfaced on every run, exact byte-compare asset freshness, `>=` mtime
  comparison for coarse filesystems, BOM-tolerant frontmatter parsing,
  whitespace-only status guard, config/schema validators cached by path, and
  log rotation for `.hook-errors.log` / `.bootstrap.log`.

### Changed

- Synced internal `PLUGIN_VERSION`, the view manifest version, `package.json`,
  and `package-lock.json` to 9.31.0 (they had drifted to 9.27.0 / 9.28.0).

## [9.26.0] - 2026-05-24

### Changed — hooks migrated from bash/Python/yq/jq to Node

The live Claude hook manifest now points at Node entrypoints under `hooks/`:

- `session-start-orient.mjs` for active workflow orientation.
- `pre-write-validate.mjs` for shallow Write validation.
- `post-write-auto-stage.mjs` for implementation-stage `git add`.
- `post-write-verify.mjs` for deep Ajv schema validation.
- `post-write-render.mjs` for debounced sunflower rendering.
- `pre-compact-preserve.mjs` for compaction preservation instructions.

The old shell scripts remain under `hooks/scripts/` for one release as
migration references, but they are no longer invoked by `hooks/hooks.json`.
`hooks/render-sunflower.json` was removed so rendering is managed by the
single unified hook manifest.

Runtime requirements changed: hooks no longer require Git Bash, `bash`, `yq`,
`jq`, or Python. Node 20+ is required, and `git` is only needed for the
auto-stage hook. Deep frontmatter verification now uses the plugin's Node/Ajv
schema validator against `tests/frontmatter.schema.json`.

## [9.25.0] - 2026-05-22

### Added — `/wf intake` opportunistically bootstraps `.ai/workflows/INDEX.md`

Closes a chicken-and-egg gap in the registry collision check. Previously, on a
fresh repo where `.ai/workflows/INDEX.md` did not yet exist, `/wf intake` would
skip the registry collision check entirely and emit a chat-return tip asking
the user to run `/wf-meta sync` once to bootstrap the registry. Until the user
acted on that tip, the *second* `/wf intake` in the repo would also skip the
collision check — meaning two intakes could race to the same slug before sync
ever ran.

Intake now does the bootstrap itself, as a new **Step 10** at the end of the
intake flow (after `00-index.md` is finalized so branch/status/workflow-type
reflect the final PO answers):

- If `.ai/workflows/INDEX.md` does not exist → create it with the canonical
  header comment + exactly one row for this workflow.
- If `.ai/workflows/INDEX.md` exists but does not contain this slug → append
  the row and re-sort alphabetically.
- If the slug is already present → leave the existing row alone (sync owns
  full refresh).

**Single-writer invariant preserved.** Sync remains authoritative for full
refresh (removing stale rows, fixing status/branch drift across all
workflows). Intake's new contract is strictly *append self if absent* —
the same additive shape as the `/wf-quick` slug-mode `updated-at` touch
already documented in the INDEX.md header comment. The header comment is
updated to credit `/wf intake` as a third additive writer.

**Net effect.** The second `/wf intake` in a new repo now gets full registry
collision detection without any explicit sync step. The "Tip: run
`/wf-meta sync` once to bootstrap" hint in intake is gone — the other hints
in `wf-quick`, `wf-meta status`, `wf-meta next`, and `wf-meta resume` still
fire on truly cold repos (those commands can run before any intake exists)
but will be naturally satisfied as soon as the first intake completes.

Files touched:
- `skills/wf/reference/intake.md` (Step 0 sub-step 2 rewritten; new Step 10).
- `skills/wf-meta/reference/sync.md` (header comment template updated).
- `.claude-plugin/plugin.json` (version → 9.25.0).

## [9.24.0] - 2026-05-22

### Added — markdown always rendered + plugin-bundled gallery

Two behaviour changes that resolve "what skills can see at install time" and
"how the markdown body relates to the rich fragment".

1. **Markdown body is now always emitted in the view page**, even when a
   `.html.fragment` sibling is present. The fragment becomes the "rich
   projection on top" (interactive verdict / metric row / SVG topology /
   finding list with filters and copy-as-PR-comment buttons); the markdown
   becomes the "narrative below" (the long-form prose the writer authored
   in the `.md` source). Both are visible on every page that has either.
   This makes the writer ladder fully additive: a writer who only ships
   `.md` sees prose; one who adds `.yaml` sees structured chrome + prose;
   one who adds `.html.fragment` sees fragment + prose. Each step adds a
   layer; none removes one.

   Affected renderers (9 files): `_simple.mjs`, `design.mjs`, `ship-run.mjs`,
   `simplify-run.mjs`, `profile.mjs`, `review.mjs`, `review-command.mjs`,
   `plan.mjs`, `augmentation.mjs` (4 subtypes).

2. **`reference/fragments-gallery.html` is now bundled inside the plugin**.
   Previously the authoritative gallery lived at the `agent-skills/sdlc-handoff/`
   path, which is invisible to plugins after install. The 173 KB gallery
   file is now duplicated into `plugins/sdlc-workflow/reference/` so
   installed agents reading `reference/fragment-author-contract.md` can
   resolve the gallery link. All six skill writer references that pointed
   at the old upstream path now point at the bundled copy.

### Changed — markdown-it configuration enhancements

`renderers/_markdown.mjs` keeps the same dependencies (markdown-it +
markdown-it-anchor) but emits classed HTML so the calm-reader CSS and any
future client-side syntax highlighter can hook in without re-parsing:

- Fenced code blocks → `<pre><code class="hljs language-X">` (highlight.js
  class convention, ready for a drop-in JS bundle later)
- Tables → `<table class="prose-table">`
- Blockquotes → `<blockquote class="prose-quote">`

The library research (markdown-it vs unified/remark/rehype vs marked, and
highlight.js vs prism vs shiki for syntax highlighting) is summarised at
the top of `_markdown.mjs` so future maintainers don't repeat the survey.

### Compatibility

- All 71 unit tests pass unchanged (`node --test tests/sunflower.test.mjs`).
- The new markdown classes (`hljs`, `language-X`, `prose-table`, `prose-quote`)
  are additive — existing CSS selectors continue to match the same elements.
- Fragments authored against v9.20.0+ continue to verify; the contract is
  unchanged. Only the rendered envelope around them differs.
- Re-rendering test fixtures shows every artifact with a `.md` body now
  carrying a visible prose section in the page, regardless of whether a
  fragment is present.

## [9.23.1] - 2026-05-22

### Fixed — handoff-fidelity audit pass (three CSS / renderer drifts)

A side-by-side read of `sdlc-handoff/sdlc/project/sdlc-fragments-gallery.html`
(the design source-of-truth shipped to coding agents by Claude Design) against
production `assets/sdlc.css` + the `renderers/` output surfaced three
divergences from the calm-reader spec. All three are now closed.

1. **Severity-chip glyph drift** — handoff styles chips with
   `.severity-X::before` injecting the deuteranope-safe glyph (`● ▲ ◆ — ·`);
   production CSS dropped the pseudo-element rule, relying entirely on the
   renderer-emitted inner `<span class="sev-glyph">`. A hand-authored
   fragment following the handoff convention (no inner span) rendered
   without a glyph. Now `assets/sdlc.css` carries a `::before` fallback
   guarded by `:not(:has(.sev-glyph))` so renderer chips don't double up
   while hand-authored chips still get the glyph.
2. **Lede color drift** — `.sdlc-lede { color: var(--ink-2) }` was darker
   than the handoff intent (`--ink-3`). Restoring `--ink-3` widens the
   contrast between title and lede and matches the gallery exactly.
3. **Verdict block shape drift** — handoff renders the verdict as a single
   inline serif phrase with a `::before` glyph; production wrapped the
   glyph in a 48 px circle and offset the label to a second column. The
   renderer (`_icons.mjs` `verdictBlock`), the `verdict.html.snippet`
   template, and the CSS now follow the handoff: no glyph circle, glyph
   inline via `.v-label::before`, per-kind tint via the `.verdict-*` class.
   `VERDICT_GLYPH` remains exported for external consumers.

### Known follow-ups (deferred — not fixable by editing the renderer)

- The rendered fixtures under `.scratch/test-ai/_view/` are pinned at
  `data-sdlc-version="9.22.0"` and `?v=9.22.0` asset URLs because they
  predate the v9.23.0 writer rollout. To see the rich sibling-YAML output
  the audit promises, re-run the orchestrator over a fresh fixture set.
- The per-dimension review fragment in `sdlc-fragments-gallery.html`
  envisions filter chips, sort dropdown, expandable evidence with diffs,
  and copy-as-PR-comment buttons. The current `review-command.mjs`
  rich-render emits only the verdict + metric tally + a finding list.
  Closing this would require a `review` writer that authors a real
  `.html.fragment` conforming to the `fragment-review` contract — out of
  scope for a CSS/renderer pass.

### Compatibility

- No schema or fragment-allow-list changes. No writer signature changes.
- All 71 unit tests pass unchanged (`node --test tests/sunflower.test.mjs`).
- Existing `.html.fragment` artifacts that follow the renderer markup
  pattern (with `.v-glyph` div and inner `.sev-glyph` span) continue to
  render correctly — the `:has()` guard on severity chips keeps the
  fallback dormant, and the verdict CSS simply ignores any leftover
  `.v-glyph` div (zero-cost extra element until artifacts re-render).

## [9.23.0] - 2026-05-22

### Added — Phase 4: writer rollout + S1.2 renderer fill-in (closes the contract)

Phase 3 (v9.22.0) shipped the rendering pipeline for the eleven fragment-bearing
artifact types but left the **authoring layer** behind — no skill writer
instructed the agent to emit the sibling YAML the renderers consume. The
[v9.22.0 audit](SUNFLOWER-VIEW-AUDIT.md) characterised the system as
"structurally complete but functionally dormant". Phase 4 closes that gap.

Two structural fixes ride along:

1. **S1.2** — `renderers/design.mjs` and `renderers/ship-run.mjs` were
   declared fragment-bearing in Phase 1 but never grew sibling-YAML
   branches in their renderers. Phase 1 was only 60% shipped at the
   renderer layer; this release brings it to 100%.
2. **S1.3** — `docs/site/sunflower-view.md` was frozen at Phase 1 and
   claimed "five fragment-bearing types" (the count is now eleven, across
   three phases). Refreshed end-to-end with new feature highlights, URL
   routing, and CLI flags.

### Added

- **`renderers/design.mjs` sibling-YAML branch.** Tokens grouped by
  category (color/radius/spacing/font/easing/shadow) — each color token
  rendered with an inline swatch. Sizes table (id × height × padx × pady
  × font × radius). Themes and states chip rows. Specs reference + the
  annotate bullet list. Schema (`siblingYamlSchemas.design`) was already
  in place from Phase 1; only the renderer's `if (sy) {…}` branch and
  the matching CSS were missing.
- **`renderers/ship-run.mjs` sibling-YAML branch.** Horizontal SVG
  stages timeline (build → test → stage → canary → prod) coloured by
  `stages[].status` enum (`ok / flake / fail / running / pending`).
  Checks table with per-environment status cells (`check-status.is-ok |
  is-warn | is-bad | is-skip`). Rollback metadata panel with window,
  target release, and approvers.
- **CSS for design + ship-run rich render** in `assets/sdlc.css` (~120
  lines): `.design-chip-row`, `.sizes-table`, `.tokens-table`,
  `.token-swatch`, `.design-tokens-{color,radius,spacing,font,easing,shadow}`,
  `.ship-timeline`, `.checks-table`, `.check-status.is-*`, `.ship-rollback`,
  `.rollback-meta`. All built from existing tokens — no new theme vars.

### Edited — skill writer rollout (S1.1)

The six writer reference files that author Phase 2 / Phase 3 fragment
types now document the sibling-YAML shape. Each gets a new
"Sibling YAML — `<schema-name>`" section with a worked example matching
the schema, when to emit, and the non-obvious authoring rules. The
features themselves shipped in earlier releases; this release teaches
the agent to actually write the YAML so the renderers stop falling
through to `_simple.mjs`.

- `skills/review/SKILL.md` — added `review-dimension` block (Phase 2,
  per-dimension review pages at `/sdlc/<slug>/review/<dimension>/`).
- `skills/wf-quick/reference/rca.md` — added `five_whys[]` block
  (Phase 2, collapsible drill panel below the causal chain).
- `skills/wf/reference/plan.md` — added `lanes[]` + `crosses-service`
  block (Phase 2, data-flow swim-lane figure for cross-service plans).
- `skills/wf-quick/reference/simplify.md` — added `simplify-run` block
  (Phase 3, off-pipeline finding-table page).
- `skills/wf/reference/profile.md` — added `profile` block (Phase 3,
  hotspots + optional comparison figure + optimization candidates).
- `skills/wf/reference/benchmark.md` — added `benchmark` block
  (Phase 3, metric comparison table with `direction:`-aware tone).
- `skills/wf/reference/experiment.md` — added `experiment` block
  (Phase 3, arm-allocation bar + guardrail thresholds).
- `skills/wf/reference/instrument.md` — added `instrument` block
  (Phase 3, signal table + dark-paths callouts + PII warnings).

### Edited

- `docs/site/sunflower-view.md` — fragment-bearing types list expanded
  from 5 to 11 (now a per-phase table with sibling-YAML names + page
  URLs). New "Phase 2 / Phase 3 highlights" section. URL routing
  table now includes per-slice plan / implement / verify,
  augmentations, and `/sdlc/profiles/<run-id>/`. Modes table now
  documents `--simplify`, `--profiles`, `--asset-base`, and
  `--plugin-root`. Auto-render hook description now lists
  `.ai/simplify/` and `.ai/profiles/` alongside `.ai/workflows/`.
  Cache-bust example bumped to `?v=9.23.0`.
- `tests/sunflower.test.mjs` — 19 new tests this release. 4 cover the
  Phase 4 design + ship-run sibling/fallback branches (S1.2). 11 close
  the S2 audit findings: 4 for off-pipeline path resolution and
  link-graph kind threading (S2.2), 1 for the hotspot candidate chip
  rename (S2.3), and 6 for slug-overview + slice navigation regressions
  (S2.4). 4 cover the `findingListItem` extraction (S3.3):
  composition, variant/data-attr threading, minimal-field rendering,
  and HTML-escaping. **71/71 tests pass** (was 52).
- `.claude-plugin/plugin.json`, `package.json`,
  `.claude-plugin/marketplace.json`, `renderers/_shell.mjs`,
  `scripts/render-sunflower.mjs` — version bumped to 9.23.0
  (marketplace 1.57.0 → 1.58.0).

### Edited — Section 2 audit closure

- **S2.2** — `renderers/_paths.mjs` `resolveViewPath()` now accepts an
  optional `{ kind: 'workflow'|'simplify'|'profile' }` second arg.
  When `kind === 'simplify' | 'profile'` the resolver emits the
  off-pipeline view path the orchestrator previously computed inline.
  `renderers/_link-graph.mjs` `buildPathMap()` threads `kind` through
  so off-pipeline artifacts no longer drop out of the cross-artifact
  link map. `scripts/render-sunflower.mjs` calls the new signature and
  drops its inline ternary. Behaviour for slug-rooted paths is
  unchanged (no `kind` opt → `'workflow'`).
- **S2.3** — `renderers/profile.mjs` hotspot candidate chip renamed
  from `.hotspot-cand.is-cand` to `.hotspot-cand.is-yes` /
  `.hotspot-cand.is-no` to match the `.{base}.is-{semantic-value}`
  convention used elsewhere (status-badge, check-status). Added
  `aria-label="candidate"` / `"not a candidate"` so the ✓/— glyphs
  are screen-reader announced semantically. CSS updated.

### Edited — Section 3 audit closure

- **S3.1** — `renderers/dashboard.mjs` top-of-file comment now states
  explicitly that the dashboard is orchestrator-synthesized — no
  `frontmatter.type: dashboard` exists, no `00-dashboard.md` is on
  disk. Prevents future-reader confusion when grepping for the missing
  schema entry.
- **S3.2** — `SUNFLOWER-VIEW-PLAN.md` gains a "Status marker
  convention" preamble before the phase tables. Codifies that
  `[shipped]` means **all five layers landed** (schema + verifier +
  renderer + CSS + writer). The earlier conflation that prompted the
  audit ("renderer ships" ≠ "feature works end-to-end") is named, and
  a `[renderer-shipped, writer-pending]` marker is introduced for
  transition windows so the failure mode can't recur silently.
- **S3.3** — `renderers/_icons.mjs` gains `findingListItem({chip,
  file, line, action, msg, fix, id, variant, dataAttr})` — a shared
  `<li class="finding">` builder. Replaces the duplicated
  `findingItem()` helpers in `review-command.mjs` and
  `simplify-run.mjs`. Both callers shrink to a single
  parameter-object call; the per-renderer differences (severity chip
  vs category chip, `data-severity` vs `data-category`, optional
  `finding-compact` variant) flow through as parameters. 4 new
  dedicated tests cover composition, variant/data-attr threading,
  minimal-field rendering, and HTML-escaping. **71/71 tests pass.**

### Decisions

- **Why writer rollout is its own release.** The audit recommended
  shipping the writer documentation as a separate phase. The
  renderer-side changes from v9.22.0 were already in production; the
  writer work doesn't change any output until the *next* agent run
  writes a new artifact. Bundling avoided a phantom "v9.22.1" where
  only docs changed.
- **Why writer instructions reference v9.21.0 / v9.22.0 rather than v9.23.0.**
  Each "Sibling YAML — `<schema-name>`" section documents *when the
  feature became consumable* (the renderer + schema landed in those
  releases) rather than when the writer doc landed. The agent reading
  the reference cares about feature availability, not changelog
  ordering.
- **Why `resolveViewPath()` takes an opts arg instead of inferring
  kind from the path shape.** The simplify and profile path
  conventions don't carry a unique prefix the resolver could match on
  (a bare `<run-id>.md` is ambiguous with workflow-root files). The
  orchestrator already tracks `kind` per artifact during discovery,
  so passing it through is cheaper than fingerprinting the path.
- **Why no orchestrator integration test for `--simplify` /
  `--profiles` end-to-end.** The 11 new unit tests cover the public
  surface of the off-pipeline pipeline (path resolution, link-graph
  threading) and the navigation regressions. The remaining gap — a
  full disk-rendering test with fixtures under both `.ai/simplify/`
  and `.ai/profiles/` — is deferred. The existing
  `orchestrator renders fixture slug end-to-end` test plus the unit
  coverage is enough to catch most regressions without bloating
  CI runtime.

### Known follow-ups (carried from audit)

All Section 1, 2, and 3 audit findings closed in this release.
See [SUNFLOWER-VIEW-AUDIT.md](SUNFLOWER-VIEW-AUDIT.md) for the
original audit findings and [Sunflower view plan](SUNFLOWER-VIEW-PLAN.md)
Phase 4 entry for the per-finding shipping notes.

## [9.22.0] - 2026-05-22

### Added — Phase 3: simplify, profile, augmentations

Phase 2 (v9.21.0) closed out the review / plan / RCA fragment family. Phase 3
extends sibling-YAML support to the remaining off-pipeline artifact types and
the three non-RCA augmentation subtypes. As in Phase 2, every new projection
is additive: artifacts without a sibling `.yaml` continue to render exactly
as they did in v9.21.x.

- **simplify-run finding-table fragment** (`renderers/simplify-run.mjs`,
  `tests/frontmatter.schema.json` — new `simplify-run` sibling YAML schema):
  - When the off-pipeline simplify-run MD ships a sibling `.yaml`, the
    renderer emits a review-shaped finding table (smaller scale — no
    verdict block, categorical chips for reuse / quality / efficiency
    instead of severity), a 6-cell counts row (reuse, quality, efficiency,
    accepted, skipped, deferred), and an optional code-deltas summary table.
- **profile benchmark-comparison fragment** (`renderers/profile.mjs`,
  `tests/frontmatter.schema.json` — new `profile` sibling YAML schema):
  - Hotspots table (function / file:line / cost % / candidate flag).
  - Optional before/after metric-bar figure when the YAML supplies a
    `comparisons:` block. Bars are normalized per-metric so the eye reads
    relative change rather than absolute magnitude across heterogeneous
    units. Improvement vs. regression is tone-coded based on each metric's
    `direction:` (`lower-is-better` | `higher-is-better`).
  - Optional optimization-candidates list with estimated-gain + confidence
    metadata.
- **Generic augmentation structured-result fragment**
  (`renderers/augmentation.mjs`, three new sibling YAML schemas
  `benchmark`, `experiment`, `instrument`):
  - **benchmark**: metric comparison table with per-row delta tone (`is-ok`
    on improvements, `is-bad` on regressions — direction-aware).
  - **experiment**: arm-allocation horizontal-bar figure (one band per
    arm, width proportional to `allocated_pct`), arm description list,
    guardrail-threshold table.
  - **instrument**: signal table (kind chip + PII flag + source path) and
    dark-paths callout list.
  - The existing RCA branch is unchanged; all four subtypes now flow
    through a single dispatch in `render()`.

### Edited

- `scripts/verify-fragment.mjs` — `ALLOWED_FRAGMENT_NAMES` extended with
  `simplify-run`, `profile`, `benchmark`, `experiment`, `instrument`.
- `assets/sdlc.css` — ~150 lines added under three new section headers:
  "Simplify finding-table (Phase 3)", "Profile hotspots + candidates
  (Phase 3)", "Augmentation structured results (Phase 3)". All rules use
  existing tokens; no new tokens introduced.
- `tests/sunflower.test.mjs` — 10 new tests covering simplify-run sibling
  + fallback, profile sibling (with and without comparisons) + fallback,
  benchmark improvement + regression tone, experiment, instrument, and
  unknown-subtype fallback. **52/52 tests pass.**
- `scripts/render-sunflower.mjs`, `renderers/_shell.mjs`,
  `.claude-plugin/plugin.json`, `package.json`,
  `.claude-plugin/marketplace.json` — version bumped to 9.22.0
  (marketplace 1.56.0 → 1.57.0).
- `SUNFLOWER-VIEW-PLAN.md` — Phase 3 entries marked shipped.
- `docs/site/sunflower-view.md` — cache-bust example bumped to `?v=9.22.0`.

### Decisions

- **Why per-subtype schemas instead of a polymorphic union.** Each of the
  three non-RCA subtypes has a distinct visual projection (table / figure
  pair / signal list) and its own required fields. Keeping the schemas
  separate lets `verify-fragment.mjs` validate each fragment against the
  schema matching its `<section class="fragment-<name>">` wrapper without
  branching inside the validator. Cost: five sibling-YAML schemas at the
  end of the file rather than one. Worth it.
- **Why `simplify-run` reuses the review CSS hooks (.finding-list,
  .finding) but adds compact variants.** The plan calls for "styled like
  the review fragment but at smaller scale". A separate `.finding-compact`
  modifier lets us tweak padding/severity-coloring without forking the
  base styles. The categorical chip (`.finding-cat.is-reuse|is-quality|
  is-efficiency`) replaces the severity chip — same shape, different
  semantic.
- **Why before/after bars are normalized per-metric.** Comparing
  `latency_ms` (12 → 8) against `qps` (8100 → 11500) in the same figure
  with shared axes would visually drown the latency change. Per-metric
  normalization makes each row read as its own ratio. Trade-off: the
  reader can't compare *across* metrics by bar length. Direction-aware
  tone partly compensates — green/red shows the direction of the change
  even when bar widths are normalised.

## [9.21.0] - 2026-05-21

### Added — Phase 2: fragment polish + per-dimension review pages

Phase 1 (v9.20.0) shipped the renderer foundation and a single combined
review fragment. Phase 2 splits that combined fragment per dimension, gives
the plan figure a swim-lane projection for cross-service work, and adds an
optional 5-whys drill panel to the RCA renderer. All three features sit
behind sibling-YAML opt-ins — slugs that don't supply the new fields render
exactly as they did in v9.20.x.

- **Per-dimension review pages** (`renderers/review-command.mjs`,
  `tests/frontmatter.schema.json` — new `review-dimension` sibling YAML
  schema):
  - When a per-dimension review MD (`07-review/<dimension>.md`) ships a
    sibling `.yaml` (and optionally a `.html.fragment`), the renderer
    emits a focused page with its own verdict block, severity tally, and
    a finding list narrowed to that dimension.
  - Findings filter to `f.dimension === dimension`; entries with no
    `dimension` field fall through (single-dimension YAML stays valid).
  - Allowed fragment names extended with `review-dimension` in
    `scripts/verify-fragment.mjs`.
- **Plan data-flow lane variant** (`renderers/plan.mjs`,
  `tests/frontmatter.schema.json` — plan schema gains `lanes` array and
  `edges[].kind` enum gains `crosses-service`):
  - Triggered when the plan YAML declares `lanes:` (≥2) or any edge has
    `kind: crosses-service`. Triggered plans render a swim-lane SVG in
    place of the per-module file topology — services run as horizontal
    tracks, cross-service edges are dashed long-haul arcs labelled with
    the edge kind.
  - When `lanes:` is omitted but cross-service edges exist, lanes are
    inferred by taking each file's first path segment as the service hint.
- **RCA 5-whys drill panel** (`renderers/augmentation.mjs`,
  `tests/frontmatter.schema.json` — rca schema gains optional `five_whys`):
  - When sibling YAML carries a `five_whys` chain (1–7 entries), the
    renderer emits a collapsible `<details class="rca-five-whys">` panel
    between the causal-chain figure and the contributing-causes section.
  - The root cause is rendered with a distinct visual treatment, marked
    either explicitly via `root: true` on an entry or implicitly when the
    last entry's answer text starts with `ROOT:`.

### Edited

- `assets/sdlc.css` — new sections for `.findings` / `.finding-list` /
  `.finding-action`, `.plan-lanes-legend`, and `.rca-five-whys`. All
  reuse the existing token palette; no new tokens introduced.
- `scripts/render-sunflower.mjs`, `renderers/_shell.mjs`,
  `.claude-plugin/plugin.json`, `package.json`,
  `.claude-plugin/marketplace.json` — version bumped to 9.21.0
  (marketplace 1.55.2 → 1.56.0).
- `SUNFLOWER-VIEW-PLAN.md` — Phase 2 entries marked shipped.

### Decisions

- **Sibling-YAML opt-ins, not breaking changes.** Each Phase 2 feature
  triggers off an optional field. Slugs that don't supply the field keep
  the v9.20.x rendering. This matches Phase 1's calm-default-then-polish
  philosophy.
- **Lane inference falls back to path-segment grouping** rather than
  asking authors to write `lanes:` for every cross-service plan.
  Explicit `lanes:` always wins; inference is the cheap-rollout path.
- **5-whys panel is collapsible by default.** The causal-chain figure
  already shows the trigger → root path; 5-whys is the *why* drill that
  most readers won't need on every visit. Defaulting to collapsed keeps
  the page calm.

## [9.20.2] - 2026-05-20

### Added — Additive-write contract: remaining revisable references

Closes the Phase 1.x rollout begun in v9.20.1. The additive-write contract
from [`SUNFLOWER-VIEW-PLAN.md`](SUNFLOWER-VIEW-PLAN.md) §"Additive write
semantics for sub-commands" now covers every revisable reference in the
plugin. Each gets a section tuned to its artifact's reality:

- **`/wf intake`** (`skills/wf/reference/intake.md`) — re-invocation happens
  when the user returns with answers to open questions or scope changes.
  Snapshot to `<slug>/history/01-intake-<rev>.md`, bump `revision-count`,
  append `## Revision <n>`. Open-question resolution is marked inline with
  a `→` rather than silently deleting questions. Status transitions
  (`awaiting-input` → `complete`) are called out in the revision section.
- **`/wf retro`** (`skills/wf/reference/retro.md`) — usually one-shot but
  revisable for 30-day check-ins / quarterly look-backs / post-incident
  follow-ups. Snapshot + append; the renderer aggregates retro revisions
  into a date-stamped timeline view rather than burying them in a
  `<details>` block (retros are short enough to display in full).
- **`/wf handoff`** (`skills/wf/reference/handoff.md`) — re-invocation
  happens when reviewers request changes pre-ship, or when a late-breaking
  issue forces a re-handoff. Snapshot + append. PR descriptions regenerated
  from the current revision in full (not just the diff from prior) — the
  PR is external comms; the on-disk handoff is the reasoning trail.
- **`/wf-quick simplify`** (`skills/wf-quick/reference/simplify.md`) —
  *inverse* contract: each invocation produces a new
  `.ai/simplify/<run-id>.md` file. Never overwrite an existing run.
  `regenerable: false` explicit. No `revision-count`. Cross-run lineage is
  via `refs.prior-run`, not by appending to prior files.
- **`/wf-meta sync`** (`skills/wf-meta/reference/sync.md`) — *inverse*
  contract: sync-report is a view over branch state, not source-of-truth.
  `regenerable: true` explicit. Overwrite freely. No `revision-count`.
  `synced-at` ISO timestamp in frontmatter. The renderer shows a
  `regenerable` badge and suppresses the prior-revisions block.

### Decisions

- **`regenerable: true` is now used in two canonical places**: `RESUME.md`
  (session resume) and `sync-report` (branch-state view). Other artifacts
  do not normally carry the flag — additive-write is the default discipline.
- **Off-pipeline artifacts (simplify-run, profile) are stateless across
  invocations.** Each run is time-keyed and immutable. There is no slug-
  rooted history folder; `.ai/simplify/` and `.ai/profiles/` are themselves
  the history.
- **PR descriptions and on-disk handoff stay in sync** but serve different
  audiences: PR description is external (the GitHub UI shows the current
  revision); on-disk handoff carries the reasoning + history (the view
  shows prior revisions). Both update on `/wf handoff` re-invocation.

## [9.20.1] - 2026-05-20

### Added — `components/` snippet helper (Phase 1.5)

The five fragment-bearing references overlap on chrome — every one carries a
5-cell `.metric-row`, several share the `.callout` shape, every fragment
dispatches `sdlc:fragment-ready`. Without dedupe, drift is inevitable. v9.20.1
ships the cheap middle-ground to MDX: a `components/` directory of HTML
snippets expanded by the renderer at render-time via a documented include
token. No build step.

- **New** `plugins/sdlc-workflow/components/_components.mjs` — render-time
  expander. `expand(html, ctx) → html`. Walks the fragment HTML, recognises
  `<!-- @include <name> <json> -->` opener/closer, loads
  `components/<name>.html.snippet`, substitutes `{{token}}` (HTML-escaped) and
  `{{{token}}}` (raw) placeholders from the JSON payload. Supports
  `{{#each list}}…{{/each}}` loops for array-driven snippets. Runs to fixed
  point bounded by `maxDepth=4`. Throws on missing snippet, invalid JSON, or
  recursion exceeded.
- **New** seven initial snippets under `plugins/sdlc-workflow/components/`:
  `metric-row.html.snippet`, `callout.html.snippet`, `verdict.html.snippet`,
  `severity-chip.html.snippet`, `fragment-ready.html.snippet`,
  `files-touched-row.html.snippet`, `diff-block.html.snippet`. Each maps 1:1
  to a shared class catalogue entry in `assets/sdlc.css`.
- **Pipeline integration**: `scripts/render-sunflower.mjs` now runs the
  expander on every fragment between fragment-validity (Check 7) and
  `_shell.mjs` wrap. The MD-to-HTML path is untouched — `markdown-it` never
  sees include tokens.
- **Verifier Check 9** (warn-only) added to `scripts/verify-fragment.mjs`:
  fingerprints inline markup matching a published snippet (e.g. an inlined
  `<div class="metric-row">…`) and warns that the author should use
  `<!-- @include metric-row … -->` instead. Suppress legitimate variants
  with an adjacent `<!-- @include-skip <reason> -->` comment.
- **Five fragment-author references** (`/wf plan`, `/wf ship`,
  `/wf-design craft`, `/wf-quick rca`, `/review` SKILL) now teach the
  `@include` syntax with concrete examples mapped to each fragment's
  domain.

### Added — Additive-write contract (Phase 1.x)

Two revisable references gain the additive-write contract from
[`SUNFLOWER-VIEW-PLAN.md`](SUNFLOWER-VIEW-PLAN.md) §"Additive write semantics
for sub-commands":

- **`/wf shape`** (`skills/wf/reference/shape.md`) — re-invocation snapshots
  the existing `02-shape.md` to `<slug>/history/02-shape-<rev>.md` first,
  bumps `revision-count`, appends `## Revision <n> — <ISO>` rather than
  rewriting body content. Sibling YAML follows the same rule.
- **`/wf slice`** (`skills/wf/reference/slice.md`) — same contract for
  `03-slice-index.md` and per-slice files. New slices in a run start fresh;
  removed slices stay on disk marked `status: dropped`.

Both honour the `regenerable: true` opt-out introduced in v9.20.0.

### Decisions

- **Snippet syntax is HTML comments**, not custom tags. Reason: comments
  render cleanly during authoring (unaware editors don't break) and
  `markdown-it`'s autolink + inline-HTML rules can't fire on them.
- **Expansion is render-time, not build-time.** No compiler, no AST, no
  hot-reload server. Roughly 80–120 LOC of string substitution.
- **`maxDepth=4`** bounds snippet recursion. Real nesting is 1–2 levels;
  4 is generous and catches cycles cheaply.
- **`{{token}}` is HTML-escaped by default; `{{{token}}}` is raw.** This
  matches Mustache/Handlebars semantics so the syntax is familiar.

## [9.20.0] - 2026-05-20

### Added — Sunflower view layer

HTML projection of `.ai/workflows/` artifacts. New `scripts/render-sunflower.mjs`
walks the storage tree and emits a navigable HTML site under `.ai/_view/` with
shared CSS/JS at the root. Pre-existing slugs render with no migration. Visual
design follows the calm paper-and-ink reader from `sdlc-handoff/sdlc/project/`.
Conceptual reference: Thariq Shihipar, "The Unreasonable Effectiveness of HTML"
(2026-05-08).

- **30 per-artifact-type renderer modules** under `renderers/`, each mapped 1:1
  to a branch of `tests/frontmatter.schema.json`. Plus 10 shared helpers
  (`_shell`, `_markdown`, `_yaml`, `_validator`, `_paths`, `_link-graph`,
  `_icons`, `_mtime`, `_history`, `_figure`).
- **Shared design system**: `assets/sdlc.css` (~600 lines), `assets/sdlc.js`
  (~100 lines), `assets/favicon.svg`. Single file each. No build step. Paper/ink
  palette, serif display headings (Iowan Old Style), severity glyphs paired
  with colour for deuteranope safety.
- **Five page-level figure-canvas SVG builders** — derived automatically from
  frontmatter + sibling YAML:
  - Dashboard: workflow swimlanes (rows = projects, columns = 10 stages).
  - Slug overview: stage stripe with "← you are here" marker.
  - Plan: file-change topology (modules as dashed rects, files tinted by role,
    import edges with arrowheads, "replaces" edges dashed in blocker red).
  - Review: severity × dimension heatmap.
  - Slice-index: slice grid with status-tinted cards.
  - RCA augmentation: incident timeline + causal chain.
- **PostToolUse hook** (`hooks/render-sunflower.json` +
  `hooks/render-on-artifact-write.mjs`) auto-renders touched artifacts in the
  background with 2s debounce. Suppressed during plugin install
  (`CLAUDE_PLUGIN_INSTALL=1`) or when `.ai/_view/.render-suppress` exists.
- **Sibling YAML data files**: any artifact `.md` may have a sibling `.yaml`
  carrying structured display data. Renderer merges it into frontmatter
  (sibling-yaml wins on conflict). **New schemas** for `review`, `rca`, `plan`,
  `design`, and `ship-run` sibling YAML under the new `siblingYamlSchemas`
  root in `tests/frontmatter.schema.json`.
- **Additive renderer mode** (default): only artifacts with newer storage
  mtimes re-render; existing view files are preserved. `--clean` flag forces
  full wipe. `--only <glob>` narrows the work-set (used by the hook).
- **Additive sub-command write contract**: primary artifacts append
  `## Revision <n>` sections; full rewrites snapshot to
  `<slug>/history/<basename>-<rev>.md` first. `regenerable: true` frontmatter
  flag opts out for view-style artifacts (RESUME, sync reports).
- **Verifier Checks 5–8** in `scripts/verify-router-migration.mjs`:
  view-tree freshness (warn), renderer coverage (warn), fragment validity
  (**error**), figure renderability (warn). Plus new
  `scripts/verify-fragment.mjs` invoked by Check 7.
- **`sdlc:fragment-ready` window event** — every fragment dispatches one when
  its script settles; `assets/sdlc.js` subscribes and records
  `data-fragment-ready` on `<body>` for manifest tooling.
- **Tailscale serve wrappers**: `scripts/serve-sunflower.{ps1,sh}`.

### Decisions

- **View-as-projection over storage-rewrite**: existing markdown stays the
  source-of-truth; HTML is regenerated. Trade-off: HTML diffs not git-tracked
  by default. Benefit: back-compat is free.
- **Schema-driven renderers** reuse `frontmatter.schema.json` as the template
  directory rather than introducing a parallel `templates/<kind>/` tree.
- **Calm-reader palette** (paper-and-ink, Iowan Old Style serif, sandstone
  neutrals) per the design handoff; supersedes the original dark-mode proposal.
- **Fragment-author reference rewrites** (review, plan, design, ship-run, rca)
  are stubbed in v9.20.0 and will roll out incrementally in v9.20.1+ patches.
  Phase 1 ships the renderer's fragment support; gallery-faithful fragment
  emission lands per-router as references are audited.
- **MDX considered and rejected** for v9.20.0 — build step cost outweighs the
  component-reuse benefit at this surface area. Components/snippet helper at
  v9.20.1 (Phase 1.5) covers the dedupe motivation without a compiler.
- **PostToolUse hook is enabled by default** on plugin install. No opt-in
  gate. Suppress via `.ai/_view/.render-suppress` touch-file (per-project).
- **No retroactive migration** of pre-v9.20.0 artifacts to the additive
  contract. Existing slugs continue forward with append-only semantics; missing
  history renders as the current body being the latest revision.

### Dependencies

- `js-yaml` (^4.1.0) — parse YAML frontmatter and sibling files.
- `ajv` + `ajv-formats` (^8.17 / ^3.0) — schema validation.
- `markdown-it` + `markdown-it-anchor` (^14.1 / ^9.2) — MD-to-HTML conversion
  with anchor-IDs. All MIT-licensed, run-time only, no build step.

## [9.19.0] - 2026-05-17

### Changed — uniform Final Summary Contract across every sub-command

Every sub-command of every router now ends with a uniform chat summary. Previously, summaries were ad-hoc: some sub-commands had "Chat return contract" sections (inconsistent shapes), some had "Step N — Hand off to user" sections (different content), and others had no explicit final step at all. Users couldn't predict what would land in chat at the end of a run.

The fix is architectural, not file-by-file: each of the six router SKILL.md files (`/wf`, `/wf-quick`, `/wf-meta`, `/wf-design`, `/wf-docs`, `/review`) gains a `# Step N — Emit Final Summary (MANDATORY)` section. The dispatcher applies it to every sub-command it loads. References that already define their own chat-return content supply the *values*; the router contract supplies the *shape*.

**The contract:** max 8 lines, four required fields:

```
<router> <sub-command> complete: <slug-or-scope>
Artifacts: <comma-separated paths, or "none">
<1–3 lines of key facts — verdict, counts, decisions, tripwires>
Next: <recommended command, or "Done">
```

Verb-first first line. Concrete `Next` invocation, never vague. `Done` is allowed for terminal sub-commands (`ship`, `retro`) and for read-only `wf-meta` actions.

**Per-router specializations** (same shape, router-specific fields):

- **`/wf`** — straightforward 4-field summary. Workflow slug or `area` (for `profile`) is the scope.
- **`/wf-quick`** — two format variants based on Step 0 mode: **standalone** writes a fresh workflow; **slug-mode** writes a compressed slice to an existing workflow. Both honor the same 4-field shape; slug-mode's first line uses the `→ compressed slice <slice-slug> on <slug>` shape.
- **`/wf-meta`** — most sub-commands are read-only or registry-only, so `Artifacts: "none"` is the common case. The exception is `sync` (writes `.ai/workflows/INDEX.md`) and `amend`/`extend` (touch stage files).
- **`/wf-design`** — adds two router-specific required fields (`Register: <brand|product>` and `Image gate: <pass|skipped:<reason>|n/a>`) because those are load-bearing for every design-mode run.
- **`/wf-docs`** — two format variants for the two invocation modes (orchestrator vs primitive). Orchestrator surfaces `Files: <created> created | <updated> updated | <deleted> deleted | <skipped> skipped`. Primitive surfaces `Quadrant:` (the Diátaxis quadrant).
- **`/review`** — adds `Verdict: <Ship | Ship with caveats | Don't ship>` and `Findings: BLOCKER <n> | HIGH <n> | MED <n> | LOW <n> | NIT <n>` because those are the load-bearing signals after a review. Existing `Step 2 — Output to the user` (the rich markdown report) is unchanged; the Final Summary is the terse cap that lands after it.

### Decisions (recorded)

1. **Centralize at the dispatcher, not at every reference.** Editing 60+ sub-command references individually would have produced 60 near-identical sections with predictable drift. The dispatcher reads the reference *and* the contract; the contract is enforced once per router.
2. **Shape spec vs content spec.** References that already have a "Chat return contract" or "Hand off to user" section keep their *content* (verdicts, counts, key facts they know how to compute). The router contract supplies the *shape* (4 fields, max 8 lines, format template). This is the Diátaxis-aligned separation: data versus rendering.
3. **Always emit, with one exception.** When a reference STOPs with an error message, the error replaces the summary. Avoids double-output on aborted runs.
4. **Internal audience.** The Final Summary is explicitly internal output (the chat return, not external-facing copy), so workflow artifact paths under `.ai/` ARE allowed here. The plugin's External Output Boundary still governs commit messages, PR text, release notes, and anything else that lands outside the conversation.

### Files

- **Modified:** `plugins/sdlc-workflow/skills/wf/SKILL.md`, `skills/wf-quick/SKILL.md`, `skills/wf-meta/SKILL.md`, `skills/wf-design/SKILL.md`, `skills/wf-docs/SKILL.md`, `skills/review/SKILL.md` (Final Summary Contract section added — replacing the existing ad-hoc "Hand off to user" in `wf-design` and the two mode-specific "Chat return contract" sections in `wf-docs`).
- **Modified:** `plugins/sdlc-workflow/.claude-plugin/plugin.json` (9.18.0 → 9.19.0), `.claude-plugin/marketplace.json` (sdlc-workflow 9.18.0 → 9.19.0; marketplace 1.53.0 → 1.54.0 — minor for the new uniform contract).
- **NOT modified:** the 60+ sub-command reference files under `skills/*/reference/`. Their existing "Chat return contract" / "Hand off to user" sections (where present) remain as the *content spec* — the new router-level contract supplies the *shape* on top. References that previously had no final-step section now inherit the contract from the router automatically; no per-file edits required.

---

## [9.18.0] - 2026-05-17

### Changed — `/wf-quick quick` renamed to `/wf-quick fix`

Sub-command rename. `/wf-quick quick` was the odd one out in a verb-noun-shaped sibling set (`rca`, `probe`, `investigate`, `discover`, `hotfix`, `refactor`, `ideate`, `simplify`, `update-deps`) — an adverb where the rest are verbs/nouns — and the duplicate `/wf-quick quick` was awkward to say and to write. `fix` is verb-first, parallel with siblings, and reads naturally: `/wf-quick fix add-rate-limiting`. Following the established cutover pattern (v9.1.0 moved `intake` to `/wf`, v9.4.0 moved `docs` to `/wf-docs`), this is a clean rename — the dispatcher emits a redirect message rather than a back-compat shim.

**User-visible changes:**

- **`/wf-quick fix <description>`** replaces `/wf-quick quick <description>`. The sub-command's behavior — compressed planning that collapses intake, shape, design, slice, and plan into one artifact — is unchanged.
- **`/wf-quick quick` now returns a redirect message** at the Step 0 dispatcher: *"`quick` was renamed to `fix` in v9.18.0 — use `/wf-quick fix <description>`."* (Parallel to how `intake` and `docs` redirects work.)
- **New artifacts use the `fix` namespace:** `01-fix.md` (planning), `workflow-type: fix`, branch `fix/<slug>`, slice-slug `fix-<descriptor>`, compressed slice `03-slice-fix-<descriptor>.md`, slice-type `fix`, origin `wf-quick/fix`. Slug derivation: `fix-<short-description>` (e.g., `fix-checkout-button-spacing`).
- **Pre-v9.18.0 artifacts on disk are still readable.** Resume mode in `fix.md` detects both `workflow-type: fix` (new) and `workflow-type: quick` (legacy), and reads `01-fix.md` (new) or `01-quick.md` (legacy). `/wf implement`'s compressed-mode prerequisite check also reads both paths. The `frontmatter.schema.json` `workflow-type` enum keeps `quick` alongside `fix` for back-compat. The `/wf-meta sync` registry tolerates both values.

**Files renamed:**

- `skills/wf-quick/reference/quick.md` → `skills/wf-quick/reference/fix.md` (via `git mv` to preserve history). Body edits inside: all sub-command-name references (`01-quick.md`, `workflow-type: quick`, `quick-plan` type, branch `quick/<slug>`, slug-derivation pattern) updated to `fix`; router-name references (`wf-quick`, "wf-quick envelope", chat-return prefix `wf-quick complete:`) untouched.

**Files updated:**

- `skills/wf-quick/SKILL.md` — description, argument-hint, dispatcher Step 0 redirect message, sub-command table, slice-type comment.
- `skills/wf-quick/router-metadata.json` — `dimensions` (replaced `quick` with `fix`); `description` synced. `models.overrides` unchanged (`quick` had no override; `fix` uses the default `haiku`).
- `skills/wf-quick/reference/rca.md`, `probe.md`, `investigate.md`, `discover.md` — every `/wf-quick quick` callsite → `/wf-quick fix`.
- `skills/wf/reference/implement.md` — compressed-mode prerequisite check supports both `01-fix.md` and `01-quick.md` (legacy).
- `skills/wf/reference/profile.md` — every `/wf-quick quick` callsite → `/wf-quick fix`.
- `skills/wf-meta/reference/sync.md` — workflow-type list includes both `fix` and legacy `quick`.
- `tests/wf-quick-fixtures.json` — fixture `wf-quick-quick-slug` replaced with two fixtures: `wf-quick-fix-slug` (new sub-command resolves to `fix.md`) and `wf-quick-quick-rejected` (legacy invocation must error with redirect).
- `tests/frontmatter.schema.json` — `workflow-type` enum gains `fix`; legacy `quick` retained for back-compat.

**Files NOT changed (intentionally):**

- The `wf-quick` router name itself is unchanged. Only the sub-command is renamed.
- The `/review sweep quick` aggregate (`skills/review/router-metadata.json` `aggregates.quick`, `skills/review/SKILL.md`) is a different `quick` — a review-aggregate, not a wf-quick sub-command. Untouched.
- Historical files: CHANGELOG.md (history), `ROUTER-MIGRATION-PLAN.md`, `RUNTIME-PROBE-PLAN.md`, `scripts/relocate-wf-quick.mjs` (one-shot historical migration). Mentions of `quick` in those files refer to past states and should stay.

### Decisions (recorded)

1. **Clean cutover, no shim.** Matches v9.1.0 (`intake` move) and v9.4.0 (`docs` move). The dispatcher's redirect message is the only back-compat for the sub-command name. Resume mode for *existing artifacts on disk* still works because legacy `workflow-type: quick` is recognized — but new invocations must use `fix`.
2. **Minor bump (9.18.0), not patch.** A renamed sub-command is a breaking change to user-facing CLI surface, even though existing artifacts keep working. Semver minor reflects "new feature + intentional behavior change with redirect path".
3. **Artifact paths renamed (not just the sub-command name).** Wrote `01-fix.md` instead of keeping `01-quick.md` despite the rename touching multiple cross-references. Reason: the artifact name is the long-lived signal of provenance — three years from now, reading `01-quick.md` in a repo with `/wf-quick fix` should be confusing. Better to have `01-fix.md` mean "made by `/wf-quick fix`" and `01-quick.md` mean "made by the pre-v9.18.0 sub-command."

### Files

See "Files renamed", "Files updated", and "Files NOT changed" sections above. Additionally: `plugins/sdlc-workflow/.claude-plugin/plugin.json` (9.17.1 → 9.18.0), `.claude-plugin/marketplace.json` (sdlc-workflow 9.17.1 → 9.18.0; marketplace 1.52.3 → 1.53.0 — minor because of the breaking sub-command rename).

---

## [9.17.1] - 2026-05-17

### Changed — skill descriptions rewritten with Diátaxis-style reference voice

Copy-only refresh. No behavior change; all four router verifiers still PASS. The skill description field (read by the routing model when deciding what to load, and by users browsing the marketplace) had drifted into feature laundry lists, version-history fragments, and internal lingo. Diátaxis's separation-by-purpose principle says: a description should be reference-voiced (factual, present-tense, no narrative), state the triggering condition, and let the `argument-hint` carry the enumeration of sub-commands instead of duplicating it inline.

**Worst-case before/after** (`/wf-quick`):

| | Length | Content |
|---|---:|---|
| Before | ~190 words | 10-item sub-command enumeration with inline definitions, version-history note (`Positional slug detection (v9.10.0):`), internal lingo (`type: slice`, `slice-type: <sub>`, `compressed: true`), per-sub-command flag enumeration |
| After | ~60 words | Verb-first behavior, slug-detection rule in one sentence, sibling-skill cross-references |

**All 11 SKILL.md descriptions updated.** Three small skills (`error-analysis`, `refactoring-patterns`, `test-patterns`) lose their "This skill should be used when…" preamble (dead words before the verb). The `/review` description drops a 17-item dimension enumeration and refers to `argument-hint` for the full list. The six router skills (`wf`, `wf-meta`, `wf-quick`, `wf-design`, `wf-docs`, `review`) get verb-first leads, drop "Skill router for /xyz." preambles, and let the argument-hint do the enumeration work.

**`router-metadata.json` descriptions synced to match.** Both source-of-truth surfaces (SKILL.md frontmatter + router-metadata.json) now carry the same copy. Note: this is two-sources-of-truth — a latent Diátaxis smell — kept aligned manually until a follow-up unifies them.

### Decisions (recorded)

1. **Patch bump (9.17.1), not minor.** No behavior change. The descriptions affect discovery and routing context, not execution. Keep-a-Changelog convention: copy-only refresh = patch.
2. **Don't enumerate when you can categorize.** The `/review` description names the kinds of dimensions reviewed (correctness, security, performance, …) and the total count (31), instead of listing all 31. The full enumeration moves to where it already lives in `argument-hint`.
3. **`imagegen` description trims the capability-waterfall implementation detail.** That's a runtime mechanism, not part of the behavioral contract a description should carry. The fallback chain is documented in the SKILL body.
4. **`wide-event-observability` left as-is.** Already concise and uses both a `description` (what it does) and a separate `when_to_use` (trigger condition) — the only skill in the plugin that explicitly separates those two purposes. Good model for future skills.

### Files

- **Modified (11 SKILL.md descriptions):** `skills/error-analysis/SKILL.md`, `skills/imagegen/SKILL.md`, `skills/refactoring-patterns/SKILL.md`, `skills/review/SKILL.md`, `skills/test-patterns/SKILL.md`, `skills/wf-design/SKILL.md`, `skills/wf-docs/SKILL.md`, `skills/wf-meta/SKILL.md`, `skills/wf-quick/SKILL.md`, `skills/wf/SKILL.md`, `skills/wide-event-observability/SKILL.md` (unchanged — already good).
- **Modified (6 router-metadata.json descriptions):** `skills/review/router-metadata.json`, `skills/wf/router-metadata.json`, `skills/wf-design/router-metadata.json`, `skills/wf-docs/router-metadata.json`, `skills/wf-meta/router-metadata.json`, `skills/wf-quick/router-metadata.json`.
- **Modified:** `plugins/sdlc-workflow/.claude-plugin/plugin.json` (9.17.0 → 9.17.1), `.claude-plugin/marketplace.json` (sdlc-workflow 9.17.0 → 9.17.1; marketplace 1.52.2 → 1.52.3).

---

## [9.17.0] - 2026-05-17

### Changed — model tiering extended across `/wf`, `/wf-meta`, and `/wf-quick`

v9.16.0 added the `models` block to `/review`. v9.17.0 propagates the same pattern to every other fan-out dispatch site in the plugin, closing the gap where ~20+ sites were silently inheriting the parent session's model (Opus on Opus sessions).

**Tier-2 → Tier-1 (explicit `model: sonnet` at each fix-loop dispatch):**

- **`skills/wf/reference/review.md` Step 3 (fan-out)** — was prose-only "spawn a sonnet sub-agent"; now requires explicit `model: sonnet` on every `Task` call with enforcement language. The fan-out reviewers run one rubric each — Sonnet is the right tier; synthesis (Step 4) inherits parent.
- **`skills/wf/reference/review.md` Step 4c (fix-loop)** — same upgrade: explicit `model: sonnet`, REQUIRED.
- **`skills/wf/reference/verify.md` Step 7.6 (fix-loop)** — same upgrade.
- **`skills/wf/reference/implement.md` reviews mode fix-loop** — same upgrade.

The "Do not omit; sub-agents must not silently inherit the parent's model" enforcement language is identical across all four sites so future prose simplifications can't drift back to inheritance.

**Tier-3 → Tier-1 (new `models` blocks in `wf-meta` and `wf-quick` router-metadata, wired at every dispatch site):**

- **`skills/wf-meta/router-metadata.json` adds `models: { default: "haiku", overrides: {} }`**. `how` is the only sub-command that fans out; synthesizers within `how` (Mode B synth, Mode C synth, Mode D, Mode E) use an explicit `model: omit` override in the SKILL prose because synthesis genuinely benefits from the parent reasoner.
- **`skills/wf-quick/router-metadata.json` adds `models` block with `default: "haiku"`** and three `overrides`: `investigate`, `rca`, `hotfix` → `sonnet`. The overrides reflect the judgment density of each sub-command: investigate trades off across design space, rca traces causal chains under uncertainty, hotfix reasons about root cause and blast radius under time pressure. All three underserve on Haiku.
- **SKILL prose updated at every dispatch site to read from the block:** `wf-meta/reference/how.md` (×7 spawn sites, four `haiku` + three `parent-inherit`), `wf-quick/reference/simplify.md`, `discover.md`, `investigate.md`, `hotfix.md`, `quick.md`, `rca.md`, `refactor.md`, `update-deps.md`, `ideate.md`.

**Tooling:**

- **`scripts/migrate-router.mjs` now preserves the `models` block across regenerations.** Was a real bug — only `aggregates` was preserved, so the v9.16 `/review` models block would have been destroyed the next time anyone regenerated manifests. Fixed by treating `models` as policy data alongside `aggregates`.
- **`scripts/migrate-router.mjs` now skips reference files without YAML frontmatter** (e.g., `skills/wf/reference/runtime-adapters.md` — a shared reference table, not a sub-command) rather than crashing. Surfaces a `skip:` warning instead of throwing.
- **`scripts/verify-router-migration.mjs` Check 4 (added in v9.16) now validates all four routers** — `models` is optional-when-absent, so this required zero changes to the verifier.

### Decisions (recorded)

1. **`wf-meta` `models.overrides` is empty.** Only `how` fans out, and the synthesizer exceptions inside `how` are handled in SKILL prose (explicit "omit `model:`"), not as router-metadata overrides. Reason: a `how: parent` override at the router level would be misleading — it would imply the *whole* `how` sub-command keeps parent, but only the synthesis steps do.
2. **`/wf-meta how` Mode C is the largest single win.** 6-8 research agents per question moving from parent (Opus on Opus sessions) to Haiku is the biggest cost delta in the plugin. The synthesizer still uses parent so output quality is unchanged.
3. **`/wf-quick investigate`, `rca`, `hotfix` are the only Sonnet overrides.** Tradeoff analysis, root-cause investigation, and incident response are causal-reasoning tasks that materially underserve on Haiku. Every other `/wf-quick` sub-command (`simplify`, `discover`, `quick`, `refactor`, `update-deps`, `ideate`) does structured exploration with bounded output — exactly the Haiku 4.5 profile.
4. **`wf` skill not modeled in this PR.** Has many dispatch sites (`verify` functional 1-5, `plan` Explore 1-3, `shape` Explore 1-2, `implement` Explore 1-2, `ship` freshness 1-3, `retro` Analysis 1-3, `experiment`, `benchmark`, `instrument`). Modeling these requires deciding per-sub-command tiers across nine dimensions plus per-agent role distinctions — larger blast radius than the scope of this PR. Left as follow-up.

### Files

- **Modified:**
  - `plugins/sdlc-workflow/skills/wf/reference/review.md` (Step 3 fan-out + Step 4c fix-loop dispatches require explicit `model: sonnet`).
  - `plugins/sdlc-workflow/skills/wf/reference/verify.md` (Step 7.6 fix-loop requires explicit `model: sonnet`).
  - `plugins/sdlc-workflow/skills/wf/reference/implement.md` (reviews-mode fix-loop requires explicit `model: sonnet`).
  - `plugins/sdlc-workflow/skills/wf-meta/router-metadata.json` (added `models` block).
  - `plugins/sdlc-workflow/skills/wf-meta/migration-manifest.json` (regenerated; picks up `init-ship-plan.md` which was previously missing from dimensions).
  - `plugins/sdlc-workflow/skills/wf-meta/reference/how.md` (7 spawn sites updated with `model:` directives).
  - `plugins/sdlc-workflow/skills/wf-quick/router-metadata.json` (added `models` block with three Sonnet overrides).
  - `plugins/sdlc-workflow/skills/wf-quick/migration-manifest.json` (regenerated).
  - `plugins/sdlc-workflow/skills/wf-quick/reference/simplify.md`, `discover.md`, `investigate.md`, `hotfix.md`, `quick.md`, `rca.md`, `refactor.md`, `update-deps.md`, `ideate.md` (dispatch sites updated with `model:` directives).
  - `plugins/sdlc-workflow/skills/wf/migration-manifest.json` (regenerated to match current bodies).
  - `plugins/sdlc-workflow/scripts/migrate-router.mjs` (preserves `models` block across regenerations; tolerates frontmatter-less reference files).
  - `plugins/sdlc-workflow/.claude-plugin/plugin.json` (9.16.0 → 9.17.0).

---

## [9.16.0] - 2026-05-17

### Changed — `/review sweep` reviewers run on Haiku by default, Sonnet for judgment-heavy dimensions

Previously every per-dimension reviewer dispatched by `/review sweep <aggregate>` inherited the parent session's model. On Opus-class sessions this meant `/review sweep all` paid Opus prices 31 times for what are fundamentally rubric-bound, single-input/structured-output tasks. The fan-out is now explicitly tiered.

- **New `models` block in `skills/review/router-metadata.json`.** `default: "haiku"` for the rubric-bound dimensions; `overrides` map `architecture`, `refactor-safety`, and `security` to `sonnet` because those three call for subjective tradeoff judgment, abstraction critique, or threat modeling that Haiku underserves. Synthesis (Step 5 — dedupe, severity mapping, interactive triage) keeps the parent model.
- **`skills/review/SKILL.md` Step 1b.2 now requires the `model` parameter on every dispatched `Task`.** The SKILL reads `models.overrides[D] ?? models.default` and passes the resolved value. The rule is explicit ("Do not omit this; reviewers must not silently inherit the parent's model") to prevent silent regression on future prompt edits.
- **New Check 4 in `scripts/verify-router-migration.mjs` enforces the invariant statically.** Validates `models.default` is in `{haiku, sonnet, opus}`, every `overrides` key is a real dimension, every override value is in the allowed set, and every dimension resolves to a valid model. The check is optional-when-absent so other routers (`wf-design`, `wf-quick`, etc.) that don't fan out aren't forced into the schema.

### Decisions (recorded)

1. **Sonnet, not Opus, on the three judgment-heavy overrides.** The per-dimension reviewer still applies a single rubric; the Opus-class cross-finding reasoning lives in synthesis, which inherits parent. Sonnet 4.6 gives the abstraction-critique quality Haiku underserves without overpaying for cross-dimension reasoning that happens later.
2. **Single-dimension `/review <dim>` is unchanged — no model override.** It's one reviewer at parent quality; the cost-savings argument that justifies the Haiku fan-out doesn't apply, and the quality argument does.
3. **Data-driven (router-metadata.json) over inline pin.** Matches the v9.x runtime-truth pattern: config is the source of truth, SKILL prompt is the interpreter. The static verifier makes the invariant testable.

### Files

- **Modified:** `plugins/sdlc-workflow/skills/review/router-metadata.json` (added `models` block), `plugins/sdlc-workflow/skills/review/SKILL.md` (Step 1b.2 — `model` parameter required, resolution rule, model-tiering rationale), `plugins/sdlc-workflow/scripts/verify-router-migration.mjs` (Check 4 — model resolution), `plugins/sdlc-workflow/.claude-plugin/plugin.json` (9.15.0 → 9.16.0).

---

## [9.15.0] - 2026-05-16

### Changed — verify and review own their triage→fix loop

Eliminates the "step backwards" pattern where verify failures and review blockers required users to re-invoke `/wf implement` (or `/wf implement <slug> [<slice>] reviews`), then come forward through verify and review again. Each stage is now responsible for producing either a passing artifact or a substantively-blocked one — without bouncing the user back to stage 5 for routine fixes.

- **`/wf verify` gains a single-round, user-gated fix loop (new Step 7.6).** After all checks run and the user-observable AC gate (Step 7.5) partitions issues, verify presents every failing check and every unmet AC via `AskUserQuestion` with three options per issue: `Fix` (spawn a sub-agent to apply the minimal patch in this run), `Skip` (record but do not fix), `Escalate` (route to manual implement). For each `Fix` decision verify dispatches one sonnet sub-agent sequentially, then re-runs **only** the affected checks once. **ONE round only.** A second round requires the user to re-invoke `/wf verify`; the cap is enforced by contract so each invocation produces a clean audit point. Verify-owned fixes commit atomically as `fix(<slug>): verify-time fixes for <slice-slug>` when `branch-strategy` is `dedicated` or `shared`.
- **`/wf review` Step 4b's `Fix` decision now executes immediately, not later.** The triage UI (BLOCKER/HIGH individually + MED batched) is unchanged in shape, but its description is updated: `Fix` now means "spawn a sub-agent to apply the minimal patch in this run" rather than "address in next implement pass". New Step 4c is the fix dispatch — one sequential sub-agent per `Fix` finding using the same prompt shape as `/wf implement reviews` (kept identical so behavior matches across both paths). After all fix sub-agents return, review writes a consolidated artifact with `## Fix Status` and commits as `fix(<slug>): review-time fixes for <slice-slug>` (per-slice) or `fix(<slug>): review-time fixes` (slug-wide). Again: ONE round only.
- **Always `AskUserQuestion` — never silent auto-fixes.** Both stages require explicit per-issue triage before any sub-agent spawns. The cost is one more prompt per run; the gain is a clean audit trail of *which* fixes the user authorized, not just "verify patched things".
- **Adaptive routing rewrites for both stages.** The old default Option B "Fix and re-implement → `/wf implement <slug> <slice>`" is removed. New routing:
  - **`convergence: not-needed | converged`** → recommend the forward stage (review after verify; handoff after review).
  - **`convergence: escalated`** → recommend re-invoking the same stage for a second fix round (the user re-invokes; the agent does not auto-loop), with manual implement as a clearly-labeled escape hatch only.
- **Frontmatter additions to both `06-verify-<slice>.md` and `07-review-<slice>.md` (and `07-review.md`):**
  - `fix-rounds-run: <0 | 1>`
  - `convergence: <not-needed | converged | escalated>`
  - `metric-issues-found-initial` / `metric-issues-found-final` (snapshots pre- and post-loop)
  - `verify-owned-fix-commit` / `review-owned-fix-commit` (commit SHA or `null`)
  - Review-only: `metric-fix-decisions`, `metric-fix-patched`.
  - For review: `metric-findings-blocker` is now the **post-fix** count, so `/wf handoff`'s existing blocker gate (`handoff.md:48`, `handoff.md:52`) reads correctly without any handoff-side changes — patched findings are no longer counted as blockers.
- **Artifact body additions:**
  - `06-verify-<slice>.md` gains a `## Verify-Owned Fixes` section when `fix-rounds-run > 0` listing every issue with its triage decision, sub-agent outcome, and re-check result.
  - `07-review-<slice>.md` (and `07-review.md`) gains a `## Fix Status` section when `fix-rounds-run > 0`, separate from `## Triage Decisions` so the historical record (what was triaged) and the execution record (what was patched) are both visible.
- **`/wf implement <slug> [<slice>] reviews` preserved as an escape hatch.** The mode is unchanged in `implement.md:198-279`. Adaptive routing labels it as the "escalate to manual implement" option for `convergence: escalated` runs where the user prefers stage 5's sequential per-finding UI to review's batched fix dispatch.
- **Chat return contract for both stages now reports `convergence` and a one-line "what the loop did" summary** when the loop ran, so the user sees the verdict at a glance without opening the artifact.

### Decisions (recorded)

1. **One round per invocation, user re-invokes for a second.** Chosen over an unlimited loop (which would have no natural pause) and over "two rounds" (which would obscure the audit trail). Each invocation produces a clean point-in-time artifact.
2. **Always `AskUserQuestion`, never silent auto-fixes.** Including for mechanically-fixable verify failures (lint, format). The cost of the extra prompt is small; the gain is that every fix that lands has a triage decision attached.

### Files

- **Modified:** `plugins/sdlc-workflow/skills/wf/reference/verify.md` (CRITICAL discipline, Step 7.6 fix-loop section, frontmatter additions, adaptive routing, chat return contract, `Next` row, body template), `plugins/sdlc-workflow/skills/wf/reference/review.md` (CRITICAL discipline, Step 4b `Fix` semantics, new Step 4c fix-loop dispatch, frontmatter additions, adaptive routing, chat return contract, `Next` row, body template, Task Tracking), `plugins/sdlc-workflow/skills/wf/SKILL.md` (dispatcher-table descriptions for `verify` and `review`).

## [9.14.1] - 2026-05-16

### Changed

- **Docs site naming consistency.** Reverted newly-added `/wf-quick quick` references in `docs/site/` and `README.md` to `/wf-quick fix` to match the rest of the documentation. The implementation dispatcher key remains `quick` (in `skills/wf-quick/SKILL.md`, reference files, scripts, plans, and CHANGELOG history) — this is a docs-only consistency pass, not a sub-command rename. Affects: `docs/site/_build_pages.py` and the regenerated HTML pages; `README.md` rows for `/wf-quick investigate` routing.

## [9.14.0] - 2026-05-16

### Added — runtime-truth verification

Three coordinated changes that close the "verified but actually broken" gap. The leak: a slug could show "N of N slices verified" while the running artifact was visibly broken, because every slice passed its code-correctness checks (lint, types, tests, build) while its runtime-truth checks were silently optional. This version makes runtime truth a first-class concept with a forward gate, a backward re-entry path, and a shared adapter registry.

- **`/wf verify` gains a user-observable AC gate (Step 7.5, MANDATORY).** Verify now partitions each slice's acceptance criteria into `code-only` vs `user-observable` using a hybrid rule: an explicit `observable: true | false` annotation on the AC entry wins; otherwise a wording heuristic checks for visible-surface / user-action / observable-post-condition signals. For every user-observable AC, the gate requires a matching entry in the interactive-verification results from sub-agent 3. If any user-observable AC has no matching runtime evidence AND no deferral annotation, verify writes the new `result: blocked-runtime-evidence-missing` (NOT `pass`). This variant distinguishes *procedural* failure (no evidence produced) from *substantive* failure (`result: fail` — evidence shows the AC is not met), and the two route differently downstream.
- **`06-verify-<slice>.md` frontmatter additions:** new `result` variant `blocked-runtime-evidence-missing`; new fields `interactive-verification: required | deferred | not-applicable`, `interactive-verification-defer-reason`, `metric-acceptance-user-observable`, `metric-acceptance-code-only`, `adapters-used`, `bootstrap-failures`. New AC `kind` column in `## Acceptance Criteria Status` (`code-only` | `user-observable`) so a reviewer can see at a glance which criteria the gate evaluated.
- **Deferral escape hatch (`interactive-verification: deferred`).** When an AC is user-observable but genuinely cannot be probed in the current environment (no emulator, no API key, no device), the slice author annotates the verify file with `interactive-verification: deferred` and a `defer-reason`. Verify writes `result: partial` (not `pass`) and appends an entry to `00-index.md.runtime-evidence-deferrals[]` with `slice`, `reason`, `deferred-at`, and `cleared-by: null`. Verify, review, and handoff surface deferrals as soft warnings and proceed. `/wf ship` HARD-BLOCKS (new Step 6.5 in ship.md) while any deferral has `cleared-by: null`; clearing requires either a `/wf-quick probe` run that captures matching evidence or a re-run of verify in a capable environment.
- **New `/wf-quick probe <slug> [target]` — slug-mode only.** Runtime-truth verification on an already-progressed slug. Drives the running artifact, captures observable output (screenshots, stdout, response bodies, log lines), reads it, compares against AC text, and writes findings as a compressed slice (`slice-type: probe`, `compressed: true`, `origin: wf-quick/probe`). Refuses to run without an existing slug (new Step 4 in `wf-quick/SKILL.md`).
  - **Argument grammar:** `probe <slug>` (slug-wide sweep over all AC), `probe <slug> <target>` (focused), `probe <slug> --from <path>` (multi-target file), `probe <slug> --strict <target>` (filter mode), `probe <slug> --adapter <key>` (narrow to one adapter).
  - **Four-layer target resolution** — all four layers run for every non-empty target; their results compose into `target-resolution` frontmatter: (1) fuzzy-match against AC text across every slice in the slug, (2) match against slice slugs/titles, (3) extract surface hints (routes, screens, commands, endpoints), (4) treat as ad-hoc criterion if layers 1–3 produced nothing. A reader sees exactly how the target was interpreted.
  - **Focus vs filter (`--strict`)** — default focus reports findings against the target AND surfaces incidental defects observed during navigation. Opt-in filter mode uses **strict-but-archive** semantics: the main `## Findings` list contains only target-tied entries; incidentals are recorded to `probe-evidence/<descriptor>/incidental.md` with `incidental-observed-count: N` in frontmatter. User opted out of being told but the data is preserved for later review.
  - **Branch posture on mismatch** — when the working tree is on a branch that differs from the slug's `branch`, probe calls AskUserQuestion with three options: switch to slug's branch, run on current branch and record `probed-on-branch: <current>` in frontmatter, or abort. Probe is the only `/wf-quick` command that intentionally breaks the one-line ergonomic here; the explicit confirmation protects against clobbering uncommitted work, which is more likely on probe than on verify because probe runs cold.
  - **Two-phase bootstrap** — Phase 1 actively attempts the adapter's bootstrap steps (start dev server, boot emulator, build + install) with documented resolution attempts. Phase 2 (graceful fail): if any step fails after resolution, probe writes a compressed slice with `status: awaiting-environment` and a full `bootstrap-failure: { step, exit-code, output-tail, remediation }` block. The attempt is recorded; re-running probe after the user fixes the environment picks up where it left off. Multi-adapter partial failures are recorded under `partial-bootstrap-failures` and the run proceeds with the adapters that did boot.
  - **Multi-adapter — run-all by default.** Probe matches every adapter whose detection signal hits and runs them all in parallel; `adapters-used: [<key>, ...]` (plural) records what was driven. `--adapter <key>` narrows to a single matched adapter and sets `adapter-narrowed-by-user: true`.
  - **Deferral clearing.** If `runtime-evidence-deferrals` in `00-index.md` contains entries whose `slice` appears in `target-resolution.matched-slices`, probe checks whether the captured evidence satisfies the deferred AC. If yes, `cleared-by: probe-<descriptor>` is written to the index; the deferral is now cleared and ship's hard block lifts for that entry.
  - **Recommended next** — `findings-count: 0` → `/wf-meta status <slug>`; small fix → `/wf-quick quick <slug> probe-<descriptor>`; non-trivial → `/wf plan <slug> probe-<descriptor>`; `status: awaiting-environment` → re-run after applying remediation.
- **New shared runtime-adapter registry: `skills/wf/reference/runtime-adapters.md`.** Single source of truth for per-platform driving recipes. Seven adapters (web, android, ios, cli, desktop, service, notebook), each declaring Detection signals, Bootstrap (with documented resolution attempts), Drive, Observe, Tear down, Evidence layout, and Remediation hints. Verify's interactive sub-agent 3 and probe both read this file; adding a new platform is a single-section change with no edits to verify or probe. Adapters are *recipes*, not code — markdown sections the agent reads and executes.
- **`/wf-meta status` dashboard surfaces deferrals and findings.** New `Runtime` column on all three dashboard tables (Active / Blocked / Completed) with `runtime-evidence-status` values: `clean` / `deferrals: <N>` / `probe-findings: <N>` (combinable with `+`). Computed at status-render time from each workflow's `00-index.md.runtime-evidence-deferrals[]` and `compressed-slices[]` filtered for `slice-type: probe` with non-zero findings. The column is orthogonal to lifecycle status — a `Completed` workflow can still carry `deferrals: N` if it shipped via the legacy path.

### Schema additions

- `06-verify-<slice>.md` frontmatter: `result` variant `blocked-runtime-evidence-missing`, `interactive-verification`, `interactive-verification-defer-reason`, `metric-acceptance-user-observable`, `metric-acceptance-code-only`, `adapters-used`, `bootstrap-failures`. AC body `kind` column.
- `00-index.md` frontmatter: `runtime-evidence-deferrals[]` — list of `{slice, reason, deferred-at, cleared-by}` entries.
- `03-slice-probe-<descriptor>.md` (new file type): `slice-type: probe`, `compressed: true`, `origin: wf-quick/probe`, plus probe-specific fields — `probe-target`, `target-resolution`, `scope-mode`, `incidental-observed-count`, `from-file`, `adapters-used`, `adapter-narrowed-by-user`, `matched-adapters`, `partial-bootstrap-failures`, `probed-on-branch`, `bootstrap-failure`, `findings-count`, `findings-severity`.

### Non-goals (deliberate)

- Does NOT introduce a new top-level command. Probe lives inside the `/wf-quick` family.
- Does NOT platform-specialize the workflow. Every platform-specific recipe lives in `runtime-adapters.md`; verify and probe stay platform-agnostic.
- Does NOT replace `rca`. `rca` is static diagnosis of a reported symptom; `probe` is runtime detection. The wf-quick family now spans both axes (static/runtime × reported/unreported).
- Does NOT modify the slice-level pipeline. Slices still go intake → shape → slice → plan → implement → verify → review → handoff → ship → retro. Probe writes a compressed slice into an existing slug; it does not insert a new stage.
- Does NOT auto-fix. Probe reports findings; fixes go through the recommended downstream command, identically to how `rca` already routes.

### Files

- **New:** `plugins/sdlc-workflow/RUNTIME-PROBE-PLAN.md` (design plan with all six recorded decisions), `plugins/sdlc-workflow/skills/wf/reference/runtime-adapters.md`, `plugins/sdlc-workflow/skills/wf-quick/reference/probe.md`.
- **Modified:** `plugins/sdlc-workflow/skills/wf/reference/verify.md` (Step 7.5 gate, sub-agent 3 delegates to registry, schema additions, new Options E + F in adaptive routing), `plugins/sdlc-workflow/skills/wf/reference/ship.md` (Step 6.5 hard block), `plugins/sdlc-workflow/skills/wf-quick/SKILL.md` (probe registration, slug-mode-only exception, table entry, slice-type enum), `plugins/sdlc-workflow/skills/wf-quick/router-metadata.json` (probe + simplify added to dimensions; total 10), `plugins/sdlc-workflow/skills/wf-meta/reference/status.md` (Runtime column).

## [9.13.0] - 2026-05-16

### Changed (semantic pivot — BREAKING for callers that relied on old output shape)

- **`/wf-quick discover` repurposed from product-strategy gate to engineering hypothesis-test.** The old flow took a problem statement, ran competitor/user/market sub-agents over web search, and produced a `build` / `do-not-build` / `needs-further-research` recommendation. The new flow takes a **code-level hypothesis** ("the rate-limiter is implemented as a token bucket in `middleware/`", "auth flow validates JWTs before checking session state", "module M's concurrency is handled via mutexes not channels") and adjudicates it against the codebase:
  1. **Sub-agent FOR** searches for code that supports the hypothesis, with `file:line` citations.
  2. **Sub-agent AGAINST** actively tries to falsify it — looks for contradicting code, drift signals from `git log`, configuration that changes behavior.
  3. **Sub-agent COUNTER-HYPOTHESES** proposes 1–3 alternative explanations that fit the same observable behavior, ranked by plausibility.
  4. **Synthesis** produces a convergent verdict: `holds` / `partial` / `fails` / `inconclusive`, with confidence and cited evidence.
  5. **Routing** depends on verdict — `holds` requires no follow-up (proceed however you intended); `fails` may route to `/wf-quick rca <symptom>` (if the hypothesis was an explanation for bad behavior) or `/wf-docs how <topic>` (if it was a guess about how a feature works); `inconclusive` lists what runtime signal would resolve it.
- **`/wf-quick investigate` repurposed from investment-ranking gate to engineering solution-options sketcher.** The old flow surveyed a codebase domain (e.g., "checkout flow") and produced a ranked list of opportunities by ROI plus a synthesized `02-shape.md` for the top candidate. The new flow takes a **code-level problem** ("checkout p99 latency is 2s", "auth flow is brittle under concurrent writes", "we need to support multi-tenant data") and produces 2–3 genuinely distinct engineering approaches:
  1. **Sub-agent ARCHITECTURE CARTOGRAPHER** maps the relevant area — entry points, call graph, data touched, integration boundaries, architectural constraints, recent churn.
  2. **Sub-agent OPTION GENERATOR** proposes 2–3 options that differ in *mechanism* (not just surface choices); also records options considered and rejected so the reader knows what wasn't included.
  3. **Sub-agent TRADEOFF CHARACTERIZER** scores each option on effort, blast radius, reversibility, top risks (specific failure modes, not generic warnings), and operational fit.
  4. **Synthesis** writes a side-by-side comparison table; no winner is picked. The user picks.
  5. **Routing** depends on the picked option — `/wf-quick quick <option>` for small (≤3 files, no new dep, no schema change), `/wf intake <option>` for medium+. No `02-shape.md` is synthesized — the downstream command does shape on the chosen option.
- **`skills/wf-quick/SKILL.md`** — top-level `description` frontmatter and dispatcher table rows for `discover` and `investigate` reworded to describe the new semantics.
- **`.codex-generated/skills/wf-quick/SKILL.md` and `.codex-generated/skills/wf-quick/agents/openai.yaml`** — mirror descriptions updated.

### Preserved (no migration needed)

- **Dispatcher keys unchanged:** `/wf-quick discover` and `/wf-quick investigate` still route to the same reference files. Positional slug detection, slug-mode contract, and the rest of the wf-quick plumbing are untouched.
- **Slice-type tags unchanged:** compressed slices still use `slice-type: discover` and `slice-type: investigate`. Existing workflows with compressed slices of these types remain valid; the semantics of what those slices contain shifts, but the tag still identifies which sub-command produced them.
- **Artifact filenames unchanged:** standalone runs still produce `01-discover.md` / `01-investigate.md`; slug-mode runs still produce `03-slice-discover-<descriptor>.md` / `03-slice-investigate-<descriptor>.md`.
- **Frontmatter `workflow-type` unchanged:** still `discover` and `investigate`. Resume-mode in Step 0 still keys off the same value.

### Rationale

The two old commands sat awkwardly in a toolkit that is otherwise engineering-focused. `discover` answered "should we build this?" using web research; `investigate` ranked investments by ROI. Both required market or strategy context to be useful, and an engineer dropping into the codebase to test a theory or sketch approaches had no command that fit — `rca` requires a symptom, `ideate` ranks open-ended candidates rather than testing or sketching, `/wf-docs how` explains code but doesn't adjudicate or compare options, and `/wf shape` requires a workflow with an `01-intake.md` already written.

The two new shapes fill genuine gaps:

- **Hypothesis-test (`discover`)** is the read-only adjudicator that's missing — answers "is my theory about how this code works correct?" with cited evidence and explicit counter-evidence. Different from `/wf-docs how` (which explains, doesn't adjudicate) and from `rca` (which starts from a symptom, not a theory).
- **Solution-options sketcher (`investigate`)** is the pre-commitment thinking aid that's missing — answers "what are 2–3 ways I could solve this?" with grounded tradeoffs, no winner. Different from `/wf shape` (which commits to one design and requires `01-intake.md`).

The convergent/divergent output split (verdict vs. option set) is preserved from the old commands — just relocated onto engineering inputs.

### Migration

Existing artifacts on disk (`01-discover.md`, `01-investigate.md` with old structure) are not auto-migrated; their frontmatter remains valid but their body sections will not match what new runs produce. If you have an in-flight workflow of either type, finish it under the old structure (the artifact is already written) and only fresh runs adopt the new shape. The `INVESTIGATIVE-COMMANDS-PLAN.md` historical doc retains the old design as context — not rewritten.

## [9.12.0] - 2026-05-16

### Changed

- **`/wf-meta init-ship-plan` rewritten from template-instantiation to discovery → hypothesis → confirm.** The old flow asked the user to pick one of six templates up front, then asked enumerated questions whose options came from the template. The new flow does three loops:
  1. **Step 1 — Discovery pass.** Reads `.github/workflows/*.yml` *contents* (not just filenames) and parallel CI definitions (`.gitlab-ci.yml`, `.circleci/config.yml`, etc.); infra-as-code (`Dockerfile*`, `docker-compose*`, `k8s/`, `helm/`, `charts/`, `kustomize/`, `terraform/`, `pulumi/`, `cdk.json`, `serverless.yml`, `sst.config.*`, `sam.yaml`, `fly.toml`, `render.yaml`, `app.yaml`, `vercel.json`, `netlify.toml`, `railway.json`); package manifests + release tooling (`package.json` scripts and publishConfig, `pyproject.toml`, `build.gradle*`, `gradle.properties`, `Cargo.toml`, `*.csproj`, `Chart.yaml`, `mix.exs`, `composer.json`, `.releaserc*`, `release-please-config.json`, `.changeset/`, `goreleaser.yml`, `cliff.toml`, `commitlint.config.*`, `CHANGELOG.md`); runbook material (`docs/runbooks/*`, `RUNBOOK*.md`, `incidents/`, `postmortems/`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/incident*.md`); and release history (`git tag`, `git log --tags`, `gh release list --limit 5`). Builds a discovery report with per-field `confidence`, `evidence`, and `alternatives`, then surfaces it to the user as a skimmable bullet summary for free-form correction. **No AskUserQuestion yet.**
  2. **Step 2 — Hypothesis pass.** Each required-core block (A–G) is presented as a hypothesis derived from discovery: inferred value + evidence + 2–3 ranked alternatives + `Other (describe)` always present. Where `--from-template` was set and the template's seed differs from the inferred value, both are surfaced side-by-side ("Discovery suggests X; the `<template-hint>` template usually uses Y").
  3. **Step 3 — Additional contracts (open schema).** Multi-select prompt seeded by discovery, with options `data-migration` / `feature-flag-rollout` / `infrastructure-as-code` / `mobile-app-store` / `compliance-gate` / `data-pipeline` / `schema-registry` / `Other (describe)`. Each picked one becomes an entry in `additional-contracts[]` with `{ id, purpose, fields, enforced-by }`.
  4. **Step 4 (new) — Exemplar pass.** Templates are now reference reading material the agent can pull whole or per-field on user request, not control-flow branches.
- **`--from-template <kind>` semantics demoted** from a control-flow branch (old: "pick template → fill its prescribed blanks") to a hypothesis seed (new: "discovery still runs; the named template biases the proposed values where they diverge from discovery"). All six template kinds remain valid hints: `kotlin-maven-central`, `npm-public`, `pypi`, `container-image`, `server-deploy`, `library-internal`. The arg-hint is unchanged so existing muscle memory keeps working.
- **`/wf-meta amend ship-plan` (`skills/wf-meta/reference/amend.md` Step S2)** updated for the new init structure: the Block→step map collapses from 1-to-many (old: Block A → init-ship-plan steps 1–2, Block B → steps 3–5, …) to 1-to-1 (new: Block A → Step 2 Block A, Block B → Step 2 Block B, … Block G → Step 2 Block G). Additional-contract amendments edit a single entry in `additional-contracts[]` by `id`, routed through a new "Other" option in the S1 block-picker. Amend explicitly **skips Step 1 (Discovery pass)** — the existing plan is ground truth; discovery is only for fresh authoring. The S5 chat return adds `additional-contract:<id>` as a valid `block-amended` value.
- **`skills/wf-meta/SKILL.md` dispatcher table line for `init-ship-plan`** reframed to describe the discovery-led flow and the template-as-hint semantics.
- **Docs site** updated:
  - `docs/site/reference/ship-plan-schema.html` — split intro mentions the required-core vs. extensions schema. New sections document `additional-contracts[]` (with a concrete example) and `template-hint`.
  - `docs/site/how-to/author-ship-plan.html` — old "Step 1 — Pick a template" structure replaced with the discovery-led structure (review discovery report → confirm Blocks A–G → pick additional-contracts → confirm + write → commit). Pre-conditions bumped to v9.12.0.

### Added

- **`additional-contracts[]` open-schema extension** in `.ai/ship-plan.md`. Typed list, each entry `{ id: <short-id>, purpose: <one short sentence>, fields: { <key>: <value> }, enforced-by: "<command, hook, or human role>" }`. `/wf ship` ignores this list by default — consumers opt in by `id`. Use cases: per-project policies that don't fit the standard Blocks A–G (DBA review on schema migrations, feature-flag cleanup cadence, terraform-state apply policy, app-store review windows, SOC2 evidence collection, dbt orchestration cadence, schema-registry compatibility rules).
- **`template-hint` field** in `.ai/ship-plan.md` frontmatter. Records which `--from-template <kind>` value (if any) biased the authoring conversation. Informational only — no downstream code reads it. Useful for retro analysis ("did the template eventually match this project's plan?") and for telling later amend conversations which seed values to compare against.
- **`changesets` and `release-please` as first-class `version-bump-rule` values** in Block B, alongside the existing `git-cliff`, `conventional-commits`, `manual`, `fixed`. The new init pre-fills `version-bump-cmd` from the tool's conventional command (`npx changeset version`, `npx release-please release-pr`, etc.).
- **`blue-green` as a first-class `rollout-strategy` value** in Block E, alongside existing values.

### Rationale

The previous `init-ship-plan` was structured around six templates that each baked in a specific tech stack (Maven Central + Gradle + GPG; npm public registry; PyPI; container registry; Kubernetes deploy; internal library). The flow assumed the user's first decision was *"which of these six am I?"*, then filled prescribed blanks from there. Two problems with that shape:

1. **Schema coupling.** Blocks A–G and their YAML fields were the only legal shape. A project with a Liquibase migration policy, a LaunchDarkly cleanup cadence, or a terraform-state apply policy had no place to capture that — it would either be crammed into an existing block awkwardly, or dropped. The new `additional-contracts[]` extension lets projects codify these without forcing every consumer to know about them.
2. **Control-flow coupling.** Step 0 forked on `--from-template <kind>` and STOPped on an unknown kind. Steps 1–11 then used `multiSelect: false` enums with options pulled from the chosen template, so the UX was "guess which preset fits you" rather than "let's figure out how this repo actually ships". The new discovery-then-hypothesis flow inverts the dynamic: the agent does the reading, surfaces a hypothesis grounded in observable evidence, and the user reviews. Templates remain useful as exemplar text and as seed values for fields where discovery is ambiguous — they just no longer drive the conversation.

The required-core fields (every field `/wf ship` Step 0 reads) are preserved in fixed positions, so `/wf ship` does not need to change. Authoring is more thorough; consumption is unchanged.

### Migration

**No action required for existing plans.** `.ai/ship-plan.md` files authored under v9.11.0 and earlier are read unchanged by `/wf ship` — every required-core field name is preserved. The new `template-hint` and `additional-contracts[]` fields are optional; absence is equivalent to `template-hint: none` and `additional-contracts: []`.

For users authoring a *new* plan: the flow now takes a discovery pass before any questions. Expect to see a bullet summary of what the agent found in the repo before being asked anything. Correct misreads in plain English ("ignore the helm dir, it's dead code"). The total time-to-plan is similar to v9.11.0 (~15–30 min the first time), but the result is more accurate because the agent is grounding each block in observable evidence rather than asking you to map your project onto a preset.

For users amending an existing plan: the block-picker now offers an "Other" option that routes to `E`, `F`, `G`, or any `additional-contracts[].id`. Amend skips discovery — the existing plan is ground truth.

### Schema & validator impact

**Zero validator change.** `tests/verify_frontmatter.py` and `tests/frontmatter.schema.json` do not validate the ship-plan (they only validate workflow stage artifacts). The two new fields (`template-hint`, `additional-contracts[]`) live in `.ai/ship-plan.md`, which is project-level and outside the validator's scope.

### Notes

- The block letters A–G are preserved deliberately so `/wf-meta amend ship-plan`'s S1 block-picker keeps its short labels. The 1-to-1 Block→step mapping in the new init is a happy simplification of the old 1-to-many mapping that emerged from template-driven step grouping.
- The `additional-contracts[]` entries are intentionally open-schema. There is no validator for `fields:` content — that is by design. The list is a *codification surface* for project-specific policies, not a normalized schema. Consumers that read these by `id` are responsible for validating the shape they need.
- The discovery pass is read-only. It does not execute any of the commands it discovers (no `gradle publish --dry-run`, no `terraform plan`, no `kubectl apply --dry-run`). Side effects only happen in `/wf ship` runs.



### Changed

- **`/wf-meta status` (no-arg, Dashboard Mode)** now enumerates workflows from `.ai/workflows/INDEX.md` when present. Per-workflow `00-index.md` reads still happen — INDEX.md only carries 5 of the 14 fields the dashboard renders, so Dashboard Mode shape is unchanged. The behavioral delta is **correctness, not performance**: when a registry row points at a deleted directory, status surfaces a one-line *"Skipped: `<slug>` (registry row present, directory missing — run `/wf-meta sync` to reconcile)"* note instead of erroring on the missing read. When INDEX.md is absent, status falls back to the prior glob behavior and appends a one-line tip suggesting `/wf-meta sync`. (`skills/wf-meta/reference/status.md` Step 0.)
- **`/wf-meta resume` and `/wf-meta next` (no-arg picker)** now source the multi-workflow disambiguation prompt from INDEX.md when present — `slug — status — updated-at` per row, filtered to non-closed. The picker no longer surfaces `current-stage` in the list (INDEX.md doesn't carry it); pass an explicit slug if you need the full per-workflow read first. Fallback to glob when INDEX.md is absent, same tip line as status. (`skills/wf-meta/reference/resume.md` Step 0 item 1; `skills/wf-meta/reference/next.md` Step 0 items 1-2.)
- **`/wf intake` gained registry collision detection** at `skills/wf/reference/intake.md` Step 0 sub-step 2 (renumbering the prior disk check to sub-step 3). After the slug is derived, intake greps INDEX.md and routes via `AskUserQuestion`: (a) row exists + status ≠ `closed` → 4-option prompt (resume / amend / pick new slug / cancel); (b) row exists + status = `closed` → 3-option prompt (pick new slug / reopen via resume / cancel) — slug reuse against a closed workflow is **disallowed** to preserve the slug-stability invariant; (c) no row → continue. INDEX.md missing → skip the check entirely (disk-level collision in sub-step 3 still gates), append the same `/wf-meta sync` tip.

### Added

- **Centralized fuzzy-suggest in `skills/wf/SKILL.md` Step 0.5** for unknown slug args. Runs after sub-command resolution, before reference dispatch. Applies to the 13 sub-commands that consume an existing slug (everything except `intake`; also excludes `profile` because its first positional arg is `<area>`, not a slug). On a slug miss against INDEX.md, runs a Levenshtein-1 + substring match against every indexed slug (closed rows included — a real-but-closed slug is still a useful suggestion). On a best match, STOP with *"Unknown slug `<typo>`. Did you mean `<best-match>`<` (closed)` if applicable>? Retry: `/wf <sub-command> <best-match> <remaining args>` (or run `/wf-meta status` to list all workflows.)"*. **Purely advisory — never auto-corrects**; the user must re-invoke with the corrected slug. INDEX.md missing → Step 0.5 is skipped; the reference's per-stage slug resolution still runs.

### Rationale

v9.10.0 introduced INDEX.md but wired only `/wf-quick` to read it. The registry's value compounds with every reader: the same one-file lookup that powers positional slug detection on `/wf-quick` also collapses the "which workflows exist?" question for status/resume/next, gives intake a cheap pre-write collision check, and provides the candidate set for typo-suggestion across the lifecycle dispatcher. None of these reads were possible before INDEX.md existed; together they retire three rough edges (silent enumeration over deleted dirs, accidental duplicate workflows, opaque "workflow not found" errors on typos) for the cost of one new dispatcher step and three reference edits. The fallback paths preserve v9.10.0's invariant that the plugin works on a repo that has never run `/wf-meta sync`.

### Migration

No action required. Existing workflows are unaffected. Running `/wf-meta sync` is still the recommended one-time bootstrap step on existing repos — without it, the four new read paths fall back to the v9.10.0 behavior (glob + no collision check + no fuzzy-suggest) and append a one-line tip.

For users who had typo'd-slug muscle memory: `/wf plan paymnt-retry` will now STOP with a suggestion instead of falling through to the reference's "no workflow found" error. Same blocking behavior, different surface — read the suggestion and re-invoke.

For users with closed workflows whose slugs they wanted to reuse for a new intake: this is now blocked. Use `/wf-meta resume <slug>` to reopen the closed workflow (its artifacts stay intact) or pick a new slug for the new intake. The slug-stability invariant — every artifact in a workflow shares a slug that never changes — was always documented as load-bearing; this change enforces it at the front door rather than relying on convention.

### Schema & validator impact

**Zero schema migration.** INDEX.md is unchanged from v9.10.0 — same tab-separated `slug<TAB>status<TAB>workflow-type<TAB>branch<TAB>updated-at` format. New reads add no fields to the registry. The frontmatter JSON schema (`tests/frontmatter.schema.json`) and the deep verifier (`tests/verify_frontmatter.py`) are unchanged.

### Notes

- The `current-stage` loss in the resume/next picker is intentional: INDEX.md was designed in v9.10.0 to be cheap, not exhaustive. Adding `current-stage` to INDEX.md would inflate the registry writes (every stage transition touches it) and lose the "one cheap read for slug enumeration" property that makes positional slug detection fast. Users who need `current-stage` in the picker should pass an explicit slug, which triggers a full per-workflow read.
- Closed workflows are still retained in INDEX.md (v9.10.0 design). They appear as `(closed)` in fuzzy-suggest's "Did you mean…" output, are blocked in intake collision detection, but remain reachable via `/wf-meta resume <slug>` for explicit reopening.
- Step 0.5 is centralized in `wf/SKILL.md` so the 13 lifecycle references don't each duplicate the fuzzy-match logic. The exclusion list (`intake`, `profile`) lives next to the 14-key dispatch table — keep them in sync when adding new sub-commands.
- The frontmatter verifier is **both** a standalone test (`tests/verify_frontmatter.py`, runnable manually with `--self-test` / `--quiet`) and a PostToolUse hook (`hooks/scripts/verify-workflow-postwrite.sh`, fires on every Write/Edit to `.ai/{workflows,simplify,profiles}/*.md`). The two share the same engine — the hook is a thin wrapper that invokes the verifier with `--quiet` and bubbles non-zero exits back to Claude as blocking errors. The pre-write `validate-workflow-write.sh` is a separate, shallower gate. Documented here because the question came up during planning.

## [9.10.0] - 2026-05-16

### Changed

- **`/wf-quick` slug detection is now no-flag positional.** v9.9.0's `--slug <existing-slug>` flag is removed. The dispatcher (`skills/wf-quick/SKILL.md` Step 0) now resolves slug-mode purely by looking at the first positional token after the sub-command: if that token exactly matches a non-closed slug in the new global registry `.ai/workflows/INDEX.md`, the sub-command attaches as a compressed slice on that workflow; otherwise it runs standalone. No flag, no prompt, no branch sniffing.
- **9 reference files** (`skills/wf-quick/reference/*.md`) updated to drop `--slug` language. The slug-mode section in each reference now opens with *"If `/wf-quick`'s dispatcher selected **slug-mode** in Step 0 (the first argument after the sub-command matched a non-closed slug in `.ai/workflows/INDEX.md`), the *Step 1 — Slug-mode contract* … overrides the standalone instructions below."* Inline routing examples switched from `--slug <slug>` to positional (`<slug>` as first arg). The closing line was updated to *"If slug-mode was not selected (first argument was not a known slug, or `INDEX.md` did not exist), ignore this section and proceed standalone per the instructions below."*
- **`skills/wf-meta/reference/sync.md` gains a new `Step -1 — Maintain the global workflow registry`** that runs unconditionally on every invocation, before Step 0. It bootstraps `.ai/workflows/INDEX.md` if missing (writes a fresh file from a glob+frontmatter scan of `.ai/workflows/*/00-index.md`) and refreshes it on every subsequent run (rewrites the sorted set, reports added/removed/updated counts, drops stale rows whose directory has been deleted). Step 7 (workflow index touch) was extended to also rewrite the `updated-at` column on the target slug's row so the registry stays in step with the `00-index.md` it just bumped.
- **`skills/wf-quick/SKILL.md` Step 1 slug-mode contract gained a step 6** — after the sub-command writes the slice file and updates `00-index.md`, it rewrites the `updated-at` column on the target slug's row in `.ai/workflows/INDEX.md`. Status/workflow-type/branch are not touched (slug-mode is additive — the parent workflow's lifecycle position is unchanged). If the row is missing (registry drift), the sub-command appends a new row using the values just read from `00-index.md`; `/wf-meta sync` reconciles sort order on the next run.
- **`hooks/scripts/validate-workflow-write.sh`** gained a non-blocking advisory for `00-index.md` writes — if `.ai/workflows/INDEX.md` is missing, or if there's no row for this slug, the hook emits a `systemMessage` suggesting `/wf-meta sync`. Per user choice, this is **warn-only**; the write still succeeds. Stage transitions (status/branch drift) are NOT warned about — that would be noise. `/wf-meta sync` is the canonical reconciler.

### Added

- **`.ai/workflows/INDEX.md`** — global workflow registry. New file (created on first `/wf-meta sync` invocation). Single header comment, then one row per workflow, tab-separated columns: `slug<TAB>status<TAB>workflow-type<TAB>branch<TAB>updated-at`. Sorted alphabetically by slug. Closed workflows are retained (status column shows `closed`; positional slug detection skips them, but a slug match still triggers an "append a slice to a closed workflow?" confirmation). Format is documented in `skills/wf-meta/reference/sync.md`'s new Step -1.

### Removed

- **`--slug` flag on `/wf-quick`.** No backward-compatibility shim; the flag is gone. Slug-mode is now positional-only.

### Rationale

The `--slug` flag was friction. The common case — "I'm working on a workflow, run a quick rca/ideate/refactor against it" — should not require remembering a flag name and typing it. A global single-line-per-workflow registry collapses the "which slugs exist?" question into a single grep-able file, which means the dispatcher can resolve slug-mode in one anchored regex (`^<token>\t`) without scanning every `00-index.md` in the repo. The format choice (tab-separated, one row per workflow, slug as the first column) is deliberately the cheapest possible lookup substrate: O(file-size) string scan, no parser load, no regex backtracking. The disambiguator between "the token is a slug" and "the token is the start of a description" exploits a strong invariant — workflow slugs are kebab-case identifiers, and natural-language descriptions almost never *start* with a kebab-case token that matches an existing workflow. For the rare collision (slug `metrics`, description starting with `metrics ...`), quote-escape the description (`/wf-quick rca "metrics dashboard broken"`) — the resulting single token won't match any slug and routes standalone. This is the same escape hatch shells use; it's universal and explicit.

### Schema & validator impact

**Zero schema migration.** `INDEX.md` is intentionally NOT a YAML-fronted workflow artifact — it's a registry, not a stage file. The validator (`hooks/scripts/validate-workflow-write.sh`) skips it via the existing `.ai/workflows/*.md` filename pattern only matching files directly under the slug directory; INDEX.md sits at `.ai/workflows/INDEX.md` (a sibling of slug dirs), so the validator's path filter naturally excludes it. The deep validator (`tests/verify_frontmatter.py`) only walks `.md` files with frontmatter, and INDEX.md has none. The frontmatter JSON schema is unchanged.

### Migration

For users on v9.9.0: existing `--slug <existing-slug>` invocations stop working. Replace with positional syntax — `/wf-quick rca --slug my-feature "incident"` becomes `/wf-quick rca my-feature "incident"`. Run `/wf-meta sync` once to bootstrap `.ai/workflows/INDEX.md`; subsequent runs refresh it automatically. If you forget to run sync, `/wf-quick` falls back to standalone mode (a slug that isn't in the registry is treated as the start of the description) — a hint in the chat return suggests running sync.

For users on ≤v9.8.0: the slug-mode feature is new to you (v9.9.0 introduced it, v9.10.0 reshaped the surface). Read the `Slug-mode` section in `skills/wf-quick/SKILL.md` Step 1.

### Notes

- The registry is intentionally a flat denormalized cache of fields that already live on each `00-index.md`. The single source of truth for status/branch/type/updated-at is still the workflow's own index file — the registry is just a fast lookup structure. `/wf-meta sync` reconciles drift in either direction.
- `compressed-slices` array on `00-index.md` (introduced in v9.9.0) is unchanged in v9.10.0. The mechanism for marking slug-mode writes is the same; only the user-side interface (positional vs flag) changed.
- The hook warning is non-blocking. If you'd rather have hard invariants (block writes when INDEX.md is stale), open an issue — the current `warn` policy is the user-chosen default for v9.10.0.
- `.codex-plugin/plugin.json` bumped to `9.10.0-codex.1` — the no-flag positional surface is a dispatcher-side change, not specific to Claude Code, so the Codex generation tracks the main version this time (unlike v9.9.0, which was Claude-only).

## [9.9.0] - 2026-05-13

### Added

- **`--slug <existing-slug>` flag on all 9 `/wf-quick` sub-commands.** Optional global flag, parsed by the dispatcher (`skills/wf-quick/SKILL.md` Step 0) before sub-command resolution. When set, the sub-command attaches to an existing workflow as a single **compressed slice** instead of starting a new standalone workflow. Supported uniformly on every sub-command: `quick`, `rca`, `investigate`, `discover`, `hotfix`, `update-deps`, `refactor`, `ideate`, `simplify`.

### Changed

- **Slug-mode contract (new `Step 1` in `skills/wf-quick/SKILL.md`).** Defines what slug-mode does in one place — slice-slug derivation (`<sub>-<descriptor>` with collision suffix `-2`, `-3`), the single artifact at `.ai/workflows/<slug>/03-slice-<sub>-<descriptor>.md`, the frontmatter shape (`type: slice` plus `slice-type: <sub>`, `compressed: true`, `origin: wf-quick/<sub>`, `stage-number: 3`, `status: defined`), the body contract (same sections the standalone reference would have produced, under a `# Compressed Slice: <sub>` heading with a one-line provenance preamble), and the additive index updates (a new `00-index.md.compressed-slices` array, plus a conditional append to `03-slice.md.slices` if the slice index already exists). The existing `# Step 1 — Execute` is renumbered to `# Step 2 — Execute` and now carries an explicit override clause: in slug-mode the slug-mode contract overrides any reference instruction that would create a new workflow dir, write a new top-level `00-index.md`, create a branch, or write `01-<sub>.md`.
- **9 reference files** (`skills/wf-quick/reference/*.md`) each gained an identical-shape `# Slug-mode (read before proceeding)` section immediately after the `You are running …` line, listing the redirect rules for that specific sub-command with `<sub>` substituted in. Each section ends with *"If no `--slug` flag was set, ignore this section and proceed standalone per the instructions below."* The standalone instructions below the new section are unchanged — only the output destination and index bookkeeping change in slug-mode.
- **`simplify` is special-cased** in slug-mode: it writes the compressed slice into `.ai/workflows/<slug>/` instead of `.ai/simplify/<run-id>.md`. The `simplify-run` frontmatter fields (`findings-total`, `findings-reuse`, etc.) do NOT carry over — they belong to the standalone `simplify-run` artifact type. The compressed slice is a `slice` artifact; the same numbers are reported in the body instead. Its routing assignments are emitted with `--slug <X>` pre-applied so the user can copy them straight into the next command.
- **Plugin description** in `plugins/sdlc-workflow/.claude-plugin/plugin.json` and the marketplace entry in `.claude-plugin/marketplace.json` mention slug-mode at the top level.

### Rationale

`/wf-quick` sub-commands were originally orthogonal *new-workflow* entry points — each one created its own `.ai/workflows/<slug>/` directory, branch, and root artifact. That model is right for greenfield invocations but wrong for the common follow-up case: a user is mid-workflow on slug `X`, hits a question that calls for an rca or an ideate or a refactor pass, and either has to spin up a parallel workflow (cluttering `.ai/workflows/`, splitting attention, fragmenting status) or freehand the work outside the workflow system (losing artifact discipline and review-pipeline integration). The `--slug` flag closes that gap by making every sub-command **dual-mode** — still a fresh workflow if invoked bare, now also a compressed slice on an existing workflow if `--slug X` is passed. The slice format keeps the artifact discoverable by existing slice-aware tooling (`/wf plan`, `/wf-meta status`, slice-index master) while the new `slice-type` + `compressed: true` frontmatter fields and the `00-index.md.compressed-slices` array let downstream stages distinguish compressed slices from formally-planned ones (so they don't try to push an rca-shaped or ideate-shaped slice through plan→implement→verify automatically — those produce findings/recommendations, not implementation work; whereas quick/hotfix/refactor/update-deps slices carry their own embedded plan that `/wf implement` can read directly without an additional `04-plan-<slice>.md`).

### Schema & validator impact

**Zero schema migration.** The frontmatter JSON schema (`tests/frontmatter.schema.json`) already permits additional properties on `sliceFrontmatter`, `sliceIndexFrontmatter.slices[]` items, and `indexFrontmatter`, so the new `slice-type`, `compressed`, `origin`, and top-level `compressed-slices` fields validate cleanly without any schema changes. The pre-write validator (`hooks/scripts/validate-workflow-write.sh`) only enforces `schema`/`type`/`slug` and slug-matches-directory — compressed slices satisfy all three trivially (slug matches the parent workflow dir; type is `slice`). The deep validator (`tests/verify_frontmatter.py`) discriminates on `type:`, so compressed slices validate against the same `sliceFrontmatter` branch as ordinary slices and accept the extra fields as additional properties.

### Migration

No action required for existing workflows. Slug-mode is purely additive — running `/wf-quick rca "<incident>"` still creates a fresh standalone workflow exactly as before. Pass `--slug <X>` to attach to existing workflow `X` instead. Existing `00-index.md` files without a `compressed-slices` array are unchanged; the array is created lazily on first slug-mode write.

### Notes

- The `compressed-slices` array on `00-index.md` is created lazily on first slug-mode write. Workflows that never receive a compressed slice keep their existing index shape unchanged.
- The slice-index master `03-slice.md` is updated **only if it already exists**. Compressed-slice writes do NOT synthesize a slice index for workflows that haven't reached the slice stage — the `compressed-slices` entry on `00-index.md` is the canonical record in that case. This keeps slug-mode usable from any stage of the parent workflow (intake, shape, plan, implement, verify, …) without forcing premature slice-index synthesis.
- `current-stage`, `selected-slice`, `status`, `branch`, `progress`, and `best-first-slice` are never mutated by slug-mode. Compressed slices are additive context, not lifecycle advancement; the parent workflow's main lifecycle proceeds independently.
- Branch policy in slug-mode: no `git checkout -b`, no branch switching. A current-branch ≠ `00-index.md.branch` mismatch surfaces as a one-line warning but does not block the write — the slice file lives in the workflow dir, not on a specific branch.
- Closed workflows (`status: closed`) trigger a confirmation prompt before slug-mode proceeds.
- `.codex-plugin/plugin.json` is untouched (still `9.0.0-codex.1`) — slug-mode is a Claude-Code-specific addition to the wf-quick router that the Codex side does not run.

## [9.8.0] - 2026-05-12

### Removed

- **`SessionStart` hook (`hooks/scripts/workflow-discovery.sh`).** No longer fires on session start. Previously emitted a `systemMessage` block listing every active workflow's slug, title, stage, slice, branch (with WRONG BRANCH warnings), PR URL, next command, and open questions. With multiple in-flight workflows this could inject 1–2 KB of context every session, even for workflows unrelated to the current branch.
- **`PreCompact` hook (`hooks/scripts/pre-compact.sh`).** No longer fires before context compaction. Previously emitted a `CRITICAL — Active SDLC workflow state. Preserve ALL of the following...` instruction block telling the compaction model what workflow fields to retain in the summary.

### Changed

- **`hooks.json` description.** Updated to reflect the remaining surface: `"sdlc-workflow hooks: workflow file write validation and post-write auto-stage / verification"`. The `PreToolUse(Write)` validator and `PostToolUse(Write|Edit)` auto-stage + verifier hooks are unchanged — those are authoritative on-write policy gates, not context injectors, and don't suffer from the same pollution problem.

### Rationale

The two removed hooks shared a failure mode: they injected workflow state into the model's context unconditionally (SessionStart) or whenever compaction ran (PreCompact), regardless of whether the current session was actually working on those workflows. On any branch with `.ai/workflows/` populated, every session paid the token cost of every in-flight workflow's full status block — slugs the user wasn't touching, branches they weren't on, PRs that weren't theirs to ship. The PreCompact preservation instructions compounded the same problem post-compaction: the summarizer was told to keep state the user no longer cared about, anchoring the model to stale workflows after compaction. The `/wf-meta status` and `/wf-meta resume` commands already surface this state on demand when it's actually needed, which is the right model — pull, not push.

### Migration

If you relied on the SessionStart hook to remind you which workflow a branch was tied to, run `/wf-meta status <slug>` or `/wf-meta resume <slug>` explicitly when resuming work. The workflow index files (`.ai/workflows/<slug>/00-index.md`) remain the source of truth; nothing about workflow durability changes — only the auto-injection into context.

If you relied on the PreCompact hook to keep workflow state alive across compactions, the affected stage's Step 0 Orient still re-reads the workflow artifacts from disk on the next stage invocation. The hook was a belt-and-braces optimization over that mechanism; removing it shifts the cost from "every compaction" to "one re-read per stage transition," which is the strictly cheaper choice.

### Notes

- The two script files (`hooks/scripts/workflow-discovery.sh` and `hooks/scripts/pre-compact.sh`) are intentionally left on disk for now. They can be re-wired by adding the corresponding `SessionStart`/`PreCompact` entries back to `hooks.json` without restoring deleted code. Future minor versions may delete them outright once the no-injection model has proven out.
- `.claude-plugin/marketplace.json` `version` pin bumped to `9.8.0` to match `plugin.json` and trigger a cache re-resolution on next session.
- `.codex-plugin/plugin.json` is untouched (still `9.0.0-codex.1`) — Codex doesn't run Claude Code hooks, so this change is Claude-Code-specific.

## [9.7.0] - 2026-05-11

### Added

- **Frontmatter JSON Schema (`tests/frontmatter.schema.json`).** Draft 2020-12 schema covering every artifact `type:` produced by the plugin — 30+ branches under a top-level `allOf: [base, oneOf]` keyed off `type`. Captures per-type required fields, enum constraints (`status`, `verdict`, `branch-strategy`, `go-nogo`, `handoff-mode`, `review-scope`, `complexity`, `result`, etc.), ISO-8601 date pattern, run-id format, and nested-object shapes for `slices[]`, `augmentations[]`, `post-publish-checks[]`, and `runs[]`. Accepts the documented template/hook aliases (`slice` vs `slice-index`, `plan` vs `plan-index`, `design-brief` vs `craft`).
- **Python verifier (`tests/verify_frontmatter.py`).** Walks `.ai/workflows/`, `.ai/simplify/`, `.ai/profiles/` (or accepts explicit paths), parses each `.md` file's frontmatter, and validates it against the schema. Uses a **type-discriminator** strategy: looks up the matching `oneOf` branch by `type:` and validates against that branch alone, so errors point at the actual offending field (`/commitlint-status: 'maybe' is not one of [...]`) instead of the noisy oneOf cascade. Graceful degradation when `PyYAML` or `jsonschema` aren't installed (falls back to base-field + filename-vs-type checks). `--self-test` flag runs 5 embedded fixtures. `--quiet` suppresses success output for hook integration.
- **PostToolUse deep-validation hook (`hooks/scripts/verify-workflow-postwrite.sh`).** Runs after every `Write` and `Edit`, scoped via path filter to `.ai/{workflows,simplify,profiles}/*.md`. Invokes the verifier with `--quiet`; silent on success, exits 2 with stderr-fed errors on failure so Claude can self-correct. Fail-opens with a `systemMessage` if Python or the verifier/schema are missing. Registered as a second hook entry under the existing `PostToolUse: Write|Edit` matcher beside `auto-stage.sh` (15s timeout vs auto-stage's 5s — extra headroom for Python cold start on slow filesystems).

### Changed

- **Two-tier validation pipeline.** The existing PreToolUse `validate-workflow-write.sh` remains the fast shallow gate (schema/type/slug presence + filename pattern, milliseconds, blocks bad writes before they hit disk). The new PostToolUse verifier is the deep audit (full enum, format, and required-field checks against the schema). The pre-write hook still bails on `Edit` because it only sees `old_string`/`new_string`; the post-write hook fills that gap by reading the file from disk after the write completes.

### Rationale

The pre-write hook documented its limitations explicitly in its error message: "Expected values: index, intake, shape, slice, plan, implement, verify, review, handoff, ship, ship-run, ship-runs-index, retro, design, design-brief, critique, audit, sync-report, resume, skip, amendment, simplify-run." That list is a hand-maintained allowlist with no per-type field validation — a workflow file could pass the hook with `type: handoff` and still have `commitlint-status: maybe` or `readiness-verdict: yolo` quietly accepted, only to break a downstream `/wf ship` step that reads those fields. The schema captures the *full* contract that templates emit and downstream stages consume; the verifier and hook enforce that contract at write time, giving authors (and Claude) immediate feedback instead of a confusing failure three stages later.

### Notes

- Schema is also usable standalone for CI: `python plugins/sdlc-workflow/tests/verify_frontmatter.py --root .` validates an entire workflow tree.
- The verifier is intentionally located under `tests/` rather than `hooks/scripts/` because it serves a dual role (CI/manual audit + hook helper). The post-write hook references it via `${CLAUDE_PLUGIN_ROOT}/tests/verify_frontmatter.py`.
- No existing artifact templates were modified — every required field already aligns with what the schema enforces.

## [9.6.0] - 2026-05-11

### Added

- **`/wf-quick simplify` entrypoint.** A review-and-route triage utility, the ninth `/wf-quick` sub-command. Three parallel sub-agents (Code Reuse, Code Quality, Efficiency) review one of four scopes, classify each accepted finding, and route it to the appropriate downstream command. **Simplify routes — it never writes code.** Scopes:
  - `branch` (default) — `git diff <base>...HEAD` on the current branch
  - `commit <sha-or-range>` — single commit or range
  - `plan <slug> <slice>` — the plan's prose + structure (every accepted finding gets `route-amend-plan` with an accompanying proposed-delta block)
  - `codebase [<path>]` — directory subtree (capped ~500 files)
- **Routing matrix.** Per-finding assignment to one of: `route-fix` (→ `/wf-quick fix`), `route-refactor` (→ `/wf-quick refactor`), `route-intake` (→ `/wf intake`), `route-amend-plan` (→ `/wf-meta amend <slug> <slice>`), `route-amend-shape` (→ `/wf-meta amend <slug>`), `route-verify` (→ `/wf verify`), `route-add-test` (→ `/wf-quick fix "add test for X"`), `route-docs` (→ `/wf-docs <primitive>`), `route-handoff-config` (edit `00-index.md`), or `route-noop`. Bias is toward the smallest scope that addresses the finding.
- **Run artifact at `.ai/simplify/<run-id>.md`** (project-level, not under `.ai/workflows/`). Captures findings per agent, per-finding routing assignment, and (for plan scope) proposed deltas. The chat return is a copy-pasteable queue of suggested invocations sorted by route priority.

### Changed

- **`wf-quick` router** now has 9 sub-commands (was 8). SKILL.md argument-hint and known-keys list updated.
- **Pre-write validator type hint** extended with `simplify-run`. The simplify run files bypass the validator anyway (live at `.ai/simplify/` not `.ai/workflows/`), but the hint stays consistent for any future path changes.

### Rationale

The plugin had `/wf review` for stage-7 lifecycle review (31 dimensions in parallel) and `/wf-quick refactor` for behaviour-preserving restructure, but no compact "look at recent work and decide what shape of follow-up it deserves" entrypoint scoped to a diff, a commit, or a plan. The Claude Code harness ships a bundled `simplify` skill that's three parallel agents over a diff, but it *applies fixes directly* — which would bypass the plugin's planning, verification, and review disciplines. The plugin's `simplify` keeps the agent rubrics but realigns the action to routing-only: each finding gets the right level of downstream process (a trivial typo through `/wf-quick fix`, a structural change through `/wf intake`, a spec issue through `/wf-meta amend`).

### Provenance + deliberate divergence

Adapted from the Claude Code bundled `simplify` skill (`.scratch/claude-code/src/skills/bundled/simplify.ts`). Differences:

| | Upstream | Plugin |
|---|---|---|
| Agent rubrics | Reuse, Quality, Efficiency | Same — kept verbatim |
| Dispatch | Three parallel agents | Same |
| Scope | git diff only | Four scopes (branch, commit, plan, codebase) |
| Action after findings | **Apply fixes directly** | **Route findings to downstream commands; never write code** |
| Output | Ephemeral chat summary | `.ai/simplify/<run-id>.md` artifact + suggested-invocation queue |

The action divergence is intentional and load-bearing — every command in this plugin operates as an orchestrator, not a problem-solver. Letting simplify silently rewrite code would create a back-door path that bypasses review, verify, and planning.

### Codex shadow tree

Regenerated. The new `simplify` reference at `skills/wf-quick/reference/simplify.md` propagates verbatim because the generator mirrors the directory.

## [9.5.0] - 2026-05-10

Handoff and ship overhaul — landed as four conceptual PRs in one branch per `plugins/sdlc-workflow/HANDOFF-SHIP-OVERHAUL-PLAN.md`.

### Added

- **Handoff PR-readiness block (`skills/wf/reference/handoff.md`).** Stage 8 now runs five new steps between Diátaxis doc generation and artifact write, conditional on `branch-strategy: dedicated`:
  - **T3.5 — Commitlint pass.** Reads `.commitlintrc*` (silent skip if absent). Runs `commitlint --from <merge-base> --to HEAD`. `BREAKING CHANGE` / `!:` commits flag a `warn` rather than block, with the breaking commit list surfaced in Reviewer Focus Areas.
  - **T3.6 — Public-surface drift check.** Driven by the new `public-surface:` block in `00-index.md` (`kind`, `regen-cmd`, `files`). Pattern fits Kotlin `.api` dump, OpenAPI, GraphQL SDL, exported TS `.d.ts`, SQL DDL. Auto-commits regenerated surface mirrors; blocks if a regen disagrees with already-staged surface ("drift-without-regen").
  - **T3.7 — Doc-mirror regen.** Driven by `docs-mirror:` block in `00-index.md` (`regen-cmd`, `source-paths`, `mirror-paths`). Auto-commits `docs: regenerate doc mirrors` when generated docs drift from source.
  - **T5.1 — PR comment triage loop (bounded 5 iterations).** Fetches unresolved review threads via `gh api graphql`, classifies comments 🔴/🟡/🟢 by author and content (default bots: `coderabbitai`, `greptile-dev`, `gemini-code-assist`, `chatgpt-codex-connector[bot]`; override via `review-bots:` in `00-index.md`). 🔴 blockers route to `/wf implement <slug> <slice> reviews` and get `resolveReviewThread`-mutated after the fix commits. 🟡 suggestions are batched into a single AskUserQuestion multi-select for apply/defer/decline. 🟢 informational are noted only. Loop bound prevents bot ping-pong.
  - **T5.2 — Rebase onto base + `--force-with-lease`.** Single retry on lease failure (handles the race where T5.1 pushed mid-loop). Conflicts route to `/wf implement <slug> <slice>`.
  - **T5.3 — Live PR readiness check.** `gh pr view --json reviewDecision,statusCheckRollup,mergeable,mergeStateStatus` populates `live-review-decision`, `live-checks-failing`, `live-checks-pending`. Combined with the above into a single `readiness-verdict: ready | awaiting-input | blocked` that downstream ship gates on.
- **Ship plan (`/wf-meta init-ship-plan`).** One-time project-level setup that authors `.ai/ship-plan.md` at the **repo root** (not under `.ai/workflows/`). Captures seven orthogonal blocks: ship-meaning, versioning contract, CI/CD contract, post-publish verification, rollout/rollback, recovery playbooks, announcements. Pre-seeded via `--from-template <kind>` for six common shapes:
  - `kotlin-maven-central` — Maven Central + Sonatype + GPG signing, with signing-failure + token-401 playbooks.
  - `npm-public` — npm registry with provenance, fast propagation window.
  - `pypi` — PyPI Trusted Publisher (OIDC) or API token, version-already-uploaded playbook.
  - `container-image` — GHCR/ECR/Docker Hub multi-arch with cosign.
  - `server-deploy` — Kubernetes rolling deploy with canary stages, k8s-rollout-status check, migration-failure playbook.
  - `library-internal` — internal registry, merge-on-main = released.
- **Plan amendment via `/wf-meta amend ship-plan`** edits one block (A–G) of an existing plan, re-runs only that block's questions from the init flow, and bumps `plan-version`. Runs subsequent to an amendment stamp the new `plan-version-at-run`.
- **Per-release ship runs (`09-ship-run-<run-id>.md`).** Accumulating per release, never overwritten. `run-id` is UTC compact ISO-8601 (`YYYYMMDDTHHMMZ`). Indexed by `09-ship-runs.md` (lightweight per-workflow run index, body regenerated from frontmatter on every run).

### Changed

- **`/wf ship <slug>` rewritten (`skills/wf/reference/ship.md`).** Now reads `.ai/ship-plan.md` and refuses to start unless `08-handoff.md` has `readiness-verdict: ready`. Walks a **13-step replayable sequence**: orient → pre-flight → publish dry-run → rollout questions → freshness delta → go/no-go → merge → tag+release → release-workflow watch → post-publish polling → post-release version bump → update run index → write run artifact. **Each step is independently re-runnable** — pre-flight is a no-op if the version is already applied, merge is a no-op if the PR is merged, tag is a no-op if the tag exists, polling resumes from the last `pending` check.
- **Resume semantics.** A prior `09-ship-run-*.md` with `status: awaiting-input` is detected at orient. The user can resume from the failed step, start fresh, or mark the prior run failed.
- **Freshness research as delta-only.** Step 4 diffs against the last successful run's freshness research, re-running sub-agents only for platforms/deps/CI files that changed since.
- **Recovery playbooks fire on release-workflow failure.** Step 8 matches the failure log against `plan.recovery-playbooks[].triggers[]` (regex) and presents each step via AskUserQuestion for human-confirmed execution. Captures `recovery-actions-taken:` in the run.
- **`wf-meta` router** gained an 11th known key (`init-ship-plan`). Argument hint updated.
- **`08-handoff.md` frontmatter** gained `commitlint-status`, `public-surface-drift`, `docs-mirror-status`, `triage-iterations`, `triage-fixes-applied`, `triage-fixes-skipped`, `triage-deferred-thread-ids`, `has-deferred-comments`, `rebase-status`, `rebase-onto-sha`, `live-review-decision`, `live-checks-failing`, `live-checks-pending`, `readiness-verdict`.
- **Pre-write validator type hint** expanded to include `ship-run`, `ship-runs-index`. (`ship-plan` bypasses the validator — it lives at repo root, not `.ai/workflows/`.)

### Backwards compatibility

- Workflows with an existing legacy `09-ship.md` keep working. **Reading it is fine; writing it is gone.** This version of `wf-ship` never writes `09-ship.md`. To migrate, author a plan via `/wf-meta init-ship-plan`, then run `/wf ship <slug>` for the next release; the legacy file stays as historical record.
- The handoff PR-readiness block is **fully opt-in per project**. With no `public-surface:` / `docs-mirror:` / `review-bots:` keys in `00-index.md` and no commitlint config in the repo, the new steps skip silently and handoff behaves indistinguishably from v9.2.0 — except T5.2/T5.3 which run for any `dedicated` branch.

### Rationale

The legacy ship stage collapsed three orthogonal concerns into one per-run file: what "ship" means for this project, how versions work, and how CI/CD is wired. Re-running `/wf ship <slug>` after a partial failure re-asked every rollout question, re-ran every research sub-agent, and overwrote the prior artifact. Releases are inherently retried; the artifact shape forbade it.

The handoff PR-readiness block had a similar gap on the other side: no commit-lint pass, no public-surface drift detection, no PR comment triage, no rebase-onto-base, no live PR-state check. The PR was created and then never re-read — bot reviewers (CodeRabbit, Greptile, Gemini, Codex) and human reviewers left blockers that the workflow ignored.

The split — project-level plan, accumulating run history, idempotent replayable steps, handoff readiness gate — separates **the contract** (what ship means here, captured once per project) from **the evidence** (what happened on this specific release, captured per run).

### Codex shadow tree

Regenerated. The Codex `wf-meta` skill picks up `init-ship-plan` as a known sub-command key automatically via the SKILL.md frontmatter; the new reference files under `skills/wf-meta/reference/` (`init-ship-plan.md`, `ship-plan-templates/*.md`) propagate verbatim because the generator mirrors the directory.

## [9.2.0] - 2026-05-06

### Removed

- **`skills/wf-profile/` skill deleted.** The standalone profiling skill at `skills/wf-profile/SKILL.md` was a "shared library" that no caller actually shared. The architecture claimed it was invoked by `/wf-quick investigate`, `/wf benchmark`, and `/wf implement` for in-stage analysis, but a code audit found:
  - `/wf implement` had **zero** references to profile or profiling.
  - `/wf-quick investigate` mentioned it only in user-facing recommendations ("consider running `/wf profile <area>`") and one disclaimer.
  - `/wf benchmark` mentioned it only in a "see also" disclaimer and a recommendation in a regression-results table.

  No caller programmatically delegated to the skill or consumed its structured output. The skill's only real consumer was `/wf profile` itself via `skills/wf/reference/profile.md`, which delegated to it through a "now go follow that file" indirection.

### Changed

- **`skills/wf/reference/profile.md` is now self-contained.** The analyzer body (language detection, static-analysis rubric, dynamic-profiling commands per language, structured-output contract) is inlined into the orchestrator. The merged file is 11.3 KB — smaller than `implement.md` (26 KB), `plan.md` (33 KB), or `verify.md` (28 KB), so size was not the original justification for the split.
- **`wf/reference/benchmark.md` and `wf-quick/reference/investigate.md`** updated their "see also" references from `the wf-profile skill` to `/wf profile`. No call-site logic changed because there were no call sites to change.

### Rationale

The original split was speculative engineering: extract a "library" in case future stages want to reuse it. They didn't. The justification stayed in the docs (`wf/SKILL.md` notes section) and went stale. v9.2.0 collapses the indirection. If a future stage genuinely needs to spawn a profile sub-agent (e.g., `/wf implement` profiling a slow slice mid-implementation), re-extract the skill at that point — the analyzer rubric is now versioned with the orchestrator, so re-extraction is a clean cut, not a merge.

### Codex shadow tree

Regenerated. `wf-profile` was never emitted as a Codex skill (only routers were), so the shadow-tree diff is limited to the updated `wf/SKILL.md` description copy.

---

## [9.1.0] - 2026-05-06

### Changed (BREAKING for explicit `/wf-quick intake` callsites)

- **`intake` relocated from `/wf-quick` to `/wf`.** The full-lifecycle intake stage is now invoked as `/wf intake <task>` instead of `/wf-quick intake <task>`. Rationale: `intake` is stage 1 of the canonical 10-stage lifecycle; placing it under a different router than stages 2–10 broke the symmetry the rest of `/wf` advertises. v9.0.0's placement under `/wf-quick` was a routing-decomposition decision (acknowledged in the v9.0.0 SKILL.md), not a semantic re-classification. v9.1.0 corrects the placement.
- `/wf` now has **14 sub-commands** (was 13): `intake, shape, slice, plan, implement, verify, review, handoff, ship, retro, instrument, experiment, benchmark, profile`.
- `/wf-quick` now has **9 sub-commands** (was 10): `quick, rca, investigate, discover, hotfix, update-deps, docs, refactor, ideate`. It keeps the *compressed* and *investigative* entry points where the workflow does NOT continue into the canonical 10-stage pipeline.

### Migration table

| Old (v9.0.0)              | New (v9.1.0)        |
|---------------------------|---------------------|
| `/wf-quick intake <args>` | `/wf intake <args>` |

The `/wf-quick` router now rejects `intake` as an unknown sub-command with a redirect message pointing at `/wf intake`. All other `/wf-quick` sub-commands are unchanged.

### Updated callsites

Every reference body that mentioned `/wf-quick intake` as a downstream routing target was rewritten to `/wf intake`. Affected: `wf-meta/{resume,close,status,sync}.md`, `wf/reference/{shape,instrument,experiment,retro,profile,intake}.md`, `wf-quick/reference/{quick,rca,hotfix,refactor,ideate,investigate,discover}.md`, `commands/wf-design.md`, `README.md`. The `/wf intake` reference body itself (`skills/wf/reference/intake.md`) is byte-equivalent to v9.0.0's `skills/wf-quick/reference/intake.md` minus the two self-references that were updated to point at the new path.

### Tests

- **wf-fixtures.json** gains `wf-intake-task` (positive routing test for `/wf intake support OAuth callback flow`).
- **wf-quick-fixtures.json** keeps the same invocation but flips it to a *negative* fixture (`wf-quick-intake-rejected`, `expectedBehavior: "error"`) — the router must explicitly reject `intake` as an unknown sub-command rather than silently treating it as a slug.

### Codex shadow tree

Regenerated. Both `wf` and `wf-quick` Codex adapter SKILL.md descriptions track the canonical Claude descriptions automatically.

---

## [9.0.0] - 2026-05-05

### Added

- **Codex generator emits skill-mode router adapters** (PR-5 of `ROUTER-MIGRATION-PLAN.md`). `scripts/generate-codex-plugin.mjs` now reads a new `codex.routerSkills` array in `.codex-plugin.overrides.json` and emits one Codex skill adapter per listed router, pointing at `skills/<router>/SKILL.md` as the canonical source. The four routers introduced across alpha.1–alpha.4 (`/wf`, `/wf-quick`, `/wf-meta`, `/review`) now have first-class Codex parity. Reference bodies under `skills/<router>/reference/` stay where they are — the router loads them on demand at runtime, the same way it does on Claude.
- **`buildGeneratedRouterSkillFiles()`** helper in the generator — parallel to the existing `buildGeneratedSkillFiles()` (which still walks `commands/`). The two functions share the adapter-content builder (`buildGeneratedSkillContent`), the description sanitizer (`sanitizeCodexDescription`), and the OpenAI metadata template (`buildOpenAiSkillMetadata`), so the relative-path math and translation rules apply uniformly to both shapes.

### Changed

- **Drops the `alpha` tag.** `9.0.0-alpha.4` → `9.0.0`. The migration is structurally complete: top-level slash surface is now five entries (`/wf`, `/wf-quick`, `/wf-meta`, `/wf-design`, `/review`) plus the `/setup-wide-logging` bootstrap command, where 73 commands used to live. The verifier passes across all four routers in CI.
- **`.codex-generated/` regenerated.** Six skill adapters now present: `setup-wide-logging`, `wf-design` (from `commands/`), and the four new router adapters `wf`, `wf-quick`, `wf-meta`, `review` (from `skills/`). Four stale dirs cleared as a side effect of the regeneration: `wf-design-{audit,critique,extract,setup}` — these were sub-commands subsumed into the unified `/wf-design` router back in v8.27, but the codex generator hadn't been re-run since v8.30.1.
- **Codex manifest version → `9.0.0-codex.1`.** Tracks the source plugin version at the major.minor.patch level; the `-codex.N` suffix tracks Codex-specific shim revisions independently.
- **Plugin descriptions trimmed to current-state.** `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json` (root) had accumulated ~200 lines of v8.x release-note prose inline. The `marketplace.json` description had ALSO been broken JSON since v8.31.0 added unescaped double-quoted phrases (`"Optional inputs"`, `"Conditional inputs (mandatory when present)"`); the codex generator's `JSON.parse` had been silently failing the marketplace read since then, but no one noticed because the generator hadn't been run. PR-5 trims both descriptions to a single current-state paragraph and lets `CHANGELOG.md` carry release-note history.
- **`.codex-plugin.overrides.json` gains `codex.routerSkills: ["wf","wf-quick","wf-meta","review"]`.** Single source of truth for which top-level skills should ship as Codex adapters. Adding a fifth router in a future PR is a one-line config change.

### Removed

- **4 stale `.codex-generated/skills/wf-design-{audit,critique,extract,setup}/` mirrors deleted** as a regenerator side effect. These sub-commands were collapsed into the `/wf-design` router in v8.27; their codex mirrors had been carried forward as orphans because the generator hadn't been re-run since v8.30.1.

### Notes

- **Migration plan complete.** All five PRs of `ROUTER-MIGRATION-PLAN.md` have landed: PR-1 (`/review`, alpha.1), PR-2 (`/wf-quick`, alpha.2), PR-3 (`/wf-meta`, alpha.3), PR-4 (`/wf`, alpha.4), PR-5 (Codex generator + alpha drop, this release). The slash-menu pollution problem the plan opened with is resolved; the verifier is permanent CI gate against reintroduction.
- **The `<!-- sdlc-workflow-pinned-shim -->` marker the migration plan reserved for shim files was never used.** Every router PR chose break-the-surface (delete old commands, no shims) over backwards-compat. Side effect: the `9.0.0-alpha.*` series was a public statement that the slash surface was breaking on purpose, in a coordinated way. The `9.0.0` final tag means we landed it.

## [9.0.0-alpha.4] - 2026-05-05

### Removed (BREAKING)

- **All 13 standalone `/wf-X` lifecycle commands rolling under `/wf` are deleted** (PR-4 of `ROUTER-MIGRATION-PLAN.md`). The deleted commands are:
  - `/wf-shape`, `/wf-slice`, `/wf-plan`, `/wf-implement`, `/wf-verify`, `/wf-review`, `/wf-handoff`, `/wf-ship`, `/wf-retro`, `/wf-instrument`, `/wf-experiment`, `/wf-benchmark`, `/wf-profile`.
- **Each command's body is now a reference under `skills/wf/reference/<key>.md`.** The `/wf` skill at `skills/wf/SKILL.md` is the single entry point.
- **No shims.** Same break-the-surface posture as v9.0.0-alpha.1 (`/review`), v9.0.0-alpha.2 (`/wf-quick`), v9.0.0-alpha.3 (`/wf-meta`).
- **9 stale `.codex-generated/skills/wf-{shape,slice,plan,implement,verify,review,handoff,ship,retro}/` mirrors deleted.** The four augmentation commands (instrument, experiment, benchmark, profile) had no codex mirror to begin with — they post-date the generator's last full-tree run and will land cleanly when PR-5 regenerates.
- **`commands/` is now nearly empty.** After PR-4 the only top-level slash commands left are `/wf-design` (still its own router) and `/setup-wide-logging` (one-shot bootstrap). Every other lifecycle action is reached via one of the four skill routers (`/wf`, `/wf-quick`, `/wf-meta`, `/review`).

### Changed

- **Skill-mode dispatch for the 13 sub-commands.** `/wf <key> <args>` is the single entry point. The first positional token must be one of: `shape`, `slice`, `plan`, `implement`, `verify`, `review`, `handoff`, `ship`, `retro`, `instrument`, `experiment`, `benchmark`, `profile`. Bare `/wf` renders the menu. There is no implicit "first arg = slug" mode (mirrors `/wf-quick` and `/wf-meta`).
- **No `sweep` mode for `/wf`.** The 13 sub-commands are sequential lifecycle stages, not orthogonal lenses on a shared target. The `aggregates` field in `skills/wf/router-metadata.json` is intentionally empty; only `/review` has sweeps.
- **Three families of cross-references rewritten in lockstep.** The bulk-rewriter hit 22 external docs (commands/wf-design.md, README.md, .ai/gap-analysis-upgrades.md, plus 19 reference bodies inside the wf-quick, wf-meta, design, and review skills). Body hashes drifted across all four sibling routers; their `migration-manifest.json` files were refreshed to capture the new state. The path-boundary lookbehind preserved path strings like `skills/wf/reference/...` from corruption.
- **`scripts/verify-router-migration.mjs` orphan scan extended** with the wf-lifecycle pattern. Same path-boundary + idempotency lookahead scheme PR-2 introduced. `/wf-design` is implicitly excluded — `design` is not in the alternation, so its callsites slip past untouched (it remains its own router).
- **Routing-resolution verifier carries forward.** `scripts/verify-routing-resolution.mjs` already resolves skill-mode routers via `skills/<router>/SKILL.md` when no `commands/<router>.md` exists, and defaults its fixtures to `tests/<router>-fixtures.json`. PR-4 adds the new fixtures file; the script needed no changes.
- **`/wf review` vs `/review` disambiguation documented in `skills/wf/SKILL.md`.** `/wf review <slug>` is the lifecycle-aware review stage that knows about slugs, slices, prerequisites, and verdict contracts; `/review <dim>` is the bare review skill that runs one dimension on the current diff with no workflow context.

### Added

- **`scripts/relocate-wf.mjs`** — one-shot relocator + bulk rewriter for the 13 lifecycle commands. Same idempotent / path-safe regex as `relocate-wf-meta.mjs` and `relocate-wf-quick.mjs`, with one improvement: the script now `unlinkSync`s the source file after relocating, so the relocator alone produces the final on-disk shape (prior PRs relied on a separate manual `git rm` step). Kept in tree as audit trail.
- **`tests/wf-fixtures.json`** — 17 routing-resolution fixtures: one per stage, plus the `wf-implement reviews <slice>` edge case (the literal `reviews` second arg must not be confused with a sub-key), plus the `wf-review <slug> triage` re-triage form, plus the bare-`/wf` menu fallback.
- **`skills/wf/{SKILL.md,router-metadata.json,migration-manifest.json}`** + 13 reference bodies under `skills/wf/reference/`.

### Migration

| Old invocation (any version ≤ v9.0.0-alpha.3) | New invocation (v9.0.0-alpha.4+) |
|---|---|
| `/wf-shape <args>`      | `/wf shape <args>`      |
| `/wf-slice <args>`      | `/wf slice <args>`      |
| `/wf-plan <args>`       | `/wf plan <args>`       |
| `/wf-implement <args>`  | `/wf implement <args>`  |
| `/wf-verify <args>`     | `/wf verify <args>`     |
| `/wf-review <args>`     | `/wf review <args>`     |
| `/wf-handoff <args>`    | `/wf handoff <args>`    |
| `/wf-ship <args>`       | `/wf ship <args>`       |
| `/wf-retro <args>`      | `/wf retro <args>`      |
| `/wf-instrument <args>` | `/wf instrument <args>` |
| `/wf-experiment <args>` | `/wf experiment <args>` |
| `/wf-benchmark <args>`  | `/wf benchmark <args>`  |
| `/wf-profile <args>`    | `/wf profile <args>`    |

### Notes

- **PR-5 next.** Updates `scripts/generate-codex-plugin.mjs` to consume the four-router structure, regenerates `.codex-generated/`, and drops the alpha tag for v9.0.0 final.
- **Top-level surface after PR-4.** Every lifecycle action now reaches one of: `/wf`, `/wf-quick`, `/wf-meta`, `/wf-design`, `/review`. The `/`-menu pollution problem the migration plan opened with is resolved.
- **Why a 9.0.0-alpha.4 bump.** Same shim-removal break-the-surface pattern as alpha.1 through alpha.3. Pre-release tag stays `alpha` until PR-5 lands.

## [9.0.0-alpha.3] - 2026-05-05

### Removed (BREAKING)

- **All 10 standalone `/wf-X` lifecycle-navigation commands rolling under `/wf-meta` are deleted** (PR-3 of `ROUTER-MIGRATION-PLAN.md`). The deleted commands are:
  - `/wf-next`, `/wf-status`, `/wf-resume`, `/wf-sync`, `/wf-amend`, `/wf-extend`, `/wf-skip`, `/wf-close`, `/wf-how`, `/wf-announce`.
- **Each command's body is now a reference under `skills/wf-meta/reference/<key>.md`.** The `/wf-meta` skill at `skills/wf-meta/SKILL.md` is the single entry point.
- **No shims.** Same break-the-surface posture as v9.0.0-alpha.1 (`/review`) and v9.0.0-alpha.2 (`/wf-quick`).
- **8 stale `.codex-generated/skills/wf-{next,status,resume,sync,amend,extend,how,announce}/` mirrors deleted.** Codex generator update will land in PR-5.

### Changed

- **Skill-mode dispatch for the 10 sub-commands.** `/wf-meta <key> <args>` is the single entry point. The first positional token must be one of: `next`, `status`, `resume`, `sync`, `amend`, `extend`, `skip`, `close`, `how`, `announce`. Bare `/wf-meta` renders the menu.
- **No `sweep` mode for `/wf-meta`.** The 10 sub-commands are orthogonal meta-controls (status check ≠ amend ≠ close), not different lenses on a shared target. The `aggregates` field in `skills/wf-meta/router-metadata.json` is intentionally empty.
- **Distinction from `/wf-quick`.** `/wf-quick` *starts* new workflows (intake, RCA, hotfix, etc.); `/wf-meta` *navigates and manages* existing ones. The split is intentional and matches the original `ROUTER-MIGRATION-PLAN.md` decomposition.
- **Cross-references rewritten in lockstep.** Every `/wf-X` invocation in the wf-meta family was retargeted to `/wf-meta X`. The bulk-rewrite hit 8 external docs (`commands/wf-design.md`, `commands/wf-review.md`, `README.md`, plus 5 wf-quick reference bodies that had referenced `/wf-status` etc.). The 5 wf-quick reference body hashes drifted as a result; `skills/wf-quick/migration-manifest.json` was refreshed to capture the new state.
- **`scripts/verify-router-migration.mjs` orphan scan extended** to the wf-meta family, with the same path-boundary + idempotency lookahead scheme PR-2 introduced.

### Added

- **`scripts/relocate-wf-meta.mjs`** — one-shot relocator + bulk rewriter for the 10 wf-meta commands. Same idempotent / path-safe regex as `relocate-wf-quick.mjs`. Kept in tree as audit trail.
- **`tests/wf-meta-fixtures.json`** — 8 routing-resolution fixtures (7 dispatch forms + 1 menu fallback).
- **`skills/wf-meta/{SKILL.md,router-metadata.json,migration-manifest.json}`** + 10 reference bodies under `skills/wf-meta/reference/`.

### Migration

| Old invocation (any version ≤ v9.0.0-alpha.2) | New invocation (v9.0.0-alpha.3+) |
|---|---|
| `/wf-next <args>` | `/wf-meta next <args>` |
| `/wf-status <args>` | `/wf-meta status <args>` |
| `/wf-resume <args>` | `/wf-meta resume <args>` |
| `/wf-sync <args>` | `/wf-meta sync <args>` |
| `/wf-amend <args>` | `/wf-meta amend <args>` |
| `/wf-extend <args>` | `/wf-meta extend <args>` |
| `/wf-skip <args>` | `/wf-meta skip <args>` |
| `/wf-close <args>` | `/wf-meta close <args>` |
| `/wf-how <args>` | `/wf-meta how <args>` |
| `/wf-announce <args>` | `/wf-meta announce <args>` |

### Notes

- **PR-4 still pending.** Collapses the `/wf` lifecycle (13 stage commands like `/wf-shape`, `/wf-slice`, `/wf-plan`, `/wf-implement`, `/wf-verify`, `/wf-review`, `/wf-handoff`, `/wf-ship`, `/wf-retro`, plus the 4 augmentation/perf commands `/wf-instrument`, `/wf-experiment`, `/wf-benchmark`, `/wf-profile`). Once PR-4 lands, the only remaining top-level `/wf-*` slash commands will be `/wf-quick`, `/wf-meta`, `/wf`, and `/wf-design`.
- **Why a 9.0.0-alpha.3 bump.** Same shim-removal break-the-surface pattern as alpha.1 and alpha.2. Pre-release tag stays `alpha` until PR-4 lands.

## [9.0.0-alpha.2] - 2026-05-04

### Removed (BREAKING)

- **All 10 standalone `/wf-X` commands rolling under `/wf-quick` are deleted** (PR-2 of `ROUTER-MIGRATION-PLAN.md`). The deleted commands are:
  - `/wf-quick`, `/wf-rca`, `/wf-investigate`, `/wf-discover`, `/wf-hotfix`, `/wf-update-deps`, `/wf-docs`, `/wf-refactor`, `/wf-ideate`, `/wf-intake`.
- **Each command's body is now a reference under `skills/wf-quick/reference/<key>.md`.** The `/wf-quick` skill at `skills/wf-quick/SKILL.md` is the single entry point; it parses the first positional token as a sub-command key, loads the matching reference body, and follows it verbatim.
- **No shims.** Mirroring v9.0.0-alpha.1's break-the-surface posture for `/review`, the legacy `/wf-X` slash commands are gone. Typing them returns "command not found." Migration table below.
- **8 stale `.codex-generated/skills/wf-{quick,rca,hotfix,update-deps,docs,refactor,ideate,intake}/` mirrors deleted.** They reflected the legacy command surface; the Codex generator update (PR-5 of the router migration) will emit one Codex skill per router instead.

### Changed

- **Skill-mode dispatch for the 10 sub-commands.** `/wf-quick <key> <args>` is the single user-facing entry point. The first positional token must be one of: `quick`, `rca`, `investigate`, `discover`, `hotfix`, `update-deps`, `docs`, `refactor`, `ideate`, `intake`. Bare `/wf-quick` renders the menu instead of picking a default. There is no implicit "first arg = slug" mode (mirroring `/review`'s strict dimension-or-`sweep` parsing).
- **No `sweep` mode for `/wf-quick`.** The 10 sub-commands are orthogonal entry points (root-cause analysis ≠ ideation ≠ dependency upgrade), not different lenses on a shared target. The `aggregates` field in `skills/wf-quick/router-metadata.json` is intentionally empty; there is no parallel sub-agent dispatch path. Only `/review` has sweeps.
- **Cross-references rewritten.** Every internal slash invocation referencing the 10 deleted commands (in remaining `commands/wf-*.md` files, `README.md`, and the relocated reference bodies themselves) was rewritten in lockstep: `/wf-rca` → `/wf-quick rca`, `/wf-intake` → `/wf-quick intake`, etc. The `scripts/relocate-wf-quick.mjs` rewriter is idempotent (path-boundary lookbehind avoids corrupting `skills/wf-quick/...` paths; "already-rewritten key" lookahead avoids `/wf-quick quick quick`) and is kept in tree as the audit trail.
- **`scripts/migrate-review.mjs` renamed to `scripts/migrate-router.mjs` and parameterized by `--router <key>`.** The PR-1 manifest builder for `/review` now serves both routers and is reusable for PR-3/PR-4. Default `--router` is `review` for backward compat.
- **`scripts/verify-routing-resolution.mjs` resolves skill-mode routers.** When `commands/<router>.md` does not exist (the post-v9 shape), the verifier loads `skills/<router>/SKILL.md` instead. Defaults `tests/<router>-fixtures.json` for non-`review` routers.
- **`scripts/verify-router-migration.mjs` orphan scan extended.** Adds a `/wf-{quick,rca,investigate,discover,hotfix,update-deps,docs,refactor,ideate,intake}` legacy-pattern. Two negative lookaheads prevent false positives: a `/` lookahead skips path strings like `skills/wf-quick/reference/`, and a `\s+KEYS\b` lookahead skips the v9 dispatch form `/wf-quick rca`. `SKILL.md` is added to the file allowlist (skill manifests are descriptive documentation, not callsites). Both routers + the orphan scan PASS in CI on the migrated branch.
- **New script `scripts/relocate-wf-quick.mjs`.** One-shot relocator (Phase 1 moves command bodies to `skills/wf-quick/reference/`; Phase 2 walks the plugin tree and rewrites external cross-refs). Kept as audit trail like `rewrite-review-refs.mjs`.

### Added

- **`tests/wf-quick-fixtures.json`** — 6 routing-resolution fixtures (5 dispatch forms + 1 menu fallback).
- **`skills/wf-quick/{SKILL.md,router-metadata.json,migration-manifest.json}`** + 10 reference bodies under `skills/wf-quick/reference/`.

### Migration

| Old invocation (any version ≤ v9.0.0-alpha.1) | New invocation (v9.0.0-alpha.2+) |
|---|---|
| `/wf-quick <args>` | `/wf-quick quick <args>` |
| `/wf-rca <args>` | `/wf-quick rca <args>` |
| `/wf-investigate <args>` | `/wf-quick investigate <args>` |
| `/wf-discover <args>` | `/wf-quick discover <args>` |
| `/wf-hotfix <args>` | `/wf-quick hotfix <args>` |
| `/wf-update-deps <args>` | `/wf-quick update-deps <args>` |
| `/wf-docs <args>` | `/wf-quick docs <args>` |
| `/wf-refactor <args>` | `/wf-quick refactor <args>` |
| `/wf-ideate <args>` | `/wf-quick ideate <args>` |
| `/wf-intake <args>` | `/wf-quick intake <args>` |

### Notes

- **`intake` placement.** The original `/wf-intake` was Stage 1 of the canonical 10-stage SDLC lifecycle; the underlying reference body still is. Routing it under `/wf-quick intake` is a routing decision per `ROUTER-MIGRATION-PLAN.md`'s decomposition (which grouped 10 standalone entry points under one router), not a semantic re-classification. Stage 1 still kicks off the lifecycle; the slash-form is `/wf-quick intake` instead of `/wf-intake`.
- **PR-3 and PR-4 still pending.** PR-3 collapses `/wf-meta` (10 navigation commands like `/wf-status`, `/wf-resume`, `/wf-sync`, etc.); PR-4 collapses the `/wf` lifecycle (13 stage commands). Both are planned for the v9 alpha line before v9.0.0 stable is cut.
- **Why a 9.0.0-alpha.2 bump and not -beta or -rc.** The shim-removal pattern is identical to v9.0.0-alpha.1 (BREAKING for any caller with macros / muscle memory keyed off the legacy slash). Pre-release tag stays `alpha` because PR-3 and PR-4 will land further breaking changes before v9 is stable.

## [9.0.0-alpha.1] - 2026-05-04

### Removed (BREAKING)

- **All 38 legacy `/review-*` and `/review:*` slash commands are deleted.** PR-1 (v8.32.0) introduced the `/review` router and kept the old commands alive as 10-line redirect shims for backwards compatibility. v9.0.0-alpha.1 removes the shims entirely. The deleted commands are:
  - 7 aggregates: `/review-all`, `/review-architecture`, `/review-infra`, `/review-pre-merge`, `/review-quick`, `/review-security`, `/review-ux`
  - 31 dimensions: `/review:accessibility`, `/review:api-contracts`, …, `/review:ux-copy` (all 31 named under `commands/review/`)
- **`/review` slash command is also deleted.** The router file at `commands/review.md` is gone. All review work is now done by the `review` **skill** at `skills/review/SKILL.md`. Claude Code resolves `/review <args>` to the skill automatically when no command file exists at that path; the skill is also auto-triggered on review/audit requests via its description match.
- **7 curated aggregate reference bodies deleted** (`skills/review/reference/_aggregate-*.md`, ~2,062 lines combined). These were standalone compressed-rubric review prompts (one per aggregate) — `_aggregate-quick.md` had its own 5 "Lenses" condensed-correctness/style/DX/UX/overengineering review, etc. Replaced by parallel sub-agent dispatch (see *Changed* below).
- **All 38 stale `.codex-generated/skills/review-*/` mirrors deleted.** They reflected the legacy command surface; the Codex generator update (PR-5 of the router migration) will emit one `review` skill per router rather than per-dimension.
- **Dead scripts deleted:** `scripts/router-shim.mjs`, `scripts/replay-fixtures.mjs`, `scripts/sdk-smoke.mjs`. Their PR-1 jobs (shim generation, baseline-vs-migrated transcript diff, OAuth smoke check) no longer apply.

### Changed

- **Skill-mode dispatch with parallel sub-agents for sweeps.** The `review` skill (`skills/review/SKILL.md`) is now the single entry point. Two modes:
  - **Single-dimension** — `/review <dimension>` (e.g. `/review security pr 123`): the skill reads `reference/<dimension>.md` and runs the rubric inline. Behavior is the same as v8.32 single-dimension.
  - **Sweep** — `/review sweep <aggregate>` (e.g. `/review sweep architecture worktree`): the skill resolves the aggregate's **composition** (a list of dimension keys) from `router-metadata.json`, then **dispatches one Task sub-agent per dimension in parallel** in a single assistant message. After all sub-agents return, the skill synthesizes their findings — deduplicating by (file:line + root cause), normalizing severity onto the canonical BLOCKER/HIGH/MED/LOW/NIT scale, triaging BLOCKER + HIGH with the user via `AskUserQuestion`, and writing the per-slice review artifacts (`07-review-<slice>-<dimension>.md` per dispatched dimension and `07-review-<slice>.md` for the master verdict) per the v8.30 contract.
  - **Tradeoff:** sweep is more thorough than the v8.32 curated aggregate (each dimension runs its full rubric, not the compressed lens version) but more expensive (N LLM contexts vs one). Use single-dimension when the axis is known; use sweep for defensive breadth.
- **`sweep` keyword replaces `pass`.** v8.32 used `/review pass <aggregate>` to disambiguate aggregate vs dimension on overlapping names (`architecture`, `infra`, `security`). v9.0.0-alpha.1 renames to `/review sweep <aggregate>`, signalling cost (parallel sub-agent dispatch) more honestly.
- **Aggregate compositions are policy data.** `skills/review/router-metadata.json` carries an `aggregates: { <name>: [<dim>, …] }` map; editing the file is how you change which dimensions a sweep dispatches. The verifier rejects compositions that reference unknown dimensions.
- **Compositions match the actual coverage of the deleted aggregate bodies**, not the README descriptions (which had drifted). For example, `quick` is `[correctness, style-consistency, dx, ux-copy, overengineering]` (matches `_aggregate-quick.md`'s 5 Lenses) — not `[correctness, security, testing]` as the old README claimed. The README has been updated to match.
- **Reference body cross-references rewritten.** Instructions inside the dimension reference files previously said things like *"now run `/review-security`"* — body-byte-equal preservation from PR-1 carried this through. Bodies now use the new skill syntax (`/review security`, `/review sweep security`). The body-preservation invariant from PR-1 (each reference body byte-equal to the original command) is **intentionally retired**; the migration manifest tracks current-state hashes for drift detection rather than historical equivalence.
- **`scripts/migrate-review.mjs` simplified.** Now rebuilds `migration-manifest.json` and `router-metadata.json` from current reference content. The PR-1 job of relocating bodies from `commands/` is complete and removed.
- **`scripts/verify-router-migration.mjs` simplified and stricter.** Dropped Check 2 (shim coverage) since shims are gone. Added an **orphan reference scan** that walks every plugin `*.md` (outside the changelog/IDEAS allowlist) and fails CI if any legacy `/review-X` or `/review:X` string remains. The hash-based body integrity check (Check 1) and the metadata sanity check (Check 2 in the new ordering) remain.
- **`scripts/verify-routing-resolution.mjs` simplified and generic.** Dropped the shim-redirect branch (no shims to redirect). Now takes `--router <key>` and loads the router file at runtime so PR-2/3/4 can reuse the script unchanged.
- **`tests/migration-fixtures.json` simplified.** Each fixture now has a single `invocation` + `expectedReferencePath` instead of the PR-1 `old`/`new` pair.
- **`router-metadata.json` schema simplified.** Replaces the PR-1 `shims` array (referencing deleted paths) with `aggregates: [...]` and `dimensions: [...]` lists keyed off the reference filenames.
- **README's "Aggregate bundles" table rewritten** to use `/review pass <aggregate>` syntax. Review domains section reworded to use `/review <dimension>` syntax.

### Added

- **`scripts/rewrite-review-refs.mjs`** — one-off bulk rewriter that performed the body cross-reference migration described above. Idempotent; kept in tree as the audit trail.

### Why a 9.0.0 major bump

Removing the 38 shim commands is an API break for any downstream user with macros, docs, or muscle memory keyed off `/review-*` or `/review:*`. SemVer demands a major-version signal. The `-alpha.1` pre-release tag indicates the v9 line is not yet stable — PR-2 through PR-5 of `ROUTER-MIGRATION-PLAN.md` will land further breaking changes (collapsing `/wf-quick`, `/wf-meta`, and the `/wf` lifecycle) before v9.0.0 stable is cut.

### Migration

| Old invocation (any version ≤ v8.32) | New invocation (v9.0.0-alpha.1+) |
|---|---|
| `/review-all` (pre-v8.32) → `/review pass all` (v8.32) | `/review sweep all` |
| `/review-{architecture,infra,pre-merge,quick,security,ux}` → `/review pass {…}` | `/review sweep {…}` |
| `/review:<dimension>` (31 of them) → `/review <dimension>` (v8.32) | `/review <dimension>` (unchanged from v8.32) |

`architecture`, `infra`, and `security` exist as both a dimension and an aggregate. `/review architecture` resolves to the dimension; use `/review sweep architecture` to reach the aggregate.

## [8.32.0] - 2026-05-04

### Changed

- **`/review` is now a router** (PR-1 of the router-migration plan in `ROUTER-MIGRATION-PLAN.md`). The 7 aggregate review commands (`/review-all`, `/review-architecture`, `/review-infra`, `/review-pre-merge`, `/review-quick`, `/review-security`, `/review-ux`) and the 31 per-dimension review commands (`/review:accessibility` … `/review:ux-copy`) collapse into a single `/review` command backed by reference files in `skills/review/reference/`.
  - **New invocation forms.** `/review <dimension>` runs a per-dimension review (e.g. `/review security pr 123`). `/review pass <aggregate>` runs a multi-dimension aggregate (e.g. `/review pass architecture worktree`). The `pass` keyword disambiguates the three names that exist as both a dimension and an aggregate (`architecture`, `infra`, `security`).
  - **All 38 old commands continue to work as before.** Each old command file at its original path was replaced with a 10-line pinned shim that redirects to the new router invocation. `/review-architecture worktree`, `/review:security pr 123`, etc. invoke the router under the hood. Existing docs, macros, and muscle memory are unaffected.
  - **Body preservation guarantee.** Each reference file's body is byte-equal to the corresponding old command's body. The migrator records each body's SHA-256 in `skills/review/migration-manifest.json`, and `scripts/verify-router-migration.mjs` checks every body and shim frontmatter against that manifest. The check runs in CI on every PR touching `commands/` or `skills/`.
  - **New scripts.** `scripts/migrate-review.mjs` (one-shot relocator), `scripts/router-shim.mjs` (reusable shim generator, adapted from impeccable's `pin.mjs`), `scripts/verify-router-migration.mjs` (Layer 1 static-equivalence verifier), `scripts/replay-fixtures.mjs` (Layer 2 behavioral-equivalence harness using the Claude Agent SDK).
  - **GitHub Action.** `.github/workflows/verify-router-migration.yml` runs the verifier on every PR.
  - **Rationale.** Generalizes the `wf-design` consolidation already shipped in v8.27 to the rest of the plugin's command surface. PR-1 replaces 38 user-facing slash commands with 1 router + 38 thin shims. Subsequent PRs (per the migration plan) collapse `/wf-quick`, `/wf-meta`, and `/wf` lifecycle commands the same way. End-state surface drops from ~73 user-invocable commands to ~5 routers + thin shims; users with old muscle memory keep working unaffected via the shims.

### Why

Slash-menu pollution was load-bearing pain: 73 sdlc-workflow commands shared the global `/`-namespace alongside every other plugin's commands, each one auto-loaded into context every session. The impeccable plugin proved the router pattern (1 trigger surface, references loaded on demand, redirect shims for backwards compat); `wf-design` shipped the same pattern in this plugin at v8.27. PR-1 is the second router (and the larger payoff per PR — 38 → 1 vs wf-design's 22 → 1). The migration is provably non-semantic at the body level; the verifier reduces to byte-comparison against a recorded manifest.

## [8.31.0] - 2026-05-04

### Changed

- **No-optional-artifacts policy across the lifecycle.** Every stage's preamble table row historically titled `Optional inputs` was renamed to **`Conditional inputs (mandatory when present)`** across `wf-slice`, `wf-plan`, `wf-implement`, `wf-verify`, `wf-review`, `wf-handoff`, `wf-ship`, and `wf-retro`. A uniform new bullet was added to each command's `# Workflow rules` section: *"Conditional inputs are mandatory when present. If any file listed in the Conditional inputs row of this command's preamble exists on disk, you MUST read it and the stage's output MUST honor it as described. Existence is what's optional; consumption is required. Silent omission of a present artifact is a workflow contract violation, not a permitted shortcut."*
- **Per-row consumption text strengthened with explicit MUST language.** Where the prior wording was advisory (e.g., "design brief", "mock fidelity inventory becomes acceptance criteria"), each entry now binds the stage to specific behavior:
  - `wf-implement`: 02b register/color strategy/anti-goals MUST be honored; 02c inventory items MUST be honored as acceptance criteria; 04b signals MUST be added to code; 04c flag/cohort wiring MUST be added; 05c baseline MUST NOT regress; every augmentation MUST be consumed per type.
  - `wf-verify`: 02c mock fidelity inventory MUST be re-verified; 04b signals MUST fire; 04c flag/cohort/metrics MUST work; 05c compare-mode re-run REQUIRED; every augmentation MUST trigger a type-specific re-check.
  - `wf-handoff`: every conditional artifact MUST contribute reviewer-visible context to the handoff package; the handoff is incomplete if any present artifact is omitted.
  - `wf-review`: every present artifact MUST be checked by the relevant review (anti-goals, signals, baselines, augmentation re-checks).
  - `wf-ship`: every augmentation entry MUST get a changelog entry; release notes are incomplete if any augmentation is omitted.
  - `wf-retro`: every design artifact that exists on disk MUST be reflected in the retro.
  - `wf-plan`: 02b visual surface scope and recommended references MUST be reflected in plan steps; 02c plan MUST include explicit steps to honor every mock fidelity inventory item.
- **`wf-slice` now consumes `02c-craft.md`** (was missing entirely from slice's input list — an artifact of the canonical routing assumption that craft happens *after* slice/plan, even though the actual `wf-design` routing lets craft run anytime after `02b-design.md` exists). Slice now binds consumption of both `02b-design.md` AND `02c-craft.md`: distinct states (from 02b) and distinct visual surfaces (from 02c) MUST become slice boundaries, or the master `03-slice.md` `## Slice Strategy` MUST justify any grouping with one sentence per state/surface. Slice still does NOT re-decompose around token choices, motion specs, or implementation details — those remain plan/implement territory.

### Added

- **Scope-creep guardrail in `wf-slice`.** If `02c-craft.md` introduces surfaces or states not present in `02-shape.md` or `02b-design.md`, slice surfaces this as an open question on the master index rather than silently expanding the scope. Matches the existing CRITICAL discipline ("Do not silently broaden scope").

### Why

The "Optional inputs" framing across the lifecycle was overloaded: it meant *the file may not exist on disk*, but said nothing about what to do once it did. In practice the wording allowed silent omission — a stage could see `02c-craft.md` or `04b-instrument.md` on disk, ignore it, and emit a passing artifact that quietly diverged from the visual contract or instrumentation plan. Renaming the row to `Conditional inputs (mandatory when present)` and adding a uniform `# Workflow rules` clause splits the two concerns explicitly: **existence is optional; consumption is required.** This closes a class of contract drift that was hard to detect because no individual stage was technically violating its prior wording — the wording itself was the bug.

### Notes

- This is **not** a breaking change for workflows that lacked these artifacts. Stages without 02b/02c/04b/04c/05c/augmentations on disk behave identically to v8.30.x. The strengthened policy only takes effect when the artifacts are actually present.
- The escape hatch for slicing intent is in the body, not the policy: where multiple states/surfaces share a slice, the master `03-slice.md` `## Slice Strategy` records the per-state/per-surface justification. This converts what would have been silent omission into deliberate, auditable consolidation.
- Two stages were intentionally excluded from the rename: `wf-intake` and `wf-shape` have no Conditional inputs rows (intake is the entry point; shape consumes only intake as a Required input).

## [8.30.1] - 2026-05-03

### Added

- **`wf-implement` now loads design references named in `02b-design.md`.** When the design brief's YAML frontmatter has `recommended-references: [name1, name2, ...]` (e.g., `[colorize, typeset, harden]`), wf-implement resolves each entry to `skills/design/reference/<name>.md` and reads it alongside the brief. The loaded references serve as **read-only design rationale** for implementation judgment — they explain the *why* behind ambiguous contract items (token choices, motion specs, hierarchy rules). They do NOT expand scope: implement still honors the visual contract in `02c-craft.md` exactly. Missing references log a one-line warning and the step continues. Closes a wiring gap from v8.29's design-aware artifact consumption: prior to this version, the brief's "Recommended references" section was produced by `/wf-design shape` but never consumed downstream.

### Fixed

- **`reference/shape.md` typo.** The "Recommended references" template listed `typography.md`, but the actual reference file is `typeset.md`. Briefs generated from the unfixed template would have pointed at a non-existent reference; the v8.30.1 wf-implement load step now warns on this rather than silently ignoring, but new briefs produced from the corrected template won't trigger the warning.
- **`reference/shape.md` mandates frontmatter mirror.** The template now requires the recommended-references list to also appear as a `recommended-references:` YAML frontmatter array in `02b-design.md`, so wf-implement can parse it deterministically rather than scraping markdown bullets.

## [8.30.0] - 2026-05-03

### Changed

- **Per-slice review artifacts.** `wf-review` now writes `07-review-<slice-slug>.md` (master verdict) and `07-review-<slice-slug>-<command>.md` (per-command sub-reviews) instead of a single workflow-wide `07-review.md` and `07-review-<command>.md`. Running review on a second slice no longer overwrites the first slice's review — every reviewed slice keeps its own master verdict and per-command findings on disk.
- **`wf-handoff` aggregates per-slice reviews.** Handoff now requires `07-review-<slice-slug>.md` for *every* slice in scope and STOPs with the offending slice slug(s) listed if any slice's `verdict` is `dont-ship` or has unresolved blockers in frontmatter (`metric-findings-blocker > 0` without a `## Fix Status` resolution). The `refs.review` pointer in `08-handoff.md` frontmatter is replaced by `refs.reviews: [<list>]`.
- **Consumers updated.** `wf-implement` reviews mode reads the slice-scoped review file (and accepts an explicit slice argument); `wf-amend from-review` reads the per-slice file (or aggregates siblings for cross-slice spec errors); `wf-extend from-review` globs every per-slice review since missing-capability findings often span slices; `wf-retro` and `wf-how findings` glob across all per-slice review files; `wf-ship` reads every per-slice review for changelog completeness; `wf-skip review` now writes a slice-scoped stub and requires a resolvable slice slug; `wf-status` matrix and frontmatter `refs.review` updated. README and frontmatter schema reference table updated.

### Why

Each slice review previously **overwrote** `07-review.md` and every `07-review-<command>.md`, because filenames were not slice-scoped (every other stage from `03-slice` through `06-verify` already had `<slice-slug>` in the filename). Multi-slice features that ran review per slice without committing in between lost prior verdicts and triage state, and `wf-handoff` could only see "the most recent review" rather than aggregating across the slices it was about to bundle into one PR. Slice-scoping the filename makes 07 consistent with surrounding stages and lets handoff enforce a per-slice ship gate.

## [8.18.0] - 2026-05-03

### Added

- **`wf-rca` command — read-only root-cause analysis workflow.** Investigates a reported issue using three parallel diagnosis sub-agents (code path investigation, recent change correlation, blast radius), writes a structured RCA artifact at `.ai/workflows/rca-<slug>/01-rca.md` with eleven sections including symptom, scope, investigation summary, root cause (with `file:line` evidence), contributing factors, blast radius, suggested fix shape (1-3 lines of *direction*, not a plan), verification criteria, and confidence ratings for both the root cause and the fix shape. Does NOT write a fix and does NOT switch branches — investigation is strictly read-only. Synthesizes a minimal `02-shape.md` from the RCA so `/wf-plan <slug>` can consume the workflow directory without modification, treating `01-rca.md` as the deeper investigation context. Routing recommendation logic: `impact: critical` + production + medium-or-better confidence + small fix shape -> `/wf-hotfix`; small fix shape (≤3 files, ≤5 steps, no new dependency, no architecture change) -> `/wf-quick`; anything else -> `/wf-plan`; `confidence: low` + `blast-radius: high` -> `human-triage` (escalation, no auto-route). Tripwires (warn-and-continue): low confidence, high blast radius, multiple plausible root causes, concurrent open PR touching the implicated path, same buggy pattern repeating elsewhere. Tripwires record what fired in the artifact; they never block writing the RCA. Recommendation surfaces alternates with priority order; the user makes the final routing call. Distinct from `wf-hotfix` (which diagnoses *and* fixes), the `error-analysis` skill (general RCA toolkit, no workflow integration), and `wf-how` (explanation/Q&A, not investigation).

## [8.17.0] - 2026-04-28

### Added

- **`wf-quick` command — compressed planning workflow for small intentional changes.** Collapses the first five lifecycle stages (intake, shape, design, slice, plan) into a single `01-quick.md` artifact written in one pass, then routes to `/wf-implement` so the standard execute-verify-review-handoff-ship lifecycle takes over from stage 5 onward. Asks at most 2 questions in chat (no `AskUserQuestion`, no separate `po-answers.md` — answers inline into the artifact). Parallel Explore sub-agents gather codebase grounding (files in scope, nearby patterns, reuse candidates, recent churn) and optional web freshness (skipped if the change is purely internal). Design is **never auto-included**; if `--design` is passed it adds 3-5 design notes, otherwise the section records a recommendation to run `/wf-design` as a follow-up when UI surface is touched. Slicing is skipped by definition (single-slice). Tripwires (warn-and-continue, never block): >3 files touched, >5 implementation steps, new external dependency, architectural change, >2 unanswered open questions. When a tripwire fires the plan is still written but a `Tripwire breaches` section records what tripped and recommends `/wf-intake` for the next change. Default branch is `quick/<slug>`; `branch-strategy: none` is honored when the user is mid-task on an existing branch. Artifacts land in `.ai/workflows/quick-<slug>/` with `workflow-type: quick` in the index. Distinct from `wf-hotfix` (incident response, production-branch base, hard scope lock) and `wf-refactor` (behavior-preserving refactoring with test baseline).

## [8.16.0] - 2026-04-28

### Changed

- **Parallel sub-agent dispatch is now the unconditional expectation across all workflow stages.** Removed `(use sub-agents when supported)` headings from `wf-implement`, `wf-retro`, `wf-shape`, `wf-ship`, and `wf-verify`; removed `when supported` qualifiers from the parallel-research footer guidance in `wf-intake`, `wf-shape`, and `wf-slice`; and removed the `(or scan directly if sub-agents are not available)` parenthetical from `wf-design-setup`. The `wf-design-critique` "If sub-agents are not available... complete each assessment sequentially" fallback was deleted entirely; the preceding sentence now requires parallel dispatch as the only path. Both Claude Code and Codex support concurrent sub-agent dispatch — the hedging language was masking that and giving the model permission to serialize parallelizable work.

- **Codex adapter compatibility rule rewritten from defensive fallback to positive directive.** The boilerplate emitted by `scripts/generate-codex-plugin.mjs` for every generated skill no longer says "if delegation is unavailable... perform the review steps locally or sequentially and state that adaptation." The replacement reads: "When the canonical source asks for parallel sub-agents, dispatch them in parallel. Codex supports concurrent sub-agent dispatch; do not serialize work that the source intends to fan out." Regenerating propagated the change to all 67 `.codex-generated/skills/*/SKILL.md` adapters.

### Fixed

- **Generator no longer strips the word `parallel` from skill descriptions.** `sanitizeCodexDescription` previously rewrote `parallel sonnet sub-agent` -> `review worker`, collapsing both the model-name translation and the parallelism qualifier in one substitution. The rewrite now produces `parallel review worker`, preserving the parallel-dispatch intent in Codex frontmatter descriptions while still translating the Claude-only model name.

## [8.15.0] - 2026-04-16

### Fixed

- **`disable-model-invocation: true` missing from 10 command files.** `wf-resume`, `wf-status`, `setup-wide-logging`, and all 7 aggregate review bundle commands (`review-all`, `review-quick`, `review-pre-merge`, `review-security`, `review-architecture`, `review-infra`, `review-ux`) were missing the frontmatter flag. Without it, invoking these commands created isolated model invocations with no access to the current conversation context — meaning `wf-resume` could not see the session it was supposed to resume. All command files now consistently include `disable-model-invocation: true`.

## [8.14.0] - 2026-04-16

### Added

- **`wf-hotfix` command — compressed incident-response workflow.** Six-stage pipeline (brief → diagnose → plan → implement → verify → ship) with a hard scope lock: the plan is capped at 5 steps, changes beyond the identified root cause require explicit approval, and escalation to a full `/wf-intake` workflow is enforced when the fix touches more than 3 files or requires architectural changes. Replaces the 5-round PO interview with at most 3 questions. Always branches from the production/default branch (`hotfix/<slug>`). Parallel Explore sub-agents for root-cause diagnosis and blast-radius mapping. Artifacts land in `.ai/workflows/hotfix-<slug>/` with `workflow-type: hotfix` in the index.

- **`wf-update-deps` command — dependency audit and update workflow.** Scans all package manifests (npm, pip, go.mod, Cargo.toml, pom.xml, pubspec.yaml), runs the package manager's built-in audit commands, then launches parallel web research sub-agents (batched 3–5 packages each) to check latest versions, changelogs, breaking changes, migration guides, and CVEs per dependency. Updates are grouped into four tiers and implemented in order: P0 security (one at a time, commit per package), P1 major-with-migration (one at a time with migration steps), P2 safe-batch (minor/patch in a single commit), Hold (documented with revisit condition). Never mixes tiers in a single commit. Blocked packages are documented without touching application code. Supports `--security-only` and `--audit-only` flags. Artifacts land in `.ai/dep-updates/<run-id>/`.

- **`wf-docs` command — documentation audit and Diátaxis generation.** Four-pass workflow: discover (inventory all markdown, README, API docs, docstrings), audit (parallel sub-agents check each doc for accuracy vs. codebase, Diátaxis quadrant fit, and freshness), plan (gaps grouped by priority: broken P0 → missing P1 → wrong-quadrant P2 → stale P3), generate (invokes the appropriate Diátaxis skill for each planned action). For `slug` mode, reads the workflow's `02-shape.md → ## Documentation Plan` and fulfills it before adding new docs. Supports `--audit-only` flag to stop after planning. Audit artifacts land in `.ai/docs/<run-id>/`; generated docs are written in-place to project paths.

- **`wf-refactor` command — behavior-preserving refactoring with test baseline.** Five-stage pipeline (brief → baseline → plan → implement → verify) built around a non-negotiable constraint: external behavior must be identical before and after. The baseline stage captures the complete ground truth before any code changes — exported API surface, all callers in the codebase, test pass/fail counts, and coverage gaps — in `rf-baseline.md`. The plan stage researches the target refactoring pattern via web search. Implementation executes one step at a time with a per-step green check; if a test that was passing before now fails, the refactoring is fixed, not the test. Verify does a full before/after comparison against the baseline. Routes to `/wf-review <slug> refactor-safety` after passing. Artifacts land in `.ai/workflows/refactor-<slug>/` with `workflow-type: refactor`.

## [8.13.0] - 2026-04-16

### Changed

- **`wf-shape` sub-agent 2, `wf-plan` web research sub-agent — expanded to cover best practices, gotchas, and performance pitfalls.** Both sub-agents previously only checked dependency versions, official docs, and CVEs. Two new research sections added to each: (1) **Implementation best practices** — searches for established patterns, community consensus on how to implement the feature type correctly, anti-patterns on official docs and engineering blogs, relevant RFCs and platform guidelines, and whether the implied approach is idiomatic or considered an anti-pattern in the current ecosystem. (2) **Known gotchas and performance pitfalls** — searches for common performance traps specific to the feature type (re-renders, N+1, layout thrash, bundle size, memory leaks), community "lessons learned" and postmortems, and known library quirks. Merge instructions updated to require that best practices and gotcha findings directly influence acceptance criteria (at shape) and implementation steps (at plan), not just land in `## Freshness Research` as passive records.

## [8.12.0] - 2026-04-16

### Changed

- **`wf-shape` — web search sub-agent now fires by default (opt-out, not opt-in).** The previous gate ("When the shaped spec touches multiple domains") meant Explore sub-agent 2 almost never launched — most features are single-domain. Replaced with explicit opt-out criteria: skip only if ALL five conditions are true (zero new external dependencies, no changes to existing dependency API surface, not security-sensitive, no browser/platform APIs, no external API integrations). When in doubt: always launch. Step 4 instruction updated to reference the new skip criteria rather than the old "if multi-domain" condition.

- **`wf-plan` — web research sub-agent now fires by default (opt-out, not opt-in).** The previous top-level "Do not spin up sub-agents for trivial or single-file work" gate was being applied too broadly, causing the web research agent to be skipped unless the user explicitly requested it in arguments. Top-level gate changed to "skip criteria are per-agent and intentionally narrow — do not apply a blanket trivial exemption." Web research sub-agent section now opens with "Launch this sub-agent for every slice" and lists narrow opt-out conditions: pure refactoring with no dependency changes, config/env-only changes, or text/copy/i18n changes only. Explicit "Do NOT skip because the slice feels small" rule added.

## [8.11.0] - 2026-04-16

### Changed

- **`wf-plan` Explore sub-agent 1 — reuse scan added.** Before planning new implementations, Explore sub-agent 1 now searches the wider codebase for existing utilities and capabilities that partially or fully cover what the slice needs to build. For each slice goal and scope, it greps for keywords, type names, and domain terms across the full codebase; searches for similar logic (data transformations, validation, API wrappers, error handling, business rules); and looks for base classes, mixins, or higher-order functions that could be composed rather than reimplemented. Each candidate is reported with file:line, description, match quality, and a recommendation: reuse as-is / reuse with modification / extract into shared utility / implement fresh. Explicit "No reuse candidates found" required if nothing is found. Per-slice plan template updated with a `## Reuse Opportunities` section between `## Current State` and `## Likely Files / Areas to Touch`.

## [8.10.0] - 2026-04-16

### Added

- **`wf-how` command — five-mode question-answering and research system.** Standalone command that answers questions about the codebase, workflow artifacts, and external research topics without advancing workflow state. Routes automatically across five modes based on question signals: Mode A (Quick) — single Explore sub-agent for narrow single-function/file questions; Mode B (Codebase Explain) — 1 agent for simple questions, 2–4 parallel Explore agents + synthesis for complex architectural questions; Mode C (Deep Research) — 6–8 parallel web research agents targeting 200+ sources with a synthesis pass; Mode D (Workflow Explain) — reads target artifact(s) and explains commitments, rationale, and implications; Mode E (Findings Explain) — structured explanation of review and verification findings with root-cause clusters and recommended fix order. Step 0 parses args for explicit flags (`--research`, `--quick`), slug+artifact shortcuts (`<slug> plan`), and natural language signals. Every mode offers a Diátaxis output option (Explanation, Reference, or How-to). Artifacts written to `.ai/workflows/<slug>/90-how-*.md` when a workflow is active, `.ai/research/<topic>-<ts>.md` otherwise.

## [8.9.0] - 2026-04-13

### Added

- **`wf-ideate` command — proactive codebase ideation.** Pre-pipeline utility that scans the codebase with six parallel sub-agents across distinct lenses (code quality & technical debt, performance & scalability, security & privacy, developer experience, feature completeness, architecture & design patterns), then generates 30+ raw improvement candidates. Each candidate is challenged by a mandatory 5-test adversarial filter (real evidence, not already in progress, effort justified, specific enough to intake, right level vs. symptom). Surviving candidates are scored as `(impact_value × feasibility) / effort_value` and ranked. Results are presented via `AskUserQuestion` with multiSelect, and the full ranked+culled list is written to `.ai/ideation/<focus>-<timestamp>.md`. Optional arguments: `[focus-area]` to narrow to a single lens, `[count]` to cap the output list. Inverts the normal flow — surfaces what you might not have thought to ask about, then feeds directly into `/wf-intake`.

## [8.8.0] - 2026-04-14

### Changed

- **`wf-handoff` — aggregate-by-default, no slice argument required.** Redesigned from per-slice to PR-level. Without a slice argument, handoff now reads `03-slice.md` and aggregates all `status: complete` slices on the branch into a single PR description — which is how PRs actually work. Explicit `[slice-slug]` argument retained for the uncommon one-PR-per-slice pattern. `08-handoff.md` frontmatter updated: `slice-slug` (single) replaced by `slice-slugs` (array) and `handoff-mode: aggregate|single-slice`. The `refs.implements` field now lists all per-slice implement artifacts. Routing updated: handoff Option C changed from "next slice" (wrong level) to "implement remaining slices first, then re-run handoff". `next-invocation` no longer includes a slice.

- **`wf-ship` — slug-level only, slice argument removed.** Ship operates on the PR and branch — never on a slice. The `[target-or-slice]` second argument is replaced with `[environment]` (optional override for deployment target, e.g. `staging`, `eu-west`). `slice-slug` removed from `09-ship.md` frontmatter; `environment` field added. Option E ("next slice") removed from adaptive routing — if more slices remain, that decision belongs at the review/handoff level, not ship. Prerequisite check tightened: `08-handoff.md` with `status: complete` is now required (was "recommended"). Task metadata updated to remove slice reference.

- **`wf-review` — routing updated to match handoff/ship changes.** Option A now routes to `/wf-handoff <slug>` (no slice), with explicit guidance that handoff should run after all intended slices are complete. Option C routes to `/wf-ship <slug>`. Header table `Next` field updated with correct invocations for all four paths.

## [8.7.0] - 2026-04-13

### Added

- **`wf-amend` command** — Spec correction utility. Corrects the *definition* of existing slices — goal, acceptance criteria, scope boundaries, or fundamental approach — without overwriting completed work. Three source modes: `from-review` (extracts spec errors from `07-review.md` findings), `from-retro` (extracts corrections from `10-retro.md`), or manual. Creates versioned amendment artifacts (`02-shape-amend-<N>.md`, `03-slice-<slug>-amend-<N>.md`) alongside originals. Tracks what changed vs. the original and what implementation work is still valid. Routes to `wf-plan` directed-fix mode for the corrected plan. Distinct from `wf-extend` (new scope) and `wf-implement` (bug fixes).

- **`wf-extend` command** — Scope expansion utility. Adds net-new slices to any workflow — in-progress or completed — without modifying existing slice files or any `status: complete` entries. Three source modes: `from-review` (extracts missing-capability findings from `07-review.md`), `from-retro` (extracts follow-up work from `10-retro.md`), or general (user describes new scope). Runs a focused 4–8 question discovery interview, confirms proposed slices, then appends new `03-slice-<new-slug>.md` files and updates the master `03-slice.md` non-destructively (extension round tracking, dependency ordering, insertion position). Routes to `wf-plan` for new slices.

### Changed

- **`wf-review` — adaptive routing extended with amend and extend options.** Two new routing options added to the post-review decision tree: Option E (`/wf-extend <slug> from-review`) for when findings reveal missing capability rather than broken code; Option F (`/wf-amend <slug> from-review`) for when findings reveal the spec itself was wrong. Both options also added to the `## Recommended Next Stage` template in `07-review.md`. Header table updated to surface all four next-command possibilities.

## [8.6.0] - 2026-04-13

### Changed

- **`wf-announce` — Diátaxis integration, channel formatting, doc linking.** Three additions: (1) New Step 2 checks `08-handoff.md → ## Documentation Changes` for existing docs and `02-shape.md` frontmatter for planned-but-missing docs, then invokes the appropriate Diátaxis skill (`how-to-guide-writer`, `reference-writer`, `tutorial-writer`, `explanation-writer`, `readme-writer`) before drafting — so announcements always have docs to link to. (2) Audience question now paired with a channel question (Slack/chat, Email, GitHub Release, wiki/Notion) that shapes tone and length. (3) Each announcement draft now includes a Docs section linking to generated/existing docs, plus channel-specific formatting rules (Slack = 5–8 lines + emoji ok, Email = prose + headers, GitHub Release = markdown + code blocks, wiki = full structured format).

## [8.5.0] - 2026-04-13

### Changed

- **`wf-review` — broader, smarter review command selection.** Two fixes: (1) `reliability` was present as a command file but had no signal mapping and would never be selected — now always included for backend source changes alongside `testing` and `maintainability`. (2) Selection logic shifted from "detect patterns in the raw diff" to "reason from what the feature does using shape and slice artifacts" — features described as async, data-mutating, or API-surface-changing now trigger the right commands even when the diff text doesn't contain the specific keywords. Max raised from 12 to 15. Added explicit "when in doubt, include" rule to invert the default from exclusion to inclusion.

## [8.4.0] - 2026-04-13

### Changed

- **`wf-shape` — descriptive 20-question discovery framework.** Questions are not hardcoded — the agent generates them dynamically based on the specific feature from intake. The framework defines *what to ask about* in each round (what it does, how it behaves, what it looks like, what can go wrong, where the boundaries are) and *how to construct good questions* (feature-specific, impartial options, building on earlier answers). Later rounds adapt based on answers from earlier rounds.

- **`wf-slice` — descriptive discovery phase (4–8 questions).** Replaced one-liner "ask a small set of questions" with descriptive guidance covering delivery order preferences, slice granularity, rollout coupling, and scope cuts. Questions generated dynamically from the shaped spec.

- **`wf-plan` — descriptive discovery phase (8–12 questions).** Added user interview before writing new plans (skipped in review-and-fix modes). Covers implementation approach tradeoffs, sequencing decisions, test strategy, and risk/unknowns — all grounded in sub-agent codebase findings.

## [8.3.0] - 2026-04-13

### Changed

- **`wf-shape` — 20-question feature discovery phase.** Replaced the vague "mandatory-question stage" with a descriptive framework for a 20-question interview using AskUserQuestion across 5 rounds of 4. Questions are not hardcoded — the agent generates them dynamically based on the specific feature from intake. The framework defines *what to ask about* in each round (what it does, how it behaves, what it looks like, what can go wrong, where the boundaries are) and *how to construct good questions* (feature-specific, impartial options, building on earlier answers). Later rounds adapt based on answers from earlier rounds.

## [8.2.0] - 2026-04-12

### Added

- **`wf-announce` command** — Post-ship communication utility. Generates stakeholder-facing announcements tailored by audience (engineering, product, users) from workflow artifacts. Pulls from `08-handoff.md` and `09-ship.md` to draft plain-language, jargon-free copy with distinct voice and structure per audience: technical details and rollback plans for eng, business value and metrics impact for product, benefit-oriented what's-new for users. Writes `announce.md` to the workflow directory. Includes writing rules (active voice, no filler, specific over vague, scannable formatting) and audience selection via AskUserQuestion.

## [8.1.0] - 2026-04-12

### Added

- **`wf-sync` command** — Reality reconciliation for workflows. Cross-references all code files, test files, branches, PRs, and dependencies mentioned in workflow artifacts against the actual codebase state. Produces a `00-sync.md` sync report with health rating (in-sync / minor-drift / significant-drift / stale), per-category status tables, drift details, and recommended actions. Especially valuable mid-flight (stages 4–7) when long-running workflows can go stale from teammate merges, library releases, or config changes.

- **`wf-validate` hook** (PreToolUse: Write) — Structural integrity gate for workflow files. Validates every write to `.ai/workflows/` before it happens:
  - Slug stability: frontmatter `slug` must match the workflow directory name
  - Required fields: `schema` (must be `sdlc/v1`), `type`, and `slug` must be present
  - Stage file naming: must follow `NN-stagename.md` convention (with support for substages like `02b-design.md` and utility files like `risk-register.md`)
  - Blocks non-conforming writes with structured error messages fed back to Claude for self-correction

### Changed

- Hook count: 3 → 4 (added PreToolUse alongside existing SessionStart, PostToolUse, PreCompact)
- Lifecycle command count: 18 → 20 (added wf-sync; wf-validate is a hook, not a command, but the total reflects the new sync command plus the count correction for previously uncounted wf-skip and wf-amend stubs)

## [8.0.0] - 2026-04-12

### Added — Design quality system (5 commands + 14 skills + 13 reference files)

Based on [impeccable-style-universal](https://impeccable.style) v2.1.1 by Anthropic (Apache 2.0), adapted for the SDLC workflow pipeline.

#### 5 Design Commands (namespaced under `wf-design:`)
- **`wf-design`** — top-level design brief command. Discovery interview + UX strategy → `02b-design.md` artifact. Slots between shape (stage 2) and slice (stage 3) in the pipeline. Includes codebase exploration sub-agent for existing design system, component library, and tech stack discovery.
- **`wf-design:setup`** — one-time design context setup. Gathers brand personality, audience, aesthetic direction, accessibility requirements. Writes `.impeccable.md` to project root. All design commands and skills require this context.
- **`wf-design:critique`** — scored UX review using Nielsen's 10 heuristics (0-40 scale), cognitive load assessment, persona-based testing, and automated anti-pattern detection via `npx impeccable`. Produces `06b-critique.md` with prioritized `/design-*` skill recommendations.
- **`wf-design:audit`** — scored technical quality audit across 5 dimensions (accessibility, performance, theming, responsive, anti-patterns) on a 0-20 scale with P0-P3 severity ratings. Produces `06c-audit.md`.
- **`wf-design:extract`** — design system extraction: identifies reusable components, design tokens, and patterns, then extracts, enriches, and migrates to a shared design system.

#### 14 Design Skills (composable refinement tools)
- **`design-bolder`** — amplify bland designs with more visual impact
- **`design-quieter`** — tone down aggressive designs to refined sophistication
- **`design-colorize`** — add strategic color to monochromatic interfaces
- **`design-typeset`** — fix typography hierarchy, font choices, readability
- **`design-layout`** — improve spacing, visual rhythm, and composition
- **`design-animate`** — add purposeful animations and micro-interactions
- **`design-delight`** — add moments of joy, personality, and polish
- **`design-clarify`** — improve UX copy, error messages, labels, instructions
- **`design-distill`** — strip designs to their essence, remove complexity
- **`design-harden`** — production-ready: error handling, i18n, edge cases, onboarding
- **`design-optimize`** — diagnose and fix UI performance issues
- **`design-adapt`** — make designs responsive across devices and contexts
- **`design-overdrive`** — push interfaces past conventional limits (shaders, spring physics, 60fps)
- **`design-polish`** — final quality pass: alignment, spacing, consistency, micro-details

#### 13 Design Reference Files (bundled in `reference/design/`)
- `design-guidelines.md` — core design principles, anti-patterns, AI slop detection, Context Gathering Protocol
- `typography.md`, `color-and-contrast.md`, `spatial-design.md`, `motion-design.md`, `interaction-design.md`, `responsive-design.md`, `ux-writing.md` — deep reference material for each design dimension
- `craft.md`, `extract.md` — workflow reference for build and extraction flows
- `cognitive-load.md`, `heuristics-scoring.md`, `personas.md` — evaluation frameworks for critique

#### Architecture
- **Commands** produce SDLC artifacts with YAML frontmatter (workflow stages)
- **Skills** modify code directly without workflow ceremony (composable refinement)
- **critique and audit** generate ordered action plans dispatching design skills by name
- **Pipeline integration**: `wf-intake → wf-shape → wf-design → wf-slice → wf-plan → wf-implement → [design-* skills] → wf-design:audit → wf-design:critique → [design-* fixes] → design-polish → wf-verify → ...`

### Changed
- Plugin description updated to reflect 18 lifecycle commands and 25 skills
- Added design, ux, accessibility, typography, responsive keywords

## [7.12.0] - 2026-04-12

### Added — `wf-resume` context recovery command
- **`wf-resume`** — new command that reads the full workflow trail (all stage files + `po-answers.md`) and distills it into a dense ~500-word context brief for resuming after a break, onboarding a sub-agent, or recovering context in a new session.
  - Reads every existing stage file's frontmatter and body, extracting: key decisions, acceptance criteria status, deviations, test results, open findings, blockers
  - Synthesizes `po-answers.md` into only the decisions that constrain future work (discards superseded decisions)
  - Checks branch state and warns if user is on wrong branch
  - Builds slice progress matrix if sliced
  - Strict token budget: ~200 words for early workflows, up to 600 for complex multi-slice workflows with review findings
  - Writes `90-resume.md` as a persistent artifact sub-agents can reference
  - Chat output IS the brief — no preamble, no footer, maximum signal density
  - Unlike `wf-next` (reads only index, returns next command) and `wf-status` (reads indexes across workflows, renders dashboard), `wf-resume` reads ALL artifacts in one workflow and distills the full decision history
- Plugin description updated to reflect 13 lifecycle commands.

## [7.11.0] - 2026-04-11

### Added — `wf-status` dashboard command
- **`wf-status`** — new read-only command that renders a grouped dashboard across all workflows. No side effects, no artifacts written.
  - **Dashboard mode** (`/wf-status`): Globs all `.ai/workflows/*/00-index.md`, parses frontmatter, groups workflows into Active / Blocked / Completed tables with slug, title, stage, status, slice, last updated, next command. Includes staleness detection (>7 days), branch summary for dedicated-branch workflows, and quick-actions section.
  - **Detail mode** (`/wf-status <slug>`): Single-workflow deep view with stage progress table (✓/→/✗/· per stage), slice progress matrix (plan through ship per slice), key metrics (files changed, review findings, acceptance criteria, interactive checks), open questions, branch info with mismatch warnings, and next-step options.
- Plugin description updated to reflect 12 lifecycle commands (10 stages + wf-next + wf-status).

## [7.10.0] - 2026-04-11

### Added — dev-browser as preferred web verification tool
- **`wf-verify`** — web verification now uses a prioritized tool chain: (1) `dev-browser` (preferred — sandboxed Playwright, persistent pages, `page.snapshotForAI()`, screenshots to `~/.dev-browser/tmp/`), (2) Chrome MCP tools (`mcp__claude-in-chrome__*`) as fallback, (3) Playwright directly if configured. Includes installation prompt if dev-browser is not available and the project is a web app.
- **`wf-verify`** — web verification section includes complete dev-browser usage patterns: heredoc scripts, persistent named pages, `--headless` vs `--connect` modes, AI-friendly DOM snapshots.
- **`wf-shape`** — exploration sub-agent now checks for `dev-browser` availability and recommends installation for web projects.
- **`wf-plan`** — test infrastructure sub-agent now checks for `dev-browser` and Chrome MCP tools, reports gaps for web projects.
- All three commands replace vague "agent-browser/dev-browser" references with concrete tool detection and usage patterns.

## [7.9.0] - 2026-04-11

### Added — Interactive & visual verification (human-in-the-loop testing)
- **`wf-shape`** — new `## Verification Strategy` section in the shape template classifying each acceptance criterion as `automated`, `interactive`, or `manual`. Interactive criteria must specify platform, tool, and evidence capture method.
- **`wf-shape`** — exploration sub-agent 1 now discovers interactive verification tooling: E2E frameworks (Playwright, Maestro, Detox, Cypress), device tooling (adb, emulators), browser automation (chrome MCP tools, agent-browser/dev-browser), screenshot/visual regression infrastructure, dev server scripts, and QA checklists.
- **`wf-shape`** — acceptance criteria template now requires verification method classification per criterion.
- **`wf-plan`** — test infrastructure sub-agent now discovers interactive verification tooling and maps it to acceptance criteria from the shape's verification strategy.
- **`wf-plan`** — `## Test / Verification Plan` template split into automated checks and interactive verification sections with per-criterion platform, tool, steps, evidence capture, and pass criteria.
- **`wf-verify`** — replaced narrow "UI & Accessibility" sub-agent with comprehensive "Interactive & Visual Verification" sub-agent covering:
  - **Web**: Playwright / browser automation — start dev server, navigate, interact, screenshot, read screenshot, check console/network
  - **Android**: adb / Maestro — build, install, launch, run flows, screencap, read screenshot, check logcat
  - **iOS**: xcrun simctl / XCUITest / Detox — build, screenshot, run existing test suites
  - **CLI**: run commands, capture stdout/stderr, verify output format
  - **Desktop**: automation tools, screenshot capture
  - **Evidence protocol**: screenshot per criterion, stored in `.ai/workflows/<slug>/verify-evidence/`, referenced in report
- **`wf-verify`** — template gains `## Interactive Verification Results` section with per-criterion evidence chain (tool, steps, screenshot path, observation, result).
- **`wf-verify`** — frontmatter gains `metric-interactive-checks-run`, `metric-interactive-checks-passed`, `evidence-dir` fields.

## [7.8.0] - 2026-04-11

### Changed — Extensive sub-agent exploration playbooks across the pipeline
- **`wf-shape`** — replaced vague 3-line sub-agent instructions with detailed exploration playbook:
  - Explore sub-agent 1: 5 sections (directory/module structure, existing patterns/conventions, integration surfaces, data flow, test structure) each with 3–5 specific investigation items
  - Explore sub-agent 2: 4 sections (dependency versions/compatibility, library documentation/patterns, security advisories, ecosystem context) each with 3–4 specific items
- **`wf-plan`** — replaced vague single-plan instructions with 4 detailed sub-agent playbooks:
  - Explore sub-agent 1 (Affected Code Deep Dive): files/modules, call graph/dependency chain, existing patterns, integration surfaces
  - Explore sub-agent 2 (Second Domain): domain-specific structure, cross-domain contract — launched only when slice crosses domain boundaries
  - Explore sub-agent 3 (Test Infrastructure): framework/config, existing coverage, test helpers, test patterns
  - Web research sub-agent: dependency freshness, API/library patterns, security/known issues
  - Enhanced parallel plan mode with specific cohesion check items (shared files, migrations, test fixtures, API contracts, config)
- **`wf-implement`** — replaced vague 3-line pre-implementation check with 2 detailed sub-agent playbooks:
  - Explore sub-agent 1 (Pre-Implementation Codebase Verification): plan drift detection, current state verification, convention verification
  - Explore sub-agent 2 (Dependency & API Freshness): dependency state, cross-service state — launched only when external dependencies involved
- **`wf-verify`** — replaced vague 4-line sub-agent list with 4 detailed functional sub-agent playbooks:
  - Functional sub-agent 1 (Static Analysis & Build): lint/format, type checking, build verification with specific commands per ecosystem
  - Functional sub-agent 2 (Test Execution): unit tests, integration tests, coverage — with targeted then full-suite strategy
  - Functional sub-agent 3 (UI & Accessibility): visual verification, accessibility checks — launched only for frontend changes
  - Web research sub-agent 4 (Freshness Impact): dependency drift, known issues — launched only when external deps could affect tests
- **`wf-ship`** — replaced vague 3-line sub-agent list with 3 detailed sub-agent playbooks:
  - Web research sub-agent 1 (Deployment Target & Platform Status): platform health, version requirements, breaking changes
  - Web research sub-agent 2 (Dependency Security & Advisories): CVEs since implementation, known issues affecting release
  - Explore sub-agent 3 (CI/CD & Release Infrastructure): CI config, release scripts, rollback capability
- **`wf-retro`** — replaced vague 3-line sub-agent list with 3 detailed analysis sub-agent playbooks:
  - Analysis sub-agent 1 (Implementation & Verification Friction): plan drift, verification effectiveness, time/iteration analysis
  - Analysis sub-agent 2 (Review & Handoff Quality): findings analysis, handoff completeness, communication gaps
  - Explore sub-agent 3 (Repo Infrastructure Improvement): CLAUDE.md/AGENTS.md gaps, hook/automation opportunities, test/CI gaps

## [7.7.0] - 2026-04-03

### Added — PreCompact hook and stage-boundary compaction guidance
- **`hooks/scripts/pre-compact.sh`** — PreCompact hook that fires before every context compaction. Reads active workflow state from `00-index.md` (slug, stage, slice, branch, progress, open questions, next command) and outputs plain-text instructions telling the compaction model what to preserve in the summary.
- **Stage-boundary compact recommendations** in adaptive routing for tier 1 transitions:
  - `wf-plan` → implement: compact recommended (planning research is noise for coding)
  - `wf-implement` → verify: compact recommended (debugging/file exploration is noise for testing)
  - `wf-implement(reviews)` → re-verify/re-review: compact recommended (fix context is noise)
  - `wf-review` → implement(reviews): compact recommended (dispatch chatter is noise for fixing)
  - `wf-review` → next slice: compact recommended (previous slice lifecycle is noise)
  - `wf-verify` → review: compact if lengthy (test output is noise for review dispatch)
- **`hooks/hooks.json`** updated with PreCompact event registration (10s timeout, matches all triggers)

### Changed
- 5 commands gain "Compact recommended" annotations on routing options: `wf-plan`, `wf-implement`, `wf-verify`, `wf-review`

## [7.6.0] - 2026-04-03

### Added — Code Simplification review command (ported from built-in `/simplify`)
- **`review/code-simplification`** — new review command covering three simplification lenses:
  - **Lens 1: Code Reuse** — flags new code that duplicates existing utilities, helpers, or patterns in the codebase
  - **Lens 2: Code Quality** — flags redundant state, parameter sprawl, copy-paste duplication, leaky abstractions, stringly-typed code, dead code, unnecessary comments
  - **Lens 3: Efficiency** — flags unnecessary work, missed concurrency, hot-path bloat, no-op updates, TOCTOU anti-patterns, memory leaks, overly broad operations
- **Report-only** — unlike the built-in `/simplify` which auto-fixes, this command diagnoses and reports. Fixes route through `/wf-implement`.
- **Always dispatched by `wf-review`** — added to the core set alongside `correctness` and `security` (minimum 3 commands, up from 2)
- **Always dispatched by `wf-review`** — added to the core set alongside `correctness` and `security` (minimum 3 commands, up from 2)
- **AskUserQuestion triage gate on ALL review findings** — wf-review gains Step 4b after aggregation: ALL deduplicated findings (from every review command) are presented via AskUserQuestion. BLOCKER/HIGH presented individually (Fix/Defer/Dismiss), MED as multi-select batch, LOW/NIT listed in report only. Triage decisions recorded in master `07-review.md` and drive recommendations.
- **Manual re-triage** — `/wf-review <slug> triage` re-reads `07-review.md`, presents only `deferred` and `untriaged` findings via AskUserQuestion, updates decisions in-place. Use to revisit deferred decisions at any point.

### Changed
- `wf-review` gains `triage` mode as second argument (`/wf-review <slug> triage`)
- `wf-review` gains Step 4b (triage gate) between aggregation and verdict writing — applies to ALL findings
- `wf-review` master `07-review.md` template gains `## Triage Decisions` section and deferred/dismissed categories in recommendations
- `wf-review` Step 2 selection: core set now includes `code-simplification` (always dispatched)
- `wf-review` minimum commands: 2 → 3
- `wf-review` config/docs-only exception drops `code-simplification`; test-only exception keeps it
- Review command count: 30 → 31

## [7.5.0] - 2026-04-03

### Added — PostToolUse hook for auto-staging during implement (D6)
- **`hooks/scripts/auto-stage.sh`** — PostToolUse hook that auto-stages files after every Write/Edit during implement stage
- Activates only when an active workflow has `current-stage: implement` AND `branch-strategy: dedicated` or `shared`
- Fast bail-outs: opt-out flag (`.ai/.no-auto-stage`), no workflows dir, missing tools (yq/jq/git), no file path, workflow artifact files excluded
- Best-effort staging — never blocks file writes (exit 0 always)
- **`hooks/hooks.json`** updated with PostToolUse matcher for `Write|Edit` (5s timeout)

## [7.4.0] - 2026-04-03

### Changed — Standardize PO questions via AskUserQuestion (D5)
- **`wf-intake`**: Branch strategy and appetite questions now use AskUserQuestion with structured options (dedicated/shared/none, small/medium/large). Freeform chat retained for requirements, constraints, and acceptance criteria.
- **`wf-shape`**: Risk tolerance question uses AskUserQuestion (conservative/balanced/move-fast) when risk is unclear. Freeform chat retained for behavior, acceptance criteria, and non-goals.
- **`wf-ship`**: Rollout strategy (immediate/staged/canary/feature-flag), merge strategy (rebase/squash/merge-commit), and go/no-go decision all use AskUserQuestion. Freeform chat retained for environment details and rollback tolerance.
- **All 11 commands**: Workflow rule updated from "Prefer AskUserQuestion" to explicit guidance — use AskUserQuestion for multiple-choice, freeform chat for open-ended. Each command's rule text is tailored to its specific question types.

## [7.3.0] - 2026-04-03

### Added — SessionStart hook for workflow discovery (D3)
- **`hooks/hooks.json`** — plugin hook registration for SessionStart event
- **`hooks/scripts/workflow-discovery.sh`** — bash script that scans `.ai/workflows/*/00-index.md` for active workflows at session start
- Outputs compact summary injected into Claude's context via `systemMessage`:
  - Slug, title, current stage, status, selected slice
  - Branch name with correct/wrong branch detection (compares git HEAD to workflow's `branch` field)
  - PR URL if exists
  - Recommended next command
  - Open questions if any
- Handles multiple active workflows, completed/abandoned filtering, missing directories, malformed frontmatter
- Silent (no output) when no active workflows exist
- Pure bash implementation — no `yq` or external YAML parser required
- 10-second timeout to keep session start fast

## [7.2.0] - 2026-04-03

### Added — Task-based progress tracking (D1)
- **6 commands now use TaskCreate/TaskUpdate** for structured progress tracking visible in the CLI spinner:
  - `wf-implement` (normal): creates tasks from plan step-by-step items with dependency chains where steps are sequential
  - `wf-implement` (reviews): creates tasks from review findings (BLOCKER/HIGH/MED), each with findingId and severity in metadata
  - `wf-verify`: creates tasks for each check (lint, typecheck, tests) and acceptance criterion, with integration tests blocked by unit tests
  - `wf-review`: creates tasks for each dispatched review command (independent/parallel), aggregation blocked by all dispatches
  - `wf-handoff`: creates a strict sequential chain (read artifacts → summary → docs → push → PR → write artifact), inapplicable tasks deleted
  - `wf-ship`: creates the full merge sequence chain (rollout questions → freshness → readiness → go/no-go → rebase → CI → merge → cleanup → write artifact), failures halt the chain via blockedBy
- **Dependency tracking** with `addBlockedBy`: sequential steps are chained so downstream tasks stay blocked if a step fails. Independent steps (review findings, review commands) have no dependencies and can be worked in any order.
- **Metadata convention**: all tasks carry `{ slug, stage, slice }` plus stage-specific fields (`findingId`, `severity`, `command`), enabling future cross-workflow querying
- **Failed items recorded, not hidden**: when a step fails, its description is updated with the failure reason before marking completed. Inapplicable items use `TaskUpdate(status: "deleted")`

### Changed
- `wf-implement` step sequence renumbered (12 → 13 steps in normal mode, 6 → 7 steps in reviews mode)
- `wf-verify` step sequence renumbered (9 → 10 steps)
- `wf-handoff` step sequence renumbered (7 → 10 steps)
- `wf-ship` step sequence renumbered (9 → 10 steps)
- `wf-review` gains `# Task Tracking` section between chat return contract and Step 1

## [7.1.0] - 2026-04-02

### Added — Diátaxis documentation framework integration
- **7 Diátaxis skills absorbed** from the diataxis plugin:
  - `diataxis-doc-planner` — classifies docs into Diátaxis quadrants, proposes docs map and writing order
  - `tutorial-writer` — learning-oriented step-by-step lessons for beginners
  - `how-to-guide-writer` — goal-oriented guides for competent users
  - `reference-writer` — neutral, scannable technical reference (API, CLI, config)
  - `explanation-writer` — understanding-oriented content (why, trade-offs, architecture)
  - `readme-writer` — README as landing page, not a quadrant
  - `docs-reviewer` — audit docs against Diátaxis principles with prioritised fixes
- **`wf-shape` now produces a Documentation Plan** — classifies what docs the feature needs using the Diátaxis model. Each entry specifies type, audience, what to cover, and boundary constraints. Frontmatter gains `docs-needed` and `docs-types` fields.
- **`wf-handoff` now generates documentation** — reads the shape's docs plan and writes/updates docs using the appropriate Diátaxis writer skill for each type. Respects boundary discipline (won't mix types in one file). Frontmatter gains `has-docs-changes` and `docs-generated` fields. Template gains `## Documentation Changes` section.
- **`review/docs` enhanced with Diátaxis structural review** — now classifies every doc page by actual type (not title), flags boundary violations (tutorial drifting into explanation, reference giving opinions, etc.), checks system completeness across all four quadrants, and gives specific rewrite recommendations ("split into separate page" not "improve clarity").

### Changed
- `wf-shape` template gains `## Documentation Plan` section and `docs-needed`/`docs-types` frontmatter
- `wf-handoff` template gains `## Documentation Changes` section and `has-docs-changes`/`docs-generated` frontmatter
- `review/docs` gains `## 0. Diátaxis Structural Review` checklist section before the existing checklist

## [7.0.0] - 2026-04-02

### Added — Git lifecycle integration
- **Branch-aware workflow**: Intake now asks whether the work should happen on a dedicated feature branch. Three strategies: `dedicated` (full git lifecycle), `shared` (commits to current branch), `none` (no git management).
- **`00-index.md` gains branch fields**: `branch-strategy`, `branch`, `base-branch`, `pr-url`, `pr-number` — tracked from intake through ship.
- **`wf-implement` creates branches and commits atomically**:
  - On first slice implementation, creates the feature branch (`feat/<slug>` by default) from `base-branch` if `branch-strategy: dedicated`.
  - After each slice implementation, stages and commits all changes with `feat(<slug>): implement <slice-slug>`.
  - Review fixes commit as `fix(<slug>): review fixes for <slice-slug>`.
  - Nothing is pushed until handoff.
- **`wf-handoff` pushes and creates PRs**: If `branch-strategy: dedicated`, pushes the branch and creates a PR via `gh pr create` using the handoff summary as the PR body. Records `pr-url` and `pr-number` in frontmatter and index.
- **`wf-ship` rebases and merges**: If go-nogo is approved, rebases the feature branch onto the base branch and merges the PR. Supports three merge strategies: rebase-and-merge (default), squash-and-merge, merge commit. Checks CI status before merging. Handles rebase conflicts by recommending return to implement.
- **Branch checks on verify and review**: Both stages confirm they're on the correct branch before running tests or generating diffs.
- **`wf-next` reports branch mismatches**: Warns if you're on the wrong branch for the active workflow.
- **Per-slice implement frontmatter gains `commit-sha`** for tracking which commit contains each slice's changes.
- **Ship frontmatter gains** `merge-strategy`, `merge-sha`, `branch`, `base-branch`, `pr-url`, `pr-number`.
- **Handoff frontmatter gains** `pr-url`, `pr-number`, `branch`, `base-branch`.

### Changed
- **`wf-ship` execution discipline relaxed**: No longer says "Do NOT merge" — now says "Do NOT fix code" while allowing rebase and merge as the final shipping action.
- **`wf-handoff` execution discipline updated**: Now includes pushing and PR creation as part of its responsibilities.
- Intake PO questions now include branch strategy as a standard question.

### Design Decisions
- **Merge requires explicit confirmation**: Ship always asks before merging — these are visible, irreversible actions.
- **`--force-with-lease`** used for post-rebase push (not `--force`) to prevent overwriting others' work.
- **Branch strategy is recorded once at intake** and read by all downstream stages — no repeated questioning.
- **`shared` and `none` strategies** ensure the workflow works without git management for teams that handle branching externally.

## [6.0.0] - 2026-03-20

### Changed — BREAKING
- **All artifact templates now emit YAML frontmatter** instead of `## Metadata` bullet lists. Every workflow file generated by the commands will have a `---` delimited YAML block as the first thing in the file containing all machine-readable state.
- **`00-index.md` is now pure frontmatter** — no markdown body. Contains: `schema`, `type`, `slug`, `title`, `status`, `current-stage`, `stage-number`, timestamps, `selected-slice`, `open-questions`, `tags`, `next-command`, `next-invocation`, `workflow-files`, `progress` map, and (if slices exist) `slices` summary array.
- **Every artifact frontmatter includes:** `schema: sdlc/v1`, `type`, `slug`, `status`, `stage-number`, `created-at`, `updated-at`, `tags`, `refs` (cross-links to related files), `next-command`, `next-invocation`.
- **Per-slice files** (`03-slice-*.md`, `04-plan-*.md`, `05-implement-*.md`, `06-verify-*.md`) include `slice-slug` and slice-specific fields in frontmatter.
- **Review files** (`07-review.md`, `07-review-*.md`) include `verdict`, `commands-run`, and `metric-findings-*` counts in frontmatter.
- **Ship file** includes `go-nogo` and `rollout-strategy` in frontmatter.
- **Retro file** includes `workflow-outcome` and improvement metrics in frontmatter.
- **All Step 0 orient sections** updated to parse YAML frontmatter instead of bullet-list metadata.
- **All workflow rules** now require YAML frontmatter on every artifact file.

### Design Decisions
- **~8-12 fields per file** — lightweight enough that the agent barely notices, rich enough for any consumer.
- **`schema: sdlc/v1`** in every file for version detection and future migration.
- **`refs` object** for cross-linking — relative paths, role-based keys.
- **`metric-*` prefix** for numeric measurements (findings counts, lines changed, etc.).
- **`progress` map** on `00-index.md` — maps every stage name to its status for instant dashboard rendering.
- **`slices` array** on `00-index.md` — denormalized slice summary for consumers that need a full view from one file.
- **Status enums:** `not-started`, `in-progress`, `awaiting-input`, `complete`, `skipped`, `blocked`.
- Parseable by `yq --front-matter=extract`, Obsidian Dataview, MarkdownDB, or any YAML parser.

## [5.0.0] - 2026-03-20

### Added
- **4 analysis skills** absorbed from session-workflow:
  - `error-analysis` — systematic error/stacktrace/log analysis with root cause identification (includes 4 reference docs: error-categorization, fix-patterns, log-patterns, root-cause-analysis)
  - `refactoring-patterns` — safe, systematic refactoring patterns: extract, rename, move, simplify (includes 4 reference docs)
  - `test-patterns` — test generation and organization patterns: unit, integration, factories, coverage (includes 4 reference docs)
  - `wide-event-observability` — wide-event logging and tail sampling design for context-rich observability
- **`setup-wide-logging` command** absorbed from session-workflow — sets up wide-event logging with tail sampling for Express/Koa/Fastify/Next.js with Pino/Winston/Bunyan

### Removed
- **session-workflow plugin deleted entirely** — all content now lives in sdlc-workflow

### Integration notes
- `error-analysis` skill is available during `wf-implement` and `wf-verify` for debugging failures
- `refactoring-patterns` skill is available during `wf-implement` when the plan calls for refactoring
- `test-patterns` skill is available during `wf-implement` and `wf-verify` for test generation
- `wide-event-observability` skill and `setup-wide-logging` command support the observability review commands (`review/logging`, `review/observability`)

## [4.3.0] - 2026-03-20

### Changed
- **`wf-plan` is now idempotent and self-reviewing.** Re-invoking it on an existing plan no longer overwrites — it auto-reviews. Three sub-modes:
  - **Auto-review (single):** `/wf-plan <slug> <slice>` — re-inspects codebase, compares plan against acceptance criteria, checks sibling plan cohesion, fixes issues found. Reports "no issues" if plan is current.
  - **Review-all:** `/wf-plan <slug> all` — launches parallel sub-agents to review every existing slice plan, cross-checks cohesion, fixes all issues.
  - **Directed fix:** `/wf-plan <slug> <slice> <feedback>` — applies explicit user feedback surgically to existing plan.
- All three sub-modes append to `## Revision History` in each modified plan file, tracking what was changed, why, and the mode that triggered it.

## [4.2.0] - 2026-03-20

### Added
- **`wf-plan` review-and-fix mode** — re-invoke `/wf-plan <slug> <slice> <feedback>` with supplemental text to revise an existing plan without starting from scratch. The command reads the existing plan, applies the feedback, preserves unchanged sections, and appends a `## Revision History` entry documenting what changed and why.
- **`wf-implement reviews` mode** — invoke `/wf-implement <slug> reviews` to fix review findings one by one:
  - Reads `07-review.md` and all per-command review files
  - Extracts BLOCKER and HIGH findings sorted by severity
  - Presents the findings list before starting
  - Spawns one sonnet sub-agent per finding **sequentially** (not parallel — each fix must be verified before the next starts)
  - After each sub-agent completes, verifies the fix is correct and marks it Fixed / Partially Fixed / Could Not Fix
  - Updates `05-implement-<slice>.md` with a `## Review Fixes Applied` section
  - Updates `07-review.md` with a `## Fix Status` tracking table
  - Recommends re-verify after all fixes are applied

## [4.1.0] - 2026-03-20

### Added
- **Per-slice files for slice, plan, and implement stages** with cross-linking:
  - `wf-slice` now writes `03-slice.md` (master index) + `03-slice-<slice-slug>.md` per slice
  - `wf-plan` now writes `04-plan.md` (master index) + `04-plan-<slice-slug>.md` per slice
  - `wf-implement` now writes `05-implement.md` (master index) + `05-implement-<slice-slug>.md` per slice
  - `wf-verify` now writes `06-verify.md` (master index) + `06-verify-<slice-slug>.md` per slice
- **Cross-links in every per-slice file:**
  - Links to master index, sibling slices, upstream (slice def → plan → implement), and downstream (plan → implement → verify → review)
  - Master files contain tables linking all per-slice files with their status
- **Sibling awareness:** `wf-plan` reads existing sibling plans, `wf-implement` reads existing sibling implementations to avoid conflicts on shared files
- **Shared file tracking:** `05-implement-<slice-slug>.md` includes a "Shared Files" section noting files also touched by sibling slice implementations

### Changed
- `wf-verify`, `wf-review`, `wf-handoff` now read per-slice files (`03-slice-<slug>.md`, `04-plan-<slug>.md`, `05-implement-<slug>.md`, `06-verify-<slug>.md`) instead of monolithic stage files
- All downstream commands resolve `slice-slug` before checking prerequisites

## [4.0.0] - 2026-03-20

### Added
- **30 individual review commands** moved from session-workflow plugin:
  accessibility, api-contracts, architecture, backend-concurrency, ci, correctness, cost, data-integrity, docs, dx, frontend-accessibility, frontend-performance, infra-security, infra, logging, maintainability, migrations, observability, overengineering, performance, privacy, refactor-safety, release, reliability, scalability, security, style-consistency, supply-chain, testing, ux-copy
- **7 aggregate review commands** moved from session-workflow:
  review-all, review-architecture, review-infra, review-pre-merge, review-quick, review-security, review-ux
- **Intelligent review dispatch in `wf-review`** — reads workflow artifacts (shape, plan, implementation, verify), gathers change statistics from git diff, selects relevant review commands based on file types and content signals, spawns one parallel sonnet sub-agent per selected command
- **Per-command review files** — each sub-agent writes its findings to `.ai/workflows/<slug>/07-review-<command>.md` instead of returning to chat
- **Aggregation and deduplication** — after all sub-agents complete, wf-review reads all per-command files, merges duplicate findings (same file:line or same root cause), keeps highest severity and most specific evidence, produces unified verdict

### Changed
- **BREAKING: `wf-review` completely rewritten** — no longer does inline review. Now acts as dispatch orchestrator: select → spawn → aggregate → verdict
- `wf-review` produces multiple files: `07-review.md` (master verdict) + `07-review-<command>.md` per selected command

## [3.0.0] - 2026-03-20

### Added
- **Adaptive routing on every command** — each stage now evaluates what should come next instead of blindly pointing to the sequential successor. Every command presents multiple options (default, skip-to, revisit, blocked) with clear reasoning so the user can choose the best path forward.
- **Parallel sub-agent planning (`wf-plan <slug> all`)** — plans all slices concurrently using one sub-agent per slice. Each sub-agent writes its plan directly to `04-plan-<slice>.md`. The main agent then reads all plans, runs a cohesion check for conflicts/gaps/integration points, and writes a master `04-plan.md`.
- **Parallel sub-agent research** on research-heavy stages:
  - `wf-shape`: parallel Explore agents for codebase + web freshness
  - `wf-plan`: parallel Explore agents for code inspection + freshness per slice
  - `wf-implement`: parallel Explore agents to re-check codebase state before editing
  - `wf-verify`: parallel sub-agents for lint/typecheck, tests, accessibility, and freshness
  - `wf-review`: parallel sub-agents for correctness, quality, security, and freshness
  - `wf-ship`: parallel sub-agents for deployment target, dependency advisories, and CI/CD config
  - `wf-retro`: parallel sub-agents for implementation analysis, review analysis, and repo config scanning
- **Skip-to routes** documented in each command's pipeline table (e.g., intake can skip to plan for trivial tasks, implement can skip verify for docs-only changes, verify can skip review for solo projects)
- **Next-slice awareness** on review, handoff, ship, and retro — these stages now check `03-slice.md` for remaining slices and offer "continue to next slice" as an option
- **`wf-next` enhanced** to present ALL options from the current stage's recommendations, check for skip opportunities, and list remaining slices

### Changed
- **BREAKING: Chat return contract** now returns `options:` (multiple) instead of `next:` (single) for all commands except `wf-next`
- Stage file `## Recommended Next Stage` section now contains multiple labeled options (Option A/B/C/D) instead of a single recommendation
- `wf-plan` description updated to reflect dual-mode capability (single slice or all slices)
- `wf-ship` prerequisites relaxed: `08-handoff.md` is now recommended but not strictly required (minimum is `05-implement.md`)

## [2.0.0] - 2026-03-20

### Changed
- **BREAKING: Full rewrite of all 11 commands with intelligent pipeline awareness**
  - Every command now knows its stage number (e.g., "stage 4 of 10") and position in the pipeline
  - Full pipeline map (`1·intake → 2·shape → ... → 10·retro`) shown at the top of every command
  - Requires/Produces/Next table so the model knows exactly what files it depends on and what comes after
- **Step 0 — Orient** added as a mandatory gating step in all commands:
  - Reads `00-index.md` FIRST, before any other work
  - Checks prerequisite files exist — STOPs with actionable error if missing (e.g., "Run `/wf-plan` first")
  - Detects out-of-order execution — WARNs before overwriting a completed stage
  - Checks for `Awaiting input` status on prior stages — STOPs and tells user to resolve pending questions
  - Carries forward `selected-slice-or-focus` and `open-questions` from the index
  - Intake specifically detects resume vs. fresh start vs. overwrite scenarios
- **Compressed shared boilerplate** from ~61 duplicated lines per command to ~10 lines without losing any rules
- `wf-next` simplified to focus on routing — reads index fields and returns the exact invocation

### Removed
- Redundant slug-and-argument-contract section (logic moved into Step 0 orient)
- Verbose freshness/multi-agent/scope rule sections (compressed into compact workflow rules block)

## [1.1.0] - 2026-03-20

### Added
- **Execution discipline guardrails** on all 11 commands — explicit instructions preventing the model from jumping ahead to solve the problem instead of running the workflow stage
- **Detailed how-to README** in Diátaxis style — 13 goal-oriented sections covering every usage pattern
- **IDEAS.md** — 15-item roadmap of high-value improvements

### Fixed
- `/wf-intake` (and all other commands) no longer starts working on the user's task before completing the workflow steps — each command now has a stage-specific "CRITICAL — execution discipline" section that fires before all other instructions

## [1.0.0] - 2026-03-17

### Added
- Initial release of the SDLC workflow plugin — 11 commands covering the full software delivery lifecycle
- **`wf-intake`** — stage 1: converts a rough request into a clear intake brief, creates the workflow folder, captures first product-owner answers, establishes the canonical slug; writes `01-intake.md`
- **`wf-shape`** — stage 2: defines scope boundaries, success criteria, and constraints; writes `02-shape.md`
- **`wf-slice`** — stage 3: breaks the shaped work into user stories with acceptance criteria; writes `03-slice.md`
- **`wf-plan`** — stage 4: creates a task-level implementation plan from the slices; writes `04-plan.md`
- **`wf-implement`** — stage 5: executes the plan, tracks progress against tasks; writes `05-implement.md`
- **`wf-verify`** — stage 6: runs tests and QA checks, records results; writes `06-verify.md`
- **`wf-review`** — stage 7: code review gate, records review findings and sign-off; writes `07-review.md`
- **`wf-handoff`** — stage 8: produces handoff notes and documentation for others; writes `08-handoff.md`
- **`wf-ship`** — stage 9: manages the release (mandatory-question stage before proceeding); writes `09-ship.md`
- **`wf-retro`** — stage 10: retrospective capture; writes `10-retro.md`
- **`wf-next`** — routing helper: reads `00-index.md` to determine current stage and suggests the next command; writes `90-next.md`

### Technical Details
- All commands use `disable-model-invocation: true` — must be invoked explicitly by user or via an Agent spawn
- Workflow artifacts stored under `.ai/workflows/<slug>/` with `00-index.md` as the control file
- `00-index.md` tracks 11 required fields: slug, title, status, current-stage, created, updated, owner, description, tags, blockers, notes
- Product-owner interaction uses the `AskUserQuestion` tool for mandatory confirmation steps (intake, ship)
- Freshness rules: web search before answering questions about external libraries, APIs, or tooling
- Chat return contract: compact summary per command (slug, wrote, next, ≤3 blocker bullets)
