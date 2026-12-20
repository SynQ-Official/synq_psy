import { cookies } from "next/headers";
import { API_BASE, LEGACY_TOKEN_COOKIE, LICENSE_REVIEW_COOKIE, TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/lib/api/config";
import { ApiError } from "@/lib/api/errors";
import { fetchWithTimeout, type FetchOptions } from "@/lib/api/http";
import { ACCESS_COOKIE_OPTIONS, LICENSE_REVIEW_COOKIE_OPTIONS, REFRESH_COOKIE_OPTIONS, refreshSession } from "@/lib/api/refresh";

interface BackendResponse<T> {
  success: boolean;
  data: T;
  timestamp: string;
  message?: string;
  statusCode?: number;
}

interface BackendErrorResponse {
  success?: false;
  message?: string | string[];
  error?: string;
  code?: string;
  statusCode?: number;
}

type Body = { empty: true } | { empty: false; payload: unknown };

async function getAccessToken(): Promise<string | undefined> {
  const store = await cookies();
  return store.get(TOKEN_COOKIE)?.value;
}

function isWrappedResponse<T>(value: unknown): value is BackendResponse<T> {
  return Boolean(value && typeof value === "object" && typeof (value as { success?: unknown }).success === "boolean");
}

function getErrorMessage(payload: unknown): string | undefined {
  if (!payload || typeof payload !== "object") return undefined;
  const { message, error } = payload as BackendErrorResponse;
  if (Array.isArray(message)) return message.join(", ");
  if (typeof message === "string" && message.trim()) return message;
  if (typeof error === "string" && error.trim()) return error;
  return undefined;
}

/** An empty body (204, or a 200 with nothing in it) is a valid answer; a non-JSON body on success is not. */
async function readBody(res: Response): Promise<Body> {
  const text = await res.text().catch(() => "");
  if (!text) return { empty: true };
  if (!(res.headers.get("content-type") || "").includes("application/json")) {
    if (res.ok) throw new ApiError("The server returned an unexpected response.", res.status, "UNEXPECTED_RESPONSE");
    return { empty: true };
  }
  try {
    return { empty: false, payload: JSON.parse(text) };
  } catch {
    if (res.ok) throw new ApiError("The server returned an unreadable response.", res.status, "UNEXPECTED_RESPONSE");
    return { empty: true };
  }
}

export async function setAuthCookies(accessToken: string, refreshToken?: string) {
  const store = await cookies();
  store.set(TOKEN_COOKIE, accessToken, ACCESS_COOKIE_OPTIONS);
  store.delete(LEGACY_TOKEN_COOKIE);
  if (refreshToken) store.set(REFRESH_TOKEN_COOKIE, refreshToken, REFRESH_COOKIE_OPTIONS);
}

export async function getRefreshToken(): Promise<string | undefined> {
  return (await cookies()).get(REFRESH_TOKEN_COOKIE)?.value;
}

export async function clearAuthCookies() {
  const store = await cookies();
  store.delete(TOKEN_COOKIE);
  store.delete(LEGACY_TOKEN_COOKIE);
  store.delete(REFRESH_TOKEN_COOKIE);
}

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return null;

  const session = await refreshSession(refreshToken);
  if (!session) return null;

  // Persist the rotated pair where cookies are writable (server actions / route handlers).
  // During a Server Component render they are read-only; the route proxy refreshes those requests.
  try {
    await setAuthCookies(session.accessToken, session.refreshToken);
  } catch {
    // read-only cookie store
  }
  return session.accessToken;
}

/**
 * One authenticated call to the backend. A 401 triggers a single shared refresh and ONE replay: a 401 means the
 * request was refused before it ran, so replaying it cannot duplicate a mutation. Any other failure (403, 404, 409,
 * 422, 429, 5xx, network, timeout) is surfaced as an `ApiError` and never retried.
 *
 * Resolves to `undefined` (typed as `T`) when the backend answers with an empty body, so call it with `<void>` for
 * endpoints that return nothing.
 */
async function sendWithRefresh(endpoint: string, options: FetchOptions): Promise<Response> {
  const headers = new Headers(options.headers);
  if (!headers.has("Content-Type") && options.body !== undefined && !(options.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const send = (token: string | undefined) => {
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return fetchWithTimeout(`${API_BASE}${endpoint}`, { ...options, headers, cache: "no-store" });
  };

  const res = await send(await getAccessToken());
  if (res.status !== 401) return res;
  const newToken = await refreshAccessToken();
  if (!newToken) throw new ApiError("Session expired. Please sign in again.", 401, "UNAUTHORIZED");
  return send(newToken);
}

function toApiError(res: Response, payload: unknown): ApiError {
  const failure = payload as BackendErrorResponse | null;
  return new ApiError(getErrorMessage(payload) || `Request failed with status ${res.status}`, failure?.statusCode || res.status, failure?.code, payload);
}

export async function apiClient<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  const res = await sendWithRefresh(endpoint, options);

  const body = await readBody(res);
  const payload = body.empty ? null : body.payload;

  if (!res.ok) throw toApiError(res, payload);
  if (body.empty) return undefined as T;

  if (isWrappedResponse<T>(payload)) {
    if (!payload.success) throw new ApiError(getErrorMessage(payload) || "The server reported a failure.", payload.statusCode || res.status);
    return payload.data;
  }
  return payload as T;
}

/** A non-JSON answer on success, such as an HTML download. Same auth, single 401 refresh and error handling as apiClient. */
export async function apiTextClient(endpoint: string, options: FetchOptions = {}): Promise<string> {
  const res = await sendWithRefresh(endpoint, options);
  if (res.ok) return res.text();
  const body = await readBody(res);
  throw toApiError(res, body.empty ? null : body.payload);
}

/** Stores the licence-review token after a LICENSE_REJECTED sign-in. Server actions only. */
export async function setLicenseReviewCookie(licenseToken: string) {
  (await cookies()).set(LICENSE_REVIEW_COOKIE, licenseToken, LICENSE_REVIEW_COOKIE_OPTIONS);
}

export async function getLicenseReviewToken(): Promise<string | undefined> {
  return (await cookies()).get(LICENSE_REVIEW_COOKIE)?.value;
}

export async function clearLicenseReviewCookie() {
  // Delete must match the path it was set with, or the browser keeps the cookie.
  (await cookies()).delete({ name: LICENSE_REVIEW_COOKIE, path: LICENSE_REVIEW_COOKIE_OPTIONS.path });
}

/** Best-effort clear for render paths, where the cookie store is read-only: an expired token is harmless and expires on its own. */
export async function dropLicenseReviewCookie() {
  try {
    await clearLicenseReviewCookie();
  } catch {
    // read-only cookie store (Server Component render)
  }
}
