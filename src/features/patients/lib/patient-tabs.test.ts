import { describe, expect, it } from "vitest";
import { PATIENT_TABS, parsePatientTab } from "@/features/patients/lib/patient-tabs";

describe("parsePatientTab", () => {
  it("accepts the monthly tab", () => {
    expect(PATIENT_TABS).toContain("monthly");
    expect(parsePatientTab("monthly")).toBe("monthly");
  });
  it("still redirects the merged progress tab to the life chart", () => {
    expect(parsePatientTab("progress")).toBe("life-chart");
  });
  it("falls back to the overview for an unknown or missing tab", () => {
    expect(parsePatientTab("unknown")).toBe("overview");
    expect(parsePatientTab(null)).toBe("overview");
  });
});
