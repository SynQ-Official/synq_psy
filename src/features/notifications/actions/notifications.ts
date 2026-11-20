"use server";

import { toResult } from "@/lib/api/action-result";
import { psychologistApi } from "@/lib/api/psychologist";

export async function markNotificationReadServer(notificationId: string) {
  return toResult(() => psychologistApi.markNotificationRead(notificationId));
}

export async function markAllNotificationsReadServer() {
  return toResult(() => psychologistApi.markAllNotificationsRead());
}
