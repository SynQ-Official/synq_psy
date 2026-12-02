"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addMonths, format } from "date-fns";
import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, EyeOff, Target } from "lucide-react";
import type { MonthlyOverview as Overview, MonthlyPatientRow, Trend } from "@/lib/api/psychologist";
import { Button } from "@/components/ui/button";
import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { KpiCell, KpiGrid, Panel, RatioBar, Segmented } from "@/components/layout/Kpi";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { PatientAvatar } from "@/features/dashboard/components/overview/PatientAvatar";
import { TrafficLightBadge } from "@/features/risks/components/RiskBadge";
import { LOCALE_META } from "@/i18n/config";
import { DATE_LOCALES } from "@/i18n/format";
import { useI18n } from "@/i18n/I18nProvider";
import type { TKey } from "@/i18n/messages";
import { cn } from "@/lib/utils";

const TREND_META: Record<Trend, { label: TKey; icon: typeof ArrowUpRight; className: string; color: string }> = {
  IMPROVING: { label: "progress.monthly.trend.IMPROVING", icon: ArrowUpRight, className: "text-emerald-700", color: "#10b981" },
  STABLE: { label: "progress.monthly.trend.STABLE", icon: ArrowRight, className: "text-slate-600", color: "#94a3b8" },
  DECLINING: { label: "progress.monthly.trend.DECLINING", icon: ArrowDownRight, className: "text-red-700", color: "#ef4444" },
  NO_DATA: { label: "progress.monthly.trend.NO_DATA", icon: EyeOff, className: "text-slate-400", color: "#e2e8f0" },
};

type Filter = "all" | "attention" | "declining" | "silent";

const fixed = (value: number | null, bcp47: string, digits = 1) =>
  value === null ? "—" : new Intl.NumberFormat(bcp47, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);

function CompletionBar({ pct, days }: { pct: number; days: number }) {
  const { t } = useI18n();
  return (
    <div className="w-28">
      <div className="flex items-baseline justify-between text-xs">
        <span className="tabular font-medium text-slate-800">{pct}%</span>
        <span className="tabular text-slate-500">{t("progress.monthly.units.days", { count: days })}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={t("progress.monthly.completion.ariaLabel", { days, pct })}>
        <div className={cn("h-full rounded-full", pct >= 70 ? "bg-emerald-500" : pct >= 35 ? "bg-amber-400" : "bg-red-400")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function PatientRow({ row }: { row: MonthlyPatientRow }) {
  const { t, locale } = useI18n();
  const bcp47 = LOCALE_META[locale].bcp47;
  const trend = TREND_META[row.trend];
  const TrendIcon = trend.icon;
  const delta =
    row.moodDelta === null
      ? null
      : new Intl.NumberFormat(bcp47, { signDisplay: "exceptZero", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(row.moodDelta);
  return (
    <tr className="group transition-colors hover:bg-slate-50/70">
      <td className="py-3 ps-5 pe-3">
        <Link href={`/dashboard/patients/${row.patientId}`} className="flex items-center gap-3">
          <PatientAvatar name={row.nickname} />
          <span className="min-w-0">
            <span className="block truncate font-medium text-slate-900 group-hover:text-teal-700">{row.nickname}</span>
            <span className="block text-xs text-slate-500">
              {row.patientCode}
              {row.covered && ` · ${t("progress.monthly.row.covering")}`}
            </span>
          </span>
        </Link>
      </td>
      <td className="px-3 py-3">
        <span className="flex items-center gap-2">
          {row.trafficLight ? <TrafficLightBadge light={row.trafficLight} /> : <span className="text-xs text-slate-400">—</span>}
          {row.openAlerts > 0 && (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700" title={t("progress.monthly.row.openAlerts", { count: row.openAlerts })}>
              <AlertTriangle size={11} aria-hidden /> {row.openAlerts}
            </span>
          )}
        </span>
      </td>
      <td className="px-3 py-3"><CompletionBar pct={row.completionPct} days={row.daysCheckedIn} /></td>
      <td className="px-3 py-3">
        {row.daysCheckedIn === 0 ? (
          <span className="text-xs text-slate-400">{t("progress.monthly.row.noData")}</span>
        ) : (
          <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-medium", trend.className)}>
            <TrendIcon size={14} aria-hidden />
            <span className="tabular">{fixed(row.averages.mood, bcp47)}</span>
            <span className="text-xs font-normal">
              {delta !== null ? t("progress.monthly.row.vsLastMonth", { delta }) : t(trend.label)}
            </span>
          </span>
        )}
      </td>
      <td className="tabular hidden px-3 py-3 text-[13px] text-slate-700 lg:table-cell">{fixed(row.averages.energy, bcp47)}</td>
      <td className="tabular hidden px-3 py-3 text-[13px] text-slate-700 lg:table-cell">{fixed(row.averages.focus, bcp47)}</td>
      <td className="tabular hidden px-3 py-3 text-[13px] text-slate-700 xl:table-cell">
        {row.averages.sleepHours === null ? "—" : t("progress.monthly.units.hours", { value: fixed(row.averages.sleepHours, bcp47) })}
      </td>
      <td className="tabular hidden px-3 py-3 text-[13px] text-slate-700 xl:table-cell">
        {row.goals.achievedPct === null ? "—" : t("progress.monthly.units.percent", { value: row.goals.achievedPct })}
        {row.goals.total > 0 && <span className="ms-1 text-xs text-slate-400">{t("progress.monthly.row.goalsOf", { total: row.goals.total })}</span>}
      </td>
      <td className="py-3 ps-3 pe-5 text-end">
        <Button asChild size="sm" variant="secondary">
          <Link href={`/dashboard/patients/${row.patientId}`}>{t("progress.monthly.row.open")}</Link>
        </Button>
      </td>
    </tr>
  );
}

export function MonthlyOverview({ overview }: { overview: Overview }) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const bcp47 = LOCALE_META[locale].bcp47;
  const dateLocale = DATE_LOCALES[locale];
  const [filter, setFilter] = useState<Filter>("all");
  const { period, summary, patients } = overview;
  const current = new Date(period.year, period.month - 1, 1);
  const isCurrentMonth = format(current, "yyyy-MM") === format(new Date(), "yyyy-MM");

  const go = (date: Date) => router.push(`/dashboard/monthly?year=${date.getFullYear()}&month=${date.getMonth() + 1}`);

  const rows = patients.filter((p) =>
    filter === "attention" ? p.needsAttention : filter === "declining" ? p.trend === "DECLINING" : filter === "silent" ? p.daysCheckedIn === 0 : true,
  );

  const trendCounts = (Object.keys(TREND_META) as Trend[]).map((trend) => ({
    label: t(TREND_META[trend].label),
    value: patients.filter((p) => p.trend === trend).length,
    color: TREND_META[trend].color,
  }));

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow={t("progress.shared.eyebrow")}
        title={t("progress.monthly.title")}
        description={t("progress.monthly.description")}
        action={
          <div className="flex items-center gap-1 rounded-lg border border-slate-200/80 bg-white p-0.5 shadow-sm">
            <Button size="icon-sm" variant="ghost" aria-label={t("progress.monthly.previousMonth")} onClick={() => go(addMonths(current, -1))}><ChevronLeft size={15} aria-hidden /></Button>
            <span className="min-w-28 text-center text-[13px] font-semibold text-slate-900">{format(current, "MMMM yyyy", { locale: dateLocale })}</span>
            <Button size="icon-sm" variant="ghost" aria-label={t("progress.monthly.nextMonth")} disabled={isCurrentMonth} onClick={() => go(addMonths(current, 1))}><ChevronRight size={15} aria-hidden /></Button>
          </div>
        }
      />

      <KpiGrid>
        <KpiCell
          label={t("progress.monthly.kpi.followed")}
          value={summary.patients}
          hint={summary.notSharing ? t("progress.monthly.kpi.notSharing", { count: summary.notSharing }) : t("progress.monthly.kpi.allSharing")}
        />
        <KpiCell
          label={t("progress.monthly.kpi.averageMood")}
          value={fixed(summary.averageMood, bcp47)}
          unit="/ 5"
          hint={t("progress.monthly.kpi.withCheckins", { count: summary.withCheckins })}
        />
        <KpiCell
          label={t("progress.monthly.kpi.completion")}
          value={summary.averageCompletionPct ?? "—"}
          unit={summary.averageCompletionPct === null ? undefined : "%"}
          tone={summary.averageCompletionPct !== null && summary.averageCompletionPct < 50 ? "warning" : undefined}
          hint={isCurrentMonth ? t("progress.monthly.kpi.completionSoFar", { days: period.elapsedDays }) : t("progress.monthly.kpi.completionWhole")}
          icon={<Target size={15} aria-hidden />}
        />
        <KpiCell
          label={t("progress.monthly.kpi.attention")}
          value={summary.needingAttention}
          tone={summary.needingAttention ? "warning" : undefined}
          hint={t("progress.monthly.kpi.attentionHint", { declining: summary.declining, silent: summary.silent })}
        />
      </KpiGrid>

      <Panel title={t("progress.monthly.panel.trendTitle")} description={t("progress.monthly.panel.trendDescription")}>
        {summary.sharingMood === 0 ? (
          <ChartEmpty title={t("progress.monthly.empty.noMood")} hint={t("progress.monthly.empty.noMoodHint")} />
        ) : (
          <RatioBar segments={trendCounts} />
        )}
      </Panel>

      <Panel
        title={t("progress.monthly.panel.patients")}
        description={
          isCurrentMonth
            ? t("progress.monthly.panel.patientsSoFar", { month: format(current, "MMMM", { locale: dateLocale }) })
            : t("progress.monthly.panel.patientsDefault")
        }
        flush
        action={
          <Segmented<Filter>
            label={t("progress.monthly.panel.filterLabel")}
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: t("progress.shared.all"), count: patients.length },
              { value: "attention", label: t("progress.monthly.filter.attention"), count: summary.needingAttention },
              { value: "declining", label: t("progress.monthly.filter.declining"), count: summary.declining },
              { value: "silent", label: t("progress.monthly.filter.silent"), count: summary.silent },
            ]}
          />
        }
      >
        {rows.length === 0 ? (
          <div className="px-5 pb-5">
            <ChartEmpty
              title={patients.length === 0 ? t("progress.monthly.empty.noPatient") : t("progress.monthly.empty.noMatch")}
              hint={patients.length === 0 ? t("progress.monthly.empty.noPatientHint") : t("progress.monthly.empty.noMatchHint")}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead className="bg-slate-50/60">
                <tr className="border-y border-slate-100 text-start text-xs text-slate-500">
                  <th scope="col" className="py-2.5 ps-5 pe-3 font-medium">{t("progress.monthly.columns.patient")}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">{t("progress.monthly.columns.status")}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">{t("progress.monthly.columns.checkins")}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">{t("overview.caseload.trends.series.mood")}</th>
                  <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">{t("overview.caseload.trends.series.energy")}</th>
                  <th scope="col" className="hidden px-3 py-2.5 font-medium lg:table-cell">{t("overview.caseload.trends.series.focus")}</th>
                  <th scope="col" className="hidden px-3 py-2.5 font-medium xl:table-cell">{t("progress.monthly.columns.sleep")}</th>
                  <th scope="col" className="hidden px-3 py-2.5 font-medium xl:table-cell">{t("progress.monthly.columns.goals")}</th>
                  <th scope="col" className="py-2.5 ps-3 pe-5"><span className="sr-only">{t("progress.monthly.row.open")}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => <PatientRow key={row.patientId} row={row} />)}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {summary.notSharing > 0 && (
        <p className="text-xs text-slate-500">
          {t("progress.monthly.footer.notListed", { count: summary.notSharing })} {t("progress.monthly.footer.note")}
        </p>
      )}
    </div>
  );
}
