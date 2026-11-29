import { describe, expect, it } from "vitest";
import { makeClinicianPasswordSchema, evaluateClinicianPassword } from "@/features/auth/password";
import { MESSAGES } from "@/i18n/messages";
import type { T } from "@/i18n/server";
import { translate } from "@/i18n/translate";

const t: T = (key, vars) => translate(MESSAGES.en, "en", key, vars);
const clinicianPasswordSchema = makeClinicianPasswordSchema(t);

const passed = (value: string) => evaluateClinicianPassword(value).filter((rule) => rule.passed).map((rule) => rule.id);

describe("evaluateClinicianPassword", () => {
  it("passes a password that meets every rule", () => {
    expect(passed("Abcdefg1!")).toHaveLength(5);
    expect(clinicianPasswordSchema.safeParse("Abcdefg1!").success).toBe(true);
  });

  it("fails each rule independently", () => {
    expect(passed("Abc1!")).not.toContain("length");
    expect(passed("abcdefg1!")).not.toContain("upper");
    expect(passed("Abcdefgh!")).not.toContain("digit");
    expect(passed("Abcdefg12")).not.toContain("special");
    expect(passed("Abcdefg1 ")).not.toContain("special");
  });

  it("counts UTF-8 bytes, not characters: 70 and 72 bytes pass, 73 and 75 bytes fail", () => {
    const ok = "é".repeat(36) + "A1!";
    // 36 * 2 + 3 = 75 bytes: too long even though it has 39 characters.
    expect(new TextEncoder().encode(ok).length).toBe(75);
    expect(passed(ok)).not.toContain("bytes");

    const exact = "é".repeat(33) + "A1!a";
    expect(new TextEncoder().encode(exact).length).toBe(70);
    expect(passed(exact)).toContain("bytes");

    const limit = "é".repeat(34) + "A1!a";
    expect(new TextEncoder().encode(limit).length).toBe(72);
    expect(passed(limit)).toContain("bytes");

    const over = "é".repeat(35) + "A1!";
    expect(new TextEncoder().encode(over).length).toBe(73);
    expect(passed(over)).not.toContain("bytes");
  });

  it("rejects a 4-byte emoji sequence that pushes the byte count past 72", () => {
    const value = "😀".repeat(17) + "A1!a";
    expect(new TextEncoder().encode(value).length).toBe(72);
    expect(passed(value)).toContain("bytes");
    expect(passed("😀".repeat(18) + "A1!")).not.toContain("bytes");
  });

  it("rejects the schema with a message naming the missing rule", () => {
    const result = clinicianPasswordSchema.safeParse("abcdefgh");
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "Password must include: one uppercase letter.",
      "Password must include: one number.",
      "Password must include: one special character (not a letter, number or space).",
    ]);
  });
});
