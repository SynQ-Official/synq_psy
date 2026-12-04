"use client";

import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { format } from "date-fns";
import { Activity, AlertTriangle, Check, FileText, HeartPulse, MessageSquareText, Pill, Plus, Save, Send, ShieldCheck, Target } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { ClinicianRole, ConfirmedDiagnosis, ExerciseAssignment, FocusGoal, Medication, RelapseSignature, SafetyPlanInstructions, SecureMessagesResponse, ThresholdItem, TimelineEvent } from "@/lib/api/psychologist";
import { assignExerciseAction, createGoalAction, createMedicationAction, createRelapseSignatureAction, createTimelineEventAction, reviseDiagnosisAction, sendMessageAction, updateMedicationAction, updateRelapseSignatureAction, updateSafetyPlanAction, updateThresholdsAction } from "@/features/clinical/actions";
import { adoptSafetyPlan, canEditSafetyPlan, safetyPlanPayload } from "@/features/patients/lib/safety-plan";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { errorMessage, unwrapped } from "@/lib/api/action-result";
import { useI18n } from "@/i18n/I18nProvider";
import type { TKey } from "@/i18n/messages";
import { DATE_LOCALES } from "@/i18n/format";

type Translate = ReturnType<typeof useI18n>["t"];

/** Label lookup for API enums: a known value is translated, an unknown one is shown as it arrived. */
function labelFor(keys: Record<string, TKey | undefined>, value: string, t: Translate) {
  const key = keys[value];
  return key ? t(key) : value;
}

const RISK_KEYS: Record<string, TKey | undefined> = { CRITICAL: "common.risk.CRITICAL", HIGH: "common.risk.HIGH", MODERATE: "common.risk.MODERATE", LOW: "common.risk.LOW" };
const METRIC_KEYS: Record<string, TKey | undefined> = {
  DRIFT_SCORE: "patientProfile.clinical.thresholds.metrics.DRIFT_SCORE",
  SLEEP_HOURS_DROP: "patientProfile.clinical.thresholds.metrics.SLEEP_HOURS_DROP",
  CHECKIN_MISSED_DAYS: "patientProfile.clinical.thresholds.metrics.CHECKIN_MISSED_DAYS",
  MOOD_LOW: "patientProfile.clinical.thresholds.metrics.MOOD_LOW",
  ANXIETY_HIGH: "patientProfile.clinical.thresholds.metrics.ANXIETY_HIGH",
  MEDICATION_MISSED_DOSES: "patientProfile.clinical.thresholds.metrics.MEDICATION_MISSED_DOSES",
};
const SOURCE_KEYS: Record<string, TKey | undefined> = { PATIENT: "patientProfile.clinical.sources.PATIENT", CLINICIAN: "patientProfile.clinical.sources.CLINICIAN" };
const SENDER_KEYS: Record<string, TKey | undefined> = {
  CLINICIAN: "patientProfile.clinical.messages.senderRoles.CLINICIAN",
  PATIENT: "patientProfile.clinical.messages.senderRoles.PATIENT",
};

function Panel({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return <section className="dashboard-card p-5"><div className="mb-5 flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#f0fdfa] text-[#0f766e]">{icon}</span><div><h2 className="font-semibold text-[#0f172a]">{title}</h2><p className="mt-1 text-xs text-[#64748b]">{description}</p></div></div>{children}</section>;
}

function FormDialog({ open, onOpenChange, title, description, trigger, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; trigger: ReactNode; children: ReactNode }) {
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogTrigger asChild>{trigger}</DialogTrigger><DialogContent><DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{description}</DialogDescription></DialogHeader>{children}</DialogContent></Dialog>;
}

function buildThresholdSchema(t: Translate) {
  return z.object({
    metric: z.enum(["DRIFT_SCORE", "SLEEP_HOURS_DROP", "CHECKIN_MISSED_DAYS", "MOOD_LOW", "ANXIETY_HIGH", "MEDICATION_MISSED_DOSES"]),
    value: z.coerce.number<number>().min(0, t("patientProfile.clinical.thresholds.negative")),
  });
}
type ThresholdValues = z.infer<ReturnType<typeof buildThresholdSchema>>;
const thresholdDefaults: ThresholdValues = { metric: "DRIFT_SCORE", value: 0.65 };

export function ThresholdsPanel({ patientId, initialThresholds, canEdit }: { patientId: string; initialThresholds: ThresholdItem[]; canEdit: boolean }) {
  const { t } = useI18n();
  const schema = useMemo(() => buildThresholdSchema(t), [t]);
  const [thresholds, setThresholds] = useState(initialThresholds);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const form = useForm<ThresholdValues>({ resolver: zodResolver(schema), defaultValues: thresholdDefaults });
  const save = form.handleSubmit(async (values) => { setSaving(true); try { const result = await unwrapped(updateThresholdsAction)(patientId, [...thresholds.filter((item) => item.metric !== values.metric), { metric: values.metric, value: values.value, windowDays: 7, severity: "HIGH", isActive: true }]); setThresholds(result.data); setOpen(false); form.reset(thresholdDefaults); toast.success(t("patientProfile.clinical.thresholds.saved")); } catch (error) { toast.error(errorMessage(error, t("patientProfile.clinical.thresholds.failed"))); } finally { setSaving(false); } });
  return <Panel icon={<AlertTriangle size={17} />} title={t("patientProfile.clinical.thresholds.title")} description={t("patientProfile.clinical.thresholds.description")}><div className="space-y-2">{thresholds.map((item) => <div key={item.metric} className="flex items-center justify-between gap-3 rounded-xl bg-[#f8fafc] p-3 text-sm"><span className="text-[#334155]">{labelFor(METRIC_KEYS, item.metric, t)}</span><span className="font-semibold text-[#0f172a]">{item.value} · {t("patientProfile.clinical.thresholds.windowDays", { days: item.windowDays })}</span><Badge variant="info">{labelFor(RISK_KEYS, item.severity, t)}</Badge></div>)}{thresholds.length === 0 && <p className="text-sm text-[#64748b]">{t("patientProfile.clinical.thresholds.empty")}</p>}</div>{canEdit && <FormDialog open={open} onOpenChange={(value) => { setOpen(value); if (value) form.reset(thresholdDefaults); }} title={t("patientProfile.clinical.thresholds.addTitle")} description={t("patientProfile.clinical.thresholds.addDescription")} trigger={<Button size="sm" className="mt-4"><Plus size={14} />{t("patientProfile.clinical.thresholds.addButton")}</Button>}><Form {...form}><form onSubmit={save} className="space-y-4"><FormField control={form.control} name="metric" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.thresholds.metric")}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="DRIFT_SCORE">{t("patientProfile.clinical.thresholds.metrics.DRIFT_SCORE")}</SelectItem><SelectItem value="SLEEP_HOURS_DROP">{t("patientProfile.clinical.thresholds.metrics.SLEEP_HOURS_DROP")}</SelectItem><SelectItem value="CHECKIN_MISSED_DAYS">{t("patientProfile.clinical.thresholds.metrics.CHECKIN_MISSED_DAYS")}</SelectItem><SelectItem value="MOOD_LOW">{t("patientProfile.clinical.thresholds.metrics.MOOD_LOW")}</SelectItem><SelectItem value="ANXIETY_HIGH">{t("patientProfile.clinical.thresholds.metrics.ANXIETY_HIGH")}</SelectItem><SelectItem value="MEDICATION_MISSED_DOSES">{t("patientProfile.clinical.thresholds.metrics.MEDICATION_MISSED_DOSES")}</SelectItem></SelectContent></Select><FormMessage /></FormItem>} /><FormField control={form.control} name="value" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.thresholds.value")}</FormLabel><FormControl><Input {...field} type="number" step="0.01" /></FormControl><FormMessage /></FormItem>} /><DialogFooter><Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("patientProfile.clinical.cancel")}</Button><Button type="submit" disabled={saving}><Save size={15} />{saving ? t("patientProfile.clinical.saving") : t("patientProfile.clinical.thresholds.save")}</Button></DialogFooter></form></Form></FormDialog>}</Panel>;
}

function buildRelapseSchema(t: Translate) {
  return z.object({
    label: z.string().trim().min(2, t("patientProfile.clinical.relapse.labelRequired")),
    description: z.string().trim().max(1000, t("patientProfile.clinical.relapse.descriptionMax")),
  });
}
type RelapseValues = z.infer<ReturnType<typeof buildRelapseSchema>>;
const relapseDefaults: RelapseValues = { label: "", description: "" };

export function RelapseSignaturesPanel({ patientId, initialSignatures }: { patientId: string; initialSignatures: RelapseSignature[] }) {
  const { t } = useI18n();
  const schema = useMemo(() => buildRelapseSchema(t), [t]);
  const [signatures, setSignatures] = useState(initialSignatures);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const form = useForm<RelapseValues>({ resolver: zodResolver(schema), defaultValues: relapseDefaults });
  const add = form.handleSubmit(async (values) => { setSaving(true); try { const result = await unwrapped(createRelapseSignatureAction)(patientId, { ...values, keywords: [], source: "CLINICIAN", isActive: true }); setSignatures((current) => [result, ...current]); setOpen(false); form.reset(relapseDefaults); toast.success(t("patientProfile.clinical.relapse.saved")); } catch (error) { toast.error(errorMessage(error, t("patientProfile.clinical.relapse.addFailed"))); } finally { setSaving(false); } });
  const toggle = async (signature: RelapseSignature) => { try { const result = await unwrapped(updateRelapseSignatureAction)(patientId, signature.id, { isActive: !signature.isActive }); setSignatures((current) => current.map((item) => item.id === signature.id ? result : item)); } catch (error) { toast.error(errorMessage(error, t("patientProfile.clinical.relapse.updateFailed"))); } };
  return <Panel icon={<ShieldCheck size={17} />} title={t("patientProfile.clinical.relapse.title")} description={t("patientProfile.clinical.relapse.description")}><div className="space-y-3">{signatures.map((signature) => <div key={signature.id} className="rounded-xl border border-[#e2e8f0] p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-[#0f172a]">{signature.label}</p><p className="mt-1 text-sm text-[#64748b]">{signature.description || t("patientProfile.clinical.relapse.noDescription")}</p></div><Button variant="ghost" size="sm" onClick={() => void toggle(signature)}>{signature.isActive ? t("patientProfile.clinical.relapse.deactivate") : t("patientProfile.clinical.relapse.activate")}</Button></div><div className="mt-3 flex flex-wrap gap-2"><Badge variant={signature.source === "PATIENT" ? "info" : "default"}>{labelFor(SOURCE_KEYS, signature.source, t)}</Badge><Badge variant={signature.hits?.length ? "warning" : "default"}>{t("patientProfile.clinical.relapse.detections", { count: signature.hits?.length || 0 })}</Badge></div></div>)}{signatures.length === 0 && <p className="text-sm text-[#64748b]">{t("patientProfile.clinical.relapse.empty")}</p>}</div><FormDialog open={open} onOpenChange={(value) => { setOpen(value); if (value) form.reset(relapseDefaults); }} title={t("patientProfile.clinical.relapse.addTitle")} description={t("patientProfile.clinical.relapse.addDescription")} trigger={<Button size="sm" className="mt-4"><Plus size={14} />{t("patientProfile.clinical.relapse.addButton")}</Button>}><Form {...form}><form onSubmit={add} className="space-y-4"><FormField control={form.control} name="label" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.relapse.label")}</FormLabel><FormControl><Input {...field} placeholder={t("patientProfile.clinical.relapse.labelPlaceholder")} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="description" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.relapse.descriptionLabel")} <span className="font-normal text-[#64748b]">{t("patientProfile.clinical.optional")}</span></FormLabel><FormControl><Textarea {...field} rows={4} placeholder={t("patientProfile.clinical.relapse.descriptionPlaceholder")} /></FormControl><FormMessage /></FormItem>} /><DialogFooter><Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("patientProfile.clinical.cancel")}</Button><Button type="submit" disabled={saving}><Plus size={15} />{saving ? t("patientProfile.clinical.adding") : t("patientProfile.clinical.relapse.addButton")}</Button></DialogFooter></form></Form></FormDialog></Panel>;
}

function buildMedicationSchema(t: Translate) {
  return z.object({
    name: z.string().trim().min(2, t("patientProfile.clinical.medication.nameRequired")),
    dosage: z.string().trim().optional(),
    frequency: z.string().trim().optional(),
    instructions: z.string().trim().max(2000).optional(),
    startDate: z.string().min(1, t("patientProfile.clinical.medication.startRequired")),
  });
}
type MedicationValues = z.infer<ReturnType<typeof buildMedicationSchema>>;
const medicationDefaults: MedicationValues = { name: "", dosage: "", frequency: "", instructions: "", startDate: "" };

export function MedicationsPanel({ patientId, initialMedications, canEdit }: { patientId: string; initialMedications: Medication[]; canEdit: boolean }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const schema = useMemo(() => buildMedicationSchema(t), [t]);
  const [medications, setMedications] = useState(initialMedications);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const form = useForm<MedicationValues>({ resolver: zodResolver(schema), defaultValues: medicationDefaults });
  const create = form.handleSubmit(async (values) => { setSaving(true); try { const result = await unwrapped(createMedicationAction)(patientId, { ...values, dosage: values.dosage || null, frequency: values.frequency || null, instructions: values.instructions || null, endDate: null }); setMedications((current) => [result, ...current]); setOpen(false); form.reset(medicationDefaults); toast.success(t("patientProfile.clinical.medication.added")); } catch (error) { toast.error(errorMessage(error, t("patientProfile.clinical.medication.addFailed"))); } finally { setSaving(false); } });
  const setActive = async (medication: Medication) => { try { const next = !medication.isActive; const result = await unwrapped(updateMedicationAction)(patientId, medication.id, next ? { isActive: true } : { isActive: false, endDate: new Date().toISOString() }); setMedications((current) => current.map((item) => item.id === medication.id ? { ...item, ...result } : item)); toast.success(next ? t("patientProfile.clinical.medication.resumed") : t("patientProfile.clinical.medication.stopped")); } catch (error) { toast.error(errorMessage(error, t("patientProfile.clinical.medication.updateFailed"))); } };
  return <Panel icon={<Pill size={17} />} title={t("patientProfile.clinical.medication.title")} description={t("patientProfile.clinical.medication.description")}><div className="space-y-2">{medications.map((medication) => <div key={medication.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#f8fafc] p-3"><div><p className="font-semibold text-[#0f172a]">{medication.name} {medication.dosage || ""}</p><p className="text-xs text-[#64748b]">{medication.frequency || t("patientProfile.clinical.medication.noFrequency")} · {t("patientProfile.clinical.medication.since", { date: format(new Date(medication.startDate), "P", { locale: dateLocale }) })}</p></div><div className="flex items-center gap-2"><Badge variant={medication.isActive ? "success" : "default"}>{medication.isActive ? t("patientProfile.clinical.medication.badgeActive") : t("patientProfile.clinical.medication.badgeStopped")}</Badge>{canEdit && <Button variant="ghost" size="sm" onClick={() => void setActive(medication)}>{medication.isActive ? t("patientProfile.clinical.medication.stop") : t("patientProfile.clinical.medication.resume")}</Button>}</div></div>)}{medications.length === 0 && <p className="text-sm text-[#64748b]">{t("patientProfile.clinical.medication.empty")}</p>}</div>{canEdit && <FormDialog open={open} onOpenChange={(value) => { setOpen(value); if (value) form.reset(medicationDefaults); }} title={t("patientProfile.clinical.medication.addTitle")} description={t("patientProfile.clinical.medication.addDescription")} trigger={<Button size="sm" className="mt-4"><Plus size={14} />{t("patientProfile.clinical.medication.addButton")}</Button>}><Form {...form}><form onSubmit={create} className="grid gap-4 sm:grid-cols-2"><FormField control={form.control} name="name" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.medication.name")}</FormLabel><FormControl><Input {...field} placeholder={t("patientProfile.clinical.medication.namePlaceholder")} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="dosage" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.medication.dosage")}</FormLabel><FormControl><Input {...field} placeholder={t("patientProfile.clinical.medication.optionalPlaceholder")} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="frequency" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.medication.frequency")}</FormLabel><FormControl><Input {...field} placeholder={t("patientProfile.clinical.medication.optionalPlaceholder")} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="startDate" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.medication.startDate")}</FormLabel><FormControl><Input {...field} type="date" /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="instructions" render={({ field }) => <FormItem className="sm:col-span-2"><FormLabel>{t("patientProfile.clinical.medication.instructions")} <span className="font-normal text-[#64748b]">{t("patientProfile.clinical.optional")}</span></FormLabel><FormControl><Textarea {...field} rows={4} /></FormControl><FormMessage /></FormItem>} /><DialogFooter className="sm:col-span-2"><Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("patientProfile.clinical.cancel")}</Button><Button type="submit" disabled={saving}><Plus size={15} />{saving ? t("patientProfile.clinical.adding") : t("patientProfile.clinical.medication.addButton")}</Button></DialogFooter></form></Form></FormDialog>}</Panel>;
}

function buildTimelineSchema(t: Translate) {
  return z.object({
    title: z.string().trim().min(2, t("patientProfile.clinical.timeline.titleRequired")),
    details: z.string().trim().max(2000, t("patientProfile.clinical.timeline.detailsMax")).optional(),
    occurredAt: z.string().min(1, t("patientProfile.clinical.timeline.dateRequired")),
  });
}
type TimelineValues = z.infer<ReturnType<typeof buildTimelineSchema>>;
const timelineDefaults: TimelineValues = { title: "", details: "", occurredAt: "" };

export function TimelinePanel({ patientId, events: initialEvents }: { patientId: string; events: TimelineEvent[] }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const schema = useMemo(() => buildTimelineSchema(t), [t]);
  const [events, setEvents] = useState(initialEvents);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const form = useForm<TimelineValues>({ resolver: zodResolver(schema), defaultValues: timelineDefaults });
  const add = form.handleSubmit(async (values) => { setSaving(true); try { const result = await unwrapped(createTimelineEventAction)(patientId, { title: values.title, details: values.details || undefined, occurredAt: new Date(values.occurredAt).toISOString() }); setEvents((current) => [result, ...current].sort((a, b) => +new Date(b.occurredAt) - +new Date(a.occurredAt))); setOpen(false); form.reset(timelineDefaults); toast.success(t("patientProfile.clinical.timeline.added")); } catch (error) { toast.error(errorMessage(error, t("patientProfile.clinical.timeline.addFailed"))); } finally { setSaving(false); } });
  return <Panel icon={<Activity size={17} />} title={t("patientProfile.clinical.timeline.title")} description={t("patientProfile.clinical.timeline.description")}><div className="space-y-4">{events.map((event) => <div key={event.id} className="relative border-s-2 border-[#e2e8f0] ps-5"><span className="absolute -start-[7px] top-0 h-3 w-3 rounded-full bg-[#0f766e]" /><p className="text-sm font-semibold text-[#0f172a]">{event.title}</p><p className="mt-1 text-xs text-[#64748b]">{format(new Date(event.occurredAt), "P", { locale: dateLocale })} · {event.type}</p></div>)}{events.length === 0 && <p className="text-sm text-[#64748b]">{t("patientProfile.clinical.timeline.empty")}</p>}</div><FormDialog open={open} onOpenChange={(value) => { setOpen(value); if (value) form.reset(timelineDefaults); }} title={t("patientProfile.clinical.timeline.addTitle")} description={t("patientProfile.clinical.timeline.addDescription")} trigger={<Button size="sm" className="mt-4"><Plus size={14} />{t("patientProfile.clinical.timeline.addButton")}</Button>}><Form {...form}><form onSubmit={add} className="space-y-4"><FormField control={form.control} name="title" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.timeline.titleLabel")}</FormLabel><FormControl><Input {...field} placeholder={t("patientProfile.clinical.timeline.titlePlaceholder")} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="occurredAt" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.timeline.date")}</FormLabel><FormControl><Input {...field} type="date" /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="details" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.timeline.details")} <span className="font-normal text-[#64748b]">{t("patientProfile.clinical.optional")}</span></FormLabel><FormControl><Textarea {...field} rows={4} /></FormControl><FormMessage /></FormItem>} /><DialogFooter><Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("patientProfile.clinical.cancel")}</Button><Button type="submit" disabled={saving}><Plus size={15} />{saving ? t("patientProfile.clinical.adding") : t("patientProfile.clinical.timeline.addButton")}</Button></DialogFooter></form></Form></FormDialog></Panel>;
}

function buildMessageSchema(t: Translate) {
  return z.object({ content: z.string().trim().min(1, t("patientProfile.clinical.messages.required")), urgent: z.boolean() });
}
type MessageValues = z.infer<ReturnType<typeof buildMessageSchema>>;
const messageDefaults: MessageValues = { content: "", urgent: false };

export function MessagesPanel({ patientId, initialMessages }: { patientId: string; initialMessages: SecureMessagesResponse }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const schema = useMemo(() => buildMessageSchema(t), [t]);
  const [messages, setMessages] = useState(initialMessages.data);
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const form = useForm<MessageValues>({ resolver: zodResolver(schema), defaultValues: messageDefaults });
  const send = form.handleSubmit(async (values) => { setSending(true); try { const message = await unwrapped(sendMessageAction)(patientId, values.content, values.urgent); setMessages((current) => [...current, message]); setOpen(false); form.reset(messageDefaults); toast.success(t("patientProfile.clinical.messages.sent")); } catch (error) { toast.error(errorMessage(error, t("patientProfile.clinical.messages.failed"))); } finally { setSending(false); } });
  const emergencyNumber = initialMessages.emergencyNotice.emergencyNumber;
  return <Panel icon={<MessageSquareText size={17} />} title={t("patientProfile.clinical.messages.title")} description={`${initialMessages.emergencyNotice.message}${emergencyNumber ? ` ${t("patientProfile.clinical.messages.emergency", { number: emergencyNumber })}` : ""}`}><div className="space-y-3">{messages.map((message) => <div key={message.id} className={`rounded-xl p-3 ${message.senderRole === "CLINICIAN" ? "ms-8 bg-[#f0fdfa]" : "me-8 bg-[#f8fafc]"}`}><p className="whitespace-pre-line text-sm text-[#334155]">{message.content}</p><p className="mt-1 text-end text-[10px] text-[#64748b]">{labelFor(SENDER_KEYS, message.senderRole, t)} · {format(new Date(message.createdAt), "P p", { locale: dateLocale })}</p></div>)}{messages.length === 0 && <p className="text-sm text-[#64748b]">{t("patientProfile.clinical.messages.empty")}</p>}</div><FormDialog open={open} onOpenChange={(value) => { setOpen(value); if (value) form.reset(messageDefaults); }} title={t("patientProfile.clinical.messages.addTitle")} description={t("patientProfile.clinical.messages.addDescription")} trigger={<Button size="sm" className="mt-4"><Send size={14} />{t("patientProfile.clinical.messages.addButton")}</Button>}><Form {...form}><form onSubmit={send} className="space-y-4"><FormField control={form.control} name="content" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.messages.label")}</FormLabel><FormControl><Textarea {...field} rows={6} placeholder={t("patientProfile.clinical.messages.placeholder")} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="urgent" render={({ field }) => <FormItem className="flex items-center gap-2"><FormControl><Checkbox checked={field.value} onCheckedChange={(value) => field.onChange(value === true)} /></FormControl><FormLabel className="m-0 font-normal text-[#64748b]">{t("patientProfile.clinical.messages.urgent")}</FormLabel></FormItem>} /><DialogFooter><Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("patientProfile.clinical.cancel")}</Button><Button type="submit" disabled={sending}><Send size={15} />{sending ? t("patientProfile.clinical.sending") : t("patientProfile.clinical.messages.send")}</Button></DialogFooter></form></Form></FormDialog></Panel>;
}

function buildExerciseSchema(t: Translate) {
  return z.object({ exerciseId: z.string().min(1, t("patientProfile.clinical.care.chooseRequired")) });
}
type ExerciseValues = z.infer<ReturnType<typeof buildExerciseSchema>>;
function buildGoalSchema(t: Translate) {
  return z.object({ title: z.string().trim().min(2, t("patientProfile.clinical.care.goalRequired")) });
}
type GoalValues = z.infer<ReturnType<typeof buildGoalSchema>>;

export function CarePlanPanel({ patientId, initialExercises, initialGoals, exerciseCatalog }: { patientId: string; initialExercises: ExerciseAssignment[]; initialGoals: FocusGoal[]; exerciseCatalog: import("@/lib/api/psychologist").ExerciseCatalogItem[] }) {
  const { t } = useI18n();
  const exerciseSchema = useMemo(() => buildExerciseSchema(t), [t]);
  const goalSchema = useMemo(() => buildGoalSchema(t), [t]);
  const [exercises, setExercises] = useState(initialExercises);
  const [goals, setGoals] = useState(initialGoals);
  const [exerciseOpen, setExerciseOpen] = useState(false);
  const [goalOpen, setGoalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const exerciseForm = useForm<ExerciseValues>({ resolver: zodResolver(exerciseSchema), defaultValues: { exerciseId: "" } });
  const goalForm = useForm<GoalValues>({ resolver: zodResolver(goalSchema), defaultValues: { title: "" } });
  const addExercise = exerciseForm.handleSubmit(async (values) => { setSaving(true); try { const result = await unwrapped(assignExerciseAction)(patientId, { exerciseId: values.exerciseId, frequency: "1x per week" }); setExercises((current) => [{ id: result.id, exerciseId: values.exerciseId, status: "ASSIGNED", frequency: "1x per week", note: null, startsAt: new Date().toISOString(), endsAt: null, exercise: exerciseCatalog.find((item) => item.id === values.exerciseId) ?? { id: values.exerciseId, title: t("patientProfile.clinical.care.fallbackExercise"), type: "EXERCISE", durationMinutes: null }, completions: [] }, ...current]); setExerciseOpen(false); exerciseForm.reset(); toast.success(t("patientProfile.clinical.care.assigned")); } catch (error) { toast.error(errorMessage(error, t("patientProfile.clinical.care.assignFailed"))); } finally { setSaving(false); } });
  const addGoal = goalForm.handleSubmit(async (values) => { setSaving(true); try { const result = await unwrapped(createGoalAction)(patientId, { title: values.title }); setGoals((current) => [{ id: result.id, title: values.title, description: null, status: "ACTIVE", weekStart: null }, ...current]); setGoalOpen(false); goalForm.reset(); toast.success(t("patientProfile.clinical.care.goalAdded")); } catch (error) { toast.error(errorMessage(error, t("patientProfile.clinical.care.goalFailed"))); } finally { setSaving(false); } });
  return <div className="space-y-5"><Panel icon={<Target size={17} />} title={t("patientProfile.clinical.care.exercisesTitle")} description={t("patientProfile.clinical.care.exercisesDescription")}><div className="space-y-2">{exercises.map((item) => <div key={item.id} className="flex items-center justify-between gap-3 rounded-xl bg-[#f8fafc] p-3"><div><p className="font-semibold text-[#0f172a]">{item.exercise.title}</p><p className="text-xs text-[#64748b]">{item.frequency || t("patientProfile.clinical.care.noFrequency")} · {t("patientProfile.clinical.care.completions", { count: item.completions.length })}</p></div><Badge variant="info">{item.status}</Badge></div>)}{exercises.length === 0 && <p className="text-sm text-[#64748b]">{t("patientProfile.clinical.care.exercisesEmpty")}</p>}</div><FormDialog open={exerciseOpen} onOpenChange={(value) => { setExerciseOpen(value); if (value) exerciseForm.reset(); }} title={t("patientProfile.clinical.care.assignTitle")} description={t("patientProfile.clinical.care.assignDescription")} trigger={<Button size="sm" className="mt-4"><Plus size={14} />{t("patientProfile.clinical.care.assignButton")}</Button>}><Form {...exerciseForm}><form onSubmit={addExercise} className="space-y-4"><FormField control={exerciseForm.control} name="exerciseId" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.care.exercise")}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue placeholder={t("patientProfile.clinical.care.chooseExercise")} /></SelectTrigger></FormControl><SelectContent>{exerciseCatalog.map((item) => <SelectItem key={item.id} value={item.id}>{item.title}</SelectItem>)}</SelectContent></Select><FormMessage /></FormItem>} /><DialogFooter><Button type="button" variant="ghost" onClick={() => setExerciseOpen(false)}>{t("patientProfile.clinical.cancel")}</Button><Button type="submit" disabled={saving}><Plus size={15} />{saving ? t("patientProfile.clinical.assigning") : t("patientProfile.clinical.care.assignButton")}</Button></DialogFooter></form></Form></FormDialog></Panel><Panel icon={<HeartPulse size={17} />} title={t("patientProfile.clinical.care.goalsTitle")} description={t("patientProfile.clinical.care.goalsDescription")}><div className="space-y-2">{goals.map((item) => <div key={item.id} className="rounded-xl bg-[#f8fafc] p-3"><p className="font-semibold text-[#0f172a]">{item.title}</p><p className="text-xs text-[#64748b]">{item.description || t("patientProfile.clinical.care.goalToDefine")}</p></div>)}{goals.length === 0 && <p className="text-sm text-[#64748b]">{t("patientProfile.clinical.care.goalsEmpty")}</p>}</div><FormDialog open={goalOpen} onOpenChange={(value) => { setGoalOpen(value); if (value) goalForm.reset(); }} title={t("patientProfile.clinical.care.goalAddTitle")} description={t("patientProfile.clinical.care.goalAddDescription")} trigger={<Button size="sm" className="mt-4"><Plus size={14} />{t("patientProfile.clinical.care.goalAddButton")}</Button>}><Form {...goalForm}><form onSubmit={addGoal} className="space-y-4"><FormField control={goalForm.control} name="title" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.care.goal")}</FormLabel><FormControl><Input {...field} placeholder={t("patientProfile.clinical.care.goalPlaceholder")} /></FormControl><FormMessage /></FormItem>} /><DialogFooter><Button type="button" variant="ghost" onClick={() => setGoalOpen(false)}>{t("patientProfile.clinical.cancel")}</Button><Button type="submit" disabled={saving}><Plus size={15} />{saving ? t("patientProfile.clinical.adding") : t("patientProfile.clinical.care.goalAddButton")}</Button></DialogFooter></form></Form></FormDialog></Panel></div>;
}

/** A failed load (`initial` null) disables saving, so an empty field can never overwrite the stored instructions. */
export function SafetyPlanPanel({ patientId, initial, role }: { patientId: string; initial: SafetyPlanInstructions | null; role: ClinicianRole }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const canEdit = canEditSafetyPlan(role);
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState(initial?.instructions ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A load that arrives after a failed one (router.refresh) is adopted during render. A held plan is never replaced.
  const adopted = adoptSafetyPlan(saved, initial);
  if (adopted !== saved) {
    setSaved(adopted);
    setText(adopted?.instructions ?? "");
  }
  const dirty = saved !== null && safetyPlanPayload(text) !== saved.instructions;
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      // The typed text is kept as it is: only the stored copy is replaced, so nothing typed is lost on a failed save.
      setSaved(await unwrapped(updateSafetyPlanAction)(patientId, safetyPlanPayload(text)));
      toast.success(t("patientProfile.clinical.safetyPlan.saved"));
    } catch (err) {
      const message = errorMessage(err, t("patientProfile.clinical.safetyPlan.saveFailed"));
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };
  return <Panel icon={<ShieldCheck size={17} />} title={t("patientProfile.clinical.safetyPlan.title")} description={t("patientProfile.clinical.safetyPlan.description")}>
    {saved === null && <p role="alert" className="mb-3 text-sm text-[#b91c1c]">{t("patientProfile.clinical.safetyPlan.loadFailed")}</p>}
    <Textarea value={text} onChange={(event) => setText(event.target.value)} maxLength={2000} rows={5} disabled={saved === null} readOnly={!canEdit} aria-label={t("patientProfile.clinical.safetyPlan.label")} placeholder={t("patientProfile.clinical.safetyPlan.placeholder")} />
    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-[#64748b]">{saved?.instructionsUpdatedAt ? t("patientProfile.clinical.safetyPlan.lastUpdated", { date: format(new Date(saved.instructionsUpdatedAt), "PPp", { locale: dateLocale }) }) : t("patientProfile.clinical.safetyPlan.neverUpdated")}</p>
      {canEdit ? <Button size="sm" disabled={!dirty || saving} onClick={() => void save()}><Save size={14} />{saving ? t("patientProfile.clinical.saving") : t("patientProfile.clinical.safetyPlan.save")}</Button> : <p className="text-xs text-[#64748b]">{t("patientProfile.clinical.safetyPlan.readOnly")}</p>}
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-[#b91c1c]">{error}</p>}
  </Panel>;
}

const diagnosisSchema = z.object({ diagnosis: z.enum(["ADHD", "BIPOLAR", "SCHIZOPHRENIA"]), diagnosisLabel: z.string().trim().max(120).optional(), notes: z.string().trim().max(2000).optional() });
type DiagnosisValues = z.infer<typeof diagnosisSchema>;
const diagnosisDefaults: DiagnosisValues = { diagnosis: "BIPOLAR", diagnosisLabel: "", notes: "" };

export function DiagnosisPanel({ patientId, initialDiagnoses, canEdit }: { patientId: string; initialDiagnoses: ConfirmedDiagnosis[]; canEdit: boolean }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const [diagnoses, setDiagnoses] = useState(initialDiagnoses);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const form = useForm<DiagnosisValues>({ resolver: zodResolver(diagnosisSchema), defaultValues: diagnosisDefaults });
  const revise = form.handleSubmit(async (values) => { setSaving(true); try { const result = await unwrapped(reviseDiagnosisAction)(patientId, { ...values, status: "CONFIRMED" }); setDiagnoses((current) => [{ id: result.id, diagnosis: result.diagnosis, diagnosisLabel: result.diagnosisLabel, status: "CONFIRMED", isCurrent: true, notes: values.notes ?? null, confirmedAt: new Date().toISOString() }, ...current.map((item) => ({ ...item, isCurrent: false }))]); setOpen(false); form.reset(diagnosisDefaults); toast.success(t("patientProfile.clinical.diagnosis.revised")); } catch (error) { toast.error(errorMessage(error, t("patientProfile.clinical.diagnosis.failed"))); } finally { setSaving(false); } });
  return <Panel icon={<FileText size={17} />} title={t("patientProfile.clinical.diagnosis.title")} description={t("patientProfile.clinical.diagnosis.description")}><div className="space-y-2">{diagnoses.map((item) => <div key={item.id} className="rounded-xl border border-[#e2e8f0] p-4"><div className="flex items-center justify-between gap-3"><p className="font-semibold text-[#0f172a]">{item.diagnosisLabel || item.diagnosis || t("patientProfile.clinical.diagnosis.external")}</p><Badge variant={item.isCurrent ? "success" : "default"}>{item.isCurrent ? t("patientProfile.clinical.diagnosis.current") : t("patientProfile.clinical.diagnosis.history")}</Badge></div><p className="mt-1 text-xs text-[#64748b]">{format(new Date(item.confirmedAt), "P", { locale: dateLocale })}</p>{item.notes && <p className="mt-2 text-sm text-[#334155]">{item.notes}</p>}</div>)}{diagnoses.length === 0 && <p className="text-sm text-[#64748b]">{t("patientProfile.clinical.diagnosis.empty")}</p>}</div>{canEdit && <FormDialog open={open} onOpenChange={(value) => { setOpen(value); if (value) form.reset(diagnosisDefaults); }} title={t("patientProfile.clinical.diagnosis.reviseTitle")} description={t("patientProfile.clinical.diagnosis.reviseDescription")} trigger={<Button size="sm" className="mt-4"><Check size={14} />{t("patientProfile.clinical.diagnosis.reviseButton")}</Button>}><Form {...form}><form onSubmit={revise} className="space-y-4"><FormField control={form.control} name="diagnosis" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.diagnosis.diagnosis")}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger><SelectValue /></SelectTrigger></FormControl><SelectContent><SelectItem value="ADHD">{t("patientProfile.clinical.diagnosis.options.ADHD")}</SelectItem><SelectItem value="BIPOLAR">{t("patientProfile.clinical.diagnosis.options.BIPOLAR")}</SelectItem><SelectItem value="SCHIZOPHRENIA">{t("patientProfile.clinical.diagnosis.options.SCHIZOPHRENIA")}</SelectItem></SelectContent></Select><FormMessage /></FormItem>} /><FormField control={form.control} name="diagnosisLabel" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.diagnosis.extraLabel")} <span className="font-normal text-[#64748b]">{t("patientProfile.clinical.optional")}</span></FormLabel><FormControl><Input {...field} placeholder={t("patientProfile.clinical.diagnosis.extraPlaceholder")} /></FormControl><FormMessage /></FormItem>} /><FormField control={form.control} name="notes" render={({ field }) => <FormItem><FormLabel>{t("patientProfile.clinical.diagnosis.notes")}</FormLabel><FormControl><Textarea {...field} rows={4} /></FormControl><FormMessage /></FormItem>} /><DialogFooter><Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t("patientProfile.clinical.cancel")}</Button><Button type="submit" disabled={saving}><Check size={15} />{saving ? t("patientProfile.clinical.saving") : t("patientProfile.clinical.diagnosis.confirm")}</Button></DialogFooter></form></Form></FormDialog>}</Panel>;
}
