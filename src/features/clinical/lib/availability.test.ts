import { describe, expect, it } from "vitest";
import { ActionError } from "@/lib/api/action-result";
import type { AvailabilityRule } from "@/lib/api/psychologist-types";
import { affectsSessions, buildPeriodInput, rulesByWeekday, weekdayName } from "./availability";

const NOW = new Date("2026-11-22T10:00:00Z").getTime();
const form = { kind: "LEAVE" as const, startsAt: "2026-12-01T08:00", endsAt: "2026-12-08T18:00", note: "  holiday  " };

describe("buildPeriodInput", () => {
  it("builds the API payload with ISO instants, the zone and a trimmed note", () => {
    const result = buildPeriodInput(form, "Asia/Dubai", NOW);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.input).toMatchObject({ kind: "LEAVE", timezone: "Asia/Dubai", note: "holiday" });
      expect(result.input.startsAt).toMatch(/^2026-12-0\dT.*Z$/);
    }
  });

  it("leaves the note out when it is blank", () => {
    const result = buildPeriodInput({ ...form, note: "   " }, "UTC", NOW);
    expect(result.ok && "note" in result.input).toBe(false);
  });

  it("refuses a missing date, an end before the start and a period already over", () => {
    expect(buildPeriodInput({ ...form, startsAt: "" }, "UTC", NOW)).toEqual({ ok: false, error: "Choose when the absence starts and ends." });
    expect(buildPeriodInput({ ...form, endsAt: "2026-11-30T08:00" }, "UTC", NOW)).toEqual({ ok: false, error: "The end must be after the start." });
    expect(buildPeriodInput({ ...form, startsAt: "2026-11-01T08:00", endsAt: "2026-11-02T08:00" }, "UTC", NOW)).toEqual({ ok: false, error: "This period is already over." });
  });
});

describe("affectsSessions", () => {
  it("recognises only the API's confirmation-needed conflict", () => {
    expect(affectsSessions(new ActionError("Sessions are scheduled", 409, "AFFECTS_SESSIONS"))).toBe(true);
    expect(affectsSessions(new ActionError("Overlap", 409, "AVAILABILITY_OVERLAP"))).toBe(false);
    expect(affectsSessions(new Error("boom"))).toBe(false);
  });
});

describe("rulesByWeekday", () => {
  const rule = (id: string, weekday: number, startTime: string): AvailabilityRule => ({ id, weekday, startTime, endTime: "18:00", timezone: "UTC", validFrom: null, validUntil: null });

  it("groups by weekday in week order and sorts each day by start time", () => {
    const grouped = rulesByWeekday([rule("c", 3, "14:00"), rule("a", 1, "09:00"), rule("b", 3, "08:00")]);
    expect(grouped.map((day) => day.weekday)).toEqual([1, 3]);
    expect(grouped[1].rules.map((r) => r.id)).toEqual(["b", "c"]);
  });

  it("names ISO weekdays", () => {
    expect(weekdayName(1)).toBe("Monday");
    expect(weekdayName(7)).toBe("Sunday");
  });
});
