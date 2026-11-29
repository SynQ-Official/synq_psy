"use client";

import { CalendarClock, CheckCircle2 } from "lucide-react";
import type { SessionListItem, TherapySessionStatus, TherapySessionType } from "@/lib/api/psychologist";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META } from "@/i18n/config";
import type { TKey } from "@/i18n/messages";

const TYPE_KEY: Record<TherapySessionType, TKey> = {
  INITIAL: "schedule.sessionType.INITIAL",
  FOLLOW_UP: "schedule.sessionType.FOLLOW_UP",
  REVIEW: "schedule.sessionType.REVIEW",
  EMERGENCY: "schedule.sessionType.EMERGENCY",
};
const STATUS_KEY: Record<TherapySessionStatus, TKey> = {
  SCHEDULED: "schedule.sessionStatus.SCHEDULED",
  PROPOSED: "schedule.sessionStatus.PROPOSED",
  IN_PROGRESS: "schedule.sessionStatus.IN_PROGRESS",
  COMPLETED: "schedule.sessionStatus.COMPLETED",
  CANCELLED: "schedule.sessionStatus.CANCELLED",
  NO_SHOW: "schedule.sessionStatus.NO_SHOW",
};

export function SessionPanel({ sessions }: { sessions: SessionListItem[] }) {
  const { t, locale } = useI18n();
  if (sessions.length === 0) return <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-[var(--foreground-muted)]">{t("schedule.sessions.empty.nothingRecorded")}</div>;
  return <div className="space-y-3">{sessions.map((session) => <article key={session.id} className="flex flex-col gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:flex-row sm:items-center"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eef2ff] text-[#6366f1]"><CalendarClock size={18} /></span><div className="flex-1"><p className="text-sm font-semibold">{new Date(session.scheduledAt).toLocaleString(LOCALE_META[locale].bcp47, { dateStyle: "medium", timeStyle: "short" })}</p><p className="text-xs text-[var(--foreground-muted)]">{session.patientName} · {t("schedule.units.minShort", { count: session.durationMinutes })} · {t(TYPE_KEY[session.type])}</p></div><Badge variant={session.status === "COMPLETED" ? "success" : session.status === "CANCELLED" ? "danger" : "info"}>{session.status === "COMPLETED" && <CheckCircle2 size={12} />}{t(STATUS_KEY[session.status])}</Badge></article>)}</div>;
}
