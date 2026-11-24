"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { format, isValid } from "date-fns";
import { BadgeCheck } from "lucide-react";
import { resubmitLicenseServer } from "@/features/auth/actions/license-review";
import { describeResubmitFailure, LICENSE_NOTE_MAX, LICENSE_NUMBER_MAX, licenseResubmitSchema, type LicenseResubmitValues } from "@/features/auth/lib/license-review";
import type { LicenseStatus } from "@/lib/api/psychologist";
import { Button } from "@/components/ui/button";
import { AuthField, FormAlert } from "@/features/auth/components/AuthField";

const formatRejectedAt = (value: string | null) => {
  if (!value) return null;
  const date = new Date(value);
  return isValid(date) ? format(date, "d MMM yyyy") : null;
};

export function LicenseReviewForm({ status }: { status: LicenseStatus }) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const rejectedAt = formatRejectedAt(status.rejectedAt);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LicenseResubmitValues>({
    resolver: zodResolver(licenseResubmitSchema),
    mode: "onTouched",
    defaultValues: { licenseNumber: status.licenseNumber, note: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const result = await resubmitLicenseServer(values);
    if (result.ok) {
      setSubmitted(true);
      return;
    }
    const failure = describeResubmitFailure(result.status, result.code, result.message);
    switch (failure.kind) {
      case "field":
        setError("licenseNumber", { message: failure.message });
        return;
      case "expired":
        router.replace("/signin?notice=session-expired");
        return;
      case "not-resubmittable":
        setLocked(true);
        setServerError("This licence can no longer be resubmitted. Contact your clinic administrator for next steps.");
        return;
      case "rate-limited":
      case "error":
        setServerError(failure.message);
        return;
    }
  });

  if (submitted) {
    return (
      <div className="w-full max-w-[440px] space-y-6 rounded-2xl border border-slate-200/80 bg-white p-6 text-center shadow-sm sm:p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
          <BadgeCheck size={26} aria-hidden />
        </span>
        <div className="space-y-2">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900" role="status">
            Licence submitted
          </h1>
          <p className="text-sm text-slate-600">Your account is pending verification. You&apos;ll be able to sign in once an administrator verifies it.</p>
        </div>
        <Button asChild size="lg" className="w-full">
          <Link href="/signin">Back to sign in</Link>
        </Button>
      </div>
    );
  }

  const disabled = isSubmitting || locked;

  return (
    <div className="w-full max-w-[440px] space-y-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm sm:p-8">
      <header className="space-y-1.5">
        <h1 className="text-xl font-semibold tracking-tight text-slate-900">Your licence was rejected</h1>
        <p className="text-sm text-slate-600">Hi {status.firstName}, review the reason below, correct your licence number and resubmit.</p>
      </header>

      <div className="space-y-1 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
        <p className="font-medium">Reason{rejectedAt ? ` · rejected ${rejectedAt}` : ""}</p>
        <p className="whitespace-pre-line text-red-800">{status.rejectionReason?.trim() || "No reason was given. Contact your clinic administrator for details."}</p>
      </div>

      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <FormAlert message={serverError} />
        <AuthField
          label="Licence number"
          autoComplete="off"
          spellCheck={false}
          maxLength={LICENSE_NUMBER_MAX}
          disabled={disabled}
          error={errors.licenseNumber?.message}
          {...register("licenseNumber")}
        />
        <div className="space-y-1.5">
          <label htmlFor="license-note" className="text-[13px] font-medium text-slate-900">
            Note for the reviewer <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <textarea
            id="license-note"
            rows={4}
            maxLength={LICENSE_NOTE_MAX}
            disabled={disabled}
            aria-invalid={Boolean(errors.note)}
            aria-describedby={errors.note ? "license-note-error" : undefined}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-60"
            {...register("note")}
          />
          {errors.note && (
            <p id="license-note-error" role="alert" className="text-xs font-medium text-red-700">
              {errors.note.message}
            </p>
          )}
        </div>
        <Button type="submit" size="lg" className="w-full" disabled={disabled}>
          {isSubmitting ? "Submitting..." : "Resubmit licence"}
        </Button>
      </form>

      <Link href="/signin" className="block text-center text-sm font-medium text-slate-600 underline-offset-4 hover:underline">
        Back to sign in
      </Link>
    </div>
  );
}
