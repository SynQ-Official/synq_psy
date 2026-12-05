import type { ClinicianRole } from "@/lib/api/psychologist-types";

/** Same roles the backend lets write the safety plan (NOTE_ROLES). The backend still decides. */
const SAFETY_PLAN_EDITOR_ROLES: readonly ClinicianRole[] = ["PSYCHIATRIST", "PSYCHOLOGIST", "THERAPIST"];
export const canEditSafetyPlan = (role: ClinicianRole) => SAFETY_PLAN_EDITOR_ROLES.includes(role);

/**
 * The plan the panel shows: the last saved copy, or the first load that succeeds. A refresh never replaces a plan the
 * panel already holds, and a failed refresh never drops it.
 */
export const adoptSafetyPlan = <T>(saved: T | null, initial: T | null): T | null => saved ?? initial;

/** A blank field clears the instructions (null); otherwise the trimmed text, as the backend stores it. */
export const safetyPlanPayload = (text: string): string | null => text.trim() || null;
