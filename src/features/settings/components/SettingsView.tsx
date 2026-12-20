"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bell, Building2, Check, Circle, KeyRound, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { updatePsychologistProfile } from "@/features/settings/actions/settings";
import { logoutPsychologist } from "@/features/auth/actions/auth";
import { PsyTwoFactorSetup } from "@/features/auth/components/PsyTwoFactorSetup";
import type { PsychologistProfile } from "@/lib/api/psychologist";
import type { ClinicianRole } from "@/lib/api/psychologist-types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger, underlineTabsList, underlineTabsTrigger } from "@/components/ui/tabs";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { Panel } from "@/components/layout/Kpi";
import { useNow } from "@/hooks/use-now";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META, type Locale } from "@/i18n/config";
import type { TKey } from "@/i18n/messages";
import { cn } from "@/lib/utils";
import { ActionError, unwrapped } from "@/lib/api/action-result";
import { phoneIssue } from "@/lib/phone";
import { fieldErrorFor, fieldErrorMessage } from "@/lib/api/field-errors";

/** Built with `t` so validation messages follow the active language. */
const makeProfileSchema = (t: (key: TKey) => string) =>
  z.object({
    firstName: z.string().trim().min(1, t("inbox.settings.validation.firstName")),
    lastName: z.string().trim().min(1, t("inbox.settings.validation.lastName")),
    phone: z
      .string()
      .trim()
      .superRefine((value, ctx) => {
        const issue = value === "" ? null : phoneIssue(value);
        if (issue) ctx.addIssue({ code: "custom", message: fieldErrorMessage(issue, t) });
      }),
    specialties: z.string().trim(),
    avatarUrl: z.string().trim().url(t("inbox.settings.validation.avatarUrl")).or(z.literal("")),
  });
type ProfileFormValues = z.infer<ReturnType<typeof makeProfileSchema>>;

const ROLE_KEY: Record<ClinicianRole, TKey> = {
  PSYCHIATRIST: "common.roles.PSYCHIATRIST",
  PSYCHOLOGIST: "common.roles.PSYCHOLOGIST",
  THERAPIST: "common.roles.THERAPIST",
  NURSE: "common.roles.NURSE",
  CARE_COORDINATOR: "common.roles.CARE_COORDINATOR",
};

const profileDefaults = (profile: Pick<PsychologistProfile, 'firstName' | 'lastName' | 'phone' | 'specialties' | 'avatarUrl'>): ProfileFormValues => ({
  firstName: profile.firstName ?? "",
  lastName: profile.lastName ?? "",
  phone: profile.phone ?? "",
  specialties: profile.specialties.join(", "),
  avatarUrl: profile.avatarUrl ?? "",
});

const splitSpecialties = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean);
const formatDate = (value: string | null | undefined, locale: Locale) =>
  (value ? new Intl.DateTimeFormat(LOCALE_META[locale].bcp47, { dateStyle: "medium" }).format(new Date(value)) : null);

export function SettingsView({ profile }: { profile: PsychologistProfile }) {
  const { t } = useI18n();
  return (
    <div className="space-y-6">
      <DashboardPageHeader eyebrow={t("inbox.settings.eyebrow")} title={t("inbox.settings.title")} description={t("inbox.settings.description")} />
      <Tabs defaultValue="profile">
        <TabsList aria-label={t("inbox.settings.tabsLabel")} className={underlineTabsList}>
          <TabsTrigger value="profile" className={underlineTabsTrigger}><UserRound size={14} aria-hidden /> {t("inbox.settings.tabs.profile")}</TabsTrigger>
          <TabsTrigger value="preferences" className={underlineTabsTrigger}><Bell size={14} aria-hidden /> {t("inbox.settings.tabs.preferences")}</TabsTrigger>
          <TabsTrigger value="security" className={underlineTabsTrigger}><ShieldCheck size={14} aria-hidden /> {t("inbox.settings.tabs.security")}</TabsTrigger>
          <TabsTrigger value="clinic" className={underlineTabsTrigger}><Building2 size={14} aria-hidden /> {t("inbox.settings.tabs.clinic")}</TabsTrigger>
        </TabsList>
        <TabsContent value="profile" className="mt-6"><ProfileTab profile={profile} /></TabsContent>
        <TabsContent value="preferences" className="mt-6"><PreferencesTab profile={profile} /></TabsContent>
        <TabsContent value="security" className="mt-6"><SecurityTab profile={profile} /></TabsContent>
        <TabsContent value="clinic" className="mt-6"><ClinicTab profile={profile} /></TabsContent>
      </Tabs>
    </div>
  );
}

function ProfileTab({ profile }: { profile: PsychologistProfile }) {
  const router = useRouter();
  const { t } = useI18n();
  const schema = useMemo(() => makeProfileSchema(t), [t]);
  const form = useForm<ProfileFormValues>({ resolver: zodResolver(schema), defaultValues: profileDefaults(profile) });
  const values = useWatch({ control: form.control });
  const { isDirty, isSubmitting } = form.formState;

  const checks = useMemo(
    () => [
      { label: t("inbox.settings.profile.checks.fullName"), done: Boolean(values.firstName && values.lastName) },
      { label: t("inbox.settings.profile.checks.phone"), done: Boolean(values.phone) },
      { label: t("inbox.settings.profile.checks.specialty"), done: splitSpecialties(values.specialties ?? "").length > 0 },
      { label: t("inbox.settings.profile.checks.license"), done: Boolean(profile.license?.status) },
      { label: t("inbox.settings.profile.checks.terms"), done: Boolean(profile.termsAcceptedAt) },
    ],
    [t, values.firstName, values.lastName, values.phone, values.specialties, profile.license?.status, profile.termsAcceptedAt],
  );
  const completed = checks.filter((item) => item.done).length;

  const save = form.handleSubmit(async (data) => {
    try {
      const result = await unwrapped(updatePsychologistProfile)({
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone || undefined,
        specialties: splitSpecialties(data.specialties),
        avatarUrl: data.avatarUrl || undefined,
      });
      form.reset(profileDefaults(result.psychologist));
      toast.success(t("inbox.settings.profile.updated"));
      router.refresh();
    } catch (error) {
      // A phone the API refuses is shown on its field, in the reader's language; any other failure keeps the toast.
      const phone = error instanceof ActionError ? fieldErrorFor(error.errors, "phone") : undefined;
      if (phone) form.setError("phone", { message: fieldErrorMessage(phone.code, t) }, { shouldFocus: true });
      else toast.error(error instanceof Error ? error.message : t("inbox.settings.profile.updateFailed"));
    }
  });

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Panel title={t("inbox.settings.profile.title")} description={t("inbox.settings.profile.description")}>
        <Form {...form}>
          <form onSubmit={save} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField control={form.control} name="firstName" render={({ field }) => (
                <FormItem><FormLabel>{t("inbox.settings.profile.firstName")}</FormLabel><FormControl><Input {...field} autoComplete="given-name" /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="lastName" render={({ field }) => (
                <FormItem><FormLabel>{t("inbox.settings.profile.lastName")}</FormLabel><FormControl><Input {...field} autoComplete="family-name" /></FormControl><FormMessage /></FormItem>
              )} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="settings-email" className="text-sm font-medium text-slate-900">{t("inbox.settings.profile.workEmail")}</label>
                <Input id="settings-email" value={profile.email} disabled readOnly aria-describedby="settings-email-hint" />
                <p id="settings-email-hint" className="text-xs text-slate-500">{t("inbox.settings.profile.workEmailHint")}</p>
              </div>
              <FormField control={form.control} name="phone" render={({ field }) => (
                <FormItem><FormLabel>{t("inbox.settings.profile.phone")}</FormLabel><FormControl><Input {...field} type="tel" autoComplete="tel" placeholder="+971 50 000 0000" /></FormControl><FormMessage /></FormItem>
              )} />
            </div>
            <FormField control={form.control} name="specialties" render={({ field }) => (
              <FormItem>
                <FormLabel>{t("inbox.settings.profile.specialties")}</FormLabel>
                <FormControl><Input {...field} placeholder={t("inbox.settings.profile.specialtiesPlaceholder")} /></FormControl>
                <FormDescription>{t("inbox.settings.profile.specialtiesHint")}</FormDescription>
                {splitSpecialties(field.value).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {splitSpecialties(field.value).map((item) => <Badge key={item} variant="brand">{item}</Badge>)}
                  </div>
                )}
                <FormMessage />
              </FormItem>
            )} />
            <FormField control={form.control} name="avatarUrl" render={({ field }) => (
              <FormItem>
                <FormLabel>{t("inbox.settings.profile.avatarUrl")} <span className="font-normal text-slate-500">{t("inbox.settings.profile.optional")}</span></FormLabel>
                <FormControl><Input {...field} type="url" placeholder="https://…" /></FormControl>
                <FormMessage />
              </FormItem>
            )} />
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <Button type="button" variant="ghost" disabled={!isDirty || isSubmitting} onClick={() => form.reset(profileDefaults(profile))}>
                {t("inbox.settings.profile.discard")}
              </Button>
              <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
                {t("inbox.settings.profile.save")}
              </Button>
            </div>
          </form>
        </Form>
      </Panel>

      <Panel
        title={t("inbox.settings.profile.completenessTitle")}
        description={t("inbox.settings.profile.completenessDescription", { completed, total: checks.length })}
      >
        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={completed} aria-valuemin={0} aria-valuemax={checks.length} aria-label={t("inbox.settings.profile.completenessAria")}>
          <div className="h-full rounded-full bg-teal-600 transition-[width] duration-300" style={{ width: `${(completed / checks.length) * 100}%` }} />
        </div>
        <ul className="mt-4 space-y-2.5">
          {checks.map((item) => (
            <li key={item.label} className={cn("flex items-center gap-2.5 text-sm", item.done ? "text-slate-700" : "text-slate-500")}>
              {item.done ? (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"><Check size={12} aria-hidden /></span>
              ) : (
                <Circle size={20} aria-hidden className="text-slate-300" />
              )}
              {item.label}
              <span className="sr-only">{t(item.done ? "inbox.settings.profile.complete" : "inbox.settings.profile.incomplete")}</span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function PreferencesTab({ profile }: { profile: PsychologistProfile }) {
  const { t } = useI18n();
  return (
    <div className="grid max-w-3xl gap-4">
      <Panel title={t("inbox.settings.preferences.title")} description={t("inbox.settings.preferences.description")}>
        <ul className="divide-y divide-slate-100">
          <SettingRow
            title={t("inbox.settings.preferences.criticalTitle")}
            description={t("inbox.settings.preferences.criticalDescription")}
            value={<Badge variant={profile.termsAcceptedAt ? "success" : "warning"} dot>{t(profile.termsAcceptedAt ? "inbox.settings.preferences.alwaysOn" : "inbox.settings.preferences.pendingTerms")}</Badge>}
          />
          <SettingRow
            title={t("inbox.settings.preferences.reportsTitle")}
            description={t("inbox.settings.preferences.reportsDescription")}
            value={<Badge variant="success" dot>{t("inbox.settings.preferences.on")}</Badge>}
          />
          <SettingRow title={t("inbox.settings.preferences.emailTitle")} description={t("inbox.settings.preferences.emailDescription")} value={<Badge>{t("inbox.settings.preferences.disabledByPolicy")}</Badge>} />
        </ul>
      </Panel>
    </div>
  );
}

function SecurityTab({ profile }: { profile: PsychologistProfile }) {
  const router = useRouter();
  const { t, locale } = useI18n();
  const [signingOut, setSigningOut] = useState(false);
  const [enrolling, setEnrolling] = useState(false);
  const now = useNow();
  const license = profile.license;
  const expires = license?.expiresAt ? new Date(license.expiresAt) : null;
  const expiringSoon = expires ? expires.getTime() - now < 60 * 24 * 3600 * 1000 : false;

  const signOut = async () => {
    setSigningOut(true);
    if (!(await logoutPsychologist())) {
      setSigningOut(false); // the API could not end the session: stay signed in so it can be retried
      return;
    }
    router.replace("/signin");
    router.refresh();
  };

  return (
    <div className="grid max-w-3xl gap-4">
      <Panel
        title={t("inbox.settings.security.licenseTitle")}
        action={<Badge variant={profile.status === "ACTIVE" ? "success" : "warning"} dot>{profile.status === "ACTIVE" ? t("inbox.settings.security.verifiedAccess") : profile.status.toLowerCase()}</Badge>}
      >
        <dl className="grid gap-px overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100 sm:grid-cols-3">
          <Fact label={t("inbox.settings.security.authority")} value={license?.authorityName || license?.authority?.replaceAll("_", " ") || t("inbox.settings.security.notProvided")} />
          <Fact label={t("inbox.settings.security.status")} value={license?.status ?? t("inbox.settings.security.pending")} />
          <Fact label={t("inbox.settings.security.expires")} value={formatDate(license?.expiresAt, locale) ?? "—"} tone={expiringSoon ? "warning" : undefined} />
        </dl>
        {expiringSoon && <p className="mt-3 text-xs font-medium text-amber-800">{t("inbox.settings.security.expiringSoon")}</p>}
      </Panel>

      <Panel title={t("inbox.settings.security.complianceTitle")}>
        <ul className="divide-y divide-slate-100">
          <SettingRow
            title={t("inbox.settings.security.clinicalTerms")}
            description={profile.termsVersion ? t("inbox.settings.security.termsVersion", { version: profile.termsVersion }) : t("inbox.settings.security.currentVersion")}
            value={<span className="text-sm text-slate-700">{formatDate(profile.termsAcceptedAt, locale) ?? t("inbox.settings.security.notAccepted")}</span>}
          />
          <SettingRow
            title={t("inbox.settings.security.accountCreated")}
            description={t("inbox.settings.security.auditedAccess")}
            value={<span className="text-sm text-slate-700">{formatDate(profile.createdAt, locale)}</span>}
          />
        </ul>
      </Panel>

      <Panel title={t("inbox.settings.security.sessionTitle")}>
        <ul className="divide-y divide-slate-100">
          <SettingRow title={t("inbox.settings.security.password")} description={t("inbox.settings.security.passwordHint")} value={<KeyRound size={16} aria-hidden className="text-slate-400" />} />
          <SettingRow
            title={t("inbox.settings.security.twoFactor")}
            description={t(profile.is2FAEnabled ? "inbox.settings.security.twoFactorOn" : "inbox.settings.security.twoFactorOff")}
            value={
              profile.is2FAEnabled ? (
                <Badge variant="success" dot>{t("inbox.settings.security.enabled")}</Badge>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => setEnrolling(true)}>
                  <ShieldCheck size={14} aria-hidden /> {t("inbox.settings.security.enable")}
                </Button>
              )
            }
          />
          <SettingRow
            title={t("inbox.settings.security.signOut")}
            description={t("inbox.settings.security.signOutHint")}
            value={<Button size="sm" variant="secondary" loading={signingOut} onClick={() => void signOut()}>{!signingOut && <LogOut size={14} aria-hidden />} {t("inbox.settings.security.signOutButton")}</Button>}
          />
        </ul>
      </Panel>

      <Dialog open={enrolling} onOpenChange={setEnrolling}>
        <DialogContent className="max-w-md gap-4 overflow-x-hidden p-5 sm:p-6">
          <DialogTitle className="sr-only">{t("inbox.settings.security.enrolTitle")}</DialogTitle>
          <DialogDescription className="sr-only">
            {t("inbox.settings.security.enrolDescription")}
          </DialogDescription>
          {enrolling && (
            <PsyTwoFactorSetup
              onCancel={() => setEnrolling(false)}
              onComplete={() => {
                setEnrolling(false);
                toast.success(t("inbox.settings.security.enabledToast"));
                router.refresh();
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ClinicTab({ profile }: { profile: PsychologistProfile }) {
  const { t } = useI18n();
  const clinic = profile.clinic;
  return (
    <div className="grid max-w-3xl gap-4">
      <Panel
        title={clinic?.name ?? t("inbox.settings.clinic.independent")}
        description={clinic ? t("inbox.settings.clinic.country", { country: clinic.country }) : t("inbox.settings.clinic.notAttached")}
      >
        <dl className="grid gap-px overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100 sm:grid-cols-3">
          <Fact label={t("inbox.settings.clinic.role")} value={t(ROLE_KEY[profile.clinicalRole])} />
          <Fact label={t("inbox.settings.clinic.admin")} value={t(profile.isClinicAdmin ? "inbox.settings.clinic.yes" : "inbox.settings.clinic.no")} />
          <Fact label={t("inbox.settings.clinic.emergencyLine")} value={clinic?.emergencyNumber ?? t("inbox.settings.clinic.notConfigured")} tone={clinic?.emergencyNumber ? undefined : "warning"} />
        </dl>
        <p className="mt-4 text-xs text-slate-500">
          {t("inbox.settings.clinic.thresholds")}
        </p>
      </Panel>
    </div>
  );
}

function SettingRow({ title, description, value }: { title: string; description: string; value: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-4 py-3.5 first:pt-0 last:pb-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-slate-900">{title}</p>
        <p className="text-xs text-slate-500">{description}</p>
      </div>
      <div className="shrink-0">{value}</div>
    </li>
  );
}

function Fact({ label, value, tone }: { label: string; value: string; tone?: "warning" }) {
  return (
    <div className={cn("bg-white p-3.5", tone === "warning" && "bg-amber-50/60")}>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={cn("mt-0.5 text-sm font-semibold capitalize", tone === "warning" ? "text-amber-800" : "text-slate-900")}>{value}</dd>
    </div>
  );
}
