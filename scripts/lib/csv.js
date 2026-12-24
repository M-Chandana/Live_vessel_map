const MAX_RECORD_LENGTH = 10_000; // A real record is about 110 characters.

// Goes through CSV text one record at a time, giving:
//   fields    the values
//   raw       the original text, including its line ending
//   line      the line number where the record starts
//   complete  false if the text ended before the record did
//
// A quote is special only at the start of a field. There, commas and line breaks belong to the
// value until the closing quote. Elsewhere it is ordinary text, because NOAA has names like BIG "D".
export function* readRecords(text) {
  let start = 0;
  let line = 1;

  while (start < text.length) {
    const newline = text.indexOf('\n', start);
    const end = newline === -1 ? text.length : newline + 1;
    const oneLine = text.slice(start, end);

    // Nearly every record has no quoted field, so take the quick way.
    const record = /(^|,)"/.test(oneLine)
      ? readQuoted(text, start, line)
      : { fields: withoutLineEnd(oneLine).split(','), raw: oneLine, complete: newline !== -1 };

    yield { ...record, line };
    start += record.raw.length;
    line += countNewlines(record.raw);
  }
}

function readQuoted(text, start, line) {
  const fields = [];
  let value = '';
  let atFieldStart = true;
  let inQuotes = false;

  for (let i = start; i < text.length; i++) {
    if (i - start > MAX_RECORD_LENGTH) {
      throw new Error(`The CSV record starting at line ${line} is too long. A closing quote is probably missing`);
    }
    const char = text[i];

    if (inQuotes) {
      if (char !== '"') value += char;
      else if (text[i + 1] === '"') {
        value += '"'; // Two quotes inside a quoted field mean one real quote.
        i++;
      } else inQuotes = false;
    } else if (char === '"' && atFieldStart) {
      inQuotes = true;
      atFieldStart = false;
    } else if (char === ',') {
      fields.push(value);
      value = '';
      atFieldStart = true;
    } else if (char === '\n') {
      fields.push(withoutLineEnd(value));
      return { fields, raw: text.slice(start, i + 1), complete: true };
    } else {
      value += char;
      atFieldStart = false;
    }
  }
  fields.push(value);
  return { fields, raw: text.slice(start), complete: false };
}

const withoutLineEnd = (text) => text.replace(/\r?\n$|\r$/, '');

function countNewlines(text) {
  let count = 0;
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) count++;
  return count;
}

// Returns where each needed column is, for example { MMSI: 0, BaseDateTime: 1 }.
export function findColumns(header, needed) {
  const missing = needed.filter((name) => !header.includes(name));
  if (missing.length > 0) throw new Error(`The CSV is missing these columns: ${missing.join(', ')}`);
  const repeated = needed.filter((name) => header.indexOf(name) !== header.lastIndexOf(name));
  if (repeated.length > 0) throw new Error(`The CSV has these columns more than once: ${repeated.join(', ')}`);
  return Object.fromEntries(needed.map((name) => [name, header.indexOf(name)]));
}
