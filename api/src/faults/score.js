import { readFile } from 'node:fs/promises';
import { findSilences } from './silence.js';

// Compares what was found with the list of planted faults. This is the only file in the API that
// reads that list. The checks never get it.
export async function score(client, plantedFile) {
  const planted = plantedFile ? await readPlanted(plantedFile) : null;
  const { rows: [demo] } = planted
    ? await client.query('SELECT id FROM imports WHERE file_hash = $1', [Buffer.from(planted.damagedFile.sha256, 'hex')])
    : { rows: [] };
  if (!demo) return { scores: ['repeatedRows', 'silentVessel', 'wrongTimeZone'].map((type) => result(type)), isPlanted: () => null };

  // Only the demo file's own rows are scored, so loading other files does not change the result.
  const { rows: repeated } = await client.query("SELECT line FROM positions WHERE import_id = $1 AND mark = 'repeated'", [demo.id]);
  const { rows: shifted } = await client.query("SELECT DISTINCT mmsi FROM positions WHERE import_id = $1 AND mark = 'wrongTimeZone'", [demo.id]);
  const silences = await findSilences(client, demo.id);

  const plantedLines = new Set(planted.repeatedRows.rows.map((row) => row.line));
  const { mmsi: silentMmsi, silentFromUtc, silentUntilUtc } = planted.silentVessel;
  const isPlantedSilence = ({ mmsi, from, to }) => mmsi === silentMmsi
    && to !== null && new Date(from) <= new Date(silentFromUtc) && new Date(to) >= new Date(silentUntilUtc);
  const ended = silences.filter(({ to }) => to !== null);

  return {
    scores: [
      result('repeatedRows', plantedLines.size, repeated.map((row) => plantedLines.has(row.line))),
      result('silentVessel', 1, ended.map(isPlantedSilence)),
      result('wrongTimeZone', 1, shifted.map((row) => row.mmsi === planted.wrongTimeZone.mmsi)),
    ],
    isPlanted: (fault) => {
      if (fault.type === 'silentVessel') return isPlantedSilence(fault);
      if (fault.type === 'wrongTimeZone') return fault.mmsi === planted.wrongTimeZone.mmsi;
      if (fault.type === 'repeatedRows') return planted.repeatedRows.rows.some((row) => row.mmsi === fault.mmsi);
      return false;
    },
  };
}

// Without the list, faults are still found. Only the scores are then unknown.
async function readPlanted(plantedFile) {
  try {
    return JSON.parse(await readFile(plantedFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

const COUNTED_IN = { repeatedRows: 'rows', silentVessel: 'gaps', wrongTimeZone: 'vessels' };

// `matches` has one true or false for each thing found. Without it, nobody knows what was planted.
function result(type, planted = null, matches = null) {
  if (matches === null) {
    return { type, countedIn: COUNTED_IN[type], planted, caught: null, missed: null, markedByMistake: null, precision: null, recall: null };
  }
  const caught = matches.filter(Boolean).length;
  return {
    type,
    countedIn: COUNTED_IN[type],
    planted,
    caught,
    missed: planted - caught,
    markedByMistake: matches.length - caught,
    precision: share(caught, matches.length), // Of what was found, how much was planted.
    recall: share(caught, planted), // Of what was planted, how much was found.
  };
}

// Null when there is nothing to divide by.
const share = (part, whole) => (whole === 0 ? null : Number((part / whole).toFixed(4)));
