"use client";

import { useEffect, useState } from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Check, Copy, Download, KeyRound, ScanLine, ShieldCheck, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { confirmPsychologist2fa, enablePsychologist2fa } from "@/features/auth/actions/auth";
import type { TwoFactorEnrollment } from "@/lib/api/psychologist";
import { FormAlert } from "@/features/auth/components/AuthField";
import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";

const STEPS = ["auth.twoFactor.steps.scan", "auth.twoFactor.steps.verify", "auth.twoFactor.steps.backup"] as const;

/**
 * Clinician TOTP enrolment wizard. Pass the setup token on the sign-in path;
 * omit it in-session (the session bearer is attached automatically).
 * Recovery codes are issued exactly once and must be saved before closing.
 */
export function PsyTwoFactorSetup({
  bearer,
  onComplete,
  onCancel,
}: {
  bearer?: string;
  /** Receives the confirmed user's role when known (sign-in enrolment). */
  onComplete: (role?: string) => void;
  onCancel?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [enrollment, setEnrollment] = useState<TwoFactorEnrollment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [role, setRole] = useState<string | undefined>(undefined);
  const [keyCopied, setKeyCopied] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const { t } = useI18n();

  useEffect(() => {
    let cancelled = false;
    enablePsychologist2fa(bearer).then((result) => {
      if (cancelled) return;
      if (result.success) setEnrollment(result.enrollment);
      else setLoadError(result.error);
    });
    return () => {
      cancelled = true;
    };
    // Re-fetch only on explicit retry; the bearer is fixed for the wizard lifetime.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const confirm = async (token: string) => {
    if (token.length !== 6 || pending) return;
    setPending(true);
    setError(null);
    try {
      const result = await confirmPsychologist2fa(token, bearer);
      if (!result.success) {
        setError(result.error);
        setCode("");
        return;
      }
      setBackupCodes(result.backupCodes);
      setRole(result.user.role);
      setStep(2);
      toast.success(t("auth.twoFactor.verified"));
    } finally {
      setPending(false);
    }
  };

  const copyKey = async () => {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secret);
      setKeyCopied(true);
      setTimeout(() => setKeyCopied(false), 1500);
    } catch {
      toast.error(t("auth.twoFactor.copyFailedKey"));
    }
  };

  const copyAll = async () => {
    if (!backupCodes?.length) return;
    try {
      await navigator.clipboard.writeText(backupCodes.join("\n"));
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 1500);
    } catch {
      toast.error(t("auth.twoFactor.copyFailedCodes"));
    }
  };

  const download = () => {
    if (!backupCodes?.length) return;
    const body = [
      t("auth.twoFactor.file.header"),
      t("auth.twoFactor.file.note"),
      "",
      ...backupCodes,
      "",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([body], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "synq-recovery-codes.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  if (loadError) {
    return (
      <div className="space-y-4">
        <FormAlert message={loadError} />
        <div className="flex gap-2">
          {onCancel && (
            <Button variant="secondary" onClick={onCancel}>
              {t("auth.twoFactor.back")}
            </Button>
          )}
          <Button
            onClick={() => {
              setLoadError(null);
              setEnrollment(null);
              setAttempt((n) => n + 1);
            }}
          >
            {t("auth.twoFactor.retry")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <ol className="flex items-center gap-2" aria-label={t("auth.twoFactor.stepOf", { current: step + 1, total: STEPS.length })}>
        {STEPS.map((labelKey, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={labelKey} className={cn("flex min-w-0 items-center gap-2", i < STEPS.length - 1 ? "flex-1" : "flex-none")}>
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full text-[10px] font-semibold",
                  done && "bg-slate-900 text-white",
                  active && "bg-teal-50 text-teal-700 ring-1 ring-teal-600/40",
                  !done && !active && "bg-slate-100 text-slate-400",
                )}
              >
                {done ? <Check size={12} strokeWidth={3} aria-hidden /> : i + 1}
              </span>
              <span className={cn("whitespace-nowrap text-xs", active ? "font-semibold text-slate-900" : "sr-only")}>
                {t(labelKey)}
              </span>
              {i < STEPS.length - 1 && <span className={cn("h-px min-w-4 flex-1", done || active ? "bg-slate-900" : "bg-slate-200")} aria-hidden />}
            </li>
          );
        })}
      </ol>

      {step === 0 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ScanLine size={16} aria-hidden className="text-teal-700" />
              {t("auth.twoFactor.scanTitle")}
            </p>
            <p className="text-[13px] text-slate-500">{t("auth.twoFactor.scanApps")}</p>
          </div>
          <div className="flex flex-col items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 sm:flex-row sm:items-start">
            {enrollment ? (
              // Data URL generated by the backend (qrcode.toDataURL); not a remote image.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={enrollment.qr_code} alt={t("auth.twoFactor.qrAlt")} className="size-36 shrink-0 rounded-lg border border-slate-200 bg-white p-1.5" />
            ) : (
              <span aria-label={t("auth.twoFactor.loadingQr")} className="size-36 shrink-0 animate-pulse rounded-lg bg-slate-200/70" />
            )}
            <div className="w-full min-w-0 flex-1 space-y-1.5 text-center sm:text-start">
              <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500 sm:justify-start">
                <KeyRound size={14} aria-hidden /> {t("auth.twoFactor.manualKey")}
              </p>
              {enrollment ? (
                <button
                  type="button"
                  onClick={copyKey}
                  title={t("auth.twoFactor.copyKey")}
                  className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-700 transition-colors hover:border-slate-300 hover:text-slate-900"
                >
                  <span className="break-all text-start">{enrollment.secret}</span>
                  {keyCopied ? <Check size={14} aria-hidden className="shrink-0 text-emerald-600" /> : <Copy size={14} aria-hidden className="shrink-0" />}
                </button>
              ) : (
                <span className="block h-4 w-40 animate-pulse rounded bg-slate-200/70" aria-hidden />
              )}
            </div>
          </div>
          <div className="flex gap-2">
            {onCancel && (
              <Button variant="secondary" onClick={onCancel} className="flex-1">
                {t("auth.twoFactor.cancel")}
              </Button>
            )}
            <Button onClick={() => setStep(1)} disabled={!enrollment} className="flex-1">
              {t("auth.twoFactor.continue")}
            </Button>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Smartphone size={16} aria-hidden className="text-teal-700" />
              {t("auth.twoFactor.codeTitle")}
            </p>
            <p className="text-[13px] text-slate-500">{t("auth.twoFactor.codeHelp")}</p>
          </div>
          <div className="flex justify-center">
            <InputOTP
              maxLength={6}
              pattern={REGEXP_ONLY_DIGITS}
              value={code}
              onChange={setCode}
              onComplete={confirm}
              disabled={!enrollment || pending}
              autoFocus
              aria-label={t("auth.twoFactor.codeLabel")}
            >
              <InputOTPGroup>
                {[0, 1, 2].map((i) => (
                  <InputOTPSlot key={i} index={i} />
                ))}
              </InputOTPGroup>
              <span className="text-slate-400" aria-hidden>
                –
              </span>
              <InputOTPGroup>
                {[3, 4, 5].map((i) => (
                  <InputOTPSlot key={i} index={i} />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          <FormAlert message={error} />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setStep(0)} disabled={pending} className="flex-1">
              {t("auth.twoFactor.back")}
            </Button>
            <Button onClick={() => confirm(code)} loading={pending} disabled={code.length !== 6 || !enrollment} className="flex-1">
              {t("auth.twoFactor.verify")}
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck size={16} aria-hidden className="text-teal-700" />
              {t("auth.twoFactor.codesTitle")}
            </p>
            <p className="text-[13px] leading-5 text-slate-500">
              {t("auth.twoFactor.codesIntro")}{" "}
              <strong className="font-semibold text-slate-700">{t("auth.twoFactor.codesOnlyNow")}</strong> {t("auth.twoFactor.codesAfter")}
            </p>
          </div>
          <ol className="grid grid-cols-2 gap-2" aria-label={t("auth.twoFactor.recoveryCodes")}>
            {(backupCodes ?? []).map((c) => (
              <li
                key={c}
                className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-3 py-2 text-center font-mono text-[13px] font-medium tracking-wider text-slate-900"
              >
                {c}
              </li>
            ))}
          </ol>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={copyAll} disabled={!backupCodes?.length} className="flex-1">
              {copiedAll ? <Check size={16} aria-hidden className="text-emerald-600" /> : <Copy size={16} aria-hidden />}
              {copiedAll ? t("auth.twoFactor.copied") : t("auth.twoFactor.copyAll")}
            </Button>
            <Button variant="secondary" onClick={download} disabled={!backupCodes?.length} className="flex-1">
              <Download size={16} aria-hidden />
              {t("auth.twoFactor.download")}
            </Button>
          </div>
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 px-3 py-2.5 text-[13px] leading-5 text-slate-500 transition-colors has-checked:border-teal-600/40 has-checked:bg-teal-50/50 has-checked:text-slate-700">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(e) => setAcknowledged(e.target.checked)}
              className="mt-0.5 size-4 shrink-0 cursor-pointer accent-teal-700"
            />
            <span>{t("auth.twoFactor.codesAck")}</span>
          </label>
          <Button onClick={() => onComplete(role)} disabled={!acknowledged} className="w-full">
            {t("auth.twoFactor.finish")}
          </Button>
        </div>
      )}
    </div>
  );
}
