# A brainstorm seeded from an idea (mode `from`) (a mode file of intake/brainstorm.md)

Read this file when the tokens of [brainstorm.md](../brainstorm.md) end with `from <ideate-slug>`.

## Step 0

The tokens end with `from <ideate-slug>`, and the index of that slug has `workflow-type: ideate` → **seeded from an idea**. Strip the two tokens; the rest is the topic. Read the source's `01-ideate.md` (`record get "<root>" <ideate-slug> 01-ideate.md`) and find the idea whose `routed-to:` is the slug derived below, else the idea whose title matches the topic. Add `from` to `modes:`, and record `origin-ideate: <ideate-slug>` in `00-index.md`. Step 1 seeds the first thread from the idea. Then continue as a new topic.

## Step 1

A board seeded from an idea also gets, on that thread: each `evidence:` anchor of the idea as a `finding` with `source: code` and the anchor as its `evidence`; each `notes:` entry of the idea's discussion as a `decision` with `source: person` and `scope: keep`, in the person's words; and the idea's description as an `idea`. Re-verify each anchor with one bounded read before the first batch; a stale anchor becomes a `question`.

A board seeded from an idea then adds `from` to the document's `modes` (`record set "<root>" <slug> 01-brainstorm.md "modes+=from"`).
