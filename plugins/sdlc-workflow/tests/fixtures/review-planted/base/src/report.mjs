import { pageOf } from './paging.mjs';

// Prints the rows of a report, one page after another.
export function printReport(rows, size, print) {
  const pages = Math.ceil(rows.length / size);
  for (let page = 0; page < pages; page += 1) {
    print(`-- page ${page + 1} of ${pages}`);
    for (const row of pageOf(rows, page, size)) print(row.label);
  }
}
