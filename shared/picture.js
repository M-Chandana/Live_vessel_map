// What the map shows at one replay time. The API and the website both use this code, and nothing
// here depends on how that time was reached. That is why jumping and playing give the same picture.

export const CURRENT_SECONDS = 5 * 60; // Older than this is out of date.
export const TRAIL_SECONDS = 10 * 60; // How far back a trail goes.
export const GAP_SECONDS = 5 * 60; // A line is never drawn across a longer silence.

export const MOVING_KNOTS = 0.5; // A moored ship drifts a little and its course then means nothing.

export const isMoving = ({ speed }) => speed !== null && speed >= MOVING_KNOTS;

const seconds = (from, to) => (Date.parse(to) - Date.parse(from)) / 1000;

export function ageAt(reportedAt, at) {
  const ageSeconds = Math.floor(seconds(reportedAt, at));
  return { ageSeconds, status: ageSeconds <= CURRENT_SECONDS ? 'current' : 'outOfDate' };
}

// Moves the picture forward. `vessels` is a Map from vessel number to vessel. `reports` are the new
// reports up to the time `at`, oldest first. Returns a new Map and leaves the old one unchanged.
export function advance(vessels, reports, at) {
  const next = new Map(vessels);
  for (const report of reports) {
    const { latitude, longitude, reportedAt } = report;
    const trail = [...(next.get(report.mmsi)?.trail ?? []), [latitude, longitude, reportedAt]];
    next.set(report.mmsi, { ...report, trail });
  }
  for (const [mmsi, vessel] of next) {
    const trail = vessel.trail.filter(([, , time]) => seconds(time, at) <= TRAIL_SECONDS);
    next.set(mmsi, { ...vessel, trail, ...ageAt(vessel.reportedAt, at) });
  }
  return next;
}

// Splits a trail into lines of [latitude, longitude], broken wherever the vessel was silent.
export function trailLines(trail) {
  const lines = [];
  let previous = null;
  for (const [latitude, longitude, time] of trail) {
    if (previous === null || seconds(previous, time) > GAP_SECONDS) lines.push([]);
    lines.at(-1).push([latitude, longitude]);
    previous = time;
  }
  return lines.filter((line) => line.length > 1);
}
