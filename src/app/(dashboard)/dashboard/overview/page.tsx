import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { CaseloadSection } from "@/features/dashboard/components/overview/CaseloadSection";
import { CrisisBanner } from "@/features/dashboard/components/overview/CrisisBanner";
import { ClinicSection, ClinicUnavailable } from "@/features/dashboard/components/overview/ClinicSection";
import { TodaySection } from "@/features/dashboard/components/overview/TodaySection";
import { dayPart, hourInZone, type DayPart } from "@/features/dashboard/lib/overview-format";
import { requireRouteAccess } from "@/features/auth/lib/route-access";
import { LOCALE_META } from "@/i18n/config";
import type { TKey } from "@/i18n/messages";
import { getLocale, getT } from "@/i18n/server";
import type { ClinicAnalytics } from "@/lib/api/analytics-types";
import { ApiError } from "@/lib/api/errors";
import { psychologistApi } from "@/lib/api/psychologist";

export const dynamic = "force-dynamic";

/**
 * Clinic analytics for a clinic admin. Resolves to `undefined` when the clinic level is not visible (403), `null` when it
 * failed for another reason (calm panel). Session expiry (401) is rethrown so the normal auth flow handles it.
 */
async function loadClinic(): Promise<ClinicAnalytics | null | undefined> {
  try {
    return await psychologistApi.getClinicAnalytics();
  } catch (error: unknown) {
    if (error instanceof ApiError && error.status === 401) throw error;
    if (error instanceof ApiError && error.status === 403) return undefined;
    // The clinic level is optional: show a calm panel, but keep the failure visible in server logs.
    console.error("[overview] clinic analytics failed", error);
    return null;
  }
}

const GREETING_KEYS = {
  morning: "overview.header.greeting.morning",
  afternoon: "overview.header.greeting.afternoon",
  evening: "overview.header.greeting.evening",
} as const satisfies Record<DayPart, TKey>;

export default async function OverviewPage() {
  const profile = await requireRouteAccess("/dashboard/overview");
  const clinicVisible = profile.isClinicAdmin && Boolean(profile.clinic);
  // A failing clinic call must not take the personal overview down with it: that level falls back to a calm panel.
  const [t, locale, summary, clinic] = await Promise.all([
    getT(),
    getLocale(),
    psychologistApi.getAnalyticsSummary(),
    clinicVisible ? loadClinic() : Promise.resolve(undefined),
  ]);

  const bcp47 = LOCALE_META[locale].bcp47;
  const generatedAt = new Date(summary.generatedAt);
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || t("overview.header.fallbackName");
  const greeting = t(GREETING_KEYS[dayPart(hourInZone(generatedAt, summary.timezone))], { name });
  const date = new Intl.DateTimeFormat(bcp47, { weekday: "long", day: "numeric", month: "long", timeZone: summary.timezone }).format(generatedAt);
  const sessionsText = t("overview.header.sessionsToday", { count: summary.today.sessions.length });
  const crisesText = t("overview.header.crisesOpen", { count: summary.today.crises.length });

  return (
    <div className="space-y-8">
      <DashboardPageHeader eyebrow={date} title={greeting} description={`${sessionsText} · ${crisesText}`} />

      <section aria-labelledby="overview-today" className="space-y-6">
        <div>
          <h2 id="overview-today" className="text-base font-semibold tracking-tight text-slate-900">
            {t("overview.levels.today.title")}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">{t("overview.levels.today.purpose")}</p>
        </div>
        <CrisisBanner crises={summary.today.crises} timezone={summary.timezone} />
        <TodaySection today={summary.today} timezone={summary.timezone} />
      </section>

      <section aria-labelledby="overview-caseload" className="space-y-6">
        <div>
          <h2 id="overview-caseload" className="text-base font-semibold tracking-tight text-slate-900">
            {t("overview.levels.caseload.title")}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">{t("overview.levels.caseload.purpose")}</p>
        </div>
        <CaseloadSection caseload={summary.caseload} generatedAt={summary.generatedAt} />
      </section>

      {clinicVisible && clinic !== undefined && (
        <section aria-labelledby="overview-clinic" className="space-y-6">
          <div>
            <h2 id="overview-clinic" className="text-base font-semibold tracking-tight text-slate-900">
              {t("overview.levels.clinic.title")}
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">{t("overview.levels.clinic.purpose")}</p>
          </div>
          {clinic ? <ClinicSection clinic={clinic} /> : <ClinicUnavailable />}
        </section>
      )}
    </div>
  );
}
