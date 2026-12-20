import { apiClient, apiTextClient } from "@/lib/api/api-client";
import { queryString } from "@/lib/api/query";
import type { AlertQuery, AlertResolution, ClinicalAlert, MonthlyOverview, PaginatedResponse, SessionListItem, WeeklyReport } from "@/lib/api/psychologist-types";

/** Clinical alerts and the weekly / monthly reports they come from. */
export const monitoringApi = {
  listAlerts: (filters?: AlertQuery) => apiClient<PaginatedResponse<ClinicalAlert>>(`/v1/psychologist/alerts${queryString(filters)}`),
  acknowledgeAlert: (alertId: string) => apiClient<ClinicalAlert>(`/v1/psychologist/alerts/${alertId}/acknowledge`, { method: "PATCH" }),
  resolveAlert: (alertId: string, resolution: AlertResolution, resolutionNote?: string) =>
    apiClient<ClinicalAlert>(`/v1/psychologist/alerts/${alertId}/resolve`, { method: "POST", body: JSON.stringify({ resolution, resolutionNote }) }),
  proposeSession: (alertId: string) => apiClient<SessionListItem>(`/v1/psychologist/alerts/${alertId}/propose-session`, { method: "POST" }),

  listWeeklyReports: () => apiClient<WeeklyReport[]>("/v1/psychologist/weekly-reports"),
  getWeeklyReport: (reportId: string) => apiClient<WeeklyReport>(`/v1/psychologist/weekly-reports/${reportId}`),
  /** Longer ceiling than the default: the export is generated on request. */
  exportWeeklyReport: (reportId: string) => apiTextClient(`/v1/psychologist/weekly-reports/${reportId}/export`, { timeoutMs: 60_000 }),
  acknowledgeWeeklyReport: (reportId: string) => apiClient<WeeklyReport>(`/v1/psychologist/weekly-reports/${reportId}/acknowledge`, { method: "POST" }),
  releaseWeeklyReport: (reportId: string) => apiClient<WeeklyReport>(`/v1/psychologist/weekly-reports/${reportId}/release`, { method: "POST" }),
  annotateWeeklyReport: (reportId: string, note: string) =>
    apiClient<WeeklyReport>(`/v1/psychologist/weekly-reports/${reportId}/annotate`, { method: "POST", body: JSON.stringify({ note }) }),

  getMonthlyOverview: (year: number, month: number) => apiClient<MonthlyOverview>(`/v1/psychologist/reports/monthly-overview${queryString({ year, month })}`),
};
