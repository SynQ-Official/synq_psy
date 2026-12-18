"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Panel } from "@/components/layout/Kpi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getMonthlyReportServer } from "@/features/patients/actions/patients";
import { isAfterMonth, monthOf, monthlyFailure, shiftMonth, type MonthlyReportFailure } from "@/features/patients/lib/monthly-report";
import { unwrapped } from "@/lib/api/action-result";
import type { MonthlyCheckinReport, MonthlyMetricBlock } from "@/lib/api/psychologist-types";
import type { TKey } from "@/i18n/messages";
import { useI18n } from "@/i18n/I18nProvider";
import { DATE_LOCALES } from "@/i18n/format";

type MetricKey = keyof MonthlyCheckinReport["metrics"];
const METRICS: { key: MetricKey; label: TKey; unit: string }[] = [
  { key: "mood", label: "patientProfile.metrics.mood", unit: "/5" },
  { key: "energy", label: "patientProfile.metrics.energy", unit: "/5" },
  { key: "focus", label: "patientProfile.metrics.focus", unit: "/5" },
  { key: "sleep", label: "patientProfile.metrics.sleep", unit: "h" },
];
const TREND_KEYS: Record<string, TKey | undefined> = {
  higher: "patientProfile.monthly.trend.higher",
  "mildly higher": "patientProfile.monthly.trend.mildly higher",
  stable: "patientProfile.monthly.trend.stable",
  "mildly lower": "patientProfile.monthly.trend.mildly lower",
  lower: "patientProfile.monthly.trend.lower",
};
const FAILURE_KEYS: Record<MonthlyReportFailure, TKey> = {
  notShared: "patientProfile.monthly.notShared",
  notFound: "patientProfile.monthly.notFound",
  failed: "patientProfile.monthly.loadError",
};

type Loaded = { key: string; report: MonthlyCheckinReport } | { key: string; failure: MonthlyReportFailure };
const round = (value: number) => Math.round(value * 10) / 10;
const dayOf = (value: string) => value.slice(5);

/** The patient's monthly check-in report, read-only, one month at a time. Loaded when the tab opens. */
export function MonthlyReportPanel({ patientId }: { patientId: string }) {
  const { t, locale } = useI18n();
  const [now] = useState(() => monthOf(new Date()));
  const [cursor, setCursor] = useState(now);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Only the newest request may write: a slow response for a previous month must not overwrite the current one.
  const latest = useRef(0);
  const { year, month } = cursor;
  const key = `${patientId}:${year}-${month}`;

  useEffect(() => {
    const request = ++latest.current;
    unwrapped(getMonthlyReportServer)(patientId, year, month)
      .then((report) => {
        if (request === latest.current) setLoaded({ key, report });
      })
      .catch((error: unknown) => {
        if (request === latest.current) setLoaded({ key, failure: monthlyFailure(error) });
      });
  }, [patientId, year, month, attempt, key]);

  const move = (by: number) => {
    const target = shiftMonth(cursor, by);
    if (!isAfterMonth(target, now)) setCursor(target);
  };
  const retry = () => {
    setLoaded(null);
    setAttempt((value) => value + 1);
  };

  const current = loaded?.key === key ? loaded : null;
  const label = format(new Date(year, month - 1, 1), "LLLL yyyy", { locale: DATE_LOCALES[locale] });
  const atCurrent = !isAfterMonth(shiftMonth(cursor, 1), now);

  const nav = (
    <div className="flex items-center gap-1" role="group" aria-label={t("patientProfile.monthly.title")}>
      <Button variant="outline" size="sm" aria-label={t("patientProfile.monthly.previous")} onClick={() => move(-1)}>
        <ChevronLeft className="rtl:-scale-x-100" aria-hidden />
      </Button>
      <span className="min-w-28 text-center text-sm font-medium capitalize text-slate-900" aria-live="polite">{label}</span>
      <Button variant="outline" size="sm" aria-label={t("patientProfile.monthly.next")} onClick={() => move(1)} disabled={atCurrent}>
        <ChevronRight className="rtl:-scale-x-100" aria-hidden />
      </Button>
    </div>
  );

  let body: ReactNode;
  if (!current) {
    body = <p role="status" className="text-sm text-slate-600">{t("patientProfile.monthly.loading")}</p>;
  } else if ("failure" in current) {
    body = (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-slate-700">{t(FAILURE_KEYS[current.failure])}</p>
        {current.failure !== "notShared" && <Button size="sm" variant="outline" onClick={retry}>{t("patientProfile.monthly.retry")}</Button>}
      </div>
    );
  } else if (current.report.availability.checkins === 0) {
    body = <p className="text-sm text-slate-600">{t("patientProfile.monthly.empty")}</p>;
  } else {
    body = <ReportBody report={current.report} />;
  }

  return (
    <Panel title={t("patientProfile.monthly.title")} description={t("patientProfile.monthly.description")} action={nav}>
      {body}
    </Panel>
  );
}

function ReportBody({ report }: { report: MonthlyCheckinReport }) {
  const { t } = useI18n();
  const goals = report.goals;
  const enough = report.status === "ok";
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        {t("patientProfile.monthly.availability", { checkins: report.availability.checkins, days: report.availability.days })}
      </p>
      {!enough ? (
        <p className="text-sm text-slate-600">{t("patientProfile.monthly.insufficient")}</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {METRICS.map(({ key, label, unit }) => {
            const block = report.metrics[key];
            // Sleep comes back null (not an error) when the patient does not share it.
            const shared = block != null && (key !== "sleep" || block.mean !== null);
            return <li key={key}><MetricCard name={t(label)} block={shared ? block : null} unit={unit} /></li>;
          })}
        </ul>
      )}
      {enough && report.elevated_short_sleep && (
        <p role="note" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          {t("patientProfile.monthly.elevatedSleep", { n: report.elevated_short_sleep.length, from: dayOf(report.elevated_short_sleep.start), to: dayOf(report.elevated_short_sleep.end) })}
        </p>
      )}
      {goals.created > 0 && (
        <section aria-label={t("patientProfile.monthly.goals")} className="rounded-lg border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900">{t("patientProfile.monthly.goals")}</h3>
          <p className="mt-1 text-xs text-slate-500">{t("patientProfile.monthly.goalsCreated", { n: goals.created })}</p>
          <dl className="mt-3 grid grid-cols-3 gap-3 text-center">
            {[
              { label: t("patientProfile.monthly.completed"), value: goals.completed },
              { label: t("patientProfile.monthly.partial"), value: goals.partial },
              { label: t("patientProfile.monthly.missed"), value: goals.missed },
            ].map((item) => (
              <div key={item.label} className="rounded-md bg-slate-50 px-2 py-3">
                <dd className="tabular text-xl font-semibold text-slate-900">{item.value}</dd>
                <dt className="mt-0.5 text-xs text-slate-500">{item.label}</dt>
              </div>
            ))}
          </dl>
          {goals.completion_rate !== null && (
            <p className="mt-3 text-sm text-slate-700">{t("patientProfile.monthly.completionRate", { n: Math.round(goals.completion_rate * 100) })}</p>
          )}
        </section>
      )}
      {report.data_limitations.length > 0 && (
        <p className="text-xs leading-relaxed text-slate-500">{t("patientProfile.monthly.limitations")}: {report.data_limitations.join(" · ")}</p>
      )}
      <p className="text-xs text-slate-500">{t("patientProfile.monthly.disclaimer")}</p>
    </div>
  );
}

function MetricCard({ name, block, unit }: { name: string; block: MonthlyMetricBlock | null; unit: string }) {
  const { t } = useI18n();
  if (!block) {
    return (
      <section aria-label={name} className="h-full rounded-lg border border-slate-200 bg-white p-4">
        <h3 className="text-sm font-semibold text-slate-900">{name}</h3>
        <p className="mt-2 text-xs text-slate-500">{t("patientProfile.monthly.sleepNotShared")}</p>
      </section>
    );
  }
  const trend = TREND_KEYS[block.trend.status];
  const against = block.trend.against === "previous_week" ? t("patientProfile.monthly.againstWeek") : t("patientProfile.monthly.againstMonth");
  const mean = block.mean === null ? "—" : `${round(block.mean)}${unit}`;
  return (
    <section aria-label={name} className="h-full rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-900">{name}</h3>
          <p className="text-xs text-slate-500">{t("patientProfile.monthly.average")}</p>
        </div>
        <p className="tabular text-2xl font-semibold text-slate-900" dir="ltr">{mean}</p>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {trend && <Badge variant="info">{`${t(trend)} · ${against}`}</Badge>}
        {block.delta_vs_baseline !== null && (
          <Badge variant="info">{t("patientProfile.monthly.vsBaseline", { delta: `${block.delta_vs_baseline > 0 ? "+" : ""}${round(block.delta_vs_baseline)}` })}</Badge>
        )}
        {block.lower_days > 0 && <Badge variant="info">{t("patientProfile.monthly.lowerDays", { n: block.lower_days })}</Badge>}
        {(block.higher_days ?? 0) > 0 && <Badge variant="info">{t("patientProfile.monthly.higherDays", { n: block.higher_days ?? 0 })}</Badge>}
      </div>
      {block.sustained && (
        <p className="mt-3 text-xs leading-relaxed text-slate-700">
          {t("patientProfile.monthly.sustained", { n: block.sustained.length, from: dayOf(block.sustained.start), to: dayOf(block.sustained.end) })}
        </p>
      )}
      {block.sustained_high && (
        <p className="mt-2 text-xs leading-relaxed text-slate-700">
          {t("patientProfile.monthly.sustainedHigh", { n: block.sustained_high.length, from: dayOf(block.sustained_high.start), to: dayOf(block.sustained_high.end) })}
        </p>
      )}
    </section>
  );
}
