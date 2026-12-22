# chart

For numbers with a shape: a change, a comparison, a spread. Two numbers are a sentence, and a list to look things up is a table.

## The block
`<script type="application/json" data-chart>{ … }</script>` becomes a figure with title, source, a wide and a phone picture, and the data as a table.

- `title`: what the reader must see, as a sentence. `source`: where the numbers come from and which days they cover. Both are needed.
- `data`: rows (`[{ "week": "2026-11-02", "min": 41 }]`), CSV text, or the name of a `.csv` or `.json` file of the version.
- `x`, `y`: names of columns. `color`: the column with the series; at most three get a colour. `unit`: `min`, `%`, `€`.
- `highlight`: the series or bars that the title speaks of. The rest goes quiet.
- `notes`: `[{ "at": "2026-11-04", "text": "cache on" }]`. `target`: a number, or `{ "y": 10, "text": "goal" }`.

## Which kind
| Question | `kind` |
|---|---|
| How did it change? | `line`, `area` (also `share`), `slope` for two moments, `sparkline`, `calendar` for days |
| Which is larger? | `bar` (`horizontal`, `sort`, `mode`), `dot` |
| How does it spread? | `histogram`, `strip`, `range` (`low`, `high`) |
| How do two measures go together? | `dot` with two number columns, `heatmap` (`x`, `y`, `value`) |
| What makes up the total? | `waterfall` (`totals`), `waffle` in place of a pie |
| Where do we lose them? | `funnel` |
| Did we reach the goal? | `bullet` (`goal`), `stat` (`delta`, `trend`, `better`) |
| When does what happen? | `gantt` (`start`, `end`) |
| The same for many groups? | `small-multiples` (`by`, `of`) |
| Exact values? | `table` (`columns`, `bars`, `sort`, `limit`) |

## Example
```html
<script type="application/json" data-chart>
{ "id": "build-time", "kind": "line", "title": "Build time fell to 8 minutes after the cache",
  "data": "build.csv", "x": "week", "y": "minutes", "color": "branch", "unit": "min",
  "highlight": ["main"], "notes": [{ "at": "2026-11-04", "text": "cache on" }],
  "source": "ci runs, 1 October to 20 December" }
</script>
```

## Keys
Give each chart an `id` and keep it from version to version: the comments hang on `<id>` and on the values of `x` and `color`.

## Usual mistakes
- Numbers that nobody measured. A made-up number needs the word "example" in its title.
- Four or more coloured lines. Highlight one, use `small-multiples`, or join the small ones as "Other".
- A second y axis. There is none: draw two charts.
- A bar that does not start at zero. Use `dot` or `line` when the change is small.
- A chart library or an own SVG. It does not follow the look, and it has no phone picture.
- Not reading the problems that the publish returns. Each one names its fix.
