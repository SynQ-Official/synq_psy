"use client";

import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Panel } from "@/components/layout/Kpi";
import { Switch } from "@/components/ui/switch";
import { setAmbienceActivationAction } from "@/features/clinical/actions";
import type { AmbienceStatus, AmbienceSummary } from "@/lib/api/psychologist";
import { errorMessage, unwrapped } from "@/lib/api/action-result";
import { useI18n } from "@/i18n/I18nProvider";
import { DATE_LOCALES } from "@/i18n/format";

type I18nTranslate = ReturnType<typeof useI18n>["t"];

const CONCENTRATION_KEYS = ["patientProfile.ambience.concentration.better", "patientProfile.ambience.concentration.same", "patientProfile.ambience.concentration.worse"] as const;
const FEELING_KEYS = ["patientProfile.ambience.feeling.better", "patientProfile.ambience.feeling.same", "patientProfile.ambience.feeling.worse"] as const;

/** "12 min", "1 h 05", or a dash when there was no session. */
function lengthOf(seconds: number | null, t: I18nTranslate) {
  if (seconds === null) return "-";
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60
    ? t("patientProfile.ambience.length.minutes", { count: minutes })
    : t("patientProfile.ambience.length.hoursMinutes", { hours: Math.floor(minutes / 60), minutes: String(minutes % 60).padStart(2, "0") });
}

/**
 * Comfort sounds on a patient's record: the clinician's switch for every track (on by default for ADHD and bipolar, off by
 * default for psychosis, where the patient sees nothing until it is on) and the last 30 days. Health data for the patient's own clinician only; every change and every
 * view is recorded in the audit log by the API.
 */
export function AmbiencesPanel({ patientId, status: initial, summary, canEdit }: { patientId: string; status: AmbienceStatus | null; summary: AmbienceSummary | null; canEdit: boolean }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const [status, setStatus] = useState(initial);
  const [saving, setSaving] = useState(false);

  const change = async (active: boolean) => {
    setSaving(true);
    try {
      const result = await unwrapped(setAmbienceActivationAction)(patientId, active);
      setStatus(result.data);
      toast.success(active ? t("patientProfile.ambience.on") : t("patientProfile.ambience.off"));
    } catch (error) {
      toast.error(errorMessage(error, t("patientProfile.ambience.failed")));
    } finally {
      setSaving(false);
    }
  };

  // The question the patient was asked depends on the track: concentration for ADHD, how they feel for the others.
  const wordKeys = status?.track === "ADHD" ? CONCENTRATION_KEYS : FEELING_KEYS;

  return (
    <div className="space-y-5">
      <Panel title={t("patientProfile.ambience.title")} description={t("patientProfile.ambience.description")}>
        {!status ? (
          <p className="text-sm text-slate-500">{t("patientProfile.ambience.unavailable")}</p>
        ) : !status.available ? (
          <p className="text-sm text-slate-700">{t("patientProfile.ambience.noTrack")}</p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="ambience-activation" className="text-sm font-medium text-slate-900">{t("patientProfile.ambience.switchLabel")}</label>
              <Switch id="ambience-activation" checked={status.active} disabled={saving || !canEdit} onCheckedChange={(checked) => void change(checked)} />
            </div>
            <p className="text-[13px] leading-5 text-slate-600">
              {status.defaultActive ? t("patientProfile.ambience.defaultOn") : t("patientProfile.ambience.defaultOff")}
              {status.updatedAt && ` ${t("patientProfile.ambience.lastChanged", { date: format(new Date(status.updatedAt), "PP", { locale: dateLocale }) })}`}
            </p>
            {!canEdit && <p className="text-[13px] text-slate-500">{t("patientProfile.ambience.roleCannot")}</p>}
          </div>
        )}
      </Panel>

      <Panel
        title={t("patientProfile.ambience.periodTitle", { days: summary?.shared ? summary.days : 30 })}
        description={t("patientProfile.ambience.periodDescription")}
      >
        {!summary ? (
          <p className="text-sm text-slate-500">{t("patientProfile.ambience.unavailable")}</p>
        ) : !summary.shared ? (
          <p className="text-sm text-slate-700">{t("patientProfile.ambience.notShared")}</p>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-[12px] text-slate-500">{t("patientProfile.ambience.sessions")}</dt>
              <dd className="text-lg font-semibold text-slate-900">{summary.sessions}</dd>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-[12px] text-slate-500">{t("patientProfile.ambience.averageLength")}</dt>
              <dd className="text-lg font-semibold text-slate-900">{lengthOf(summary.averageDurationSec, t)}</dd>
            </div>
            {([summary.answers.better, summary.answers.same, summary.answers.worse] as const).map((count, index) => (
              <div key={wordKeys[index]} className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5">
                <dt className="text-[12px] text-slate-500">{t(wordKeys[index])}</dt>
                <dd className="text-lg font-semibold text-slate-900">{count}</dd>
              </div>
            ))}
          </dl>
        )}
      </Panel>

      <p className="text-xs text-slate-500">{t("patientProfile.ambience.audit")}</p>
    </div>
  );
}
