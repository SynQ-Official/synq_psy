import { apiClient } from "@/lib/api/api-client";
import { queryString } from "@/lib/api/query";
import type {
  PatientInvitation,
  PatientInvitationFilter,
  ResendInvitationResponse,
  RevokeInvitationResponse,
} from "@/lib/api/psychologist-types";

/** Patient invitations sent by the clinician: list, re-send a link, revoke it. */
export const invitationsApi = {
  listInvitations: (filters?: { status?: PatientInvitationFilter }) =>
    apiClient<{ data: PatientInvitation[] }>(`/v1/psychologist/invitations${queryString(filters)}`),

  /** Never retried automatically: each call issues a new link and emails the patient. */
  resendInvitation: (invitationId: string) =>
    apiClient<ResendInvitationResponse>(`/v1/psychologist/invitations/${invitationId}/resend`, { method: "POST" }),

  revokeInvitation: (invitationId: string) =>
    apiClient<RevokeInvitationResponse>(`/v1/psychologist/invitations/${invitationId}/revoke`, { method: "POST" }),
};
