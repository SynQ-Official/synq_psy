"use client";

import { LOCALE_META } from "@/i18n/config";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { format, formatDistanceStrict, formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarPlus, Check, CheckCircle2, ChevronDown, ChevronRight, Clock3, Inbox, PhoneCall, RotateCcw, Search, ShieldCheck, XCircle } from "lucide-react";
import type { AlertResolution, AlertStatus, ClinicalAlert, PaginatedResponse, RiskLevel } from "@/lib/api/psychologist";
import { acknowledgeAlertAction, proposeSessionAction, resolveAlertAction } from "@/features/dashboard/actions/clinical";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { KpiCell, KpiGrid, Panel, RatioBar, Segmented } from "@/components/layout/Kpi";
import { ChartTooltipShell } from "@/features/dashboard/components/overview/cards";
import { RiskBadge } from "@/features/risks/components/RiskBadge";
import { ALERT_STATUS_META, RISK_META, RISK_ORDER, isUrgent } from "@/features/risks/lib/risk";
import { bucketByDay, bucketSeriesByDay, windowDelta } from "@/features/dashboard/lib/metrics";
import { useNow } from "@/hooks/use-now";
import { useI18n } from "@/i18n/I18nProvider";
import { DATE_LOCALES } from "@/i18n/format";
import { alertTypeLabel, contextKeyLabel, contextValueLabel, serverText } from "@/i18n/server-text";
import type { TKey } from "@/i18n/messages";
import { cn } from "@/lib/utils";
import { errorMessage, unwrapped } from "@/lib/api/action-result";
import { ResponsiveChart } from "@/components/ui/responsive-chart";

type StatusFilter = "ALL" | Extract<AlertStatus, "OPEN" | "ACKNOWLEDGED" | "ESCALATED" | "RESOLVED">;
type DurationUnit = "min" | "h" | "d";

/** An open alert, or one a clinician could not resolve (ESCALATED), can be taken. */
export const canAcknowledge = (status: AlertStatus) => status === "OPEN" || status === "ESCALATED";

const RESOLUTIONS: Array<{ value: Exclude<AlertResolution, "UNRESOLVED">; icon: typeof Check }> = [
  { value: "GROUNDING_COMPLETED", icon: CheckCircle2 },
  { value: "CONTACT_MADE", icon: PhoneCall },
  { value: "FALSE_ALERT", icon: XCircle },
];

const RESOLUTION_KEYS: Record<AlertResolution, TKey> = {
  GROUNDING_COMPLETED: "alerts.resolution.GROUNDING_COMPLETED",
  CONTACT_MADE: "alerts.resolution.CONTACT_MADE",
  FALSE_ALERT: "alerts.resolution.FALSE_ALERT",
  UNRESOLVED: "alerts.resolution.UNRESOLVED",
};
const STATUS_KEYS: Record<AlertStatus | "ALL", TKey> = {
  ALL: "alerts.status.ALL",
  OPEN: "alerts.status.OPEN",
  ACKNOWLEDGED: "alerts.status.ACKNOWLEDGED",
  ESCALATED: "alerts.status.ESCALATED",
  RESOLVED: "alerts.status.RESOLVED",
  DISMISSED: "alerts.status.DISMISSED",
};
const SEVERITY_KEYS: Record<RiskLevel, TKey> = {
  CRITICAL: "common.risk.CRITICAL",
  HIGH: "common.risk.HIGH",
  MODERATE: "common.risk.MODERATE",
  LOW: "common.risk.LOW",
};
const UNIT_KEYS: Record<DurationUnit, TKey> = { min: "alerts.units.min", h: "alerts.units.h", d: "alerts.units.d" };

const isClosed = (status: AlertStatus) => status === "RESOLVED" || status === "DISMISSED";
const humanize = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();

function median(values: number[]) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function formatDuration(ms: number): { value: number; unit: DurationUnit } {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return { value: minutes, unit: "min" };
  const hours = ms / 3_600_000;
  if (hours < 48) return { value: Number(hours.toFixed(1)), unit: "h" };
  return { value: Math.round(hours / 24), unit: "d" };
}

export function AlertsCenter({ initialData, initialStatus = "ALL", initialAlertId }: { initialData: PaginatedResponse<ClinicalAlert>; initialStatus?: StatusFilter; initialAlertId?: string }) {
  const router = useRouter();
  const now = useNow();
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const [alerts, setAlerts] = useState(initialData.data);
  const [synced, setSynced] = useState(initialData);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialStatus);
  const [severityFilter, setSeverityFilter] = useState<"ALL" | RiskLevel>("ALL");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(initialAlertId ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const seenAlerts = useRef(new Set(initialData.data.map((alert) => alert.id)));

  // Server refreshes deliver a new `initialData`; adopt it instead of keeping stale local state.
  if (synced !== initialData) {
    setSynced(initialData);
    setAlerts(initialData.data);
  }

  // Alerts are fetched server-side only: refresh the server data on an interval and toast new high-severity alerts.
  useEffect(() => {
    const timer = window.setInterval(() => router.refresh(), 30000);
    return () => window.clearInterval(timer);
  }, [router]);

  useEffect(() => {
    const fresh = initialData.data.filter((alert) => !seenAlerts.current.has(alert.id));
    fresh.forEach((alert) => {
      seenAlerts.current.add(alert.id);
      if (alert.severity === "HIGH" || alert.severity === "CRITICAL") toast.warning(t("alerts.toast.newSevere", { severity: t(SEVERITY_KEYS[alert.severity]), title: serverText(alert.title, locale) }));
    });
  }, [initialData, t, locale]);

  // Pages are server-fetched: the page lives in the URL, keeping the status and open alert.
  const goToPage = (page: number) => {
    const params = new URLSearchParams();
    if (statusFilter !== "ALL") params.set("status", statusFilter);
    if (selectedId) params.set("alert", selectedId);
    params.set("page", String(page));
    router.push(`/dashboard/alerts?${params.toString()}`);
  };

  const updateAlert = useCallback(
    (id: string, update: Partial<ClinicalAlert>) => setAlerts((current) => current.map((item) => (item.id === id ? { ...item, ...update } : item))),
    [],
  );

  const run = async (alert: ClinicalAlert, task: () => Promise<void>, failure: string) => {
    setBusy(alert.id);
    try {
      await task();
    } catch (error) {
      toast.error(errorMessage(error, failure));
    } finally {
      setBusy(null);
    }
  };

  const acknowledge = (alert: ClinicalAlert) =>
    run(alert, async () => {
      updateAlert(alert.id, await unwrapped(acknowledgeAlertAction)(alert.id));
      toast.success(t("alerts.toast.acknowledged"));
    }, t("alerts.toast.acknowledgeFailed"));

  const resolve = (alert: ClinicalAlert, resolution: AlertResolution) =>
    run(alert, async () => {
      updateAlert(alert.id, await unwrapped(resolveAlertAction)(alert.id, resolution));
      toast.success(t(resolution === "UNRESOLVED" ? "alerts.toast.escalated" : "alerts.toast.resolved"));
    }, t("alerts.toast.updateFailed"));

  const propose = (alert: ClinicalAlert) =>
    run(alert, async () => {
      await unwrapped(proposeSessionAction)(alert.id);
      toast.success(t("alerts.toast.proposed"));
    }, t("alerts.toast.proposeFailed"));

  const stats = useMemo(() => {
    const count = (predicate: (alert: ClinicalAlert) => boolean) => alerts.filter(predicate).length;
    const active = alerts.filter((alert) => !isClosed(alert.status));
    const ackTimes = alerts.filter((alert) => alert.acknowledgedAt).map((alert) => +new Date(alert.acknowledgedAt!) - +new Date(alert.triggeredAt));
    const resolved = alerts.filter((alert) => alert.resolvedAt);
    return {
      open: count((alert) => alert.status === "OPEN"),
      activeUrgent: active.filter((alert) => isUrgent(alert.severity)).length,
      newDelta: windowDelta(alerts, (alert) => alert.triggeredAt, 7, now),
      newSpark: bucketByDay(alerts, (alert) => alert.triggeredAt, 14, now).map((row) => row.value),
      ackMedian: median(ackTimes),
      resolvedDelta: windowDelta(resolved, (alert) => alert.resolvedAt, 7, now),
      resolvedSpark: bucketByDay(resolved, (alert) => alert.resolvedAt, 14, now).map((row) => row.value),
      severityMix: RISK_ORDER.map((level) => ({ label: t(SEVERITY_KEYS[level]), value: active.filter((alert) => alert.severity === level).length, color: RISK_META[level].color })),
      byDay: bucketSeriesByDay(alerts, (alert) => alert.triggeredAt, (alert) => alert.severity, RISK_ORDER, 14, now, LOCALE_META[locale].bcp47),
      counts: {
        ALL: alerts.length,
        OPEN: count((alert) => alert.status === "OPEN"),
        ACKNOWLEDGED: count((alert) => alert.status === "ACKNOWLEDGED"),
        ESCALATED: count((alert) => alert.status === "ESCALATED"),
        RESOLVED: count((alert) => alert.status === "RESOLVED"),
      },
    };
  }, [alerts, now, t, locale]);

  const queue = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return alerts
      .filter(
        (alert) =>
          (statusFilter === "ALL" || alert.status === statusFilter) &&
          (severityFilter === "ALL" || alert.severity === severityFilter) &&
          (!needle || `${alert.title} ${alert.patientCode ?? ""} ${alert.patientName ?? ""}`.toLowerCase().includes(needle)),
      )
      .sort(
        (a, b) =>
          Number(isClosed(a.status)) - Number(isClosed(b.status)) ||
          RISK_META[a.severity].rank - RISK_META[b.severity].rank ||
          +new Date(b.triggeredAt) - +new Date(a.triggeredAt),
      );
  }, [alerts, statusFilter, severityFilter, query]);

  const selected = queue.find((alert) => alert.id === selectedId) ?? queue[0] ?? null;
  const ack = stats.ackMedian === null ? null : formatDuration(stats.ackMedian);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-teal-700">{t("alerts.header.eyebrow")}</p>
          <h1 className="mt-1 text-[1.625rem] font-semibold leading-tight tracking-tight text-slate-900">{t("alerts.header.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("alerts.header.description")}</p>
        </div>
        <span className="inline-flex h-8 items-center gap-2 self-start rounded-lg border border-slate-200/80 bg-white px-3 text-xs font-medium text-slate-600 shadow-sm lg:self-auto">
          <span className="relative flex h-2 w-2" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
          </span>
          {t("alerts.header.live", { seconds: 30 })}
        </span>
      </div>

      <KpiGrid>
        <KpiCell
          label={t("alerts.kpi.open")}
          value={stats.open}
          tone={stats.activeUrgent > 0 ? "danger" : undefined}
          delta={{ pct: stats.newDelta.pct, goodWhen: "down", caption: t("alerts.kpi.newThisWeek", { count: stats.newDelta.current }) }}
          spark={stats.newSpark}
          sparkColor="#f97316"
        />
        <KpiCell label={t("alerts.kpi.urgent")} value={stats.activeUrgent} tone={stats.activeUrgent > 0 ? "danger" : undefined} hint={t("alerts.kpi.urgentHint")} />
        <KpiCell label={t("alerts.kpi.ackTime")} value={ack ? new Intl.NumberFormat(LOCALE_META[locale].bcp47).format(ack.value) : "—"} unit={ack ? t(UNIT_KEYS[ack.unit]) : undefined} hint={t("alerts.kpi.ackHint")} icon={<Clock3 size={15} aria-hidden />} />
        <KpiCell
          label={t("alerts.kpi.resolved")}
          value={stats.resolvedDelta.current}
          delta={{ pct: stats.resolvedDelta.pct, goodWhen: "up", caption: t("alerts.kpi.vsLastWeek") }}
          spark={stats.resolvedSpark}
          sparkColor="#10b981"
        />
      </KpiGrid>

      {/* Inbox */}
      <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 xl:flex-row xl:items-center xl:justify-between">
          <Segmented
            label={t("alerts.filters.byStatus")}
            value={statusFilter}
            onChange={setStatusFilter}
            options={(["ALL", "OPEN", "ACKNOWLEDGED", "ESCALATED", "RESOLVED"] as const).map((value) => ({
              value,
              label: t(STATUS_KEYS[value]),
              count: stats.counts[value],
            }))}
          />
          <div className="flex items-center gap-2">
            <div className="relative flex-1 xl:w-60 xl:flex-none">
              <Search size={14} aria-hidden className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("alerts.filters.search")} aria-label={t("alerts.filters.searchLabel")} className="input-ui h-8 rounded-lg ps-8 text-[13px]" />
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger className="toolbar-pill h-8 rounded-lg text-xs">
                {severityFilter === "ALL" ? t("alerts.filters.severity") : t(SEVERITY_KEYS[severityFilter])}
                <ChevronDown size={13} aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {(["ALL", ...RISK_ORDER] as const).map((value) => (
                  <DropdownMenuItem key={value} className="cursor-pointer" onSelect={() => setSeverityFilter(value)}>
                    {value !== "ALL" && <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: RISK_META[value].color }} />}
                    {value === "ALL" ? t("alerts.filters.allSeverities") : t(SEVERITY_KEYS[value])}
                    {severityFilter === value && <Check size={14} aria-hidden className="ms-auto text-teal-700" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {queue.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-16 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
              <ShieldCheck size={20} aria-hidden />
            </span>
            <p className="mt-3 font-semibold text-slate-900">{t("alerts.empty.title")}</p>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              {statusFilter === "ALL" && severityFilter === "ALL" && !query ? t("alerts.empty.calm") : t("alerts.empty.noMatch")}
            </p>
            {(statusFilter !== "ALL" || severityFilter !== "ALL" || query) && (
              <Button size="sm" variant="secondary" className="mt-4" onClick={() => { setStatusFilter("ALL"); setSeverityFilter("ALL"); setQuery(""); }}>
                {t("alerts.empty.clear")}
              </Button>
            )}
          </div>
        ) : (
          <div className="grid lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)]">
            {/* List */}
            <ul role="listbox" aria-label={t("alerts.list.label")} className="max-h-[640px] divide-y divide-slate-100 overflow-y-auto border-slate-100 lg:border-e">
              {queue.map((alert) => {
                const active = selected?.id === alert.id;
                const closed = isClosed(alert.status);
                return (
                  <li key={alert.id} role="option" aria-selected={active}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(alert.id)}
                      className={cn("relative flex w-full cursor-pointer gap-3 px-4 py-3 text-start transition-colors", active ? "bg-slate-50" : "hover:bg-slate-50/60", closed && "opacity-60")}
                    >
                      {active && <span aria-hidden className="absolute inset-y-0 start-0 w-[3px] bg-slate-900" />}
                      <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: closed ? "#cbd5e1" : RISK_META[alert.severity].color }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className={cn("truncate text-[13px]", alert.status === "OPEN" ? "font-semibold text-slate-900" : "font-medium text-slate-700")}>{serverText(alert.title, locale)}</span>
                          <time suppressHydrationWarning dateTime={alert.triggeredAt} className="shrink-0 text-[11px] text-slate-500">
                            {formatDistanceToNowStrict(new Date(alert.triggeredAt), { locale: dateLocale })}
                          </time>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <span className="truncate">{alert.patientCode ?? t("alerts.list.patientFallback")}{alert.patientName ? ` · ${alert.patientName}` : ""}</span>
                          <span aria-hidden>·</span>
                          <span className="shrink-0">{t(STATUS_KEYS[alert.status])}</span>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Detail */}
            <AnimatePresence mode="wait" initial={false}>
              {selected && (
                <motion.div
                  key={selected.id}
                  initial={{ opacity: 0, x: 6 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="flex min-w-0 flex-col border-t border-slate-100 lg:border-t-0"
                >
                  <AlertDetail
                    alert={selected}
                    pending={busy === selected.id}
                    onAcknowledge={() => acknowledge(selected)}
                    onResolve={(resolution) => resolve(selected, resolution)}
                    onPropose={() => propose(selected)}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
        {initialData.meta.totalPages > 1 && (
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <Button size="sm" variant="secondary" disabled={initialData.meta.page <= 1} onClick={() => goToPage(initialData.meta.page - 1)}>{t("alerts.pagination.previous")}</Button>
            <span>{t("alerts.pagination.label", { page: initialData.meta.page, totalPages: initialData.meta.totalPages })}</span>
            <Button size="sm" variant="secondary" disabled={initialData.meta.page >= initialData.meta.totalPages} onClick={() => goToPage(initialData.meta.page + 1)}>{t("alerts.pagination.next")}</Button>
          </div>
        )}
      </section>

      {/* Analytics */}
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel className="xl:col-span-2" title={t("alerts.volume.title")} description={t("alerts.volume.description")}>
          <div className="h-56 w-full min-w-0">
            <ResponsiveChart width="100%" height="100%" debounce={50}>
              <BarChart data={stats.byDay} margin={{ top: 4, right: 4, bottom: 0, left: -20 }} barCategoryGap="30%">
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={20} />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={36} />
                <Tooltip content={<ChartTooltipShell />} cursor={{ fill: "rgba(241,245,249,0.8)" }} />
                {[...RISK_ORDER].reverse().map((level, index) => (
                  <Bar key={level} dataKey={level} name={t(SEVERITY_KEYS[level])} stackId="s" fill={RISK_META[level].color} radius={index === RISK_ORDER.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} maxBarSize={26} />
                ))}
              </BarChart>
            </ResponsiveChart>
          </div>
        </Panel>
        <Panel title={t("alerts.activeSeverity.title")} description={t("alerts.activeSeverity.description")}>
          <RatioBar segments={stats.severityMix} />
          <p className="mt-5 flex items-start gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
            <Clock3 size={14} aria-hidden className="mt-px shrink-0" />
            {t("alerts.activeSeverity.audit")}
          </p>
        </Panel>
      </div>
    </div>
  );
}

function AlertDetail({
  alert,
  pending,
  onAcknowledge,
  onResolve,
  onPropose,
}: {
  alert: ClinicalAlert;
  pending: boolean;
  onAcknowledge: () => void;
  onResolve: (resolution: AlertResolution) => void;
  onPropose: () => void;
}) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const closed = isClosed(alert.status);
  const events = [
    { label: t("alerts.detail.events.triggered"), at: alert.triggeredAt, done: true },
    { label: t("alerts.detail.events.acknowledged"), at: alert.acknowledgedAt, done: Boolean(alert.acknowledgedAt) },
    { label: alert.resolution ? t(RESOLUTION_KEYS[alert.resolution]) : t("alerts.detail.events.resolved"), at: alert.resolvedAt, done: Boolean(alert.resolvedAt) },
  ];

  return (
    <>
      <div className="border-b border-slate-100 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <RiskBadge level={alert.severity} />
          <Badge variant={ALERT_STATUS_META[alert.status].variant}>{t(STATUS_KEYS[alert.status])}</Badge>
          {alert.escalationLevel > 0 && <Badge variant="high">{t("alerts.detail.escalation", { level: alert.escalationLevel })}</Badge>}
          <span className="text-xs text-slate-500">{alertTypeLabel(alert.type, locale) ?? humanize(alert.type)}</span>
        </div>
        <h2 className="mt-3 text-lg font-semibold tracking-tight text-slate-900">{serverText(alert.title, locale)}</h2>
        {alert.description && <p className="mt-1.5 text-sm leading-6 text-slate-600">{serverText(alert.description, locale)}</p>}

        {alert.patientCode && (
          <Link
            href={`/dashboard/patients/${alert.userId}`}
            className="group mt-4 flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3 transition-colors hover:border-slate-300 hover:bg-white"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
              {(alert.patientName ?? alert.patientCode).slice(0, 2).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-slate-900">{alert.patientName ?? t("alerts.detail.patientFallback")}</span>
              <span className="block text-xs text-slate-500">{t("alerts.detail.openRecord", { code: alert.patientCode })}</span>
            </span>
            <ChevronRight size={16} aria-hidden className="text-slate-400 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
          </Link>
        )}
      </div>

      <div className="grid flex-1 gap-6 p-5 md:grid-cols-2">
        <div>
          <h3 className="text-xs font-medium text-slate-500">{t("alerts.detail.signalContext")}</h3>
          {alert.context && Object.keys(alert.context).length > 0 ? (
            <dl className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100">
              {Object.entries(alert.context).map(([key, value]) => (
                <div key={key} className="bg-white px-3 py-2.5">
                  <dt className="truncate text-[11px] capitalize text-slate-500">{contextKeyLabel(key, locale) ?? humanize(key)}</dt>
                  <dd className="tabular mt-0.5 truncate text-sm font-semibold text-slate-900">{contextValueLabel(typeof value === "object" ? JSON.stringify(value) : String(value), locale)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="mt-2 text-sm text-slate-500">{t("alerts.detail.noContext")}</p>
          )}
          {alert.resolutionNote && (
            <div className="mt-4 rounded-xl border border-slate-200/80 bg-slate-50 p-3">
              <p className="text-xs font-medium text-slate-500">{t("alerts.detail.resolutionNote")}</p>
              <p className="mt-1 text-sm text-slate-700">{alert.resolutionNote}</p>
            </div>
          )}
        </div>
        <div>
          <h3 className="text-xs font-medium text-slate-500">{t("alerts.detail.timeline")}</h3>
          <ol className="mt-3 space-y-4">
            {events.map((event, index) => (
              <li key={index} className="relative flex gap-3">
                {index < events.length - 1 && <span aria-hidden className={cn("absolute start-[7px] top-5 h-[calc(100%+4px)] w-px", events[index + 1].done ? "bg-teal-300" : "bg-slate-200")} />}
                <span
                  aria-hidden
                  className={cn("relative mt-0.5 flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full ring-4 ring-white", event.done ? "bg-teal-600" : "border border-slate-300 bg-white")}
                >
                  {event.done && <Check size={9} className="text-white" strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className={cn("block text-[13px] font-medium", event.done ? "text-slate-900" : "text-slate-400")}>{event.label}</span>
                  <span className="block text-xs text-slate-500">
                    {event.at
                      ? `${new Intl.DateTimeFormat(LOCALE_META[locale].bcp47, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(event.at))}${index > 0 ? ` · ${t("alerts.detail.after", { duration: formatDistanceStrict(new Date(event.at), new Date(alert.triggeredAt), { locale: dateLocale }) })}` : ""}`
                      : t("alerts.detail.pending")}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {!closed ? (
        <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3">
          {canAcknowledge(alert.status) && (
            <Button size="sm" loading={pending} onClick={onAcknowledge}>
              {!pending && <Check size={14} aria-hidden />} {t("alerts.actions.acknowledge")}
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant={alert.status === "OPEN" ? "secondary" : "primary"} disabled={pending}>
                {t("alerts.actions.resolve")} <ChevronDown size={13} aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {RESOLUTIONS.map(({ value, icon: Icon }) => (
                <DropdownMenuItem key={value} className="cursor-pointer" onSelect={() => onResolve(value)}>
                  <Icon size={14} aria-hidden /> {t(RESOLUTION_KEYS[value])}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem className="cursor-pointer text-orange-700 focus:text-orange-700" onSelect={() => onResolve("UNRESOLVED")}>
                <RotateCcw size={14} aria-hidden /> {t("alerts.actions.escalate")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="sm" variant="ghost" disabled={pending} onClick={onPropose}>
            <CalendarPlus size={14} aria-hidden /> {t("alerts.actions.proposeSession")}
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2 border-t border-slate-100 bg-emerald-50/50 px-5 py-3 text-xs font-medium text-emerald-800">
          <Inbox size={14} aria-hidden /> {t("alerts.detail.closed")}
        </div>
      )}
    </>
  );
}
