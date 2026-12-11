# Long runs — measure, check validity, take the fastest path, run in the background

A **long run** is a command that is expected to take longer than `budget.slice` of the check budget ([_check-budget.md](_check-budget.md)). With no budget, it is a command longer than the time box of the stage. A fit, a proof, a calibration, a coverage pass and a `full` or `heavy` suite are long runs when they take that long. The rules below apply in every stage.

## Terms

- **End run:** a whole run of a suite of the test profile (`fast`, `full`, `heavy`, `golden`) on the code that a slice or packet ends with. No stage owns it: the product decides which stage runs it. A whole run never runs again on code that a green run covered, in any stage: ask `profile covered <suite>` first. Between whole runs, rerun only what failed and the tests of what changed (`profile affected`). A step never runs one.
- **Guard set:** the tests that guard a behaviour that the slice must keep: a named set of tests or specs that the plan lists under `## Slice Checks`. It is a slice check, never a step check.
- **Boundary check:** a check that the plan runs once at a named point of the packet (after the slice whose change would make its result stale, L2), as a `## Packet Checks` entry. The review runs it at the packet end unless the plan names an earlier slice, whose implement then runs it as its last slice check.
- **Packet end:** the review of the work packet, after its fix steps. It runs the `full`, `heavy` and `golden` suites and the `## Packet Checks` once, each one only when `profile covered` does not report it covered.

## Settle, then prove

A stage that fixes things settles first: it fixes the open reds and findings and gets the answers to its held questions. Meanwhile it runs only screens: `profile affected`, the `fast` suite, the checks of the touched code. The work is settled when no question held for the slice waits and no fix branch of the slice (`fix/<slug>/<slice>/...`) is unmerged. Then the end runs and the measure jobs run once, at that tip.

- `profile run`, `step check --run`, `talk job` and the shell hook refuse a whole `full`, `heavy` or `golden` run (or a whole run over `budget.long`), and a job of the command of a measure, before the work is settled, unless the call gives a reason (`--reason`, or `# wf: reason <why>` on a shell command). The reason is recorded in `.ai/run/<slug>/suite-runs.jsonl`.
- A red test that is known (flaky, or not the slice's) is named once with `step check --known` ([implement/_steps.md](implement/_steps.md)). A run whose only reds are known reds meets its check: no end run is made again for them.

## L1 — Measure first

Before a long run, write one line in chat or in the hand-back: what the run proves, the expected time from a measurement, and where it runs.

- A measurement is a run of the same command on the current code. A time from before the last code change that the run reads is not a measurement.
- With no measurement, run a pilot first: one set, one suite, or a small share of the matches. Project the full time from the pilot.

## L2 — Check that the result will still be valid

Before a long run, look for a planned later change that makes the result stale before anything uses it:

- a band-file or threshold edit at the boundary
- a refit after a merge
- engine or model work that the run depends on

When such a change exists, move the run to the point after the change, as a `## Packet Checks` entry or a boundary check. Record the move as a decision with the change that makes the result stale.

## L3 — Take the fastest path that gives a valid answer

Try the paths in this order:

1. Run only the touched part: one crate, one package, one suite or one set.
2. Run a pilot, and stop early when the answer is clear.
3. Sample with paired seeds.
4. Move the run to the packet end or the boundary.
5. Run it in the background (L4), and continue with work that does not depend on it.

A run that is still over `budget.long` on the fastest valid path is a decision. In stop mode it is a question. In delegate mode it is a delegate decision, and the watching session writes one chat line about it. The question, or the line, gives the time of each path ([_question-craft.md](_question-craft.md) rules 9 and 10).

## L4 — Run in the background

- In a session, start a long run in the background, with its output in a file. A stage agent of a driver does not: it starts the command as a job and waits for its end with `talk wait --job` ([_talk.md](_talk.md)). It never ends its turn to wait, because the host takes its result when the turn ends.
- Record it in the stage record under `long-runs:`, one entry each: `{ command, started-at, expected-end, output, machine }`. A later stage or session reads the result from the output file.
- Start independent jobs at once, not one after another: a screen at any time, and a run whose result nothing open (a held question, an unmerged fix) can change. Keep working while they run, and wait for each when you need its result.
- A host, a device or a port that one job uses at a time is a resource that the project names: claim it (`--claim`, [_talk.md](_talk.md) "Shared resources"). wf knows no host of its own.
- In a session, wait on the process with the wait tool of the host. Do not wait in a `sleep` loop.

## L5 — A long run is never a slice step

- A plan puts a long run under `## Packet Checks` or a boundary check, with its pilot measurement. It is never a step of a slice.
- A slice whose whole job is a long run (for example a gate proof) is planned last in the packet, after the last change that would make its result stale.
