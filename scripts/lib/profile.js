import { COLUMNS, findProblem, NOT_AVAILABLE } from '../../shared/ais.js';
import { findColumns, readRecords } from '../../shared/csv.js';

// Counts what is in a one-hour CSV. It never changes the data and never stops at a bad row.
// Accepted: the row can be read and its position is on the globe. Whether accepted rows are
// inside the area and hour is checked separately, so a mistake in the clipping would show.
export function profileCsv(text, clip) {
  const records = readRecords(text);
  const header = records.next().value?.fields ?? [];
  const column = findColumns(header, COLUMNS);

  const rejectedByReason = {};
  const missing = Object.fromEntries(COLUMNS.map((name) => [name, { empty: 0, notAvailable: 0 }]));
  const reportsByVessel = new Map();
  const seenRows = new Set();
  const seenReports = new Set();
  const latitude = { min: null, max: null };
  const longitude = { min: null, max: null };
  const time = { min: null, max: null };
  let rowsRead = 0;
  let accepted = 0;
  let exactRepeats = 0;
  let sameVesselAndTime = 0;
  let unusualIds = 0;
  let outsideArea = 0;
  let outsideHour = 0;

  for (const { fields, problem } of records) {
    rowsRead++;
    const reason = problem ?? findProblem(fields, header, column);
    if (reason) {
      rejectedByReason[reason] = (rejectedByReason[reason] ?? 0) + 1;
      continue;
    }
    accepted++;
    const value = (name) => fields[column[name]];

    for (const name of COLUMNS) {
      if (value(name).trim() === '') missing[name].empty++;
      else if (value(name) === NOT_AVAILABLE[name]) missing[name].notAvailable++;
    }

    const mmsi = value('MMSI');
    reportsByVessel.set(mmsi, (reportsByVessel.get(mmsi) ?? 0) + 1);
    if (!/^\d{9}$/.test(mmsi)) unusualIds++;

    // Two rows for one vessel and time that are not exact repeats disagree about something.
    const whole = JSON.stringify(fields);
    const report = `${mmsi} ${value('BaseDateTime')}`;
    if (seenRows.has(whole)) exactRepeats++;
    else if (seenReports.has(report)) sameVesselAndTime++;
    seenRows.add(whole);
    seenReports.add(report);

    const lat = Number(value('LAT'));
    const lon = Number(value('LON'));
    const at = value('BaseDateTime'); // This form sorts correctly as text.
    widen(latitude, lat);
    widen(longitude, lon);
    widen(time, at);
    if (!isBetween(lat, clip.latitude) || !isBetween(lon, clip.longitude)) outsideArea++;
    if (at < clip.startUtc || at >= clip.endUtc) outsideHour++;
  }

  const count = (reason) => rejectedByReason[reason] ?? 0;
  const reports = [...reportsByVessel.values()].sort((a, b) => a - b);
  return {
    rows: { read: rowsRead, accepted, rejected: rowsRead - accepted, rejectedByReason },
    vessels: {
      distinctIds: reportsByVessel.size,
      rowsWithIdNot9Digits: unusualIds,
      reportsPerVessel: { fewest: reports[0] ?? null, median: median(reports), most: reports.at(-1) ?? null },
    },
    time: { firstUtc: time.min && `${time.min}Z`, lastUtc: time.max && `${time.max}Z` },
    coordinates: {
      latitude,
      longitude,
      invalid: { unreadable: count('unreadable position'), outsideTheGlobe: count('position outside the globe') },
    },
    missingValues: missing,
    duplicates: { exactRepeats, sameVesselAndTimeButDifferent: sameVesselAndTime },
    targetCheck: {
      latitude: clip.latitude,
      longitude: clip.longitude,
      fromUtc: `${clip.startUtc}Z`,
      beforeUtc: `${clip.endUtc}Z`,
      acceptedRowsOutsideArea: outsideArea,
      acceptedRowsOutsideHour: outsideHour,
      allInside: accepted > 0 && outsideArea === 0 && outsideHour === 0,
    },
  };
}

const isBetween = (value, { min, max }) => value >= min && value <= max;

function widen(range, value) {
  if (range.min === null || value < range.min) range.min = value;
  if (range.max === null || value > range.max) range.max = value;
}

function median(sorted) {
  if (sorted.length === 0) return null;
  const middle = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
}

// Writes the same facts for people. Every number comes from the profile.
export function toMarkdown(profile) {
  const title = `# Data profile: ${profile.file.name}\n\nMade by \`npm run data:profile\`. Do not edit by hand.\n\n`;
  if (profile.status === 'pending') return `${title}**Status: pending.** ${profile.reason}\n`;

  const { file, source, rows, vessels, time, coordinates, missingValues, duplicates, targetCheck } = profile;
  const n = (value) => (typeof value === 'number' ? value.toLocaleString('en') : value ?? 'none');
  const table = (head, body) => `| ${head.join(' | ')} |\n|${'---|'.repeat(head.length)}\n${body.map((cells) => `| ${cells.join(' | ')} |\n`).join('')}\n`;
  const reasons = Object.entries(rows.rejectedByReason).map(([reason, number]) => `${reason}: ${n(number)}`).join(', ');

  return `${title}**Every accepted row is inside the area and hour: ${targetCheck.allInside ? 'yes' : 'NO'}.** `
    + `**The file matches its manifest: ${file.matchesManifest ? 'yes' : 'NO'}.**\n\n`
    + `## Rows\n\n${table(['Check', 'Result'], [
      ['Rows read', n(rows.read)],
      ['Accepted', n(rows.accepted)],
      ['Rejected', n(rows.rejected) + (reasons && ` (${reasons})`)],
      ['Exact repeats', n(duplicates.exactRepeats)],
      ['Same vessel and time, but different values', n(duplicates.sameVesselAndTimeButDifferent)],
      ['Different vessel numbers', n(vessels.distinctIds)],
      ['Rows whose vessel number is not 9 digits', n(vessels.rowsWithIdNot9Digits)],
      ['Reports per vessel: fewest, median, most', [vessels.reportsPerVessel.fewest, vessels.reportsPerVessel.median, vessels.reportsPerVessel.most].map(n).join(', ')],
    ])}`
    + `## Time and place\n\n${table(['Value', 'Lowest', 'Highest', 'Allowed'], [
      ['Time (UTC)', time.firstUtc ?? 'none', time.lastUtc ?? 'none', `${targetCheck.fromUtc} up to, not including, ${targetCheck.beforeUtc}`],
      ['Latitude', coordinates.latitude.min ?? 'none', coordinates.latitude.max ?? 'none', `${targetCheck.latitude.min} to ${targetCheck.latitude.max}`],
      ['Longitude', coordinates.longitude.min ?? 'none', coordinates.longitude.max ?? 'none', `${targetCheck.longitude.min} to ${targetCheck.longitude.max}`],
    ])}${table(['Check', 'Rows'], [
      ['Accepted rows outside the area', n(targetCheck.acceptedRowsOutsideArea)],
      ['Accepted rows outside the hour', n(targetCheck.acceptedRowsOutsideHour)],
      ['Positions that are not numbers', n(coordinates.invalid.unreadable)],
      ['Positions outside the globe', n(coordinates.invalid.outsideTheGlobe)],
    ])}`
    + `## Missing values\n\nIn accepted rows. "Not available" is a code such as speed 102.3, which means the ship did not say.\n\n${table(['Column', 'Empty', 'Not available'],
      Object.entries(missingValues).map(([name, { empty, notAvailable }]) => [name, n(empty), name in NOT_AVAILABLE ? n(notAvailable) : '']))}`
    + `## Where the rows came from\n\nFrom the manifest of the clipping step.\n\n${table(['Rows in the NOAA download', 'Number'], [
      ['Read', n(source.rowsRead)],
      ['Kept in this file', n(source.kept)],
      ['Outside the area, the hour or both', n(source.outside)],
      ['Set aside as bad', n(source.setAsideAsBad)],
    ])}`
    + `File SHA-256: \`${file.sha256}\`\n`;
}
