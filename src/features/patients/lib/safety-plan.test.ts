import { describe, expect, it } from "vitest";
import { adoptSafetyPlan, canEditSafetyPlan, safetyPlanPayload } from "@/features/patients/lib/safety-plan";
import type { SafetyPlanInstructions } from "@/lib/api/psychologist-types";

describe("adoptSafetyPlan", () => {
  const loaded: SafetyPlanInstructions = { instructions: "Call the duty line.", instructionsUpdatedAt: null };
  const refreshed: SafetyPlanInstructions = { instructions: "Newer text from a refresh.", instructionsUpdatedAt: "2026-12-02T09:00:00.000Z" };

  it("stays not loaded while both the first load and the refresh fail", () => {
    expect(adoptSafetyPlan(null, null)).toBeNull();
  });

  it("adopts a load that arrives after a failed one (refresh succeeds)", () => {
    expect(adoptSafetyPlan(null, loaded)).toEqual(loaded);
  });

  it("keeps the loaded plan when a later refresh fails", () => {
    expect(adoptSafetyPlan(loaded, null)).toEqual(loaded);
  });

  it("never replaces a loaded plan with a refreshed one", () => {
    expect(adoptSafetyPlan(loaded, refreshed)).toEqual(loaded);
  });
});

describe("safetyPlanPayload", () => {
  it("sends null for an empty or blank field so the plan is cleared", () => {
    expect(safetyPlanPayload("")).toBeNull();
    expect(safetyPlanPayload("   \n\t ")).toBeNull();
  });

  it("sends the trimmed text otherwise", () => {
    expect(safetyPlanPayload("  Call the duty line first.  ")).toBe("Call the duty line first.");
  });
});

describe("canEditSafetyPlan", () => {
  it.each(["PSYCHIATRIST", "PSYCHOLOGIST", "THERAPIST"] as const)("lets %s write the instructions", (role) => {
    expect(canEditSafetyPlan(role)).toBe(true);
  });

  it.each(["NURSE", "CARE_COORDINATOR"] as const)("keeps %s read-only", (role) => {
    expect(canEditSafetyPlan(role)).toBe(false);
  });
});
