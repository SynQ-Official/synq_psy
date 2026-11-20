import { ApiError } from "@/lib/api/errors";

/** Default ceiling for one backend call; the few long operations pass their own `timeoutMs`. */
export const DEFAULT_TIMEOUT_MS = 30_000;

export interface FetchOptions extends RequestInit {
  /** Per-call timeout. Use a larger value for exports or other deliberately slow operations. */
  timeoutMs?: number;
}

/**
 * `fetch` with a timeout and a normalised failure: a timeout or a network failure becomes an `ApiError`
 * (`TIMEOUT` / `NETWORK_ERROR`). A caller-initiated abort is re-thrown untouched so cancelling stays silent.
 * It never retries: whether a call is safe to repeat is the caller's decision.
 */
export async function fetchWithTimeout(url: string, { timeoutMs = DEFAULT_TIMEOUT_MS, signal, ...init }: FetchOptions = {}): Promise<Response> {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    return await fetch(url, { ...init, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  } catch (error) {
    if (signal?.aborted) throw error;
    if (timeout.aborted) throw new ApiError("The server took too long to respond. Please try again.", 504, "TIMEOUT");
    throw new ApiError("Could not reach the server. Check your connection and try again.", 0, "NETWORK_ERROR");
  }
}
