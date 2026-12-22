# checklist

For things that get done one by one and are seen by both of you: a release, a move, a test round. `<wf-lanes>` is the same for work that goes through stages.

## A list
```html
<wf-check key="release" label="Before the release"><ul>
  <li data-id="notes" data-done>Write the notes <small>One line for each change that a person sees</small></li>
  <li data-id="phone">Open it on a real phone</li>
</ul></wf-check>
```
The person ticks, adds and moves rows. The head counts them. `data-done` is a tick at the start. A long list becomes several `<wf-check>`, each with its own `key` and an `<h2>` before it.

## Lanes
```html
<wf-lanes key="work">
  <section data-lane="todo"><h3>To do</h3><ul><li data-id="key">Cut the cache key</li></ul></section>
  <section data-lane="done"><h3>Done</h3><ul></ul></section>
</wf-lanes>
```
Cards go from lane to lane by hand or with the arrow keys. On a phone the lanes stand below each other. Three or four lanes fit.

| Attribute | Meaning |
|---|---|
| `key` | the name of the data. Keep it from version to version |
| `label` | the title over the list (`wf-check`) |
| `fixed` | no adding and no moving; ticks still work |
| `data-id` on a `<li>` | its name for good |

## Your changes
Both need the capability `data`. Without it they work, and say that nothing is kept. The HTML is the start; changes are items in the data under `key`, one for each `data-id`. Send only the fields that change:

`{ "done": true }` ticks · `{ "text": "Call Ana" }` with a new id adds a row at the end · `{ "lane": "done" }` moves a card · `{ "at": 1500 }` sets the place: the rows of the HTML stand at 1000, 2000, 3000 · `{ "gone": true }` takes away a row of the HTML.

Read the data with `artifact data <id> <key>` before you tick anything with `artifact keep`: the person may have done it.

## Keys
Each row has the key `<key>/<data-id>` by itself.

## Usual mistakes
- No `data-id`. The name then comes from the text, and a changed word loses the tick.
- A row that nobody can finish ("Quality"). Write what must be true at the end.
- Ticking for the person. Tick what you did and checked, and say so.
- Twenty rows with no order. Put first what blocks the others.
