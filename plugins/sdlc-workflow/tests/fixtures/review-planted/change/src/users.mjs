import { log } from './log.mjs';

// Reads one user. Returns null when there is no such user.
export async function findUser(db, id) {
  const rows = await db.query('SELECT id, first, last FROM users WHERE id = ?', [id]);
  return rows[0] ?? null;
}

// The name of a user as the app shows it.
export async function displayName(db, id) {
  const user = await findUser(db, id);
  if (!user) log.warn(`no user ${id}`);
  return `${user.first} ${user.last}`.trim();
}
