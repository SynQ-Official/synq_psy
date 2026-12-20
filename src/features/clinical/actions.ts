"use server";

import { revalidatePath } from "next/cache";
import { toResult } from "@/lib/api/action-result";
import { psychologistApi } from "@/lib/api/psychologist";
import type { Medication, MedicationInput, RelapseSignature, RelapseSignatureInput, ThresholdItem } from "@/lib/api/psychologist";
import type { AvailabilityPeriodInput, AvailabilityRuleInput } from "@/lib/api/psychologist-types";

export async function updateThresholdsAction(patientId: string, thresholds: ThresholdItem[]) { return toResult(() => psychologistApi.updateThresholds(patientId, thresholds)); }
export async function createRelapseSignatureAction(patientId: string, dto: RelapseSignatureInput) { return toResult(() => psychologistApi.createRelapseSignature(patientId, dto)); }
export async function updateRelapseSignatureAction(patientId: string, signatureId: string, dto: RelapseSignatureInput) { return toResult(() => psychologistApi.updateRelapseSignature(patientId, signatureId, dto)); }
export async function createMedicationAction(patientId: string, dto: Pick<Medication, "name" | "dosage" | "frequency" | "instructions" | "startDate" | "endDate">) { return toResult(() => psychologistApi.createMedication(patientId, dto)); }
export async function updateMedicationAction(patientId: string, medicationId: string, dto: MedicationInput) { return toResult(() => psychologistApi.updateMedication(patientId, medicationId, dto)); }
export async function createTimelineEventAction(patientId: string, dto: { title: string; details?: string; occurredAt: string; medicationId?: string }) { return toResult(() => psychologistApi.createTimelineEvent(patientId, dto)); }
export async function reviseDiagnosisAction(patientId: string, dto: { diagnosis?: string; diagnosisLabel?: string; status?: string; notes?: string }) { return toResult(() => psychologistApi.reviseDiagnosis(patientId, dto)); }
/** Revalidates the profile after a save, so back/forward cannot restore the previous text and save it again. */
export async function updateSafetyPlanAction(patientId: string, instructions: string | null) {
  const result = await toResult(() => psychologistApi.updateSafetyPlan(patientId, instructions));
  if (result.ok) revalidatePath(`/dashboard/patients/${patientId}`);
  return result;
}
export async function assignExerciseAction(patientId: string, dto: { exerciseId: string; frequency?: string; note?: string; startsAt?: string; endsAt?: string }) { return toResult(() => psychologistApi.assignExercise(patientId, dto)); }
export async function createGoalAction(patientId: string, dto: { title: string; description?: string; weekStart?: string }) { return toResult(() => psychologistApi.createGoal(patientId, dto)); }
export async function rateLuminaInsightAction(patientId: string, key: string, rating: "USEFUL" | "NOT_USEFUL" | "INCORRECT", correction?: string) { return toResult(() => psychologistApi.rateLuminaInsight(patientId, key, rating, correction)); }
export async function setAmbienceActivationAction(patientId: string, active: boolean) { return toResult(() => psychologistApi.setAmbienceActivation(patientId, active)); }
export async function sendMessageAction(patientId: string, content: string, isUrgent = false) { return toResult(() => psychologistApi.sendMessage(patientId, content, isUrgent)); }
export async function createCoverageAction(dto: { coveringId: string; absentId?: string; type?: "ON_CALL" | "LEAVE_COVER"; startsAt: string; endsAt: string }) { return toResult(() => psychologistApi.createCoverage(dto)); }
export async function exportWeeklyReportAction(reportId: string) { return toResult(async () => ({ html: await psychologistApi.exportWeeklyReport(reportId) })); }

export async function removeCoverageAction(shiftId: string) { return toResult(() => psychologistApi.removeCoverage(shiftId)); }

// Own availability (leave, travel, weekly hours): while an absence is active, alerts and SOS go to a colleague or cover.
export async function createAvailabilityPeriodAction(dto: AvailabilityPeriodInput) { return toResult(() => psychologistApi.createAvailabilityPeriod(dto)); }
export async function cancelAvailabilityPeriodAction(periodId: string) { return toResult(() => psychologistApi.cancelAvailabilityPeriod(periodId)); }
export async function createAvailabilityRuleAction(dto: AvailabilityRuleInput) { return toResult(() => psychologistApi.createAvailabilityRule(dto)); }
export async function deleteAvailabilityRuleAction(ruleId: string) { return toResult(() => psychologistApi.deleteAvailabilityRule(ruleId)); }
