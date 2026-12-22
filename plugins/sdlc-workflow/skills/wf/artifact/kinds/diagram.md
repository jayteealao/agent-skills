# diagram

For what is connected to what, in which order, or how something moves from state to state. Say the relations; the layout follows. There are no coordinates.

## The block
`<script type="application/json" data-diagram>{ … }</script>` becomes a figure with its title, a wide and a phone picture, and the same in words.

Every kind takes `id`, `title`, `subtitle`, `source`, `alt`, `highlight` and `steps`.

| `kind` | Fields |
|---|---|
| `flow`, `architecture` | `nodes`, `edges`, `groups`, `direction`: `right` or `down` |
| `states` | `states`, `transitions`, `start`, `direction` |
| `sequence` | `actors` (five at most), `messages`: `"phone -> server: pay"` |
| `tree` | `root`: `{ "label": "app", "children": ["api", "web"] }` |
| `timeline` | `events`: `[{ "at": "2026-11-04", "text": "cache on" }]`, `scale`: `even` |
| `cycle` | `states`: up to eight |
| `diff` | see `diff.md` |

- A node is a name, or `{ "id", "label", "note", "shape", "tone", "group" }`. Shapes: `box db queue person external choice`. Tones: `good warn bad`.
- An edge is `"web -> api: reads"`. With `-->` the sender does not wait.
- `highlight` names the one node or edge that the title speaks of.
- `steps` makes a walk with buttons: `[{ "text": "The phone asks", "show": ["phone", "phone -> api"] }]`.

## Example
```html
<script type="application/json" data-diagram>
{ "id": "restore", "kind": "flow", "title": "A run restores by the lock file and skips the install",
  "nodes": ["push", { "id": "key", "label": "hash of the lock file" }, { "id": "store", "label": "cache", "shape": "db" }, "tests"],
  "edges": ["push -> key", "key -> store: looks up", "store -> tests: 45 s"],
  "highlight": ["store"] }
</script>
```

## Keys
Give each diagram an `id` and keep it. The renderer makes the keys of its nodes from the names, so keep the `id` of a node when you change its `label`.

## Board or diagram?
A diagram states how it is. When the person should move the parts, use `<wf-board>` (`board.md`).

## Usual mistakes
- A title like "Architecture". Write what the reader must see.
- More than about 12 nodes. Draw the level that matters, and a second diagram for one part of it.
- Labels of a whole sentence. Put the sentence in `note` or in the text beside it.
- Boxes drawn by hand in HTML or SVG. They do not fit a phone, and they do not follow the look.
- Not reading the problems that the publish returns: they name crossed, cut and lost labels.
