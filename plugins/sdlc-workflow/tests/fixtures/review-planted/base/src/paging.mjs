// One page of a list. Pages are numbered from 0.
export function pageOf(items, page, size) {
  return items.slice(page * size, (page + 1) * size);
}
