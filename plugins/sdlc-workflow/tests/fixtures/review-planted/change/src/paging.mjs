// One page of a list. Pages are numbered from 1, as the API shows them.
export function pageOf(items, page, size) {
  const start = (page - 1) * size;
  return items.slice(start, start + size);
}

// The number of pages of a list.
export function pageCount(total, size) {
  return Math.ceil(total / size);
}
