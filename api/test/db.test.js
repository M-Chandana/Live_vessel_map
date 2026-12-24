import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createPool } from '../src/db.js';

test('the database password is read from its file, without trailing newlines only', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'vessel-map-'));
  t.after(() => rm(dir, { recursive: true }));
  const file = join(dir, 'password');
  await writeFile(file, ' example value \n\n');

  const pool = createPool({ DB_PASSWORD_FILE: file });
  t.after(() => pool.end());
  assert.equal(await pool.options.password(), ' example value ');
});
