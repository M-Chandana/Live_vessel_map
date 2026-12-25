import { groupFaults } from '../faults/groups.js';
import { momentText } from '../text/time.js';
import { countText } from '../text/words.js';

const ORDER = ['wrongTimeZone', 'silentVessel', 'stoppedReporting', 'repeatedRows']; // What misleads most comes first.

// One vessel for each type of fault that was found, to open on the map.
export function faultExamples(faults, range) {
  return groupFaults(faults)
    .filter(({ count }) => count > 0)
    .sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type))
    .map(({ type, mark, title, count, unit, faults: [fault] }) => ({
      type,
      mark,
      title,
      count: `${countText(count)} ${unit}`,
      fault,
      text: exampleText(fault, range),
    }));
}

function exampleText({ type, rows, from, to }, range) {
  switch (type) {
    case 'wrongTimeZone': return `${countText(rows)} reports are 5:30 ahead`;
    case 'silentVessel': return `silent ${momentText(from, range)} to ${momentText(to, range)}`;
    case 'stoppedReporting': return `last heard at ${momentText(from, range)}`;
    default: return `${countText(rows)} exact ${rows === 1 ? 'copy' : 'copies'}`;
  }
}
