"use server";

import { toResult } from "@/lib/api/action-result";
import { psychologistApi } from "@/lib/api/psychologist";

export async function acknowledgeAlertAction(alertId: string) {
  return toResult(() => psychologistApi.acknowledgeAlert(alertId));
}

export async function resolveAlertAction(alertId: string, resolution: "GROUNDING_COMPLETED" | "CONTACT_MADE" | "UNRESOLVED" | "FALSE_ALERT", resolutionNote?: string) {
  return toResult(() => psychologistApi.resolveAlert(alertId, resolution, resolutionNote));
}

export async function proposeSessionAction(alertId: string) {
  return toResult(() => psychologistApi.proposeSession(alertId));
}
