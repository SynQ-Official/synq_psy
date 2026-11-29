/** Client-safe locale constants. Arabic (rtl) slots in by adding it here and a dictionary in messages/. */
export const LOCALES = ["en", "fr"] as const;
export type Locale = (typeof LOCALES)[number];
export type Dir = "ltr" | "rtl";

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_META: Record<Locale, { label: string; short: string; bcp47: string; dir: Dir }> = {
  en: { label: "English", short: "EN", bcp47: "en-US", dir: "ltr" },
  fr: { label: "Français", short: "FR", bcp47: "fr-FR", dir: "ltr" },
};

export const LOCALE_COOKIE = "synq-psy-locale";
/** Dev-only: forces the page direction to check the RTL layout before an RTL language ships (`?dir=rtl`). */
export const DIR_OVERRIDE_COOKIE = "synq-psy-dir";
export const DIR_OVERRIDE_ENABLED = process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_I18N_DIR_OVERRIDE === "1";

export const isLocale = (value: unknown): value is Locale => typeof value === "string" && (LOCALES as readonly string[]).includes(value);

export function resolveDir(locale: Locale, override?: string | null): Dir {
  if (DIR_OVERRIDE_ENABLED && (override === "rtl" || override === "ltr")) return override;
  return LOCALE_META[locale].dir;
}

/** First supported language in an Accept-Language header, else the default. */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  for (const part of (header ?? "").split(",")) {
    const base = part.split(";")[0].trim().toLowerCase().split("-")[0];
    if (isLocale(base)) return base;
  }
  return DEFAULT_LOCALE;
}
