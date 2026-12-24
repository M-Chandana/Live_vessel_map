// Links from the fault report to the map: /?vessel=MMSI&at=TIME
import { addSeconds, readTime } from './time.js';

const WELL_OUT_OF_DATE = 15 * 60;

// The time at which the fault can be seen on the map, or null if no time would show it.
function faultTime({ type, from, to }) {
  if (type === 'silentVessel') return addSeconds(to, -1); // The last moment before it came back.
  if (type === 'stoppedReporting') return addSeconds(from, WELL_OUT_OF_DATE);
  if (type === 'wrongTimeZone') return null; // Its own times are the ones that are wrong.
  return from;
}

export function mapLink(fault) {
  const query = new URLSearchParams({ vessel: fault.mmsi });
  const at = faultTime(fault);
  if (at) query.set('at', at);
  return `/?${query}`;
}

// Reads the address of the map page. A time that cannot be read is reported, not guessed.
export function readMapAddress(search) {
  const query = new URLSearchParams(search);
  const text = query.get('at');
  const at = text ? readTime(text) : null;
  return { vessel: query.get('vessel') || null, at, badTime: Boolean(text) && at === null };
}
