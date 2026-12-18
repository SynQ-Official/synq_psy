import { describe, expect, it } from "vitest";
import { serverText } from "@/i18n/server-text";

describe("serverText", () => {
  it("translates known API texts in French only", () => {
    expect(serverText("SOS from the patient", "fr")).toBe("SOS du patient");
    expect(serverText("SOS from the patient", "en")).toBe("SOS from the patient");
    expect(serverText("A weekly report is ready for Tariq.", "fr")).toBe("Un rapport hebdomadaire est prêt pour Tariq.");
    expect(serverText("Something new", "fr")).toBe("Something new");
    expect(serverText(null, "fr")).toBeNull();
  });
});
