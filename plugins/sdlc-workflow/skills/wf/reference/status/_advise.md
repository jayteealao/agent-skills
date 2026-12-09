# Status — Advise Mode (`/wf status advise [branch|pr#N | fast]`)

Load this file from `status.md` when Step 0 set advise-mode. It holds the cross-slug sequencing procedure (Steps A1–A6) and the Portfolio Advice render.

Advise answers the question the dashboard **cannot**: given every open workflow, *what should I do
next, in what order, and what should I stop doing.* It is the portfolio-level counterpart to `/wf
status <slug>`'s `## Next` — that routes one slug; advise routes the whole set. It is **read-only and
route-don't-act**: it recommends commands (including `/wf intake <slug> close`), never runs them, and never advances
a workflow. Its **only** write is the Step -1 registry reconcile shared by every mode — advise writes
no artifact of its own (see the render note at the end for why it stays ephemeral). The one act is
the fleet of Step A6, and only on the person's yes.

**Scope:**
- `/wf status advise` — every non-terminal workflow in the registry.
- `/wf status advise <branch|pr#N>` — only the slugs on that branch (the sequencing view of roster mode).
- `/wf status advise fast` — Tier-0 only (frontmatter; no artifact or code reads) — the quick sort
  when you don't need the semantic-dependency analysis.

The core is a **constrained sort**: HARD constraints fix the order, SOFT priorities rank within them,
and a WIP pass surfaces what to stop. Run the steps in order.

## Step A1 — Gather the portfolio (Tier 0, always)

From the just-reconciled `INDEX.md` and the index of each slug (`wf_read { "slug": "<slug>", "items": [{ "op": "record get", "name": "index" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> index`), per [_records.md](../_records.md)), collect per slug: `status`,
`current-stage`/`stage-number`, `branch`, `updated-at` (+ staleness, >7d), `open-questions`,
`progress` (the state of each stage; the slice counts come from the `slices` rows of `wf_context { "op": "status", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" status "<projectRoot>" <slug> --json`)), `runtime-evidence-deferrals`, probe compressed-slices with
`findings-count > 0`, and `intent-risks`. This is the same read the dashboard already does — no new
cost. Drop terminal slugs (`shipped`/`closed`/`abandoned`) **unless** one still carries open
carried-risk (an unresolved deferral, probe finding, or intent-risk), in which case keep it in the
carried-risk section only.

If advise-scope narrowed to a branch/`pr#N`, restrict the set to that branch's roster: the `slugs` of
`wf_query { "op": "target", "slug": "<scope>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" target "<root>" <scope> --json`). An `error` → show it and stop.

## Step A2 — Build the constraint graph (Tier 1, skipped under `fast`)

For each non-terminal slug, read its `02-shape.md` and its **current** `04-plan-*.md` (latest by stage
number) with `record get "<root>" <slug> <name>` (`record list "<root>" <slug>` gives the names) to extract two things:
- **Stated dependencies** — "assumes X", "after Y ships", "needs the Z schema/module/endpoint" → a
  directed edge `producer → consumer` whenever *another* slug in the set produces that X/Y/Z.
- **Scope footprint** — the modules/paths/features it touches (the plan's files-to-change list + the
  shape's scope). Two slugs whose footprints intersect are **collision candidates**.

When many slugs are open, fan out one lightweight sub-agent per slug to return a compact
`{slug, dependencies[], footprint[]}` record; read inline when few. Assemble the edges into a
dependency graph (a cycle among edges is itself a finding — surface it as a "these N slugs are
mutually entangled; split or sequence deliberately" decision).

## Step A3 — Seek code truth when an edge is uncertain (Tier 2, on demand)

When A2 **suspects** an edge but the artifacts don't settle it — two footprints overlapping on the same
module, or a "needs X" with no obvious producer — **go to the codebase** and confirm or refute,
reusing Deep Mode's code-reality technique **scoped to the one question** (never a full-tree audit):
- **File existence + ownership** — list the paths both plans name; does the shared module already
  exist, and which branch last touched it (`git log -1 --format="%ai %an" -- <path>`)?
- **Symbol reality** — search for the symbol/export one slug "needs" and another "provides": already
  present → *no* edge (the dependency is already satisfied); absent → a *real* producer→consumer edge.
- **Branch divergence** — for two slugs sharing a branch, `git diff --name-only <base>...<branch>`
  to check whether their footprints actually collide in tracked changes (or only in plan intent).

Keep every probe bounded to the specific files/symbols the suspected edge turns on. If a probe instead
reveals **broad** drift (the world moved under a mid-flight slug), don't chase it here — record it and
recommend `/wf status <slug> deep`, which is the full drift audit. Attach each code-truth result to the
edge it settled so the sequencing note can cite it as evidence.

## Step A4 — Rank, serialize, and run the WIP pass

1. **Ready set** — non-terminal, not blocked (`status` ≠ `awaiting-input` and no `open-questions`),
   and every dependency predecessor already satisfied (shipped, or ranked ahead this run).
2. **Rank the ready set** by descending weight: (a) steer priority (Step A5); (b) proximity to done
   (higher `stage-number` — closest to shippable value); (c) carried-risk paid-down soonest; (d) decay
   (staler first, within the same tier — resume before it rots); (e) least effort remaining (`progress`).
3. **Serialize** same-branch, footprint-colliding slugs: name which must precede which and *why*
   (from A2/A3). Independent slugs (disjoint footprints) are flagged as safe-to-parallelize.
4. **WIP pass** — the half users forget: flag every stale (>7d) slug that **nothing depends on** as a
   CLOSE-OR-COMMIT decision; and if the active in-flight count is high, name the few to focus and the
   rest to park. Advise is an anti-sprawl tool, not only a sequencer. A stale slug that is a packet
   of a list (its index names `origin-packet: <source>/work/…`) is listed with `/wf campaign <source>`, whose
   boundary question offers land, close or park; never `/wf intake <slug> close` for it.

## Step A5 — Honor steering (`steer` entries)

When the decision store of a slug holds live `steer` entries (`decide list --kind steer`, per
[_decisions.md](../_decisions.md)), read them as the priority overlay across **all** slugs, not just one. When steering elevates a slug above where proximity/decay would place it, rank it
there **and state the tradeoff out loud** ("ranked #1 per your steering, though `<other>` is closer to
done"). Steering never overrides a HARD dependency — you cannot do B before its predecessor A no matter
the stated priority; if steering implies that, say so and keep the dependency order.

## Step A6 — A fleet of independent workflows (on the person's yes)

When the ranked plan holds two or more ready workflows that A4 flagged safe to parallelize, check them with the files of their slices, not only their footprints: `wf_query { "op": "slice-files", "slug": "<first>", "with": "<second>,<third>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" slice-files "<root>" <first> --with <second>,<third> --json`). It reads the planned files of every slice of each workflow and its branch. `fleet` keeps, in the order given, each workflow that shares no planned file and no branch with one kept before it; `unknown` names those with a slice that has no file list, which no check can judge. Give the ranked order, so the first of the fleet is the one advise ranks first.

Show the fleet in the render (below), and ask one gate question per [_gate-question.md](../_gate-question.md): header "Fleet", question "Run these <N> workflows at the same time, each in its own worktree?", options `Run the fleet` and `One at a time` (Recommended when the person watches the runs). Advise starts nothing without the yes. On the yes, for each workflow of the fleet:

1. Make its worktree with `wf_act { "op": "worktree add", "slug": "<slug>", "name": "fleet", "commit": "<branch>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" worktree add "<root>" <slug> fleet <branch>`), with `<base-branch>` as the commit when the branch does not exist yet. It prints the path of the copy. Put the copy on its branch: `git -C <path> checkout <branch>` (`git -C <path> checkout -b <branch>` for a new branch). Install its packages inside the worktree (`npm ci`, or the bootstrap of the project); never link a `node_modules` folder into it.
2. Start its yolo run with the worktree as `<projectRoot>`: the yolo launch of this host, per [../yolo.md](../yolo.md), or the detached drive `wf_job { "op": "drive", "slug": "<slug>", "checkout": "<worktree>" }` where the host has no yolo launch. A run of the fleet is an unattended run of its own: it asks its own consent, and it holds its own questions.

The records of each workflow must reach its worktree: a tracked `.ai/` or a linked records repo. When `.ai/` is not tracked (`artifactTracking: ignored`) and no records repo is linked, a worktree has no records: say so, and run the workflows one at a time. Each run ends with its own PR, and no run of the fleet merges another. Remove each worktree when its run has ended: `wf_act { "op": "worktree remove", "slug": "<slug>", "name": "fleet" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" worktree remove "<root>" <slug> fleet`).

## Render (chat only — advise writes no artifact)

Lead with the single highest-leverage move, then the ranked plan, the blocked set, the decisions, and
the carried risk. **Every row carries a one-line rationale** so the ranking is auditable, and each
names a concrete next command that chains into a driver (`/wf yolo <slug>`).

```
## Portfolio Advice — <N> open · <A> active · <B> blocked · <S> stale     (<date> · scope: <all | branch <b>>)

▶ If you do one thing: `<top-ranked next command>` — <one-line why>.

### Do next (ready, ranked)
| # | Next command | Stage | Why now |
|---|---|---|---|
| 1 | `/wf ship <slug>` | review | 0 blockers, ships in one step · 4d stale → land before it drifts |
| 2 | `/wf implement <slug> reviews` | implement | one fix-loop from done · 2 review blockers |

### Blocked — unblock first
| Slug | Blocker | Since | Unblock |
|---|---|---|---|
| <slug> | awaiting-input: "<question>" | <Nd> | answer it, then <next stage> |

### Decisions for you (advise won't make these silently)
- <slug> — <Nd> stale at <stage>, nothing depends on it → `/wf intake <slug> close` or `/wf <stage> <slug>`
- <slugA> + <slugB> share branch <b> and module <m> → serialize; <slugA> first (<why>)

### Carried risk
- <slug> — <N> open deferral(s) / probe-finding(s) / intent-risk(s) → clear before <stage>

### Sequencing notes (edges found)
- <slugA> before <slugB> — <slugB> needs <X> that <slugA> produces (confirmed: <code-truth evidence, if Tier-2>)
- safe to parallelize: <slugC>, <slugD> (disjoint footprints)
- fleet: <slugC>, <slugD> (no shared planned file, no shared branch) → run at the same time? (Step A6)
```

Advise is deliberately **ephemeral** — advice is about *now*, so it writes no report (a persisted plan
goes stale the moment you act on it, and re-running is cheap). For a durable per-slug drift record,
that is Deep Mode's `00-sync.md`, not this.
