import { BREAK_MINUTES } from './clock.js';

const SILENT_MINUTES = 20; // From the brief.
const MINUTE = 60_000;

// Finds silences of 20 minutes or more, counting usable rows only. No row is marked: the reports
// on both sides of a silence are good. With an import number, looks at that file's rows only.
// `to` is null if the vessel did not come back before the data stopped, and `dataStopsAt` then says
// when that was.
export async function findSilences(client, importId = null) {
  const usable = 'mark IS NULL AND ($1::integer IS NULL OR import_id = $1)';
  const { rows: steps } = await client.query(
    `SELECT mmsi, "from", "to" FROM (
       SELECT mmsi, reported_at AS "from", lead(reported_at) OVER (PARTITION BY mmsi ORDER BY reported_at) AS "to"
       FROM positions WHERE ${usable}
     ) AS steps
     WHERE "to" IS NULL OR "to" - "from" >= make_interval(mins => $2)
     ORDER BY "from", mmsi`,
    [importId, SILENT_MINUTES],
  );
  // The times when the data stops: at the very end, and before each long time with no report from
  // any vessel. Two files from different days have such a break, and no vessel was silent there.
  const { rows: stops } = await client.query(
    `SELECT at FROM (
       SELECT reported_at AS at, lead(reported_at) OVER (ORDER BY reported_at) AS next
       FROM (SELECT DISTINCT reported_at FROM positions WHERE ${usable}) AS times
     ) AS steps
     WHERE next IS NULL OR next - at >= make_interval(mins => $2)
     ORDER BY at`,
    [importId, BREAK_MINUTES],
  );

  let next = 0; // Both lists are in order of time, so one pass is enough.
  return steps.flatMap(({ mmsi, from, to }) => {
    while (stops[next].at < from) next++;
    const stop = stops[next].at;
    const cameBack = to !== null && to <= stop;
    const minutes = Math.floor(((cameBack ? to : stop) - from) / MINUTE);
    return minutes >= SILENT_MINUTES ? [{ mmsi, from, to: cameBack ? to : null, dataStopsAt: cameBack ? null : stop, minutes }] : [];
  });
}
