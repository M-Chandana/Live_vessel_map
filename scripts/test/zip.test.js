import assert from 'node:assert/strict';
import { test } from 'node:test';
import { extractCutOffZip } from '../lib/zip.js';
import { buildZip, HEADER, manyRows } from './helpers.js';

const csv = HEADER + manyRows(5000);

test('opens a cut-off ZIP and returns the start of the text', () => {
  const zip = buildZip(csv);
  const { data, fileName } = extractCutOffZip(zip.subarray(0, Math.floor(zip.length / 2)));
  assert.equal(fileName, 'AIS_TEST.csv');
  assert.ok(data.length > 1000 && data.length < csv.length);
  assert.ok(csv.startsWith(data.toString('latin1')));
});

test('works out where the data starts instead of assuming byte 48', () => {
  const { data, dataOffset } = extractCutOffZip(buildZip(csv, { extra: Buffer.alloc(9) }));
  assert.equal(dataOffset, 30 + 'AIS_TEST.csv'.length + 9);
  assert.equal(data.toString('latin1'), csv);
});

test('damaged compressed data fails instead of giving partial text', () => {
  const zip = buildZip(csv);
  zip.fill(0xff, 42, 60);
  assert.throws(() => extractCutOffZip(zip), /compressed data could not be read/);
});

test('input that is not a usable ZIP fails with a clear message', () => {
  const zip = buildZip(csv);
  assert.throws(() => extractCutOffZip(Buffer.from('not a zip file, just some ordinary text')), /not the start of a ZIP/);
  assert.throws(() => extractCutOffZip(zip.subarray(0, 10)), /not the start of a ZIP/);
  assert.throws(() => extractCutOffZip(zip.subarray(0, 42)), /ends before its data starts/);
  assert.throws(() => extractCutOffZip(zip.subarray(0, 43)), /too short/);
  assert.throws(() => extractCutOffZip(buildZip(csv, { method: 0 })), /method 0 is not supported/);
  assert.throws(() => extractCutOffZip(buildZip(csv, { flags: 1 })), /encrypted/);
});
