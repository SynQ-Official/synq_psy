"use client";

import { useMemo, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/layout/Kpi";
import { ListEmpty } from "@/features/dashboard/components/overview/cards";
import { formatCount, formatMinutes, formatPercent } from "@/features/dashboard/lib/overview-format";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META } from "@/i18n/config";
import type { TKey } from "@/i18n/messages";
import type { ClinicAnalytics, Suppressible } from "@/lib/api/analytics-types";
import type { ClinicianRole } from "@/lib/api/psychologist-types";

const ROLE_KEYS = {
  PSYCHIATRIST: "common.roles.PSYCHIATRIST",
  PSYCHOLOGIST: "common.roles.PSYCHOLOGIST",
  THERAPIST: "common.roles.THERAPIST",
  NURSE: "common.roles.NURSE",
  CARE_COORDINATOR: "common.roles.CARE_COORDINATOR",
} as const satisfies Record<ClinicianRole, TKey>;

const ABSENCE_KIND_KEYS = {
  UNAVAILABLE: "overview.clinic.absences.kind.UNAVAILABLE",
  LEAVE: "overview.clinic.absences.kind.LEAVE",
  TRAVEL: "overview.clinic.absences.kind.TRAVEL",
} as const satisfies Record<ClinicAnalytics["absences"][number]["kind"], TKey>;

/** A count cell; a suppressed count shows the "< min" label with a screen-reader explanation. */
function Count({ value, label, explanation }: { value: Suppressible; label: string; explanation: string }) {
  const text = formatCount(value, label);
  if (!value.suppressed) return <span className="tabular">{text}</span>;
  return (
    <span className="tabular text-slate-500" title={explanation}>
      {text}
      <span className="sr-only"> {explanation}</span>
    </span>
  );
}

function Stat({ label, value, title }: { label: string; value: ReactNode; title?: string }) {
  return (
    <div className="min-w-0" title={title}>
      <dt className="truncate text-xs text-slate-500">{label}</dt>
      <dd className="tabular mt-0.5 text-lg font-semibold tracking-tight text-slate-900">{value}</dd>
    </div>
  );
}

export function ClinicUnavailable() {
  const { t } = useI18n();
  return (
    <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50/60 px-5 py-4">
      <p className="text-sm font-semibold text-amber-950">{t("overview.clinic.unavailable")}</p>
      <p className="mt-0.5 text-xs text-amber-900/70">{t("overview.clinic.unavailableHint")}</p>
    </div>
  );
}

export function ClinicSection({ clinic }: { clinic: ClinicAnalytics }) {
  const { t, locale } = useI18n();
  const bcp47 = LOCALE_META[locale].bcp47;
  const min = clinic.minCellSize;
  const suppressedLabel = t("overview.clinic.suppressed", { min });
  const suppressedTitle = t("overview.clinic.suppressedTitle", { min });

  const dayFormat = useMemo(() => new Intl.DateTimeFormat(bcp47, { day: "numeric", month: "short", timeZone: clinic.clinic.timezone }), [bcp47, clinic.clinic.timezone]);
  const absences = useMemo(
    () => [...clinic.absences].sort((a, b) => Number(a.covered) - Number(b.covered) || a.startsAt.localeCompare(b.startsAt)),
    [clinic.absences],
  );

  const { crisisSla, families } = clinic;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title={t("overview.clinic.team.title")}
          description={t("overview.clinic.team.description")}
          flush
        >
          {clinic.team.length === 0 ? (
            <div className="px-5 pb-5">
              <ListEmpty title={t("overview.clinic.team.empty")} hint={t("overview.clinic.team.emptyHint")} />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <caption className="sr-only">{t("overview.clinic.team.title")}</caption>
                <thead>
                  <tr className="border-y border-slate-100 bg-slate-50/60 text-start text-xs font-medium text-slate-500">
                    <th scope="col" className="px-5 py-2.5 font-medium">{t("overview.clinic.team.clinician")}</th>
                    <th scope="col" className="px-3 py-2.5 font-medium">{t("overview.clinic.team.role")}</th>
                    <th scope="col" className="px-3 py-2.5 text-end font-medium">{t("overview.clinic.team.patients")}</th>
                    <th scope="col" className="px-3 py-2.5 text-end font-medium">{t("overview.clinic.team.families")}</th>
                    <th scope="col" className="px-3 py-2.5 text-end font-medium">{t("overview.clinic.team.sessions")}</th>
                    <th scope="col" className="px-3 py-2.5 text-end font-medium">{t("overview.clinic.team.crises")}</th>
                    <th scope="col" className="px-5 py-2.5 font-medium">{t("overview.clinic.team.availability")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clinic.team.map((member) => (
                    <tr key={member.clinicianId} className="transition-colors hover:bg-slate-50/70">
                      <td className="px-5 py-3 font-medium text-slate-900">{member.name}</td>
                      <td className="px-3 py-3 text-xs text-slate-600">{t(ROLE_KEYS[member.role])}</td>
                      <td className="px-3 py-3 text-end">
                        <Count value={member.activePatients} label={suppressedLabel} explanation={suppressedTitle} />
                      </td>
                      <td className="px-3 py-3 text-end">
                        <Count value={member.activeFamilies} label={suppressedLabel} explanation={suppressedTitle} />
                      </td>
                      <td className="tabular px-3 py-3 text-end">{member.sessionsNext7d}</td>
                      <td className="px-3 py-3 text-end">
                        <Count value={member.openCrises} label={suppressedLabel} explanation={suppressedTitle} />
                      </td>
                      <td className="px-5 py-3">
                        <Badge variant={member.availability === "AVAILABLE" ? "success" : "warning"} dot>
                          {member.availability === "AVAILABLE" ? t("overview.clinic.team.available") : t("overview.clinic.team.absent")}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title={t("overview.clinic.absences.title")} description={t("overview.clinic.absences.description")}>
          {absences.length === 0 ? (
            <ListEmpty title={t("overview.clinic.absences.empty")} hint={t("overview.clinic.absences.emptyHint")} />
          ) : (
            <ul className="divide-y divide-slate-100">
              {absences.map((absence) => (
                <li
                  key={`${absence.clinicianId}-${absence.startsAt}`}
                  className={absence.covered ? "flex items-start justify-between gap-3 py-2.5 text-slate-400" : "flex items-start justify-between gap-3 py-2.5"}
                >
                  <span className="min-w-0">
                    <span className={absence.covered ? "block truncate text-[13px] font-medium" : "block truncate text-[13px] font-medium text-slate-900"}>{absence.name}</span>
                    <span className="block text-[11px] text-slate-500">
                      {t(ABSENCE_KIND_KEYS[absence.kind])} ·{" "}
                      {t("overview.clinic.absences.range", { from: dayFormat.format(new Date(absence.startsAt)), to: dayFormat.format(new Date(absence.endsAt)) })}
                    </span>
                  </span>
                  <Badge variant={absence.covered ? "default" : "danger"}>
                    {absence.covered ? t("overview.clinic.absences.covered") : t("overview.clinic.absences.uncovered")}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title={t("overview.clinic.sla.title")} description={t("overview.clinic.sla.description", { days: crisisSla.windowDays })}>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
            <Stat label={t("overview.clinic.sla.total")} value={<Count value={crisisSla.total} label={suppressedLabel} explanation={suppressedTitle} />} />
            <Stat label={t("overview.clinic.sla.withinSla")} value={<Count value={crisisSla.withinSla} label={suppressedLabel} explanation={suppressedTitle} />} />
            <Stat label={t("overview.clinic.sla.rate")} value={formatPercent(crisisSla.rate, bcp47)} title={crisisSla.rate === null ? t("overview.clinic.sla.rateHidden") : undefined} />
            <Stat label={t("overview.clinic.sla.median")} value={formatMinutes(crisisSla.medianAckMinutes, t)} />
          </dl>
        </Panel>

        <Panel title={t("overview.clinic.family.title")} description={t("overview.clinic.family.description")}>
          <dl className="grid grid-cols-3 gap-x-6">
            <Stat label={t("overview.clinic.family.active")} value={<Count value={families.active} label={suppressedLabel} explanation={suppressedTitle} />} />
            <Stat label={t("overview.clinic.family.pending")} value={<Count value={families.pendingReview} label={suppressedLabel} explanation={suppressedTitle} />} />
            <Stat label={t("overview.clinic.family.suspended")} value={<Count value={families.suspended} label={suppressedLabel} explanation={suppressedTitle} />} />
          </dl>
        </Panel>
      </div>

      <p className="text-xs text-slate-500">{t("overview.clinic.privacy", { min })}</p>
    </div>
  );
}
