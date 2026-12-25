import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createPool } from '../../src/db.js';
import { loadUpload } from '../../src/imports/run.js';
import { importFile } from '../../src/imports/store.js';
import { migrate } from '../../src/migrate.js';
import { dataFile, file, HEADER, row } from '../helpers.js';

const pool = createPool();
const load = (text, name) => importFile(pool, file(text, name));
const query = async (sql) => (await pool.query(sql)).rows;

// Everything in every table, to prove that nothing changed.
async function snapshot(...tables) {
  const names = tables.length ? tables : ['imports', 'vessels', 'positions', 'rejected_rows'];
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, await query(`SELECT * FROM ${name} ORDER BY 1`)])));
}
const DATA = ['vessels', 'positions', 'rejected_rows'];

before(async () => {
  await migrate(pool);
  await migrate(pool); // Must be safe to repeat, because it runs on every start.
});
beforeEach(() => pool.query('TRUNCATE imports, vessels, positions, rejected_rows RESTART IDENTITY'));
after(() => pool.end());

test('the demo file loads: every row counted, repeats marked, nothing lost', async () => {
  const bytes = await dataFile('.damaged.csv');
  const planted = JSON.parse(await dataFile('.planted-faults.json'));
  const result = await importFile(pool, { name: 'demo.csv', bytes });

  assert.equal(result.rowsRead, planted.rows.damaged);
  assert.equal(result.added, planted.rows.damaged);
  assert.equal(result.repeated, planted.repeatedRows.count);
  // Repeated copies of wrong-time rows count as repeats.
  const shifted = planted.wrongTimeZone.rows.filter((r) => !r.isRepeatedCopy).length;
  assert.equal(result.marked, planted.repeatedRows.count + shifted);
  assert.deepEqual(result.breakdown, {
    clean: planted.rows.damaged - result.marked, repeatedInFile: planted.repeatedRows.count, wrongTimeZone: shifted, alreadyLoaded: 0, unreadable: 0,
  });
  // Counted by a separate program. The vessel with the wrong clock would stretch it to 06:29:29.
  assert.deepEqual(result.covers, {
    from: '2023-01-01T00:00:00Z', to: '2023-01-01T00:59:59Z', south: 29.20076, west: -95.29226, north: 29.81734, east: -94.50037,
  });

  // The marked rows are exactly the planted ones, and the whole file can be rebuilt from the table.
  const marked = await query("SELECT line FROM positions WHERE mark = 'repeated' ORDER BY line");
  assert.deepEqual(marked.map((r) => r.line), planted.repeatedRows.rows.map((r) => r.line));
  const stored = await query('SELECT original FROM positions ORDER BY line');
  const lines = bytes.toString('latin1').split('\r\n').slice(1, -1);
  assert.deepEqual(stored.map((r) => r.original), lines);
});

test('loading the same file twice changes no table at all', async () => {
  const text = HEADER + row() + row() + row({ mmsi: '2' }) + row({ lat: 'x' });
  const first = await load(text);
  assert.deepEqual([first.added, first.repeated, first.marked], [4, 1, 2]);
  const before = await snapshot();
  const second = await load(text, 'renamed.csv');
  assert.deepEqual([second.added, second.repeated, second.marked], [0, 4, 0]);
  assert.equal(second.sameFileAsBefore, true);
  assert.deepEqual(second.covers, first.covers, 'the map can go there again');
  assert.deepEqual(await snapshot(), before);
});

test('a file leads the map to its busiest time and to its own vessels', async () => {
  await load(HEADER + row({ mmsi: '1', lat: '10', lon: '10' })); // Another file, with the same time.
  const { covers } = await load(HEADER + row({ mmsi: '2', time: '2001-01-01T00:00:00', lat: '60', lon: '60' })
    + row({ mmsi: '2', time: '2023-01-01T00:10:00', lat: '29.6', lon: '-94.9' })
    + row({ mmsi: '2', time: '2023-01-01T00:12:00', lat: '29.5', lon: '-94.8' }));
  assert.deepEqual(covers, {
    from: '2023-01-01T00:10:00Z', to: '2023-01-01T00:12:00Z', south: 29.5, west: -94.9, north: 29.6, east: -94.8,
  });
});

test('a file leads nowhere if the replay does not have its vessels', async () => {
  const rowsAt = (mmsi, ...clocks) => clocks.map((clock) => row({ mmsi, time: `2023-01-01T${clock}:00` })).join('');
  const wrongClock = rowsAt('4', '07:00', '07:05', '07:10'); // 5:30 ahead of the others, so it is marked.
  await load(HEADER + ['1', '2', '3'].map((mmsi) => rowsAt(mmsi, '01:30', '01:35', '01:40')).join('') + wrongClock);
  await load(HEADER + rowsAt('5', '08:00')); // The replay goes on until then, but still without vessel 4.

  // Alone in a file, the same rows look right. But they are stored already, and still not used.
  const { added, covers } = await load(HEADER + wrongClock);
  assert.deepEqual([added, covers], [0, null]);
});

test('the same rows with other line endings add nothing', async () => {
  const text = HEADER + row() + row() + row({ lat: 'x' });
  await load(text);
  const before = await snapshot(...DATA);
  const result = await load(text.replaceAll('\r\n', '\n'));
  assert.deepEqual([result.added, result.repeated, result.marked], [0, 3, 0]);
  assert.deepEqual(await snapshot(...DATA), before);
});

test('an overlapping file adds only its new rows', async () => {
  const [a, b, c] = ['1', '2', '3'].map((mmsi) => row({ mmsi }));
  await load(HEADER + a + b);
  const result = await load(HEADER + b + c + c);
  assert.deepEqual(result.breakdown, { clean: 1, repeatedInFile: 1, wrongTimeZone: 0, alreadyLoaded: 1, unreadable: 0 });
  assert.deepEqual((await query('SELECT mmsi, copy_number, mark FROM positions ORDER BY id')), [
    { mmsi: '1', copy_number: 1, mark: null }, { mmsi: '2', copy_number: 1, mark: null },
    { mmsi: '3', copy_number: 1, mark: null }, { mmsi: '3', copy_number: 2, mark: 'repeated' },
  ]);
});

test('two uploads of the same file at the same moment store it once', async () => {
  const text = HEADER + Array.from({ length: 500 }, (_, i) => row({ mmsi: String(i + 1) })).join('');
  const results = await Promise.all([load(text), load(text), load(text)]);
  assert.deepEqual(results.map((r) => r.added).sort((x, y) => x - y), [0, 0, 500]);
  assert.equal((await query('SELECT count(*)::integer AS n FROM positions'))[0].n, 500);
});

test('unreadable rows are kept with their reason', async () => {
  const bad = row({ time: '2023-02-30T00:00:00' });
  const result = await load(HEADER + row() + bad);
  assert.deepEqual(result.unreadableExamples, [{ line: 3, reason: 'unreadable time, expected a form like 2023-01-01T00:40:00' }]);
  assert.deepEqual(await query('SELECT line, reason, original FROM rejected_rows'), [{ line: 3, reason: 'unreadable time', original: bad.trimEnd() }]);
});

test('a refused file leaves nothing behind', async () => {
  await assert.rejects(load(HEADER + row({ name: '"OPEN' })), { status: 400 });
  await assert.rejects(load(''), { status: 400 });
  assert.deepEqual(await snapshot(), { imports: [], vessels: [], positions: [], rejected_rows: [] });
});

test('a failure halfway through undoes everything, and the next import works', async () => {
  await pool.query('ALTER TABLE positions ADD CONSTRAINT test_break CHECK (mmsi <> \'6000\')');
  try {
    // Row 6000 is in the second batch, after 5,000 rows were already sent.
    const text = HEADER + Array.from({ length: 7000 }, (_, i) => row({ mmsi: String(i + 1) })).join('');
    await assert.rejects(load(text), /test_break/);
  } finally {
    await pool.query('ALTER TABLE positions DROP CONSTRAINT test_break');
  }
  assert.deepEqual(await snapshot(), { imports: [], vessels: [], positions: [], rejected_rows: [] });
  assert.equal((await load(HEADER + row())).added, 1);
});

test('30 different files sent at the same moment are all loaded', async () => {
  const results = await Promise.all(Array.from({ length: 30 }, (_, i) => loadUpload(file(HEADER + row({ mmsi: String(i + 1) })))));
  assert.ok(results.every((r) => r.added === 1));
  assert.equal((await query('SELECT count(*)::integer AS n FROM positions'))[0].n, 30);
});

test('uploads go through the queue, which refuses the 51st waiting file', async () => {
  const jobs = Array.from({ length: 50 }, () => loadUpload(file('hello')).catch((err) => err.status));
  assert.throws(() => loadUpload(file('hello')), { status: 503 });
  assert.deepEqual(new Set(await Promise.all(jobs)), new Set([400]));
});

test('losing the database halfway gives a clear message, leaves nothing, and trying again works', async () => {
  const fragile = createPool();
  const connect = fragile.connect.bind(fragile);
  fragile.connect = async () => {
    const client = await connect();
    const send = client.query.bind(client);
    client.query = async (...args) => {
      const result = await send(...args);
      if (/INSERT INTO imports/.test(args[0])) await pool.query('SELECT pg_terminate_backend($1)', [client.processID]);
      return result;
    };
    return client;
  };
  await assert.rejects(importFile(fragile, file(HEADER + row())), { status: 503, message: /database is not available/ });
  await fragile.end();
  assert.deepEqual(await snapshot(), { imports: [], vessels: [], positions: [], rejected_rows: [] });
  assert.equal((await load(HEADER + row())).added, 1);
});

test('the worker passes on a refusal with its status and message', async () => {
  await assert.rejects(loadUpload(file('hello')), { name: 'UserError', status: 400, message: /missing these columns/ });
});

test('when the database cannot be reached, the message says so', async () => {
  const unreachable = createPool();
  unreachable.connect = async () => { throw new Error('connect ECONNREFUSED 10.0.0.5'); };
  await assert.rejects(importFile(unreachable, file(HEADER + row())), { status: 503, message: /database is not available/ });
});

test('times are stored in UTC and unknown values as NULL', async () => {
  await load(HEADER + row({ time: '2023-01-01T00:40:00', speed: '102.3' }));
  const [position] = await query('SELECT reported_at, speed, course, heading FROM positions');
  assert.deepEqual(position, { reported_at: new Date('2023-01-01T00:40:00Z'), speed: null, course: null, heading: null });
});

test('a later file fills in missing vessel details but does not change known ones', async () => {
  await load(HEADER + row({ mmsi: '1', name: '' }) + row({ mmsi: '2', name: 'FIRST' }));
  await load(HEADER + row({ mmsi: '1', name: 'FOUND', speed: '2' }) + row({ mmsi: '2', name: 'SECOND', speed: '2' }));
  assert.deepEqual(await query('SELECT mmsi, name FROM vessels ORDER BY mmsi'), [{ mmsi: '1', name: 'FOUND' }, { mmsi: '2', name: 'FIRST' }]);
});
