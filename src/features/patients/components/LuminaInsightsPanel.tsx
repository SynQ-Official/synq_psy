"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/layout/Kpi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { rateLuminaInsightAction } from "@/features/clinical/actions";
import { canSubmitRating, insightLines, insightTitle } from "@/features/patients/lib/lumina-insights";
import type { InsightRating, LuminaInsight, LuminaInsights } from "@/lib/api/psychologist-types";
import { errorMessage, unwrapped } from "@/lib/api/action-result";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META } from "@/i18n/config";

const TRACK_KEYS = {
  ADHD: "patientProfile.lumina.tracks.ADHD",
  BIPOLAR: "patientProfile.lumina.tracks.BIPOLAR",
  SCHIZOPHRENIA: "patientProfile.lumina.tracks.SCHIZOPHRENIA",
  UNSPECIFIED: "patientProfile.lumina.tracks.UNSPECIFIED",
} as const;
const UNCERTAINTY_KEYS = {
  low: "patientProfile.lumina.uncertainty.low",
  moderate: "patientProfile.lumina.uncertainty.moderate",
  high: "patientProfile.lumina.uncertainty.high",
} as const;
const RATING_KEYS = {
  USEFUL: "patientProfile.lumina.ratings.USEFUL",
  NOT_USEFUL: "patientProfile.lumina.ratings.NOT_USEFUL",
  INCORRECT: "patientProfile.lumina.ratings.INCORRECT",
} as const;

/**
 * Lumina insights (P2.09): longitudinal figures from the patient's own check-ins, journal signals and activities, each
 * verifiable (window, observation count, uncertainty) and rated by the clinician for clinical utility. AI-generated
 * information, not a clinical diagnosis; never text from the journal or Mira. Every view and rating is audited by the API.
 */
export function LuminaInsightsPanel({ patientId, insights }: { patientId: string; insights: LuminaInsights | null }) {
  const { t } = useI18n();
  if (!insights) {
    return (
      <Panel title={t("patientProfile.tabs.lumina")} description={t("patientProfile.lumina.description")}>
        <p className="text-sm text-slate-600">{t("patientProfile.lumina.unavailable")}</p>
      </Panel>
    );
  }
  const hidden = [
    !insights.sharing.sleep && t("patientProfile.lumina.hiddenItems.sleep"),
    !insights.sharing.journal && t("patientProfile.lumina.hiddenItems.journal"),
    !insights.sharing.activities && t("patientProfile.lumina.hiddenItems.activities"),
  ].filter((item): item is string => Boolean(item));

  return (
    <div className="space-y-5">
      <Panel
        title={t("patientProfile.tabs.lumina")}
        description={t("patientProfile.lumina.trackDescription", { track: t(TRACK_KEYS[insights.track]), version: insights.ruleSetVersion })}
      >
        <p role="note" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] font-medium text-amber-900">{insights.label}</p>
        {insights.safetySignal && <p className="mt-3 text-[13px] text-slate-700">{t("patientProfile.lumina.safetySignal")}</p>}
        {insights.sufficiency !== "ok" && <p className="mt-3 text-[13px] text-slate-600">{t("patientProfile.lumina.limited")}</p>}
        {hidden.length > 0 && <p className="mt-3 text-[13px] text-slate-500">{t("patientProfile.lumina.hidden", { items: hidden.join(", ") })}</p>}
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        {insights.insights.map((insight) => (
          <InsightCard key={insight.key} patientId={patientId} insight={insight} previous={insights.myRatings[insight.key]?.rating ?? null} />
        ))}
      </div>
    </div>
  );
}

function InsightCard({ patientId, insight, previous }: { patientId: string; insight: LuminaInsight; previous: InsightRating | null }) {
  const { t, locale } = useI18n();
  const bcp47 = LOCALE_META[locale].bcp47;
  const [rating, setRating] = useState<InsightRating | null>(null);
  const [correction, setCorrection] = useState("");
  const [saved, setSaved] = useState<InsightRating | null>(previous);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!rating || !canSubmitRating(rating, correction)) return;
    setSaving(true);
    try {
      await unwrapped(rateLuminaInsightAction)(patientId, insight.key, rating, correction.trim() || undefined);
      setSaved(rating);
      setRating(null);
      setCorrection("");
      toast.success(t("patientProfile.lumina.saved"));
    } catch (error) {
      toast.error(errorMessage(error, t("patientProfile.lumina.saveFailed")));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4" aria-label={insightTitle(insight, t)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">{insightTitle(insight, t)}</h3>
        <Badge variant="info">{t(UNCERTAINTY_KEYS[insight.uncertainty])}</Badge>
      </div>
      <ul className="mt-2 space-y-1 text-[13px] leading-5 text-slate-700">
        {insightLines(insight, t, bcp47).map((line) => <li key={line}>{line}</li>)}
      </ul>
      <p className="mt-2 text-xs text-slate-500">{t("patientProfile.lumina.source", { modules: insight.sources.map((s) => s.module).join(", "), provenance: insight.sources[0]?.provenance ?? "PATIENT" })}</p>

      <fieldset className="mt-3 border-t border-slate-100 pt-3">
        <legend className="text-xs font-medium text-slate-700">
          {saved ? t("patientProfile.lumina.utilityLast", { rating: t(RATING_KEYS[saved]) }) : t("patientProfile.lumina.utility")}
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(RATING_KEYS) as InsightRating[]).map((value) => (
            <Button key={value} type="button" size="sm" variant={rating === value ? "primary" : "outline"} aria-pressed={rating === value} onClick={() => setRating(value)}>
              {t(RATING_KEYS[value])}
            </Button>
          ))}
        </div>
        {rating && (
          <div className="mt-2 space-y-2">
            <label className="block text-xs text-slate-600" htmlFor={`correction-${insight.key}`}>
              {rating === "INCORRECT" ? t("patientProfile.lumina.incorrectLabel") : t("patientProfile.lumina.commentLabel")}
            </label>
            <textarea
              id={`correction-${insight.key}`}
              value={correction}
              maxLength={500}
              onChange={(e) => setCorrection(e.target.value)}
              className="w-full rounded-md border border-slate-200 p-2 text-sm"
              rows={2}
            />
            <Button type="button" size="sm" disabled={saving || !canSubmitRating(rating, correction)} onClick={() => void submit()}>{t("patientProfile.lumina.save")}</Button>
          </div>
        )}
      </fieldset>
    </section>
  );
}
