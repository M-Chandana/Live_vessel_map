// What to write in the log about an unexpected error. A database error also carries the row it was
// about, and that does not belong there.
export const logText = (err) => String(err?.stack ?? err).slice(0, 2000);

// A problem the user can fix. Its message is safe to show and says what to do.
export class UserError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'UserError';
    this.status = status;
  }
}
