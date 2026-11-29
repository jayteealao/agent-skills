# Records of the old layout

`<wf>` is `node "<skill-dir>/scripts/wf.mjs"`.

For one release, a workflow of the old layout keeps working. `record get` reads its Markdown files. The first `record put` or `record set` of a record writes its section and moves its old file to `.old/`, and `redirects.yaml` maps the old path to the new place. `<wf> record migrate <root> <slug>` does the same for every record of the workflow at once. It also works out the derived fields again (`total-slices`, `best-first-slice`, the counts of the stage records, the roster copies), so run it on a workflow whose stored counts were written by hand. `<wf> record where <root> <slug> <old path>` prints the new place of one old path.
