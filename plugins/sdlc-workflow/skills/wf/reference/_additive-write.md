# Shared additive-write contract (single source)

Revisable artifacts (`01-intake.md`, `02-shape.md`, `03-slice*` files, `04-plan*` files, `08-handoff.md`, `10-retro.md`) are never *silently* overwritten on re-invocation, but they are **living documents**: the body always reads as the current truth, and the *history* of how it got there lives in two machine-readable places, not stacked inside the prose.

Append no `## Revision N` sections to the body: a document that stacks diffs forces every reader to replay the log to learn the current state, and buries the newest content at the bottom. State wants a document; history wants a log. Keep them apart.

## On re-invocation of a stage whose artifact already exists

**0. No-op guard (skip everything below when nothing changed).** If the stage computes an *input fingerprint* (see each stage's reference) and it matches the value stored in frontmatter, the re-run changed nothing: take no snapshot, leave the ledger alone, bump nothing. Write no draft, so the record stays as it is, and say so in the chat return. Only the steps below run when the inputs actually moved.

1. **Snapshot the current record** to `<wf-dir>/history/<stem>-<rev>.md`, where `<rev>` is the current `revision-count` (before this run's increment). Write the output of `wf_read { "slug": "<slug>", "items": [{ "op": "record get", "full": true, "name": "<stem>.md" }] }` (CLI: `node "<skill-dir>/scripts/wf.mjs" record get "<root>" <slug> <stem>.md --full`) to that path unchanged. Without `full`, a record over 20 KB comes back as its outline, which is no snapshot; do not re-emit, do not reformat. This is the immutable forensic record; the renderer links it, and history view paths are stable forever.

2. **Rewrite the body to current truth.** Change the body that `record get` printed, write the draft and put it, per [_records.md](_records.md). A reader who opens the record then sees the present state in present tense: no archaeology, no "previously X, now Y" scaffolding in the structured sections. The *narrative* of change belongs in the chat return ("review found a race in the retry path, so the rollback notes changed") and in the `revisions:` ledger. Brainstorm retells the change in `## The Brainstorm`.

3. **Append one entry to the `revisions:` ledger** in frontmatter, reason-centric, never diff-centric (git and the history snapshot already hold the line diff; the ledger answers *why*):

   ```yaml
   revisions:
     - rev: 2
       at: "<ISO-8601 timestamp>"
       trigger: review-feedback   # see enum below
       because: "<one phrase — what prompted this revision>"
       changed: "<one phrase — what moved in the body>"
   ```

   `trigger` is one of: `review-feedback`, `ci-fix`, `new-slice`, `new-slug-joined`, `scope-change`, `split`, `merge`, `answers-returned`, `resume`, `manual`. Add stage-specific triggers only if a stage's reference names them.

4. **Leave `revision-count` to the write:** every write of the record sets it to the number of `revisions:` entries, so it is the new `rev`. Do not write it by hand. Refresh `updated-at`. `revision-count` stays for mechanical consumers (schema, dashboard captions, page badges); the ledger is the human-and-render-facing record.

5. **Sibling `.yaml`** (when present) follows the same rule: top-level scalars update in place; the `revisions:` array appends. On a structurally incompatible rewrite, snapshot the YAML alongside the MD as `history/<stem>-<rev>.yaml`.

**Exception**: if frontmatter declares `regenerable: true`, the artifact is view-over-state: overwrite the body freely and write **no** ledger entry and **no** snapshot (there is no evolution to narrate; the file is a pure function of current state). The revisable stage artifacts do not normally carry this flag.

## Why both

The ledger says *why each revision happened* in one line; the snapshots hold *the exact prior wording* for anyone who needs to diff. Neither lives in the body.

## Control files are a different question

This contract governs how a **revisable artifact** is rewritten. It says nothing about *who may write* the shared **control files** (`00-index.md`, the global `INDEX.md`) or what to do when two writers collide there. That rule lives in [_control-file-ownership.md](_control-file-ownership.md): change an index field with `record set`, get the index immediately before you write a draft of it, and treat a presumed-dead driver's writes as suspect until reconciled. Apply both: this file for the artifact body, that one for the index.

## The cost ledger is hook-owned

`<wf-dir>/cost-<yyyy-mm>.jsonl` is the exact cost ledger, one file for each month, with more parts (`cost-<yyyy-mm>.<n>.jsonl`) when a month passes 4 MB (one JSON row per turn: the main model's usage, each sub-agent's usage, and the stage key the turn wrote). The Stop hook appends it; the consult dispatcher appends `external` rows when `SDLC_COST_SLUG` is set. No stage writes, edits, or rewrites the file, and no stage copies its numbers into an artifact body — `/wf status`, the slug page, and the dashboard sum the rows on read. Commit the file with the next commit that touches the slug.
