import type { T } from "@/i18n/server";
import type { TKey } from "@/i18n/messages";
import type { FieldError } from "@/lib/api/errors";

/** What a field-level API refusal says, by `errors[].code` (synq_backend docs/validation/error-codes.md). */
const KEYS: Record<string, TKey> = {
  isNotEmpty: "common.fieldErrors.isNotEmpty",
  maxLength: "common.fieldErrors.maxLength",
  minLength: "common.fieldErrors.minLength",
  isEmail: "common.fieldErrors.isEmail",
  isPhone: "common.fieldErrors.isPhone",
  phoneCountryRequired: "common.fieldErrors.phoneCountryRequired",
  phoneNotPossible: "common.fieldErrors.phoneNotPossible",
  phoneNotValid: "common.fieldErrors.phoneNotValid",
  isDateString: "common.fieldErrors.isDateString",
  isIso8601: "common.fieldErrors.isDateString",
  taken: "common.fieldErrors.taken",
  policy: "common.fieldErrors.policy",
  containsNullByte: "common.fieldErrors.containsNullByte",
};

/** The message for an API field code; an unknown code gets the generic translated line, never the API's English text. */
export function fieldErrorMessage(code: string | undefined, t: T): string {
  return t((code && KEYS[code]) || "common.fieldErrors.generic");
}

/** The first error the API gave for `field` (or a path under it). */
export function fieldErrorFor(errors: readonly FieldError[] | undefined, field: string): FieldError | undefined {
  return errors?.find((e) => e.field === field || e.field.startsWith(`${field}.`));
}
