import { describe, expect, it } from "vitest";
import { canResendInvitation, canRevokeInvitation, describeInvitationFailure, isInvitationFilter } from "@/features/patients/lib/invitations";
import type { PatientInvitationStatus } from "@/lib/api/psychologist-types";

describe("invitation action availability", () => {
  const cases: [PatientInvitationStatus, boolean][] = [
    ["pending", true],
    ["expired", true],
    ["accepted", false],
    ["revoked", false],
  ];

  it.each(cases)("%s: resend and revoke are %s", (status, allowed) => {
    expect(canResendInvitation(status)).toBe(allowed);
    expect(canRevokeInvitation(status)).toBe(allowed);
  });
});

describe("invitation filters and failures", () => {
  it("accepts only known filter values", () => {
    expect(isInvitationFilter("pending")).toBe(true);
    expect(isInvitationFilter("all")).toBe(true);
    expect(isInvitationFilter("constructor")).toBe(false);
    expect(isInvitationFilter(undefined)).toBe(false);
  });

  it("explains the common backend refusals", () => {
    expect(describeInvitationFailure(409, "INVITATION_NOT_REVOCABLE", "x")).toMatch(/pending or expired/);
    expect(describeInvitationFailure(404, "INVITATION_NOT_FOUND", "x")).toMatch(/no longer exists/);
    expect(describeInvitationFailure(429, undefined, "x")).toMatch(/Too many/);
    expect(describeInvitationFailure(500, undefined, "")).toMatch(/could not be completed/);
  });
});
