// Reads an answer of the API. Returns { answer }, or { error } with words for the reader. While the
// API is starting or stopped, nginx answers in its place with 502, 503 or 504 and no JSON.
export async function readAnswer(response) {
  const answer = await response.json().catch(() => null);
  if (response.ok && answer) return { answer };
  if (answer?.error) return { error: answer.error };
  if ([502, 503, 504].includes(response.status)) return { error: 'The server is not ready. Try again in a minute.' };
  return { error: `The server answered with status ${response.status} and no explanation.` };
}

export const UNREACHABLE = 'The server cannot be reached. Check that it is running and try again.';

// Gets an answer, or throws an error with words for the reader.
export async function fetchAnswer(address, signal) {
  const response = await fetch(address, { signal }).catch(() => { throw new Error(UNREACHABLE); });
  const { answer, error } = await readAnswer(response);
  if (error) throw new Error(error);
  return answer;
}
