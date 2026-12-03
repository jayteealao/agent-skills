// A small SQL runner over a driver that the app passes in.
export function makeDb(driver) {
  return {
    exec: (sql, params = []) => driver.run(sql, params),
    query: (sql, params = []) => driver.all(sql, params),
    async transaction(fn) {
      await driver.run('BEGIN');
      try {
        const out = await fn(this);
        await driver.run('COMMIT');
        return out;
      } catch (err) {
        await driver.run('ROLLBACK');
        throw err;
      }
    },
  };
}
