# board

For thinking together: notes, boxes, arrows and drawn lines that the person and you both move. When the picture is settled, a `diagram` says it better.

## The element
```html
<main><wf-board fill key="ideas" label="How a build runs"><ul>
  <li data-id="push" data-type="box">Push</li>
  <li data-id="cache" data-type="box" data-tone="2">Cache</li>
  <li data-id="branch" data-type="note" data-tone="1">Why does each new branch miss?</li>
  <li data-id="a1" data-type="arrow" data-from="push" data-to="cache">looks up</li>
</ul></wf-board></main>
```

| Attribute | Meaning |
|---|---|
| `key` | the name of the data. Keep it: another key is another board |
| `fill` | the board takes the whole window. Use it when the page is only the board |
| `fixed` | to look at only: no tools |
| `label` | what a screen reader says |

| On a `<li>` | Meaning |
|---|---|
| `data-id` | its name for good |
| `data-type` | `note`, `box` or `arrow` |
| `data-tone` | `1`, `2`, `3`, or none |
| `data-x`, `data-y`, `data-w`, `data-h` | its place and size in pixels. Leave them out: arrows then set the order from left to right |
| `data-from`, `data-to` | the two ends of an arrow, by `data-id` |

## What the person can do
Notes, boxes, arrows, pen; move, size, colour, remove; pan and zoom with fingers, wheel or keys; undo. All of it needs the capability `data`. Without it the board works, and says that nothing is kept.

## Your changes
The list in the HTML is the start. What was changed after that is in the data of the artifact, under `key`, one item for each `data-id`. Read it with `artifact data <id> <key>` before you write, and send with `artifact keep` only the fields that change:

`{ "x": 420, "y": 80 }` moves · `{ "type": "note", "text": "…", "tone": "1", "x": 0, "y": 300 }` adds · `{ "type": "arrow", "from": "push", "to": "tests" }` joins · `{ "gone": true }` takes away an item of the HTML.

Fields: `type text tone x y w h from to`, and `points` of a drawn line. An undo of the person keeps what you changed later.

## Keys
Each part has the key `<key>/<data-id>` by itself.

## Usual mistakes
- A new `data-id` for an old note in the next version: the comments and the changes of the person lose it.
- Text of three sentences on a note. One thought for each note.
- Moving what the person placed, with nobody asking. Add beside it.
- More than about 40 parts at the start. Nobody can read that on a phone.
