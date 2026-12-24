import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';

// Host, port, database and user come from the standard PG* environment variables.
// Only trailing newlines are removed from the password file, as the PostgreSQL image does.
export function createPool({ DB_PASSWORD_FILE: passwordFile } = process.env) {
  const pool = new Pool({
    connectionTimeoutMillis: 10_000, // Also the longest wait for a free connection when many people jump at once.
    statement_timeout: 60_000,
    ...(passwordFile && { password: async () => (await readFile(passwordFile, 'utf8')).replace(/\n+$/, '') }),
  });

  // Without this, losing an idle connection would stop the whole API.
  pool.on('error', (err) => console.error(`Database connection lost: ${err.message}`));
  return pool;
}

// Runs several reads that all see the data as it was at one moment, even while a file is being
// loaded. They share one connection, so that many people asking at once can take turns.
export async function readTogether(pool, read) {
  const client = await pool.connect();
  let broken;
  const noteLoss = (err) => { broken = err; }; // Without a listener, losing the connection would stop the API.
  client.on('error', noteLoss);
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const result = await read(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch((rollbackError) => { broken = rollbackError; });
    throw err;
  } finally {
    client.off('error', noteLoss);
    client.release(broken);
  }
}

export async function checkDatabase(pool) {
  await pool.query({ text: 'SELECT 1', query_timeout: 2000 });
}

// True when a query failed because the database is gone, not because the query was wrong.
export const isConnectionLoss = (err) => /^(08|57P)|^(ECONN|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|EHOSTUNREACH)/.test(err.code ?? '')
  || /^(Connection terminated|timeout exceeded when trying to connect)|connection error and is not queryable/.test(err.message ?? '');
