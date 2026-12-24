const MAX_LINE_LENGTH = 10_000; // A real row is about 110 characters.

// Goes through CSV text one line at a time, giving:
//   fields    the values
//   raw       the original text, including its line ending
//   line      the line number
//   complete  false if the text ended before the line break
//   problem   why the line could not be split into values, if it could not
//
// A record is always one line, because no AIS value contains a line break. A stray quote can
// therefore spoil only its own line and never hide the good rows after it.
export function* readRecords(text) {
  let start = 0;
  for (let line = 1; start < text.length; line++) {
    const newline = text.indexOf('\n', start);
    const raw = text.slice(start, newline === -1 ? text.length : newline + 1);
    yield { ...splitLine(withoutLineEnd(raw)), raw, line, complete: newline !== -1 };
    start += raw.length;
  }
}

export const withoutLineEnd = (raw) => raw.replace(/\r?\n$|\r$/, '');

function splitLine(text) {
  if (text.length > MAX_LINE_LENGTH) return { fields: [], problem: 'line is too long' };
  // Nearly every line has no quoted value, so take the quick way.
  return /(^|,)"/.test(text) ? splitQuoted(text) : { fields: text.split(',') };
}

// A quote is special only at the start of a value. There, commas belong to the value until the
// closing quote. Elsewhere it is ordinary text, because NOAA has names like BIG "D".
function splitQuoted(text) {
  const fields = [];
  let value = '';
  let atStart = true;
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char !== '"') value += char;
      else if (text[i + 1] === '"') {
        value += '"'; // Two quotes inside a quoted value mean one real quote.
        i++;
      } else inQuotes = false;
    } else if (char === '"' && atStart) {
      inQuotes = true;
      atStart = false;
    } else if (char === ',') {
      fields.push(value);
      value = '';
      atStart = true;
    } else {
      value += char;
      atStart = false;
    }
  }
  fields.push(value);
  return inQuotes ? { fields, problem: 'quote that is never closed' } : { fields };
}

// Returns where each needed column is, for example { MMSI: 0, BaseDateTime: 1 }.
export function findColumns(header, needed) {
  const missing = needed.filter((name) => !header.includes(name));
  if (missing.length > 0) throw new Error(`The CSV is missing these columns: ${missing.join(', ')}`);
  const repeated = needed.filter((name) => header.indexOf(name) !== header.lastIndexOf(name));
  if (repeated.length > 0) throw new Error(`The CSV has these columns more than once: ${repeated.join(', ')}`);
  return Object.fromEntries(needed.map((name) => [name, header.indexOf(name)]));
}
