import { blocksOf, timesByVessel } from '../faults/clock.js';
import { toUtc } from '../times.js';

// When and where the replay has the vessels of a loaded file, so that the map can go there. Null if
// it has none of them. It asks the database, because a row that was stored earlier keeps its mark.
export async function readCover(client, rows) {
  const busiest = findBusiestTime(rows);
  if (!busiest) return null;
  const { rows: [{ from, to, ...area }] } = await client.query(
    `SELECT min(reported_at) AS "from", max(reported_at) AS "to",
            min(latitude) AS south, min(longitude) AS west, max(latitude) AS north, max(longitude) AS east
     FROM positions JOIN unnest($1::text[]) AS file (mmsi) USING (mmsi)
     WHERE mark IS NULL AND reported_at BETWEEN $2 AND $3`,
    [[...new Set(rows.map(({ mmsi }) => mmsi))], new Date(busiest.from), new Date(busiest.to)],
  );
  return from && { from: toUtc(from), to: toUtc(to), ...area };
}

// A file can have breaks, or a row with a wrong date. The map can go to one time only, so this is the
// block of time with the most vessels and, among equals, with the most reports. Null if no row is used.
export function findBusiestTime(rows) {
  const blocks = blocksOf(timesByVessel(rows.filter(({ mark }) => mark === null)));
  return blocks.sort((a, b) => b.vessels - a.vessels || b.reports - a.reports)[0] ?? null;
}
