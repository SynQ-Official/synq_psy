import type { FamilyRequest } from "@/lib/api/services/family";

/** Null when the parent has not shared strain; otherwise the band and date, both null when nothing recent. */
export function strainBadge(request: Pick<FamilyRequest, "caregiverStrainShared" | "caregiverStrain">): { band: string | null; date: string | null } | null {
  if (!request.caregiverStrainShared) return null;
  return { band: request.caregiverStrain?.band ?? null, date: request.caregiverStrain?.date ?? null };
}
