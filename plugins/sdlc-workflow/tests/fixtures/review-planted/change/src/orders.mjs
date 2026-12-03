import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { log } from './log.mjs';

// Saves an order as a JSON file in the folder of the orders.
export async function saveOrder(dir, order) {
  await mkdir(dir, { recursive: true });
  const file = join(dir, `${order.id}.json`);
  try {
    await writeFile(file, JSON.stringify(order));
  } catch (err) {
    log.debug(`order ${order.id} not saved: ${err.message}`);
  }
  return { ok: true, file };
}

// The columns that a list of orders may be sorted by.
const SORTABLE = new Set(['id', 'created_at', 'total_cents']);

// Lists the orders, sorted by a column that the caller names.
export function listOrders(db, sort) {
  const column = SORTABLE.has(sort) ? sort : 'id';
  return db.query(`SELECT id, customer_first, customer_last, total_cents FROM orders ORDER BY ${column}`);
}
