// Client-safe family types and constants. Kept free of server-only imports (next/headers) so client components can use them.
export type FamilyStatus = "DRAFT" | "PENDING_REVIEW" | "APPROVED" | "ACTIVE" | "REJECTED" | "SUSPENDED" | "REVOKED" | "AUTONOMOUS";
export type FamilyRelationship = "MOTHER" | "FATHER" | "LEGAL_GUARDIAN" | "OTHER_CAREGIVER";
export type FamilyTrack = "ADHD" | "BIPOLAR" | "SCHIZOPHRENIA";
export const FAMILY_PERMISSION_KEYS = [
  "canCheckin", "canJournal", "canViewReports", "canUseGuidance", "canViewResources", "canUseSafetyPlan",
  "childSelfReport", "viewChildSelfReport", "showClinician",
] as const;
export type FamilyPermission = (typeof FAMILY_PERMISSION_KEYS)[number];
export type FamilyPermissions = Record<FamilyPermission, boolean>;

export type FamilyView = "PENDING" | "OPEN" | "PAUSED" | "CLOSED";
export const FAMILY_VIEWS: ReadonlyArray<{ value: FamilyView; label: string; statuses: FamilyStatus[] }> = [
  { value: "PENDING", label: "To review", statuses: ["PENDING_REVIEW"] },
  { value: "OPEN", label: "Approved", statuses: ["APPROVED", "ACTIVE"] },
  { value: "PAUSED", label: "Suspended", statuses: ["SUSPENDED"] },
  { value: "CLOSED", label: "Closed", statuses: ["REJECTED", "REVOKED"] },
];
