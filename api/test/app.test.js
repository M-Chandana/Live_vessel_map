import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { readPort } from '../src/config.js';

let server;
let baseUrl;
let checkDatabase;
let importFile;

before(async () => {
  server = createApp({ checkDatabase: () => checkDatabase(), importFile: (file) => importFile(file) }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => server.close());

test('GET /health reports that the API is running', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('GET /health/database reports a working database', async () => {
  checkDatabase = async () => {};
  const res = await fetch(`${baseUrl}/health/database`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('GET /health/database returns 503 without internal details when the database fails', async () => {
  checkDatabase = async () => {
    throw new Error('password authentication failed for user "secret_user"');
  };
  const res = await fetch(`${baseUrl}/health/database`);
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { status: 'error', error: 'Database is not available' });

  const health = await fetch(`${baseUrl}/health`);
  assert.equal(health.status, 200, 'the API itself is still running');
});

test('an unknown address returns a JSON 404', async () => {
  const res = await fetch(`${baseUrl}/missing`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Not found' });
});

test('a malformed address returns a plain JSON 404', async () => {
  const res = await fetch(`${baseUrl}/%ZZ`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: 'Not found' });
});

test('readPort accepts valid ports and rejects bad ones', () => {
  assert.equal(readPort(undefined), 3000);
  assert.equal(readPort('8080'), 8080);
  for (const bad of ['', 'abc', '0', '65536', '30.5', '-1']) {
    assert.throws(() => readPort(bad), /API_PORT/);
  }
});
