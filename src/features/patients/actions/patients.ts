"use server";

import { toResult, type ActionResult } from "@/lib/api/action-result";
import { canCreatePatients } from "@/features/patients/lib/create-patient";
import { isInvitationFilter } from "@/features/patients/lib/invitations";
import { isValidMonth } from "@/features/patients/lib/monthly-report";
import { ApiError } from "@/lib/api/errors";
import { psychologistApi, type CreateInvitationDto, type CreatePatientDto, type PatientInvitationFilter } from "@/lib/api/psychologist";

export async function searchPatientsServer(search: string) {
  return toResult(() => psychologistApi.listPatients({ search, limit: 10, page: 1 }));
}

export async function getLifeChartServer(patientId: string, from?: string, to?: string) {
  return toResult(() => psychologistApi.getLifeChart(patientId, { from, to }));
}

const PATIENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The monthly check-in report, read on demand. The ids and month go into a backend URL, so they are checked first. */
export async function getMonthlyReportServer(patientId: string, year: number, month: number) {
  return toResult(async () => {
    if (!PATIENT_ID.test(patientId)) throw new ApiError("Unknown patient.", 404, "PATIENT_NOT_FOUND");
    if (!isValidMonth({ year, month })) throw new ApiError("Invalid month.", 422, "VALIDATION_ERROR");
    return (await psychologistApi.getMonthlyReport(patientId, year, month)).data;
  });
}

/** Refuses before the request leaves this server when the signed-in role can't add patients; the backend re-checks anyway. */
async function whenRoleAllows<T>(run: () => Promise<T>): Promise<ActionResult<T>> {
  return toResult(async () => {
    const { role } = await psychologistApi.getMe();
    if (!canCreatePatients(role)) throw new ApiError("Your clinical role does not allow this action.", 403, "CLINICIAN_ROLE_DENIED");
    return run();
  });
}

export async function createPatientServer(dto: CreatePatientDto) {
  return whenRoleAllows(() => psychologistApi.createPatient(dto));
}

export async function createInvitationServer(dto: CreateInvitationDto) {
  return whenRoleAllows(() => psychologistApi.createInvitation(dto));
}

/** Server actions receive client input: the id goes into a backend URL path, so it is checked before use. */
const INVITATION_ID = /^[A-Za-z0-9_-]{1,64}$/;
function invitationIdOrThrow(invitationId: string): string {
  if (!INVITATION_ID.test(invitationId)) throw new ApiError("Unknown invitation.", 404, "INVITATION_NOT_FOUND");
  return invitationId;
}

export async function listInvitationsServer(status: PatientInvitationFilter) {
  return toResult(async () => {
    if (!isInvitationFilter(status)) throw new ApiError("Unknown invitation filter.", 422, "VALIDATION_ERROR");
    return psychologistApi.listInvitations({ status });
  });
}

export async function resendInvitationServer(invitationId: string) {
  return whenRoleAllows(() => psychologistApi.resendInvitation(invitationIdOrThrow(invitationId)));
}

export async function revokeInvitationServer(invitationId: string) {
  return whenRoleAllows(() => psychologistApi.revokeInvitation(invitationIdOrThrow(invitationId)));
}
