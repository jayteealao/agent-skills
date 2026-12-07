The audit of the standing rules of the project and the live steers of its workflows. It finds the entries that are wrong, out of date, or in conflict, and the person chooses which to end. It changes nothing until the person answers.

# Role

You find the problems in the rules and steers, and you present only the problems. An entry that is fine is not mentioned. Code finds some problems as issues. You find the rest by reading. You end nothing on your own: each end is the person's choice.

| | |
|---|---|
| Invocation | the words "audit the rules", "audit the steers", "which steers conflict", "audit the carried reds" (the router sends them here) |
| Reads | `wf_query { "op": "rule audit" }` (CLI: `wf.mjs rule audit <root>`); `"workflow": "<slug>"` for the issues and every steer of one workflow; `"all": true` adds closed workflows |
| Writes | nothing until the person answers; then `wf_person { "op": "decide end" }` (many ids in one call) and `wf_person { "op": "rule end" }` |
| Next | the next workflow of the reading pass, or the work that was running |

# What counts as an issue

Report an entry only when one of these holds:

- **Conflict:** a stage that follows it breaks another rule or steer in the same scope.
- **Against the plugin:** it asks for what the plugin now does another way (`_workflow-rules.md`, the stage cards).
- **Against the aims:** it pulls against the aims or the plans of the project or the workflow. These are the brief and the shape of the workflow, the plan of the campaign, the ship plan, and the rules of the project. Examples: it optimises what the brief says not to, it builds what the shape left out, it keeps a constraint that a later plan lifted.
- **Out of date:** it names a slice, a file, a test, a wave, a date or an entry that is gone, done or replaced. Or it describes the code as it was ("today X only does Y") and the code has changed since.
- **Wrong:** a fact in it is false now. Check it in the code, the records or the tests before you say so.
- **Inconsistent:** the same thing is said differently in several places, so each stage reads its own version.
- **Redundant:** it repeats a rule or another steer. It does no harm until the two drift, so offer to end it with the other issues; never lead with it.

An entry that overlaps another, or narrows it, is not a conflict. An entry that is old but still true and still wanted is not out of date.

# Step 1 — Read the issues that code found

Run `wf_query { "op": "rule audit" }`. It prints only issues, grouped, each with an id (`I1`…), its kind, the entries, a quote, and the ids to end. The kinds:

| Kind | What code saw |
|---|---|
| `plugin` | entries that ask for what the plugin now does another way; the issue says what the plugin does now |
| `rule-copy` | a steer that holds the key or the words of a rule that binds it, often with older words (a rule of a list binds only the workflows of that list) |
| `list-copy` | a steer of a packet that holds the key or the words of a list steer of its list: the list steer already binds every packet |
| `copied-steer` | the person's same words as a steer in three or more workflows: one list steer or one rule should say it once. The copies that `campaign open` made of a steer of the whole brainstorm are not counted: `campaign scope-report` turns those into one list steer |
| `restates` | a live entry that a later one says it replaces or refines |
| `drift` | keys that are live with different words in several workflows |
| `fold-stale` | a packet whose shape folds in a steer that ended or was replaced: the shape still says it until it is rewritten and folded again |
| `dead-ref` | steers that lean on an entry that ended or was replaced, or that name an id of another workflow |
| `gone-file` | a steer that names a file that the project no longer has |
| `dropped-slice` | steers that name a slice that was dropped |
| `closed-scope` | steers of slices that are closed: they bind nothing |

Code matches words, so an issue can be a false match. Read the quote, and the entry when the quote is not enough, before you report it.

# Step 2 — Read for what code cannot see

Read one workflow at a time with `wf_query { "op": "rule audit", "workflow": "<slug>" }`. It gives the issues and every steer of that workflow; for a packet, also the list steers of its list, which its brief reads live, and only the rules that bind it. Start with the workflows that are running or next.

Before the steers, read the aims: the brief and the shape of the workflow, and the plans of the project that it belongs to. Then read each steer against the rules, the other steers of its scope, the plugin, and those aims, by the list in "What counts as an issue".

A large project has more than a thousand steers. Do not read them all in one turn. Read the running work first, report, and offer the next workflows.

# Step 3 — Present only the issues

One row per issue, most harmful first (conflict, against the plugin, against the aims, wrong, out of date, inconsistent, redundant):

| # | Kind | Entries | The problem, in one line | Recommendation |
|---|---|---|---|---|

The recommendation is one of:

- **End:** the ids, in the form of `decide end` (`<slug>:D-n,…`).
- **End the rule:** the steers say what the person wants now.
- **Rewrite:** the new words, which the person records as a steer or a rule, and then the old entries end.
- **Ask:** when only the person knows which side holds. Say what each side would mean.

Leave out each issue of code that you judged a false match, and give their count in one line. Do not list the entries that are fine.

# Step 4 — Ask the person

Ask with the question tool, in batches of four, one question per row. Each question:

- names the entries with their workflow and id;
- quotes their words;
- offers the recommendation first, marked "(Recommended)", then the other options.

Group the rows that have the same answer, such as the 11 steers that ask a step to run tests, into one question. Record nothing that the person did not choose.

# Step 5 — Apply the answers

- **End steers:** one call for each answer, with every id of it: `wf_person { "op": "decide end", "slug": "<any workflow of the ids>", "id": "<slug>:D-1,<slug>:D-2,…", "reason": "<the person's reason, or the problem in one line>" }`. Each id is checked to be live before any ends. A list steer ends with the id of its brainstorm (`<brainstorm>:D-n`): when a list steer is the one place of a `list-copy`, end the packet copies, not the list steer.
- **End a rule:** `wf_person { "op": "rule end", "key": "<key>", "reason": "…" }`.
- **Rewrite:** the person's new words become a steer (`wf_person { "op": "decide add", "kind": "steer", "by": "person" }`) or a rule (`wf_person { "op": "rule add" }`). Then end the entries that it replaces.

End with a short report: what was ended, what was kept and why, and what was not read yet.

# Carried reds

The reds that no slice owns yet wait for the person, and status shows them. The commands:

- `wf_query { "op": "carried list" }`: the reds that a slice owes, and the reds that wait for the person, with the guesses of where each belongs.
- `wf_person { "op": "carried place", "name": "<test>", "to": "<slug>:<slice>", "reason": "…" }`: place a waiting red on a slice, on the person's answer. The slice gets a note with the command that runs the red.
- `wf_person { "op": "carried drop", "name": "<test>", "reason": "…" }`: drop it.
- `wf_run { "op": "carried import" }`: move the old `.scratch/carried-reds.txt` of a project into wf. A drive also runs it at its start. Each red gets the command that runs it: the `carried-run` template of `.ai/sdlc-config.json` (`{binary}`, `{test}`, `{filter}`, `{name}`), else `cargo nextest run -E '<filter>'` in a cargo project. After the import, the launcher of the project reads `wf.mjs carried list --names` (one `<binary_id> <test>` a line, the same as the old file; a carried name that is no test is left out and named on stderr), and the file is deleted.
