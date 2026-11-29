import { z } from "zod";
import type { T } from "@/i18n/server";

/** Mirrors the backend rule (8 characters minimum; bcrypt reads at most 72 bytes). The backend stays authoritative. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX_BYTES = 72;

export function makeNewPasswordSchema(t: T) {
  return z
    .object({
      password: z
        .string()
        .min(PASSWORD_MIN, t("auth.password.tooShort", { min: PASSWORD_MIN }))
        .refine((value) => new TextEncoder().encode(value).length <= PASSWORD_MAX_BYTES, t("auth.password.tooLong")),
      confirmPassword: z.string().min(1, t("auth.password.confirmRequired")),
    })
    .refine((values) => values.password === values.confirmPassword, { path: ["confirmPassword"], message: t("auth.password.mismatch") });
}

export function makeForgotSchema(t: T) {
  return z.object({
    email: z.string().trim().min(1, t("auth.email.required")).email(t("auth.email.invalid")),
  });
}

/** Clinician sign-up policy, enforced server-side too: 8+ characters, at most 72 UTF-8 bytes, upper, digit and special character. */
export const CLINICIAN_PASSWORD_RULES = [
  { id: "length", labelKey: "auth.password.rules.length", test: (value: string) => value.length >= PASSWORD_MIN },
  { id: "bytes", labelKey: "auth.password.rules.bytes", test: (value: string) => new TextEncoder().encode(value).length <= PASSWORD_MAX_BYTES },
  { id: "upper", labelKey: "auth.password.rules.upper", test: (value: string) => /[A-Z]/.test(value) },
  { id: "digit", labelKey: "auth.password.rules.digit", test: (value: string) => /\d/.test(value) },
  { id: "special", labelKey: "auth.password.rules.special", test: (value: string) => /[^A-Za-z0-9\s]/.test(value) },
] as const;

export type ClinicianPasswordRuleId = (typeof CLINICIAN_PASSWORD_RULES)[number]["id"];

/** Which policy rules a password satisfies, in declaration order. Pure: used by the checklist and the Zod schema alike. */
export function evaluateClinicianPassword(value: string): { id: ClinicianPasswordRuleId; labelKey: (typeof CLINICIAN_PASSWORD_RULES)[number]["labelKey"]; passed: boolean }[] {
  return CLINICIAN_PASSWORD_RULES.map((rule) => ({ id: rule.id, labelKey: rule.labelKey, passed: rule.test(value) }));
}

export function makeClinicianPasswordSchema(t: T) {
  return z.string().superRefine((value, ctx) => {
    for (const rule of evaluateClinicianPassword(value)) {
      if (!rule.passed) ctx.addIssue({ code: "custom", message: t(`auth.password.missing.${rule.id}`) });
    }
  });
}
