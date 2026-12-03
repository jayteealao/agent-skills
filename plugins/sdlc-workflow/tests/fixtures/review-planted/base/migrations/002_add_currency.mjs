// Each order names its currency. Old orders are in EUR.
export async function up(db) {
  await db.transaction(async (tx) => {
    await tx.exec("ALTER TABLE orders ADD COLUMN currency TEXT NOT NULL DEFAULT 'EUR'");
    await tx.exec("UPDATE orders SET currency = 'EUR' WHERE currency IS NULL");
  });
}
