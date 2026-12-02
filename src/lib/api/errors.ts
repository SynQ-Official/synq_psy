export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    /** The full error body, for backend errors that carry extra fields at top level (e.g. `license_token`). */
    public data?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
