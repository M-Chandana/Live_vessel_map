import { createHash } from 'node:crypto';
import { COLUMNS, findProblem, NOT_AVAILABLE, NUMBER } from '../../../shared/ais.js';
import { findColumns, readRecords, withoutLineEnd } from '../../../shared/csv.js';
import { formatUtc, parseUtc } from '../../../shared/time.js';
import { UserError } from '../errors.js';

const REQUIRED = ['MMSI', 'BaseDateTime', 'LAT', 'LON'];
const DAY = 24 * 60 * 60 * 1000; // A clock may be some hours wrong. More than that is no time at all.
const MAX_LINES = 600_000; // About 60 MB of real rows. Stops a file of tiny lines from using up the memory.

// The largest real value. The smallest is 0.
const LARGEST = { SOG: 102.2, COG: 360, Heading: 359, VesselType: 9999 };

const EMPTY = 'The file is empty. Send a CSV file of vessel positions.';
const KNOWN_NAMES = new Map(COLUMNS.map((name) => [name.toLowerCase(), name]));

export const sha256 = (content) => createHash('sha256').update(content).digest();

// Turns an uploaded file into rows ready to store. Rows that cannot be read are returned with a reason.
export function parsePositionFile(bytes, now = Date.now()) {
  const latest = formatUtc(now + DAY);
  const records = readRecords(decode(bytes));
  const { header, column, unknown } = readHeader(records);
  const rows = [];
  const unreadable = [];
  const copies = new Map();
  let unusableValues = 0;

  // Counts how many times a row has appeared in this file: 1 for the first, 2 for its first repeat.
  const identify = (content) => {
    const hash = sha256(content);
    const key = hash.toString('base64');
    const copyNumber = (copies.get(key) ?? 0) + 1;
    copies.set(key, copyNumber);
    return { hash, copyNumber };
  };

  for (const { fields: rawFields, raw, line, problem } of records) {
    if (line > MAX_LINES) {
      throw new UserError(413, `The file has more than ${MAX_LINES.toLocaleString('en')} lines. Split it into smaller files.`);
    }
    const original = withoutLineEnd(raw);
    if (original.trim() === '') continue; // An empty line is not a row.

    const fields = rawFields.map((text) => text.trim());
    const value = (name) => fields[column[name]] ?? '';
    if (fields.length === header.length) fields[column.BaseDateTime] = plainTime(value('BaseDateTime'));

    const reason = problem ?? findProblem(fields, header, column)
      ?? (/^\d{1,9}$/.test(value('MMSI')) ? null : 'unreadable MMSI')
      ?? (value('BaseDateTime') >= '1990' ? null : 'time before AIS existed')
      ?? (value('BaseDateTime') <= latest ? null : 'time in the future');
    if (reason) {
      unreadable.push({ line, reason, original, ...identify(`unreadable:${original}`) });
      continue;
    }

    const number = (name) => {
      if (value(name) === '') return null;
      const n = NUMBER.test(value(name)) ? Number(value(name)) : NaN;
      if (n === Number(NOT_AVAILABLE[name])) return null;
      if (n >= 0 && n <= LARGEST[name] && (name !== 'VesselType' || Number.isInteger(n))) return n;
      unusableValues++;
      return null;
    };
    rows.push({
      line,
      original,
      mmsi: value('MMSI'),
      reportedAt: `${formatUtc(parseUtc(value('BaseDateTime')))}Z`,
      latitude: Number(value('LAT')),
      longitude: Number(value('LON')),
      speed: number('SOG'),
      course: number('COG'),
      heading: number('Heading'),
      name: value('VesselName') || null,
      callSign: value('CallSign') || null,
      vesselType: number('VesselType'),
      // Uses the values, not the text, so different line endings or quoting still match.
      ...identify(JSON.stringify([...COLUMNS.map(value), ...unknown.map(({ key, index }) => [key, fields[index]]).filter(([, text]) => text !== '')])),
    });
  }

  if (rows.length === 0) {
    throw new UserError(400, unreadable.length > 0
      ? `None of the ${unreadable.length} rows could be read. Line ${unreadable[0].line}: ${explain(unreadable[0].reason)}.`
      : 'The file has a header but no rows. If you used curl, send it with --data-binary or -F, not -d.');
  }
  return { rows, unreadable, unusableValues, ignoredColumns: header.filter((name) => name !== '' && !COLUMNS.includes(name)) };
}

// Column names match in any letter case, with or without spaces around them.
function readHeader(records) {
  let first;
  // Skips blank lines and the "sep=," line that some spreadsheets write.
  do first = records.next().value; while (first && /^\s*(sep=.\s*)?$/i.test(first.raw));
  if (!first) throw new UserError(400, EMPTY);
  if (first.problem) throw new UserError(400, `This file cannot be loaded. Its header has a problem: ${first.problem}.`);

  const header = first.fields.map((name) => KNOWN_NAMES.get(name.trim().toLowerCase()) ?? name.trim());
  const separator = header.length === 1 && header[0].match(/[;\t|]/)?.[0];
  if (separator) {
    throw new UserError(400, `The values are separated by "${separator === '\t' ? 'tab' : separator}". Save the file with commas between the values.`);
  }
  try {
    // Every known column is checked, because a second SOG column would otherwise be lost silently.
    const column = findColumns(header, [...new Set([...REQUIRED, ...COLUMNS.filter((name) => header.includes(name))])]);
    // Sorted, so the same columns in another order still give the same rows.
    const unknown = header.map((name, index) => ({ key: name.toLowerCase(), index }))
      .filter(({ index }) => !COLUMNS.includes(header[index]))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    return { header, column, unknown };
  } catch (err) {
    throw new UserError(400, `This file cannot be loaded. ${err.message}.`);
  }
}

// Also accepts "2023-01-01 00:40:00" and a "Z" at the end, which mean the same UTC time.
const plainTime = (text) => text.replace(/^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d:\d\d)Z?$/, '$1T$2');

export const explain = (reason) => (reason === 'unreadable time' ? `${reason}, expected a form like 2023-01-01T00:40:00` : reason);

function decode(bytes) {
  if (bytes.length === 0) throw new UserError(400, EMPTY);
  const startsWith = (...start) => start.every((byte, i) => bytes[i] === byte);
  if (startsWith(0x50, 0x4b) || startsWith(0x1f, 0x8b)) {
    throw new UserError(415, 'The file is compressed. Unzip it and send the CSV file inside.');
  }
  const text = decodeText(bytes, startsWith(0xff, 0xfe) ? 'utf-16le' : startsWith(0xfe, 0xff) ? 'utf-16be' : 'utf-8');
  if (text.includes('\0')) throw new UserError(415, 'This is not a text file. Send a CSV file of vessel positions.');
  // Very old Mac files end their lines with "\r" only, which shows in the first line.
  const firstBreak = text.indexOf('\n');
  const firstLine = firstBreak === -1 ? text : text.slice(0, firstBreak);
  return /\r[^\r]/.test(firstLine) || firstBreak === -1 ? text.replace(/\r(?!\n)/g, '\n') : text;
}

function decodeText(bytes, encoding) {
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes); // Also drops a byte-order mark.
  } catch {
    return bytes.toString('latin1');
  }
}
