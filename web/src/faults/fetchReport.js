import { fetchAnswer } from '../text/answers.js';

// Reads GET /faults. With a vessel number, only the faults of that vessel.
export function fetchReport({ mmsi, signal }) {
  const address = mmsi ? `/faults?${new URLSearchParams({ mmsi })}` : '/faults';
  return fetchAnswer(address, signal);
}
