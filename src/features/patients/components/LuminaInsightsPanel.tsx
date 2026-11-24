"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Panel } from "@/components/layout/Kpi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { rateLuminaInsightAction } from "@/features/clinical/actions";
import { canSubmitRating, insightLines, insightTitle, RATING_LABEL, TRACK_LABEL, UNCERTAINTY_LABEL } from "@/features/patients/lib/lumina-insights";
import type { InsightRating, LuminaInsight, LuminaInsights } from "@/lib/api/psychologist-types";
import { errorMessage, unwrapped } from "@/lib/api/action-result";

/**
 * Lumina insights (P2.09): longitudinal figures from the patient's own check-ins, journal signals and activities, each
 * verifiable (window, observation count, uncertainty) and rated by the clinician for clinical utility. AI-generated
 * information, not a clinical diagnosis; never text from the journal or Mira. Every view and rating is audited by the API.
 */
export function LuminaInsightsPanel({ patientId, insights }: { patientId: string; insights: LuminaInsights | null }) {
  if (!insights) {
    return (
      <Panel title="Lumina insights" description="Longitudinal patterns between appointments.">
        <p className="text-sm text-slate-600">
          Not available: the patient has not shared check-in data with you, or their sharing confirmation has lapsed.
        </p>
      </Panel>
    );
  }
  const hidden = [!insights.sharing.sleep && "sleep", !insights.sharing.journal && "journal signals", !insights.sharing.activities && "activities"].filter(Boolean);

  return (
    <div className="space-y-5">
      <Panel title="Lumina insights" description={`${TRACK_LABEL[insights.track]} track · rules ${insights.ruleSetVersion} · data from the patient only`}>
        <p role="note" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] font-medium text-amber-900">{insights.label}</p>
        {insights.safetySignal && (
          <p className="mt-3 text-[13px] text-slate-700">A safety signal is active for this patient: Lumina shows them no recommendation and points to SOS and their care team.</p>
        )}
        {insights.sufficiency !== "ok" && (
          <p className="mt-3 text-[13px] text-slate-600">Limited data in the last 30 days: read these figures with caution.</p>
        )}
        {hidden.length > 0 && <p className="mt-3 text-[13px] text-slate-500">Not shown (not shared at this level, or not permitted for your role): {hidden.join(", ")}.</p>}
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
      toast.success("Thank you, your rating was recorded");
    } catch (error) {
      toast.error(errorMessage(error, "Could not record the rating"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4" aria-label={insightTitle(insight)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">{insightTitle(insight)}</h3>
        <Badge variant="info">{UNCERTAINTY_LABEL[insight.uncertainty]}</Badge>
      </div>
      <ul className="mt-2 space-y-1 text-[13px] leading-5 text-slate-700">
        {insightLines(insight).map((line) => <li key={line}>{line}</li>)}
      </ul>
      <p className="mt-2 text-xs text-slate-500">Source: {insight.sources.map((s) => s.module).join(", ")} · provenance {insight.sources[0]?.provenance ?? "PATIENT"}</p>

      <fieldset className="mt-3 border-t border-slate-100 pt-3">
        <legend className="text-xs font-medium text-slate-700">Clinical utility{saved ? ` · your last rating: ${RATING_LABEL[saved]}` : ""}</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {(Object.keys(RATING_LABEL) as InsightRating[]).map((value) => (
            <Button key={value} type="button" size="sm" variant={rating === value ? "primary" : "outline"} aria-pressed={rating === value} onClick={() => setRating(value)}>
              {RATING_LABEL[value]}
            </Button>
          ))}
        </div>
        {rating && (
          <div className="mt-2 space-y-2">
            <label className="block text-xs text-slate-600" htmlFor={`correction-${insight.key}`}>
              {rating === "INCORRECT" ? "What is incorrect? (required)" : "Comment (optional)"}
            </label>
            <textarea
              id={`correction-${insight.key}`}
              value={correction}
              maxLength={500}
              onChange={(e) => setCorrection(e.target.value)}
              className="w-full rounded-md border border-slate-200 p-2 text-sm"
              rows={2}
            />
            <Button type="button" size="sm" disabled={saving || !canSubmitRating(rating, correction)} onClick={() => void submit()}>Save rating</Button>
          </div>
        )}
      </fieldset>
    </section>
  );
}
