import type { PatientInvitationFilter, PatientInvitationStatus } from "@/lib/api/psychologist-types";

export const INVITATION_FILTERS: { value: PatientInvitationFilter; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "expired", label: "Expired" },
  { value: "accepted", label: "Accepted" },
  { value: "revoked", label: "Revoked" },
  { value: "all", label: "All" },
];

export const isInvitationFilter = (value: unknown): value is PatientInvitationFilter => INVITATION_FILTERS.some((item) => item.value === value);

/** Resend and revoke are only offered while the link can still be used. The backend re-checks (409) either way. */
export const canResendInvitation = (status: PatientInvitationStatus) => status === "pending" || status === "expired";
export const canRevokeInvitation = (status: PatientInvitationStatus) => status === "pending" || status === "expired";

export const INVITATION_STATUS_META: Record<PatientInvitationStatus, { label: string; variant: "warning" | "default" | "success" | "danger" }> = {
  pending: { label: "Pending", variant: "warning" },
  expired: { label: "Expired", variant: "default" },
  accepted: { label: "Accepted", variant: "success" },
  revoked: { label: "Revoked", variant: "danger" },
};

/** Turns a failed invitation action into the message a clinician reads. */
export function describeInvitationFailure(status: number, code: string | undefined, message: string): string {
  if (status === 404 || code === "INVITATION_NOT_FOUND") return "This invitation no longer exists. Refresh the list.";
  if (code === "INVITATION_NOT_RESENDABLE") return "Only pending or expired invitations can be re-sent.";
  if (code === "INVITATION_NOT_REVOCABLE") return "Only pending or expired invitations can be revoked.";
  if (code === "ACCOUNT_EXISTS") return "This patient already has an account, so the invitation can't be re-sent.";
  if (status === 403) return message || "Your clinical role does not allow this action.";
  if (status === 429) return "Too many attempts. Wait a while before trying again.";
  return message || "The action could not be completed. Please try again.";
}
