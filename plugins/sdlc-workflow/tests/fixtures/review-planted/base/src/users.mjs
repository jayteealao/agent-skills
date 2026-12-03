// Reads one user. Returns null when there is no such user.
export async function findUser(db, id) {
  const rows = await db.query('SELECT id, first, last FROM users WHERE id = ?', [id]);
  return rows[0] ?? null;
}
