"use server";

import { clearAuthCookies, clearLicenseReviewCookie, setLicenseReviewCookie } from "@/lib/api/api-client";
import { licenseRejectionToken } from "@/features/auth/lib/license-review";
import { getT } from "@/i18n/server";
import { ApiError, type FieldError } from "@/lib/api/errors";
import { psychologistApi, type PsychologistAuthUser, type PsychologistRegisterDto, type PsychologistRegistrationResponse, type TwoFactorEnrollment } from "@/lib/api/psychologist";

const CLINICIAN_ROLES = ["PSYCHIATRIST", "PSYCHOLOGIST", "THERAPIST", "NURSE", "CARE_COORDINATOR"];

export type LoginResult =
  | { success: true; user: PsychologistAuthUser }
  | { success: false; error: string }
  | { requires2fa: true; tempToken: string }
  | { requires2faSetup: true; setupToken: string }
  /** The licence was rejected: the review token is in an httpOnly cookie; open /license-review. */
  | { requiresLicenseReview: true };

export async function loginPsychologist(email: string, password: string): Promise<LoginResult> {
  const t = await getT();
  if (!email || !password) {
    return { success: false, error: t("auth.actions.missingCredentials") };
  }

  try {
    const response = await psychologistApi.login({ email, password });
    if ("requires_2fa" in response) {
      return { requires2fa: true, tempToken: response.temp_token };
    }
    if ("requires_2fa_setup" in response) {
      return { requires2faSetup: true, setupToken: response.setup_token };
    }
    if (!CLINICIAN_ROLES.includes(response.user.role)) {
      await clearAuthCookies();
      return { success: false, error: t("auth.actions.notClinician") };
    }
    // A normal session supersedes any licence-review token left from an earlier rejected sign-in.
    await clearLicenseReviewCookie();
    return { success: true, user: response.user };
  } catch (error) {
    const licenseToken = licenseRejectionToken(error);
    if (licenseToken) {
      await setLicenseReviewCookie(licenseToken);
      return { requiresLicenseReview: true };
    }
    return {
      success: false,
      error: error instanceof Error ? error.message : t("auth.actions.signInFailed"),
    };
  }
}

export async function verifyPsychologist2fa(
  tempToken: string,
  token: string,
): Promise<{ success: true; user: PsychologistAuthUser } | { success: false; error: string }> {
  const t = await getT();
  try {
    const response = await psychologistApi.login2fa({ temp_token: tempToken, token: token.trim().toUpperCase() });
    if (!CLINICIAN_ROLES.includes(response.user.role)) {
      await clearAuthCookies();
      return { success: false, error: t("auth.actions.notClinician") };
    }
    await clearLicenseReviewCookie();
    return { success: true, user: response.user };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : t("auth.actions.verifyFailed"),
    };
  }
}

export async function enablePsychologist2fa(
  setupToken?: string,
): Promise<{ success: true; enrollment: TwoFactorEnrollment } | { success: false; error: string }> {
  const t = await getT();
  try {
    const enrollment = await psychologistApi.enable2fa(setupToken);
    return { success: true, enrollment };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : t("auth.actions.enrolFailed"),
    };
  }
}

export async function confirmPsychologist2fa(
  token: string,
  setupToken?: string,
): Promise<{ success: true; user: PsychologistAuthUser; backupCodes: string[] } | { success: false; error: string }> {
  const t = await getT();
  try {
    const response = await psychologistApi.confirm2fa(token.trim(), setupToken);
    return { success: true, user: response.user, backupCodes: response.backup_codes ?? [] };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : t("auth.actions.verifyFailed"),
    };
  }
}

export async function registerPsychologist(dto: PsychologistRegisterDto): Promise<{ success: true; data: PsychologistRegistrationResponse } | { success: false; error: string; errors?: FieldError[] }> {
  const t = await getT();
  if (!dto.email || !dto.password || !dto.firstName || !dto.lastName || !dto.licenseNumber || !dto.termsAccepted || !dto.safetyAlertsAccepted || !dto.monitoringNoticeAccepted) {
    return { success: false, error: t("auth.actions.missingFields") };
  }
  try {
    return { success: true, data: await psychologistApi.register(dto) };
  } catch (error) {
    return { success: false, error: error instanceof Error ? error.message : t("auth.actions.registerFailed"), errors: error instanceof ApiError ? error.fieldErrors : undefined };
  }
}

/** `true` once the API has revoked the session and the cookies are gone; `false` leaves the session as it was, to retry. */
export async function logoutPsychologist(): Promise<boolean> {
  try {
    await psychologistApi.logout();
    return true;
  } catch {
    return false;
  }
}
