import { parseAmount } from './money.mjs';

// The total of an invoice, in cents.
export function invoiceTotal(lines) {
  let total = 0;
  for (const line of lines) {
    total += parseAmount(line.amount) * line.quantity;
  }
  return total;
}
