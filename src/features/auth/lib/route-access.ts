import { redirect } from "next/navigation";
import { isHiddenFor } from "@/components/layout/nav";
import { homeRoute } from "@/features/auth/lib/home-route";
import { psychologistApi, type PsychologistProfile } from "@/lib/api/psychologist";

/**
 * Server-side twin of the sidebar's role filter: a page hidden from the menu is also refused by URL.
 * The API stays the authority on data; this only keeps people off screens that are not theirs.
 */
export async function requireRouteAccess(path: string): Promise<PsychologistProfile> {
  const profile = await psychologistApi.getMe();
  if (isHiddenFor(profile.role, path)) redirect(homeRoute(profile.role));
  return profile;
}
