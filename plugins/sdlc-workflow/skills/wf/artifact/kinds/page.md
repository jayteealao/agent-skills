# page

For something that is read once from top to bottom: a report, a proposal, an explanation. One page answers one question.

## Write this
Plain HTML with no classes. The look of the artifact draws it. `<h1>` is the answer in one sentence, and the `<p>` after it is the lead: what it means for the reader.

| Markup | Gives |
|---|---|
| `<section><h2>` | a part with its heading |
| `<ul class="stats"><li><strong>8 min</strong> median</li>` | a row of numbers; `class="hot"` on one of them |
| `<table>`, `class="num"` on cells | figures, set to the right; `<tr class="hot">` marks one row |
| `<div class="cols"><div>…</div><div>…</div></div>` | parts side by side, one below the other on a phone |
| `<aside data-tone="warn">` | a note: good, warn, bad, or no tone |
| `<figure>` with `<figcaption>` first | a picture with its title |
| `<details><summary>` | what only some readers want |
| `class="wide"`, `class="full"` on a child of a section | more width, the whole width |
| `<p class="source">` | where a number comes from |

Charts and diagrams: read `chart.md` and `diagram.md`. Four parts need no script of yours:
- `<button data-open="why">why</button>` with `<dialog id="why"><h2>…</h2>…</dialog>` opens a side fact.
- Siblings with `data-step="Name"` become a walk, one at a time. Inside a slide they are builds.
- `data-edit="lead"` on a text lets the person change its words in place. Needs the capability `state`.
- `<wf-ask>` puts a question in the page (see `tool.md`).

## Keys
Give each part that a person may comment on a `data-key`: short, plain, the same in the next version: `cost-table`, `risk-cache`. Put it on a figure, a row or a card, not on a whole section: a press on a paragraph would then mean the section.

## Example
```html
<!doctype html><html lang="en"><head><title>Builds in eight minutes</title></head><body>
<h1>The cache took the build from 41 minutes to 8</h1>
<p>Half of all runs now end before anybody looks away. It costs €410 a month.</p>
<section><h2>What changed</h2>
<p>The key of the cache is the lock file now, not the commit.</p>
<table data-key="steps"><thead><tr><th>Step</th><th class="num">Before</th><th class="num">After</th></tr></thead>
<tbody><tr data-key="step-install"><td>Install</td><td class="num">12:10</td><td class="num">0:30</td></tr></tbody></table>
<p class="source">Source: ci runs, 1 October to 20 December</p></section>
</body></html>
```

## Usual mistakes
- A title that names the topic ("Build report") and not the answer.
- Own colours, fonts or shadows. Use the variables (`var(--accent)`, `var(--quiet)`) when you need CSS at all.
- Three equal cards with an icon where a sentence or a table says it.
- `100vh`, `position: fixed` or `sticky`: the page is as high as its text, so these land in the wrong place.
- Files from the network. The page loads only the files of its own version.
- `<form>`: it never submits here. Use a button and its click.
