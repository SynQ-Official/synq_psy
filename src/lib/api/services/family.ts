import { apiClient } from "@/lib/api/api-client";
import { queryString } from "@/lib/api/query";

import { FAMILY_PERMISSION_KEYS, type FamilyPermission, type FamilyPermissions, type FamilyRelationship, type FamilyStatus, type FamilyTrack } from "@/lib/api/family-types";

// Client-safe types and constants live in family-types; re-exported so existing server imports keep working.
export * from "@/lib/api/family-types";

/** A reject of a request sent from autonomy answers the child's AUTONOMOUS state (no request fields). */
export type FamilyRejectAnswer = { data: FamilyRequest } | { data: { id: string; status: "AUTONOMOUS"; caregiverStrain: null } };
export interface FamilyRequest {
  id: string;
  status: FamilyStatus;
  version: number;
  relationship: FamilyRelationship;
  isLegalRepresentative: boolean;
  verificationNote: string | null;
  parent: { id: string; name: string; email: string; phone: string | null; language: string; since: string };
  child: { id: string; firstName: string | null; birthDate: string | null; gender: string | null; age: number | null; track: string | null; patientCode: string };
  permissions: FamilyPermissions;
  consents: { purpose: string; version: string; grantedAt: string; withdrawnAt: string | null }[];
  requiresChildInformed: boolean;
  relationshipVerifiedAt: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  decisionReason: string | null;
  activatedAt: string | null;
  suspendedAt: string | null;
  revokedAt: string | null;
  caregiverStrainShared: boolean;
  caregiverStrain: { band: string; reasons: string[]; date: string; ruleVersion: string } | null;
}

export interface FamilyObservations {
  source: "PARENT_REPORTED_OBSERVATION";
  checkins: Array<{
    id: string; date: string; mood: number | null; energy: number | null; focus: number | null; sleepHours: number | null;
    sleepQuality: number | null; transitions: number | null; difficulties: string[]; behaviors: string[]; sources: Record<string, string>;
  }>;
  journal: Array<{ id: string; title: string | null; content: string; createdAt: string; analysisStatus: string }>;
}

export interface FamilyClinicalReport {
  from: string; to: string;
  summary: {
    adherence: { percent: number | null; daysReported: number };
    crisis: { days: number; daysReported: number };
    sosCount: number;
    sleep: { averageHours: number | null; hoursDays: number; averageQuality: number | null; qualityDays: number };
  };
  series: { date: string; sleepHours: number | null; crisisIntensity: number | null; sosCount: number }[];
  criticalEvents: { date: string; crisisIntensity: number | null; sos: { openedAt: string; durationSec: number | null; alerted: boolean }[]; notes: string[] }[];
  caregiver: { shared: boolean; latest: { date: string; band: string } | null };
}

export interface SentResource { id: string; title: { en: string; ar: string }; sentAt: string }

export interface ApproveFamilyInput {
  version: number;
  relationshipVerified: true;
  childInformed?: boolean;
  permissions: FamilyPermissions;
  track: FamilyTrack;
  note?: string;
}

const base = "/v1/psychologist/family-requests";
const post = <T>(path: string, body: unknown) => apiClient<T>(path, { method: "POST", body: JSON.stringify(body) });

export const familyApi = {
  listFamilyRequests: (status?: FamilyStatus) => apiClient<{ data: FamilyRequest[]; meta: { pending: number } }>(`${base}${queryString({ status })}`),
  getFamilyRequest: (id: string) => apiClient<{ data: FamilyRequest }>(`${base}/${id}`),
  approveFamilyRequest: (id: string, input: ApproveFamilyInput) => post<{ data: FamilyRequest }>(`${base}/${id}/approve`, input),
  rejectFamilyRequest: (id: string, version: number, reason: string) => post<FamilyRejectAnswer>(`${base}/${id}/reject`, { version, reason }),
  suspendFamilyAccess: (id: string, version: number, reason: string) => post<{ data: FamilyRequest }>(`${base}/${id}/suspend`, { version, reason }),
  reinstateFamilyAccess: (id: string, version: number) => post<{ data: FamilyRequest }>(`${base}/${id}/reinstate`, { version }),
  revokeFamilyAccess: (id: string, version: number, reason: string) => post<{ data: FamilyRequest }>(`${base}/${id}/revoke`, { version, reason }),
  updateFamilyPermissions: (id: string, version: number, permissions: FamilyPermissions) =>
    apiClient<{ data: FamilyRequest }>(`${base}/${id}/permissions`, { method: "PATCH", body: JSON.stringify({ version, permissions }) }),
  enableChildSignIn: (id: string, email: string) => post<{ data: { email: string; temporaryPassword: string; expiresInHours: number } }>(`${base}/${id}/child-sign-in`, { email }),
  // Existing endpoint (clinical role + open relationship + audited with the reason): the only way to give a track to a child approved without one.
  setChildTrack: (childId: string, track: FamilyTrack, reason: string) =>
    apiClient<{ track: FamilyTrack; changed: boolean }>(`/v1/psychologist/patients/${childId}/track`, { method: "PUT", body: JSON.stringify({ track, reason }) }),
  familyObservations: (id: string) => apiClient<{ data: FamilyObservations }>(`${base}/${id}/observations`),
  clinicalReport: (id: string, from: string, to: string) => apiClient<{ data: FamilyClinicalReport }>(`${base}/${id}/clinical-report${queryString({ from, to })}`),
  sentResources: (id: string) => apiClient<{ data: SentResource[] }>(`${base}/${id}/resources`),
  sendResource: (id: string, itemId: string) => apiClient<{ data: SentResource[] }>(`${base}/${id}/resources/${encodeURIComponent(itemId)}`, { method: "PUT" }),
  removeResource: (id: string, itemId: string) => apiClient<{ data: SentResource[] }>(`${base}/${id}/resources/${encodeURIComponent(itemId)}`, { method: "DELETE" }),
};
