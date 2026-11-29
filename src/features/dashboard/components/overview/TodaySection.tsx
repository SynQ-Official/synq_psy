"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { PanelLink, Panel } from "@/components/layout/Kpi";
import { ListEmpty } from "@/features/dashboard/components/overview/cards";
import { formatMinutes } from "@/features/dashboard/lib/overview-format";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META } from "@/i18n/config";
import type { AnalyticsSummary, TodaySession } from "@/lib/api/analytics-types";
import type { TherapySessionType } from "@/lib/api/psychologist-types";
import { cn } from "@/lib/utils";

type Today = AnalyticsSummary["today"];

const SESSION_TYPE_KEYS = {
  INITIAL: "overview.today.sessionType.INITIAL",
  FOLLOW_UP: "overview.today.sessionType.FOLLOW_UP",
  REVIEW: "overview.today.sessionType.REVIEW",
  EMERGENCY: "overview.today.sessionType.EMERGENCY",
} as const satisfies Record<TherapySessionType, `overview.today.sessionType.${TherapySessionType}`>;

function ReadinessBadge({ session }: { session: TodaySession }) {
  const { t } = useI18n();
  if (session.readiness === "NOT_SHARED") {
    const hint = t("overview.today.readiness.notSharedHint");
    return (
      <Badge variant="default">
        <span title={hint}>{t("overview.today.readiness.NOT_SHARED")}</span>
        <span className="sr-only">{` (${hint})`}</span>
      </Badge>
    );
  }
  if (session.readiness === "SUMMARY_READY") return <Badge variant="brand">{t("overview.today.readiness.SUMMARY_READY")}</Badge>;
  if (session.readiness === "PARTIAL") return <Badge variant="default">{t("overview.today.readiness.PARTIAL", { count: session.checkIns14d })}</Badge>;
  return <Badge variant="warning">{t("overview.today.readiness.NO_RECENT_CHECKIN")}</Badge>;
}

export function TodaySection({ today, timezone }: { today: Today; timezone: string }) {
  const { t, locale } = useI18n();
  const timeFormat = useMemo(() => new Intl.DateTimeFormat(LOCALE_META[locale].bcp47, { hour: "2-digit", minute: "2-digit", timeZone: timezone }), [locale, timezone]);
  const { queue, sessions } = today;

  const queueItems = [
    { key: "patientRequests", label: t("overview.today.queue.patientRequests"), count: queue.patientRequests, href: "/dashboard/requests" },
    { key: "familyRequests", label: t("overview.today.queue.familyRequests"), count: queue.familyRequests, href: "/dashboard/family?view=PENDING" },
    { key: "orientations", label: t("overview.today.queue.orientations"), count: queue.orientationsToReview, href: "/dashboard/assessments" },
    { key: "notes", label: t("overview.today.queue.notes"), count: queue.notesToComplete, href: "/dashboard/notes" },
  ];
  const queueTotal = queueItems.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <Panel
        className="xl:col-span-2"
        title={t("overview.today.sessionsTitle")}
        action={<PanelLink href="/dashboard/sessions">{t("overview.today.openSessions")}</PanelLink>}
      >
        {sessions.length === 0 ? (
          <ListEmpty
            title={t("overview.today.sessionsEmpty")}
            hint={t("overview.today.sessionsEmptyHint")}
            action={<PanelLink href="/dashboard/sessions">{t("overview.today.openSessions")}</PanelLink>}
          />
        ) : (
          <ol className="divide-y divide-slate-100">
            {sessions.map((session) => (
              <li key={session.id}>
                <Link href={`/dashboard/patients/${session.patientId}?tab=sessions`} className="group flex items-center gap-3 py-2.5 transition-colors hover:bg-slate-50/70">
                  <span className="tabular w-12 shrink-0 text-xs font-semibold text-slate-900">{timeFormat.format(new Date(session.scheduledAt))}</span>
                  <span aria-hidden className={cn("h-8 w-0.5 shrink-0 rounded-full", session.type === "EMERGENCY" ? "bg-red-400" : "bg-teal-500")} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-slate-900 group-hover:text-teal-700">
                      {session.patientCode} · {session.firstName}
                    </span>
                    <span className="block text-[11px] text-slate-500">
                      {t(SESSION_TYPE_KEYS[session.type])} · {formatMinutes(session.durationMinutes, t)}
                    </span>
                  </span>
                  <ReadinessBadge session={session} />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Panel>

      <Panel title={t("overview.today.queueTitle")}>
        {queueTotal === 0 ? (
          <ListEmpty title={t("overview.today.queueEmpty")} hint={t("overview.today.queueEmptyHint")} />
        ) : (
          <ul className="space-y-1">
            {queueItems.map((item) => (
              <li key={item.key}>
                <Link href={item.href} className="group flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-slate-50">
                  <span className={cn("text-[13px] font-medium", item.count > 0 ? "text-slate-900 group-hover:text-teal-700" : "text-slate-400")}>{item.label}</span>
                  <span className={cn("tabular text-sm font-semibold", item.count > 0 ? "text-slate-900" : "text-slate-300")}>{item.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
