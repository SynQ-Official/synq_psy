"use server";

import { toResult } from "@/lib/api/action-result";
import { psychologistApi } from "@/lib/api/psychologist";

export async function acknowledgeWeeklyReportAction(reportId: string) {
  return toResult(() => psychologistApi.acknowledgeWeeklyReport(reportId));
}

export async function getWeeklyReportAction(reportId: string) {
  return toResult(() => psychologistApi.getWeeklyReport(reportId));
}

export async function releaseWeeklyReportAction(reportId: string) {
  return toResult(() => psychologistApi.releaseWeeklyReport(reportId));
}

export async function annotateWeeklyReportAction(reportId: string, note: string) {
  return toResult(() => psychologistApi.annotateWeeklyReport(reportId, note));
}

export async function addReportPrivateNoteAction(patientId: string, reportId: string, content: string) {
  return toResult(() => psychologistApi.createNote(patientId, { content, weeklyReportId: reportId }));
}
