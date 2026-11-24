import type { LuminaInsight, LuminaInsights } from "@/lib/api/psychologist-types";

/** Display helpers for Lumina insights (English only, clinician portal). Pure, so they are tested without React. */
export const TRACK_LABEL: Record<LuminaInsights["track"], string> = {
  ADHD: "ADHD",
  BIPOLAR: "Bipolar",
  SCHIZOPHRENIA: "Psychosis",
  UNSPECIFIED: "General wellbeing",
};

const METRIC: Record<string, { label: string; unit: string }> = {
  mood: { label: "Mood", unit: "/5" },
  energy: { label: "Energy", unit: "/5" },
  focus: { label: "Focus", unit: "/5" },
  sleepHours: { label: "Sleep", unit: " h" },
};

export const UNCERTAINTY_LABEL = { low: "Low uncertainty", moderate: "Moderate uncertainty", high: "High uncertainty" } as const;

export const RATING_LABEL = { USEFUL: "Useful", NOT_USEFUL: "Not useful", INCORRECT: "Incorrect" } as const;

const fmt = (v: number | null, unit: string) => (v === null ? "-" : `${v}${unit}`);

export function insightTitle(insight: LuminaInsight): string {
  if (insight.kind === "trend") return `${METRIC[insight.metric]?.label ?? insight.metric} trend`;
  if (insight.kind === "signals") return "Recurring journal signals";
  return "Lumina activity engagement";
}

/** The verifiable figures behind an insight: what was measured, over which window, on how many observations. */
export function insightLines(insight: LuminaInsight): string[] {
  if (insight.kind === "trend") {
    const m = METRIC[insight.metric] ?? { label: insight.metric, unit: "" };
    const direction = { up: "higher than", down: "lower than", stable: "close to", insufficient: "not comparable with" }[insight.direction];
    return [
      `7-day average ${fmt(insight.mean7d, m.unit)} (${insight.observations7d} check-ins), ${direction} the 30-day average ${fmt(insight.mean30d, m.unit)} (${insight.observations30d} check-ins).`,
      insight.delta === null ? "Difference not available." : `Difference: ${insight.delta > 0 ? "+" : ""}${insight.delta}${m.unit === "/5" ? " points" : " h"}.`,
    ];
  }
  if (insight.kind === "signals") {
    if (!insight.signals.length) return [`No recurring signal in ${insight.analyses30d} analysed entries (30 days).`];
    return [
      insight.signals.map((s) => `${s.signal.replace(/_/g, " ")} (${s.days} day${s.days === 1 ? "" : "s"})`).join(", "),
      `From ${insight.analyses30d} analysed journal entries written by the patient (30 days).`,
    ];
  }
  return [
    `${insight.completions7d} completed in 7 days, ${insight.completions30d} in 30 days.`,
    insight.usefulnessAvg === null ? "No usefulness rating yet." : `Patient-rated usefulness ${insight.usefulnessAvg}/5 (${insight.ratings30d} ratings).`,
  ];
}

export function canSubmitRating(rating: keyof typeof RATING_LABEL | null, correction: string): boolean {
  if (!rating) return false;
  return correction.trim().length <= 500 && (rating !== "INCORRECT" || correction.trim().length > 0);
}
