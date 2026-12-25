import { advance, TRAIL_SECONDS } from '../../../shared/picture.js';
import { readTogether } from '../db.js';
import { toUtc } from '../times.js';

const REPORT = `p.mmsi, v.name, v.vessel_type AS "vesselType", p.latitude, p.longitude, p.speed, p.course, p.heading,
  p.reported_at AS "reportedAt"`;
const toReport = (row) => ({ ...row, reportedAt: toUtc(row.reportedAt) });

// The time covered by usable reports, in milliseconds. Null if there are none.
export async function readRange(pool) {
  const { rows: [{ from, to }] } = await pool.query(
    'SELECT min(reported_at) AS "from", max(reported_at) AS "to" FROM positions WHERE mark IS NULL',
  );
  return from && { from: from.getTime(), to: to.getTime() };
}

// Usable reports after one time, up to and including another, oldest first.
export async function reportsBetween(pool, after, upTo) {
  const { rows } = await pool.query(
    `SELECT ${REPORT} FROM positions p JOIN vessels v USING (mmsi)
     WHERE p.mark IS NULL AND p.reported_at > $1 AND p.reported_at <= $2
     ORDER BY p.reported_at, p.id`,
    [new Date(after), new Date(upTo)],
  );
  return rows.map(toReport);
}

// The whole picture at one time. Never uses a report from after that time.
export const pictureAt = (pool, at) => readTogether(pool, (client) => readPicture(client, at));

async function readPicture(client, at) {
  const trailStart = at - TRAIL_SECONDS * 1000;
  const range = await readRange(client);
  // For each vessel, its last report from before the trail starts.
  const { rows: before } = await client.query(
    `SELECT ${REPORT} FROM vessels v CROSS JOIN LATERAL (
       SELECT * FROM positions WHERE mmsi = v.mmsi AND mark IS NULL AND reported_at < $1
       ORDER BY reported_at DESC, id DESC LIMIT 1
     ) p`,
    [new Date(trailStart)],
  );
  const recent = await reportsBetween(client, trailStart - 1, at);
  const { rows: all } = await client.query(
    `SELECT mmsi, name, EXISTS (SELECT FROM positions p WHERE p.mmsi = v.mmsi AND p.mark IS NULL) AS "hasUsableReports"
     FROM vessels v ORDER BY name NULLS LAST, mmsi`,
  );
  const { rows: [{ imports }] } = await client.query('SELECT count(*)::integer AS imports FROM imports');

  const vessels = advance(new Map(), [...before.map(toReport), ...recent], toUtc(at));
  return {
    at: toUtc(at),
    range: range && { from: toUtc(range.from), to: toUtc(range.to) },
    imports,
    vessels: [...vessels.values()],
    notShown: all.filter(({ mmsi }) => !vessels.has(mmsi)).map(({ mmsi, name, hasUsableReports }) => (
      { mmsi, name, reason: hasUsableReports ? 'notHeardYet' : 'clockNotTrusted' })),
  };
}
