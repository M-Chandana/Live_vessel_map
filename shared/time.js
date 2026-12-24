const FORMAT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/;

// Returns milliseconds since 1970 in UTC, or null if the text is not a real date and time.
export function parseUtc(text) {
  if (!FORMAT.test(text)) return null;
  // Without the "Z", JavaScript would read the time in this computer's own time zone.
  const ms = Date.parse(`${text}Z`);
  if (Number.isNaN(ms)) return null;
  // JavaScript turns 30 February into 2 March. Converting back catches that.
  return new Date(ms).toISOString().slice(0, 19) === text ? ms : null;
}

export const formatUtc = (ms) => new Date(ms).toISOString().slice(0, 19);
