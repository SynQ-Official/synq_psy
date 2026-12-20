import { parsePhoneNumberFromString } from "libphonenumber-js/max";

/**
 * The same verdicts as the API (synq_backend src/common/validation/phone.ts), for numbers typed in international form: the
 * clinician forms have no country selector, so a number must start with + (or 00). The `max` metadata matters: the default
 * build accepts about half of the numbers the API's numbering plan refuses.
 */
/** The API's own `errors[].code` names, so one message map serves both a local and a server verdict. */
export type PhoneIssue = "isPhone" | "phoneCountryRequired" | "phoneNotPossible" | "phoneNotValid";

const ALLOWED = /^\+?[\p{Nd} ().-]+$/u;
const MAX_LENGTH = 32;

/** Horizontal spaces become plain spaces and invisible format marks (direction marks, joiners) go: as the API reads a pasted number. */
const clean = (value: string) => value.replace(/[\t\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, " ").replace(/\p{Cf}/gu, "").trim();

/** `null` when the number is a real one; otherwise why it is refused. An empty value is the caller's business. */
export function phoneIssue(raw: string): PhoneIssue | null {
  const value = clean(raw);
  if (value.length > MAX_LENGTH || !ALLOWED.test(value) || !/\p{Nd}/u.test(value)) return "isPhone";
  const international = /^(?:00|٠٠|۰۰)/.test(value) ? `+${value.slice(2)}` : value;
  if (!international.startsWith("+")) return "phoneCountryRequired";
  const parsed = parsePhoneNumberFromString(international);
  if (!parsed) return "isPhone";
  if (!parsed.isPossible()) return "phoneNotPossible";
  return parsed.isValid() ? null : "phoneNotValid";
}
