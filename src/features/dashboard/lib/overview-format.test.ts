import { describe, expect, it } from "vitest";
import {
  daysSince,
  dayPart,
  formatCount,
  formatMinutes,
  formatPercent,
  hourInZone,
  relativeChange,
  slaState,
  slaText,
  trendLabel,
  type Translate,
} from "@/features/dashboard/lib/overview-format";

// Echoes the key and its variables, so assertions show which message was picked.
const t: Translate = (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key);
const T0 = Date.parse("2026-11-27T10:00:00Z");
const at = (minutes: number) => new Date(T0 + minutes * 60_000).toISOString();

describe("formatMinutes", () => {
  it("shows minutes under an hour and h mm from one hour on", () => {
    expect(formatMinutes(18, t)).toBe('overview.units.minutes {"count":18}');
    expect(formatMinutes(125, t)).toBe('overview.units.hoursMinutes {"hours":2,"minutes":"05"}');
    expect(formatMinutes(60, t)).toBe('overview.units.hoursMinutes {"hours":1,"minutes":"00"}');
  });
  it("returns a dash when there is no sample", () => {
    expect(formatMinutes(null, t)).toBe("—");
    expect(formatMinutes(Number.NaN, t)).toBe("—");
  });
});

describe("slaState", () => {
  it("counts down to the deadline, rounding up", () => {
    expect(slaState({ slaDeadline: at(12.5), triggeredAt: at(-5) }, T0)).toEqual({ kind: "due", minutes: 13 });
  });
  it("reports overdue time once the deadline has passed", () => {
    expect(slaState({ slaDeadline: at(-5), triggeredAt: at(-30) }, T0)).toEqual({ kind: "overdue", minutes: 5 });
  });
  it("shows elapsed time since the trigger when no SLA applies", () => {
    expect(slaState({ slaDeadline: null, triggeredAt: at(-42) }, T0)).toEqual({ kind: "elapsed", minutes: 42 });
  });
  it("picks the matching sentence", () => {
    expect(slaText({ kind: "overdue", minutes: 5 }, t)).toContain("overview.crisis.overdue");
    expect(slaText({ kind: "due", minutes: 12 }, t)).toContain("overview.crisis.due");
  });
});

describe("formatCount", () => {
  it("replaces a suppressed count with the label", () => {
    expect(formatCount({ value: null, suppressed: true }, "< 5")).toBe("< 5");
  });
  it("shows plain counts, including zero", () => {
    expect(formatCount({ value: 0, suppressed: false }, "< 5")).toBe("0");
    expect(formatCount({ value: 12, suppressed: false }, "< 5")).toBe("12");
    expect(formatCount({ value: null, suppressed: false }, "< 5")).toBe("—");
  });
});

describe("percentages and changes", () => {
  it("formats rates as whole percentages", () => {
    expect(formatPercent(0.423, "en-US")).toBe("42%");
    expect(formatPercent(null, "en-US")).toBe("—");
  });
  it("computes relative change, or null without a basis", () => {
    expect(relativeChange(0.6, 0.5)).toBeCloseTo(20);
    expect(relativeChange(0.4, 0.5)).toBeCloseTo(-20);
    expect(relativeChange(0.4, 0)).toBeNull();
    expect(relativeChange(null, 0.5)).toBeNull();
  });
});

describe("day helpers", () => {
  it("splits the day into greeting periods", () => {
    expect([dayPart(2), dayPart(5), dayPart(7), dayPart(12), dayPart(17), dayPart(18)]).toEqual(["evening", "morning", "morning", "afternoon", "afternoon", "evening"]);
  });
  it("reads the hour in the clinic timezone", () => {
    expect(hourInZone(new Date("2026-11-27T23:30:00Z"), "Europe/Paris")).toBe(0);
  });
  it("labels trend days without timezone drift", () => {
    expect(trendLabel("2026-11-27", "en-US")).toBe("Nov 27");
  });
  it("counts whole days since the last check-in", () => {
    expect(daysSince("2026-11-20T08:00:00Z", "2026-11-27T10:00:00Z")).toBe(7);
    expect(daysSince(null, "2026-11-27T10:00:00Z")).toBeNull();
  });
});
