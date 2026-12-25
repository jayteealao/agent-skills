# The talk of a run (single source)

The agents of a run, the driver and the session talk in one log: `talk.jsonl` in the folder of the workflow. Use it to tell another agent what it needs to know, to hand work over, to wait for a long command, and to hold a shared resource. `<wf>` is `node "<skill-dir>/scripts/wf.mjs"`.

The log is part of the record. The session and the person read all of it with `<wf> talk list "<projectRoot>" <slug>`.

## Rules

- **T1. A message informs or requests. It never binds.** Only a steer or a rule of the project binds ([_decisions.md](_decisions.md)). A message is never an approval and never an instruction of the person. Act on a message, or reply with your reason.
- **T2. The person does not post here, and is not asked here.** Hold a question for the person with `decide hold` and wait for the answer. Record the words of the person as a steer.
- **T3. Post as yourself.** A stage agent is `<stage>:<slice>`. A session is `session`. The driver is `driver`. A session that wants to tell an agent something posts as `session`: it does not write a steer in the name of the person. An agent of a run cannot write in the name of the person at all: wf refuses its steer, its approval, its rule of the project and its entry `--by person`.
- **T4. Read at each reading point:** at the start of the stage (`--open`), before each step or fix round, before a long command, and before you return. A notice `N unread for <you>` on the result of a wf call is a reading point too: read before your next edit. A steer that `step start` or `step done` lists came after your stage began (a steer, or an answer of the person for your slice): honour it, and name its id in `## Steers honoured` of the implement record (`step complete` refuses until then). A request for you (kind `request`, an issue that the driver gave your stage too) is answered before you end: reply in its thread `done: <what changed>` or `cannot: <why>`, or close the thread when it is handled. `step complete` refuses while one is open.
- **T5. A request for a reply has an end.** `--wants-reply` needs `--fallback`, what you do when no reply comes. After 10 minutes with no receipt the talk pings the receiver, and the session is told. After 20 minutes the wait tells you to take the fallback: take it, and reply in the thread that you did.
- **T6. Close what is handled.** `talk close` takes a thread out of every inbox.
- **T7. Do not end your turn to wait.** Every long wait is `talk wait`, a bounded call (wait times: [_decisions.md](_decisions.md)) that you run again at "still waiting".
- **T8. Answer a redirect.** The session changes the course of an agent with `control redirect`, a post of kind `redirect`. Reply in its thread `done: <what changed>` or `cannot: <why>`: `step start` refuses until you do. A redirect does not bind (T1); only a steer of the person does.

## Commands

The forms: `wf_query { "op": "help", "command": "talk" }` (CLI: `<wf> help talk`). `talk read --as <you>` reads what is new (`--open`: every open message). `talk post --as <you> --to <slice> --text "<3 sentences or fewer>" --refs <commit,file>` tells; add `--kind handover --key fix-<commit>` to hand a commit over, or `--wants-reply --fallback "<what you do with no reply>"` to ask. A verify that runs behind and the implement beside it hand fix commits over this way, and settle a file that both change here: neither waits for the end of the other ([yolo/_overlap.md](yolo/_overlap.md)). `talk reply`, `talk close --reason`, `talk ping` and `talk wait` answer, close, ping and wait; `talk list` shows the whole talk.

Your name in the talk is the one your prompt gives you. On Claude Code, the first name that an agent gives binds it: a later call with another name is refused, and an agent never posts as `session` or `person`. Codex and pi have no hook for it, so there the name is trusted.

Claude Code only: a session reaches a sub-agent that it started itself at once with SendMessage, at the sub-agent's next tool call; post the same text to the talk, so the record holds it.

Claude Code only: a hook tells a sub-agent before its shell and wf calls that a message waits for it: ids and kinds, never the text, once per message. It is on by default; `"talkPush": false` in `.ai/sdlc-config.json` turns it off.

**From one session to another.** A session that has something for the session that watches a run of the same project posts it to the talk of that workflow: `wf_run { "op": "talk post", "slug": "<slug>", "as": "session", "text": "<what it needs to know>" }` (CLI: `<wf> talk post "<projectRoot>" <slug> --as session --text "…"`). With no `--to`, a post as `session` goes to `session`: the watch of the run shows it to the session that watches. Never ask the person to copy a message from one session to another.

`--to` takes a slice, `<stage>:<slice>`, `driver`, `session` or `all`. A slice that has not started reads the message when it starts. A slice that is complete reads nothing: the command refuses the post. The driver reads only issues (`--issue`): any other post to `driver` goes to the session through the watch, and the session answers it.

## Issues

An issue outside the acceptance criteria of your own stage is not yours to fix, not even one line. Post it once and go on with your work:

`<wf> talk post "<projectRoot>" <slug> --as <you> --issue --text "<what fails, and the command that shows it>" --refs <file:line,commit>`

Add `--issue-kind regression|bug|flaky|docs` when you know the kind, and `--blocking-stage <stage>` (or `<stage>:<slice>`) when a stage cannot go on without the fix.

The post goes to the driver. A post with the same refs joins the open thread of the issue. The driver investigates issues at the end of a slice: an issue that blocks a stage first (it has a slot of its own, so it never waits behind the others), then by kind in the order above, then in the order they were posted. The run-end digest names each issue that still waits, and why: its first reply in the thread says `investigating:`, and the placement follows there. An investigation first checks the issue at the tip of the list: one that a later commit fixed is closed, and you are told. Do not name a slice for it and do not edit the roster: the driver investigates the issue and places it ([_issue-placement.md](_issue-placement.md)). When the driver gives an issue to your stage, take it in and close the thread when it is handled. When you cannot take it, reply `cannot: <why>` in the thread. `<wf> talk read "<projectRoot>" <slug> --as driver --issues` lists the open issues.

## Long commands

A command that can take longer than <!-- n:CHECK_RUN_MINUTES -->8 minutes is a job. A job is its own process with its output in a log file of this machine.

1. Start it: `<wf> talk job "<projectRoot>" <slug> --as <you> --name <short-name> -- "<the command line>"`. The command prints the id of the job.
2. Wait for it: `<wf> talk wait "<projectRoot>" <slug> --as <you> --job <id>`, with a shell timeout (wait times: [_decisions.md](_decisions.md)). Run it again each time it prints "still waiting". For several jobs, `wf_wait { "for": "job", "slug": "<slug>", "job": ["<id>", "<id>"] }` ends when the next of them ends; one call for each job would run one after another.
3. The wait prints the exit code and, on a failure, the end of the log. While it waits, it prints how long the job has run and when it last wrote output.

The command line runs in a POSIX shell: a login Git Bash on Windows, so a pipe, `&&` and the tools on the PATH of your shell work as they do there. It runs in the folder of your call: in a worktree, it runs in your copy. In a tool call, `checkout` names that folder, and `--cwd` names another. The record of the job names its shell, and a job whose shell did not find a command says so at its end: its exit code proves nothing.

A job ends by itself in two cases. It ends at its time limit: 2 hours, or `--max-min <minutes>` (`"max-min"` in the tool call). Give a limit with `--max-min`, not with a `timeout` command around the command line. It ends when the host process of its run is gone, so a run that died leaves no command behind. A job that ended this way has no exit code and proves nothing.

A job that proves (the whole command of the `full`, `heavy` or `golden` suite, or the command of a measure) waits until the work of the slice is settled: no question held for it waits, and no fix branch of it is unmerged. Before that, `talk job` refuses it unless `--reason "<why it runs now>"` says why; the reason is recorded with the job ([_long-runs.md](_long-runs.md), "Settle, then prove").

A slice check takes its result from a job: `step check --name "<the check>" --job <id>` records met or not-met from the exit code, with the commit that the job ran on ([implement/_steps.md](implement/_steps.md)).

The wait also returns when a message arrives for you. Act on the message, then run the wait again.

Start independent jobs at once and keep working while they run; wait for each when you need its result. Jobs on different resources run together; jobs that claim one resource take turns.

A server or an emulator that a stage needs while it works is a job too. Where a runtime adapter says "in the background", a stage agent of a driver starts it with `talk job`, uses it, and stops it before it returns.

Before you return, stop your own jobs: `<wf> talk jobs "<projectRoot>" <slug> --stop --as <you>`.

In a session, a long run can also start in the background, per [_long-runs.md](_long-runs.md). A stage agent of a driver always uses a job.

## Shared resources

A project names the resources that one agent uses at a time in `resources` of `.ai/sdlc-config.json`: a test machine, a device, a port, a build folder. Its hosts are among them: wf knows none of its own. A resource belongs to the project and to this machine, not to one workflow: every run of the project claims it in one log, so two runs never both hold it. A holder shows as `<agent>@<workflow>`.

```json
{ "resources": [{ "key": "test-machine", "about": "the one machine that runs the full suite" }] }
```

1. See them: `<wf> talk resources "<projectRoot>" <slug>`.
2. Hold one before a command that uses it: `<wf> talk wait "<projectRoot>" <slug> --as <you> --claim <key>`. Run it again at "still waiting". The agents that wait get the resource in the order in which they asked.
3. Start the command as a job with `--claim <key>`. The job keeps the resource while it runs, and gives it back at its end.
4. For a short command, give the resource back yourself: `<wf> talk release "<projectRoot>" <slug> <key> --as <you>`.

A claim is a lease of 15 minutes, or `lease-min` of the resource in the config. A job keeps its lease alive. A holder with no job claims again to extend it; one that does not loses it, and its later writes are refused. Never use a resource that another agent holds.

## What the session sees

The watch reports the talk ([yolo/_commentary.md](yolo/_commentary.md)):

| Event | Meaning | The session |
|---|---|---|
| `talk` | An agent posted for the session. | Reads it, and replies or acts. |
| `talk-ping` | An agent has waited 10 minutes for a receipt, or someone pinged a message. | Checks whether the receiver still works. |
| `talk-fallback` | An agent got no reply in 20 minutes and took its fallback. | Checks the fallback in the thread. |

A post between two agents is routine: the watch writes it to `commentary.md` and prints it only with `--all`.
