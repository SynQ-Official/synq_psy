import { apiClient } from "@/lib/api/api-client";
import type { Colleague, DashboardResponse, PsychologistNotification, PsychologistProfile, UpdatePsychologistDto } from "@/lib/api/psychologist-types";

export const profileApi = {
  getMe: () => apiClient<PsychologistProfile>("/v1/psychologist/me"),
  updateMe: (dto: UpdatePsychologistDto) =>
    // The API answers with the fields it just saved, not the whole profile.
    apiClient<{ message: string; psychologist: Pick<PsychologistProfile, "id" | "firstName" | "lastName" | "phone" | "specialties" | "avatarUrl"> }>("/v1/psychologist/me", {
      method: "PATCH",
      body: JSON.stringify(dto),
    }),
  getDashboard: () => apiClient<DashboardResponse>("/v1/psychologist/dashboard"),
  getColleagues: () => apiClient<{ data: Colleague[] }>("/v1/psychologist/colleagues"),

  listNotifications: () => apiClient<{ data: PsychologistNotification[] }>("/v1/psychologist/notifications"),
  getUnreadNotificationCount: () => apiClient<{ unread: number }>("/v1/psychologist/notifications/unread-count"),
  markNotificationRead: (notificationId: string) => apiClient<{ message: string }>(`/v1/psychologist/notifications/${notificationId}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () => apiClient<{ updated: number }>("/v1/psychologist/notifications/read-all", { method: "PATCH" }),
};
