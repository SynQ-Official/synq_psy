import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { describeResubmitFailure, licenseRejectionToken, licenseResubmitSchema } from "@/features/auth/lib/license-review";

describe("licenseRejectionToken", () => {
  it("returns the token from a 403 LICENSE_REJECTED error body", () => {
    const error = new ApiError("Licence rejected", 403, "LICENSE_REJECTED", { code: "LICENSE_REJECTED", license_token: "tok.abc" });
    expect(licenseRejectionToken(error)).toBe("tok.abc");
  });

  it("ignores other 403 codes, other statuses and missing or empty tokens", () => {
    expect(licenseRejectionToken(new ApiError("x", 403, "FORBIDDEN", { license_token: "t" }))).toBeNull();
    expect(licenseRejectionToken(new ApiError("x", 401, "LICENSE_REJECTED", { license_token: "t" }))).toBeNull();
    expect(licenseRejectionToken(new ApiError("x", 403, "LICENSE_REJECTED", {}))).toBeNull();
    expect(licenseRejectionToken(new ApiError("x", 403, "LICENSE_REJECTED", { license_token: "" }))).toBeNull();
    expect(licenseRejectionToken(new ApiError("x", 403, "LICENSE_REJECTED", null))).toBeNull();
    expect(licenseRejectionToken(new Error("boom"))).toBeNull();
    expect(licenseRejectionToken(undefined)).toBeNull();
  });
});

describe("describeResubmitFailure", () => {
  it("maps session expiry, non-resubmittable and throttling", () => {
    expect(describeResubmitFailure(401, "UNAUTHORIZED", "x")).toEqual({ kind: "expired" });
    expect(describeResubmitFailure(409, "LICENSE_NOT_RESUBMITTABLE", "x")).toEqual({ kind: "not-resubmittable" });
    expect(describeResubmitFailure(403, "LICENSE_NOT_RESUBMITTABLE", "x")).toEqual({ kind: "not-resubmittable" });
    expect(describeResubmitFailure(429, undefined, "x").kind).toBe("rate-limited");
  });

  it("maps a taken licence number to a field error and falls back to the message", () => {
    expect(describeResubmitFailure(409, "LICENSE_NUMBER_TAKEN", "x")).toMatchObject({ kind: "field" });
    expect(describeResubmitFailure(500, undefined, "Server down")).toEqual({ kind: "error", message: "Server down" });
    expect(describeResubmitFailure(500, undefined, "")).toMatchObject({ kind: "error" });
  });
});

describe("licenseResubmitSchema", () => {
  it("requires a 3 to 64 character licence number and caps the note at 1000", () => {
    expect(licenseResubmitSchema.safeParse({ licenseNumber: "  AB ", note: "" }).success).toBe(false);
    expect(licenseResubmitSchema.safeParse({ licenseNumber: "ABC", note: "" }).success).toBe(true);
    expect(licenseResubmitSchema.safeParse({ licenseNumber: "x".repeat(65), note: "" }).success).toBe(false);
    expect(licenseResubmitSchema.safeParse({ licenseNumber: "ABC", note: "n".repeat(1001) }).success).toBe(false);
    expect(licenseResubmitSchema.safeParse({ licenseNumber: "ABC", note: "n".repeat(1000) }).success).toBe(true);
  });
});
