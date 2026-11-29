"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, Mail, UserPlus } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage, useFormField } from "@/components/ui/form";
import { createInvitationServer, createPatientServer } from "@/features/patients/actions/patients";
import {
  buildRequest, describeFailure, EMPTY_VALUES, type FailureField, GENDER_OPTIONS, makeCreatePatientSchema, TRACK_OPTIONS, todayIso,
  type CreatePatientInput, type CreatePatientValues, type Failure,
} from "@/features/patients/lib/create-patient";
import { DATE_LOCALES } from "@/i18n/format";
import { useI18n } from "@/i18n/I18nProvider";
import type { T } from "@/i18n/server";
import type { CreateInvitationResponse, CreatePatientResponse } from "@/lib/api/psychologist-types";
import { cn } from "@/lib/utils";

type Done = { method: "invitation"; data: CreateInvitationResponse; track: string | null } | { method: "account"; data: CreatePatientResponse };

const SELECT_CLASS = "input-ui h-11 rounded-xl px-3 text-sm";

const METHODS = [
  { value: "invitation", titleKey: "patientCreate.method.invitation.title", hintKey: "patientCreate.method.invitation.hint" },
  { value: "account", titleKey: "patientCreate.method.account.title", hintKey: "patientCreate.method.account.hint" },
] as const;

const PATHWAYS = [
  { value: "MIRA", titleKey: "patientCreate.pathway.mira.title", hintKey: "patientCreate.pathway.mira.hint" },
  { value: "ASSIGNED", titleKey: "patientCreate.pathway.assigned.title", hintKey: "patientCreate.pathway.assigned.hint" },
] as const;

/** Label of a care path (track id), or undefined when none is set. */
const pathLabel = (value: string | null | undefined, t: T) => {
  const key = TRACK_OPTIONS.find((o) => o.value === value)?.labelKey;
  return key ? t(key) : undefined;
};

export function CreatePatientForm() {
  const { t } = useI18n();
  const [step, setStep] = useState<"edit" | "review" | "done">("edit");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [submitting, setSubmitting] = useState(false);
  /** Server-error field to focus once the form is back on screen (the review step renders no inputs). */
  const pendingFocus = useRef<FailureField | null>(null);
  const inFlight = useRef(false);

  const schema = useMemo(() => makeCreatePatientSchema(t), [t]);
  const form = useForm<CreatePatientInput, undefined, CreatePatientValues>({ resolver: zodResolver(schema), defaultValues: EMPTY_VALUES, mode: "onTouched" });
  const method = useWatch({ control: form.control, name: "method" });
  const pathway = useWatch({ control: form.control, name: "pathway" });
  const values = useWatch({ control: form.control });

  const review = form.handleSubmit(() => { setFailure(null); setStep("review"); }, (errors) => {
    const first = Object.keys(errors)[0] as keyof CreatePatientInput | undefined;
    if (first) form.setFocus(first);
  });

  useEffect(() => {
    if (step !== "edit" || !pendingFocus.current) return;
    form.setFocus(pendingFocus.current);
    pendingFocus.current = null;
  }, [step, form]);

  const submit = async () => {
    if (inFlight.current || step !== "review") return; // a double click or a stale click must never create twice
    inFlight.current = true;
    setSubmitting(true);
    setFailure(null);
    try {
      const request = buildRequest(form.getValues());
      const result = request.method === "invitation" ? await createInvitationServer(request.dto) : await createPatientServer(request.dto);
      if (result.ok) {
        setDone(request.method === "invitation"
          ? { method: "invitation", data: result.data as CreateInvitationResponse, track: request.dto.track ?? null }
          : { method: "account", data: result.data as CreatePatientResponse });
        setStep("done");
        return;
      }
      const next = describeFailure(result, t);
      setFailure(next);
      setStep("edit");
      if (next.field) { form.setError(next.field, { message: next.message }); pendingFocus.current = next.field; }
    } catch {
      // The action itself failed (e.g. the connection to this app dropped): the backend may have processed the request.
      setFailure(describeFailure({ status: 0, code: "NETWORK_ERROR", message: "" }, t));
      setStep("edit");
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  const another = () => { form.reset(EMPTY_VALUES); setDone(null); setFailure(null); setStep("edit"); };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Link href="/dashboard/patients" className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline">
          <ArrowLeft size={13} aria-hidden /> {t("patientCreate.page.back")}
        </Link>
        <h1 className="mt-2 text-[1.625rem] font-semibold leading-tight tracking-tight text-slate-900">{t("patientCreate.page.title")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("patientCreate.page.intro")}</p>
      </div>

      {failure && step !== "done" && (
        <div role="alert" className={cn("flex gap-3 rounded-xl border p-4 text-sm", failure.outcomeUnknown ? "border-amber-200 bg-amber-50 text-amber-900" : "border-red-200 bg-red-50 text-red-900")}>
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">{failure.title}</p>
            <p className="mt-0.5">{failure.message}</p>
            {failure.outcomeUnknown && <Link href="/dashboard/requests?view=AWAITING_PATIENT" className="mt-1 inline-block font-medium underline">{t("patientCreate.failure.openAwaiting")}</Link>}
          </div>
        </div>
      )}

      {step === "done" && done ? (
        <Confirmation done={done} onAnother={another} />
      ) : step === "review" ? (
        <section aria-labelledby="review-title" className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <h2 id="review-title" className="text-base font-semibold text-slate-900">{t("patientCreate.review.title")}</h2>
          <p className="text-sm font-medium text-slate-900">
            {pathway === "ASSIGNED"
              ? t("patientCreate.review.pathAssigned", { path: pathLabel(values.track, t) ?? "" })
              : t("patientCreate.review.pathMira")}
          </p>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Row term={t("patientCreate.review.access")} value={method === "invitation" ? t("patientCreate.review.accessInvitation") : t("patientCreate.review.accessAccount")} />
            <Row term={t("patientCreate.review.email")} value={values.email} />
            <Row term={t("patientCreate.review.emailLanguage")} value={values.language === "AR" ? t("patientCreate.fields.languageOptions.AR") : t("patientCreate.fields.languageOptions.EN")} />
            {method === "account" && (
              <>
                <Row term={t("patientCreate.review.nickname")} value={values.nickname || t("patientCreate.review.nicknameAuto")} />
                <Row term={t("patientCreate.review.phone")} value={values.phoneNumber} />
                <Row term={t("patientCreate.review.birthDate")} value={values.birthDate} />
                <Row term={t("patientCreate.review.gender")} value={genderLabel(values.gender, t)} />
                <Row term={t("patientCreate.review.country")} value={values.country} />
              </>
            )}
          </dl>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setStep("edit")} disabled={submitting}>{t("patientCreate.actions.editDetails")}</Button>
            <Button type="button" variant="brand" onClick={submit} loading={submitting} disabled={submitting}>
              {method === "invitation" ? t("patientCreate.actions.sendInvitation") : t("patientCreate.actions.createPatient")}
            </Button>
          </div>
        </section>
      ) : (
        <Form {...form}>
          <form onSubmit={review} noValidate className="space-y-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <FormField control={form.control} name="method" render={({ field }) => (
              <fieldset role="radiogroup" aria-required="true" className="space-y-2">
                <legend className="text-sm font-medium text-slate-900">{t("patientCreate.method.legend")}</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {METHODS.map((m) => (
                    <label key={m.value} className={cn("flex cursor-pointer gap-3 rounded-xl border p-3.5 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-teal-600", field.value === m.value ? "border-teal-600 bg-teal-50/50" : "border-slate-200 hover:border-slate-300")}>
                      <input type="radio" name={field.name} value={m.value} checked={field.value === m.value} onChange={() => field.onChange(m.value)} className="mt-1 accent-teal-700" />
                      <span><span className="block font-medium text-slate-900">{t(m.titleKey)}</span><span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{t(m.hintKey)}</span></span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )} />

            <FormField control={form.control} name="pathway" render={({ field, fieldState }) => (
              <FormItem>
                <ChoiceGroup legend={t("patientCreate.pathway.legend")} invalid={!!fieldState.error}>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {PATHWAYS.map((p, i) => (
                      <label key={p.value} className={cn("flex cursor-pointer gap-3 rounded-xl border p-3.5 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-teal-600", field.value === p.value ? "border-teal-600 bg-teal-50/50" : "border-slate-200 hover:border-slate-300")}>
                        <input
                          ref={i === 0 ? field.ref : undefined}
                          type="radio"
                          name={field.name}
                          value={p.value}
                          checked={field.value === p.value}
                          onChange={() => {
                            field.onChange(p.value);
                            // A track picked for ASSIGNED is never sent for MIRA: clear it so no stale value or error lingers.
                            if (p.value === "MIRA") { form.clearErrors("track"); form.setValue("track", ""); } else form.clearErrors("track");
                          }}
                          className="mt-1 accent-teal-700"
                        />
                        <span><span className="block font-medium text-slate-900">{t(p.titleKey)}</span><span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{t(p.hintKey)}</span></span>
                      </label>
                    ))}
                  </div>
                </ChoiceGroup>
              </FormItem>
            )} />

            {pathway === "ASSIGNED" && (
              <FormField control={form.control} name="track" render={({ field, fieldState }) => (
                <FormItem>
                  <ChoiceGroup legend={t("patientCreate.track.legend")} invalid={!!fieldState.error}>
                    <div className="flex flex-wrap gap-2">
                      {TRACK_OPTIONS.map((option, i) => (
                        <label key={option.value} className={cn("cursor-pointer rounded-full border px-4 py-2 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-teal-600", field.value === option.value ? "border-teal-600 bg-teal-50 font-medium text-teal-900" : "border-slate-200 text-slate-700 hover:border-slate-300")}>
                          <input
                            ref={i === 0 ? field.ref : undefined}
                            type="radio"
                            name={field.name}
                            value={option.value}
                            checked={field.value === option.value}
                            onChange={() => field.onChange(option.value)}
                            className="sr-only"
                          />
                          {t(option.labelKey)}
                        </label>
                      ))}
                    </div>
                  </ChoiceGroup>
                </FormItem>
              )} />
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>{t("patientCreate.fields.email")}</FormLabel>
                  <FormControl><Input {...field} type="email" autoComplete="off" inputMode="email" placeholder={t("patientCreate.fields.emailPlaceholder")} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="language" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("patientCreate.fields.language")}</FormLabel>
                  <FormControl><select {...field} className={SELECT_CLASS}><option value="EN">{t("patientCreate.fields.languageOptions.EN")}</option><option value="AR">{t("patientCreate.fields.languageOptions.AR")}</option></select></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            {method === "account" && (
              <fieldset className="space-y-4 border-t border-slate-100 pt-5">
                <legend className="-mb-1 pe-2 text-sm font-medium text-slate-900">{t("patientCreate.details.legend")} <span className="font-normal text-slate-400">{t("patientCreate.details.optional")}</span></legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="nickname" render={({ field }) => (
                    <FormItem><FormLabel>{t("patientCreate.details.nickname")}</FormLabel><FormControl><Input {...field} autoComplete="off" maxLength={30} /></FormControl><FormDescription>{t("patientCreate.details.nicknameHint")}</FormDescription><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                    <FormItem><FormLabel>{t("patientCreate.details.phone")}</FormLabel><FormControl><Input {...field} type="tel" inputMode="tel" autoComplete="off" placeholder={t("patientCreate.details.phonePlaceholder")} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="birthDate" render={({ field }) => (
                    <FormItem><FormLabel>{t("patientCreate.details.birthDate")}</FormLabel><FormControl><Input {...field} type="date" max={todayIso()} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="gender" render={({ field }) => (
                    <FormItem><FormLabel>{t("patientCreate.details.gender")}</FormLabel><FormControl><select {...field} className={SELECT_CLASS}><option value="">{t("patientCreate.details.genderNotSpecified")}</option>{GENDER_OPTIONS.map((g) => <option key={g.value} value={g.value}>{t(g.labelKey)}</option>)}</select></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="country" render={({ field }) => (
                    <FormItem><FormLabel>{t("patientCreate.details.country")}</FormLabel><FormControl><Input {...field} autoComplete="off" maxLength={64} placeholder={t("patientCreate.details.countryPlaceholder")} /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </fieldset>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              <Button asChild variant="secondary"><Link href="/dashboard/patients">{t("patientCreate.actions.cancel")}</Link></Button>
              {failure?.action ? (
                <Button asChild variant="brand"><Link href={failure.action.href}>{t(failure.action.labelKey)}</Link></Button>
              ) : (
                <Button type="submit" variant="brand">{t("patientCreate.actions.review")}</Button>
              )}
            </div>
          </form>
        </Form>
      )}
    </div>
  );
}

/** Radio group inside a FormItem: links the error message to the group for assistive tech. */
function ChoiceGroup({ legend, invalid, children }: { legend: string; invalid: boolean; children: ReactNode }) {
  const { formMessageId } = useFormField();
  return (
    <fieldset role="radiogroup" aria-required="true" aria-invalid={invalid} aria-describedby={invalid ? formMessageId : undefined} className="space-y-2">
      <legend className="text-sm font-medium text-slate-900">{legend}</legend>
      {children}
      <FormMessage />
    </fieldset>
  );
}

const genderLabel = (value: string | undefined, t: T) => {
  const key = GENDER_OPTIONS.find((g) => g.value === value)?.labelKey;
  return key ? t(key) : "";
};

function Row({ term, value }: { term: string; value?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500">{term}</dt>
      <dd className="mt-0.5 break-words font-medium text-slate-900">{value || <span className="font-normal text-slate-400">—</span>}</dd>
    </div>
  );
}

function Confirmation({ done, onAnother }: { done: Done; onAnother: () => void }) {
  const { t, locale } = useI18n();
  const account = done.method === "account";
  const delivered = account ? done.data.activation.delivered : done.data.delivered;
  const when = (iso: string) => format(new Date(iso), "d MMM yyyy, HH:mm", { locale: DATE_LOCALES[locale] });
  const path = pathLabel(account ? done.data.track : done.track, t);
  const steps = [
    t(account ? "patientCreate.steps.accountEmail" : "patientCreate.steps.inviteEmail"),
    t(account ? "patientCreate.steps.accountSignIn" : "patientCreate.steps.inviteSignUp"),
    t("patientCreate.steps.confirm"),
    path ? t("patientCreate.steps.path", { path }) : t("patientCreate.steps.mira"),
    t("patientCreate.steps.caseload"),
  ];
  return (
    <section aria-live="polite" className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 rounded-full bg-teal-50 p-1.5 text-teal-700">{account ? <UserPlus size={18} aria-hidden /> : <Mail size={18} aria-hidden />}</span>
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
            <CheckCircle2 size={16} className="text-teal-700" aria-hidden />
            {account ? t("patientCreate.confirmation.accountTitle") : t("patientCreate.confirmation.invitationTitle")}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {account
              ? `${done.data.patient.nickname} (SQ-${done.data.patient.patientNumber}) · ${done.data.patient.email}`
              : done.data.email}
          </p>
        </div>
      </div>

      {delivered ? (
        <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
          {account
            ? t("patientCreate.confirmation.accountMailSent", { date: when(done.data.activation.expiresAt) })
            : t("patientCreate.confirmation.invitationMailSent", { date: when(done.data.expiresAt) })}
        </p>
      ) : (
        <div role="alert" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          <p>{account ? t("patientCreate.confirmation.accountMailFailed") : t("patientCreate.confirmation.invitationMailFailed")}</p>
        </div>
      )}

      <div>
        <h3 className="text-sm font-medium text-slate-900">{t("patientCreate.steps.title")}</h3>
        <ol className="mt-2 list-decimal space-y-1.5 ps-5 text-sm text-slate-600">
          {steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onAnother}>{t("patientCreate.actions.addAnother")}</Button>
        <Button variant="secondary" asChild><Link href="/dashboard/patients">{t("patientCreate.actions.backToPatients")}</Link></Button>
        {account && <Button variant="brand" asChild><Link href="/dashboard/requests?view=AWAITING_PATIENT">{t("patientCreate.actions.viewAwaiting")}</Link></Button>}
      </div>
    </section>
  );
}
