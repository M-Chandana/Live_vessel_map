// The words for each type of fault, in the order the page shows them. `unit` is what is counted.
export const FAULT_TYPES = [
  {
    type: 'repeatedRows',
    mark: 'copies',
    title: 'Repeated rows',
    unit: ['vessel', 'vessels'],
    meaning: 'with copied rows',
    about: 'The same report is in the file more than once. The first copy is used. The others are kept but marked.',
  },
  {
    type: 'silentVessel',
    mark: 'outOfDate',
    title: 'Silent vessel',
    unit: ['silence', 'silences'],
    meaning: 'of 20 minutes or more',
    about: 'The data has no usable report from a vessel for 20 minutes or more, and then it came back. Its good reports are still used, and no path is drawn across the silence.',
  },
  {
    type: 'wrongTimeZone',
    mark: 'notShown',
    title: 'Wrong time zone',
    unit: ['vessel', 'vessels'],
    meaning: 'with a clock 5:30 ahead',
    about: 'All times of a vessel are 5 hours 30 minutes ahead of the rest of the file, as if its clock showed Indian time. It is kept off the map.',
  },
  {
    type: 'stoppedReporting',
    mark: 'outOfDate',
    title: 'Stopped reporting',
    unit: ['vessel', 'vessels'],
    meaning: 'that did not come back',
    about: 'The data has no usable report from a vessel for the last 20 minutes or more before it stops. This is not counted in the table, because a vessel that left the area looks the same.',
  },
];

export const typeTitle = (type) => FAULT_TYPES.find((known) => known.type === type)?.title ?? type;

// Puts the faults under their types, planted ones first. A type without faults is left empty.
export function groupFaults(faults) {
  return FAULT_TYPES.map(({ unit: [one, many], ...group }) => {
    const found = faults
      .filter(({ type }) => type === group.type)
      .sort((a, b) => (b.planted === true) - (a.planted === true));
    const count = countOf(group.type, found);
    return { ...group, faults: found, count, unit: count === 1 ? one : many };
  });
}

// Each silence counts. For the other types each vessel counts once: 438 repeated rows belong to 299
// vessels, and data with a break can list the same vessel twice.
function countOf(type, found) {
  return type === 'silentVessel' ? found.length : new Set(found.map(({ mmsi }) => mmsi)).size;
}

// The API sends each limit as "Subject: text". Puts those about the same subject together.
export function groupLimits(limits) {
  const groups = new Map();
  for (const limit of limits) {
    const [, subject, text] = /^([^:]+): (.*)$/s.exec(limit) ?? [null, 'Also', limit];
    groups.set(subject, [...(groups.get(subject) ?? []), text]);
  }
  return [...groups].map(([subject, texts]) => ({ subject, texts }));
}
