import type { TKey } from "@/i18n/messages";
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
/** Backend refusals as translated toasts; a 403's own server message wins when present. */
export function describeInvitationFailure(status: number, code: string | undefined, message: string, t: (key: TKey) => string): string {
  if (status === 404 || code === "INVITATION_NOT_FOUND") return t("patients.invitations.failure.notFound");
  if (code === "INVITATION_NOT_RESENDABLE") return t("patients.invitations.failure.notResendable");
  if (code === "INVITATION_NOT_REVOCABLE") return t("patients.invitations.failure.notRevocable");
  if (code === "ACCOUNT_EXISTS") return t("patients.invitations.failure.accountExists");
  if (status === 403) return message || t("patients.invitations.failure.forbidden");
  if (status === 429) return t("patients.invitations.failure.rateLimited");
  return message || t("patients.invitations.failure.generic");
}
