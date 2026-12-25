// Two questions about the scores in the answer of GET /faults.

// Without a list of planted faults there is nothing to compare with.
export const isScored = (scores) => scores.some(({ planted }) => planted !== null);

// Silences that were in the original data already. The checks find them, but nobody planted them.
export const hasRealSilences = (scores) =>
  scores.some(({ type, markedByMistake }) => type === 'silentVessel' && markedByMistake > 0);
