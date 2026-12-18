"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { ArrowRight, Check, ChevronDown, Download, FileText, History, MessageSquareText, Send } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { WeeklyReport } from "@/lib/api/psychologist";
import { acknowledgeWeeklyReportAction, addReportPrivateNoteAction, annotateWeeklyReportAction, getWeeklyReportAction, releaseWeeklyReportAction } from "@/features/reports/actions/weekly-reports";
import { exportWeeklyReportAction } from "@/features/clinical/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { KpiCell, KpiGrid, Panel, RatioBar, Segmented } from "@/components/layout/Kpi";
import { Bar, BarChart, CartesianGrid, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltipShell } from "@/features/dashboard/components/overview/cards";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { TrafficLightBadge } from "@/features/risks/components/RiskBadge";
import { TRAFFIC_META } from "@/features/risks/lib/risk";
import { cn } from "@/lib/utils";
import { errorMessage, unwrapped } from "@/lib/api/action-result";
import { ResponsiveChart } from "@/components/ui/responsive-chart";
import { useI18n } from "@/i18n/I18nProvider";
import { DATE_LOCALES } from "@/i18n/format";
import type { TKey } from "@/i18n/messages";
import type { Vars } from "@/i18n/translate";

type Translate = (key: TKey, vars?: Vars) => string;
type ReportAlert = { id?: string; title?: string; triggeredAt?: string; status?: string; resolution?: string };
type Filter = "pending" | "reviewed" | "all";

const TRAFFIC_LABEL_KEYS = {
  RED: "common.traffic.RED",
  AMBER: "common.traffic.AMBER",
  GREEN: "common.traffic.GREEN",
} as const satisfies Record<NonNullable<WeeklyReport["trafficLight"]>, TKey>;

// A report with no shared mood and sleep has no light: it sorts after every real one.
const rankOf = (report: WeeklyReport) => (report.trafficLight ? TRAFFIC_META[report.trafficLight].rank : Object.keys(TRAFFIC_META).length);

const buildNoteSchema = (t: Translate) => z.object({ content: z.string().trim().min(3, t("documentation.reports.note.tooShort")) });
type NoteValues = z.infer<ReturnType<typeof buildNoteSchema>>;

// Only a released report is visible to the patient: an acknowledged one still needs its publish step.
const isReleased = (report: WeeklyReport) => report.status === "RELEASED";
const humanize = (key: string) => key.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();

function formatValue(value: unknown, t: Translate) {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(1);
  if (typeof value === "boolean") return value ? t("documentation.reports.values.yes") : t("documentation.reports.values.no");
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function reportAlerts(report: WeeklyReport) {
  const value = report.clinicianContent.alerts;
  return Array.isArray(value) ? (value as ReportAlert[]) : [];
}

export function WeeklyReports({ initialReports, initialReportId }: { initialReports: WeeklyReport[]; initialReportId?: string }) {
  const { t, locale } = useI18n();
  const dateFns = { locale: DATE_LOCALES[locale] };
  const noteSchema = useMemo(() => buildNoteSchema(t), [t]);
  const [reports, setReports] = useState(initialReports);
  const linked = initialReportId ? initialReports.find((report) => report.id === initialReportId) : undefined;
  const [filter, setFilter] = useState<Filter>(linked ? (isReleased(linked) ? "reviewed" : "pending") : "pending");
  const [expanded, setExpanded] = useState<string | null>(linked?.id ?? null);
  const [busy, setBusy] = useState<string | null>(null);
  const [noteReport, setNoteReport] = useState<WeeklyReport | null>(null);
  const [noteKind, setNoteKind] = useState<"private" | "patient">("private");
  const [history, setHistory] = useState<{ reportId: string; entries: NonNullable<WeeklyReport["noteHistory"]> } | null>(null);
  const noteForm = useForm<NoteValues>({ resolver: zodResolver(noteSchema), defaultValues: { content: "" } });

  const summary = useMemo(() => {
    const count = (light: WeeklyReport["trafficLight"]) => reports.filter((report) => report.trafficLight === light).length;
    const reviewed = reports.filter(isReleased).length;
    return {
      total: reports.length,
      priority: count("RED"),
      watch: count("AMBER"),
      reviewed,
      pending: reports.length - reviewed,
      mix: (["RED", "AMBER", "GREEN"] as const).map((light) => ({ label: t(TRAFFIC_LABEL_KEYS[light]), value: count(light), color: TRAFFIC_META[light].color })),
      byWeek: Object.values(
        reports.reduce<Record<string, { week: string; start: string; RED: number; AMBER: number; GREEN: number }>>((acc, report) => {
          const key = report.weekStart.slice(0, 10);
          acc[key] ??= { week: format(new Date(report.weekStart), t("documentation.dates.monthDay"), { locale: DATE_LOCALES[locale] }), start: key, RED: 0, AMBER: 0, GREEN: 0 };
          if (report.trafficLight) acc[key][report.trafficLight] += 1;
          return acc;
        }, {}),
      )
        .sort((a, b) => a.start.localeCompare(b.start))
        .slice(-10),
    };
  }, [reports, t, locale]);

  const queue = useMemo(
    () =>
      reports
        .filter((report) => (filter === "all" ? true : filter === "pending" ? !isReleased(report) : isReleased(report)))
        .sort(
          (a, b) =>
            Number(isReleased(a)) - Number(isReleased(b)) ||
            rankOf(a) - rankOf(b) ||
            b.weekStart.localeCompare(a.weekStart),
        ),
    [reports, filter],
  );

  const replace = (updated: WeeklyReport) => setReports((current) => current.map((report) => (report.id === updated.id ? updated : report)));

  const acknowledge = async (reportId: string) => {
    setBusy(reportId);
    try {
      replace(await unwrapped(acknowledgeWeeklyReportAction)(reportId));
      toast.success(t("documentation.reports.toast.acknowledged"));
    } catch (error) {
      toast.error(errorMessage(error, t("documentation.reports.toast.acknowledgeFailed")));
    } finally {
      setBusy(null);
    }
  };

  const publish = async (reportId: string) => {
    setBusy(reportId);
    try {
      replace(await unwrapped(releaseWeeklyReportAction)(reportId));
      toast.success(t("documentation.reports.toast.published"));
    } catch (error) {
      toast.error(errorMessage(error, t("documentation.reports.toast.publishFailed")));
    } finally {
      setBusy(null);
    }
  };

  const exportReport = async (report: WeeklyReport) => {
    try {
      const { html } = await unwrapped(exportWeeklyReportAction)(report.id);
      const url = URL.createObjectURL(new Blob([html], { type: "text/html;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `rapport-${report.weekStart.slice(0, 10)}.html`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      toast.success(t("documentation.reports.toast.exported"));
    } catch (error) {
      toast.error(errorMessage(error, t("documentation.reports.toast.exportFailed")));
    }
  };

  const toggleHistory = async (report: WeeklyReport) => {
    if (history?.reportId === report.id) {
      setHistory(null);
      return;
    }
    try {
      const loaded = await unwrapped(getWeeklyReportAction)(report.id);
      setHistory({ reportId: report.id, entries: loaded.noteHistory ?? [] });
    } catch (error) {
      toast.error(errorMessage(error, t("documentation.reports.toast.historyFailed")));
    }
  };

  const openNote = (report: WeeklyReport, kind: "private" | "patient") => {
    setNoteKind(kind);
    setNoteReport(report);
    noteForm.reset({ content: kind === "patient" ? (report.clinicianNote ?? "") : "" });
  };

  const saveNote = noteForm.handleSubmit(async (values) => {
    if (!noteReport) return;
    try {
      if (noteKind === "patient") {
        replace(await unwrapped(annotateWeeklyReportAction)(noteReport.id, values.content));
        setHistory((current) => (current?.reportId === noteReport.id ? null : current));
      } else {
        const created = await unwrapped(addReportPrivateNoteAction)(noteReport.userId, noteReport.id, values.content);
        replace({ ...noteReport, notes: [{ id: created.id, title: created.title, content: values.content, createdAt: created.createdAt }, ...(noteReport.notes ?? [])] });
      }
      setNoteReport(null);
      toast.success(noteKind === "patient" ? t("documentation.reports.toast.patientNoteSaved") : t("documentation.reports.toast.privateNoteSaved"));
    } catch (error) {
      toast.error(errorMessage(error, t("documentation.reports.toast.noteFailed")));
    }
  });

  return (
    <div className="space-y-6">
      <DashboardPageHeader eyebrow={t("documentation.reports.eyebrow")} title={t("documentation.reports.title")} description={t("documentation.reports.description")} />

      <KpiGrid>
        <KpiCell label={t("documentation.reports.kpi.awaitingReview")} value={summary.pending} tone={summary.pending > 0 ? "warning" : undefined} hint={t("documentation.reports.kpi.ofLoaded", { count: summary.total })} icon={<FileText size={15} aria-hidden />} />
        <KpiCell label={t("documentation.reports.kpi.priorityWeeks")} value={summary.priority} tone={summary.priority > 0 ? "danger" : undefined} hint={t("documentation.reports.kpi.redLight")} />
        <KpiCell label={t("documentation.reports.kpi.watch")} value={summary.watch} hint={t("documentation.reports.kpi.amberLight")} />
        <KpiCell label={t("documentation.reports.kpi.released")} value={summary.reviewed} hint={t("documentation.reports.kpi.releasedHint")} icon={<Check size={15} aria-hidden />} />
      </KpiGrid>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="reports-heading" className="min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="reports-heading" className="text-[15px] font-semibold text-slate-900">
              {t("documentation.reports.queueHeading")} <span className="tabular ms-1 font-normal text-slate-500">{queue.length}</span>
            </h2>
            <Segmented
              label={t("documentation.reports.filter.label")}
              value={filter}
              onChange={setFilter}
              options={[
                { value: "pending", label: t("documentation.reports.filter.pending"), count: summary.pending },
                { value: "reviewed", label: t("documentation.reports.filter.released"), count: summary.reviewed },
                { value: "all", label: t("documentation.reports.filter.all"), count: summary.total },
              ]}
            />
          </div>

          {queue.length === 0 ? (
            <ChartEmpty
              title={filter === "pending" ? t("documentation.reports.empty.caughtUpTitle") : t("documentation.reports.empty.noneTitle")}
              hint={filter === "pending" ? t("documentation.reports.empty.caughtUpHint") : t("documentation.reports.empty.noneHint")}
              action={filter !== "all" ? <Button size="sm" variant="secondary" onClick={() => setFilter("all")}>{t("documentation.reports.empty.showAll")}</Button> : undefined}
            />
          ) : (
            <ul className="space-y-2.5">
              {queue.map((report) => {
                const open = expanded === report.id;
                const alerts = reportAlerts(report);
                const released = isReleased(report);
                return (
                  <li key={report.id} className={cn("dashboard-card overflow-hidden", report.trafficLight === "RED" && !released && "border-red-200")}>
                    <button
                      type="button"
                      onClick={() => setExpanded(open ? null : report.id)}
                      aria-expanded={open}
                      aria-controls={`report-${report.id}`}
                      className="flex w-full cursor-pointer items-center gap-3 p-4 text-start transition-colors hover:bg-slate-50/60 sm:gap-4"
                    >
                      <span aria-hidden className="h-10 w-1 shrink-0 rounded-full" style={{ background: report.trafficLight ? TRAFFIC_META[report.trafficLight].color : "#cbd5e1" }} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{report.user?.nickname ?? t("documentation.reports.card.patient")}</span>
                          {report.trafficLight && report.previousTrafficLight && report.previousTrafficLight !== report.trafficLight ? (
                            <span className="flex items-center gap-1">
                              <TrafficLightBadge light={report.previousTrafficLight} className="opacity-60" />
                              <ArrowRight size={12} aria-label={t("documentation.reports.card.changedTo")} className="text-slate-400" />
                              <TrafficLightBadge light={report.trafficLight} />
                            </span>
                          ) : report.trafficLight ? (
                            <TrafficLightBadge light={report.trafficLight} />
                          ) : null}
                          {released ? <Badge variant="success">{report.acknowledgedBy ? t("documentation.reports.card.validatedBy", { first: report.acknowledgedBy.firstName, last: report.acknowledgedBy.lastName }) : t("documentation.reports.card.released")}</Badge> : report.status === "ACKNOWLEDGED" ? <Badge variant="info">{t("documentation.reports.card.acknowledged")}</Badge> : report.reminderSentAt ? <Badge variant="warning">{t("documentation.reports.card.reminder")}</Badge> : null}
                        </div>
                        <p className="mt-0.5 truncate text-[13px] text-slate-600">{report.headline || t("documentation.reports.card.headlineFallback")}</p>
                      </div>
                      <span className="tabular hidden shrink-0 text-xs text-slate-500 sm:block">
                        {format(new Date(report.weekStart), t("documentation.dates.monthDay"), dateFns)} – {format(new Date(report.weekEnd), t("documentation.dates.monthDay"), dateFns)}
                      </span>
                      <ChevronDown size={16} aria-hidden className={cn("shrink-0 text-slate-400 transition-transform", open && "rotate-180")} />
                    </button>

                    <AnimatePresence initial={false}>
                      {open && (
                        <motion.div
                          id={`report-${report.id}`}
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.2, ease: "easeOut" }}
                          className="overflow-hidden"
                        >
                          <div className="grid gap-6 border-t border-slate-100 p-5 lg:grid-cols-2">
                            <div className="space-y-5">
                              <div>
                                <h3 className="eyebrow">{t("documentation.reports.detail.signals")}</h3>
                                {Object.keys(report.metrics ?? {}).length === 0 ? (
                                  <p className="mt-2 text-sm text-slate-500">{t("documentation.reports.detail.noMetrics")}</p>
                                ) : (
                                  <dl className="mt-2 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100">
                                    {Object.entries(report.metrics).map(([key, value]) => (
                                      <div key={key} className="bg-white p-3">
                                        <dt className="truncate text-[11px] capitalize text-slate-500">{humanize(key)}</dt>
                                        <dd className="tabular mt-0.5 text-sm font-semibold text-slate-900">{formatValue(value, t)}</dd>
                                      </div>
                                    ))}
                                  </dl>
                                )}
                              </div>
                              <div>
                                <h3 className="eyebrow">{t("documentation.reports.detail.alerts")}</h3>
                                {alerts.length === 0 ? (
                                  <p className="mt-2 text-sm text-slate-500">{t("documentation.reports.detail.noAlerts")}</p>
                                ) : (
                                  <ul className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                                    {alerts.map((alert, index) => (
                                      <li key={alert.id ?? index} className="flex items-center justify-between gap-3 px-3 py-2.5 text-xs">
                                        <span className="min-w-0">
                                          <span className="block truncate font-medium text-slate-900">{alert.title ?? t("documentation.reports.detail.clinicalAlert")}</span>
                                          <span className="text-slate-500">{alert.status ?? t("documentation.reports.detail.open")}{alert.resolution ? ` · ${humanize(alert.resolution)}` : ""}</span>
                                        </span>
                                        <span className="tabular shrink-0 text-slate-500">{alert.triggeredAt ? format(new Date(alert.triggeredAt), t("documentation.dates.monthDay"), dateFns) : "—"}</span>
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </div>
                            <div className="space-y-5">
                              <div>
                                <h3 className="eyebrow">{t("documentation.reports.detail.discussion")}</h3>
                                {report.discussionPoints.length === 0 ? (
                                  <p className="mt-2 text-sm text-slate-500">{t("documentation.reports.detail.noDiscussion")}</p>
                                ) : (
                                  <ol className="mt-2 space-y-2">
                                    {report.discussionPoints.map((point, index) => (
                                      <li key={index} className="flex gap-2.5 text-sm text-slate-700">
                                        <span className="tabular flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[11px] font-semibold text-slate-600">{index + 1}</span>
                                        {point}
                                      </li>
                                    ))}
                                  </ol>
                                )}
                              </div>
                              {report.patientNote && (
                                <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-3">
                                  <p className="text-xs font-semibold text-teal-900">{t("documentation.reports.detail.patientNote")}</p>
                                  <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{report.patientNote}</p>
                                </div>
                              )}
                              {report.clinicianNote && (
                                <div className="rounded-xl border border-slate-200/80 bg-slate-50 p-3">
                                  <p className="text-xs font-semibold text-slate-900">{t("documentation.reports.detail.forPatient")}</p>
                                  <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{report.clinicianNote}</p>
                                  <p className="mt-1 text-[11px] text-slate-500">{released ? t("documentation.reports.detail.visible") : t("documentation.reports.detail.becomesVisible")}</p>
                                  {history?.reportId === report.id && (
                                    <ol className="mt-3 space-y-2 border-t border-slate-200/80 pt-3">
                                      {history.entries.length === 0 && <li className="text-xs text-slate-500">{t("documentation.reports.history.empty")}</li>}
                                      {history.entries.map((entry, index) => (
                                        <li key={index} className="text-xs">
                                          <span className="font-medium text-slate-700">
                                            {entry.createdAt ? format(new Date(entry.createdAt), t("documentation.dates.monthDayYearTime"), dateFns) : t("documentation.reports.history.initial")}
                                          </span>
                                          {entry.author && <span className="text-slate-500"> · {entry.author.firstName} {entry.author.lastName}</span>}
                                          <p className="mt-0.5 whitespace-pre-line text-sm text-slate-700">{entry.note}</p>
                                        </li>
                                      ))}
                                    </ol>
                                  )}
                                </div>
                              )}
                              {(report.notes ?? []).map((note) => (
                                <div key={note.id} className="rounded-xl border border-slate-200/80 bg-white p-3">
                                  <p className="text-xs font-semibold text-slate-900">{t("documentation.reports.detail.privateNote", { date: format(new Date(note.createdAt), t("documentation.dates.monthDay"), dateFns) })}</p>
                                  <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{note.content}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-3">
                            <Button size="sm" variant="ghost" onClick={() => openNote(report, "private")}>
                              <MessageSquareText size={14} aria-hidden /> {t("documentation.reports.actions.privateNote")}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => openNote(report, "patient")}>
                              <MessageSquareText size={14} aria-hidden /> {report.clinicianNote ? t("documentation.reports.actions.editForPatient") : t("documentation.reports.actions.noteForPatient")}
                            </Button>
                            {report.clinicianNote && (
                              <Button size="sm" variant="ghost" onClick={() => void toggleHistory(report)}>
                                <History size={14} aria-hidden /> {t("documentation.reports.actions.noteHistory")}
                              </Button>
                            )}
                            <Button size="sm" variant="secondary" onClick={() => void exportReport(report)}>
                              <Download size={14} aria-hidden /> {t("documentation.reports.actions.exportHtml")}
                            </Button>
                            {report.status === "GENERATED" && (
                              <Button size="sm" loading={busy === report.id} onClick={() => void acknowledge(report.id)}>
                                {busy !== report.id && <Check size={14} aria-hidden />} {t("documentation.reports.actions.acknowledge")}
                              </Button>
                            )}
                            {report.status === "ACKNOWLEDGED" && (
                              <Button size="sm" loading={busy === report.id} onClick={() => void publish(report.id)}>
                                {busy !== report.id && <Send size={14} aria-hidden />} {t("documentation.reports.actions.publish")}
                              </Button>
                            )}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="space-y-6" aria-label={t("documentation.reports.analytics.label")}>
          <Panel title={t("documentation.reports.analytics.mix")} description={t("documentation.reports.analytics.mixHint")}>
            <RatioBar segments={summary.mix} />
          </Panel>
          <Panel title={t("documentation.reports.analytics.byWeek")} description={t("documentation.reports.analytics.byWeekHint")}>
            {summary.byWeek.length === 0 ? (
              <p className="text-sm text-slate-500">{t("documentation.reports.analytics.none")}</p>
            ) : (
              <div className="h-44 w-full min-w-0">
                <ResponsiveChart width="100%" height="100%" debounce={50}>
                  <BarChart data={summary.byWeek} margin={{ top: 4, right: 0, bottom: 0, left: -24 }} barCategoryGap="28%">
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="week" tickLine={false} axisLine={false} tickMargin={8} minTickGap={16} />
                    <YAxis tickLine={false} axisLine={false} allowDecimals={false} width={36} />
                    <Tooltip content={<ChartTooltipShell />} cursor={{ fill: "rgba(241,245,249,0.8)" }} />
                    {(["GREEN", "AMBER", "RED"] as const).map((light, index) => (
                      <Bar key={light} dataKey={light} name={t(TRAFFIC_LABEL_KEYS[light])} stackId="w" fill={TRAFFIC_META[light].color} radius={index === 2 ? [4, 4, 0, 0] : [0, 0, 0, 0]} maxBarSize={22} />
                    ))}
                  </BarChart>
                </ResponsiveChart>
              </div>
            )}
          </Panel>
        </aside>
      </div>

      <Dialog open={noteReport !== null} onOpenChange={(open) => !open && setNoteReport(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{noteKind === "patient" ? t("documentation.reports.note.patientTitle") : t("documentation.reports.note.privateTitle")}</DialogTitle>
            <DialogDescription>
              {noteKind === "patient"
                ? t("documentation.reports.note.patientDescription")
                : t("documentation.reports.note.privateDescription")}
            </DialogDescription>
          </DialogHeader>
          <Form {...noteForm}>
            <form onSubmit={saveNote} className="space-y-4">
              <FormField control={noteForm.control} name="content" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("documentation.reports.note.field")}</FormLabel>
                  <FormControl><Textarea {...field} rows={8} placeholder={t("documentation.reports.note.placeholder")} className="rounded-xl" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setNoteReport(null)}>{t("documentation.reports.note.cancel")}</Button>
                <Button type="submit" loading={noteForm.formState.isSubmitting}>{t("documentation.reports.note.save")}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
