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
    const t = (key: string) => key;
    expect(describeInvitationFailure(409, "INVITATION_NOT_REVOCABLE", "x", t)).toBe("patients.invitations.failure.notRevocable");
    expect(describeInvitationFailure(404, "INVITATION_NOT_FOUND", "x", t)).toBe("patients.invitations.failure.notFound");
    expect(describeInvitationFailure(429, undefined, "x", t)).toBe("patients.invitations.failure.rateLimited");
    expect(describeInvitationFailure(403, undefined, "", t)).toBe("patients.invitations.failure.forbidden");
    expect(describeInvitationFailure(500, undefined, "", t)).toBe("patients.invitations.failure.generic");
  });
});
