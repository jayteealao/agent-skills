# tool

For something that the person uses: questions to answer, a control to try, a small calculator. The page proposes an answer, it waits beside the page, and only the person sends it.

## Ask: capability `questions`
```html
<wf-ask name="storage" type="choice" label="Storage" other>
  <p>Where do the events go?</p>
  <ul><li data-value="pg" data-best><b>Postgres</b> <small>One thing to run</small></li>
      <li data-value="kafka"><b>Kafka</b> <small>Fast, and a second system</small></li></ul>
</wf-ask>
```

| `type` | Holds | You get |
|---|---|---|
| `choice`, `many` | a `<li>` for each option; `data-best` marks your suggestion; `other` on the element adds a free line | `Storage: Postgres` |
| `rank` | a `<li>` for each thing | `Order: 1. Speed, 2. Docs` |
| `scale` | `min max low high` | `Confidence: 4 of 5` |
| `text` | `rows placeholder` | `Reason: …` |
| `review` | a `<li>` for each part | `Screens: keep Home; change Map (too small).` |

`label` begins the sentence that you receive, so make it a noun. An answer has at most 300 letters.

## Tune: capability `tune`
```html
<wf-tune name="corner" type="range" label="Corners" min="0" max="40" unit="px" value="8" var="--corner" target="#card"></wf-tune>
```
`type`: `range` (`min max step unit`), `colour`, `choice`. `options="tight: Tight, loose: Loose"` for a choice, and as swatches for a colour. It sets the variable `var`, or the attribute `attr="data-…"`, on `target` (the whole page without it). Use it only when seeing helps more than asking.

## Own script
`window.wf` gives `state.get/set(key, value)`, `data.list/put/remove/watch(key, …)`, `query(name, { slug })`, `answer(name, value, sentence)`, `download(name, text)`. The first three can fail: catch it, keep working, and say that nothing is kept.

- No network, no `eval`, no `localStorage`, no `alert` or `confirm`.
- `<form>` never submits here: listen to the click of a button.
- Put data in with `textContent`, never with `innerHTML`.
- Buttons and fields have their look already. A control is at least 44 px high.

## Keys
`<wf-ask>` and `<wf-tune>` use their `name`, so each name stands once on a page. Give a result that people discuss its own `data-key`.

## Usual mistakes
- Ten questions. Ask what changes your next step, three at most, and suggest an answer.
- Options with no cost named. Say in `<small>` what each one gives up.
- A `label` that is a question: "Where do the events go?: Postgres".
- A button "Send" of your own. The viewer has it.
