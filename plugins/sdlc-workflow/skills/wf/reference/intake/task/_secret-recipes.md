# Task recipes: a leaked secret

Load this file from [../task.md](../task.md) Step 1 when the task is about a secret that leaked or may have leaked: a key in a commit, a token in a log, a password in a chat (`mode:secret`). Each recipe is one task with one outcome. Run them in this order, as three tasks: rotate first, because the history purge does not make a leaked secret safe. Seed `## Steps` of the brief from the recipe, and keep its `blast-radius`.

Never print the secret, never write it into a record, and never paste it into a command line. Name it by where it lives (the variable, the vault path, the provider and the key id).

## Rotate the secret (`blast-radius: irreversible`)

The old secret stops working, and every consumer that still holds it breaks. The confirmation names each consumer.

1. **List the consumers:** search the repo, the CI secrets, the deploy config and the vault for the name of the secret. Outcome check: the list, with where each one reads it.
2. **Issue the new secret** at the provider, beside the old one when the provider allows two at once. Outcome check: the provider lists the new key id. `rollback:` revoke the new key.
3. **Move each consumer** to the new secret (the CI secret, the vault entry, the deploy). Outcome check: each consumer works with the new secret (a call, a deploy, a CI run). `rollback:` point it back to the old one, while the old one lives.
4. **Revoke the old secret.** Outcome check: a call with the old secret fails, and the provider lists it as revoked. `rollback:` none exists; say so.

## Check for exposure (`blast-radius: external-party` when it asks the provider, else `repo-local`)

1. **Find the window:** the first commit, log or message that held the secret, and when it was rotated. Outcome check: the two times, with their sources.
2. **Find who could read it:** the visibility of the repo, its forks and clones, the readers of the log or the channel. Outcome check: the list.
3. **Read the use of the secret** in that window: the access log or the audit log of the provider, by key id. Outcome check: each use that the team cannot explain, or "none found" with the log that was read.
4. **Record the result** in `## Caveats` of `06-verify.md`. A use that the team cannot explain is an incident: route it to `/wf intake hotfix` and, after it, `/wf retro <slug> incident`.

## Purge the secret from history (`blast-radius: irreversible`)

A rewrite changes every commit after the leak, and every clone must fetch again. It does not make the secret safe: rotate first.

1. **Confirm the rotation** is done: the recipe above closed, or the person says the secret is already revoked. Without it, stop.
2. **Rewrite on a fresh mirror clone** with `git filter-repo --replace-text <file>` (or BFG), naming the secret only in the replace file, which you delete after. Outcome check: `git log -p --all -S"<a short unique part>"` finds nothing in the mirror. `rollback:` keep the old mirror until the push is confirmed.
3. **Force-push the rewritten branches and tags**, with the person's named confirmation that names the branches. Outcome check: the remote branches match the mirror.
4. **Ask the host to drop its caches** (for GitHub: a support request for cached views and pull request refs), and tell each person with a clone to clone again. Outcome check: the request is filed, and the people are told.
