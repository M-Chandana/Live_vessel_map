// The words the website uses for vessels and numbers.
import { CURRENT_SECONDS, isMoving, MOVING_KNOTS } from '../../../shared/picture.js';

export const NOT_KNOWN = 'not known';

export const nameText = (name) => name || 'Name not known';
export const countText = (count) => count?.toLocaleString('en-GB') ?? '–'; // Not known is not the same as 0.

// The four kinds of vessel, each with its own colour and shape. The first two are both up to date.
export const MARK_TEXT = {
  moving: 'Moving',
  still: 'Not moving',
  outOfDate: 'Out of date',
  notShown: 'Not shown',
};

export const MARK_MEANING = {
  moving: `${MOVING_KNOTS} knots or faster`,
  still: `under ${MOVING_KNOTS} knots`,
  outOfDate: `no report for ${CURRENT_SECONDS / 60} min`,
  notShown: 'no position to show',
};

// Which kind a vessel is. An entry of notShown has a reason instead of a position.
export function markOf(vessel) {
  if (vessel.reason) return 'notShown';
  if (vessel.status === 'outOfDate') return 'outOfDate';
  return isMoving(vessel) ? 'moving' : 'still';
}

// The same in words. Without a speed nobody knows whether a vessel moves, so that is what it says.
export function markText(vessel) {
  const mark = markOf(vessel);
  return mark === 'still' && vessel.speed === null ? 'Speed not known' : MARK_TEXT[mark];
}

const REASON_TEXT = { notHeardYet: 'not heard yet', clockNotTrusted: 'clock not trusted' };
const REASON_DETAILS = {
  notHeardYet: 'The data has no report from this vessel yet at this time.',
  clockNotTrusted: 'The times this vessel reports do not fit the rest of the data, so it is kept off the map.',
};

export const reasonText = (reason) => REASON_TEXT[reason] ?? 'no position';
export const reasonDetails = (reason) => REASON_DETAILS[reason] ?? 'There is no position for this vessel.';

// Whole minutes, for the list and the map.
export function ageText(seconds) {
  if (seconds < 60) return 'under 1 min';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

// To the second, for the details of one vessel.
export function exactAgeText(seconds) {
  if (seconds < 60) return `${seconds} s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ${seconds % 60} s`;
  return ageText(seconds);
}

// Ships measure speed in knots. Most readers know km/h better.
const KM_PER_KNOT = 1.852;
export const speedText = (speed) => (speed === null ? NOT_KNOWN : `${speed} knots`);
export const kmText = (speed) => `about ${Math.round(speed * KM_PER_KNOT)} km/h`;

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const degreesText = (degrees) => (degrees === null ? NOT_KNOWN : `${Math.round(degrees)}°`);
export const compassText = (degrees) => COMPASS[Math.round(degrees / 45) % 8];

// Where the ship on the map points, in degrees, or null if the vessel did not say it. A moving one
// points where it is going. Its heading is no help: that is where its bow points, and wind or current
// can take it another way. One that does not move points where its bow does.
export function directionOf(vessel) {
  if (vessel.status === 'outOfDate') return null; // What it said is too old.
  return isMoving(vessel) ? vessel.course : vessel.heading;
}

// The type of a ship travels as a number. The tens digit is the group, but in the thirties and
// fifties every number has its own meaning.
const TYPES = {
  30: 'Fishing',
  31: 'Towing',
  32: 'Towing',
  33: 'Dredging',
  36: 'Sailing',
  37: 'Pleasure craft',
  50: 'Pilot',
  51: 'Search and rescue',
  52: 'Tug',
  53: 'Port tender',
  55: 'Law enforcement',
};
const TYPE_GROUPS = { 4: 'High-speed craft', 6: 'Passenger', 7: 'Cargo', 8: 'Tanker' };

export function vesselTypeText(type) {
  if (!Number(type)) return NOT_KNOWN; // Not sent, or sent as 0.
  return TYPES[type] ?? TYPE_GROUPS[Math.floor(Number(type) / 10)] ?? `Other (code ${type})`;
}
