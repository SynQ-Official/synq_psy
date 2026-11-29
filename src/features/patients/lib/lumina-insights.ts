import type { TKey } from "@/i18n/messages";
import type { Vars } from "@/i18n/translate";
import type { LuminaInsight, LuminaInsights } from "@/lib/api/psychologist-types";

type Translate = (key: TKey, vars?: Vars) => string;
type TrendMetric = Extract<LuminaInsight, { kind: "trend" }>["metric"];
type TrendDirection = Extract<LuminaInsight, { kind: "trend" }>["direction"];

/** Display helpers for Lumina insights (clinician portal). Pure: text comes from the caller's translator, so tests run without React. */
export const TRACK_LABEL: Record<LuminaInsights["track"], string> = {
  ADHD: "ADHD",
  BIPOLAR: "Bipolar",
  SCHIZOPHRENIA: "Psychosis",
  UNSPECIFIED: "General wellbeing",
};

const METRIC: Record<TrendMetric, { label: TKey; unit: string }> = {
  mood: { label: "patientProfile.luminaText.metrics.mood", unit: "/5" },
  energy: { label: "patientProfile.luminaText.metrics.energy", unit: "/5" },
  focus: { label: "patientProfile.luminaText.metrics.focus", unit: "/5" },
  sleepHours: { label: "patientProfile.luminaText.metrics.sleep", unit: " h" },
};

const DIRECTION: Record<TrendDirection, TKey> = {
  up: "patientProfile.luminaText.direction.up",
  down: "patientProfile.luminaText.direction.down",
  stable: "patientProfile.luminaText.direction.stable",
  insufficient: "patientProfile.luminaText.direction.insufficient",
};

export type LuminaRating = "USEFUL" | "NOT_USEFUL" | "INCORRECT";

export function insightTitle(insight: LuminaInsight, t: Translate): string {
  if (insight.kind === "trend") return t("patientProfile.luminaText.trendTitle", { metric: t(METRIC[insight.metric].label) });
  if (insight.kind === "signals") return t("patientProfile.luminaText.signalsTitle");
  return t("patientProfile.luminaText.engagementTitle");
}

/** The verifiable figures behind an insight: what was measured, over which window, on how many observations. */
export function insightLines(insight: LuminaInsight, t: Translate, bcp47: string): string[] {
  const num = new Intl.NumberFormat(bcp47);
  const signed = new Intl.NumberFormat(bcp47, { signDisplay: "exceptZero" });
  const checkIns = (count: number) => t("patientProfile.luminaText.checkIns", { count });
  const journalEntries = (count: number) => t("patientProfile.luminaText.journalEntries", { count });

  if (insight.kind === "trend") {
    const m = METRIC[insight.metric];
    const fmt = (v: number | null) => (v === null ? "-" : `${num.format(v)}${m.unit}`);
    return [
      t("patientProfile.luminaText.trendLine", {
        mean7d: fmt(insight.mean7d),
        checkIns7d: checkIns(insight.observations7d),
        direction: t(DIRECTION[insight.direction]),
        mean30d: fmt(insight.mean30d),
        checkIns30d: checkIns(insight.observations30d),
      }),
      insight.delta === null
        ? t("patientProfile.luminaText.noDifference")
        : t(m.unit === "/5" ? "patientProfile.luminaText.differencePoints" : "patientProfile.luminaText.differenceHours", { delta: signed.format(insight.delta) }),
    ];
  }
  if (insight.kind === "signals") {
    const entries = journalEntries(insight.analyses30d);
    if (!insight.signals.length) return [t("patientProfile.luminaText.noSignal", { entries })];
    return [
      insight.signals
        .map((s) => t("patientProfile.luminaText.signalItem", { signal: s.signal.replace(/_/g, " "), days: t("patientProfile.luminaText.signalDays", { count: s.days }) }))
        .join(", "),
      t("patientProfile.luminaText.signalsSource", { entries }),
    ];
  }
  return [
    t("patientProfile.luminaText.completions", { completions7d: insight.completions7d, completions30d: insight.completions30d }),
    insight.usefulnessAvg === null
      ? t("patientProfile.luminaText.noUsefulness")
      : t("patientProfile.luminaText.usefulness", { avg: num.format(insight.usefulnessAvg), ratings: t("patientProfile.luminaText.ratings", { count: insight.ratings30d }) }),
  ];
}

export function canSubmitRating(rating: LuminaRating | null, correction: string): boolean {
  if (!rating) return false;
  return correction.trim().length <= 500 && (rating !== "INCORRECT" || correction.trim().length > 0);
}
