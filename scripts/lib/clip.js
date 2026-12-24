import { COLUMNS } from './config.js';
import { findColumns, readRecords } from './csv.js';
import { parseUtc } from './time.js';

const NUMBER = /^-?\d+(\.\d+)?$/;
const NOT_AVAILABLE = { SOG: '102.3', COG: '360.0', Heading: '511.0' };

// Reads every record and keeps those inside the area and the hour, unchanged and in order.
// Every record is counted exactly once: kept, outside, or set aside with a reason.
export function clipCsv(text, clip) {
  const start = parseUtc(clip.startUtc);
  const end = parseUtc(clip.endUtc);
  if (start === null || end === null || start >= end) throw new Error('The clip start and end times are not valid');

  const records = readRecords(text);
  const first = records.next().value;
  if (!first?.complete) throw new Error('The CSV has no complete header row');
  const header = first.fields;
  const column = findColumns(header, COLUMNS);

  const kept = [];
  const rejects = [];
  const vessels = new Set();
  const seen = new Set();
  const outside = { areaOnly: 0, hourOnly: 0, areaAndHour: 0 };
  const setAside = {};
  const recordsByHour = {};
  const notAvailableInKept = Object.fromEntries(Object.keys(NOT_AVAILABLE).map((name) => [name, 0]));
  let recordsRead = 0;
  let oddMmsi = 0;
  let oddMmsiInKept = 0;
  let exactRepeatsInKept = 0;
  let firstTime = null;
  let lastTime = null;
  let cutOffText = '';
  let charactersRead = first.raw.length;

  for (const { fields, raw, line, complete } of records) {
    charactersRead += raw.length;
    // The download stops mid-record. A half-written value can look valid, so never use it.
    if (!complete) {
      if (raw.includes('\n')) {
        throw new Error(`The record starting at line ${line} never ends. A closing quote is probably missing`);
      }
      cutOffText = raw;
      break;
    }
    recordsRead++;

    const reason = findProblem(fields, header, column);
    if (reason) {
      setAside[reason] = (setAside[reason] ?? 0) + 1;
      rejects.push({ line, reason, original: raw });
      continue;
    }

    const mmsi = fields[column.MMSI];
    const timeText = fields[column.BaseDateTime];
    const time = parseUtc(timeText);
    const hour = timeText.slice(0, 13);
    recordsByHour[hour] = (recordsByHour[hour] ?? 0) + 1;
    const isOddMmsi = !/^\d{9}$/.test(mmsi);
    if (isOddMmsi) oddMmsi++;

    const inArea = isBetween(Number(fields[column.LAT]), clip.latitude) && isBetween(Number(fields[column.LON]), clip.longitude);
    const inHour = time >= start && time < end;
    if (!inArea || !inHour) {
      outside[inArea ? 'hourOnly' : inHour ? 'areaOnly' : 'areaAndHour']++;
      continue;
    }

    kept.push(raw);
    vessels.add(mmsi);
    if (isOddMmsi) oddMmsiInKept++;
    const values = JSON.stringify(fields);
    if (seen.has(values)) exactRepeatsInKept++;
    seen.add(values);
    if (firstTime === null || timeText < firstTime) firstTime = timeText;
    if (lastTime === null || timeText > lastTime) lastTime = timeText;
    for (const [name, code] of Object.entries(NOT_AVAILABLE)) {
      if (fields[column[name]] === code) notAvailableInKept[name]++;
    }
  }

  const sum = (counts) => Object.values(counts).reduce((total, n) => total + n, 0);
  if (kept.length + sum(outside) + sum(setAside) !== recordsRead) {
    throw new Error('Some records were not counted exactly once');
  }
  if (charactersRead !== text.length) throw new Error('Part of the CSV was not read');
  if (kept.length === 0) throw new Error('No records were found inside the area and hour');

  return {
    csv: first.raw + kept.join(''),
    rejects,
    cutOffText,
    counts: {
      recordsRead,
      kept: kept.length,
      outside,
      setAside: { total: sum(setAside), byReason: sortKeys(setAside) },
      recordsByHour: sortKeys(recordsByHour),
      vessels: vessels.size,
      exactRepeatsInKept,
      oddMmsi,
      oddMmsiInKept,
      notAvailableInKept,
    },
    firstTime,
    lastTime,
  };
}

function findProblem(fields, header, column) {
  if (fields.length !== header.length) return 'wrong number of columns';
  // No AIS value has a line break. One usually means a stray quote has joined several rows together.
  if (fields.some((value) => value.includes('\n'))) return 'line break inside a value';
  if (parseUtc(fields[column.BaseDateTime]) === null) return 'unreadable time';
  const latitude = fields[column.LAT];
  const longitude = fields[column.LON];
  if (!NUMBER.test(latitude) || !NUMBER.test(longitude)) return 'unreadable position';
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return 'position outside the globe';
  return null;
}

const isBetween = (value, { min, max }) => value >= min && value <= max;
const sortKeys = (object) => Object.fromEntries(Object.entries(object).sort(([a], [b]) => (a < b ? -1 : 1)));
