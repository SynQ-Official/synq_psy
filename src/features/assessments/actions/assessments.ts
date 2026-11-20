"use server";

import { toResult } from "@/lib/api/action-result";
import { psychologistApi, type AssessmentReviewDto } from "@/lib/api/psychologist";

export async function getAssessmentServer(patientId: string, assessmentId: string) {
  return toResult(() => psychologistApi.getAssessment(patientId, assessmentId));
}

export async function reviewAssessment(patientId: string, assessmentId: string, dto: AssessmentReviewDto) {
  return toResult(() => psychologistApi.reviewAssessment(patientId, assessmentId, dto));
}
