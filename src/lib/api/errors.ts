/** One refused field of a 400/409: a dotted path (`contacts.1.phone`) and a stable code (synq_backend docs/validation/error-codes.md). */
export interface FieldError {
  field: string;
  code: string;
}

/** The `errors` list of a refusal body, keeping only well-formed entries. */
export function fieldErrorsOf(body: unknown): FieldError[] {
  const list = body && typeof body === "object" ? (body as { errors?: unknown }).errors : undefined;
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    const entry = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    return typeof entry.field === "string" && typeof entry.code === "string" ? [{ field: entry.field, code: entry.code }] : [];
  });
}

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

  /** The fields the API refused, in its order; empty when the answer names none. */
  get fieldErrors(): FieldError[] {
    return fieldErrorsOf(this.data);
  }
}
