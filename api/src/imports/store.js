import { UserError } from '../errors.js';
import { findWrongClocks } from '../faults/clock.js';
import { readCover } from './covers.js';
import { explain, parsePositionFile, sha256 } from './parse.js';

const BATCH_SIZE = 5000;
const IMPORT_LOCK = 710_001; // Any fixed number. Makes imports take turns.

// Loads one file. Everything is stored, or nothing is.
export async function importFile(pool, { name, bytes }) {
  const { rows, unreadable, ...notes } = parsePositionFile(bytes);
  const fileHash = sha256(bytes);
  const wrongClocks = findWrongClocks(rows);
  for (const row of rows) row.mark = row.copyNumber > 1 ? 'repeated' : wrongClocks.has(row.mmsi) ? 'wrongTimeZone' : null;
  const rowsRead = rows.length + unreadable.length;

  const client = await pool.connect().catch(databaseLost);
  let broken;
  const noteLoss = (err) => { broken = err; }; // Without a listener, losing the connection would stop the process.
  client.on('error', noteLoss);
  try {
    await client.query('BEGIN');
    await client.query("SET LOCAL statement_timeout = '5min'"); // Another import may be holding the lock.
    await client.query('SELECT pg_advisory_xact_lock($1)', [IMPORT_LOCK]);

    const { rows: [earlier] } = await client.query('SELECT id FROM imports WHERE file_hash = $1', [fileHash]);
    if (earlier) {
      const covers = await readCover(client, rows);
      await client.query('COMMIT');
      return report({ importId: earlier.id, sameFileAsBefore: true, rowsRead, alreadyLoaded: rowsRead, unreadable, covers, notes });
    }

    const { rows: [{ id: importId }] } = await client.query(
      `INSERT INTO imports (file_name, file_hash, rows_read, clean, repeated_in_file, wrong_time_zone, already_loaded, unreadable)
       VALUES ($1, $2, $3, 0, 0, 0, $3, 0) RETURNING id`,
      [name, fileHash, rowsRead],
    );
    await saveVessels(client, rows);
    const { clean, repeatedInFile, wrongTimeZone } = await savePositions(client, importId, rows);
    const newUnreadable = await saveRejected(client, importId, unreadable);
    const alreadyLoaded = rowsRead - clean - repeatedInFile - wrongTimeZone - newUnreadable;
    await client.query(
      'UPDATE imports SET clean = $2, repeated_in_file = $3, wrong_time_zone = $4, already_loaded = $5, unreadable = $6 WHERE id = $1',
      [importId, clean, repeatedInFile, wrongTimeZone, alreadyLoaded, newUnreadable],
    );
    const covers = await readCover(client, rows);
    await client.query('COMMIT');
    return report({ importId, rowsRead, clean, repeatedInFile, wrongTimeZone, alreadyLoaded, newUnreadable, unreadable, covers, notes });
  } catch (err) {
    await client.query('ROLLBACK').catch((rollbackError) => { broken = rollbackError; });
    if (broken) databaseLost(broken); // Nothing was saved. Trying again is always safe.
    throw err;
  } finally {
    if (!broken) client.off('error', noteLoss);
    client.release(broken);
  }
}

function databaseLost(err) {
  console.error(`Import lost the database: ${err.message || err.code}`);
  throw new UserError(503, 'The database is not available. Try again in a minute.');
}

function report({
  importId, sameFileAsBefore = false, rowsRead, clean = 0, repeatedInFile = 0, wrongTimeZone = 0, alreadyLoaded, newUnreadable = 0,
  unreadable, covers, notes,
}) {
  return {
    importId,
    sameFileAsBefore,
    rowsRead,
    added: clean + repeatedInFile + wrongTimeZone + newUnreadable,
    repeated: repeatedInFile + alreadyLoaded,
    marked: repeatedInFile + wrongTimeZone + newUnreadable,
    // Counts every row read exactly once.
    breakdown: { clean, repeatedInFile, wrongTimeZone, alreadyLoaded, unreadable: newUnreadable },
    unreadableExamples: unreadable.slice(0, 5).map(({ line, reason }) => ({ line, reason: explain(reason) })),
    covers,
    ...notes, // unusableValues and ignoredColumns
  };
}

// Sends rows in batches. Each column travels as one array, which is much faster than row by row.
async function inBatches(rows, send) {
  for (let i = 0; i < rows.length; i += BATCH_SIZE) await send(rows.slice(i, i + BATCH_SIZE));
}
const columns = (rows, ...names) => names.map((name) => rows.map((row) => row[name]));

async function saveVessels(client, rows) {
  const vessels = new Map();
  for (const { mmsi, name, callSign, vesselType } of rows) {
    const known = vessels.get(mmsi);
    if (!known) vessels.set(mmsi, { mmsi, name, callSign, vesselType });
    else {
      known.name ??= name;
      known.callSign ??= callSign;
      known.vesselType ??= vesselType;
    }
  }
  // Fills in missing details, but never changes ones we already have.
  await inBatches([...vessels.values()], (batch) => client.query(
    `INSERT INTO vessels (mmsi, name, call_sign, vessel_type)
     SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::integer[])
     ON CONFLICT (mmsi) DO UPDATE SET
       name = COALESCE(vessels.name, EXCLUDED.name),
       call_sign = COALESCE(vessels.call_sign, EXCLUDED.call_sign),
       vessel_type = COALESCE(vessels.vessel_type, EXCLUDED.vessel_type)`,
    columns(batch, 'mmsi', 'name', 'callSign', 'vesselType'),
  ));
}

async function savePositions(client, importId, rows) {
  const total = { clean: 0, repeatedInFile: 0, wrongTimeZone: 0 };
  await inBatches(rows, async (batch) => {
    const { rows: [counts] } = await client.query(
      `WITH added AS (
         INSERT INTO positions (import_id, line, mmsi, reported_at, latitude, longitude, speed, course, heading,
                                original, row_hash, copy_number, mark)
         SELECT $1, line, mmsi, reported_at, latitude, longitude, speed, course, heading,
                original, row_hash, copy_number, mark
         FROM unnest($2::integer[], $3::text[], $4::timestamptz[], $5::float8[], $6::float8[], $7::float8[], $8::float8[],
                     $9::float8[], $10::text[], $11::bytea[], $12::integer[], $13::text[])
           AS t (line, mmsi, reported_at, latitude, longitude, speed, course, heading, original, row_hash, copy_number, mark)
         ORDER BY line
         ON CONFLICT (row_hash, copy_number) DO NOTHING
         RETURNING mark
       )
       SELECT count(*) FILTER (WHERE mark IS NULL)::integer AS clean,
              count(*) FILTER (WHERE mark = 'repeated')::integer AS "repeatedInFile",
              count(*) FILTER (WHERE mark = 'wrongTimeZone')::integer AS "wrongTimeZone"
       FROM added`,
      [importId, ...columns(batch, 'line', 'mmsi', 'reportedAt', 'latitude', 'longitude', 'speed', 'course', 'heading',
        'original', 'hash', 'copyNumber', 'mark')],
    );
    for (const kind of Object.keys(total)) total[kind] += counts[kind];
  });
  return total;
}

async function saveRejected(client, importId, unreadable) {
  let added = 0;
  await inBatches(unreadable, async (batch) => {
    const { rowCount } = await client.query(
      `INSERT INTO rejected_rows (import_id, line, reason, original, row_hash, copy_number)
       SELECT $1, * FROM unnest($2::integer[], $3::text[], $4::text[], $5::bytea[], $6::integer[])
       ON CONFLICT (row_hash, copy_number) DO NOTHING`,
      [importId, ...columns(batch, 'line', 'reason', 'original', 'hash', 'copyNumber')],
    );
    added += rowCount;
  });
  return added;
}
