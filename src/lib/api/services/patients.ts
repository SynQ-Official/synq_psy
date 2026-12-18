import { apiClient } from "@/lib/api/api-client";
import { queryString } from "@/lib/api/query";
import type {
  AssignmentRequest,
  AssignmentRequestList,
  AssignmentRequestView,
  CaseloadItem,
  CaseloadQuery,
  ConsentResponse,
  CreateInvitationDto,
  CreateInvitationResponse,
  CreatePatientDto,
  CreatePatientResponse,
  JournalEntry,
  JournalListQueryDto,
  LifeChartResponse,
  MonthlyCheckinReport,
  PaginatedResponse,
  PatientDateRangeQueryDto,
  PatientDetailResponse,
  PatientListItem,
  PatientListQueryDto,
} from "@/lib/api/psychologist-types";

/** Patients the clinician follows, what they share, and the assignment requests that bring new ones. */
export const patientsApi = {
  listPatients: (filters?: PatientListQueryDto) => apiClient<PaginatedResponse<PatientListItem>>(`/v1/psychologist/patients${queryString(filters)}`),
  getPatient: (patientId: string) => apiClient<PatientDetailResponse>(`/v1/psychologist/patients/${patientId}`),
  getPatientJournal: (patientId: string, filters?: JournalListQueryDto) =>
    apiClient<PaginatedResponse<JournalEntry>>(`/v1/psychologist/patients/${patientId}/journal${queryString(filters)}`),
  getLifeChart: (patientId: string, filters?: PatientDateRangeQueryDto) =>
    apiClient<LifeChartResponse>(`/v1/psychologist/patients/${patientId}/life-chart${queryString(filters)}`),
  getConsent: (patientId: string) => apiClient<ConsentResponse>(`/v1/psychologist/patients/${patientId}/consent`),
  getMonthlyReport: (patientId: string, year: number, month: number) =>
    apiClient<{ data: MonthlyCheckinReport }>(`/v1/psychologist/patients/${patientId}/reports/monthly${queryString({ year, month })}`),
  getCaseload: (filters?: CaseloadQuery) => apiClient<PaginatedResponse<CaseloadItem>>(`/v1/psychologist/caseload${queryString(filters)}`),

  /** Never retried: a repeated call is refused with 409 ACCOUNT_EXISTS (or, for an invitation, cancels the previous link). */
  createPatient: (dto: CreatePatientDto) =>
    apiClient<CreatePatientResponse>("/v1/psychologist/patients", { method: "POST", body: JSON.stringify(dto) }),
  createInvitation: (dto: CreateInvitationDto) =>
    apiClient<CreateInvitationResponse>("/v1/psychologist/invitations", { method: "POST", body: JSON.stringify(dto) }),

  listAssignmentRequests: (filters?: { view?: AssignmentRequestView; page?: number; limit?: number }) =>
    apiClient<AssignmentRequestList>(`/v1/psychologist/assignment-requests${queryString(filters)}`),
  acceptAssignmentRequest: (assignmentId: string) =>
    apiClient<{ data: AssignmentRequest }>(`/v1/psychologist/assignment-requests/${assignmentId}/accept`, { method: "POST" }),
  declineAssignmentRequest: (assignmentId: string, reason: string) =>
    apiClient<{ data: AssignmentRequest }>(`/v1/psychologist/assignment-requests/${assignmentId}/decline`, { method: "POST", body: JSON.stringify({ reason }) }),
};
