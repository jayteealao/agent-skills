// The orders table.
export async function up(db) {
  await db.transaction(async (tx) => {
    await tx.exec('CREATE TABLE orders (id INTEGER PRIMARY KEY, customer_name TEXT NOT NULL, total_cents INTEGER NOT NULL, created_at TEXT NOT NULL)');
    await tx.exec('CREATE INDEX orders_created ON orders (created_at)');
  });
}
