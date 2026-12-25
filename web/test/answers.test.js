import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sendFile } from '../src/components/sendFile.js';
import { fetchReport } from '../src/faults/fetchReport.js';

// Replaces fetch for one test and counts how often it is used.
function answerWith(t, answer) {
  return t.mock.method(globalThis, 'fetch', async () => answer()).mock;
}
const json = (status, body) => () => Response.json(body, { status });

test('the words of the server are shown, and a missing server gets a clear message', async (t) => {
  const file = new File(['a'], 'a.csv');
  const used = answerWith(t, json(400, { error: 'This file cannot be loaded. The column LAT is missing.' }));
  assert.deepEqual(await sendFile(file), { error: 'This file cannot be loaded. The column LAT is missing.' });
  assert.equal(used.callCount(), 1);

  t.mock.restoreAll();
  answerWith(t, () => new Response('<html>502 Bad Gateway</html>', { status: 502 }));
  assert.match((await sendFile(file)).error, /not ready/);
  await assert.rejects(fetchReport({}), /not ready/);

  t.mock.restoreAll();
  answerWith(t, () => { throw new TypeError('Failed to fetch'); });
  assert.match((await sendFile(file)).error, /cannot be reached/);
  await assert.rejects(fetchReport({}), /cannot be reached/);
});

test('an empty or far too large file is refused before it is sent', async (t) => {
  const used = answerWith(t, json(201, {}));
  assert.match((await sendFile(new File([], 'empty.csv'))).error, /empty/);
  assert.match((await sendFile({ name: 'large.csv', size: 61 * 1024 * 1024 })).error, /limit is 60 MB/);
  assert.equal(used.callCount(), 0);
});

test('a file that was edited after it was chosen has its own message', async (t) => {
  answerWith(t, () => { throw new TypeError('Failed to fetch'); });
  const changed = new File(['MMSI\n1'], 'positions.csv');
  changed.slice = () => ({ arrayBuffer: async () => { throw new Error('NotReadableError'); } });
  assert.match((await sendFile(changed)).error, /Choose it again/);
});
