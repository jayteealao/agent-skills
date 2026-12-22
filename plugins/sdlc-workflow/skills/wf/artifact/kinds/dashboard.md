# dashboard

For a state that is looked at often: is it good, and where is it not? A result that is read once is a `page`.

## Order
1. `<h1>`: the state in one sentence ("Two of nine slices wait for a decision").
2. One row of three to five numbers. Mark at most one with `class="hot"`, and a bad one with `data-tone="bad"`.
3. The one chart or table that explains the hot number.
4. The rest, in `<div class="cols">` or below.

## Numbers
`<ul class="stats"><li data-key="stat-open"><strong>2</strong> wait for you</li></ul>`, or a `stat` chart (`chart.md`) when each number has a change.

## Live rows
`<wf-live>` fills a `<template>` with rows and follows them by itself. The rows come from a named view of wf (`query`), or from what you keep on this page with `artifact keep` (`data`).

| Attribute | Meaning |
|---|---|
| `query` | `workflows`, `slices`, `findings` or `runs` |
| `data` | in place of `query`: the key of your own rows. Each item is a row with its fields, and `id`, `at` and `by` |
| `slug` | the workflow; `slices` and `findings` need it |
| `where` | `group=blocked`, `field!=value`, `done>3`, `!plan`; join two with `&` |
| `sort`, `limit` | a field, `-field` turns the order round; the most rows |
| `by` | the field that names a row; it keeps the comments on their rows |
| `every` | seconds between two readings, 30 by default, `0` for none |

In the template: `{{field}}`, or `{{field|ago}}`, `|date`, `|number`, `|percent`, `|count`, `|words`. `data-if="group=blocked"` keeps an element only for some rows. Outside it, `data-live="count"` or `data-live="count:status=done"` shows a count. `<p data-when="empty">` is what stands there with no rows; `loading` and `error` work the same way and have their own words.

For one of several values write `severity=BLOCKER|HIGH`.

Fields: workflows `slug title stage status group slices done updated run`, where `group` is `active`, `blocked` or `completed`; slices `slice status plan implement verify result complexity after`; findings `id severity title file slice`, with the severities `BLOCKER HIGH MED LOW NIT`; runs `slug state stage slice at says`.

## Example
```html
<h1>Where the work stands</h1>
<wf-live query="workflows" where="group!=completed" sort="-updated" by="slug">
  <table><thead><tr><th>Work</th><th>Stage</th><th class="num">Slices</th><th>Changed</th></tr></thead>
  <tbody><template><tr>
    <td><b>{{title}}</b></td><td>{{stage}} <mark data-if="group=blocked">waits</mark></td>
    <td class="num">{{done}} of {{slices}}</td><td>{{updated|ago}}</td>
  </tr></template></tbody></table>
  <p data-when="empty">Nothing is open. Good.</p>
</wf-live>
```

Your own rows, for work that you do now:
```html
<wf-live data="build">
  <p><b data-live="count:state=done"></b> of <b data-live="count"></b> steps are done</p>
  <table><tbody><template><tr><td>{{name}}</td><td>{{state}}</td><td>{{at|ago}}</td></tr></template></tbody></table>
  <p data-when="empty">Not begun.</p>
</wf-live>
```

## Keys
`stat-<name>` for a number, the `id` of a chart for the chart. Rows of `wf-live` get `<query>/<by>` by themselves.

## Usual mistakes
- Twelve equal tiles. One number is the answer, and the others explain it.
- A number with no unit, no period or no source.
- Numbers typed into a page that says "now". Use `wf-live`, or write the date beside them.
- A colour as the only sign of trouble. Say it in a word too.
