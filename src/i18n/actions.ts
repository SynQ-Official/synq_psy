"use server";

import { cookies } from "next/headers";
import { DIR_OVERRIDE_COOKIE, DIR_OVERRIDE_ENABLED, LOCALE_COOKIE, isLocale } from "@/i18n/config";

const YEAR = 60 * 60 * 24 * 365;

export async function setLocaleAction(locale: string): Promise<boolean> {
  if (!isLocale(locale)) return false;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: YEAR, sameSite: "lax" });
  return true;
}

/** Dev-only direction override; `null` returns to the language's own direction. */
export async function setDirOverrideAction(dir: "rtl" | "ltr" | null): Promise<boolean> {
  if (!DIR_OVERRIDE_ENABLED) return false;
  const jar = await cookies();
  if (dir === "rtl" || dir === "ltr") jar.set(DIR_OVERRIDE_COOKIE, dir, { path: "/", sameSite: "lax" });
  else jar.delete(DIR_OVERRIDE_COOKIE);
  return true;
}
