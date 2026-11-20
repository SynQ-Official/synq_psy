import { apiClient } from "@/lib/api/api-client";
import { queryString } from "@/lib/api/query";
import type {
  AssessmentDetailResponse,
  AssessmentListItem,
  AssessmentListQueryDto,
  AssessmentQueue,
  AssessmentReviewDto,
  CreateNoteDto,
  NotesOverview,
  PaginatedResponse,
  ProfessionalReview,
  PsychologistNote,
  UpdateNoteDto,
} from "@/lib/api/psychologist-types";

/** Private notes (psychiatrist, psychologist, therapist) and Mira assessments with their professional review. */
export const notesApi = {
  getNotesOverview: (limit = 100) => apiClient<NotesOverview>(`/v1/psychologist/notes${queryString({ limit })}`),
  listNotes: (patientId: string) => apiClient<{ data: PsychologistNote[] }>(`/v1/psychologist/patients/${patientId}/notes`),
  createNote: (patientId: string, dto: CreateNoteDto) =>
    apiClient<PsychologistNote>(`/v1/psychologist/patients/${patientId}/notes`, { method: "POST", body: JSON.stringify(dto) }),
  updateNote: (patientId: string, noteId: string, dto: UpdateNoteDto) =>
    apiClient<PsychologistNote>(`/v1/psychologist/patients/${patientId}/notes/${noteId}`, { method: "PATCH", body: JSON.stringify(dto) }),
  deleteNote: (patientId: string, noteId: string) =>
    apiClient<{ message: string }>(`/v1/psychologist/patients/${patientId}/notes/${noteId}`, { method: "DELETE" }),

  getAssessmentQueue: (limit = 100) => apiClient<AssessmentQueue>(`/v1/psychologist/assessments${queryString({ limit })}`),
  listAssessments: (patientId: string, filters?: AssessmentListQueryDto) =>
    apiClient<PaginatedResponse<AssessmentListItem>>(`/v1/psychologist/patients/${patientId}/assessments${queryString(filters)}`),
  getAssessment: (patientId: string, assessmentId: string) =>
    apiClient<AssessmentDetailResponse>(`/v1/psychologist/patients/${patientId}/assessments/${assessmentId}`),
  reviewAssessment: (patientId: string, assessmentId: string, dto: AssessmentReviewDto) =>
    apiClient<ProfessionalReview>(`/v1/psychologist/patients/${patientId}/assessments/${assessmentId}/review`, { method: "POST", body: JSON.stringify(dto) }),
};
