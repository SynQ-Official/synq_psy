"use client";

import { useId, useMemo, useState } from "react";
import { format } from "date-fns";
import { Area, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, EyeOff, ShieldCheck } from "lucide-react";
import { getLifeChartServer } from "@/features/patients/actions/patients";
import type { ConsentResponse, LifeChartResponse, RiskLevel } from "@/lib/api/psychologist";
import type { TKey } from "@/i18n/messages";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DashboardChartCard } from "@/components/layout/DashboardUI";
import { ChartEmpty, ChartTooltipShell } from "@/features/dashboard/components/overview/cards";
import { RISK_META } from "@/features/risks/lib/risk";
import { unwrapped } from "@/lib/api/action-result";
import { ResponsiveChart } from "@/components/ui/responsive-chart";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META } from "@/i18n/config";
import { DATE_LOCALES, SHORT_DAY } from "@/i18n/format";
import type { Locale } from "@/i18n/config";


const RISK_KEYS: Record<RiskLevel, TKey> = {
  CRITICAL: "common.risk.CRITICAL",
  HIGH: "common.risk.HIGH",
  MODERATE: "common.risk.MODERATE",
  LOW: "common.risk.LOW",
};
const SHARED_ITEM_KEYS: Record<string, TKey | undefined> = {
  diagnostics: "patientProfile.layout.sharedItems.diagnostics",
  mood: "patientProfile.layout.sharedItems.mood",
  sleep: "patientProfile.layout.sharedItems.sleep",
  medication: "patientProfile.layout.sharedItems.medication",
  exercises: "patientProfile.layout.sharedItems.exercises",
  journal: "patientProfile.layout.sharedItems.journal",
};
const JOURNAL_LEVEL_KEYS: Record<string, TKey | undefined> = {
  FULL: "patientProfile.consent.journalLevel.FULL",
  FLAGGED_EXCERPTS: "patientProfile.consent.journalLevel.FLAGGED_EXCERPTS",
};
const CATEGORY_KEYS: Record<string, TKey | undefined> = {
  diagnostics: "patientProfile.consent.categories.diagnostics",
  mood: "patientProfile.consent.categories.mood",
  sleep: "patientProfile.consent.categories.sleep",
  medication: "patientProfile.consent.categories.medication",
  exercises: "patientProfile.consent.categories.exercises",
  ambiences: "patientProfile.consent.categories.ambiences",
  journal: "patientProfile.consent.categories.journal",
};

const dayKey = (value: string) => value.slice(0, 10);
const dayLabel = (value: string, locale: Locale) => format(new Date(`${dayKey(value)}T00:00:00`), SHORT_DAY[locale], { locale: DATE_LOCALES[locale] });
const average = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

/** The patient's check-ins (1-5 scale), sleep and drift over a date range the clinician can change. */
export function LifeChartPanel({ patientId, data: initialData }: { patientId: string; data: LifeChartResponse }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const bcp47 = LOCALE_META[locale].bcp47;
  const gradientId = useId().replace(/:/g, "");
  const [data, setData] = useState(initialData);
  const [from, setFrom] = useState(dayKey(initialData.period.from));
  const [to, setTo] = useState(dayKey(initialData.period.to));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apply = async () => {
    if (!from || !to) return setError(t("patientProfile.life.needRange"));
    if (from > to) return setError(t("patientProfile.life.badRange"));
    setLoading(true);
    setError(null);
    try {
      setData(await unwrapped(getLifeChartServer)(patientId, from, to));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : t("patientProfile.life.loadFailed"));
    } finally {
      setLoading(false);
    }
  };

  const series = useMemo(
    () =>
      [...data.checkins]
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((entry) => ({ date: dayLabel(entry.date, locale), mood: entry.mood, energy: entry.energy, focus: entry.focus, sleep: entry.sleepHours })),
    [data.checkins, locale],
  );
  const driftSeries = useMemo(
    () => data.driftScores.map((item) => ({ date: dayLabel(item.computedAt, locale), score: Number(item.score.toFixed(3)) })),
    [data.driftScores, locale],
  );

  const stats = useMemo(
    () => ({
      mood: average(data.checkins.flatMap((entry) => (entry.mood === null ? [] : [entry.mood]))),
      energy: average(data.checkins.flatMap((entry) => (entry.energy === null ? [] : [entry.energy]))),
      focus: average(data.checkins.flatMap((entry) => (entry.focus === null ? [] : [entry.focus]))),
      sleep: average(data.checkins.flatMap((entry) => (entry.sleepHours === null ? [] : [entry.sleepHours]))),
      latestDrift: data.driftScores.at(-1) ?? null,
    }),
    [data],
  );

  const hasSleep = series.some((row) => row.sleep !== null);
  const periodLabel = `${format(new Date(`${dayKey(data.period.from)}T00:00:00`), SHORT_DAY[locale], { locale: dateLocale })} – ${format(new Date(`${dayKey(data.period.to)}T00:00:00`), "PP", { locale: dateLocale })}`;
  const notSharedItems = data.notShared.map((item) => {
    const key = SHARED_ITEM_KEYS[item];
    return key ? t(key) : item;
  });

  return (
    <div className="space-y-4">
      <div className="dashboard-card flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1"><label htmlFor="lifechart-from" className="text-xs font-medium text-[#64748b]">{t("patientProfile.life.from")}</label><Input id="lifechart-from" type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1" /></div>
        <div className="min-w-0 flex-1"><label htmlFor="lifechart-to" className="text-xs font-medium text-[#64748b]">{t("patientProfile.life.to")}</label><Input id="lifechart-to" type="date" value={to} onChange={(event) => setTo(event.target.value)} className="mt-1" /></div>
        <Button onClick={() => void apply()} disabled={loading}>{loading ? t("common.loading") : t("patientProfile.life.apply")}</Button>
      </div>
      {error && <p role="alert" className="rounded-xl border border-[#fecaca] bg-[#fef2f2] p-3 text-sm text-[#b91c1c]">{error}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric label={t("patientProfile.life.average.mood")} value={stats.mood === null ? "—" : `${stats.mood.toFixed(1)} / 5`} />
        <Metric label={t("patientProfile.life.average.energy")} value={stats.energy === null ? "—" : `${stats.energy.toFixed(1)} / 5`} />
        <Metric label={t("patientProfile.life.average.focus")} value={stats.focus === null ? "—" : `${stats.focus.toFixed(1)} / 5`} />
        <Metric label={t("patientProfile.life.average.sleep")} value={stats.sleep === null ? t("patientProfile.life.sleepNotShared") : `${stats.sleep.toFixed(1)} h`} />
      </div>

      <DashboardChartCard
        title={t("patientProfile.tabs.lifeChart")}
        subtitle={t("patientProfile.life.subtitle", {
          period: periodLabel,
          checkins: t("patientProfile.life.checkins", { count: data.checkins.length }),
          sessions: t("patientProfile.life.sessions", { count: data.sessions.length }),
        })}
        action={<Activity size={16} aria-hidden className="text-slate-400" />}
      >
        {series.length === 0 ? (
          <ChartEmpty title={t("patientProfile.life.emptyTitle")} hint={t("patientProfile.life.emptyHint")} />
        ) : (
          <>
            <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-slate-600">
              <LegendDot color="var(--chart-1)" label={t("patientProfile.life.legend.mood")} />
              <LegendDot color="var(--chart-3)" label={t("patientProfile.life.legend.energy")} />
              <LegendDot color="var(--chart-5)" label={t("patientProfile.life.legend.focus")} />
              {hasSleep && <LegendDot color="var(--chart-2)" label={t("patientProfile.life.legend.sleep")} dashed />}
            </ul>
            <div className="h-72 w-full min-w-0">
              <ResponsiveChart width="100%" height="100%" debounce={50}>
                <ComposedChart data={series} margin={{ top: 6, right: hasSleep ? 0 : 6, bottom: 0, left: -18 }}>
                  <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="var(--chart-1)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={20} />
                  <YAxis yAxisId="left" domain={[0, 5]} ticks={[1, 2, 3, 4, 5]} tickLine={false} axisLine={false} width={34} />
                  {hasSleep && <YAxis yAxisId="right" orientation="right" domain={[0, 12]} ticks={[0, 4, 8, 12]} tickLine={false} axisLine={false} width={34} />}
                  <ReferenceLine yAxisId="left" y={2} stroke="#fca5a5" strokeDasharray="4 4" label={{ value: t("patientProfile.life.low"), position: "insideTopLeft", fill: "#b91c1c", fontSize: 10 }} />
                  <Tooltip content={<ChartTooltipShell />} cursor={{ stroke: "var(--border-strong)", strokeDasharray: "3 3" }} />
                  <Area yAxisId="left" type="monotone" dataKey="mood" name={t("patientProfile.metrics.mood")} stroke="var(--chart-1)" strokeWidth={2.25} fill={`url(#${gradientId})`} dot={false} activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }} connectNulls />
                  <Line yAxisId="left" type="monotone" dataKey="energy" name={t("patientProfile.metrics.energy")} stroke="var(--chart-3)" strokeWidth={1.5} dot={false} connectNulls />
                  <Line yAxisId="left" type="monotone" dataKey="focus" name={t("patientProfile.metrics.focus")} stroke="var(--chart-5)" strokeWidth={1.5} dot={false} connectNulls />
                  {hasSleep && <Line yAxisId="right" type="monotone" dataKey="sleep" name={t("patientProfile.life.sleepSeries")} stroke="var(--chart-2)" strokeWidth={1.75} strokeDasharray="5 4" dot={false} connectNulls />}
                </ComposedChart>
              </ResponsiveChart>
            </div>
          </>
        )}
        {data.notShared.length > 0 && (
          <p className="mt-4 flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <EyeOff size={13} aria-hidden className="shrink-0" />
            {t("patientProfile.life.notSharedLine", { items: notSharedItems.join(", ") })}
          </p>
        )}
      </DashboardChartCard>

      <DashboardChartCard
        title={t("patientProfile.drift.title")}
        subtitle={t("patientProfile.drift.baselineOwn")}
        action={stats.latestDrift ? <Badge variant={RISK_META[stats.latestDrift.level].variant} dot>{stats.latestDrift.score.toFixed(2)} · {t(RISK_KEYS[stats.latestDrift.level])}</Badge> : undefined}
      >
        {driftSeries.length < 2 ? (
          <ChartEmpty title={t("patientProfile.drift.empty")} hint={t("patientProfile.drift.emptyHint")} />
        ) : (
          <div className="h-44 w-full min-w-0">
            <ResponsiveChart width="100%" height="100%" debounce={50}>
              <LineChart data={driftSeries} margin={{ top: 6, right: 6, bottom: 0, left: -18 }}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={20} />
                <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickLine={false} axisLine={false} width={34} />
                <Tooltip content={<ChartTooltipShell />} cursor={{ stroke: "var(--border-strong)", strokeDasharray: "3 3" }} />
                <Line type="monotone" dataKey="score" name={t("patientProfile.drift.series")} stroke="#f97316" strokeWidth={1.75} dot={{ r: 2.5 }} />
              </LineChart>
            </ResponsiveChart>
          </div>
        )}
      </DashboardChartCard>
    </div>
  );
}

export function ConsentPanel({ consent }: { consent: ConsentResponse }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  return (
    <DashboardChartCard
      title={t("patientProfile.consent.title")}
      subtitle={consent.consentedAt ? t("patientProfile.consent.recorded", { date: format(new Date(consent.consentedAt), "PP", { locale: dateLocale }) }) : t("patientProfile.consent.none")}
      action={<ShieldCheck size={16} aria-hidden className="text-slate-400" />}
    >
      <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(consent.categories).map(([key, value]) => {
          const shared = value === true || (typeof value === "string" && value in JOURNAL_LEVEL_KEYS);
          const journalKey = typeof value === "string" ? JOURNAL_LEVEL_KEYS[value] : undefined;
          const label = typeof value === "string" ? (journalKey ? t(journalKey) : t("patientProfile.consent.notShared")) : t(value ? "patientProfile.consent.shared" : "patientProfile.consent.notShared");
          const categoryKey = CATEGORY_KEYS[key];
          return (
            <div key={key} className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-[13px] text-slate-700">{categoryKey ? t(categoryKey) : key}</dt>
              <dd>
                <Badge variant={shared ? "success" : "default"}>{label}</Badge>
              </dd>
            </div>
          );
        })}
      </dl>
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-500">
        <span>
          {consent.safetyAlertsConsentAt
            ? t("patientProfile.consent.safetyAccepted", { date: format(new Date(consent.safetyAlertsConsentAt), "PP", { locale: dateLocale }) })
            : t("patientProfile.consent.safetyNotAccepted")}
        </span>
        <span>
          {consent.monitoringNoticeAckAt
            ? t("patientProfile.consent.monitoringAck", { date: format(new Date(consent.monitoringNoticeAckAt), "PP", { locale: dateLocale }) })
            : t("patientProfile.consent.monitoringNotAck")}
        </span>
      </div>
    </DashboardChartCard>
  );
}

function Metric({ label, value, badge }: { label: string; value: string; badge?: React.ReactNode }) {
  return (
    <div className="dashboard-card p-4">
      <p className="text-xs font-medium text-slate-600">{label}</p>
      <div className="mt-1.5 flex flex-wrap items-center gap-2">
        <p className="tabular text-xl font-semibold tracking-tight text-slate-900">{value}</p>
        {badge}
      </div>
    </div>
  );
}

function LegendDot({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className="h-0.5 w-3.5 rounded-full" style={dashed ? { backgroundImage: `linear-gradient(90deg, ${color} 60%, transparent 0)`, backgroundSize: "5px 2px" } : { background: color }} />
      {label}
    </li>
  );
}
