"use client";

import { useMemo, useState } from "react";
import { format, formatDistanceStrict } from "date-fns";
import { toast } from "sonner";
import { CalendarOff, Clock3, Plus, ShieldCheck, Trash2 } from "lucide-react";
import type { AvailabilityPeriod, AvailabilityPeriodInput, AvailabilityRule, AvailabilityView as AvailabilityResponse } from "@/lib/api/psychologist-types";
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
  kindLabel,
  rulesByWeekday,
  WEEKDAYS,
  weekdayName,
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
import { errorMessage, unwrapped } from "@/lib/api/action-result";
import { cn } from "@/lib/utils";

type Data = AvailabilityResponse["data"];

const toLocalInput = (ms: number) => format(ms, "yyyy-MM-dd'T'HH:mm");
const EMPTY_FORM = (now: number): PeriodForm => ({ kind: "LEAVE", startsAt: toLocalInput(now), endsAt: toLocalInput(now + 7 * 24 * 3_600_000), note: "" });

/**
 * The clinician's own availability: planned absences (leave, travel, unavailable) and weekly hours. An active absence is
 * what keeps SOS and urgent alerts from being sent to someone who cannot answer: they go to a colleague or the cover.
 */
export function AvailabilityView({ initial }: { initial: Data }) {
  const now = useNow();
  const [periods, setPeriods] = useState<AvailabilityPeriod[]>(initial.periods);
  const [rules, setRules] = useState<AvailabilityRule[]>(initial.rules);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<PeriodForm>(() => EMPTY_FORM(Date.now()));
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<AvailabilityPeriodInput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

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
      toast.success("Absence saved. Alerts will go to your cover or a colleague while you are away.");
    } catch (failure) {
      // Booked sessions inside the absence: they are not moved for you, so ask before going on.
      if (affectsSessions(failure)) setConfirm(input);
      else setError(errorMessage(failure, "Unable to save this absence."));
    } finally {
      setSaving(false);
    }
  };

  const submit = () => {
    const built = buildPeriodInput(form, browserTimezone());
    if (!built.ok) return setError(built.error);
    void save(built.input);
  };

  const cancel = async (period: AvailabilityPeriod) => {
    setCancelling(period.id);
    try {
      await unwrapped(cancelAvailabilityPeriodAction)(period.id);
      setPeriods((list) => list.filter((p) => p.id !== period.id));
      toast.success("Absence cancelled");
    } catch (failure) {
      toast.error(errorMessage(failure, "Unable to cancel this absence."));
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
      toast.success("Weekly hours saved");
    } catch (failure) {
      toast.error(errorMessage(failure, "Unable to save these hours."));
    } finally {
      setAddingRule(false);
    }
  };
  const removeRule = async (id: string) => {
    try {
      await unwrapped(deleteAvailabilityRuleAction)(id);
      setRules((list) => list.filter((r) => r.id !== id));
    } catch (failure) {
      toast.error(errorMessage(failure, "Unable to remove these hours."));
    }
  };

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Practice"
        title="My availability"
        description="Declare leave and travel so urgent alerts and SOS never wait on someone who cannot answer."
        action={
          <Dialog open={open} onOpenChange={openDialog}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus size={14} aria-hidden /> Add an absence</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Add an absence</DialogTitle>
                <DialogDescription>While it lasts, SOS and urgent alerts for your patients go to your cover or to another clinician of their care team. If nobody is available, the SynQ team is alerted.</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="absence-kind">Type</Label>
                  <Select value={form.kind} onValueChange={(value) => setForm({ ...form, kind: value as AbsenceKind })}>
                    <SelectTrigger id="absence-kind"><SelectValue /></SelectTrigger>
                    <SelectContent>{ABSENCE_KINDS.map((k) => <SelectItem key={k.value} value={k.value}>{k.label} · {k.hint}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="absence-start">Starts</Label>
                    <Input id="absence-start" type="datetime-local" value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="absence-end">Ends</Label>
                    <Input id="absence-end" type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="absence-note">Private note (optional)</Label>
                  <Textarea id="absence-note" rows={2} maxLength={500} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Visible to you and the SynQ team only. No clinical content." />
                </div>
                {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
                {confirm && (
                  <div role="alert" className="space-y-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    <p>Sessions are booked during this absence. They are not moved for you: reschedule them yourself.</p>
                    <Button type="button" size="sm" variant="outline" loading={saving} onClick={() => void save({ ...confirm, acknowledgeAffectedSessions: true })}>Save anyway</Button>
                  </div>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
                <Button type="button" loading={saving} onClick={submit}>Save absence</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <KpiGrid>
        <KpiCell
          label="Right now"
          value={current ? "Away" : "Available"}
          tone={current ? "warning" : undefined}
          hint={current ? `${kindLabel(current.kind)} until ${format(new Date(current.endsAt), "EEE MMM d, HH:mm")}` : "Alerts reach you first"}
          icon={current ? <CalendarOff size={15} aria-hidden /> : <ShieldCheck size={15} aria-hidden />}
        />
        <KpiCell label="Planned absences" value={absences.length} hint="Current and upcoming" />
      </KpiGrid>

      <Panel title="Absences" description="Current and upcoming" flush>
        {absences.length === 0 ? (
          <div className="px-5 pb-5"><ChartEmpty title="No absence planned" hint="Add one before you leave so your patients' alerts are routed to someone else." /></div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {absences.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-900">
                    <Badge variant={+new Date(p.startsAt) <= now ? "warning" : "info"}>{kindLabel(p.kind)}</Badge>
                    <span className="tabular">{format(new Date(p.startsAt), "EEE MMM d, HH:mm")} – {format(new Date(p.endsAt), "EEE MMM d, HH:mm")}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{formatDistanceStrict(new Date(p.endsAt), new Date(p.startsAt))}{p.note ? ` · ${p.note}` : ""}</p>
                </div>
                <Button variant="ghost" size="icon-sm" aria-label={`Cancel this ${kindLabel(p.kind).toLowerCase()} absence`} loading={cancelling === p.id} onClick={() => void cancel(p)}>
                  <Trash2 size={14} aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Weekly hours" description={`Your usual working windows (${ruleZone})`}>
        {days.length === 0 ? (
          <p className="text-sm text-slate-500">No weekly hours set yet.</p>
        ) : (
          <ul className="space-y-2">
            {days.map((day) => (
              <li key={day.weekday} className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="w-28 shrink-0 font-medium text-slate-800">{weekdayName(day.weekday)}</span>
                <span className="flex flex-wrap gap-2">
                  {day.rules.map((r) => (
                    <span key={r.id} className={cn("inline-flex items-center gap-1.5 rounded-md bg-slate-100 py-1 ps-2.5 pe-1 text-xs text-slate-700")}>
                      <Clock3 size={12} aria-hidden /> <span className="tabular">{r.startTime} – {r.endTime}</span>
                      <Button variant="ghost" size="icon-sm" aria-label={`Remove ${weekdayName(r.weekday)} ${r.startTime} – ${r.endTime}`} onClick={() => void removeRule(r.id)}>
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
            <Label htmlFor="rule-day">Day</Label>
            <Select value={rule.weekday} onValueChange={(weekday) => setRule({ ...rule, weekday })}>
              <SelectTrigger id="rule-day" className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>{WEEKDAYS.map((name, index) => <SelectItem key={name} value={String(index + 1)}>{name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="rule-start">From</Label><Input id="rule-start" type="time" className="w-32" value={rule.startTime} onChange={(e) => setRule({ ...rule, startTime: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="rule-end">To</Label><Input id="rule-end" type="time" className="w-32" value={rule.endTime} onChange={(e) => setRule({ ...rule, endTime: e.target.value })} /></div>
          <Button type="button" variant="outline" loading={addingRule} onClick={() => void addRule()}>Add hours</Button>
        </div>
        <p className="mt-3 text-xs text-slate-500">Weekly hours are informational: SOS and urgent alerts are only withheld during a declared absence, never outside working hours.</p>
      </Panel>
    </div>
  );
}
