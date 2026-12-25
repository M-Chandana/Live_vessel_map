import { markOf } from '../text/words.js';

// How many vessels there are of each kind at the time on the clock. The tiles, their explanations and
// the numbers above the chart all come from here, so they can never disagree. Without a time on the
// clock nothing is known yet. That is not the same as 0 vessels, so the answer is null.
export function countFleet({ at, vessels, notShown }) {
  if (!at) return null;

  const fleet = {
    all: vessels.size + notShown.length,
    onMap: vessels.size,
    moving: 0,
    still: 0,
    outOfDate: 0,
    notShown: notShown.length,

    // Details for the explanations.
    withoutSpeed: 0,
    oldestSeconds: 0,
    notHeardYet: notShown.filter(({ reason }) => reason === 'notHeardYet').length,
    wrongClock: notShown.filter(({ reason }) => reason === 'clockNotTrusted').length,
  };
  for (const vessel of vessels.values()) {
    const kind = markOf(vessel);
    fleet[kind] += 1;
    if (kind === 'still' && vessel.speed === null) fleet.withoutSpeed += 1;
    fleet.oldestSeconds = Math.max(fleet.oldestSeconds, vessel.ageSeconds);
  }
  return fleet;
}
