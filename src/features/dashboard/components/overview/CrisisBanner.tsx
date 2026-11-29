"use client";

import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META } from "@/i18n/config";
import type { CrisisItem } from "@/lib/api/analytics-types";
import { RiskBadge } from "@/features/risks/components/RiskBadge";
import { slaState, slaText } from "@/features/dashboard/lib/overview-format";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

const VISIBLE = 3;

// False during server render and hydration, true once the client is mounted: the countdown is clock-dependent.
const subscribe = () => () => {};
const useMounted = () => useSyncExternalStore(subscribe, () => true, () => false);

export function CrisisBanner({ crises, timezone }: { crises: CrisisItem[]; timezone: string }) {
  const { t, locale } = useI18n();
  const mounted = useMounted();
  const now = useNow(30_000);
  // Server-safe before mount: the trigger time in the clinic's timezone, identical on server and client.
  const timeFormat = useMemo(() => new Intl.DateTimeFormat(LOCALE_META[locale].bcp47, { hour: "2-digit", minute: "2-digit", timeZone: timezone }), [locale, timezone]);
  if (crises.length === 0) return null;

  return (
    <section aria-label={t("overview.crisis.region")} className="rounded-2xl border border-red-200 bg-gradient-to-b from-red-50 to-white p-5 shadow-sm">
      <div className="flex items-center gap-2.5">
        <span className="relative flex h-2 w-2" aria-hidden>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-60 motion-reduce:hidden" />
          <span className="relative inline-flex h-2 w-2 rounded-full bg-red-500" />
        </span>
        <h3 className="text-sm font-semibold text-red-800">{t("overview.crisis.heading", { count: crises.length })}</h3>
      </div>

      <ul className="mt-3 divide-y divide-red-100">
        {crises.slice(0, VISIBLE).map((crisis) => {
          const state = mounted ? slaState(crisis, now) : null;
          const overdue = state?.kind === "overdue";
          const status = state
            ? slaText(state, t)
            : t("overview.crisis.triggeredAt", { time: timeFormat.format(new Date(crisis.triggeredAt)) });
          return (
            <li key={crisis.alertId}>
              <Link href={`/dashboard/alerts?alert=${crisis.alertId}`} className="group flex items-center gap-3 py-2.5 transition-colors hover:text-red-900">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">
                    {crisis.patientCode} · {crisis.firstName}
                  </span>
                  <span className={cn("block text-xs", overdue ? "font-semibold text-red-700" : "text-slate-500")}>{status}</span>
                </span>
                <RiskBadge level={crisis.severity} />
                <ChevronRight size={15} aria-hidden className="shrink-0 text-red-300 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
              </Link>
            </li>
          );
        })}
      </ul>

      <Link href="/dashboard/alerts?status=OPEN" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-red-800 hover:underline">
        {t("overview.crisis.viewAll", { count: crises.length })}
      </Link>
    </section>
  );
}
