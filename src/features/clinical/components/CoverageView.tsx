"use client";

import { useMemo, useState } from "react";
import { addDays, format, formatDistanceStrict, isSameDay } from "date-fns";
import { toast } from "sonner";
import { AlertTriangle, CalendarClock, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { Colleague, CoverageShift } from "@/lib/api/psychologist";
import { createCoverageAction, removeCoverageAction } from "@/features/clinical/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { KpiCell, KpiGrid, Panel, Segmented } from "@/components/layout/Kpi";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { PatientAvatar } from "@/features/dashboard/components/overview/PatientAvatar";
import { useNow } from "@/hooks/use-now";
import { useI18n } from "@/i18n/I18nProvider";
import { DATE_LOCALES } from "@/i18n/format";
import { LOCALE_META } from "@/i18n/config";
import { cn } from "@/lib/utils";
import { ActionError, unwrapped } from "@/lib/api/action-result";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const RANGE_DAYS = 7;

type Translate = ReturnType<typeof useI18n>["t"];

const coverageSchema = (t: Translate) =>
  z
    .object({
      mode: z.enum(["ABSENCE", "COVER", "ON_CALL"]),
      coveringId: z.string().trim().min(1, t("schedule.coverage.validation.covering")),
      absentId: z.string().trim().optional(),
      startsAt: z.string().min(1, t("schedule.coverage.validation.start")),
      endsAt: z.string().min(1, t("schedule.coverage.validation.end")),
    })
    .refine((value) => !value.startsAt || !value.endsAt || value.endsAt > value.startsAt, { path: ["endsAt"], message: t("schedule.coverage.validation.endAfterStart") })
    .refine((value) => value.mode !== "COVER" || Boolean(value.absentId), { path: ["absentId"], message: t("schedule.coverage.validation.absent") })
    .refine((value) => value.mode !== "ABSENCE" || value.coveringId !== "", { path: ["coveringId"], message: t("schedule.coverage.validation.coveringAbsence") });

type CoverageFormValues = z.infer<ReturnType<typeof coverageSchema>>;
type View = "upcoming" | "past";

const MODE_KEYS = {
  ABSENCE: { label: "schedule.coverage.modes.ABSENCE.label", hint: "schedule.coverage.modes.ABSENCE.hint" },
  COVER: { label: "schedule.coverage.modes.COVER.label", hint: "schedule.coverage.modes.COVER.hint" },
  ON_CALL: { label: "schedule.coverage.modes.ON_CALL.label", hint: "schedule.coverage.modes.ON_CALL.hint" },
} as const;

const TYPE_META = {
  ON_CALL: { label: "schedule.coverage.types.ON_CALL" as const, variant: "brand" as const, bar: "bg-teal-500", soft: "bg-teal-50 ring-teal-200" },
  LEAVE_COVER: { label: "schedule.coverage.types.LEAVE_COVER" as const, variant: "info" as const, bar: "bg-indigo-500", soft: "bg-indigo-50 ring-indigo-200" },
};

const personName = (person: { firstName: string; lastName: string }) => `${person.firstName} ${person.lastName}`.trim();

function mergeIntervals(intervals: Array<[number, number]>) {
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [start, end] of sorted) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/** Uncovered intervals between `from` and `to`. */
function findGaps(shifts: CoverageShift[], from: number, to: number) {
  const covered = mergeIntervals(
    shifts.map((shift) => [Math.max(+new Date(shift.startsAt), from), Math.min(+new Date(shift.endsAt), to)] as [number, number]).filter(([start, end]) => end > start),
  );
  const gaps: Array<[number, number]> = [];
  let cursor = from;
  for (const [start, end] of covered) {
    if (start > cursor) gaps.push([cursor, start]);
    cursor = Math.max(cursor, end);
  }
  if (cursor < to) gaps.push([cursor, to]);
  return gaps;
}

const toLocalInput = (ms: number) => format(ms, "yyyy-MM-dd'T'HH:mm");

export function CoverageView({ initialCoverage, colleagues, canEdit, currentUser }: { initialCoverage: CoverageShift[]; colleagues: Colleague[]; canEdit: boolean; currentUser: { id: string; name: string } }) {
  const { t, locale } = useI18n();
  const dfLocale = DATE_LOCALES[locale];
  const bcp47 = LOCALE_META[locale].bcp47;
  const now = useNow();
  const [coverage, setCoverage] = useState(initialCoverage);
  const [view, setView] = useState<View>("upcoming");
  const [dialogOpen, setDialogOpen] = useState(false);
  const schema = useMemo(() => coverageSchema(t), [t]);
  const resolver = useMemo(() => zodResolver(schema), [schema]);
  const form = useForm<CoverageFormValues>({ resolver, defaultValues: { mode: "ABSENCE", coveringId: "", absentId: "", startsAt: "", endsAt: "" } });

  const mode = useWatch({ control: form.control, name: "mode" });
  const watchedAbsent = useWatch({ control: form.control, name: "absentId" });

  const dayTime = (value: Date) => format(value, t("schedule.dates.dayTime"), { locale: dfLocale });
  const weekdayClock = (value: Date | number) => format(value, t("schedule.dates.weekdayClock"), { locale: dfLocale });
  const elapsed = (start: Date | number, end: Date | number) => formatDistanceStrict(end, start, { locale: dfLocale });

  const windowStart = useMemo(() => {
    const date = new Date(now);
    date.setHours(0, 0, 0, 0);
    return date.getTime();
  }, [now]);
  const windowEnd = windowStart + RANGE_DAYS * DAY;

  const stats = useMemo(() => {
    const onCallNow = coverage.filter((shift) => +new Date(shift.startsAt) <= now && +new Date(shift.endsAt) > now);
    const upcoming = coverage.filter((shift) => +new Date(shift.startsAt) > now && +new Date(shift.startsAt) <= now + RANGE_DAYS * DAY);
    const gaps = findGaps(coverage, now, now + RANGE_DAYS * DAY);
    const gapHours = gaps.reduce((sum, [start, end]) => sum + (end - start) / HOUR, 0);
    const nextGap = gaps.find(([start, end]) => end - start >= HOUR) ?? null;
    return { onCallNow, upcoming: upcoming.length, gapHours: Math.round(gapHours), coveredPct: Math.round(100 - (gapHours / (RANGE_DAYS * 24)) * 100), nextGap };
  }, [coverage, now]);

  const rota = useMemo(() => {
    const visible = coverage.filter((shift) => +new Date(shift.endsAt) > windowStart && +new Date(shift.startsAt) < windowEnd);
    const rows = new Map<string, { name: string; shifts: CoverageShift[] }>();
    visible.forEach((shift) => {
      const row = rows.get(shift.covering.id) ?? { name: personName(shift.covering), shifts: [] };
      row.shifts.push(shift);
      rows.set(shift.covering.id, row);
    });
    return {
      rows: [...rows.values()].sort((a, b) => a.name.localeCompare(b.name)),
      gaps: findGaps(coverage, Math.max(now, windowStart), windowEnd),
    };
  }, [coverage, windowStart, windowEnd, now]);

  const list = useMemo(
    () =>
      coverage
        .filter((shift) => (view === "past" ? +new Date(shift.endsAt) <= now : +new Date(shift.endsAt) > now))
        .sort((a, b) => (view === "past" ? -1 : 1) * a.startsAt.localeCompare(b.startsAt)),
    [coverage, view, now],
  );

  const position = (start: number, end: number) => {
    const span = windowEnd - windowStart;
    const left = ((Math.max(start, windowStart) - windowStart) / span) * 100;
    const width = ((Math.min(end, windowEnd) - Math.max(start, windowStart)) / span) * 100;
    return { left: `${left}%`, width: `${Math.max(width, 0.6)}%` };
  };

  const openDialog = (open: boolean) => {
    setDialogOpen(open);
    if (open) {
      const start = stats.nextGap?.[0] ?? now;
      form.reset({ mode: "ABSENCE", coveringId: "", absentId: "", startsAt: toLocalInput(start), endsAt: toLocalInput(Math.min(stats.nextGap?.[1] ?? start + 12 * HOUR, start + 24 * HOUR)) });
    }
  };

  /** The API refuses cover outside the rules with a 403 and an English-only reason: show the translated refusal instead. */
  const failureMessage = (error: unknown, fallback: string) =>
    error instanceof ActionError && error.status === 403 ? t("schedule.coverage.toast.forbidden") : error instanceof Error ? error.message : fallback;

  const submit = form.handleSubmit(async (values) => {
    try {
      const result = await unwrapped(createCoverageAction)({
        coveringId: values.coveringId,
        absentId: values.mode === "ABSENCE" ? currentUser.id : values.mode === "COVER" ? values.absentId : undefined,
        type: values.mode === "ON_CALL" ? "ON_CALL" : "LEAVE_COVER",
        startsAt: new Date(values.startsAt).toISOString(),
        endsAt: new Date(values.endsAt).toISOString(),
      });
      setCoverage((current) => [result, ...current]);
      setDialogOpen(false);
      toast.success(t("schedule.coverage.toast.saved"));
    } catch (error) {
      toast.error(failureMessage(error, t("schedule.coverage.toast.saveFailed")));
    }
  });

  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const cancel = async (shift: CoverageShift) => {
    setCancellingId(shift.id);
    try {
      await unwrapped(removeCoverageAction)(shift.id);
      setCoverage((current) => current.filter((item) => item.id !== shift.id));
      toast.success(t("schedule.coverage.toast.shiftCancelled"));
    } catch (error) {
      toast.error(failureMessage(error, t("schedule.coverage.toast.cancelFailed")));
    } finally {
      setCancellingId(null);
    }
  };
  /** Anyone can cancel their own absence; the clinic lead can cancel any shift of the clinic. */
  const canCancel = (shift: CoverageShift) => +new Date(shift.endsAt) > now && (canEdit || shift.absent?.id === currentUser.id);

  const status = (shift: CoverageShift) =>
    +new Date(shift.startsAt) <= now && +new Date(shift.endsAt) > now ? "live" : +new Date(shift.endsAt) <= now ? "ended" : "upcoming";

  const shiftTitle = (shift: CoverageShift) =>
    t("schedule.coverage.rota.shiftTitle", { type: t(TYPE_META[shift.type].label), start: weekdayClock(new Date(shift.startsAt)), end: weekdayClock(new Date(shift.endsAt)) }) +
    (shift.absent ? t("schedule.coverage.rota.forAbsent", { name: personName(shift.absent) }) : "");

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow={t("schedule.coverage.eyebrow")}
        title={t("schedule.coverage.title")}
        description={t("schedule.coverage.description")}
        action={
          <Dialog open={dialogOpen} onOpenChange={openDialog}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus size={14} aria-hidden /> {canEdit ? t("schedule.coverage.addCoverage") : t("schedule.coverage.leaveAbsence")}</Button>
            </DialogTrigger>
            <DialogContent className="max-w-xl">
              <DialogHeader>
                <DialogTitle>{t("schedule.coverage.dialogTitle")}</DialogTitle>
                <DialogDescription>{t("schedule.coverage.dialogDescription")}</DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={submit} className="space-y-4">
                  <FormField control={form.control} name="mode" render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("schedule.coverage.whatIsThis")}</FormLabel>
                      <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
                        {(Object.keys(MODE_KEYS) as Array<keyof typeof MODE_KEYS>)
                          .filter((option) => option === "ABSENCE" || canEdit)
                          .map((option) => (
                            <button
                              key={option}
                              type="button"
                              role="radio"
                              aria-checked={field.value === option}
                              onClick={() => { field.onChange(option); form.setValue("coveringId", ""); form.setValue("absentId", ""); }}
                              className={cn("cursor-pointer rounded-xl border p-3 text-start transition-colors", field.value === option ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200 hover:border-slate-300")}
                            >
                              <span className="block text-[13px] font-semibold text-slate-900">{t(MODE_KEYS[option].label)}</span>
                              <span className="block text-[11px] text-slate-500">{t(MODE_KEYS[option].hint)}</span>
                            </button>
                          ))}
                      </div>
                    </FormItem>
                  )} />
                  {mode === "COVER" && (
                    <FormField control={form.control} name="absentId" render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("schedule.coverage.whoIsAway")}</FormLabel>
                        <Select value={field.value || undefined} onValueChange={field.onChange}>
                          <FormControl><SelectTrigger><SelectValue placeholder={t("schedule.coverage.chooseColleague")} /></SelectTrigger></FormControl>
                          <SelectContent>{colleagues.map((c) => <SelectItem key={c.id} value={c.id}>{personName(c)}</SelectItem>)}</SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )} />
                  )}
                  <FormField control={form.control} name="coveringId" render={({ field }) => (
                    <FormItem>
                      <FormLabel>{mode === "ABSENCE" ? t("schedule.coverage.whoCoversYou") : t("schedule.coverage.coveringClinician")}</FormLabel>
                      <Select value={field.value || undefined} onValueChange={field.onChange}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue placeholder={colleagues.length || mode !== "ABSENCE" ? t("schedule.coverage.chooseClinician") : t("schedule.coverage.noColleague")} />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {mode !== "ABSENCE" && <SelectItem value={currentUser.id}>{t("schedule.coverage.meWithName", { name: currentUser.name })}</SelectItem>}
                          {colleagues.filter((c) => c.id !== watchedAbsent).map((c) => <SelectItem key={c.id} value={c.id}>{personName(c)}</SelectItem>)}
                        </SelectContent>
                      </Select>
                      <FormDescription>{colleagues.length === 0 ? t("schedule.coverage.coverHint") : t("schedule.coverage.coverActiveHint")}</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <FormField control={form.control} name="startsAt" render={({ field }) => (
                      <FormItem><FormLabel>{t("schedule.coverage.starts")}</FormLabel><FormControl><Input {...field} type="datetime-local" /></FormControl><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="endsAt" render={({ field }) => (
                      <FormItem><FormLabel>{t("schedule.coverage.ends")}</FormLabel><FormControl><Input {...field} type="datetime-local" /></FormControl><FormMessage /></FormItem>
                    )} />
                  </div>
                  {stats.nextGap && (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{t("schedule.coverage.prefilled")}</p>
                  )}
                  <DialogFooter>
                    <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>{t("schedule.sessions.cancel")}</Button>
                    <Button type="submit" loading={form.formState.isSubmitting}>{t("schedule.coverage.saveCoverage")}</Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        }
      />

      <KpiGrid>
        <KpiCell
          label={t("schedule.coverage.kpi.onCallLabel")}
          value={
            stats.onCallNow.length === 0
              ? t("schedule.coverage.kpi.nobody")
              : stats.onCallNow.length === 1
                ? personName(stats.onCallNow[0].covering)
                : t("schedule.coverage.kpi.clinicians", { count: stats.onCallNow.length })
          }
          tone={stats.onCallNow.length === 0 ? "danger" : undefined}
          hint={stats.onCallNow[0] ? t("schedule.coverage.kpi.untilTime", { time: format(new Date(stats.onCallNow[0].endsAt), t("schedule.dates.weekdayClock"), { locale: dfLocale }) }) : t("schedule.coverage.kpi.noOwner")}
          icon={<ShieldCheck size={15} aria-hidden />}
        />
        <KpiCell
          label={t("schedule.coverage.kpi.coverage")}
          value={stats.coveredPct}
          unit="%"
          tone={stats.coveredPct < 100 ? "warning" : undefined}
          hint={t("schedule.coverage.kpi.uncoveredHours", { hours: stats.gapHours })}
        />
        <KpiCell
          label={t("schedule.coverage.kpi.nextGap")}
          value={stats.nextGap ? weekdayClock(stats.nextGap[0]) : t("schedule.coverage.kpi.none")}
          tone={stats.nextGap ? "warning" : undefined}
          hint={stats.nextGap ? t("schedule.coverage.kpi.lasts", { duration: elapsed(stats.nextGap[0], stats.nextGap[1]) }) : t("schedule.coverage.kpi.fullyCovered")}
        />
        <KpiCell label={t("schedule.coverage.kpi.upcomingShifts")} value={stats.upcoming} hint={t("schedule.coverage.kpi.upcomingHint")} icon={<CalendarClock size={15} aria-hidden />} />
      </KpiGrid>

      {/* Rota */}
      <Panel
        title={t("schedule.coverage.rota.title")}
        description={`${format(windowStart, t("schedule.dates.monthDay"), { locale: dfLocale })} – ${format(windowEnd - 1, t("schedule.dates.monthDay"), { locale: dfLocale })}`}
        action={
          <span className="flex items-center gap-3 text-[11px] text-slate-500">
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-3 rounded-sm bg-teal-500" /> {t("schedule.coverage.rota.legendOnCall")}</span>
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-3 rounded-sm bg-indigo-500" /> {t("schedule.coverage.rota.legendLeave")}</span>
            <span className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-3 rounded-sm bg-[repeating-linear-gradient(135deg,#fca5a5_0_3px,#fee2e2_3px_6px)]" /> {t("schedule.coverage.rota.legendUncovered")}</span>
          </span>
        }
      >
        <div className="overflow-x-auto">
          <div className="min-w-[720px]">
            <div className="grid grid-cols-[160px_minmax(0,1fr)]">
              <span />
              <div className="grid grid-cols-7 border-b border-slate-100 pb-2">
                {Array.from({ length: RANGE_DAYS }, (_, index) => {
                  const day = addDays(windowStart, index);
                  const today = isSameDay(day, now);
                  return (
                    <span key={index} className={cn("text-center text-[11px]", today ? "font-semibold text-slate-900" : "text-slate-500")}>
                      {today ? t("schedule.coverage.rota.today") : format(day, "EEE d", { locale: dfLocale })}
                    </span>
                  );
                })}
              </div>
            </div>

            {[...rota.rows.map((row) => ({ key: row.name, label: row.name, kind: "person" as const, row })), { key: "gaps", label: t("schedule.coverage.rota.uncovered"), kind: "gaps" as const, row: null }].map((entry) => (
              <div key={entry.key} className="grid grid-cols-[160px_minmax(0,1fr)] items-center border-b border-slate-100 last:border-0">
                <span className={cn("flex items-center gap-2 truncate py-3 pe-3 text-[13px]", entry.kind === "gaps" ? "font-medium text-red-700" : "font-medium text-slate-800")}>
                  {entry.kind === "person" ? <PatientAvatar name={entry.label} /> : <AlertTriangle size={14} aria-hidden />}
                  <span className="truncate">{entry.label}</span>
                </span>
                <div className="relative h-11">
                  <div aria-hidden className="absolute inset-0 grid grid-cols-7">
                    {Array.from({ length: RANGE_DAYS }, (_, index) => <span key={index} className="border-s border-dashed border-slate-100 first:border-0" />)}
                  </div>
                  {entry.kind === "person"
                    ? entry.row!.shifts.map((shift) => (
                        <span
                          key={shift.id}
                          title={shiftTitle(shift)}
                          className={cn("absolute top-2.5 h-6 rounded-md shadow-sm", TYPE_META[shift.type].bar)}
                          style={position(+new Date(shift.startsAt), +new Date(shift.endsAt))}
                        />
                      ))
                    : rota.gaps.map(([start, end]) => (
                        <span
                          key={start}
                          title={t("schedule.coverage.rota.uncoveredTitle", { start: weekdayClock(start), end: weekdayClock(end) })}
                          className="absolute top-2.5 h-6 rounded-md bg-[repeating-linear-gradient(135deg,#fca5a5_0_4px,#fee2e2_4px_8px)] ring-1 ring-inset ring-red-200"
                          style={position(start, end)}
                        />
                      ))}
                  {now >= windowStart && now < windowEnd && (
                    <span aria-hidden className="absolute inset-y-0 w-px bg-slate-900" style={{ left: `${((now - windowStart) / (windowEnd - windowStart)) * 100}%` }} />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        {rota.rows.length === 0 && <p className="mt-3 text-sm text-slate-500">{t("schedule.coverage.rota.empty")}</p>}
      </Panel>

      {/* Shift list */}
      <Panel
        title={t("schedule.coverage.shifts.title")}
        description={view === "upcoming" ? t("schedule.coverage.shifts.upcomingDescription") : t("schedule.coverage.shifts.pastDescription")}
        flush
        action={
          <Segmented
            label={t("schedule.coverage.shifts.label")}
            value={view}
            onChange={setView}
            options={[
              { value: "upcoming", label: t("schedule.coverage.shifts.view.upcoming") },
              { value: "past", label: t("schedule.coverage.shifts.view.past") },
            ]}
          />
        }
      >
        {list.length === 0 ? (
          <div className="px-5 pb-5">
            <ChartEmpty
              title={view === "upcoming" ? t("schedule.coverage.shifts.emptyUpcoming") : t("schedule.coverage.shifts.emptyPast")}
              hint={canEdit ? t("schedule.coverage.shifts.emptyHintCanEdit") : t("schedule.coverage.shifts.emptyHintReadOnly")}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-slate-50/60">
                <tr className="border-y border-slate-100 text-start text-xs text-slate-500">
                  <th scope="col" className="py-2.5 ps-5 pe-3 font-medium">{t("schedule.coverage.shifts.covering")}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">{t("schedule.coverage.shifts.type")}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">{t("schedule.coverage.shifts.window")}</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">{t("schedule.coverage.shifts.duration")}</th>
                  <th scope="col" className="px-3 py-2.5 text-end font-medium">{t("schedule.coverage.shifts.status")}</th>
                  <th scope="col" className="py-2.5 ps-1 pe-5"><span className="sr-only">{t("schedule.coverage.shifts.cancelHeader")}</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.map((shift) => {
                  const state = status(shift);
                  return (
                    <tr key={shift.id} className="transition-colors hover:bg-slate-50/70">
                      <td className="py-3 ps-5 pe-3">
                        <span className="flex items-center gap-3">
                          <PatientAvatar name={personName(shift.covering)} />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-slate-900">
                              {personName(shift.covering)}
                              {shift.covering.id === currentUser.id && <span className="ms-1.5 text-xs font-normal text-slate-500">{t("schedule.coverage.shifts.you")}</span>}
                            </span>
                            <span className="block text-xs text-slate-500">
                              {shift.absent
                                ? shift.absent.id === currentUser.id
                                  ? t("schedule.coverage.shifts.coveringYourAbsence")
                                  : t("schedule.coverage.shifts.forPerson", { name: personName(shift.absent) })
                                : t("schedule.coverage.shifts.generalOnCall")}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-3"><Badge variant={TYPE_META[shift.type].variant}>{t(TYPE_META[shift.type].label)}</Badge></td>
                      <td className="tabular px-3 py-3 text-xs text-slate-600">
                        {dayTime(new Date(shift.startsAt))} – {format(new Date(shift.endsAt), isSameDay(new Date(shift.startsAt), new Date(shift.endsAt)) ? t("schedule.dates.clock") : t("schedule.dates.dayTime"), { locale: dfLocale })}
                      </td>
                      <td className="tabular px-3 py-3 text-xs text-slate-600">{elapsed(new Date(shift.startsAt), new Date(shift.endsAt))}</td>
                      <td className="px-3 py-3 text-end">
                        {state === "live" ? (
                          <Badge variant="success" dot>{t("schedule.coverage.shifts.liveNow")}</Badge>
                        ) : state === "upcoming" ? (
                          <span className="text-xs text-slate-500">{t("schedule.coverage.shifts.startsIn", { time: formatDistanceStrict(new Date(shift.startsAt), now, { addSuffix: true, locale: dfLocale }) })}</span>
                        ) : (
                          <Badge>{t("schedule.coverage.shifts.ended")}</Badge>
                        )}
                      </td>
                      <td className="py-3 ps-1 pe-5 text-end">
                        {canCancel(shift) && (
                          <Button variant="ghost" size="icon-sm" aria-label={t("schedule.coverage.shifts.cancelAria")} loading={cancellingId === shift.id} onClick={() => void cancel(shift)}>
                            <Trash2 size={14} aria-hidden />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
