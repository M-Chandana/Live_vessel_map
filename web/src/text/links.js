// Links to the map: /?vessel=MMSI&at=TIME for a fault, and /?at=TIME&area=SOUTH,WEST,NORTH,EAST for a
// loaded file.
import { addSeconds, openingTime, readTime } from './time.js';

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

// `covers` is the time and the area of a loaded file, as POST /imports gives it.
export function placeLink(covers) {
  const { south, west, north, east } = covers;
  return `/?${new URLSearchParams({ at: openingTime(covers), area: [south, west, north, east].join() })}`;
}

// Reads the address of the map page. A time that cannot be read is reported, not guessed.
export function readMapAddress(search) {
  const query = new URLSearchParams(search);
  const text = query.get('at');
  const at = text ? readTime(text) : null;
  return { vessel: query.get('vessel') || null, at, area: readArea(query.get('area')), badTime: Boolean(text) && at === null };
}

// Null if this is no area. The map then shows all vessels, as it always does.
function readArea(text) {
  const numbers = text ? text.split(',').map((part) => (part.trim() === '' ? NaN : Number(part))) : [];
  const [south, west, north, east] = numbers;
  const isArea = numbers.length === 4 && -90 <= south && south <= north && north <= 90 && -180 <= west && west <= east && east <= 180;
  return isArea ? { south, west, north, east } : null;
}
