import { API_BASE, AUTH_ENDPOINTS, REFRESH_TOKEN_COOKIE } from "@/lib/api/config";
import { apiClient, clearAuthCookies, getRefreshToken, setAuthCookies } from "@/lib/api/api-client";
import { ApiError } from "@/lib/api/errors";
import { fetchWithTimeout } from "@/lib/api/http";
import { rotatedRefreshToken } from "@/lib/api/refresh";
import type {
  PsychologistAuthResponse,
  PsychologistConfirmResponse,
  PsychologistLoginDto,
  PsychologistLoginResponse,
  PsychologistRegisterDto,
  LicenseResubmitDto,
  LicenseResubmitResponse,
  LicenseStatus,
  PsychologistRegistrationResponse,
  TwoFactorEnrollment,
} from "@/lib/api/psychologist-types";

/** Public auth routes (no session yet): the clinician's cookies are written from whatever tokens come back. */
async function authRequest<T>(endpoint: string, body?: unknown, bearer?: string): Promise<T> {
  const response = await fetchWithTimeout(`${API_BASE}/v1${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join(", ") : payload?.message;
    throw new ApiError(message || `Psychologist authentication failed (${response.status})`, response.status, payload?.code, payload);
  }

  const result = (payload && typeof payload === "object" && "data" in payload ? (payload as { data: T }).data : payload) as T;
  const session = result as Partial<PsychologistAuthResponse>;
  if (session.access_token) {
    await setAuthCookies(session.access_token, rotatedRefreshToken(response) ?? session.refresh_token);
  }
  return result;
}

export const authApi = {
  register: (dto: PsychologistRegisterDto) => authRequest<PsychologistRegistrationResponse>("/auth/psychologist/register", dto),

  login: (dto: PsychologistLoginDto) => authRequest<PsychologistLoginResponse>("/auth/psychologist/login", dto),

  /** Licence review: the token comes from the LICENSE_REJECTED sign-in and is sent in the body, never as a bearer. */
  licenseStatus: (licenseToken: string) => authRequest<LicenseStatus>("/auth/psychologist/license/status", { license_token: licenseToken }),
  licenseResubmit: (dto: LicenseResubmitDto) => authRequest<LicenseResubmitResponse>("/auth/psychologist/license/resubmit", dto),

  /** Completes login with a TOTP code or recovery code; persists the session cookies. */
  login2fa: (dto: { temp_token: string; token: string }) => authRequest<PsychologistAuthResponse>("/auth/psychologist/login/2fa", dto),

  /**
   * Starts 2FA enrolment (QR + secret). Pass the setup token during sign-in;
   * omit it in-session — the session cookie bearer is attached automatically.
   */
  enable2fa: (bearer?: string) =>
    bearer
      ? authRequest<TwoFactorEnrollment>("/auth/psychologist/2fa/enable", {}, bearer)
      : apiClient<TwoFactorEnrollment>("/v1/auth/psychologist/2fa/enable", { method: "POST" }),

  /**
   * Confirms enrolment; returns recovery codes exactly once. Session cookies
   * are persisted on the sign-in path; in-session the existing session continues.
   */
  confirm2fa: (token: string, bearer?: string) =>
    bearer
      ? authRequest<PsychologistConfirmResponse>("/auth/psychologist/2fa/confirm", { token }, bearer)
      : apiClient<PsychologistConfirmResponse>("/v1/auth/psychologist/2fa/confirm", { method: "POST", body: JSON.stringify({ token }) }),

  /**
   * The API revokes the session named by the refresh cookie, so that cookie is sent explicitly: the access token
   * may already have expired, and without the refresh token nothing would be revoked. The local cookies are only
   * dropped once the API confirms; on failure this throws and they stay, so the sign-out can be retried instead
   * of leaving a live refresh session behind a signed-out screen.
   */
  async logout() {
    const refreshToken = await getRefreshToken();
    if (refreshToken) {
      const res = await fetchWithTimeout(`${API_BASE}${AUTH_ENDPOINTS.LOGOUT}`, {
        method: "POST",
        headers: { Cookie: `${REFRESH_TOKEN_COOKIE}=${encodeURIComponent(refreshToken)}` },
        cache: "no-store",
      });
      if (!res.ok) throw new ApiError("Could not sign out. Please try again.", res.status);
    }
    await clearAuthCookies();
    return { message: "Logged out" };
  },
};
