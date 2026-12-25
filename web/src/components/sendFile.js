import { readAnswer, UNREACHABLE } from '../text/answers.js';

export const MAX_MB = 60; // The API has the same limit and has the last word.

// Sends a file to POST /imports. Returns { result }, or { error } with the server's own words.
export async function sendFile(file) {
  if (file.size === 0) return { error: 'The file is empty. Choose a CSV file of vessel positions.' };
  if (file.size > MAX_MB * 1024 * 1024) return { error: `The file is too large. The limit is ${MAX_MB} MB.` };
  const body = new FormData();
  body.append('file', file);
  try {
    const { answer, error } = await readAnswer(await fetch('/imports', { method: 'POST', body }));
    return error ? { error } : { result: answer };
  } catch {
    // A browser does not send a file that was edited after it was chosen, and cannot read it either.
    const isReadable = await file.slice(0, 1).arrayBuffer().then(() => true, () => false);
    return { error: isReadable ? UNREACHABLE : 'The file was changed or moved after you chose it. Choose it again.' };
  }
}
