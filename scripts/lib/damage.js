import { COLUMNS } from '../../shared/ais.js';
import { findColumns, readRecords } from '../../shared/csv.js';
import { formatUtc, parseUtc } from '../../shared/time.js';
import { createRandom } from './random.js';

const MINUTE = 60_000;

export const RULES = {
  repeatedShare: 0.02,
  silentMinutes: 20,
  silentStartMinute: { min: 10, max: 35 }, // Leaves time before and after the silence.
  silentVesselMaxGapMinutes: 5,
  silentVesselMinSpeedKnots: 1,
  shiftMinutes: 330, // Indian time is UTC+5:30.
  shiftedVesselMinReports: 20,
};

// Adds the three faults to a clean one-hour CSV and lists every change.
// Line numbers count the header as line 1.
export function damageCsv(text, { seed, startUtc, rules = RULES }) {
  const random = createRandom(seed);
  const start = parseUtc(startUtc);
  const { header, rows } = readRows(text);
  const vessels = groupByVessel(rows);

  // 1. One vessel goes silent.
  const silentChoices = vessels.filter((vessel) => isSteadyAndMoving(vessel, start, rules));
  if (silentChoices.length === 0) throw new Error('No vessel is suitable for the silent fault');
  const silent = random.pick(silentChoices);
  const silentStart = start + random.between(rules.silentStartMinute.min, rules.silentStartMinute.max) * MINUTE;
  const silentEnd = silentStart + rules.silentMinutes * MINUTE;
  const removed = silent.rows.filter((row) => row.time >= silentStart && row.time < silentEnd);
  const remaining = rows.filter((row) => !removed.includes(row));

  // 2. A different vessel reports Indian time, with nothing to say so.
  const shiftChoices = vessels.filter((v) => v !== silent && v.rows.length >= rules.shiftedVesselMinReports);
  if (shiftChoices.length === 0) throw new Error('No vessel is suitable for the time-zone fault');
  const shifted = random.pick(shiftChoices);
  const changed = remaining.map((row) => (row.mmsi === shifted.mmsi ? shiftTime(row, rules.shiftMinutes) : row));

  // 3. Some rows are sent twice. Each copy lands somewhere after its original.
  const repeatCount = Math.round(changed.length * rules.repeatedShare);
  const originals = random.sample(changed.map((_, index) => index), repeatCount);
  const copiesAfter = new Map();
  for (const original of originals) {
    const position = random.between(original, changed.length - 1);
    copiesAfter.set(position, [...(copiesAfter.get(position) ?? []), original]);
  }

  const output = [];
  const lineOf = new Map();
  const repeated = [];
  const wrongTimes = []; // Includes repeated copies, because their time is wrong too.
  const write = (row, isRepeatedCopy) => {
    output.push(row.raw);
    const line = output.length + 1;
    if (row.trueTimeText) wrongTimes.push({ line, trueTime: row.trueTimeText, writtenTime: row.timeText, isRepeatedCopy });
    return line;
  };
  changed.forEach((row, index) => {
    lineOf.set(index, write(row, false));
    for (const original of copiesAfter.get(index) ?? []) {
      const line = write(changed[original], true);
      repeated.push({ line, copyOfLine: lineOf.get(original), mmsi: changed[original].mmsi });
    }
  });

  const describe = (vessel) => ({ mmsi: vessel.mmsi, name: vessel.name });
  return {
    csv: header + output.join(''),
    planted: {
      seed,
      rules,
      rows: { clean: rows.length, removed: removed.length, repeatsAdded: repeated.length, damaged: output.length },
      repeatedRows: { count: repeated.length, rows: repeated },
      silentVessel: {
        ...describe(silent),
        suitableVessels: silentChoices.length,
        silentFromUtc: `${formatUtc(silentStart)}Z`,
        silentUntilUtc: `${formatUtc(silentEnd)}Z`,
        lastReportBeforeUtc: `${formatUtc(Math.max(...silent.rows.map((r) => r.time).filter((t) => t < silentStart)))}Z`,
        firstReportAfterUtc: `${formatUtc(Math.min(...silent.rows.map((r) => r.time).filter((t) => t >= silentEnd)))}Z`,
        removedRows: removed.map(({ line, raw }) => ({ cleanLine: line, original: raw })),
      },
      wrongTimeZone: {
        ...describe(shifted),
        suitableVessels: shiftChoices.length,
        shiftMinutes: rules.shiftMinutes,
        rows: wrongTimes,
      },
    },
  };
}

function readRows(text) {
  const [first, ...records] = readRecords(text);
  if (!first) throw new Error('The clean file is empty');
  const column = findColumns(first.fields, COLUMNS);
  const rows = records.map(({ fields, raw, line, complete, problem }, index) => {
    const time = parseUtc(fields[column.BaseDateTime] ?? '');
    if (problem || !complete || fields.length !== first.fields.length || time === null || line !== index + 2) {
      throw new Error(`The clean file has an unexpected row at line ${line}`);
    }
    return {
      line, raw, time,
      timeText: fields[column.BaseDateTime],
      mmsi: fields[column.MMSI],
      name: fields[column.VesselName],
      speed: Number(fields[column.SOG]),
    };
  });
  return { header: first.raw, rows };
}

function groupByVessel(rows) {
  const vessels = new Map();
  for (const row of rows) {
    if (!vessels.has(row.mmsi)) vessels.set(row.mmsi, { mmsi: row.mmsi, name: row.name, rows: [] });
    vessels.get(row.mmsi).rows.push(row);
  }
  return [...vessels.values()];
}

// Picks vessels whose silence is clearly ours: never quiet for long, and always moving,
// so that a line drawn across the gap would really be wrong.
function isSteadyAndMoving({ rows }, start, rules) {
  const times = [start, ...rows.map((row) => row.time).sort((a, b) => a - b), start + 60 * MINUTE];
  const steady = times.every((time, i) => i === 0 || time - times[i - 1] <= rules.silentVesselMaxGapMinutes * MINUTE);
  const isMoving = (row) => row.speed >= rules.silentVesselMinSpeedKnots && row.speed < 102.3; // 102.3 means unknown.
  return steady && rows.every(isMoving);
}

function shiftTime(row, minutes) {
  const time = row.time + minutes * MINUTE;
  const timeText = formatUtc(time);
  const prefix = `${row.mmsi},`;
  if (!row.raw.startsWith(prefix + row.timeText)) throw new Error(`Cannot change the time at line ${row.line}`);
  const raw = prefix + timeText + row.raw.slice(prefix.length + row.timeText.length);
  return { ...row, raw, time, timeText, trueTimeText: row.timeText };
}
