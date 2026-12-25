// Finds vessels whose times are all 5:30 ahead of the rest of the file, as if in Indian time.
// These limits were fixed before any result was scored.
const SHIFT = 330 * 60_000;
export const BREAK_MINUTES = 60; // With no report from anyone for this long, the data has a break.
const MARGIN = 10 * 60_000; // Allowed at both ends of the main block.
const MIN_REPORTS = 3; // Reports at different times. Fewer are too little evidence.

// `rows` are all readable rows of one file. Returns the vessel numbers as a Set.
export function findWrongClocks(rows) {
  const timesOf = timesByVessel(rows);
  const main = findMainBlock(timesOf);
  if (!main) return new Set();

  const isShifted = (time) => time > main.to && time - SHIFT >= main.from - MARGIN && time - SHIFT <= main.to + MARGIN;
  return new Set([...timesOf].filter(([, times]) => new Set(times).size >= MIN_REPORTS && times.every(isShifted)).map(([mmsi]) => mmsi));
}

// A Map from vessel number to the times of its reports.
export function timesByVessel(rows) {
  const timesOf = new Map();
  for (const { mmsi, reportedAt } of rows) {
    if (!timesOf.has(mmsi)) timesOf.set(mmsi, []);
    timesOf.get(mmsi).push(Date.parse(reportedAt));
  }
  return timesOf;
}

// The block of time in which more than half of the vessels reported. Undefined if there is none.
const findMainBlock = (timesOf) => blocksOf(timesOf).find(({ vessels }) => vessels > timesOf.size / 2);

// The blocks of time between the breaks, oldest first. Each says how many vessels reported in it, and
// how often: { from, to, reports, vessels }.
export function blocksOf(timesOf) {
  const times = Float64Array.from([...timesOf.values()].flat()).sort();
  const blocks = [];
  for (const time of times) {
    const last = blocks.at(-1);
    if (last && time - last.to < BREAK_MINUTES * 60_000) {
      last.to = time;
      last.reports++;
    } else blocks.push({ from: time, to: time, reports: 1, vessels: 0 });
  }
  for (const own of timesOf.values()) {
    for (const block of new Set(own.map((time) => blockAt(blocks, time)))) block.vessels++;
  }
  return blocks;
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
