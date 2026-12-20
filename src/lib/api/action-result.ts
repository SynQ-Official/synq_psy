import { ApiError, type FieldError } from "@/lib/api/errors";

/**
 * Server actions must RETURN backend failures: Next replaces the message of an error thrown from a server action with a
 * generic one in production, so a 403 / 409 / 422 reason would never reach the clinician. Safe to import from client code.
 */
export type ActionResult<T> = { ok: true; data: T } | { ok: false; message: string; status: number; code?: string; errors?: FieldError[] };

/** Server side: runs a backend call and turns an `ApiError` into a result. Anything else (redirects, bugs) still throws. */
export async function toResult<T>(run: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await run() };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, message: error.message, status: error.status, code: error.code, errors: error.fieldErrors };
    throw error;
  }
}

/** An action failure on the client, with the backend's status and code kept for callers that branch on them. */
export class ActionError extends Error {
  constructor(message: string, public status: number, public code?: string, public errors: FieldError[] = []) {
    super(message);
    this.name = "ActionError";
  }
}

/** Client side: the data of a successful result, or an `ActionError` carrying the backend's own message. */
export function unwrap<T>(result: ActionResult<T>): T {
  if (result.ok) return result.data;
  throw new ActionError(result.message, result.status, result.code, result.errors);
}

/** `unwrapped(action)(...args)` calls a result-returning server action and unwraps it, so call sites keep their `try/catch`. */
export function unwrapped<A extends unknown[], R>(action: (...args: A) => Promise<ActionResult<R>>) {
  return async (...args: A): Promise<R> => unwrap(await action(...args));
}

/** The message to show for a caught error: the backend's own text when there is one, otherwise the given fallback. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ActionError || error instanceof ApiError ? error.message : fallback;
}
