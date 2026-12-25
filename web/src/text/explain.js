// The words behind the "i" buttons. Each explanation is a list of short paragraphs. Those about one
// type of fault are in faults/groups.js. The limits come from shared/picture.js, so the words follow
// when a rule changes.
import { CURRENT_SECONDS, GAP_SECONDS, MOVING_KNOTS, TRAIL_SECONDS } from '../../../shared/picture.js';
import { ageText, countText } from './words.js';

const CURRENT_MINUTES = CURRENT_SECONDS / 60;

// The five tiles above the map. `fleet` is the answer of countFleet().
export function explainFleet(fleet) {
  const count = (key) => countText(fleet[key]);
  return {
    all: [
      'Every vessel in the loaded data, sorted into four kinds at the time on the clock.',
      `${count('moving')} moving + ${count('still')} not moving + ${count('outOfDate')} out of date + `
        + `${count('notShown')} not shown = ${count('all')}.`,
      'Press a tile to see only those vessels in the list. On the map, the others turn faint.',
      'All ships on the map are drawn in one size, large or small.',
    ],
    moving: [
      `The last report is at most ${CURRENT_MINUTES} minutes old and gives a speed of ${MOVING_KNOTS} knots or more. One knot is 1.85 km/h.`,
      'A green ship with a wake, pointing where it is going. A diamond means that it moves but did not say where to.',
    ],
    still: [
      `The last report is at most ${CURRENT_MINUTES} minutes old and gives a speed under ${MOVING_KNOTS} knots: tied up, at anchor or drifting.`,
      'A blue ship without a wake, with its bow where the vessel says. A disc means that it did not say.',
      ...(fleet.withoutSpeed > 0
        ? [`Without a speed in the report: ${count('withoutSpeed')}. Nobody knows whether those move, so they are counted here.`]
        : []),
    ],
    outOfDate: [
      `No report for more than ${CURRENT_MINUTES} minutes. The map shows where the vessel last was, not where it is.`,
      ...(fleet.outOfDate > 0
        ? [`The oldest of these positions is ${ageText(fleet.oldestSeconds)} old. Press a ring to see how old its position is.`]
        : []),
    ],
    notShown: [
      'These vessels are in the data, but there is no position to put on the map, for one of two reasons.',
      `Not heard yet at this time: ${count('notHeardYet')}.`,
      `Clock not trusted: ${count('wrongClock')}. The times in these reports do not fit the rest, so nobody knows when the vessel was there.`,
    ],
  };
}

// The line behind a vessel.
export const PATH_TITLE = `Path of the last ${TRAIL_SECONDS / 60} minutes`;
export const PATH = [
  'The line joins the places the vessel reported.',
  `Where it was silent for more than ${GAP_SECONDS / 60} minutes there is no line, because nobody knows which way it went.`,
];

// The rows in the "Data quality" panel. `split` is the answer of splitRows().
export function explainRows({ loaded, used, marked, repeated, wrongClock, unreadable }) {
  return [
    'A row is one report: one vessel, one place, one time. No row is ever deleted.',
    `${countText(loaded)} loaded = ${countText(used)} used + ${countText(marked)} marked.`,
    `Marked rows are kept but not used: ${countText(repeated)} exact copies, ${countText(wrongClock)} with a wrong clock, `
      + `and ${countText(unreadable)} that cannot be read.`,
  ];
}

export const SCORES = [
  'Faults were planted in the demo hour on purpose, like a test with an answer sheet. The checks never see that sheet.',
  '"Caught" says how many planted faults the checks found.',
  '"By mistake" counts what the checks found although it was not planted.',
];

export const NO_SCORE = 'Nobody knows which faults this data really has, so the checks cannot be scored.';

export const REAL_SILENCES = 'The silent vessels found by mistake are real: those ships were already quiet in the original data.';

export const ACTIVITY = [
  'The height of a colour is the number of vessels of that kind at that minute.',
  'The white line is the time on the clock. The faint part comes after it.',
  'Point at the chart to read one minute. Press it to go there.',
];

export const EXAMPLES = [
  'One vessel for each kind of fault that was found. Press one to open it.',
  'The number on the right says how many there are of that kind. The full report lists them all.',
];
