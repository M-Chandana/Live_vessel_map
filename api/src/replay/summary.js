import { CURRENT_SECONDS, MOVING_KNOTS } from '../../../shared/picture.js';
import { readTogether } from '../db.js';
import { toUtc } from '../times.js';
import { readRange } from './positions.js';

const MOST_STEPS = 60;
const MINUTE = 60_000;

// What is loaded, and how many vessels were moving, not moving and out of date over the whole time.
export const summary = (pool) => readTogether(pool, readSummary);

async function readSummary(client) {
  const { rows: [totals] } = await client.query(
    `SELECT coalesce(sum(clean + repeated_in_file + wrong_time_zone + unreadable), 0)::integer AS rows,
       coalesce(sum(repeated_in_file + wrong_time_zone + unreadable), 0)::integer AS marked,
       (SELECT count(*)::integer FROM vessels) AS vessels
     FROM imports`,
  );
  const range = await readRange(client);
  return {
    ...totals,
    range: range && { from: toUtc(range.from), to: toUtc(range.to) },
    activity: range ? await readActivity(client, stepsOf(range)) : [],
  };
}

// Whole minutes from the first report on, never more than 60 steps, and the very end.
export function stepsOf({ from, to }) {
  const step = Math.max(1, Math.ceil((to - from) / MINUTE / MOST_STEPS)) * MINUTE;
  const steps = [];
  for (let at = from; at < to; at += step) steps.push(at);
  return [...steps, to];
}

// Each report counts at every step until the next report of its vessel, by the same rules as the map.
// width_bucket gives the number of steps up to a time, so nothing is compared with every step.
async function readActivity(client, steps) {
  const { rows } = await client.query(
    `WITH reports AS (
       SELECT speed, reported_at, lead(reported_at) OVER (PARTITION BY mmsi ORDER BY reported_at, id) AS next
       FROM positions WHERE mark IS NULL
     ), shown AS (
       SELECT speed >= $2 AS moving, ($1::timestamptz[])[step] - reported_at <= make_interval(secs => $3) AS current, step
       FROM reports CROSS JOIN LATERAL generate_series(
         width_bucket(reported_at - interval '1 microsecond', $1::timestamptz[]) + 1,
         CASE WHEN next IS NULL THEN cardinality($1::timestamptz[]) ELSE width_bucket(next - interval '1 microsecond', $1::timestamptz[]) END
       ) AS step
     )
     SELECT step, count(*) FILTER (WHERE current AND moving)::integer AS moving,
       count(*) FILTER (WHERE current AND moving IS NOT TRUE)::integer AS "notMoving",
       count(*) FILTER (WHERE NOT current)::integer AS "outOfDate"
     FROM shown GROUP BY step ORDER BY step`,
    [steps.map((at) => new Date(at)), MOVING_KNOTS, CURRENT_SECONDS],
  );
  return rows.map(({ step, ...counts }) => ({ at: toUtc(steps[step - 1]), ...counts }));
}
