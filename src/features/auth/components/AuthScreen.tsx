"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, useReducedMotion } from "framer-motion";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ArrowLeft, ArrowRight, Lock, Mail, Smartphone } from "lucide-react";
import { loginPsychologist, verifyPsychologist2fa } from "@/features/auth/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { AuthField, FormAlert } from "@/features/auth/components/AuthField";
import { PsyTwoFactorSetup } from "@/features/auth/components/PsyTwoFactorSetup";
import { homeRoute } from "@/features/auth/lib/home-route";
import { useI18n } from "@/i18n/I18nProvider";
import type { T } from "@/i18n/server";

function makeSignInSchema(t: T) {
  return z.object({
    email: z.string().trim().min(1, t("auth.email.required")).email(t("auth.email.invalid")),
    password: z.string().min(1, t("auth.signin.passwordRequired")),
  });
}

type SignInValues = z.infer<ReturnType<typeof makeSignInSchema>>;

type Step = "credentials" | "verify" | "setup";

const RECOVERY_RE = /^[A-Z2-9]{4}-[A-Z2-9]{4}$/;

function formatRecoveryCode(value: string): string {
  const clean = value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export default function AuthScreen({ notice }: { notice?: string }) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const { t } = useI18n();
  const signInSchema = useMemo(() => makeSignInSchema(t), [t]);
  const [serverError, setServerError] = useState<string | null>(notice ?? null);
  const [step, setStep] = useState<Step>("credentials");
  const [tempToken, setTempToken] = useState<string | null>(null);
  const [setupToken, setSetupToken] = useState<string | null>(null);

  const [verifyCode, setVerifyCode] = useState("");
  const [useRecoveryCode, setUseRecoveryCode] = useState(false);
  const [recoveryInput, setRecoveryInput] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    mode: "onTouched",
    defaultValues: { email: "", password: "" },
  });

  // Go straight to the role's home: bouncing through /dashboard plus a concurrent refresh() could leave a blank /dashboard.
  const finish = (role?: string) => router.replace(homeRoute(role));

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setServerError(null);
    const result = await loginPsychologist(email, password);
    if ("requires2fa" in result) {
      setTempToken(result.tempToken);
      setStep("verify");
      return;
    }
    if ("requires2faSetup" in result) {
      setSetupToken(result.setupToken);
      setStep("setup");
      return;
    }
    if ("requiresLicenseReview" in result) {
      router.replace("/license-review");
      return;
    }
    if (!result.success) {
      setServerError(result.error || t("auth.actions.unableToSignIn"));
      return;
    }
    finish(result.user.role);
  });

  const verify = async (token: string) => {
    if (!tempToken) return;
    const normalized = token.trim().toUpperCase();
    const valid = /^\d{6}$/.test(normalized) || RECOVERY_RE.test(normalized);
    if (!valid || verifying) return;
    setVerifying(true);
    setVerifyError(null);
    try {
      const result = await verifyPsychologist2fa(tempToken, normalized);
      if (!result.success) {
        setVerifyError(result.error);
        setVerifyCode("");
        return;
      }
      finish(result.user.role);
    } finally {
      setVerifying(false);
    }
  };

  const backToCredentials = () => {
    setStep("credentials");
    setTempToken(null);
    setSetupToken(null);
    setVerifyCode("");
    setRecoveryInput("");
    setUseRecoveryCode(false);
    setVerifyError(null);
    setServerError(null);
  };

  return (
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="synq-ribbon-top w-full max-w-[380px] space-y-6 overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-6 shadow-md sm:p-8"
    >
      {step === "credentials" && (
        <>
          <header className="space-y-1.5">
            <h1 className="text-xl font-semibold tracking-tight text-slate-900">{t("auth.signin.title")}</h1>
            <p className="text-sm text-slate-600">{t("auth.signin.subtitle")}</p>
          </header>

          <form onSubmit={onSubmit} noValidate className="space-y-4">
            <AuthField
              label={t("auth.email.label")}
              type="email"
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="you@clinic.com"
              icon={<Mail size={16} />}
              disabled={isSubmitting}
              error={errors.email?.message}
              {...register("email")}
            />

            <AuthField
              label={t("auth.signin.passwordLabel")}
              revealable
              autoComplete="current-password"
              placeholder={t("auth.signin.passwordPlaceholder")}
              icon={<Lock size={16} />}
              disabled={isSubmitting}
              error={errors.password?.message}
              {...register("password")}
            />

            <FormAlert message={serverError} />

            <Button type="submit" size="lg" loading={isSubmitting} className="group h-11 w-full text-[15px]">
              {isSubmitting ? t("auth.signin.signingIn") : t("auth.signin.continue")}
              {!isSubmitting && <ArrowRight size={16} aria-hidden className="transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />}
            </Button>
          </form>

          <p className="text-center text-xs text-slate-500">
            <Link href="/forgot-password" className="font-medium text-teal-700 underline-offset-4 hover:text-teal-800 hover:underline">
              {t("auth.signin.forgot")}
            </Link>
          </p>

          <div className="border-t border-slate-100 pt-6 text-center text-sm text-slate-600">
            {t("auth.signin.newToSynq")}{" "}
            <Link href="/signup" className="font-semibold text-teal-700 underline-offset-4 hover:text-teal-800 hover:underline">
              {t("auth.signin.requestAccess")}
            </Link>
          </div>
        </>
      )}

      {step === "verify" && (
        <>
          <header className="space-y-2.5">
            <span className="grid size-11 place-items-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/15">
              <Smartphone size={20} aria-hidden />
            </span>
            <h1 className="pt-1 text-2xl font-semibold tracking-tight text-slate-900">{t("auth.twoFactor.verifyTitle")}</h1>
            <p className="text-sm text-slate-600">
              {useRecoveryCode ? t("auth.twoFactor.recoveryHint") : t("auth.twoFactor.codeHint")}
            </p>
          </header>

          {useRecoveryCode ? (
            <div className="space-y-1.5">
              <label htmlFor="recovery-code" className="text-[13px] font-medium text-slate-900">
                {t("auth.twoFactor.recoveryLabel")}
              </label>
              <Input
                id="recovery-code"
                autoFocus
                autoComplete="one-time-code"
                placeholder="XXXX-XXXX"
                value={recoveryInput}
                onChange={(e) => setRecoveryInput(formatRecoveryCode(e.target.value))}
                disabled={verifying}
                className="h-11 text-center font-mono text-[15px] tracking-[0.2em]"
              />
            </div>
          ) : (
            <div className="flex justify-center">
              <InputOTP
                maxLength={6}
                pattern={REGEXP_ONLY_DIGITS}
                value={verifyCode}
                onChange={setVerifyCode}
                onComplete={verify}
                disabled={verifying}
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
          )}

          <FormAlert message={verifyError} />

          <div className="space-y-2">
            <Button
              size="lg"
              loading={verifying}
              disabled={useRecoveryCode ? !RECOVERY_RE.test(recoveryInput) : verifyCode.length !== 6}
              onClick={() => verify(useRecoveryCode ? recoveryInput : verifyCode)}
              className="h-11 w-full"
            >
              {t("auth.twoFactor.verify")}
            </Button>
            <button
              type="button"
              onClick={() => {
                setUseRecoveryCode((v) => !v);
                setVerifyError(null);
              }}
              disabled={verifying}
              className="w-full cursor-pointer py-1 text-center text-[13px] font-medium text-teal-700 transition-colors hover:text-teal-800 hover:underline disabled:opacity-50"
            >
              {useRecoveryCode ? t("auth.twoFactor.useAuthenticator") : t("auth.twoFactor.useRecovery")}
            </button>
            <Button variant="secondary" onClick={backToCredentials} disabled={verifying} className="w-full">
              <ArrowLeft size={16} aria-hidden /> {t("auth.twoFactor.differentAccount")}
            </Button>
          </div>
        </>
      )}

      {step === "setup" && setupToken && (
        <>
          <header className="space-y-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{t("auth.twoFactor.setupTitle")}</h1>
            <p className="text-sm text-slate-600">{t("auth.twoFactor.setupIntro")}</p>
          </header>
          <PsyTwoFactorSetup bearer={setupToken} onComplete={finish} onCancel={backToCredentials} />
        </>
      )}
    </motion.div>
  );
}
