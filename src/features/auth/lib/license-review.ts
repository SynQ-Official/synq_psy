import { z } from "zod";
import { ApiError } from "@/lib/api/errors";

export const LICENSE_NUMBER_MIN = 3;
export const LICENSE_NUMBER_MAX = 64;
export const LICENSE_NOTE_MAX = 1000;

export const licenseResubmitSchema = z.object({
  licenseNumber: z
    .string()
    .trim()
    .min(LICENSE_NUMBER_MIN, `Enter at least ${LICENSE_NUMBER_MIN} characters.`)
    .max(LICENSE_NUMBER_MAX, `Use at most ${LICENSE_NUMBER_MAX} characters.`),
  note: z.string().trim().max(LICENSE_NOTE_MAX, `Use at most ${LICENSE_NOTE_MAX} characters.`),
});

export type LicenseResubmitValues = z.infer<typeof licenseResubmitSchema>;

/** The `license_token` of a 403 LICENSE_REJECTED sign-in, or `null` for any other error. */
export function licenseRejectionToken(error: unknown): string | null {
  if (!(error instanceof ApiError) || error.status !== 403 || error.code !== "LICENSE_REJECTED") return null;
  const data = error.data;
  if (data && typeof data === "object" && "license_token" in data && typeof data.license_token === "string" && data.license_token) {
    return data.license_token;
  }
  return null;
}

export type ResubmitFailure =
  | { kind: "field"; message: string }
  | { kind: "expired" }
  | { kind: "not-resubmittable" }
  | { kind: "rate-limited"; message: string }
  | { kind: "error"; message: string };

/** Maps a failed resubmission (status + backend code) to what the form should do. */
export function describeResubmitFailure(status: number, code: string | undefined, message: string): ResubmitFailure {
  if (status === 401) return { kind: "expired" };
  if (code === "LICENSE_NOT_RESUBMITTABLE") return { kind: "not-resubmittable" };
  if (code === "LICENSE_NUMBER_TAKEN") return { kind: "field", message: "This licence number is already registered to another account." };
  if (status === 429) return { kind: "rate-limited", message: "Too many attempts. Wait 15 minutes before submitting again." };
  return { kind: "error", message: message || "We couldn't submit your licence. Please try again." };
}
