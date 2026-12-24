import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { Pool } from 'pg';
import { importFile } from '../../src/imports/store.js';
import { migrate } from '../../src/migrate.js';
import { file, HEADER, row } from '../helpers.js';

// A separate, empty place in the same database, so the tables of the other tests stay as they are.
const pool = new Pool({ options: '-c search_path=migrate_test' });
pool.on('error', () => {}); // One test ends its own connection on purpose.
const tables = async () => (await pool.query("SELECT tablename FROM pg_tables WHERE schemaname = 'migrate_test' ORDER BY 1")).rows.map((r) => r.tablename);
const ALL = ['imports', 'positions', 'rejected_rows', 'schema_migrations', 'vessels'];

beforeEach(() => pool.query('DROP SCHEMA IF EXISTS migrate_test CASCADE; CREATE SCHEMA migrate_test'));
after(async () => {
  await pool.query('DROP SCHEMA migrate_test CASCADE');
  await pool.end();
});

async function folderWith(t, files) {
  const dir = await mkdtemp(join(tmpdir(), 'migrations-'));
  t.after(() => rm(dir, { recursive: true }));
  for (const [name, sql] of Object.entries(files)) await writeFile(join(dir, name), sql);
  return pathToFileURL(`${dir}/`);
}

test('an empty database gets every table, and a second start does nothing', async () => {
  assert.deepEqual(await migrate(pool), ['001_create_tables.sql']);
  assert.deepEqual(await tables(), ALL);
  assert.deepEqual(await migrate(pool), []);
});

test('two APIs starting at the same moment do not disturb each other', async () => {
  const done = await Promise.all([migrate(pool), migrate(pool)]);
  assert.deepEqual(done.flat(), ['001_create_tables.sql']);
});

test('tables made before migrations existed are refused with a clear message, and stay as they are', async () => {
  await pool.query('CREATE TABLE positions (id integer, usable boolean); INSERT INTO positions VALUES (1, true)');
  await assert.rejects(migrate(pool), /early development version.*docker compose down -v/);
  assert.deepEqual(await tables(), ['positions']);
  assert.deepEqual((await pool.query('SELECT * FROM positions')).rows, [{ id: 1, usable: true }]);
});

test('a later start keeps the data', async () => {
  await migrate(pool);
  await importFile(pool, file(HEADER + row()));
  await migrate(pool);
  assert.equal((await pool.query('SELECT * FROM positions')).rowCount, 1);
});

test('a badly named file is refused, not skipped', async (t) => {
  await assert.rejects(migrate(pool, await folderWith(t, { '002-add.sql': 'SELECT 1' })), /002-add\.sql needs a name such as/);
});

test('losing the database halfway changes nothing and gives an error', async (t) => {
  const folder = await folderWith(t, { '001_a.sql': 'CREATE TABLE a (x integer)', '002_b.sql': 'SELECT pg_terminate_backend(pg_backend_pid())' });
  await assert.rejects(migrate(pool, folder), /terminat/i);
  assert.deepEqual(await tables(), []);
});

test('only new files run, in order, and a failing one undoes everything', async (t) => {
  const good = { '002_b.sql': 'ALTER TABLE a ADD y integer', '001_a.sql': 'CREATE TABLE a (x integer)', 'notes.txt': 'not SQL' };
  assert.deepEqual(await migrate(pool, await folderWith(t, good)), ['001_a.sql', '002_b.sql']);

  const bad = { ...good, '003_c.sql': 'CREATE TABLE c (x integer)', '004_d.sql': 'CREATE TABLE oops (' };
  await assert.rejects(migrate(pool, await folderWith(t, bad)), /syntax error/);
  assert.deepEqual(await tables(), ['a', 'schema_migrations']);

  const fixed = { ...bad, '004_d.sql': 'CREATE TABLE d (x integer)' };
  assert.deepEqual(await migrate(pool, await folderWith(t, fixed)), ['003_c.sql', '004_d.sql']);
});
