import { describe, expect, it } from "vitest";
import { strainBadge } from "@/features/family/caregiver-strain";

describe("strainBadge", () => {
  it("shows nothing when the parent has not shared strain", () => {
    expect(strainBadge({ caregiverStrainShared: false, caregiverStrain: { band: "EXHAUSTED", reasons: [], date: "2026-11-20", ruleVersion: "1" } })).toBeNull();
  });

  it("shows a muted empty state when shared but nothing recent", () => {
    expect(strainBadge({ caregiverStrainShared: true, caregiverStrain: null })).toEqual({ band: null, date: null });
  });

  it("shows the band and date when shared and recent", () => {
    expect(strainBadge({ caregiverStrainShared: true, caregiverStrain: { band: "FATIGUED", reasons: ["sleep"], date: "2026-11-20", ruleVersion: "1" } }))
      .toEqual({ band: "FATIGUED", date: "2026-11-20" });
  });
});
