import { apiClient } from "@/lib/api/api-client";
import type { AnalyticsSummary, ClinicAnalytics } from "@/lib/api/analytics-types";

export const analyticsApi = {
  getAnalyticsSummary: () => apiClient<AnalyticsSummary>("/v1/psychologist/analytics/summary"),
  getClinicAnalytics: () => apiClient<ClinicAnalytics>("/v1/psychologist/clinic/analytics"),
};
