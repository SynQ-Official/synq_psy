"use client";

import { useMemo } from "react";
import Link from "next/link";
import { UserPlus, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { KpiCell, KpiGrid, Panel, PanelLink, RatioBar } from "@/components/layout/Kpi";
import { AnalyticsLineChart } from "@/components/layout/DashboardUI";
import { ListEmpty } from "@/features/dashboard/components/overview/cards";
import { daysSince, formatMinutes, formatPercent, relativeChange, trendLabel } from "@/features/dashboard/lib/overview-format";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META } from "@/i18n/config";
import type { AnalyticsSummary, TrackKey } from "@/lib/api/analytics-types";

type Caseload = AnalyticsSummary["caseload"];

const TRACK_ORDER: TrackKey[] = ["ADHD", "BIPOLAR", "SCHIZOPHRENIA", "ORIENTATION_PENDING"];
const TRACK_COLORS: Record<TrackKey, string> = {
  ADHD: "var(--chart-1)",
  BIPOLAR: "var(--chart-2)",
  SCHIZOPHRENIA: "var(--chart-3)",
  ORIENTATION_PENDING: "var(--chart-4)",
};
const TRACK_LABEL_KEYS = {
  ADHD: "overview.caseload.tracks.labels.ADHD",
  BIPOLAR: "overview.caseload.tracks.labels.BIPOLAR",
  SCHIZOPHRENIA: "overview.caseload.tracks.labels.SCHIZOPHRENIA",
  ORIENTATION_PENDING: "overview.caseload.tracks.labels.ORIENTATION_PENDING",
} as const satisfies Record<TrackKey, `overview.caseload.tracks.labels.${TrackKey}`>;

export function CaseloadSection({ caseload, generatedAt }: { caseload: Caseload; generatedAt: string }) {
  const { t, locale } = useI18n();
  const bcp47 = LOCALE_META[locale].bcp47;
  const { weeklyEngagement, silent, alertResponse, tracks, trends } = caseload;
  const trackTotal = TRACK_ORDER.reduce((sum, key) => sum + tracks[key], 0);

  const engagedOf = t("overview.caseload.engagedOf", { engaged: weeklyEngagement.engaged, eligible: weeklyEngagement.eligible });
  const engagementChange = relativeChange(weeklyEngagement.rate, weeklyEngagement.previousRate);

  const trendRows = useMemo(
    () =>
      trends.days.map((day) => ({
        date: trendLabel(day.date, bcp47),
        ...(day.mood !== null ? { mood: day.mood } : {}),
        ...(day.energy !== null ? { energy: day.energy } : {}),
        ...(day.focus !== null ? { focus: day.focus } : {}),
      })),
    [trends.days, bcp47],
  );
  const sleepValues = trends.days.flatMap((day) => (day.sleepHours === null ? [] : [day.sleepHours]));
  const sleepAverage = sleepValues.length > 0 ? sleepValues.reduce((sum, value) => sum + value, 0) / sleepValues.length : null;

  const number = new Intl.NumberFormat(bcp47, { maximumFractionDigits: 1 });
  const trendSeries = (["mood", "energy", "focus"] as const).map((key, index) => {
    const values = trends.contributors > 0 ? trends.days.flatMap((day) => day[key] ?? []) : [];
    return {
      key,
      name: t(`overview.caseload.trends.series.${key}`),
      color: `var(--chart-${index + 1})`,
      average: values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null,
    };
  });

  const silentDays = t("overview.caseload.silentPanel.description", { days: silent.thresholdDays });

  return (
    <div className="space-y-6">
      {caseload.activePatients === 0 && (
        <div className="flex flex-col gap-4 rounded-2xl border border-teal-200 bg-teal-50/50 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">{t("overview.caseload.noPatientsTitle")}</p>
            <p className="mt-0.5 max-w-2xl text-xs text-slate-600">{t("overview.caseload.noPatientsHint")}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button size="sm" asChild>
              <Link href="/dashboard/patients/new">
                <UserPlus size={14} aria-hidden /> {t("overview.caseload.addPatient")}
              </Link>
            </Button>
            <Button variant="secondary" size="sm" asChild>
              <Link href="/dashboard/requests">
                <Inbox size={14} aria-hidden /> {t("overview.caseload.requests")}
              </Link>
            </Button>
          </div>
        </div>
      )}

      <KpiGrid>
        <KpiCell
          label={t("overview.caseload.engagement")}
          value={formatPercent(weeklyEngagement.rate, bcp47)}
          delta={engagementChange === null ? undefined : { pct: engagementChange, goodWhen: "up", caption: engagedOf }}
          hint={engagementChange === null ? (weeklyEngagement.rate === null ? t("overview.caseload.noEligible") : engagedOf) : undefined}
        />
        <KpiCell
          label={t("overview.caseload.silent")}
          value={silent.count}
          tone={silent.count > 0 ? "warning" : undefined}
          hint={t("overview.caseload.silentHint", { days: silent.thresholdDays })}
          href="/dashboard/patients?view=triage"
        />
        <KpiCell
          label={t("overview.caseload.alertResponse")}
          value={formatMinutes(alertResponse.medianMinutes, t)}
          hint={
            alertResponse.sample > 0
              ? t("overview.caseload.alertResponseHint", { count: alertResponse.sample, days: alertResponse.windowDays })
              : t("overview.caseload.alertResponseEmpty", { days: alertResponse.windowDays })
          }
        />
        <KpiCell
          label={t("overview.caseload.active")}
          value={caseload.activePatients}
          hint={t("overview.caseload.activeHint", { count: caseload.activeFamilies })}
          href="/dashboard/patients"
        />
      </KpiGrid>

      <Panel title={t("overview.caseload.trends.title")} description={t("overview.caseload.trends.description", { days: trends.windowDays })}>
        <dl className="mb-5 grid gap-3 sm:grid-cols-3">
          {trendSeries.map((item) => (
            <div key={item.key} className="rounded-xl p-4" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${item.color} 14%, white), white 75%)` }}>
              <dt className="flex items-center gap-2 text-[13px] font-medium text-slate-600">
                <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: item.color }} />
                {item.name}
              </dt>
              <dd>
                <span className="tabular mt-1 block text-2xl font-semibold tracking-tight text-slate-900">
                  {item.average === null ? "—" : number.format(item.average)}
                  {item.average !== null && <span className="ms-1 text-sm font-medium text-slate-500">/ 10</span>}
                </span>
                <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <span className="block h-full rounded-full" style={{ width: `${(item.average ?? 0) * 10}%`, background: item.color }} />
                </span>
              </dd>
            </div>
          ))}
        </dl>
        {/* Time runs left to right in every language: the chart stays LTR even under RTL. */}
        <div dir="ltr">
          <AnalyticsLineChart
            data={trends.contributors > 0 ? trendRows : []}
            xKey="date"
            yDomain={[0, 10]}
            height={300}
            emptyTitle={t("overview.caseload.trends.emptyTitle")}
            emptyHint={t("overview.caseload.trends.emptyHint")}
            series={trendSeries}
          />
        </div>
        <div className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
          <p className="font-medium text-slate-600">{t("overview.caseload.trends.framing")}</p>
          <p>{t("overview.caseload.trends.basis", { count: trends.contributors })}</p>
          {sleepAverage !== null && <p>{t("overview.caseload.trends.sleep", { hours: number.format(sleepAverage) })}</p>}
        </div>
      </Panel>

      <div className="grid items-start gap-6 lg:grid-cols-2">
          <Panel title={t("overview.caseload.tracks.title")} description={t("overview.caseload.tracks.description")}>
            {trackTotal === 0 ? (
              <ListEmpty title={t("overview.caseload.tracks.empty")} hint={t("overview.caseload.tracks.emptyHint")} />
            ) : (
              <RatioBar
                segments={TRACK_ORDER.map((key) => ({ label: t(TRACK_LABEL_KEYS[key]), value: tracks[key], color: TRACK_COLORS[key] }))}
              />
            )}
          </Panel>

          <Panel
            title={t("overview.caseload.silentPanel.title")}
            description={silentDays}
            action={<PanelLink href="/dashboard/patients?view=triage">{t("overview.caseload.silent")}</PanelLink>}
            flush
          >
            {silent.patients.length === 0 ? (
              <div className="px-5 pb-5">
                <ListEmpty title={t("overview.caseload.silentPanel.empty")} hint={t("overview.caseload.silentPanel.emptyHint", { days: silent.thresholdDays })} />
              </div>
            ) : (
              <>
                <ul className="divide-y divide-slate-100 border-t border-slate-100">
                  {silent.patients.map((patient) => {
                    const days = daysSince(patient.lastCheckInAt, generatedAt);
                    return (
                      <li key={patient.id}>
                        <Link href={`/dashboard/patients/${patient.id}`} className="group flex items-center justify-between gap-3 px-5 py-2.5 transition-colors hover:bg-slate-50/70">
                          <span className="min-w-0 truncate text-[13px] font-medium text-slate-900 group-hover:text-teal-700">
                            {patient.patientCode} · {patient.firstName}
                          </span>
                          <span className="shrink-0 text-xs text-slate-500">
                            {days === null ? t("overview.caseload.silentPanel.never") : t("overview.caseload.silentPanel.lastCheckIn", { days })}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
                {silent.count > silent.patients.length && (
                  <p className="px-5 pb-4 pt-2 text-xs text-slate-500">
                    {t("overview.caseload.silentPanel.showing", { shown: silent.patients.length, count: silent.count })}
                  </p>
                )}
              </>
            )}
          </Panel>
      </div>
    </div>
  );
}
