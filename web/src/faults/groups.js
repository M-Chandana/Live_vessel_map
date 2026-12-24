// The words for each type of fault, in the order the page shows them.
export const FAULT_TYPES = [
  { type: 'repeatedRows', title: 'Repeated rows', about: 'The same report is in the file more than once. The first copy is used. The others are kept but marked.' },
  { type: 'silentVessel', title: 'Silent vessel', about: 'A vessel sent nothing for 20 minutes or more and then came back. Its good reports are still used, and no path is drawn across the silence.' },
  { type: 'wrongTimeZone', title: 'Wrong time zone', about: 'All times of a vessel are 5 hours 30 minutes ahead of the rest of the file, as if its clock showed Indian time. It is kept off the map.' },
  { type: 'stoppedReporting', title: 'Stopped reporting', about: 'A vessel sent nothing for the last 20 minutes or more before the data stops. This is not counted in the table, because a vessel that left the area looks the same.' },
];

export const typeTitle = (type) => FAULT_TYPES.find((known) => known.type === type)?.title ?? type;

// Puts the faults under their types, planted ones first. A type without faults is left empty.
export function groupFaults(faults) {
  return FAULT_TYPES.map((group) => ({
    ...group,
    faults: faults.filter(({ type }) => type === group.type).sort((a, b) => (b.planted === true) - (a.planted === true)),
  }));
}
