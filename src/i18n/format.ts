import { enUS, fr } from "date-fns/locale";
import type { Locale as DateFnsLocale } from "date-fns";
import type { Locale } from "@/i18n/config";

/** date-fns locale for `format(date, pattern, { locale })`. */
export const DATE_LOCALES: Record<Locale, DateFnsLocale> = { en: enUS, fr };

/** date-fns pattern for a short day label in the reader's word order: "Nov 21" / "21 nov.". */
export const SHORT_DAY: Record<Locale, string> = { en: "MMM d", fr: "d MMM" };
