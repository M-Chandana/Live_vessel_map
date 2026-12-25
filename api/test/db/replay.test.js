import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { advance } from '../../../shared/picture.js';
import { createPool } from '../../src/db.js';
import { importFile } from '../../src/imports/store.js';
import { pictureAt, readRange, reportsBetween } from '../../src/replay/positions.js';
import { createSession } from '../../src/replay/session.js';
import { serveReplay } from '../../src/replay/socket.js';
import { migrate } from '../../src/migrate.js';
import { dataFile, file, HEADER, interrupted, row } from '../helpers.js';

const pool = createPool();
const time = (text) => Date.parse(`2023-01-01T${text}Z`);
const SHIFTED = '566969000'; // THOR FEARLESS, whose clock is wrong.
const SILENT = '367683020'; // CAPT JIM, silent from 00:20:17 to 00:41:28.
let server;
let url;
let dataChanged;

before(async () => {
  await migrate(pool);
  await pool.query('TRUNCATE imports, vessels, positions, rejected_rows RESTART IDENTITY');
  await importFile(pool, { name: 'demo.csv', bytes: await dataFile('.damaged.csv') });
  server = createServer().listen(0, '127.0.0.1');
  dataChanged = serveReplay(server, pool);
  await once(server, 'listening');
  url = `ws://127.0.0.1:${server.address().port}/replay`;
});
after(async () => {
  server.closeAllConnections();
  server.close();
  await pool.end();
});

// Does what a browser does: keeps a picture, and moves it forward with each message.
function createBrowser() {
  let vessels = new Map();
  let notShown = [];
  let at;
  return {
    receive(message) {
      at = message.at;
      if (message.type === 'picture') {
        vessels = new Map(message.vessels.map((vessel) => [vessel.mmsi, vessel]));
        notShown = message.notShown;
      } else if (message.type === 'reports') {
        vessels = advance(vessels, message.reports, message.at);
        notShown = notShown.filter(({ mmsi }) => !vessels.has(mmsi));
      }
    },
    picture: () => ({ at, notShown, vessels: [...vessels.values()].sort((a, b) => (a.mmsi < b.mmsi ? -1 : 1)) }),
  };
}

// Plays the real data with a real session. Only the clock on the wall is replaced.
async function playTo(target, { rate, from = '00:00:00', stepSeconds = 0.25 }) {
  let real = 0;
  const browser = createBrowser();
  const session = createSession({
    source: { range: () => readRange(pool), picture: (at) => pictureAt(pool, at), reports: (after, upTo) => reportsBetween(pool, after, upTo) },
    send: (message) => browser.receive(JSON.parse(JSON.stringify(message))),
    onFailure: (err) => { throw err; },
    now: () => real,
  });
  await session.start({ rate, at: time(from) });
  while (Date.parse(browser.picture().at) < time(target)) {
    real += stepSeconds * 1000;
    await session.tick();
  }
  return browser.picture();
}

async function jumpTo(target) {
  const browser = createBrowser();
  browser.receive({ type: 'picture', ...JSON.parse(JSON.stringify(await pictureAt(pool, time(target)))) });
  return browser.picture();
}

test('jumping to 00:40 shows exactly the same picture as playing to 00:40, at 1x and 10x', async () => {
  const jumped = await jumpTo('00:40:00');
  assert.ok(jumped.vessels.length > 600);
  assert.ok(jumped.vessels.some((vessel) => vessel.trail.length > 5), 'trails are compared too');
  const [normal, fast] = await Promise.all([playTo('00:40:00', { rate: 1, stepSeconds: 1 }), playTo('00:40:00', { rate: 10 })]);
  assert.deepEqual(normal, jumped);
  assert.deepEqual(fast, jumped);
});

test('the same holds at other times, wherever playing started', async () => {
  // The first ends on the exact second of a report. The second crosses a silence.
  await Promise.all([['00:10:00', '00:20:17'], ['00:20:18', '00:41:28'], ['00:50:07', '00:59:59']].map(async ([from, to]) => {
    assert.deepEqual(await playTo(to, { rate: 10, from }), await jumpTo(to), `${from} to ${to}`);
  }));
});

// Works everything out again from the file itself, without the database or the API's code.
test('the picture at 00:40 matches the file, and uses nothing from later', async () => {
  const lines = (await dataFile('.damaged.csv')).toString('latin1').split('\r\n').slice(1, -1).map((line) => line.split(','));
  const latest = new Map();
  for (const [mmsi, at, lat, lon] of lines) {
    if (mmsi === SHIFTED || at > '2023-01-01T00:40:00') continue;
    if (!latest.has(mmsi) || at > latest.get(mmsi).at) latest.set(mmsi, { at, lat: Number(lat), lon: Number(lon) });
  }
  const { vessels, notShown } = await jumpTo('00:40:00');
  assert.equal(vessels.length, latest.size);
  for (const vessel of vessels) {
    const expected = latest.get(vessel.mmsi);
    const age = (time('00:40:00') - Date.parse(`${expected.at}Z`)) / 1000;
    assert.deepEqual([vessel.latitude, vessel.longitude, vessel.reportedAt, vessel.ageSeconds, vessel.status],
      [expected.lat, expected.lon, `${expected.at}Z`, age, age <= 300 ? 'current' : 'outOfDate'], vessel.mmsi);
  }
  assert.equal(vessels.length + notShown.length, 672);
});

test('the silent vessel goes out of date, and the wrong-clock vessel is listed but has no position', async () => {
  const { vessels, notShown } = await jumpTo('00:40:00');
  const silent = vessels.find((vessel) => vessel.mmsi === SILENT);
  assert.deepEqual([silent.status, silent.reportedAt, silent.trail], ['outOfDate', '2023-01-01T00:20:17Z', []]);
  assert.deepEqual(notShown.filter((vessel) => vessel.reason === 'clockNotTrusted').map((vessel) => vessel.mmsi), [SHIFTED]);
  const { to } = await readRange(pool);
  assert.equal(to, time('00:59:59'), 'the wrong clock does not stretch the replay');
});

test('marked rows never reach the map, neither copies nor wrong-clock rows', async () => {
  const lines = new Set((await dataFile('.damaged.csv')).toString('latin1').split('\r\n').slice(1, -1)); // A Set drops the copies.
  const inTrail = new Map();
  for (const line of lines) {
    const [mmsi, at] = line.split(',');
    if (mmsi !== SHIFTED && at >= '2023-01-01T00:30:00' && at <= '2023-01-01T00:40:00') inTrail.set(mmsi, (inTrail.get(mmsi) ?? 0) + 1);
  }
  for (const { mmsi, trail } of (await jumpTo('00:40:00')).vessels) assert.equal(trail.length, inTrail.get(mmsi) ?? 0, mmsi);

  // The wrong clock says 05:30 to 06:30: first inside the last ten minutes, then before them.
  for (const at of ['05:50:00', '07:00:00']) {
    assert.ok(!(await jumpTo(at)).vessels.some((vessel) => vessel.mmsi === SHIFTED), at);
  }
  assert.deepEqual((await reportsBetween(pool, time('01:00:00'), time('07:00:00'))), []);
});

test('finding the last position of each vessel uses the index', async () => {
  await pool.query('ANALYZE positions');
  const asked = [];
  const watched = { connect: async () => {
    const client = await pool.connect();
    const query = (text, values) => { asked.push([text, values]); return client.query(text, values); };
    return { query, on: (...args) => client.on(...args), off: (...args) => client.off(...args), release: (err) => client.release(err) };
  } };
  await pictureAt(watched, time('00:40:00'));
  const [text, values] = asked.find(([sql]) => sql.includes('LATERAL'));
  const { rows } = await pool.query(`EXPLAIN ${text}`, values);
  assert.match(rows.map((r) => r['QUERY PLAN']).join('\n'), /Index Scan using positions_vessel_time/);
});

test('fifty people jumping at the same moment all get their picture', async () => {
  const expected = await pictureAt(pool, time('00:40:00'));
  const pictures = await Promise.all(Array.from({ length: 50 }, () => pictureAt(pool, time('00:40:00'))));
  assert.ok(pictures.every((picture) => picture.vessels.length === expected.vessels.length));
  assert.equal(pool.idleCount, pool.totalCount, 'every connection was given back');
});

test('a plain connection with no options receives positions, and other addresses are refused', async () => {
  const ws = new WebSocket(url);
  const messages = [];
  await new Promise((resolve) => {
    ws.on('message', (data) => {
      messages.push(JSON.parse(data));
      if (messages.filter((m) => m.type === 'reports').length === 2) resolve();
    });
  });
  assert.deepEqual([messages[0].type, messages[0].at, messages[0].playing], ['picture', '2023-01-01T00:00:00Z', true]);
  assert.ok(messages.flatMap((m) => m.reports ?? []).length > 0);
  ws.close();

  const wrong = new WebSocket(url.replace('replay', 'other'));
  const [err] = await once(wrong, 'error');
  assert.match(err.message, /404/);
});

test('over a real connection, reports come in order, none twice, none early, and 10x is ten times as fast', async () => {
  const ws = new WebSocket(`${url}?rate=10&at=2023-01-01T00:30:00Z`);
  const messages = [];
  ws.on('message', (data) => messages.push({ ...JSON.parse(data), received: performance.now() }));
  await new Promise((resolve) => { setTimeout(resolve, 3000); });
  ws.close();

  const [picture, ...steps] = messages;
  assert.equal(picture.type, 'picture');
  let previous = picture.at;
  for (const { type, at, reports } of steps) {
    assert.equal(type, 'reports');
    const times = reports.map((report) => report.reportedAt);
    assert.deepEqual(times, times.toSorted());
    assert.ok(times.every((reported) => reported > previous && reported <= at), `${previous} to ${at}`);
    previous = at;
  }
  const last = steps.at(-1);
  const speed = (Date.parse(last.at) - Date.parse(picture.at)) / (last.received - picture.received);
  assert.ok(speed > 9 && speed < 11, `${speed.toFixed(1)} times as fast`);
});

test('every open browser gets a new picture when a file is loaded', async () => {
  const ws = new WebSocket(`${url}?paused=true&at=2023-01-01T00:30:00Z`);
  const [first] = await once(ws, 'message');
  dataChanged();
  const [second] = await once(ws, 'message');
  assert.deepEqual(JSON.parse(second), JSON.parse(first));
  assert.equal(JSON.parse(second).at, '2023-01-01T00:30:00Z');
  assert.equal(JSON.parse(second).imports, 1);
  ws.close();
});

test('too many browsers are refused, and one that floods the server with messages is disconnected', { timeout: 20_000 }, async () => {
  const small = createServer().listen(0, '127.0.0.1');
  serveReplay(small, pool, { maxBrowsers: 1 });
  await once(small, 'listening');
  const address = `ws://127.0.0.1:${small.address().port}/replay?paused=true`;
  const first = new WebSocket(address);
  await once(first, 'message');
  const [err] = await once(new WebSocket(address), 'error');
  assert.match(err.message, /503/);

  for (let i = 0; i < 5000; i++) first.send('{"type":"pause"}');
  const [code] = await once(first, 'close');
  assert.equal(code, 1008);
  const next = new WebSocket(address); // The place is free again.
  await once(next, 'message');
  for (let i = 0; i < 50; i++) next.send('nonsense');
  assert.equal((await once(next, 'close'))[0], 1008);
  small.close();
});

test('a page on another website is refused, and a very long message ends the connection', async () => {
  const foreign = new WebSocket(url, { origin: 'https://example.com' });
  const [err] = await once(foreign, 'error');
  assert.match(err.message, /403/);

  const ws = new WebSocket(`${url}?paused=true`);
  await once(ws, 'message');
  ws.send('x'.repeat(2000));
  const [code] = await once(ws, 'close');
  assert.equal(code, 1009);
});

// Last, because it replaces the data.
test('of two reports in the same second, the later one in the file counts, however the time was reached', async () => {
  await pool.query('TRUNCATE imports, vessels, positions, rejected_rows RESTART IDENTITY');
  const same = ['29.1', '29.2', '29.3'].map((lat) => row({ mmsi: '7', time: '2023-01-01T00:10:00', lat })).join('');
  await importFile(pool, file(HEADER + row({ mmsi: '7', time: '2023-01-01T00:00:00' }) + same + row({ mmsi: '8', time: '2023-01-01T01:00:00' })));
  for (const at of ['00:10:00', '00:50:00']) {
    const { vessels: [vessel] } = await jumpTo(at);
    assert.equal(vessel.latitude, 29.3, at);
  }
  assert.deepEqual(await playTo('00:10:00', { rate: 10 }), await jumpTo('00:10:00'));
});

test('one vessel at every kind of moment: before, exact, between, silent, back, and with bad rows', async () => {
  await pool.query('TRUNCATE imports, vessels, positions, rejected_rows RESTART IDENTITY');
  assert.deepEqual(await pictureAt(pool, time('00:10:00')), { at: '2023-01-01T00:10:00Z', range: null, imports: 0, vessels: [], notShown: [] });

  const report = (clock, lat, more = {}) => row({ mmsi: '7', time: `2023-01-01T${clock}`, lat, ...more });
  const copy = report('00:12:00', '29.2');
  await importFile(pool, file(HEADER + report('00:10:00', '29.1') + copy + copy + report('00:13:00', '95.0') + report('00:40:00', '29.3')));
  const at = async (clock) => {
    const { vessels, notShown } = await pictureAt(pool, time(clock));
    return vessels.length ? vessels.map((v) => [v.latitude, v.reportedAt.slice(11, 19), v.ageSeconds, v.status, v.trail.length]) : notShown.map((v) => v.reason);
  };
  assert.deepEqual(await at('00:09:59'), ['notHeardYet']);
  assert.deepEqual(await at('00:10:00'), [[29.1, '00:10:00', 0, 'current', 1]]);
  assert.deepEqual(await at('00:11:59'), [[29.1, '00:10:00', 119, 'current', 1]]);
  assert.deepEqual(await at('00:13:00'), [[29.2, '00:12:00', 60, 'current', 2]], 'the copy and the impossible position are not used');
  assert.deepEqual(await at('00:17:01'), [[29.2, '00:12:00', 301, 'outOfDate', 2]]);
  assert.deepEqual(await at('00:39:59'), [[29.2, '00:12:00', 1679, 'outOfDate', 0]], 'nothing is guessed during the silence');
  assert.deepEqual(await at('00:40:00'), [[29.3, '00:40:00', 0, 'current', 1]]);
});

test('a file loaded while a picture is being made does not give a half-changed picture', async () => {
  const before = await pictureAt(pool, time('00:50:00'));
  const extra = () => importFile(pool, file(HEADER + row({ mmsi: '99', time: '2023-01-01T00:05:00' })));
  assert.deepEqual(await pictureAt(interrupted(pool, extra), time('00:50:00')), before);
  assert.ok((await pictureAt(pool, time('00:50:00'))).vessels.some((vessel) => vessel.mmsi === '99'));
});
