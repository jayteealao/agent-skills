# Versions (a mode file of `design/_surface.md`)

Read this file when a run saves a round, approves, lists or restores a version of the pages, or amends an approved design.

The records keep the pages, the token sheet and the component sheet of each workflow as they stood, in two kinds of version. A version survives a squash of the product repo, because it holds copies of the pages and not a commit id.

| | Round | Approved version |
|---|---|---|
| Id | `v3-r2`: a draft toward v3 | `v3` |
| Made by | `<wf> design round`, after each decision round | `<wf> design approve`, from the answer event, or the Approve button of the canvas |
| Reason | the design decisions since the last draft | `--reason`, else the design decisions since the last version |
| Authority | none: nothing builds against a round | implement reads it, and the contract names it |
| Kept | until the workflow closes | always |

- A round that changes no page saves nothing. After a `Stop`, the rounds stay and no version is made.
- Run `<wf> design versions <root> <slug>` to see the versions and the rounds, each with its reason.
- Run `<wf> design approved <root> <slug>` to print the file of each page of the newest approved version, and the file of its approval picture. When another workflow approved a screen later, for example a pass over the whole board, that later approval stands: the command prints its page and its picture, and names the workflow and the version.
- Run `<wf> design restore <root> <slug> <version>` to put the pages of a version or a round back. The command saves the current pages in a round, copies the old pages, and saves them as a new round with the reason `Restored from <version>`. A restore is never an approval: ask the approval question again. The token sheet and the component sheet stay, because every workflow shares them. When a sheet differs, the command says so.
- A hand edit makes no version. `<wf> design check` fails a page that differs from its approved version when no round holds the change.

On the canvas, the screen view lists the approved versions with their reasons and their rounds, and each entry compares and restores. The Version control of the board shows every screen as one version holds it. A draft carries the label Draft.
