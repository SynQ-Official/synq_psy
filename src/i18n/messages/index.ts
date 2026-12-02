import type { Locale } from "@/i18n/config";
import type { KeyPath, Messages } from "@/i18n/translate";
import { en } from "./en";
import { fr } from "./fr";

export type Dictionary = typeof en;
export type TKey = KeyPath<Dictionary>;
export const MESSAGES: Record<Locale, Messages> = { en, fr };
