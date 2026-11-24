import { describe, expect, it } from "vitest";
import { canSubmitRating, insightLines, insightTitle, TRACK_LABEL } from "@/features/patients/lib/lumina-insights";
import type { LuminaInsight } from "@/lib/api/psychologist-types";

const trend: LuminaInsight = {
  key: "trend.mood", kind: "trend", metric: "mood", mean7d: 2.25, mean30d: 3.1, delta: -0.85, direction: "down",
  observations7d: 4, observations30d: 12, uncertainty: "moderate", sources: [{ module: "check-in", provenance: "PATIENT" }],
};

describe("Lumina insight display", () => {
  it("shows the figures, window and observation counts behind a trend", () => {
    expect(insightTitle(trend)).toBe("Mood trend");
    const [line, diff] = insightLines(trend);
    expect(line).toContain("2.25/5 (4 check-ins)");
    expect(line).toContain("lower than the 30-day average 3.1/5 (12 check-ins)");
    expect(diff).toBe("Difference: -0.85 points.");
  });

  it("handles missing data without inventing a figure", () => {
    const lines = insightLines({ ...trend, metric: "sleepHours", mean7d: null, delta: null, direction: "insufficient" });
    expect(lines[0]).toContain("7-day average - (4 check-ins)");
    expect(lines[1]).toBe("Difference not available.");
  });

  it("describes signals and engagement from counts only", () => {
    expect(insightLines({ key: "journal.signals", kind: "signals", signals: [{ signal: "low_energy", days: 3 }], analyses30d: 9, uncertainty: "high", sources: [] })[0])
      .toBe("low energy (3 days)");
    expect(insightLines({ key: "journal.signals", kind: "signals", signals: [], analyses30d: 0, uncertainty: "high", sources: [] })[0]).toContain("No recurring signal");
    expect(insightLines({ key: "activities.engagement", kind: "engagement", completions7d: 2, completions30d: 5, usefulnessAvg: null, ratings30d: 0, uncertainty: "high", sources: [] }))
      .toEqual(["2 completed in 7 days, 5 in 30 days.", "No usefulness rating yet."]);
  });

  it("shows the SCHIZOPHRENIA track as Psychosis", () => {
    expect(TRACK_LABEL.SCHIZOPHRENIA).toBe("Psychosis");
  });

  it("an INCORRECT rating needs a correction; corrections are capped at 500 characters", () => {
    expect(canSubmitRating(null, "")).toBe(false);
    expect(canSubmitRating("USEFUL", "")).toBe(true);
    expect(canSubmitRating("INCORRECT", "  ")).toBe(false);
    expect(canSubmitRating("INCORRECT", "Night shifts")).toBe(true);
    expect(canSubmitRating("NOT_USEFUL", "x".repeat(501))).toBe(false);
  });
});
