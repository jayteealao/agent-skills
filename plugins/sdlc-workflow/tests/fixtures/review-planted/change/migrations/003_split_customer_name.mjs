// Splits the name of the customer into a first and a last name.
export async function up(db) {
  await db.exec('ALTER TABLE orders ADD COLUMN customer_first TEXT');
  await db.exec('ALTER TABLE orders ADD COLUMN customer_last TEXT');
  await db.exec("UPDATE orders SET customer_first = substr(customer_name, 1, instr(customer_name, ' ') - 1), customer_last = substr(customer_name, instr(customer_name, ' ') + 1)");
  await db.exec('ALTER TABLE orders DROP COLUMN customer_name');
}
