import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarClock, ClipboardCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ApiError } from "@/lib/api/errors";
import { psychologistApi, type SessionDetailResponse, type TherapySessionStatus, type TherapySessionType } from "@/lib/api/psychologist";
import { LOCALE_META } from "@/i18n/config";
import type { TKey } from "@/i18n/messages";
import { getLocale, getT } from "@/i18n/server";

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

export default async function SessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const bcp47 = LOCALE_META[locale].bcp47;
  const fmt = (value: string | null) => (value ? new Date(value).toLocaleString(bcp47, { dateStyle: "medium", timeStyle: "short" }) : "—");

  let session: SessionDetailResponse;
  try {
    session = await psychologistApi.getSession(id);
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 403 || error.status === 400)) notFound();
    throw error;
  }

  return (
    <div className="space-y-5">
      <Link href="/dashboard/sessions" className="inline-flex items-center gap-1.5 text-sm font-medium text-[#0f766e] hover:underline">
        <ArrowLeft size={15} /> {t("schedule.sessionDetail.backToSessions")}
      </Link>
      <section className="dashboard-card space-y-5 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold text-[#0f172a]">{session.patient.name}</h1>
            <p className="mt-1 text-sm text-[#64748b]">
              {session.patient.patientCode} ·{" "}
              <Link href={`/dashboard/patients/${session.patient.id}`} className="text-[#0f766e] hover:underline">
                {t("schedule.sessionDetail.openPatientRecord")}
              </Link>
            </p>
          </div>
          <div className="flex gap-2">
            <Badge variant="info">{t(TYPE_KEY[session.type])}</Badge>
            <Badge variant={session.status === "COMPLETED" ? "success" : "default"}>{t(STATUS_KEY[session.status])}</Badge>
          </div>
        </div>
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="flex items-center gap-1.5 text-xs text-[#64748b]"><CalendarClock size={13} /> {t("schedule.sessionDetail.scheduled")}</dt>
            <dd className="mt-1 font-medium text-[#0f172a]">{fmt(session.scheduledAt)}</dd>
          </div>
          <div>
            <dt className="text-xs text-[#64748b]">{t("schedule.sessionDetail.duration")}</dt>
            <dd className="mt-1 font-medium text-[#0f172a]">{t("schedule.units.minShort", { count: session.durationMinutes })}</dd>
          </div>
          <div>
            <dt className="flex items-center gap-1.5 text-xs text-[#64748b]"><ClipboardCheck size={13} /> {t("schedule.sessionDetail.completed")}</dt>
            <dd className="mt-1 font-medium text-[#0f172a]">{fmt(session.completedAt)}</dd>
          </div>
        </dl>
        {session.notes && (
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">{t("schedule.sessionDetail.preparationNotes")}</h2>
            <p className="mt-1 whitespace-pre-line text-sm text-[#334155]">{session.notes}</p>
          </div>
        )}
        {session.summary && (
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[#64748b]">{t("schedule.sessionDetail.summary")}</h2>
            <p className="mt-1 whitespace-pre-line text-sm text-[#334155]">{session.summary}</p>
          </div>
        )}
        {session.followUpRequired && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            {session.followUpDate ? t("schedule.sessionDetail.followUpBy", { date: fmt(session.followUpDate) }) : t("schedule.sessionDetail.followUpRequired")}.
          </p>
        )}
      </section>
    </div>
  );
}
