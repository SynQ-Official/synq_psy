import { apiClient } from "@/lib/api/api-client";
import { queryString } from "@/lib/api/query";
import type {
  CompleteSessionDto,
  CreateSessionDto,
  PaginatedResponse,
  SessionDetailResponse,
  SessionListItem,
  SessionListQueryDto,
  UpdateSessionDto,
} from "@/lib/api/psychologist-types";

/** Sessions. Creating or moving one inside an absence is refused by the API with 409 `PRACTITIONER_UNAVAILABLE`. */
export const sessionsApi = {
  listSessions: (filters?: SessionListQueryDto) => apiClient<PaginatedResponse<SessionListItem>>(`/v1/psychologist/sessions${queryString(filters)}`),
  createSession: (dto: CreateSessionDto) => apiClient<SessionListItem>("/v1/psychologist/sessions", { method: "POST", body: JSON.stringify(dto) }),
  getSession: (sessionId: string) => apiClient<SessionDetailResponse>(`/v1/psychologist/sessions/${sessionId}`),
  updateSession: (sessionId: string, dto: UpdateSessionDto) =>
    apiClient<Partial<SessionDetailResponse>>(`/v1/psychologist/sessions/${sessionId}`, { method: "PATCH", body: JSON.stringify(dto) }),
  completeSession: (sessionId: string, dto: CompleteSessionDto) =>
    apiClient<{ id: string; status: "COMPLETED"; completedAt: string }>(`/v1/psychologist/sessions/${sessionId}/complete`, { method: "POST", body: JSON.stringify(dto) }),
};
