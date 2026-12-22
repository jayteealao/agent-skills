# sheet

For numbers that someone will change to see what follows: a budget, an estimate, a comparison with weights. For numbers that only have to be read, use a table or a chart.

## The element
```html
<wf-sheet key="budget" label="What the move costs"><table>
<thead><tr><th data-id="item">Item</th><th data-id="n" data-type="number">Pieces</th>
  <th data-id="each" data-type="money" data-unit="EUR">Each</th>
  <th data-id="cost" data-type="money" data-unit="EUR" data-total="sum">Cost</th></tr></thead>
<tbody><tr data-id="van"><td>Van</td><td>2</td><td>180</td><td>=B1*C1</td></tr>
<tr data-id="boxes"><td>Boxes</td><td>60</td><td>2.40</td><td>=B2*C2</td></tr></tbody>
</table></wf-sheet>
```

| Where | Attribute | Meaning |
|---|---|---|
| `wf-sheet` | `key`, `label` | the name of the data; the title |
| | `fill` | the whole window |
| | `fixed` | to read only |
| | `cols`, `rows` | an empty sheet, with no table inside |
| `<th>` | `data-type` | `text number money percent date check choice`; none takes anything |
| | `data-unit` | `EUR` for money, any word for a number |
| | `data-digits` | places after the point |
| | `data-options` | `open, ordered, here` for `choice` |
| | `data-total` | `sum average min max count`, in a row at the foot |
| | `data-id` | the name of the column in the data; without it the letter |
| `<tr>` | `data-id` | the name of the row in the data |

## Formulas
A cell that starts with `=`. Row 1 is the first row under the head. `+ - * / ^ &`, `= <> < > <= >=`, `%`, `"text"`, `A1`, `$A$1`, `A1:B9`, `D:D`, and `SUM AVERAGE MIN MAX COUNT ROUND ABS IF AND OR NOT`. Write numbers plainly (`2.40`) and dates as `2026-03-09`; two dates can be subtracted. A cell that needs its own result shows `#CYCLE`, and the others say `#DIV/0 #REF #NAME #VALUE #ERR`.

The person uses arrow keys, pastes from another program, copies formulas, adds rows, and undoes.

## Your changes
Needs the capability `data`. Read it with `artifact data <id> <key>`, write with `artifact keep`. One item for each row, by its `data-id`, with one field for each column: `{ "n": "3" }`. Values are text, as typed. A new row: `{ "at": 3000, "item": "Lift", "n": "1" }`; the rows of the HTML stand at 1000, 2000 and so on.

## Keys
A cell has the key `<key>/<row>.<column>` by itself.

## Usual mistakes
- Results typed as numbers. Write the formula, so that a change goes through.
- No `data-id` on rows and columns: with an inserted column the old changes land in the wrong place.
- More than about 8 columns. A phone shows two or three at a time.
- Assumptions hidden in a formula (`=B1*1.19`). Give each one its own cell and name.
