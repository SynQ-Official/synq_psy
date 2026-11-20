import { apiClient } from "@/lib/api/api-client";
import type {
  AvailabilityPeriod,
  AvailabilityPeriodInput,
  AvailabilityPeriodResult,
  AvailabilityPeriodUpdate,
  AvailabilityRule,
  AvailabilityRuleInput,
  AvailabilityView,
  CoverageShift,
} from "@/lib/api/psychologist-types";

const availability = "/v1/psychologist/availability";

/**
 * Absences and cover. Coverage is used by the coverage screen. The availability functions have no screen yet: they
 * mirror the backend contract so a calendar can be built on them. Errors to handle there: 409 `AVAILABILITY_OVERLAP`,
 * `TIMEZONE_MISMATCH`, `AFFECTS_SESSIONS` (retry only after the clinician confirms with `acknowledgeAffectedSessions`),
 * and 400 `INVALID_RANGE` / `INVALID_TIMEZONE`.
 */
export const availabilityApi = {
  getCoverage: () => apiClient<{ data: CoverageShift[] }>("/v1/psychologist/coverage"),
  createCoverage: (dto: { coveringId: string; absentId?: string; type?: "ON_CALL" | "LEAVE_COVER"; startsAt: string; endsAt: string }) =>
    apiClient<CoverageShift>("/v1/psychologist/coverage", { method: "POST", body: JSON.stringify(dto) }),
  removeCoverage: (shiftId: string) => apiClient<{ id: string; deleted: boolean }>(`/v1/psychologist/coverage/${shiftId}`, { method: "DELETE" }),

  getAvailability: () => apiClient<AvailabilityView>(availability),
  createAvailabilityRule: (dto: AvailabilityRuleInput) => apiClient<AvailabilityRule>(`${availability}/rules`, { method: "POST", body: JSON.stringify(dto) }),
  updateAvailabilityRule: (ruleId: string, dto: Partial<AvailabilityRuleInput>) =>
    apiClient<AvailabilityRule>(`${availability}/rules/${ruleId}`, { method: "PATCH", body: JSON.stringify(dto) }),
  deleteAvailabilityRule: (ruleId: string) => apiClient<{ id: string; deleted: boolean }>(`${availability}/rules/${ruleId}`, { method: "DELETE" }),
  createAvailabilityPeriod: (dto: AvailabilityPeriodInput) =>
    apiClient<AvailabilityPeriodResult>(`${availability}/periods`, { method: "POST", body: JSON.stringify(dto) }),
  updateAvailabilityPeriod: (periodId: string, dto: AvailabilityPeriodUpdate) =>
    apiClient<AvailabilityPeriodResult>(`${availability}/periods/${periodId}`, { method: "PATCH", body: JSON.stringify(dto) }),
  /** Cancels (the backend keeps the period as history). */
  cancelAvailabilityPeriod: (periodId: string) => apiClient<AvailabilityPeriod>(`${availability}/periods/${periodId}`, { method: "DELETE" }),
};
