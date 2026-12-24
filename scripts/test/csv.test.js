import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findColumns, readRecords } from '../../shared/csv.js';

const read = (text) => [...readRecords(text)];
const fields = (text) => read(text).map((r) => r.fields);

test('reads plain records with either kind of line ending', () => {
  assert.deepEqual(fields('a,b\r\n1,\r\n\n3,4\n'), [['a', 'b'], ['1', ''], [''], ['3', '4']]);
});

test('a comma inside a quoted field does not end the field', () => {
  assert.deepEqual(fields('id,name\r\n1,"ONE, NAME"\r\n2,NEXT\r\n'), [['id', 'name'], ['1', 'ONE, NAME'], ['2', 'NEXT']]);
});

test('two quotes inside a quoted field mean one quote', () => {
  assert.deepEqual(fields('1,"THE ""BIG"" ONE",x\n'), [['1', 'THE "BIG" ONE', 'x']]);
});

test('quotes in the middle of a name are ordinary text, as in the NOAA file', () => {
  assert.deepEqual(fields('1,BIG "D",x\r\n2,KEN"WEWA"STRICKLAND,y\r\n'), [
    ['1', 'BIG "D"', 'x'],
    ['2', 'KEN"WEWA"STRICKLAND', 'y'],
  ]);
});

test('a cut-off last record is marked incomplete', () => {
  for (const tail of ['3669', '3,"HALF A NA']) {
    const last = read(`1,A\r\n2,B\r\n${tail}`).at(-1);
    assert.equal(last.complete, false);
    assert.equal(last.raw, tail);
  }
});

test('the original text can be rebuilt exactly', () => {
  const text = 'a,b\r\n1,"x\r\ny"\r\n\r\n2,BIG "D"\n3,half';
  assert.equal(read(text).map((r) => r.raw).join(''), text);
});

test('stray quotes spoil only their own lines, never the rows between them', () => {
  const records = read('1,"OPEN\n2,FINE\n3,FINE\n4,"OPEN AGAIN\n5,FINE\n');
  assert.deepEqual(records.map((r) => r.problem), ['quote that is never closed', undefined, undefined, 'quote that is never closed', undefined]);
  assert.deepEqual(records.map((r) => r.line), [1, 2, 3, 4, 5]);
  assert.deepEqual(records[1].fields, ['2', 'FINE']);
});

test('a line far longer than any real row is not split into values', () => {
  const [long, next] = read(`${','.repeat(20_000)}\n1,FINE\n`);
  assert.equal(long.problem, 'line is too long');
  assert.deepEqual(next.fields, ['1', 'FINE']);
});

test('missing or repeated columns are named', () => {
  assert.deepEqual(findColumns(['LON', 'MMSI'], ['MMSI', 'LON']), { MMSI: 1, LON: 0 });
  assert.throws(() => findColumns(['MMSI'], ['MMSI', 'LAT', 'LON']), /missing these columns: LAT, LON/);
  assert.throws(() => findColumns(['MMSI', 'LAT', 'LAT'], ['MMSI', 'LAT']), /more than once: LAT/);
});
