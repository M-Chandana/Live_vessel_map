import { ageText, MARK_TEXT, markOf, markText, nameText, reasonText } from '../text/words.js';

const NAMES = new Intl.Collator('en');

// One row for each vessel, shown on the map or not, in order of name. Vessels without a name are last.
export function vesselRows(vessels, notShown) {
  const onMap = [...vessels.values()].map((vessel) => ({
    mmsi: vessel.mmsi,
    name: vessel.name,
    mark: markOf(vessel),
    label: markText(vessel),
    note: `${ageText(vessel.ageSeconds)} ago`,
  }));
  const others = notShown.map(({ mmsi, name, reason }) => ({
    mmsi,
    name,
    mark: 'notShown',
    label: MARK_TEXT.notShown,
    note: reasonText(reason),
  }));
  return [...onMap, ...others].sort(byName);
}

function byName(a, b) {
  return !a.name - !b.name || NAMES.compare(nameText(a.name), nameText(b.name)) || NAMES.compare(a.mmsi, b.mmsi);
}

// `kind` is a mark or "all". `search` is part of a name or number.
export function filterRows(rows, { kind, search }) {
  const wanted = search.trim().toLowerCase();
  return rows.filter((row) =>
    (kind === 'all' || row.mark === kind) &&
    (row.mmsi.includes(wanted) || nameText(row.name).toLowerCase().includes(wanted)));
}
