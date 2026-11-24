"use server";

import { toResult, type ActionResult } from "@/lib/api/action-result";
import { clearLicenseReviewCookie, getLicenseReviewToken } from "@/lib/api/api-client";
import { ApiError } from "@/lib/api/errors";
import { psychologistApi, type LicenseResubmitResponse } from "@/lib/api/psychologist";
import { licenseResubmitSchema, type LicenseResubmitValues } from "@/features/auth/lib/license-review";

/** Submits the corrected licence. The token stays on the server: it is read from the httpOnly cookie, never sent to the browser. */
export async function resubmitLicenseServer(values: LicenseResubmitValues): Promise<ActionResult<LicenseResubmitResponse>> {
  return toResult(async () => {
    const token = await getLicenseReviewToken();
    if (!token) throw new ApiError("Your review session has expired. Sign in again.", 401, "UNAUTHORIZED");

    // Trust boundary: the client already validated, but the action re-checks what it forwards.
    const parsed = licenseResubmitSchema.safeParse(values);
    if (!parsed.success) throw new ApiError(parsed.error.issues[0]?.message ?? "Check the licence details.", 422, "VALIDATION_ERROR");

    const response = await psychologistApi.licenseResubmit({
      license_token: token,
      licenseNumber: parsed.data.licenseNumber,
      ...(parsed.data.note && { note: parsed.data.note }),
    });
    // The token is single-purpose: once the licence is resubmitted it is no longer needed.
    await clearLicenseReviewCookie();
    return response;
  });
}
