"use server";

import { toResult, type ActionResult } from "@/lib/api/action-result";
import { canCreatePatients } from "@/features/patients/lib/create-patient";
import { ApiError } from "@/lib/api/errors";
import { psychologistApi, type CreateInvitationDto, type CreatePatientDto } from "@/lib/api/psychologist";

export async function searchPatientsServer(search: string) {
  return toResult(() => psychologistApi.listPatients({ search, limit: 10, page: 1 }));
}

export async function getLifeChartServer(patientId: string, from?: string, to?: string) {
  return toResult(() => psychologistApi.getLifeChart(patientId, { from, to }));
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
