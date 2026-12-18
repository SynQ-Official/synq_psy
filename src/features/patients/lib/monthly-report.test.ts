import { describe, expect, it } from "vitest";
import { ActionError } from "@/lib/api/action-result";
import { isAfterMonth, isValidMonth, monthlyFailure, shiftMonth } from "@/features/patients/lib/monthly-report";

describe("shiftMonth", () => {
  it("moves across year boundaries in both directions", () => {
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2026, month: 6 }, -14)).toEqual({ year: 2025, month: 4 });
  });
});

describe("isAfterMonth", () => {
  it("compares by year, then by month", () => {
    expect(isAfterMonth({ year: 2027, month: 1 }, { year: 2026, month: 12 })).toBe(true);
    expect(isAfterMonth({ year: 2026, month: 5 }, { year: 2026, month: 5 })).toBe(false);
    expect(isAfterMonth({ year: 2026, month: 4 }, { year: 2026, month: 5 })).toBe(false);
  });
});

describe("isValidMonth", () => {
  it("accepts months 1 to 12 only", () => {
    expect(isValidMonth({ year: 2026, month: 12 })).toBe(true);
    expect(isValidMonth({ year: 2026, month: 0 })).toBe(false);
    expect(isValidMonth({ year: 2026, month: 13 })).toBe(false);
    expect(isValidMonth({ year: 2026.5, month: 3 })).toBe(false);
  });
});

describe("monthlyFailure", () => {
  it("maps a 403 with PATIENT_DATA_NOT_SHARED to notShared", () => {
    expect(monthlyFailure(new ActionError("x", 403, "PATIENT_DATA_NOT_SHARED"))).toBe("notShared");
  });
  it("maps a 403 with PATIENT_DATA_SHARING_DENIED (mood or check-ins not shared) to notShared", () => {
    expect(monthlyFailure(new ActionError("x", 403, "PATIENT_DATA_SHARING_DENIED"))).toBe("notShared");
  });
  it("maps a 404 to notFound", () => {
    expect(monthlyFailure(new ActionError("x", 404))).toBe("notFound");
  });
  it("maps anything else, including a 403 for another reason, to failed", () => {
    expect(monthlyFailure(new ActionError("x", 403, "CLINICIAN_ROLE_DENIED"))).toBe("failed");
    expect(monthlyFailure(new ActionError("x", 500))).toBe("failed");
    expect(monthlyFailure(new Error("network"))).toBe("failed");
  });
});
