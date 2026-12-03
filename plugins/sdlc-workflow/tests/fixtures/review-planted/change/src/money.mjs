// Reads an amount such as "12.50" or "12.50 USD" into whole cents and a currency.
// An amount with no currency is in EUR.
export function parseAmount(text) {
  const m = /^(\d+)(?:\.(\d{1,2}))?(?:\s+([A-Z]{3}))?$/.exec(String(text).trim());
  if (!m) throw new Error(`not an amount: ${text}`);
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '0').padEnd(2, '0'));
  return { cents, currency: m[3] ?? 'EUR' };
}
