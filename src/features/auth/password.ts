import { z } from "zod";

/** Mirrors the backend rule (8 characters minimum; bcrypt reads at most 72 bytes). The backend stays authoritative. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX_BYTES = 72;

export const newPasswordSchema = z
  .object({
    password: z
      .string()
      .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
      .refine((value) => new TextEncoder().encode(value).length <= PASSWORD_MAX_BYTES, "That password is too long."),
    confirmPassword: z.string().min(1, "Confirm your new password."),
  })
  .refine((values) => values.password === values.confirmPassword, { path: ["confirmPassword"], message: "The two passwords do not match." });

export const forgotSchema = z.object({
  email: z.string().trim().min(1, "Enter your work email.").email("Enter a valid email address."),
});

/** Shown whatever the account state is: the backend never says whether the address exists. */
export const FORGOT_PASSWORD_NOTICE = "If an account exists for this email, you will receive a password reset link.";

/** Clinician sign-up policy, enforced server-side too: 8+ characters, at most 72 UTF-8 bytes, upper, digit and special character. */
export const CLINICIAN_PASSWORD_RULES = [
  { id: "length", label: "At least 8 characters", test: (value: string) => value.length >= PASSWORD_MIN },
  { id: "bytes", label: "At most 72 bytes (accented or non-Latin letters use more)", test: (value: string) => new TextEncoder().encode(value).length <= PASSWORD_MAX_BYTES },
  { id: "upper", label: "One uppercase letter", test: (value: string) => /[A-Z]/.test(value) },
  { id: "digit", label: "One number", test: (value: string) => /\d/.test(value) },
  { id: "special", label: "One special character (not a letter, number or space)", test: (value: string) => /[^A-Za-z0-9\s]/.test(value) },
] as const;

export type ClinicianPasswordRuleId = (typeof CLINICIAN_PASSWORD_RULES)[number]["id"];

/** Which policy rules a password satisfies, in declaration order. Pure: used by the checklist and the Zod schema alike. */
export function evaluateClinicianPassword(value: string): { id: ClinicianPasswordRuleId; label: string; passed: boolean }[] {
  return CLINICIAN_PASSWORD_RULES.map((rule) => ({ id: rule.id, label: rule.label, passed: rule.test(value) }));
}

export const clinicianPasswordSchema = z.string().superRefine((value, ctx) => {
  for (const rule of evaluateClinicianPassword(value)) {
    if (!rule.passed) ctx.addIssue({ code: "custom", message: `Password must include: ${rule.label.toLowerCase()}.` });
  }
});
