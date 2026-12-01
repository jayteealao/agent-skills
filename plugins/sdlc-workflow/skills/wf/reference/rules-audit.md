The audit of the standing rules of the project and the live steers of its workflows. It finds the entries that cannot all be followed, and the person chooses which to end. It changes nothing until the person answers.

# Role

You read every rule and steer in scope and judge which ones conflict. Code finds some conflicts as flags. You find the rest by reading. You end nothing on your own: each end is the person's choice.

| | |
|---|---|
| Invocation | the words "audit the rules", "audit the steers", "which steers conflict", "audit the carried reds" (the router sends them here) |
| Reads | `wf_query { "op": "rule audit" }` (CLI: `wf.mjs rule audit <root>`); `--workflow <slug>` for one workflow; `--all` adds closed workflows |
| Writes | nothing until the person answers; then `wf_person { "op": "decide end" }` and `wf_person { "op": "rule end" }` |
| Next | the next workflow of the reading pass, or the work that was running |

# Step 1 — Read the flags

Run `wf_query { "op": "rule audit" }`. It prints:

- the flags that code found, each with the text of the entries it names;
- the steers counted by workflow;
- the rules of the project.

The flags:

| Flag | What code saw | What usually holds |
|---|---|---|
| `restates` | A live entry says it supersedes, replaces or refines an entry that is still live. | Both bind each stage that reads them. End the older one, unless the newer one only adds to it. |
| `same-key` | One key is live in more than one place with different text: a rule and a steer, or the steers of several workflows. | A rule binds every workflow. A steer with the key of a rule is an older copy, or a local exception. A key copied into several packets drifts. |
| `plugin` | The text asks for what the plugin now does another way. The flag quotes the words and says what the plugin does now. | The steer predates the change. End it, or keep it only when the person wants the old behaviour for this project. |
| `closed-scope` | A steer of a slice that is complete, dropped or gone. | It binds nothing. End it to keep the lists short. |

# Step 2 — Read for the conflicts that code cannot see

Code matches words, not meaning. Read in this order, one workflow at a time: `wf_query { "op": "rule audit", "workflow": "<slug>" }`. Start with the workflows that are running or next, then the ones with the most steers.

For each workflow, compare:

1. Each steer against each rule of the project.
2. Each steer against the other steers of the same scope: the whole workflow, the same packet, the same slice.
3. Each rule and steer against what the plugin does now. Read `_workflow-rules.md` and the card of each stage that the text is about.

Two entries conflict when a stage that follows one breaks the other. Examples: one says to run the guard set at each step and the plugin says a step only writes; one says a red is never carried and the rule says a later slice with work in that code may take it. Two entries that only overlap, or where one narrows the other, are not a conflict: leave them.

A large project has more than a thousand steers. Do not read them all in one turn: read the workflows of the running work first, report, and offer the next ones.

# Step 3 — The triage list

Write one row for each conflict or flag that you judge to be real:

| # | Entries | What each says (one line) | Why they conflict | Recommendation |
|---|---|---|---|---|

The recommendation is one of:

- **End `<id>`:** the entry is older, narrower, or asks for what the plugin no longer does.
- **End the rule:** the steers say what the person wants now.
- **Keep both:** you judge that they do not conflict, and you say why.
- **Rewrite:** the person keeps the intent with new words. You write the new text, and the person records it as a steer or a rule.

Leave out each flag that you judge not real, and give its count in one line: "12 flags were not conflicts: …".

# Step 4 — Ask the person

Ask with the question tool, in batches of four, one question per row. Each question:

- names the entries with their workflow and id;
- quotes their words;
- offers the recommendation first, marked "(Recommended)", then the other options.

Record nothing that the person did not choose.

# Step 5 — Apply the answers

For each answer:

- **End a steer:** `wf_person { "op": "decide end", "slug": "<workflow>", "id": "<D-n>", "reason": "<the person's reason, or the conflict in one line>" }`.
- **End a rule:** `wf_person { "op": "rule end", "key": "<key>", "reason": "…" }`.
- **Rewrite:** the person's new words become a steer (`wf_person { "op": "decide add", "kind": "steer", "by": "person" }`) or a rule (`wf_person { "op": "rule add" }`). Then end the entries that it replaces.

End with a short report: what was ended, what was kept and why, and what was not read yet.

# Carried reds

The audit of the rules covers the steers about carried reds too. When a steer names a red that waits for a slice, use the carried-red commands:

- `wf_query { "op": "carried list" }` lists the reds that a slice owes and the reds that wait for the person.
- `wf_person { "op": "carried place", "name": "<test>", "to": "<slug>:<slice>", "reason": "…" }` places a waiting red on a slice, on the person's answer.
- `wf_person { "op": "carried drop", "name": "<test>", "reason": "…" }` drops it.
- `wf_run { "op": "carried import" }` moves the old `.scratch/carried-reds.txt` of a project into wf. A drive also runs it at its start. After the import, the launcher of the project reads `carried list --names`, and the file is deleted.
