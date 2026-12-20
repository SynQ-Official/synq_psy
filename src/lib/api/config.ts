const configuredApiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";

export const API_BASE = `${configuredApiUrl.replace(/\/$/, "")}/api`;
export const TOKEN_COOKIE = "synq_token";
// legacy: never read as a session, only cleared on sign-out; remove after 2026-12-22
export const LEGACY_TOKEN_COOKIE = "vitamind_token";
export const REFRESH_TOKEN_COOKIE = "psychologist_refresh_token";
/** Short-lived (15 min) token that lets a clinician with a rejected licence resubmit it; httpOnly, never in JS. */
export const LICENSE_REVIEW_COOKIE = "psychologist_license_token";
export const AUTH_ENDPOINTS = {
  LOGIN: "/v1/auth/psychologist/login",
  REFRESH: "/v1/auth/psychologist/refresh",
  LOGOUT: "/v1/auth/psychologist/logout",
} as const;
