import { pageCount, pageOf } from './paging.mjs';

// The links to every page of a list. Pages are numbered from 1.
export function pageLinks(total, size, base) {
  const links = [];
  for (let page = 1; page <= pageCount(total, size); page += 1) {
    links.push(`${base}?page=${page}`);
  }
  return links;
}

// One page of the orders, as the API returns it.
export function ordersPage(orders, query) {
  const page = Math.max(1, Number.parseInt(query.page ?? '1', 10) || 1);
  return { page, items: pageOf(orders, page, 20), pages: pageLinks(orders.length, 20, '/orders') };
}
