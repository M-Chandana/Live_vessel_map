// Sends a file to POST /imports. Returns { result }, or { error } with the server's own words.
export async function sendFile(file) {
  const body = new FormData();
  body.append('file', file);
  try {
    const response = await fetch('/imports', { method: 'POST', body });
    const answer = await response.json().catch(() => null);
    if (response.ok && answer) return { result: answer };
    return { error: answer?.error ?? `The server answered with status ${response.status} and no explanation.` };
  } catch {
    return { error: 'The server cannot be reached. Check that it is running and try again.' };
  }
}
