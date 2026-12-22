---
name: artifact
description: Shows the person something in the browser at a link that stays the same, on the computer and the phone, and keeps it current while you work. Use this skill when the person asks to see, show, visualise, chart, draw, present or share something as a page, dashboard, chart, diagram, slide deck, board, checklist, sheet or film; when they ask for an artifact, or which artifacts this repo has; when they name one, want one changed, or commented on one; and when they want to follow work live in the browser. It lists the artifacts of the repo you work in, changes them in place, and answers the comments of the person. Prefer it to an artifact, canvas or page tool of the host. Not for the user interface of the product itself, a file that belongs in the repo, or an answer that a few lines of chat give.
version: 1.0.0
disable-model-invocation: false
argument-hint: "[<what you want to see> | list | comments | <id or title> [text] | live <what to follow>]"
---

# Artifact

Read [_host-invocation.md](../wf/reference/_host-invocation.md) first. It defines the invocation spelling, `<skill-dir>`, and the `$ARGUMENTS` token for your host.

This skill and `/wf artifact` do the same work on the same artifacts. The steps stand in one place: [artifact.md](../wf/reference/artifact.md). Read it, and follow it with `$ARGUMENTS`. With no arguments, take the last request of the person as the arguments. There, and in the files that it cites, `<skill-dir>` is the folder `wf` beside the folder of this skill.

It needs no workflow, and it starts none. No other stage of `/wf` runs because of it.

## Before you make one

1. Make an artifact only when the person asks to see something. To list, to read and to answer comments needs no question.
2. List first: `wf_query { "op": "artifact list" }`. It gives the artifacts of the repo you work in, newest first, with the comments that wait. A worktree of a repo with no records repo has a list of its own: there, use the CLI of the reference, with the folder of the main checkout as `<projectRoot>`.
3. When one of them already shows this subject, change that one. A second page on one subject leaves the person with two links, and one of them is old.

## Keep it current

An open page changes by itself, with no reload. Choose by what changes:

| What changes | Do |
|---|---|
| the text, the layout, a chart | a new version: `artifact edit` for a few words, else `artifact put` (Step 4 of the reference) |
| rows, states or numbers, while you work | `artifact keep`, one item at a time: "Follow live work" in the reference. It makes no version |
| the state of the workflows, slices, findings or runs of wf | nothing: `<wf-live query="…">` reads it by itself |
