/** An error whose message is safe and useful to show to the user. */
export class AppError extends Error {
  constructor(status, code, message, fields) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const notFound = (what) => new AppError(404, 'not_found', `${what} was not found.`);
