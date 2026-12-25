import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import WebSocket from 'ws';
import { createPool } from '../../src/db.js';
import { migrate } from '../../src/migrate.js';
import { dataUrl, HEADER, row } from '../helpers.js';

const PORT = 3999;
const site = `http://127.0.0.1:${PORT}`;
let server;

// The real program, started the way Docker starts it, with an empty database.
before(async () => {
  const pool = createPool();
  await migrate(pool);
  await pool.query('TRUNCATE imports, vessels, positions, rejected_rows RESTART IDENTITY');
  await pool.end();
  server = spawn(process.execPath, [fileURLToPath(new URL('../../src/server.js', import.meta.url))], {
    env: { ...process.env, API_PORT: PORT, DEMO_FILE: fileURLToPath(dataUrl('.damaged.csv')), PLANTED_FILE: fileURLToPath(dataUrl('.planted-faults.json')) },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  // The log is read to the end, because the program would stop if nobody took its lines.
  await new Promise((resolve) => { server.stdout.setEncoding('utf8').on('data', (text) => { if (text.includes('listening')) resolve(); }); });
});
after(async () => {
  server.kill();
  await once(server, 'exit');
});

test('the demo is loaded at the start, and every address answers', { timeout: 30_000 }, async () => {
  const get = async (path) => (await fetch(site + path)).json();
  assert.deepEqual(await get('/health'), { status: 'ok' });
  assert.ok((await get('/vessels?at=2023-01-01T00:40:00Z')).vessels.length > 600);
  assert.equal((await get('/faults')).scores[0].caught, 438);
});

test('the answers are exactly what docs/openapi.json says', { timeout: 30_000 }, async () => {
  const doc = JSON.parse(await readFile(new URL('../../../docs/openapi.json', import.meta.url), 'utf8'));
  const ajv = new Ajv({ strict: false, allErrors: true }).addSchema(doc, 'api');
  const inPath = (text) => text.replaceAll('~', '~0').replaceAll('/', '~1');

  async function check(path, status, options = {}) {
    const res = await fetch(site + path, options);
    assert.equal(res.status, status, path);
    const name = path.split('?')[0];
    const method = (options.method ?? 'GET').toLowerCase();
    const matches = ajv.getSchema(`api#/paths/${inPath(name)}/${method}/responses/${status}/content/${inPath('application/json')}/schema`);
    assert.ok(matches, `${method} ${name} ${status} is described`);
    assert.ok(matches(await res.json()), `${path}: ${ajv.errorsText(matches.errors?.slice(0, 5))}`);
  }
  const upload = { method: 'POST', body: HEADER + row({ mmsi: '6' }) + row({ mmsi: '6' }) + row({ lat: 'x' }) };

  await check('/health', 200);
  await check('/health/database', 200);
  await check('/vessels?at=2023-01-01T00:40:00Z', 200);
  await check('/vessels?at=2020-01-01T00:00:00Z', 200);
  await check('/vessels?at=noon', 400);
  await check('/faults', 200);
  await check('/faults?type=wrongTimeZone&mmsi=566969000', 200);
  await check('/faults?type=other', 400);
  await check('/summary', 200);
  await check('/imports', 201, upload);
  await check('/imports', 200, upload);
  await check('/imports', 400, { method: 'POST', body: 'a,b\n1,2\n' });
  await check('/imports', 403, { ...upload, headers: { Origin: 'https://example.com' } });
});

test('loading a file updates the map in every open browser', { timeout: 30_000 }, async () => {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/replay?paused=true&at=2023-01-01T00:30:00Z`);
  await once(ws, 'message');
  const updated = once(ws, 'message');
  const answer = await fetch(`${site}/imports`, { method: 'POST', body: HEADER + row({ mmsi: '5', name: 'NEW SHIP' }) });
  assert.equal(answer.status, 201);
  const [data] = await updated;
  assert.ok(JSON.parse(data).vessels.some((vessel) => vessel.name === 'NEW SHIP'));
  ws.close();
});
