"use client";

import { useMemo, useState } from "react";
import { format, formatDistanceStrict } from "date-fns";
import { toast } from "sonner";
import { CalendarOff, Clock3, Plus, ShieldCheck, Trash2 } from "lucide-react";
import type { AvailabilityPeriod, AvailabilityPeriodInput, AvailabilityPeriodKind, AvailabilityRule, AvailabilityView as AvailabilityResponse } from "@/lib/api/psychologist-types";
import {
  cancelAvailabilityPeriodAction,
  createAvailabilityPeriodAction,
  createAvailabilityRuleAction,
  deleteAvailabilityRuleAction,
} from "@/features/clinical/actions";
import {
  ABSENCE_KINDS,
  affectsSessions,
  browserTimezone,
  buildPeriodInput,
  isAbsence,
  rulesByWeekday,
  type AbsenceKind,
  type PeriodForm,
} from "@/features/clinical/lib/availability";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { KpiCell, KpiGrid, Panel } from "@/components/layout/Kpi";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { useNow } from "@/hooks/use-now";
import { useI18n } from "@/i18n/I18nProvider";
import { DATE_LOCALES } from "@/i18n/format";
import { LOCALE_META } from "@/i18n/config";
import type { TKey } from "@/i18n/messages";
import { errorMessage, unwrapped } from "@/lib/api/action-result";
import { cn } from "@/lib/utils";

type Data = AvailabilityResponse["data"];

const KIND_KEY: Record<AvailabilityPeriodKind, TKey> = {
  AVAILABLE: "schedule.availability.extraSlot",
  UNAVAILABLE: "overview.clinic.absences.kind.UNAVAILABLE",
  LEAVE: "overview.clinic.absences.kind.LEAVE",
  TRAVEL: "overview.clinic.absences.kind.TRAVEL",
};
const KIND_HINT_KEY: Record<AbsenceKind, TKey> = {
  LEAVE: "schedule.availability.kindHint.LEAVE",
  TRAVEL: "schedule.availability.kindHint.TRAVEL",
  UNAVAILABLE: "schedule.availability.kindHint.UNAVAILABLE",
};
/** ISO weekdays 1 (Monday) to 7 (Sunday). 1 January 2024 was a Monday. */
const WEEKDAY_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const;

const toLocalInput = (ms: number) => format(ms, "yyyy-MM-dd'T'HH:mm");
const EMPTY_FORM = (now: number): PeriodForm => ({ kind: "LEAVE", startsAt: toLocalInput(now), endsAt: toLocalInput(now + 7 * 24 * 3_600_000), note: "" });

/** Capitalised weekday name in the active language, from ISO weekday (1 = Monday). */
const weekdayLabel = (weekday: number, bcp47: string) => {
  const name = new Intl.DateTimeFormat(bcp47, { weekday: "long" }).format(new Date(2024, 0, weekday));
  return name.charAt(0).toLocaleUpperCase(bcp47) + name.slice(1);
};

/**
 * The clinician's own availability: planned absences (leave, travel, unavailable) and weekly hours. An active absence is
 * what keeps SOS and urgent alerts from being sent to someone who cannot answer: they go to a colleague or the cover.
 */
export function AvailabilityView({ initial }: { initial: Data }) {
  const { t, locale } = useI18n();
  const bcp47 = LOCALE_META[locale].bcp47;
  const dfLocale = DATE_LOCALES[locale];
  const now = useNow();
  const [periods, setPeriods] = useState<AvailabilityPeriod[]>(initial.periods);
  const [rules, setRules] = useState<AvailabilityRule[]>(initial.rules);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<PeriodForm>(() => EMPTY_FORM(Date.now()));
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<AvailabilityPeriodInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const kindLabel = (kind: AvailabilityPeriodKind) => t(KIND_KEY[kind]);
  const dayTime = (value: Date) => format(value, t("schedule.dates.dayTime"), { locale: dfLocale });
  const dayName = (weekday: number) => weekdayLabel(weekday, bcp47);

  const absences = useMemo(
    () => periods.filter((p) => isAbsence(p) && !p.cancelledAt && +new Date(p.endsAt) > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [periods, now],
  );
  const current = absences.find((p) => +new Date(p.startsAt) <= now) ?? null;
  const days = useMemo(() => rulesByWeekday(rules), [rules]);

  const openDialog = (next: boolean) => {
    setOpen(next);
    if (next) {
      setForm(EMPTY_FORM(Date.now()));
      setError(null);
      setConfirm(null);
    }
  };

  const save = async (input: AvailabilityPeriodInput) => {
    setSaving(true);
    setError(null);
    try {
      const created = await unwrapped(createAvailabilityPeriodAction)(input);
      setPeriods((list) => [...list, created]);
      setOpen(false);
      setConfirm(null);
      toast.success(t("schedule.availability.toast.saved"));
    } catch (failure) {
      // Booked sessions inside the absence: they are not moved for you, so ask before going on.
      if (affectsSessions(failure)) setConfirm(input);
      else setError(errorMessage(failure, t("schedule.availability.toast.saveFailed")));
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    // Same rules as buildPeriodInput, checked here so every message is translated.
    if (!form.startsAt || !form.endsAt) return setError(t("schedule.availability.validation.missingDates"));
    const start = new Date(form.startsAt);
    const end = new Date(form.endsAt);
    if (Number.isNaN(+start) || Number.isNaN(+end)) return setError(t("schedule.availability.validation.invalidDates"));
    if (+end <= +start) return setError(t("schedule.availability.validation.endBeforeStart"));
    if (+end <= Date.now()) return setError(t("schedule.availability.validation.alreadyOver"));
    const built = buildPeriodInput(form, browserTimezone());
    if (!built.ok) return setError(t("schedule.availability.toast.saveFailed"));
    void save(built.input);
  };

  const cancel = async (period: AvailabilityPeriod) => {
    setCancelling(period.id);
    try {
      await unwrapped(cancelAvailabilityPeriodAction)(period.id);
      setPeriods((list) => list.filter((p) => p.id !== period.id));
      toast.success(t("schedule.availability.toast.cancelled"));
    } catch (failure) {
      toast.error(errorMessage(failure, t("schedule.availability.toast.cancelFailed")));
    } finally {
      setCancelling(null);
    }
  };

  const [rule, setRule] = useState({ weekday: "1", startTime: "09:00", endTime: "17:00" });
  const [addingRule, setAddingRule] = useState(false);
  const ruleZone = rules[0]?.timezone ?? browserTimezone();
  const addRule = async () => {
    setAddingRule(true);
    try {
      const created = await unwrapped(createAvailabilityRuleAction)({ weekday: Number(rule.weekday), startTime: rule.startTime, endTime: rule.endTime, timezone: ruleZone });
      setRules((list) => [...list, created]);
      toast.success(t("schedule.availability.toast.hoursSaved"));
    } catch (failure) {
      toast.error(errorMessage(failure, t("schedule.availability.toast.hoursSaveFailed")));
    } finally {
      setAddingRule(false);
    }
  };
  const removeRule = async (id: string) => {
    try {
      await unwrapped(deleteAvailabilityRuleAction)(id);
      setRules((list) => list.filter((r) => r.id !== id));
    } catch (failure) {
      toast.error(errorMessage(failure, t("schedule.availability.toast.hoursRemoveFailed")));
    }
  };

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow={t("schedule.availability.eyebrow")}
        title={t("schedule.availability.title")}
        description={t("schedule.availability.description")}
        action={
          <Dialog open={open} onOpenChange={openDialog}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus size={14} aria-hidden /> {t("schedule.availability.addAbsence")}</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>{t("schedule.availability.dialogTitle")}</DialogTitle>
                <DialogDescription>{t("schedule.availability.dialogDescription")}</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="absence-kind">{t("schedule.availability.type")}</Label>
                  <Select value={form.kind} onValueChange={(value) => setForm({ ...form, kind: value as AbsenceKind })}>
                    <SelectTrigger id="absence-kind"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ABSENCE_KINDS.map((k) => (
                        <SelectItem key={k.value} value={k.value}>
                          {t("schedule.availability.kindOption", { label: kindLabel(k.value), hint: t(KIND_HINT_KEY[k.value]) })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="absence-start">{t("schedule.availability.starts")}</Label>
                    <Input id="absence-start" type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="absence-end">{t("schedule.availability.ends")}</Label>
                    <Input id="absence-end" type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="absence-note">{t("schedule.availability.privateNote")}</Label>
                  <Textarea id="absence-note" rows={2} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder={t("schedule.availability.notePlaceholder")} />
                </div>
                {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
                {confirm && (
                  <div role="alert" className="space-y-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <p>{t("schedule.availability.sessionsAffected")}</p>
                    <Button type="button" size="sm" variant="outline" loading={saving} onClick={() => void save({ ...confirm, acknowledgeAffectedSessions: true })}>{t("schedule.availability.saveAnyway")}</Button>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("schedule.sessions.cancel")}</Button>
                <Button type="button" loading={saving} onClick={submit}>{t("schedule.availability.saveAbsence")}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <KpiGrid>
        <KpiCell
          label={t("schedule.availability.right.label")}
          value={current ? t("schedule.availability.right.away") : t("schedule.availability.right.available")}
          tone={current ? "warning" : undefined}
          hint={current ? t("schedule.availability.right.until", { kind: kindLabel(current.kind), date: dayTime(new Date(current.endsAt)) }) : t("schedule.availability.right.alertsFirst")}
          icon={current ? <CalendarOff size={15} aria-hidden /> : <ShieldCheck size={15} aria-hidden />}
        />
        <KpiCell label={t("schedule.availability.planned.label")} value={absences.length} hint={t("schedule.availability.planned.hint")} />
      </KpiGrid>

      <Panel title={t("schedule.availability.absencesPanel.title")} description={t("schedule.availability.absencesPanel.description")} flush>
        {absences.length === 0 ? (
          <div className="px-5 pb-5"><ChartEmpty title={t("schedule.availability.absencesPanel.emptyTitle")} hint={t("schedule.availability.absencesPanel.emptyHint")} /></div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {absences.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                    <Badge variant={+new Date(p.startsAt) <= now ? "warning" : "info"}>{kindLabel(p.kind)}</Badge>
                    <span className="tabular">{t("schedule.availability.absencesPanel.range", { from: dayTime(new Date(p.startsAt)), to: dayTime(new Date(p.endsAt)) })}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDistanceStrict(new Date(p.endsAt), new Date(p.startsAt), { locale: dfLocale })}
                    {p.note ? t("schedule.availability.absencesPanel.noteSeparator", { note: p.note }) : ""}
                  </p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label={t("schedule.availability.absencesPanel.cancelAria")} loading={cancelling === p.id} onClick={() => void cancel(p)}>
                  <Trash2 size={14} aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={t("schedule.availability.hoursPanel.title")} description={t("schedule.availability.hoursPanel.description", { zone: ruleZone })}>
        {days.length === 0 ? (
          <p className="text-sm text-slate-500">{t("schedule.availability.hoursPanel.empty")}</p>
        ) : (
          <ul className="space-y-2">
            {days.map((day) => (
              <li key={day.weekday} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="w-28 shrink-0 font-medium text-slate-800">{dayName(day.weekday)}</span>
                <span className="flex flex-wrap gap-2">
                  {day.rules.map((r) => (
                    <span key={r.id} className={cn("inline-flex items-center gap-1.5 rounded-md bg-slate-100 py-1 ps-2.5 pe-1 text-xs text-slate-700")}>
                      <Clock3 size={12} aria-hidden /> <span className="tabular">{r.startTime} – {r.endTime}</span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t("schedule.availability.hoursPanel.removeAria", { day: dayName(r.weekday), start: r.startTime, end: r.endTime })}
                        onClick={() => void removeRule(r.id)}
                      >
                        <Trash2 size={12} aria-hidden />
                      </Button>
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-4">
          <div className="space-y-1.5">
            <Label htmlFor="rule-day">{t("schedule.availability.hoursPanel.day")}</Label>
            <Select value={rule.weekday} onValueChange={(weekday) => setRule({ ...rule, weekday })}>
              <SelectTrigger id="rule-day" className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>{WEEKDAY_NUMBERS.map((weekday) => <SelectItem key={weekday} value={String(weekday)}>{dayName(weekday)}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="rule-start">{t("schedule.availability.hoursPanel.from")}</Label><Input id="rule-start" type="time" className="w-32" value={rule.startTime} onChange={(e) => setRule({ ...rule, startTime: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="rule-end">{t("schedule.availability.hoursPanel.to")}</Label><Input id="rule-end" type="time" className="w-32" value={rule.endTime} onChange={(e) => setRule({ ...rule, endTime: e.target.value })} /></div>
          <Button type="button" variant="outline" loading={addingRule} onClick={() => void addRule()}>{t("schedule.availability.hoursPanel.add")}</Button>
        </div>
        <p className="mt-3 text-xs text-slate-500">{t("schedule.availability.hoursPanel.note")}</p>
      </Panel>
    </div>
  );
}
