# deck

For something that is shown while someone speaks, or read slide by slide. When it will only be read, a `page` is better.

## Slides
Each `<section data-slide>` in `<main>` is one slide of 16:9. A slide is a sheet of 960 by 540 that is scaled as a whole, so a line breaks at the same word everywhere. Text is large already: set no font sizes.

| `data-layout` | Holds |
|---|---|
| none | `<h2>` with the claim, then its proof: a list, a table, a chart, `.stats`. A `<small class="source">` as the last child goes to the foot |
| `title` | `<h1>`, `<p>`, `<small>` |
| `section` | `<h2>`, `<p>` on the accent colour: a new part begins |
| `split` | `<h2>`, then two `<div>` side by side |
| `number` | `<strong>€410</strong><p>what it means</p>` |
| `quote` | `<blockquote>words<footer>who</footer></blockquote>` |
| `full` | one `<figure>` or `<img>` to the edges, and an `<h2>` over it |

- `data-step` on a part: it comes with the next press. `data-step="2"` twice makes two parts come together.
- `<aside data-notes>` holds what the speaker says. It is hidden; the key N shows it.
- `data-title` names the slide in the line of the viewer when it has no heading.
- `data-edit="claim-cost"` on a heading or a text: the person changes the words on the slide. Needs the capability `state`.

The deck turns by a press, a swipe, the arrow keys, or the line of the viewer. A slide that is reached by the line shows all its steps. Paper gets one slide a page.

## Example
```html
<!doctype html><html lang="en"><head><title>Builds in eight minutes</title></head><body><main>
<section data-slide data-layout="title"><h1>Builds in eight minutes</h1><p>What the cache changed</p></section>
<section data-slide><h2>The cache took the build from 41 minutes to 8</h2>
  <div class="stats"><div class="hot"><strong>8 min</strong>median run</div><div><strong>92%</strong>with a warm cache</div></div>
  <small class="source">Source: ci runs, 1 October to 20 December</small>
  <aside data-notes>Pause here. Ask who waited last week.</aside></section>
<section data-slide data-layout="split"><h2>Two things made the difference</h2>
  <div><ul><li data-step>The key is the lock file</li><li data-step>The tests run in two halves</li></ul></div>
  <div><p>…</p></div></section>
</main></body></html>
```

## Keys
Put a `data-key` on a figure or a number that people will discuss, not on the slide: a press on a line of text would then mean the whole slide.

## Usual mistakes
- A heading that names a topic ("Costs"). Write the claim ("The cache costs €410 a month").
- More than about 40 words. The runtime draws a full slide smaller, and past a limit it reports a fault. On a phone held upright small text cannot be read: split the slide.
- The same layout nine times. Let a `number` or a `quote` carry a turn.
- Own CSS for `[data-slide]` sizes, or `vw` and `vh` in a slide: they measure the window, not the slide.
