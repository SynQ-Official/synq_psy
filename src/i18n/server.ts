import { cache } from "react";
import { cookies, headers } from "next/headers";
import { DIR_OVERRIDE_COOKIE, LOCALE_COOKIE, isLocale, localeFromAcceptLanguage, resolveDir, type Dir, type Locale } from "@/i18n/config";
import { MESSAGES, type TKey } from "@/i18n/messages";
import { translate, type Vars } from "@/i18n/translate";

/** Server-only. The cookie wins; a first visit follows the browser's language. */
export const getLocale = cache(async (): Promise<Locale> => {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(saved) ? saved : localeFromAcceptLanguage((await headers()).get("accept-language"));
});

export const getDir = cache(async (): Promise<Dir> => resolveDir(await getLocale(), (await cookies()).get(DIR_OVERRIDE_COOKIE)?.value));

export type T = (key: TKey, vars?: Vars) => string;

export async function getT(): Promise<T> {
  const locale = await getLocale();
  return (key, vars) => translate(MESSAGES[locale], locale, key, vars);
}
