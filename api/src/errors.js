// A problem the user can fix. Its message is safe to show and says what to do.
export class UserError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'UserError';
    this.status = status;
  }
}
