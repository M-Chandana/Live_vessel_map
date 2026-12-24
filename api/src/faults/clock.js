// Finds vessels whose times are all 5:30 ahead of the rest of the file, as if in Indian time.
// These limits were fixed before any result was scored.
const SHIFT = 330 * 60_000;
export const BREAK_MINUTES = 60; // With no report from anyone for this long, the data has a break.
const MARGIN = 10 * 60_000; // Allowed at both ends of the main block.
const MIN_REPORTS = 3; // Reports at different times. Fewer are too little evidence.

// `rows` are all readable rows of one file. Returns the vessel numbers as a Set.
export function findWrongClocks(rows) {
  const timesOf = new Map();
  for (const { mmsi, reportedAt } of rows) {
    if (!timesOf.has(mmsi)) timesOf.set(mmsi, []);
    timesOf.get(mmsi).push(Date.parse(reportedAt));
  }
  const main = findMainBlock(timesOf);
  if (!main) return new Set();

  const isShifted = (time) => time > main.to && time - SHIFT >= main.from - MARGIN && time - SHIFT <= main.to + MARGIN;
  return new Set([...timesOf].filter(([, times]) => new Set(times).size >= MIN_REPORTS && times.every(isShifted)).map(([mmsi]) => mmsi));
}

// The block of time in which more than half of the vessels reported. Null if there is none.
function findMainBlock(timesOf) {
  const times = Float64Array.from([...timesOf.values()].flat()).sort();
  const blocks = [];
  for (const time of times) {
    if (blocks.length > 0 && time - blocks.at(-1).to < BREAK_MINUTES * 60_000) blocks.at(-1).to = time;
    else blocks.push({ from: time, to: time, vessels: 0 });
  }
  for (const own of timesOf.values()) {
    for (const block of new Set(own.map((time) => blockAt(blocks, time)))) block.vessels++;
  }
  return blocks.find(({ vessels }) => vessels > timesOf.size / 2) ?? null;
}

// Halves the search each time, because a file can have thousands of blocks.
function blockAt(blocks, time) {
  let low = 0;
  let high = blocks.length - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (blocks[middle].to < time) low = middle + 1;
    else high = middle;
  }
  return blocks[low];
}
