import { apiClient } from "@/lib/api/api-client";
import type {
  AmbienceStatus,
  AmbienceSummary,
  ConfirmedDiagnosis,
  ExerciseAssignment,
  ExerciseCatalogItem,
  FocusGoal,
  InsightRating,
  LuminaInsights,
  Medication,
  MedicationInput,
  RelapseSignature,
  RelapseSignatureInput,
  SafetyPlanInstructions,
  SecureMessage,
  SecureMessagesResponse,
  ThresholdItem,
  TimelineEvent,
} from "@/lib/api/psychologist-types";

const patient = (patientId: string) => `/v1/psychologist/patients/${patientId}`;

/**
 * A patient's care plan. Role rules live on the backend: diagnosis, medications and thresholds answer 403 to anyone
 * but a psychiatrist; the rest needs a clinical role (everyone but the care coordinator).
 */
export const clinicalApi = {
  getThresholds: (patientId: string) => apiClient<{ data: ThresholdItem[] }>(`${patient(patientId)}/thresholds`),
  updateThresholds: (patientId: string, thresholds: ThresholdItem[]) =>
    apiClient<{ data: ThresholdItem[] }>(`${patient(patientId)}/thresholds`, {
      method: "PUT",
      body: JSON.stringify({ thresholds: thresholds.map(({ metric, value, windowDays, severity, isActive }) => ({ metric, value, windowDays, severity, isActive })) }),
    }),

  getRelapseSignatures: (patientId: string) => apiClient<{ data: RelapseSignature[] }>(`${patient(patientId)}/relapse-signature`),
  createRelapseSignature: (patientId: string, dto: RelapseSignatureInput) =>
    apiClient<RelapseSignature>(`${patient(patientId)}/relapse-signature`, { method: "POST", body: JSON.stringify(dto) }),
  updateRelapseSignature: (patientId: string, signatureId: string, dto: RelapseSignatureInput) =>
    apiClient<RelapseSignature>(`${patient(patientId)}/relapse-signature/${signatureId}`, { method: "PATCH", body: JSON.stringify(dto) }),

  getMedications: (patientId: string) => apiClient<{ data: Medication[] }>(`${patient(patientId)}/medications`),
  createMedication: (patientId: string, dto: Pick<Medication, "name" | "dosage" | "frequency" | "instructions" | "startDate" | "endDate">) =>
    apiClient<Medication>(`${patient(patientId)}/medications`, { method: "POST", body: JSON.stringify(dto) }),
  updateMedication: (patientId: string, medicationId: string, dto: MedicationInput) =>
    apiClient<Medication>(`${patient(patientId)}/medications/${medicationId}`, { method: "PATCH", body: JSON.stringify(dto) }),

  getSafetyPlan: (patientId: string) => apiClient<SafetyPlanInstructions>(`${patient(patientId)}/safety-plan`),
  /** Null clears the instructions; the patient then sees the generic grounding message. */
  updateSafetyPlan: (patientId: string, instructions: string | null) =>
    apiClient<SafetyPlanInstructions>(`${patient(patientId)}/safety-plan`, { method: "PUT", body: JSON.stringify({ instructions }) }),

  getTimelineEvents: (patientId: string) => apiClient<{ data: TimelineEvent[] }>(`${patient(patientId)}/timeline-events`),
  createTimelineEvent: (patientId: string, dto: { title: string; details?: string; occurredAt: string; medicationId?: string }) =>
    apiClient<TimelineEvent>(`${patient(patientId)}/timeline-events`, { method: "POST", body: JSON.stringify(dto) }),

  getDiagnoses: (patientId: string) => apiClient<{ data: ConfirmedDiagnosis[] }>(`${patient(patientId)}/diagnosis`),
  reviseDiagnosis: (patientId: string, dto: { diagnosis?: string; diagnosisLabel?: string; status?: string; notes?: string }) =>
    apiClient<{ id: string; diagnosis: string | null; diagnosisLabel: string | null }>(`${patient(patientId)}/diagnosis`, { method: "POST", body: JSON.stringify(dto) }),

  getExerciseCatalog: () => apiClient<{ data: ExerciseCatalogItem[] }>("/v1/psychologist/exercises/catalog"),
  getExercises: (patientId: string) => apiClient<{ data: ExerciseAssignment[] }>(`${patient(patientId)}/exercises`),
  assignExercise: (patientId: string, dto: { exerciseId: string; frequency?: string; note?: string; startsAt?: string; endsAt?: string }) =>
    apiClient<{ id: string }>(`${patient(patientId)}/exercises`, { method: "POST", body: JSON.stringify(dto) }),

  getGoals: (patientId: string) => apiClient<{ data: FocusGoal[] }>(`${patient(patientId)}/goals`),
  createGoal: (patientId: string, dto: { title: string; description?: string; weekStart?: string }) =>
    apiClient<{ id: string }>(`${patient(patientId)}/goals`, { method: "POST", body: JSON.stringify(dto) }),

  getMessages: (patientId: string) => apiClient<SecureMessagesResponse>(`${patient(patientId)}/messages`),
  sendMessage: (patientId: string, content: string, isUrgent = false) =>
    apiClient<SecureMessage>(`${patient(patientId)}/messages`, { method: "POST", body: JSON.stringify({ content, isUrgent }) }),

  getAmbience: (patientId: string) => apiClient<{ data: AmbienceStatus }>(`${patient(patientId)}/ambiences`),
  /** Switch comfort sounds on or off for this patient. Required for the psychosis track; the change is audited by the API. */
  setAmbienceActivation: (patientId: string, active: boolean) =>
    apiClient<{ data: AmbienceStatus }>(`${patient(patientId)}/ambiences/activation`, { method: "PUT", body: JSON.stringify({ active }) }),
  getAmbienceSummary: (patientId: string) => apiClient<{ data: AmbienceSummary }>(`${patient(patientId)}/ambiences/summary`),

  /** Lumina insights: consent-gated, audited by the API on every view. */
  getLuminaInsights: (patientId: string) => apiClient<{ data: LuminaInsights }>(`${patient(patientId)}/lumina-insights`),
  rateLuminaInsight: (patientId: string, key: string, rating: InsightRating, correction?: string) =>
    apiClient<{ data: { id: string; insightKey: string; rating: InsightRating } }>(`${patient(patientId)}/lumina-insights/${encodeURIComponent(key)}/feedback`,
      { method: "POST", body: JSON.stringify({ rating, ...(correction ? { correction } : {}) }) }),
};
