"use client";

import { LOCALE_META } from "@/i18n/config";
import { useMemo, useState } from "react";
import Link from "next/link";
import { format, formatDistanceToNowStrict } from "date-fns";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ChevronRight, Search } from "lucide-react";
import type { AssessmentListItem, AssessmentQueue, AssessmentStatus, PatientRef } from "@/lib/api/psychologist";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { KpiCell, KpiGrid, Panel, RatioBar, Segmented } from "@/components/layout/Kpi";
import { ChartEmpty, ChartTooltipShell } from "@/features/dashboard/components/overview/cards";
import { PatientAvatar } from "@/features/dashboard/components/overview/PatientAvatar";
import { bucketByDay, windowDelta } from "@/features/dashboard/lib/metrics";
import { useNow } from "@/hooks/use-now";
import { ResponsiveChart } from "@/components/ui/responsive-chart";
import { useI18n } from "@/i18n/I18nProvider";
import { DATE_LOCALES } from "@/i18n/format";
import type { TKey } from "@/i18n/messages";

type Row = AssessmentQueue["data"][number];
type Filter = "queue" | "FOLLOW_UP_REQUIRED" | "REVIEWED" | "all";

export const REVIEW_META: Record<AssessmentListItem["reviewStatus"], { labelKey: TKey; variant: BadgeVariant; color: string; rank: number }> = {
  PENDING: { labelKey: "documentation.assessments.review.PENDING", variant: "warning", color: "#f59e0b", rank: 0 },
  FOLLOW_UP_REQUIRED: { labelKey: "documentation.assessments.review.FOLLOW_UP_REQUIRED", variant: "high", color: "#f97316", rank: 1 },
  DRAFT: { labelKey: "documentation.assessments.review.DRAFT", variant: "info", color: "#0ea5e9", rank: 2 },
  REVIEWED: { labelKey: "documentation.assessments.review.REVIEWED", variant: "success", color: "#10b981", rank: 3 },
};

export const ASSESSMENT_STATUS_LABEL: Record<AssessmentStatus, TKey> = {
  ACTIVE: "documentation.assessments.status.ACTIVE",
  COMPLETED: "documentation.assessments.status.COMPLETED",
  ABANDONED: "documentation.assessments.status.ABANDONED",
  EXPIRED: "documentation.assessments.status.EXPIRED",
  BLOCKED: "documentation.assessments.status.BLOCKED",
};

const needsReview = (row: AssessmentListItem) => row.status === "COMPLETED" && (row.reviewStatus === "PENDING" || row.reviewStatus === "DRAFT");
const fullName = (patient: PatientRef) => `${patient.firstName}${patient.lastName ? ` ${patient.lastName}` : ""}`;

export function AssessmentsIndex({ queue }: { queue: AssessmentQueue }) {
  const now = useNow();
  const { t, locale } = useI18n();
  const dateFns = { locale: DATE_LOCALES[locale] };
  const [filter, setFilter] = useState<Filter>("queue");
  const [query, setQuery] = useState("");

  const rows = queue.data;
  const truncated = queue.meta.total > rows.length;

  const stats = useMemo(() => {
    const completed = rows.filter((row) => row.completedAt);
    const count = (status: AssessmentListItem["reviewStatus"]) => rows.filter((row) => row.reviewStatus === status).length;
    return {
      queue: rows.filter(needsReview).length,
      followUp: count("FOLLOW_UP_REQUIRED"),
      reviewed: count("REVIEWED"),
      completedDelta: windowDelta(completed, (row) => row.completedAt, 7, now),
      completedSpark: bucketByDay(completed, (row) => row.completedAt, 14, now).map((row) => row.value),
      inProgress: rows.filter((row) => row.status === "ACTIVE").length,
      byDay: bucketByDay(completed, (row) => row.completedAt, 30, now, LOCALE_META[locale].bcp47),
      mix: (["PENDING", "DRAFT", "FOLLOW_UP_REQUIRED", "REVIEWED"] as const).map((status) => ({ label: t(REVIEW_META[status].labelKey), value: count(status), color: REVIEW_META[status].color })),
    };
  }, [rows, now, t, locale]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows
      .filter((row) =>
        filter === "all" ? true : filter === "queue" ? needsReview(row) : row.reviewStatus === filter,
      )
      .filter((row) => !needle || `${fullName(row.patient)} ${row.patient.patientCode}`.toLowerCase().includes(needle))
      .sort((a, b) => REVIEW_META[a.reviewStatus].rank - REVIEW_META[b.reviewStatus].rank || (b.completedAt ?? b.startedAt).localeCompare(a.completedAt ?? a.startedAt));
  }, [rows, filter, query]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader eyebrow={t("documentation.assessments.eyebrow")} title={t("documentation.assessments.title")} description={t("documentation.assessments.description")} />

      {truncated && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <AlertTriangle size={14} aria-hidden /> {t("documentation.assessments.truncated", { shown: rows.length, total: queue.meta.total })}
        </p>
      )}

      <KpiGrid>
        <KpiCell label={t("documentation.assessments.kpi.awaitingReview")} value={stats.queue} tone={stats.queue > 0 ? "warning" : undefined} hint={t("documentation.assessments.kpi.awaitingReviewHint")} />
        <KpiCell label={t("documentation.assessments.kpi.followUp")} value={stats.followUp} tone={stats.followUp > 0 ? "danger" : undefined} hint={t("documentation.assessments.kpi.followUpHint")} />
        <KpiCell
          label={t("documentation.assessments.kpi.completedWeek")}
          value={stats.completedDelta.current}
          delta={{ pct: stats.completedDelta.pct, goodWhen: "up", caption: t("documentation.assessments.kpi.vsLastWeek") }}
          spark={stats.completedSpark}
        />
        <KpiCell label={t("documentation.assessments.kpi.inProgress")} value={stats.inProgress} hint={t("documentation.assessments.kpi.reviewedTotal", { count: stats.reviewed })} />
      </KpiGrid>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section className="min-w-0 rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
            <Segmented
              label={t("documentation.assessments.filter.label")}
              value={filter}
              onChange={setFilter}
              options={[
                { value: "queue", label: t("documentation.assessments.filter.queue"), count: stats.queue },
                { value: "FOLLOW_UP_REQUIRED", label: t("documentation.assessments.filter.followUp"), count: stats.followUp },
                { value: "REVIEWED", label: t("documentation.assessments.filter.reviewed"), count: stats.reviewed },
                { value: "all", label: t("documentation.assessments.filter.all"), count: rows.length },
              ]}
            />
            <div className="relative lg:w-64">
              <Search size={14} aria-hidden className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("documentation.assessments.filter.patient")} aria-label={t("documentation.assessments.filter.patient")} className="input-ui h-8 rounded-lg ps-8 text-[13px]" />
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="p-6">
              <ChartEmpty
                title={filter === "queue" && !query ? t("documentation.assessments.empty.queueTitle") : t("documentation.assessments.empty.title")}
                hint={filter === "queue" && !query ? t("documentation.assessments.empty.queueHint") : t("documentation.assessments.empty.hint")}
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="bg-slate-50/60">
                  <tr className="border-b border-slate-100 text-start text-xs text-slate-500">
                    <th scope="col" className="py-2.5 ps-5 pe-3 font-medium">{t("documentation.assessments.columns.patient")}</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">{t("documentation.assessments.columns.assessment")}</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">{t("documentation.assessments.columns.completed")}</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">{t("documentation.assessments.columns.review")}</th>
                    <th scope="col" className="w-10 pe-4"><span className="sr-only">{t("documentation.assessments.columns.open")}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visible.map((row) => (
                    <tr key={row.id} className="group relative transition-colors hover:bg-slate-50/70">
                      <td className="py-3 ps-5 pe-3">
                        <span className="flex items-center gap-3">
                          <PatientAvatar name={fullName(row.patient)} />
                          <span className="min-w-0">
                            <Link
                              href={`/dashboard/patients/${row.patient.id}?tab=assessments&assessmentId=${row.id}`}
                              className="block truncate font-medium text-slate-900 after:absolute after:inset-0 group-hover:text-teal-700"
                            >
                              {fullName(row.patient)}
                            </Link>
                            <span className="block text-xs text-slate-500">{row.patient.patientCode}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="block text-[13px] text-slate-800">{t("documentation.assessments.mira")}</span>
                        <span className="block text-xs text-slate-500">
                          {t(ASSESSMENT_STATUS_LABEL[row.status])} · {row.language.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {row.completedAt ? (
                          <time suppressHydrationWarning dateTime={row.completedAt} title={format(new Date(row.completedAt), t("documentation.dates.monthDayYearTime"), dateFns)} className="text-xs text-slate-600">
                            {formatDistanceToNowStrict(new Date(row.completedAt), { addSuffix: true, ...dateFns })}
                          </time>
                        ) : (
                          <span className="text-xs text-slate-400">{t("documentation.assessments.started", { date: format(new Date(row.startedAt), t("documentation.dates.monthDay"), dateFns) })}</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant={REVIEW_META[row.reviewStatus].variant} dot>{t(REVIEW_META[row.reviewStatus].labelKey)}</Badge>
                      </td>
                      <td className="pe-4 text-end">
                        <ChevronRight size={16} aria-hidden className="inline text-slate-300 transition-colors group-hover:text-slate-500" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="space-y-6" aria-label={t("documentation.assessments.analytics.label")}>
          <Panel title={t("documentation.assessments.analytics.reviewStatus")} description={t("documentation.assessments.analytics.loaded", { count: rows.length })}>
            <RatioBar segments={stats.mix} />
          </Panel>
          <Panel title={t("documentation.assessments.analytics.completions")} description={t("documentation.assessments.analytics.completionsHint")}>
            {stats.byDay.every((row) => row.value === 0) ? (
              <ChartEmpty title={t("documentation.assessments.analytics.noCompletionsTitle")} hint={t("documentation.assessments.analytics.noCompletionsHint")} />
            ) : (
              <div className="h-40 w-full min-w-0">
                <ResponsiveChart width="100%" height="100%" debounce={50}>
                  <BarChart data={stats.byDay} margin={{ top: 4, right: 0, bottom: 0, left: -24 }} barCategoryGap="18%">
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={30} />
                    <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={36} />
                    <Tooltip content={<ChartTooltipShell />} cursor={{ fill: "rgba(241,245,249,0.8)" }} />
                    <Bar dataKey="value" name={t("documentation.assessments.analytics.series")} fill="#0d9488" radius={[3, 3, 0, 0]} maxBarSize={14} />
                  </BarChart>
                </ResponsiveChart>
              </div>
            )}
          </Panel>
        </aside>
      </div>
    </div>
  );
}
