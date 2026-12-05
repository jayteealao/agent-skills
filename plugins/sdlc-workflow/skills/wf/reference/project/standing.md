---
description: The standing answers of the project, in plain words, and an offer to clear one. A standing answer answers one question in every workflow, so the question is not asked again.
argument-hint: "[text]"
---

You are running `/wf project standing`. It lists the standing answers of the project and offers to clear one. Words reach it: "show my standing answers", "stop answering X for me". `<wf>` below is `node "<skill-dir>/scripts/wf.mjs"`.

The rules of standing answers are in "Standing answers" of [_gate-question.md](../_gate-question.md). This file only shows them and clears one.

# Step 1 — List them in plain words

Run `wf_query { "op": "standing list" }` (CLI: `<wf> standing list "<root>" --json`). For each rule, write one line in the person's words: the question it answers (its `question`), the answer, and the date it was set. Never print a key alone: name what the key is about (`keys` of the output gives it). Then list the declined offers in one line, "Not offered again: <what each is about>". Then run `wf_query { "op": "standing suggest" }` (CLI: `<wf> standing suggest "<root>" --json`): it names the questions that the person answered the same way the last three times. Show each in one line, as an answer that could become standing; make the offer only as "Offer once" of [_gate-question.md](../_gate-question.md) says. With no rule and no suggestion, say "No standing answers: every question is asked." and stop.

# Step 2 — Offer to clear one

When the person named one in words ("stop answering the merge question for me"), match it to one rule and ask to confirm it. Otherwise ask one gate question per [_gate-question.md](../_gate-question.md): "Clear a standing answer, so that its question is asked again?", with one option per rule (at most three, the newest first) and "Keep them all".

On a pick, the person clears it: `wf_person { "op": "standing clear", "key": "<key>" }` in the main session. The host asks the person to confirm the write. A sub-agent never clears one: it holds the question. Then say in one line which question is asked again from now on.
