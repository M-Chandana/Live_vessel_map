import { ageText, nameText, reasonText } from '../text/words.js';

const NAMES = new Intl.Collator('en');

// One row for each vessel, shown on the map or not, in order of name. Vessels without a name are last.
export function vesselRows(vessels, notShown) {
  const rows = [
    ...[...vessels.values()].map(({ mmsi, name, status, ageSeconds }) => ({ mmsi, name, status, note: `${ageText(ageSeconds)} old` })),
    ...notShown.map(({ mmsi, name, reason }) => ({ mmsi, name, status: 'notShown', note: reasonText(reason) })),
  ];
  return rows.sort((a, b) => !a.name - !b.name || NAMES.compare(nameText(a.name), nameText(b.name)) || NAMES.compare(a.mmsi, b.mmsi));
}

export function countRows(rows) {
  const counts = { all: rows.length, current: 0, outOfDate: 0, notShown: 0 };
  for (const { status } of rows) counts[status] += 1;
  return counts;
}

// `status` is a status or "all". `search` is part of a name or number.
export function filterRows(rows, { status, search }) {
  const wanted = search.trim().toLowerCase();
  return rows.filter((row) =>
    (status === 'all' || row.status === status) &&
    (row.mmsi.includes(wanted) || nameText(row.name).toLowerCase().includes(wanted)));
}
