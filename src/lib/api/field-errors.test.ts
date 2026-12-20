import { describe, expect, it } from "vitest";
import { MESSAGES } from "@/i18n/messages";
import type { T } from "@/i18n/server";
import { translate } from "@/i18n/translate";
import { ApiError } from "./errors";
import { fieldErrorFor, fieldErrorMessage } from "./field-errors";

const en: T = (key, vars) => translate(MESSAGES.en, "en", key, vars);
const fr: T = (key, vars) => translate(MESSAGES.fr, "fr", key, vars);
const refusal = { statusCode: 400, code: "VALIDATION_FAILED", message: ["x"], errors: [{ field: "phone", code: "phoneNotValid" }, { field: 1 }] };

describe("field errors", () => {
  it("are read from the API body, malformed entries dropped", () => {
    expect(new ApiError("x", 400, "VALIDATION_FAILED", refusal).fieldErrors).toEqual([{ field: "phone", code: "phoneNotValid" }]);
    expect(new ApiError("x", 500).fieldErrors).toEqual([]);
  });
  it("are found by field or by a path below it", () => {
    const errors = [{ field: "contacts.1.phone", code: "isPhone" }];
    expect(fieldErrorFor(errors, "contacts")?.code).toBe("isPhone");
    expect(fieldErrorFor(errors, "email")).toBeUndefined();
  });
  it("have a message in English and in French, different from the generic one", () => {
    for (const code of ["isPhone", "phoneCountryRequired", "phoneNotPossible", "phoneNotValid", "isNotEmpty", "taken"]) {
      expect(fieldErrorMessage(code, en)).not.toBe(fieldErrorMessage("nope", en));
      expect(fieldErrorMessage(code, fr)).not.toBe(fieldErrorMessage(code, en));
    }
  });
});
