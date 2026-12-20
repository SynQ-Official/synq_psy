"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { addDays, format, isToday, isTomorrow, isYesterday, startOfDay } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Activity, CalendarDays, CalendarPlus, CheckCircle2, Clock3, MoreHorizontal, UserX, XCircle } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { completeSession, createSession, updateSession } from "@/features/sessions/actions/sessions";
import type { PatientListItem, SessionListItem, TherapySessionStatus, TherapySessionType } from "@/lib/api/psychologist";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { AnalyticsBarChart, DashboardChartCard, DashboardPageHeader, DashboardStatCard } from "@/components/layout/DashboardUI";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { useI18n } from "@/i18n/I18nProvider";
import { DATE_LOCALES } from "@/i18n/format";
import type { TKey } from "@/i18n/messages";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";
import { unwrapped } from "@/lib/api/action-result";

type Translate = ReturnType<typeof useI18n>["t"];

const TYPE_KEY: Record<TherapySessionType, TKey> = {
  INITIAL: "schedule.sessionType.INITIAL",
  FOLLOW_UP: "schedule.sessionType.FOLLOW_UP",
  REVIEW: "schedule.sessionType.REVIEW",
  EMERGENCY: "schedule.sessionType.EMERGENCY",
};
const STATUS_META: Record<TherapySessionStatus, { label: TKey; variant: BadgeVariant }> = {
  SCHEDULED: { label: "schedule.sessionStatus.SCHEDULED", variant: "info" },
  PROPOSED: { label: "schedule.sessionStatus.PROPOSED", variant: "brand" },
  IN_PROGRESS: { label: "schedule.sessionStatus.IN_PROGRESS", variant: "warning" },
  COMPLETED: { label: "schedule.sessionStatus.COMPLETED", variant: "success" },
  CANCELLED: { label: "schedule.sessionStatus.CANCELLED", variant: "default" },
  NO_SHOW: { label: "schedule.sessionStatus.NO_SHOW", variant: "danger" },
};
const VIEW_KEY = { upcoming: "schedule.sessions.agenda.view.upcoming", past: "schedule.sessions.agenda.view.past" } as const;
const CLOSED: TherapySessionStatus[] = ["COMPLETED", "CANCELLED", "NO_SHOW"];

const sessionSchema = (t: Translate) =>
  z.object({
    patientId: z.string().min(1, t("schedule.sessions.validation.patient")),
    scheduledAt: z
      .string()
      .min(1, t("schedule.sessions.validation.dateTime"))
      .refine((value) => new Date(value).getTime() > Date.now() - 5 * 60_000, t("schedule.sessions.validation.future")),
    durationMinutes: z.coerce
      .number<number>()
      .min(15, t("schedule.sessions.validation.minDuration"))
      .max(240, t("schedule.sessions.validation.maxDuration")),
    type: z.enum(["INITIAL", "FOLLOW_UP", "REVIEW", "EMERGENCY"]),
    notes: z.string().max(2000).optional(),
  });
const completionSchema = (t: Translate) =>
  z
    .object({
      summary: z.string().trim().min(3, t("schedule.sessions.validation.summary")),
      followUpRequired: z.boolean(),
      followUpDate: z.string().optional(),
    })
    .refine((data) => !data.followUpRequired || Boolean(data.followUpDate), {
      path: ["followUpDate"],
      message: t("schedule.sessions.validation.followUpDate"),
    });

type SessionFormValues = z.infer<ReturnType<typeof sessionSchema>>;
type CompletionFormValues = z.infer<ReturnType<typeof completionSchema>>;
type View = "upcoming" | "past";

const defaultSession = (patientId: string): SessionFormValues => ({ patientId, scheduledAt: "", durationMinutes: 50, type: "FOLLOW_UP", notes: "" });

export function SessionsManager({ initialSessions, patients, initialPatientId, canWriteNotes }: { initialSessions: SessionListItem[]; patients: PatientListItem[]; initialPatientId?: string; canWriteNotes: boolean }) {
  const { t, locale } = useI18n();
  const dfLocale = DATE_LOCALES[locale];
  // Arriving from a patient record (or a notification) opens the booking form already pointed at that patient.
  const preselected = patients.find((patient) => patient.id === initialPatientId)?.id;
  const [sessions, setSessions] = useState(initialSessions);
  const now = useNow();
  const [view, setView] = useState<View>("upcoming");
  const [dialogOpen, setDialogOpen] = useState(Boolean(preselected));
  const [completionSession, setCompletionSession] = useState<SessionListItem | null>(null);
  const sessionResolver = useMemo(() => zodResolver(sessionSchema(t)), [t]);
  const completionResolver = useMemo(() => zodResolver(completionSchema(t)), [t]);
  const form = useForm<SessionFormValues>({ resolver: sessionResolver, defaultValues: defaultSession(preselected ?? patients[0]?.id ?? "") });
  const completionForm = useForm<CompletionFormValues>({ resolver: completionResolver, defaultValues: { summary: "", followUpRequired: false, followUpDate: "" } });
  const followUpRequired = useWatch({ control: completionForm.control, name: "followUpRequired" });

  const dayLabel = (date: Date) => {
    if (isToday(date)) return t("schedule.day.today");
    if (isTomorrow(date)) return t("schedule.day.tomorrow");
    if (isYesterday(date)) return t("schedule.day.yesterday");
    return format(date, t("schedule.dates.dayLong"), { locale: dfLocale });
  };

  const summary = useMemo(() => {
    const upcoming = sessions.filter((s) => !CLOSED.includes(s.status) && +new Date(s.scheduledAt) >= now - s.durationMinutes * 60_000);
    const completed = sessions.filter((s) => s.status === "COMPLETED").length;
    const noShow = sessions.filter((s) => s.status === "NO_SHOW").length;
    const overdue = sessions.filter((s) => !CLOSED.includes(s.status) && +new Date(s.scheduledAt) + s.durationMinutes * 60_000 < now).length;
    const today = startOfDay(now);
    const week = Array.from({ length: 7 }, (_, index) => {
      const day = addDays(today, index);
      const next = addDays(day, 1);
      return {
        day: index === 0 ? t("schedule.day.today") : format(day, "EEE", { locale: dfLocale }),
        sessions: sessions.filter((s) => s.status !== "CANCELLED" && new Date(s.scheduledAt) >= day && new Date(s.scheduledAt) < next).length,
      };
    });
    return {
      upcoming: upcoming.length,
      completed,
      overdue,
      attendance: completed + noShow === 0 ? null : Math.round((completed / (completed + noShow)) * 100),
      week,
    };
  }, [sessions, now, t, dfLocale]);

  const groups = useMemo(() => {
    const filtered = sessions
      .filter((s) => {
        const isPast = CLOSED.includes(s.status) || +new Date(s.scheduledAt) + s.durationMinutes * 60_000 < now;
        return view === "past" ? isPast : !isPast;
      })
      .sort((a, b) => (view === "past" ? -1 : 1) * a.scheduledAt.localeCompare(b.scheduledAt));
    const map = new Map<string, SessionListItem[]>();
    for (const session of filtered) {
      const key = format(new Date(session.scheduledAt), "yyyy-MM-dd");
      map.set(key, [...(map.get(key) ?? []), session]);
    }
    return [...map.entries()];
  }, [sessions, view, now]);

  const create = form.handleSubmit(async (values) => {
    try {
      const session = await unwrapped(createSession)({ ...values, scheduledAt: new Date(values.scheduledAt).toISOString() });
      setSessions((current) => [session, ...current]);
      setDialogOpen(false);
      setView("upcoming");
      toast.success(t("schedule.sessions.toast.scheduled", { time: format(new Date(session.scheduledAt), t("schedule.dates.shortDateTime"), { locale: dfLocale }) }));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("schedule.sessions.toast.createFailed"));
    }
  });

  const finish = completionForm.handleSubmit(async (values) => {
    if (!completionSession) return;
    try {
      await unwrapped(completeSession)(completionSession.id, {
        summary: values.summary,
        followUpRequired: values.followUpRequired,
        followUpDate: values.followUpRequired && values.followUpDate ? new Date(values.followUpDate).toISOString() : undefined,
      });
      setSessions((current) => current.map((item) => (item.id === completionSession.id ? { ...item, status: "COMPLETED" } : item)));
      setCompletionSession(null);
      toast.success(t("schedule.sessions.toast.completed"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("schedule.sessions.toast.completeFailed"));
    }
  });

  const setStatus = async (session: SessionListItem, status: Extract<TherapySessionStatus, "CANCELLED" | "NO_SHOW">) => {
    try {
      await unwrapped(updateSession)(session.id, { status });
      setSessions((current) => current.map((item) => (item.id === session.id ? { ...item, status } : item)));
      toast.success(status === "CANCELLED" ? t("schedule.sessions.toast.cancelled") : t("schedule.sessions.toast.noShow"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("schedule.sessions.toast.updateFailed"));
    }
  };

  const openCompletion = (session: SessionListItem) => {
    completionForm.reset({ summary: "", followUpRequired: false, followUpDate: "" });
    setCompletionSession(session);
  };

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow={t("schedule.sessions.eyebrow")}
        title={t("schedule.sessions.title")}
        description={t("schedule.sessions.description")}
        action={
          <Dialog
            open={dialogOpen}
            onOpenChange={(open) => {
              setDialogOpen(open);
              if (open) form.reset(defaultSession(patients[0]?.id ?? ""));
            }}
          >
            <DialogTrigger asChild>
              <Button disabled={patients.length === 0}>
                <CalendarPlus size={15} aria-hidden /> {t("schedule.sessions.newSession")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl">
              <DialogHeader>
                <DialogTitle>{t("schedule.sessions.scheduleTitle")}</DialogTitle>
                <DialogDescription>{t("schedule.sessions.scheduleDescription")}</DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={form.control}
                    name="patientId"
                    render={({ field }) => (
                      <FormItem className="sm:col-span-2">
                        <FormLabel>{t("schedule.sessions.patient")}</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger className="h-11 rounded-xl"><SelectValue placeholder={t("schedule.sessions.selectPatient")} /></SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {patients.map((patient) => (
                              <SelectItem key={patient.id} value={patient.id}>
                                {patient.firstName} {patient.lastName ?? ""} · {patient.patientCode}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField control={form.control} name="scheduledAt" render={({ field }) => (
                    <FormItem><FormLabel>{t("schedule.sessions.dateTime")}</FormLabel><FormControl><Input {...field} type="datetime-local" /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="durationMinutes" render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("schedule.sessions.duration")}</FormLabel>
                      <Select onValueChange={(value) => field.onChange(Number(value))} value={String(field.value)}>
                        <FormControl><SelectTrigger className="h-11 rounded-xl"><SelectValue /></SelectTrigger></FormControl>
                        <SelectContent>
                          {[25, 30, 45, 50, 60, 90].map((minutes) => <SelectItem key={minutes} value={String(minutes)}>{t("schedule.units.minute", { count: minutes })}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="type" render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>{t("schedule.sessions.sessionType")}</FormLabel>
                      <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {(Object.keys(TYPE_KEY) as TherapySessionType[]).map((type) => (
                          <button
                            key={type}
                            type="button"
                            role="radio"
                            aria-checked={field.value === type}
                            onClick={() => field.onChange(type)}
                            className={cn(
                              "cursor-pointer rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors",
                              field.value === type
                                ? type === "EMERGENCY" ? "border-red-300 bg-red-50 text-red-800" : "border-slate-900 bg-slate-900 text-white"
                                : "border-slate-200 text-slate-600 hover:border-slate-300",
                            )}
                          >
                            {t(TYPE_KEY[type])}
                          </button>
                        ))}
                      </div>
                    </FormItem>
                  )} />
                  {canWriteNotes && <FormField control={form.control} name="notes" render={({ field }) => (
                    <FormItem className="sm:col-span-2">
                      <FormLabel>{t("schedule.sessions.preparationNote")} <span className="font-normal text-slate-500">{t("schedule.sessions.optional")}</span></FormLabel>
                      <FormControl><Textarea {...field} rows={3} placeholder={t("schedule.sessions.notesPlaceholder")} className="rounded-xl" /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />}
                  <DialogFooter className="sm:col-span-2">
                    <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>{t("schedule.sessions.cancel")}</Button>
                    <Button type="submit" loading={form.formState.isSubmitting}>
                      {form.formState.isSubmitting ? t("schedule.sessions.scheduling") : t("schedule.sessions.scheduleSubmit")}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <DashboardStatCard label={t("schedule.sessions.stats.upcoming")} value={summary.upcoming} detail={t("schedule.sessions.stats.upcomingDetail")} tone="blue" icon={<CalendarDays size={16} />} />
        <DashboardStatCard label={t("schedule.sessions.stats.awaiting")} value={summary.overdue} detail={t("schedule.sessions.stats.awaitingDetail")} tone={summary.overdue > 0 ? "amber" : "blue"} icon={<Clock3 size={16} />} />
        <DashboardStatCard label={t("schedule.sessions.stats.completed")} value={summary.completed} detail={t("schedule.sessions.stats.completedDetail")} tone="green" icon={<CheckCircle2 size={16} />} />
        <DashboardStatCard label={t("schedule.sessions.stats.attendance")} value={summary.attendance === null ? "—" : `${summary.attendance}%`} detail={t("schedule.sessions.stats.attendanceDetail")} tone={summary.attendance !== null && summary.attendance < 80 ? "red" : "green"} icon={<Activity size={16} />} />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="agenda-heading" className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 id="agenda-heading" className="text-[15px] font-semibold text-slate-900">{t("schedule.sessions.agenda.heading")}</h2>
            <div role="group" aria-label={t("schedule.sessions.agenda.viewLabel")} className="inline-flex rounded-lg border border-slate-200/80 bg-slate-50 p-0.5">
              {(["upcoming", "past"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={view === value}
                  onClick={() => setView(value)}
                  className={cn("cursor-pointer rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors", view === value ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200/80" : "text-slate-500 hover:text-slate-900")}
                >
                  {t(VIEW_KEY[value])}
                </button>
              ))}
            </div>
          </div>

          {groups.length === 0 ? (
            <ChartEmpty
              title={view === "upcoming" ? t("schedule.sessions.agenda.emptyUpcomingTitle") : t("schedule.sessions.agenda.emptyPastTitle")}
              hint={view === "upcoming" ? t("schedule.sessions.agenda.emptyUpcomingHint") : t("schedule.sessions.agenda.emptyPastHint")}
              action={view === "upcoming" && patients.length > 0 ? <Button size="sm" onClick={() => setDialogOpen(true)}><CalendarPlus size={14} aria-hidden /> {t("schedule.sessions.newSession")}</Button> : undefined}
            />
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={view} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} className="space-y-5">
                {groups.map(([key, items]) => (
                  <div key={key}>
                    <h3 className="eyebrow mb-2">{dayLabel(new Date(key))}</h3>
                    <ul className="dashboard-card divide-y divide-slate-100 overflow-hidden">
                      {items.map((session) => {
                        const start = new Date(session.scheduledAt);
                        const open = !CLOSED.includes(session.status);
                        const overdue = open && +start + session.durationMinutes * 60_000 < now;
                        return (
                          <li key={session.id} className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-slate-50/60">
                            <div className="w-14 shrink-0 text-end">
                              <p className="tabular text-sm font-semibold text-slate-900">{format(start, t("schedule.dates.clock"), { locale: dfLocale })}</p>
                              <p className="tabular text-[11px] text-slate-500">{t("schedule.units.minShort", { count: session.durationMinutes })}</p>
                            </div>
                            <span aria-hidden className={cn("h-9 w-0.5 shrink-0 rounded-full", session.type === "EMERGENCY" ? "bg-red-400" : open ? "bg-teal-500" : "bg-slate-200")} />
                            <div className="min-w-0 flex-1">
                              <Link href={`/dashboard/patients/${session.patientId}?tab=sessions`} className="block truncate text-sm font-medium text-slate-900 hover:text-teal-700 hover:underline">
                                {session.patientName}
                              </Link>
                              <Link href={`/dashboard/sessions/${session.id}`} className="block truncate text-xs text-slate-500 hover:text-teal-700 hover:underline">{t("schedule.sessionTypeLine", { type: t(TYPE_KEY[session.type]) })}</Link>
                            </div>
                            <Badge variant={overdue ? "warning" : STATUS_META[session.status].variant} className="hidden sm:inline-flex">
                              {overdue ? t("schedule.sessions.agenda.needsClosure") : t(STATUS_META[session.status].label)}
                            </Badge>
                            {open && (
                              <div className="flex shrink-0 items-center gap-1">
                                {canWriteNotes && <Button size="sm" variant={overdue ? "primary" : "secondary"} onClick={() => openCompletion(session)}>
                                  {t("schedule.sessions.agenda.complete")}
                                </Button>}
                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <Button size="icon-sm" variant="ghost" aria-label={t("schedule.sessions.agenda.moreActions", { name: session.patientName })}>
                                      <MoreHorizontal size={15} aria-hidden />
                                    </Button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <DropdownMenuItem className="cursor-pointer" onSelect={() => void setStatus(session, "NO_SHOW")}>
                                      <UserX size={14} aria-hidden /> {t("schedule.sessions.agenda.markNoShow")}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem className="cursor-pointer text-red-700 focus:text-red-700" onSelect={() => void setStatus(session, "CANCELLED")}>
                                      <XCircle size={14} aria-hidden /> {t("schedule.sessions.agenda.cancelSession")}
                                    </DropdownMenuItem>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </motion.div>
            </AnimatePresence>
          )}
        </section>

        <aside className="space-y-4" aria-label={t("schedule.sessions.analytics.label")}>
          <DashboardChartCard title={t("schedule.sessions.analytics.chartTitle")} subtitle={t("schedule.sessions.analytics.chartSubtitle")}>
            <AnalyticsBarChart data={summary.week} xKey="day" series={[{ key: "sessions", name: t("schedule.sessions.analytics.series"), color: "var(--chart-1)" }]} height={180} emptyTitle={t("schedule.sessions.analytics.emptyTitle")} emptyHint={t("schedule.sessions.analytics.emptyHint")} />
          </DashboardChartCard>
        </aside>
      </div>

      <Dialog open={completionSession !== null} onOpenChange={(open) => !open && setCompletionSession(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("schedule.sessions.completion.title")}</DialogTitle>
            <DialogDescription>
              {completionSession
                ? `${completionSession.patientName} · ${format(new Date(completionSession.scheduledAt), t("schedule.dates.shortDateTime"), { locale: dfLocale })}`
                : t("schedule.sessions.completion.fallbackDescription")}
            </DialogDescription>
          </DialogHeader>
          <Form {...completionForm}>
            <form onSubmit={finish} className="space-y-4">
              <FormField control={completionForm.control} name="summary" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("schedule.sessions.completion.summary")}</FormLabel>
                  <FormControl><Textarea {...field} rows={5} placeholder={t("schedule.sessions.completion.summaryPlaceholder")} className="rounded-xl" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={completionForm.control} name="followUpRequired" render={({ field }) => (
                <FormItem>
                  <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-700">
                    <Checkbox checked={field.value} onCheckedChange={(checked) => field.onChange(checked === true)} />
                    {t("schedule.sessions.completion.followUpRequired")}
                  </label>
                </FormItem>
              )} />
              {followUpRequired && (
                <FormField control={completionForm.control} name="followUpDate" render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("schedule.sessions.completion.followUpBy")}</FormLabel>
                    <FormControl><Input {...field} type="date" min={format(now, "yyyy-MM-dd")} /></FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              )}
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setCompletionSession(null)}>{t("schedule.sessions.cancel")}</Button>
                <Button type="submit" loading={completionForm.formState.isSubmitting}>{t("schedule.sessions.completion.submit")}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
