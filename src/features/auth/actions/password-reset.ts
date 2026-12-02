"use server";

import { getT } from "@/i18n/server";
import { passwordResetApi, type ResetOutcome } from "@/lib/api/password-reset";

/** Our own outcomes are translated; a validation message is the backend's password rule, passed through. */
async function outcomeMessage(result: Extract<ResetOutcome, { ok: false }>): Promise<string> {
  const t = await getT();
  if (result.reason === "invalid") return t("auth.resetErrors.invalid");
  if (result.reason === "rate_limited") return t("auth.resetErrors.rateLimited");
  if (result.reason === "unavailable") return t("auth.resetErrors.unavailable");
  return result.message;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ForgotResult = { success: true } | { success: false; error: string };

export async function requestPasswordReset(email: string): Promise<ForgotResult> {
  const clean = email.trim();
  if (!EMAIL.test(clean) || clean.length > 254) return { success: false, error: (await getT())("auth.email.invalid") };
  const result = await passwordResetApi.forgot(clean);
  // An unknown address and a known one both end here with success; only throttling and outages are reported.
  return result.ok ? { success: true } : { success: false, error: await outcomeMessage(result) };
}

export type ResetResult = { success: true } | { success: false; error: string; expired?: boolean };

export async function completePasswordReset(token: string, password: string, confirmPassword: string): Promise<ResetResult> {
  const result = await passwordResetApi.reset(token, password, confirmPassword);
  if (result.ok) return { success: true };
  return { success: false, error: await outcomeMessage(result), expired: result.reason === "invalid" };
}
