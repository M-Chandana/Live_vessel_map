import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { UserError } from '../src/errors.js';

let server;
let url;
let received;
let result;

before(async () => {
  server = createApp({
    checkDatabase: async () => {},
    importFile: async (file) => {
      received = file;
      if (result instanceof Error) throw result;
      return result;
    },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  url = `http://127.0.0.1:${server.address().port}/imports`;
});
after(() => server.close());
beforeEach(() => {
  received = undefined;
  result = { added: 1, sameFileAsBefore: false };
});

function form(...files) {
  const body = new FormData();
  files.forEach(([field, content, name]) => body.append(field, new Blob([content]), name));
  return body;
}
const post = (body, headers) => fetch(url, { method: 'POST', body, headers });

test('accepts a form upload in a field of any name', async () => {
  const res = await post(form(['anything', 'a,b\n', 'my file.csv']));
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), result);
  assert.deepEqual(received, { name: 'my file.csv', bytes: Buffer.from('a,b\n') });
});

test('accepts the CSV as the request body, with any content type', async () => {
  for (const type of ['text/csv', 'application/x-www-form-urlencoded', 'application/octet-stream']) {
    assert.equal((await post('a,b\n', { 'Content-Type': type })).status, 201);
    assert.deepEqual(received.bytes, Buffer.from('a,b\n'));
  }
});

test('file names in any language are kept', async () => {
  await post(form(['file', 'a,b\n', 'café-船.csv']));
  assert.equal(received.name, 'café-船.csv');
});

test('the same file again returns 200, because nothing was created', async () => {
  result = { added: 0, sameFileAsBefore: true };
  assert.equal((await post('a,b\n')).status, 200);
});

test('a form with no file, or two files, is refused', async () => {
  const none = new FormData();
  none.append('note', 'hello');
  let res = await post(none);
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /form has no file/);
  res = await post(form(['a', 'x', 'a.csv'], ['b', 'y', 'b.csv']));
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /one file at a time/);
  assert.equal(received, undefined);
});

test('a damaged form is refused with a clear message', async () => {
  const res = await post('not a form', { 'Content-Type': 'multipart/form-data' });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /could not be read/);
});

test('a file over 60 MB is refused, whichever way it is sent', async () => {
  const big = Buffer.alloc(60 * 1024 * 1024 + 1, 'a');
  for (const body of [big, form(['file', big, 'big.csv'])]) {
    const res = await post(body);
    assert.equal(res.status, 413);
    assert.match((await res.json()).error, /limit is 60 MB/);
  }
  assert.equal(received, undefined);
});

test('user problems show their message, other problems do not', async () => {
  result = new UserError(400, 'The file is empty.');
  let res = await post('');
  assert.equal(res.status, 400);
  assert.deepEqual(await res.json(), { error: 'The file is empty.' });
  result = new Error('connection to 10.0.0.5 failed');
  res = await post('x');
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), { error: 'Internal server error' });
});

test('a page on another website cannot load files here', async () => {
  const res = await post('a,b\n', { Origin: 'https://example.com' });
  assert.equal(res.status, 403);
  assert.equal((await post('a,b\n', { Origin: new URL(url).origin })).status, 201);
});
