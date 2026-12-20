import { describe, expect, it } from "vitest";
import { phoneIssue } from "./phone";

describe("phoneIssue", () => {
  it.each([
    ["+216 20 123 456"], ["+971 50 123 4567"], ["+966 50 123 4567"], ["+33 6 12 34 56 78"], ["+44 7400 123456"], ["+1 415 555 2671"],
    ["0033 6 12 34 56 78"], ["+٢١٦ ٢٠ ١٢٣ ٤٥٦"], ["+216\u00A020\u00A0123\u00A0456"], ["\u200E+216 20 123 456\u200F"], ["٠٠٢١٦ ٢٠ ١٢٣ ٤٥٦"],
  ])("accepts %s", (value) => expect(phoneIssue(value)).toBeNull());

  it.each([
    ["20 123 456", "phoneCountryRequired"],
    ["0612345678", "phoneCountryRequired"],
    ["+216 12 345", "phoneNotPossible"],
    ["+971 50 12", "phoneNotPossible"],
    ["+216 10 123 456", "phoneNotValid"],
    ["+971 50 123 456", "phoneNotValid"],
    ["", "isPhone"], ["+", "isPhone"], ["(--)", "isPhone"], ["call me", "isPhone"], ["+216 20 123 456 ext 5", "isPhone"], ["1".repeat(33), "isPhone"],
    ["112", "phoneCountryRequired"],
  ])("refuses %j as %s", (value, issue) => expect(phoneIssue(value)).toBe(issue));
});
