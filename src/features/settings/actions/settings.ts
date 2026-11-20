"use server";

import { toResult } from "@/lib/api/action-result";
import { psychologistApi, type UpdatePsychologistDto } from "@/lib/api/psychologist";

export async function updatePsychologistProfile(dto: UpdatePsychologistDto) {
  return toResult(() => psychologistApi.updateMe(dto));
}
