import { readdir, readFile } from 'node:fs/promises';

const FOLDER = new URL('./migrations/', import.meta.url);
const MIGRATION_LOCK = 710_002; // Any fixed number. Two APIs starting together take turns.

// Brings the tables up to date. Runs every file in migrations/ that this database has not had yet,
// in order of number. All of them succeed, or nothing changes. Never edit a file that was already
// released: add a new one with the next number.
export async function migrate(pool, folder = FOLDER) {
  const files = (await readdir(folder)).filter((name) => name.endsWith('.sql')).sort();
  const misnamed = files.find((name) => !/^\d{3}_\w+\.sql$/.test(name));
  if (misnamed) throw new Error(`The migration ${misnamed} needs a name such as 002_add_something.sql`);

  const client = await pool.connect();
  let broken;
  const noteLoss = (err) => { broken = err; }; // Without a listener, losing the connection would hide the clear message.
  client.on('error', noteLoss);
  try {
    await client.query('BEGIN');
    await client.query('SET LOCAL statement_timeout = 0'); // Changing a large table can take long.
    await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const { rows } = await client.query('SELECT name FROM schema_migrations');
    const { rows: [{ positions }] } = await client.query("SELECT to_regclass('positions') AS positions");
    if (rows.length === 0 && positions !== null) {
      throw new Error('this database was made by an early development version. Run "docker compose down -v" to delete it and start again');
    }
    const done = new Set(rows.map(({ name }) => name));
    const missing = files.filter((name) => !done.has(name));
    for (const name of missing) {
      await client.query(await readFile(new URL(name, folder), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    }
    await client.query('COMMIT');
    return missing;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {}); // The first error is the useful one.
    throw err;
  } finally {
    client.off('error', noteLoss);
    client.release(broken);
  }
}
