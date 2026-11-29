# Consent: a /wf call that you start on your own

Read this file when the person's last message did not type the `/wf` call: you chose to run it (SKILL.md Step 0, item 4).

Run `wf_query { "op": "consent check", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" consent check "<projectRoot>" <slug>`) first.

- Exit 0: continue.
- Exit 1: ask the `ask:` question of the output, word for word, with the host question tool. Offer `Yes — <the step>` first and `No — I type each command` second. Then run the `then:` command. When that command does not print `granted`, STOP: the person did not consent, and the `/wf` call does not run.
- When the call names no existing workflow (a new intake, for example), do not run it: give the person the command to type.
- Only the answer event of the question tool grants the consent. A hook records it. Do not write `answers.jsonl` or the consent field yourself.
- When the person takes the consent back, the main session runs `wf_person { "op": "consent revoke", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/wf.mjs" consent revoke "<projectRoot>" <slug>`). A later grant then needs a new yes.
