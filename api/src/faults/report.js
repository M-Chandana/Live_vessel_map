import { readTogether } from '../db.js';
import { toUtc } from '../times.js';
import { score } from './score.js';
import { findSilences } from './silence.js';

const LIMITS = [
  'Repeated rows: only exact copies are found. A copy with one changed value looks like a new report, and a genuine repeat looks the same as a planted one.',
  'Silent vessels: the check cannot say why a vessel was silent. The radio may be off, or the vessel may have been out of range or outside the area. Real vessels are often silent too, so some of these are natural.',
  'Silent vessels: a silence before the first report of a vessel, or before its first report after a break in the data, is not found, because nothing shows that it was already there.',
  'Silent vessels: when no vessel at all reported for an hour or more, the data is taken to be missing, not the vessels.',
  'Stopped reporting: a vessel that left the area looks the same as one that went silent, so these are listed but not scored. After loading files of different areas, vessels of the area that ends first are listed here too.',
  'Wrong time zone: only times exactly 5:30 ahead (Indian time) are looked for. Other time zones and small clock errors are missed.',
  'Wrong time zone: the file must cover a short period, below about 4 hours. In a longer file, shifted times look normal.',
  'Wrong time zone: each file is checked alone, when it is loaded, and more than half of its vessels must have a right clock. In a very small file nothing is found, and its rows are not checked again later.',
  'Wrong time zone: the check needs reports at 3 or more different times, all of them shifted. It cannot prove the cause: a vessel that really reported 5:30 later looks the same.',
  'Not checked at all: movement that looks impossible, such as a ship at 100 knots. The map shows it as it was reported.',
];

export const FAULT_TYPES = ['repeatedRows', 'silentVessel', 'wrongTimeZone', 'stoppedReporting'];

// The filter only shortens the list of faults. Scores and counts are always about everything.
export const faultReport = (pool, plantedFile, filter) => readTogether(pool, (client) => buildReport(client, plantedFile, filter));

async function buildReport(client, plantedFile, { type, mmsi } = {}) {
  const { rows: marked } = await client.query(
    `SELECT mark, mmsi, count(*)::integer AS rows, min(reported_at) AS "from", max(reported_at) AS "to"
     FROM positions WHERE mark IS NOT NULL GROUP BY mark, mmsi ORDER BY rows DESC, mmsi`,
  );
  const silences = await findSilences(client);
  const { rows: vessels } = await client.query(
    'SELECT mmsi, name, EXISTS (SELECT FROM positions p WHERE p.mmsi = v.mmsi AND mark IS NULL) AS "onMap" FROM vessels v',
  );
  const { scores, isPlanted } = await score(client, plantedFile);
  const known = new Map(vessels.map((vessel) => [vessel.mmsi, vessel]));

  const found = [
    ...marked.map(({ mark, rows, ...rest }) => ({ type: mark === 'repeated' ? 'repeatedRows' : mark, rows, ...rest })),
    ...silences.map(({ minutes, ...rest }) => ({ type: rest.to === null ? 'stoppedReporting' : 'silentVessel', rows: 0, minutes, ...rest })),
  ];
  const wanted = (fault) => (type === undefined || fault.type === type) && (mmsi === undefined || fault.mmsi === mmsi);
  return {
    scores,
    counts: Object.fromEntries(FAULT_TYPES.map((name) => [name, found.filter((fault) => fault.type === name).length])),
    faults: found.map((fault, index) => ({
      id: index + 1,
      type: fault.type,
      mmsi: fault.mmsi,
      name: known.get(fault.mmsi).name,
      from: toUtc(fault.from),
      to: fault.to && toUtc(fault.to),
      dataStopsAt: fault.dataStopsAt ? toUtc(fault.dataStopsAt) : null,
      rows: fault.rows,
      explanation: explain(fault, known.get(fault.mmsi)),
      planted: isPlanted(fault),
    })).filter(wanted),
    limits: LIMITS,
  };
}

function explain({ type, rows, minutes }, { onMap }) {
  switch (type) {
    case 'repeatedRows': return `${rows} exact cop${rows === 1 ? 'y' : 'ies'} of rows already in the file. Only the first of each is used.`;
    case 'wrongTimeZone': return `${rows} reports are 5:30 ahead of the rest of their file, which fits Indian time. They are kept but not used. ${
      onMap ? 'The map shows other reports of this vessel, whose times do fit.' : 'The vessel is left off the map.'}`;
    case 'silentVessel': return `No report for ${minutes} minutes, then it came back. Its path in between is not known.`;
    default: return `No report for the last ${minutes} minutes before the data stops. It may have left the area.`;
  }
}
