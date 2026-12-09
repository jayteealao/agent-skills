# Move the boards of an older workflow (a mode file of `design/_surface.md`)

Read this file when a workflow from before the surface keeps its drawings as boards in `<wf-dir>/design/`.

A workflow from before the surface keeps its drawings as boards in `<wf-dir>/design/`. Move them onto the surface once per repo:

1. Run `<wf> design migrate <root> --check`. The command lists each workflow, its revisions, the revision that its contract confirmed, and the screen key of each board. It writes nothing. `wf_query { "op": "design-boards check", "slug": "<slug>" }` (CLI: `node "<skill-dir>/scripts/design-boards.mjs" check "<root>" "<slug>"`) lists the board files of one workflow that the disk lacks.
2. When a workflow shows `export <file> from <link>`, read that claude.ai artifact and save its page at that file. Do this for each listed board.
3. Run `<wf> design migrate <root>`. It must exit 0.
4. Read the warnings. When a screen links to a file outside its page, copy that file onto the surface and fix the link.

The command makes these changes:
- An HTML board becomes a screen page. A PNG-only board becomes a legacy frame: a screen page that shows the picture from `.ai/design/legacy/<key>.png`.
- The boards of one surface and state in several viewports become one screen. Each board stays a page of its own, `screens/<key>/<viewport>.html`, and the screen page opens the page whose viewport is nearest to its own width.
- Each revision `r<N>/` becomes one commit of the product repo, in order. The working boards become one more commit when they changed after the last revision.
- The contract of a confirmed revision gets `screens`, `approval-commit` (the commit of that revision), `direction-confirmed-by: migrated` and `migrated-from`. The settled rule accepts it as an approval.
- The verify captures are copied to the records under the screen keys.
- `.ai/design/migrated.json` maps each board key to its screen key. The board files stay, so the old paths keep working. A second run leaves a migrated workflow as it is.

Prohibitions:
- Do not write `screens.json`, `layout.json` or `references.json`. The pre-write check refuses it.
- Do not write a comment, an approval picture, a version or a check result. The design server and `<wf> design` write them.
