"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, CheckCircle2, Mail, UserPlus } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { createInvitationServer, createPatientServer } from "@/features/patients/actions/patients";
import {
  buildRequest, createPatientSchema, describeFailure, EMPTY_VALUES, GENDER_OPTIONS, TRACK_OPTIONS,
  type CreatePatientValues, type Failure,
} from "@/features/patients/lib/create-patient";
import type { CreateInvitationResponse, CreatePatientResponse } from "@/lib/api/psychologist-types";
import { cn } from "@/lib/utils";

type Done = { method: "invitation"; data: CreateInvitationResponse; track: string | null } | { method: "account"; data: CreatePatientResponse };

const SELECT_CLASS = "input-ui h-11 rounded-xl px-3 text-sm";
const label = (options: readonly { value: string; label: string }[], value: string) => options.find((o) => o.value === value)?.label ?? value;
const when = (iso: string) => format(new Date(iso), "d MMM yyyy, HH:mm");

const METHODS = [
  { value: "invitation", title: "Send an invitation", hint: "Recommended. The patient opens a single-use link and chooses their own password. Their account and your care relationship are created when they accept." },
  { value: "account", title: "Create the account now", hint: "The account exists immediately and the patient receives a temporary password by email, which they must change at first sign-in." },
] as const;

export function CreatePatientForm() {
  const [step, setStep] = useState<"edit" | "review" | "done">("edit");
  const [failure, setFailure] = useState<Failure | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inFlight = useRef(false);

  const form = useForm<CreatePatientValues>({ resolver: zodResolver(createPatientSchema), defaultValues: EMPTY_VALUES, mode: "onTouched" });
  const method = useWatch({ control: form.control, name: "method" });
  const values = useWatch({ control: form.control });

  const review = form.handleSubmit(() => { setFailure(null); setStep("review"); }, (errors) => {
    const first = Object.keys(errors)[0] as keyof CreatePatientValues | undefined;
    if (first) form.setFocus(first);
  });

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
      const next = describeFailure(result);
      setFailure(next);
      setStep("edit");
      if (next.field) { form.setError(next.field, { message: next.message }); form.setFocus(next.field); }
    } catch {
      // The action itself failed (e.g. the connection to this app dropped): the backend may have processed the request.
      setFailure(describeFailure({ status: 0, code: "NETWORK_ERROR", message: "" }));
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
          <ArrowLeft size={13} aria-hidden /> Back to patients
        </Link>
        <h1 className="mt-2 text-[1.625rem] font-semibold leading-tight tracking-tight text-slate-900">Create patient</h1>
        <p className="mt-1 text-sm text-slate-500">
          Register a new patient. They stay private to you until they confirm the care relationship; nothing is shared automatically.
        </p>
      </div>

      {failure && step !== "done" && (
        <div role="alert" className={cn("flex gap-3 rounded-xl border p-4 text-sm", failure.outcomeUnknown ? "border-amber-200 bg-amber-50 text-amber-900" : "border-red-200 bg-red-50 text-red-900")}>
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          <div>
            <p className="font-medium">{failure.title}</p>
            <p className="mt-0.5">{failure.message}</p>
            {failure.outcomeUnknown && <Link href="/dashboard/requests?view=AWAITING_PATIENT" className="mt-1 inline-block font-medium underline">Open “Awaiting patient”</Link>}
          </div>
        </div>
      )}

      {step === "done" && done ? (
        <Confirmation done={done} onAnother={another} />
      ) : step === "review" ? (
        <section aria-labelledby="review-title" className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
          <h2 id="review-title" className="text-base font-semibold text-slate-900">Review before creating</h2>
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <Row term="How the patient gets access" value={method === "invitation" ? "Invitation link by email" : "Account now, temporary password by email"} />
            <Row term="Email" value={values.email} />
            <Row term="Email language" value={values.language === "AR" ? "Arabic" : "English"} />
            <Row term="Clinical track" value={values.track ? label(TRACK_OPTIONS, values.track) : "Not set — Mira orientation will run"} />
            {method === "account" && (
              <>
                <Row term="Nickname" value={values.nickname || "Generated automatically"} />
                <Row term="Phone" value={values.phoneNumber} />
                <Row term="Birth date" value={values.birthDate} />
                <Row term="Gender" value={values.gender ? label(GENDER_OPTIONS, values.gender) : ""} />
                <Row term="Country" value={values.country} />
              </>
            )}
          </dl>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={() => setStep("edit")} disabled={submitting}>Edit details</Button>
            <Button type="button" variant="brand" onClick={submit} loading={submitting} disabled={submitting}>
              {method === "invitation" ? "Send invitation" : "Create patient"}
            </Button>
          </div>
        </section>
      ) : (
        <Form {...form}>
          <form onSubmit={review} noValidate className="space-y-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
            <FormField control={form.control} name="method" render={({ field }) => (
              <fieldset className="space-y-2">
                <legend className="text-sm font-medium text-slate-900">How should the patient get access?</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {METHODS.map((m) => (
                    <label key={m.value} className={cn("flex cursor-pointer gap-3 rounded-xl border p-3.5 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-teal-600", field.value === m.value ? "border-teal-600 bg-teal-50/50" : "border-slate-200 hover:border-slate-300")}>
                      <input type="radio" name={field.name} value={m.value} checked={field.value === m.value} onChange={() => field.onChange(m.value)} className="mt-1 accent-teal-700" />
                      <span><span className="block font-medium text-slate-900">{m.title}</span><span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{m.hint}</span></span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )} />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField control={form.control} name="email" render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Email address</FormLabel>
                  <FormControl><Input {...field} type="email" autoComplete="off" inputMode="email" placeholder="patient@example.com" /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="language" render={({ field }) => (
                <FormItem>
                  <FormLabel>Email language</FormLabel>
                  <FormControl><select {...field} className={SELECT_CLASS}><option value="EN">English</option><option value="AR">Arabic</option></select></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="track" render={({ field }) => (
                <FormItem>
                  <FormLabel>Clinical track <span className="font-normal text-slate-400">(optional)</span></FormLabel>
                  <FormControl>
                    <select {...field} className={SELECT_CLASS}>
                      <option value="">Not set yet</option>
                      {TRACK_OPTIONS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </FormControl>
                  <FormDescription>Only if you have already decided it. Left empty, the patient completes the Mira orientation.</FormDescription>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            {method === "account" && (
              <fieldset className="space-y-4 border-t border-slate-100 pt-5">
                <legend className="-mb-1 pr-2 text-sm font-medium text-slate-900">Patient details <span className="font-normal text-slate-400">(all optional)</span></legend>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField control={form.control} name="nickname" render={({ field }) => (
                    <FormItem><FormLabel>Nickname</FormLabel><FormControl><Input {...field} autoComplete="off" maxLength={30} /></FormControl><FormDescription>Generated if left empty; the patient can change it.</FormDescription><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="phoneNumber" render={({ field }) => (
                    <FormItem><FormLabel>Phone</FormLabel><FormControl><Input {...field} type="tel" inputMode="tel" autoComplete="off" placeholder="+216 12 345 678" /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="birthDate" render={({ field }) => (
                    <FormItem><FormLabel>Birth date</FormLabel><FormControl><Input {...field} type="date" max={format(new Date(), "yyyy-MM-dd")} /></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="gender" render={({ field }) => (
                    <FormItem><FormLabel>Gender</FormLabel><FormControl><select {...field} className={SELECT_CLASS}><option value="">Not specified</option>{GENDER_OPTIONS.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}</select></FormControl><FormMessage /></FormItem>
                  )} />
                  <FormField control={form.control} name="country" render={({ field }) => (
                    <FormItem><FormLabel>Country</FormLabel><FormControl><Input {...field} autoComplete="off" maxLength={64} placeholder="TN" /></FormControl><FormMessage /></FormItem>
                  )} />
                </div>
              </fieldset>
            )}

            <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              <Button asChild variant="secondary"><Link href="/dashboard/patients">Cancel</Link></Button>
              <Button type="submit" variant="brand">Review</Button>
            </div>
          </form>
        </Form>
      )}
    </div>
  );
}

function Row({ term, value }: { term: string; value?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500">{term}</dt>
      <dd className="mt-0.5 break-words font-medium text-slate-900">{value || <span className="font-normal text-slate-400">—</span>}</dd>
    </div>
  );
}

function Confirmation({ done, onAnother }: { done: Done; onAnother: () => void }) {
  const account = done.method === "account";
  const delivered = account ? done.data.activation.delivered : done.data.delivered;
  return (
    <section aria-live="polite" className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 rounded-full bg-teal-50 p-1.5 text-teal-700">{account ? <UserPlus size={18} aria-hidden /> : <Mail size={18} aria-hidden />}</span>
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-semibold text-slate-900">
            <CheckCircle2 size={16} className="text-teal-700" aria-hidden />
            {account ? "Patient account created" : "Invitation created"}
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
            ? `The temporary password email was handed to the mail service. It stays valid until ${when(done.data.activation.expiresAt)}.`
            : `The invitation email was handed to the mail service. The link stays valid until ${when(done.data.expiresAt)}.`}
        </p>
      ) : (
        <div role="alert" className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
          <p>
            {account
              ? "The account exists, but the email with the temporary password could not be sent. The patient can open “Forgot password” on the sign-in page to get access."
              : "The invitation was created, but the email could not be sent, and the link cannot be shown here. Send a new invitation to the same address: it cancels this one."}
          </p>
        </div>
      )}

      <p className="text-sm text-slate-600">
        {account
          ? "The care relationship is waiting for the patient to confirm it. Until they do, they won't appear in your patient list or caseload, and you can't see any clinical data."
          : "No patient account exists yet. When the patient accepts the invitation, their account is created and the care relationship still needs their confirmation."}
        {(account ? done.data.track : done.track) && " Their clinical track is set, so they will skip the Mira orientation."}
      </p>

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onAnother}>Add another patient</Button>
        <Button variant="secondary" asChild><Link href="/dashboard/patients">Back to patients</Link></Button>
        {account && <Button variant="brand" asChild><Link href="/dashboard/requests?view=AWAITING_PATIENT">View “Awaiting patient”</Link></Button>}
      </div>
    </section>
  );
}
