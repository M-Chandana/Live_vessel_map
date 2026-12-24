import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';

// Host, port, database and user come from the standard PG* environment variables.
// Only trailing newlines are removed from the password file, as the PostgreSQL image does.
export function createPool({ DB_PASSWORD_FILE: passwordFile } = process.env) {
  const pool = new Pool({
    connectionTimeoutMillis: 2000,
    statement_timeout: 60_000,
    ...(passwordFile && { password: async () => (await readFile(passwordFile, 'utf8')).replace(/\n+$/, '') }),
  });

  // Without this, losing an idle connection would stop the whole API.
  pool.on('error', (err) => console.error(`Database connection lost: ${err.message}`));
  return pool;
}

export async function checkDatabase(pool) {
  await pool.query({ text: 'SELECT 1', query_timeout: 2000 });
}
