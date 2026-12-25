import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { parsePositionFile } from '../src/imports/parse.js';
import { HEADER, row } from './helpers.js';

const parse = (text) => parsePositionFile(Buffer.from(text));

test('reads a row, with UTC time and "not available" codes as unknown', () => {
  const { rows } = parse(HEADER + row({ mmsi: '012345678', name: 'BIG "D"' }));
  const { line, mmsi, reportedAt, latitude, longitude, speed, course, heading, name, vesselType, copyNumber } = rows[0];
  assert.deepEqual(
    { line, mmsi, reportedAt, latitude, longitude, speed, course, heading, name, vesselType, copyNumber },
    { line: 2, mmsi: '012345678', reportedAt: '2023-01-01T00:10:00Z', latitude: 29.5, longitude: -95, speed: 1, course: null, heading: null, name: 'BIG "D"', vesselType: 31, copyNumber: 1 },
  );
});

test('exact repeats get copy numbers, and a row with one changed value does not', () => {
  const { rows } = parse(HEADER + row() + row({ speed: '1.1' }) + row() + row());
  assert.deepEqual(rows.map((r) => r.copyNumber), [1, 1, 2, 3]);
});

test('line endings, a byte-order mark, blank lines and a missing last line break do not change the rows', () => {
  const identity = (text) => parse(text).rows.map((r) => [r.hash.toString('hex'), r.copyNumber]);
  const text = HEADER + row() + row() + row({ mmsi: '2' });
  const expected = identity(text);
  assert.deepEqual(identity(text.replaceAll('\r\n', '\n')), expected);
  assert.deepEqual(identity(`\ufeff${text}`), expected);
  assert.deepEqual(identity(text.slice(0, -2)), expected);
  assert.deepEqual(identity(`${text}\r\n\r\n`), expected);
});

test('columns may be in any order, may be missing if not needed, and extra ones are reported', () => {
  const { rows, ignoredColumns } = parse('LON,LAT,Colour,BaseDateTime,MMSI\n-95.0,29.5,red,2023-01-01T00:10:00,123456789\n');
  assert.equal(rows[0].longitude, -95);
  assert.equal(rows[0].speed, null);
  assert.deepEqual(ignoredColumns, ['Colour']);
});

test('unreadable rows are returned with line, reason and original text', () => {
  const bad = [row({ time: '2023-02-30T00:00:00' }), row({ time: '0000-01-01T00:00:00' }), row({ lat: '91' }), row({ lon: 'east' }), row({ mmsi: '' }), 'too,short\r\n'];
  const { rows, unreadable } = parse(HEADER + row() + bad.join(''));
  assert.equal(rows.length, 1);
  assert.deepEqual(unreadable.map((r) => [r.line, r.reason]), [
    [3, 'unreadable time'], [4, 'time before AIS existed'], [5, 'position outside the globe'],
    [6, 'unreadable position'], [7, 'unreadable MMSI'], [8, 'wrong number of columns'],
  ]);
  assert.equal(unreadable[5].original, 'too,short');
});

test('a time more than a day in the future is kept as unreadable, so it cannot stretch the timeline', () => {
  const now = Date.parse('2023-01-01T00:00:00Z');
  const { rows, unreadable } = parsePositionFile(Buffer.from(HEADER + row({ time: '2023-01-01T05:30:00' }) + row({ time: '2023-01-02T00:00:01' }) + row({ time: '2099-01-01T00:00:00' })), now);
  assert.deepEqual(rows.map((r) => r.reportedAt), ['2023-01-01T05:30:00Z']);
  assert.deepEqual(unreadable.map((r) => r.reason), ['time in the future', 'time in the future']);
});

test('text that is not UTF-8 is still read', () => {
  const { rows } = parsePositionFile(Buffer.from(HEADER + row({ name: 'CAF\xe9' }), 'latin1'));
  assert.equal(rows[0].name, 'CAF\xe9');
});

test('a stray quote marks its own row and leaves the others alone', () => {
  const open = row({ name: '"OPEN' });
  const { rows, unreadable } = parse(HEADER + open + row({ mmsi: '1' }) + row({ mmsi: '2' }) + open);
  assert.deepEqual(rows.map((r) => r.mmsi), ['1', '2']);
  assert.deepEqual(unreadable.map((r) => [r.line, r.reason]), [[2, 'quote that is never closed'], [5, 'quote that is never closed']]);
});

const identity = (text) => parse(text).rows.map((r) => [r.hash.toString('hex'), r.copyNumber]);

test('a change in any one column makes a different row', () => {
  const values = row().trimEnd().split(',');
  const different = { 0: '987654321', 1: '2023-01-01T00:11:00', 2: '30.5', 3: '-94.0', 4: '2.0', 5: '10.0', 6: '20.0' };
  const changed = values.map((_, i) => values.with(i, different[i] ?? '7').join(','));
  const { rows } = parse(`${HEADER}${row()}${changed.join('\n')}\n`);
  assert.equal(rows.length, 18);
  assert.ok(rows.every((r) => r.copyNumber === 1));
});

test('unknown columns match in any order and letter case, and empty ones do not count', () => {
  const values = '1,2023-01-01T00:10:00,29.5,-95';
  const file = (names, extra) => `MMSI,BaseDateTime,LAT,LON${names}\n${values}${extra}\n`;
  assert.deepEqual(identity(file(',Colour,Size', ',red,big')), identity(file(',SIZE,colour', ',big,red')));
  assert.deepEqual(identity(file(',Colour', ',')), identity(file('', '')));
  assert.deepEqual(identity(file(',', ',')), identity(file('', '')), 'a comma at the end of every line');
  assert.deepEqual(parse(file(',', ',')).ignoredColumns, []);
});

test('blank lines and a spreadsheet "sep=" line before the header are skipped', () => {
  const { rows, unreadable } = parse(`sep=,\r\n\r\n${HEADER}   \r\n${row()}`);
  assert.deepEqual([rows.length, rows[0].line, unreadable.length], [1, 5, 0]);
});

test('a last row that lost half of its line ending is still the same row', () => {
  const hashes = (text) => parse(text).unreadable.map((r) => r.hash.toString('hex'));
  const text = HEADER + row() + row({ lat: 'x' });
  assert.deepEqual(hashes(text.slice(0, -1)), hashes(text));
});

test('rows that differ only in an unknown column are not repeats', () => {
  const file = (a, b) => `MMSI,BaseDateTime,LAT,LON,Colour\n1,2023-01-01T00:10:00,29.5,-95,${a}\n1,2023-01-01T00:10:00,29.5,-95,${b}\n`;
  assert.deepEqual(parse(file('red', 'blue')).rows.map((r) => r.copyNumber), [1, 1]);
  assert.deepEqual(parse(file('red', 'red')).rows.map((r) => r.copyNumber), [1, 2]);
});

test('the same values match however they are written', () => {
  const expected = identity(HEADER + row());
  assert.deepEqual(identity(HEADER + row({ name: '"TEST"' })), expected, 'quoted');
  assert.deepEqual(identity(HEADER.toLowerCase() + row()), expected, 'lowercase header');
  assert.deepEqual(identity(HEADER.replaceAll(',', ', ') + row().replaceAll(',', ', ')), expected, 'spaces after commas');
  assert.deepEqual(identity(HEADER + row({ time: '2023-01-01 00:10:00' })), expected, 'space in the time');
  assert.deepEqual(identity(HEADER + row({ time: '2023-01-01T00:10:00Z' })), expected, 'time ending in Z');
  assert.deepEqual(identity((HEADER + row()).replaceAll('\r\n', '\r')), expected, 'old Mac line endings');
  assert.deepEqual(identity(`${(HEADER + row()).replaceAll('\r\n', '\r')}\n`), expected, 'old Mac line endings with one modern one');
  const utf16 = Buffer.from(`\ufeff${HEADER}${row()}`, 'utf16le');
  assert.deepEqual(parsePositionFile(utf16).rows.map((r) => [r.hash.toString('hex'), r.copyNumber]), expected, 'UTF-16, as PowerShell writes');
});

test('impossible values are stored as unknown and counted, but "not available" codes are not counted', () => {
  const line = (sog, cog, heading, type) => `1,2023-01-01T00:10:00,29.5,-95,${sog},${cog},${heading},A,,,${type},0,20,8,,31,A\n`;
  const { rows, unusableValues } = parse(HEADER + line('9'.repeat(400), '-5', '99999', '31.5') + line('fast', '361', '360', 'cargo') + line('102.4', '0', '0', '') + line('102.3', '360', '511', ''));
  assert.deepEqual(rows.map((r) => [r.speed, r.course, r.heading, r.vesselType]), [
    [null, null, null, null], [null, null, null, null], [null, 0, 0, null], [null, null, null, null],
  ]);
  assert.equal(unusableValues, 9);
  assert.equal(parse(HEADER + line('0', '0', '0', '0') + line('102.2', '359.9', '359', '1025')).unusableValues, 0);
});

test('a vessel number may have at most 9 digits', () => {
  const { rows, unreadable } = parse(HEADER + row() + row({ mmsi: '1234567890' }));
  assert.equal(rows.length, 1);
  assert.equal(unreadable[0].reason, 'unreadable MMSI');
});

for (const [problem, bytes, status, message] of [
  ['an empty file', Buffer.alloc(0), 400, /file is empty/],
  ['a UTF-8 file with only a byte-order mark', Buffer.from('\ufeff'), 400, /file is empty/],
  ['a UTF-16 file with only a byte-order mark', Buffer.from([0xff, 0xfe]), 400, /file is empty/],
  ['a file of blank lines', Buffer.from('\r\n  \r\n'), 400, /file is empty/],
  ['a header that is far too long', Buffer.from(`${HEADER.trimEnd()}${',x'.repeat(6000)}\n${row()}`), 400, /header.*line is too long/],
  ['a ZIP file', Buffer.from('PK\x03\x04rest'), 415, /Unzip it/],
  ['a gzip file', gzipSync('hello'), 415, /Unzip it/],
  ['an image or other binary file', Buffer.from([137, 80, 78, 71, 0, 0]), 415, /not a text file/],
  ['a missing column', Buffer.from(HEADER.replace('LAT', 'LATITUDE') + row()), 400, /missing these columns: LAT/],
  ['ordinary text', Buffer.from('hello world'), 400, /missing these columns: MMSI, BaseDateTime, LAT, LON/],
  ['only a header', Buffer.from(HEADER), 400, /no rows/],
  ['no readable row', Buffer.from(HEADER + row({ lat: '' })), 400, /None of the 1 rows could be read. Line 2: unreadable position/],
  ['an optional column given twice', Buffer.from(HEADER.replace('COG', 'SOG') + row()), 400, /more than once: SOG/],
  ['semicolons between values', Buffer.from((HEADER + row()).replaceAll(',', ';')), 400, /separated by ";".*commas/],
  ['a time in an unknown form', Buffer.from(HEADER + row({ time: '01/01/2023 00:10' })), 400, /expected a form like 2023-01-01T00:40:00/],
  ['too many lines', Buffer.from(HEADER + 'a\n'.repeat(600_001)), 413, /more than 600,000 lines. Split it/],
]) {
  test(`${problem} is refused with a clear message`, () => {
    assert.throws(() => parsePositionFile(bytes), (err) => err.status === status && message.test(err.message));
  });
}
