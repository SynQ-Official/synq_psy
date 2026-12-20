"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, BadgeCheck, Check } from "lucide-react";
import { registerPsychologist } from "@/features/auth/actions/auth";
import type { ClinicianRole, PsychologistRegisterDto } from "@/lib/api/psychologist";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AuthField, FormAlert } from "@/features/auth/components/AuthField";
import { PasswordChecklist } from "@/features/auth/components/PasswordChecklist";
import { makeClinicianPasswordSchema, evaluateClinicianPassword } from "@/features/auth/password";
import { useI18n } from "@/i18n/I18nProvider";
import type { T } from "@/i18n/server";
import { cn } from "@/lib/utils";
import { phoneIssue } from "@/lib/phone";
import { fieldErrorMessage, fieldErrorFor } from "@/lib/api/field-errors";

// CARE_COORDINATOR is not self-signup: an admin creates coordinators (G-22a).
const ROLES: readonly ClinicianRole[] = ["PSYCHIATRIST", "PSYCHOLOGIST", "THERAPIST", "NURSE"];

const AUTHORITIES: readonly PsychologistRegisterDto["authority"][] = ["DOH_ABU_DHABI", "DHA", "MOHAP", "OTHER"];

const mustAccept = (message: string) => z.boolean().refine((value) => value, { message });

function makeSignupSchema(t: T) {
  return z
    .object({
      firstName: z.string().trim().min(1, t("auth.signup.firstNameRequired")),
      lastName: z.string().trim().min(1, t("auth.signup.lastNameRequired")),
      email: z.string().trim().min(1, t("auth.email.required")).email(t("auth.email.invalid")),
      phone: z
        .string()
        .trim()
        .optional()
        .superRefine((value, ctx) => {
          const issue = value ? phoneIssue(value) : null;
          if (issue) ctx.addIssue({ code: "custom", message: fieldErrorMessage(issue, t) });
        }),
      password: makeClinicianPasswordSchema(t),
      authority: z.enum(["DOH_ABU_DHABI", "DHA", "MOHAP", "OTHER"]),
      authorityName: z.string().trim().optional(),
      licenseNumber: z.string().trim().min(1, t("auth.signup.licenseRequired")),
      clinicalRole: z.enum(["PSYCHIATRIST", "PSYCHOLOGIST", "THERAPIST", "NURSE"]),
      termsAccepted: mustAccept(t("auth.signup.termsRequired")),
      safetyAlertsAccepted: mustAccept(t("auth.signup.safetyRequired")),
      monitoringNoticeAccepted: mustAccept(t("auth.signup.monitoringRequired")),
    })
    .refine((data) => data.authority !== "OTHER" || Boolean(data.authorityName), {
      path: ["authorityName"],
      message: t("auth.signup.authorityNameRequired"),
    });
}

type SignupValues = z.infer<ReturnType<typeof makeSignupSchema>>;

const STEPS = [
  { titleKey: "auth.signup.stepDetails", fields: ["firstName", "lastName", "email", "phone", "password"] },
  { titleKey: "auth.signup.stepLicense", fields: ["authority", "authorityName", "licenseNumber", "clinicalRole", "termsAccepted", "safetyAlertsAccepted", "monitoringNoticeAccepted"] },
] as const satisfies ReadonlyArray<{ titleKey: string; fields: ReadonlyArray<keyof SignupValues> }>;

const STRENGTH_KEYS = ["none", "weak", "fair", "good", "strong", "strong"] as const;

/** Share of the policy rules met (0 to 5), drawn as a bar; the checklist stays the authoritative guide. */
function passwordStrength(value: string) {
  const score = evaluateClinicianPassword(value).filter((rule) => rule.passed).length;
  return { score, labelKey: `auth.signup.strength.${STRENGTH_KEYS[score]}` as const };
}

export function SignupScreen() {
  const reduceMotion = useReducedMotion();
  const { t, dir } = useI18n();
  const signupSchema = useMemo(() => makeSignupSchema(t), [t]);
  const [step, setStep] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    trigger,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({
    resolver: zodResolver(signupSchema),
    mode: "onTouched",
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      password: "",
      authority: "DHA",
      authorityName: "",
      licenseNumber: "",
      clinicalRole: "PSYCHOLOGIST",
      termsAccepted: false,
      safetyAlertsAccepted: false,
      monitoringNoticeAccepted: false,
    },
  });

  const [password, authority] = useWatch({ control, name: ["password", "authority"] });
  const strength = useMemo(() => passwordStrength(password ?? ""), [password]);

  const next = async () => {
    if (await trigger([...STEPS[0].fields], { shouldFocus: true })) setStep(1);
  };

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const dto: PsychologistRegisterDto = {
      ...values,
      phone: values.phone || undefined,
      authorityName: values.authority === "OTHER" ? values.authorityName : undefined,
    };
    const result = await registerPsychologist(dto);
    if (!result.success) {
      // A refused phone belongs to its own field; anything else stays in the form alert.
      const phone = fieldErrorFor(result.errors, "phone");
      if (phone) {
        setStep(0);
        setError("phone", { message: fieldErrorMessage(phone.code, t) }, { shouldFocus: true });
      } else setServerError(result.error);
      return;
    }
    setSuccess(result.data.message);
  });

  const forward = dir === "rtl" ? -1 : 1; // steps advance in the reading direction
  const slide = reduceMotion
    ? {}
    : { initial: { opacity: 0, x: 12 * forward }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -12 * forward }, transition: { duration: 0.2 } };

  if (success) {
    return (
      <motion.div {...(reduceMotion ? {} : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } })} className="w-full max-w-[440px] text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
          <BadgeCheck size={26} aria-hidden />
        </span>
        <h1 className="mt-6 text-[1.75rem] font-semibold tracking-tight text-slate-900">{t("auth.signup.successTitle")}</h1>
        <p className="mt-2 text-sm text-slate-600">{success}</p>
        <div className="mt-6 rounded-xl border border-slate-200/80 bg-slate-50 p-4 text-start">
          <p className="text-sm font-semibold text-slate-900">{t("auth.signup.whatNext")}</p>
          <p className="mt-1 text-sm text-slate-600">{t("auth.signup.whatNextBody")}</p>
        </div>
        <Button asChild size="lg" className="mt-6 w-full">
          <Link href="/signin">
            {t("auth.signup.backToSignIn")} <ArrowRight size={16} aria-hidden />
          </Link>
        </Button>
      </motion.div>
    );
  }

  return (
    <div className="w-full max-w-[480px]">
      <header>
        <h1 className="text-[1.75rem] font-semibold tracking-tight text-slate-900">{t("auth.signup.title")}</h1>
        <p className="mt-1.5 text-sm text-slate-600">{t("auth.signup.subtitle")}</p>
      </header>

      <ol className="mt-6 grid grid-cols-2 gap-2" aria-label={t("auth.signup.progress")}>
        {STEPS.map((item, index) => (
          <li key={item.titleKey} aria-current={index === step ? "step" : undefined}>
            <span className={cn("block h-1 rounded-full transition-colors", index <= step ? "bg-slate-900" : "bg-slate-200")} />
            <span className={cn("mt-2 flex items-center gap-1.5 text-xs font-medium", index <= step ? "text-slate-900" : "text-slate-500")}>
              {index < step && <Check size={12} aria-hidden />}
              {index + 1}. {t(item.titleKey)}
            </span>
          </li>
        ))}
      </ol>

      <form onSubmit={onSubmit} noValidate className="mt-7">
        <AnimatePresence mode="wait" initial={false}>
          {step === 0 ? (
            <motion.fieldset key="details" {...slide} className="space-y-4">
              <legend className="sr-only">{t("auth.signup.stepDetails")}</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <AuthField label={t("auth.signup.firstName")} autoComplete="given-name" error={errors.firstName?.message} {...register("firstName")} />
                <AuthField label={t("auth.signup.lastName")} autoComplete="family-name" error={errors.lastName?.message} {...register("lastName")} />
              </div>
              <AuthField label={t("auth.signup.workEmail")} type="email" autoComplete="email" inputMode="email" autoCapitalize="none" placeholder="you@clinic.com" error={errors.email?.message} {...register("email")} />
              <AuthField label={t("auth.signup.phone")} optional type="tel" autoComplete="tel" inputMode="tel" placeholder="+971 50 123 4567" error={errors.phone?.message} {...register("phone")} />
              <AuthField
                label={t("auth.signup.password")}
                revealable
                autoComplete="new-password"
                error={errors.password?.message}
                aria-describedby="password-rules"
                {...register("password")}
              />
              <div className="space-y-2">
                <span className="flex items-center gap-2" aria-hidden>
                  <span className="flex flex-1 gap-1">
                    {[1, 2, 3, 4, 5].map((level) => (
                      <span
                        key={level}
                        className={cn(
                          "h-1 flex-1 rounded-full transition-colors",
                          strength.score >= level ? (strength.score <= 2 ? "bg-amber-400" : "bg-emerald-500") : "bg-slate-200",
                        )}
                      />
                    ))}
                  </span>
                  <span className="w-16 text-end text-xs text-slate-500">{password ? t(strength.labelKey) : ""}</span>
                </span>
                <PasswordChecklist id="password-rules" value={password ?? ""} />
              </div>
              <Button type="button" size="lg" className="mt-2 w-full" onClick={next}>
                {t("auth.signup.next")} <ArrowRight size={16} aria-hidden />
              </Button>
            </motion.fieldset>
          ) : (
            <motion.fieldset key="license" {...slide} className="space-y-4">
              <legend className="sr-only">{t("auth.signup.stepLicense")}</legend>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-[13px] font-medium text-slate-900" id="authority-label">{t("auth.signup.authority")}</label>
                  <Controller
                    control={control}
                    name="authority"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger aria-labelledby="authority-label" className="h-11 rounded-xl">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {AUTHORITIES.map((value) => (
                            <SelectItem key={value} value={value}>{t(`auth.signup.authorities.${value}`)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
                <AuthField label={t("auth.signup.licenseNumber")} autoComplete="off" error={errors.licenseNumber?.message} {...register("licenseNumber")} />
              </div>
              {authority === "OTHER" && (
                <AuthField label={t("auth.signup.authorityName")} error={errors.authorityName?.message} {...register("authorityName")} />
              )}
              <div className="space-y-1.5">
                <label className="text-[13px] font-medium text-slate-900" id="role-label">{t("auth.signup.clinicalRole")}</label>
                <Controller
                  control={control}
                  name="clinicalRole"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger aria-labelledby="role-label" className="h-11 rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {ROLES.map((value) => (
                          <SelectItem key={value} value={value}>{t(`common.roles.${value}`)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-4">
                <p className="text-[13px] font-semibold text-slate-900">{t("auth.signup.termsTitle")}</p>
                {(["termsAccepted", "safetyAlertsAccepted", "monitoringNoticeAccepted"] as const).map((name) => (
                  <Controller
                    key={name}
                    control={control}
                    name={name}
                    render={({ field, fieldState }) => (
                      <div>
                        <label className="flex cursor-pointer items-start gap-3 text-[13px] leading-5 text-slate-700">
                          <Checkbox
                            checked={field.value}
                            onCheckedChange={(checked) => field.onChange(checked === true)}
                            onBlur={field.onBlur}
                            aria-invalid={Boolean(fieldState.error)}
                            className="mt-0.5"
                          />
                          <span>{t(`auth.signup.terms.${name}`)}</span>
                        </label>
                        {fieldState.error && <p role="alert" className="ms-7 mt-1 text-xs font-medium text-red-700">{fieldState.error.message}</p>}
                      </div>
                    )}
                  />
                ))}
              </div>

              <FormAlert message={serverError} />

              <div className="flex gap-3 pt-1">
                <Button type="button" variant="secondary" size="lg" onClick={() => setStep(0)} disabled={isSubmitting}>
                  <ArrowLeft size={16} aria-hidden /> {t("auth.signup.back")}
                </Button>
                <Button type="submit" size="lg" loading={isSubmitting} className="flex-1">
                  {isSubmitting ? t("auth.signup.submitting") : t("auth.signup.create")}
                </Button>
              </div>
            </motion.fieldset>
          )}
        </AnimatePresence>
      </form>

      <div className="mt-8 border-t border-slate-100 pt-6 text-center text-sm text-slate-600">
        {t("auth.signup.alreadyApproved")}{" "}
        <Link href="/signin" className="font-semibold text-teal-700 underline-offset-4 hover:text-teal-800 hover:underline">
          {t("auth.signup.signIn")}
        </Link>
      </div>
    </div>
  );
}
