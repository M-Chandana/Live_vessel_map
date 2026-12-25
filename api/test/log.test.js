import assert from 'node:assert/strict';
import { test } from 'node:test';
import { logText, UserError } from '../src/errors.js';
import { loadWithLog } from '../src/imports/log.js';
import { loadDemo } from '../src/setup.js';

const file = { name: 'hour.csv\nAPI listening', bytes: Buffer.from('367000001,secret row') };

test('an import writes one short line, without the rows of the file', async () => {
  const lines = [];
  const result = { rowsRead: 9, added: 7, repeated: 2, marked: 1, importId: 4 };
  assert.equal(await loadWithLog(async () => result, file, (line) => lines.push(line)), result);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /^Import of "hour\.csv\\nAPI listening": 9 rows read, 7 added, 2 repeated, 1 marked, \d+\.\d s$/);
});

test('a refused import is logged with its reason, and other errors are left to the error handler', async () => {
  const lines = [];
  const load = (err) => loadWithLog(async () => { throw err; }, file, (line) => lines.push(line));
  await assert.rejects(load(new UserError(400, 'The file is empty.')), UserError);
  await assert.rejects(load(new Error('broken')), /broken/);
  assert.deepEqual(lines, ['Import of "hour.csv\\nAPI listening" refused with 400: The file is empty.']);
});

test('the log of an error leaves out the row that the database adds to it, and stays short', () => {
  const err = Object.assign(new Error('value too long'), { detail: 'Failing row contains (367000001, ...)' });
  assert.match(logText(err), /value too long/);
  assert.doesNotMatch(logText(err), /Failing row/);
  assert.equal(logText(new Error('x'.repeat(5000))).length, 2000);
});

test('a missing demo file is explained: where it belongs and how to get it', async () => {
  await assert.rejects(loadDemo(null, 'no-such-folder/hour.damaged.csv'), (err) => {
    for (const part of ['data/hour.damaged.csv', 'git checkout -- data', 'npm run data:damage']) assert.ok(err.message.includes(part), part);
    return true;
  });
});
