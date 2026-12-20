"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";
import { Check, Clock, Inbox, ShieldCheck, UserCheck, UserRoundPlus, X } from "lucide-react";
import { acceptAssignmentRequest, declineAssignmentRequest } from "@/features/requests/actions";
import type { AssignmentRequest, AssignmentRequestList, AssignmentRequestView } from "@/lib/api/psychologist";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { KpiCell, KpiGrid, Panel, Segmented } from "@/components/layout/Kpi";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { PatientAvatar } from "@/features/dashboard/components/overview/PatientAvatar";
import { useNow } from "@/hooks/use-now";
import { useI18n } from "@/i18n/I18nProvider";
import { DATE_LOCALES } from "@/i18n/format";
import type { TKey } from "@/i18n/messages";
import { cn } from "@/lib/utils";

const HOUR = 3_600_000;
const LATE_AFTER_HOURS = 48;
const REASON_MAX = 300;

const VIEWS: AssignmentRequestView[] = ["AWAITING_ME", "AWAITING_PATIENT", "DECLINED"];
const VIEW_LABEL: Record<AssignmentRequestView, TKey> = {
  AWAITING_ME: "inbox.requests.views.AWAITING_ME",
  AWAITING_PATIENT: "inbox.requests.views.AWAITING_PATIENT",
  DECLINED: "inbox.requests.views.DECLINED",
};

const STEPS = [
  { icon: UserRoundPlus, title: "inbox.requests.steps.propose.title", text: "inbox.requests.steps.propose.text" },
  { icon: UserCheck, title: "inbox.requests.steps.decide.title", text: "inbox.requests.steps.decide.text" },
  { icon: ShieldCheck, title: "inbox.requests.steps.consent.title", text: "inbox.requests.steps.consent.text" },
] as const;

export function RequestsInbox({ list, view, canAccept }: { list: AssignmentRequestList; view: AssignmentRequestView; canAccept: boolean }) {
  const router = useRouter();
  const now = useNow();
  const pathname = usePathname();
  const { t, locale } = useI18n();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [declining, setDeclining] = useState<AssignmentRequest | null>(null);
  const [reason, setReason] = useState("");

  const refresh = () => startTransition(() => router.refresh());
  const go = (next: AssignmentRequestView) => router.push(next === "AWAITING_ME" ? pathname : `${pathname}?view=${next}`);
  const ago = (iso: string | null) => (iso ? formatDistanceToNowStrict(new Date(iso), { addSuffix: true, locale: DATE_LOCALES[locale] }) : "");

  const accept = async (request: AssignmentRequest) => {
    setBusyId(request.assignmentId);
    try {
      await acceptAssignmentRequest(request.assignmentId);
      toast.success(t("inbox.requests.toast.accepted", { code: request.patient.patientCode }), { description: t("inbox.requests.toast.acceptedHint") });
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("inbox.requests.toast.acceptFailed"));
      refresh();
    } finally {
      setBusyId(null);
    }
  };

  const decline = async () => {
    if (!declining || !reason.trim()) return;
    setBusyId(declining.assignmentId);
    try {
      await declineAssignmentRequest(declining.assignmentId, reason.trim());
      toast.success(t("inbox.requests.toast.declined", { code: declining.patient.patientCode }), { description: t("inbox.requests.toast.declinedHint") });
      setDeclining(null);
      setReason("");
      refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("inbox.requests.toast.declineFailed"));
    } finally {
      setBusyId(null);
    }
  };

  const oldest = view === "AWAITING_ME" && list.data.length ? Math.floor((now - new Date(list.data[0].requestedAt).getTime()) / HOUR) : null;

  return (
    <div className="space-y-6">
      <DashboardPageHeader eyebrow={t("inbox.practice")} title={t("inbox.requests.title")} description={t("inbox.requests.description")} />

      <KpiGrid className="xl:grid-cols-3">
        <KpiCell
          label={t("inbox.requests.kpi.waiting")}
          value={list.awaitingMe}
          tone={list.awaitingMe ? "warning" : undefined}
          hint={
            oldest !== null
              ? t("inbox.requests.kpi.oldestAsked", { hours: oldest })
              : t(list.awaitingMe ? "inbox.requests.kpi.openFirstTab" : "inbox.requests.kpi.nothingToAnswer")
          }
          icon={<Inbox size={15} aria-hidden />}
        />
        <KpiCell label={t("inbox.requests.kpi.inView")} value={list.total} hint={t(VIEW_LABEL[view])} />
        <KpiCell
          label={t("inbox.requests.kpi.responseTarget")}
          value={`${LATE_AFTER_HOURS}`}
          unit="h"
          hint={t("inbox.requests.kpi.responseTargetHint")}
          icon={<Clock size={15} aria-hidden />}
        />
      </KpiGrid>

      <Panel
        title={t("inbox.requests.panel.title")}
        description={t(view === "AWAITING_ME" ? "inbox.requests.panel.oldestFirst" : "inbox.requests.panel.recentFirst")}
        action={
          <Segmented
            label={t("inbox.requests.viewLabel")}
            value={view}
            onChange={go}
            options={VIEWS.map((v) => ({ value: v, label: t(VIEW_LABEL[v]), count: v === "AWAITING_ME" ? list.awaitingMe : undefined }))}
          />
        }
        flush
      >
        {list.data.length === 0 ? (
          <div className="px-5 pb-5">
            <ChartEmpty
              title={t(
                view === "AWAITING_ME"
                  ? "inbox.requests.empty.awaitingMe"
                  : view === "AWAITING_PATIENT"
                    ? "inbox.requests.empty.awaitingPatient"
                    : "inbox.requests.empty.declined",
              )}
              hint={t(view === "AWAITING_ME" ? "inbox.requests.empty.awaitingMeHint" : "inbox.requests.empty.otherHint")}
            />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {list.data.map((request) => {
              const waitingH = Math.floor((now - new Date(request.requestedAt).getTime()) / HOUR);
              const late = request.stage === "AWAITING_ME" && waitingH >= LATE_AFTER_HOURS;
              const busy = busyId === request.assignmentId;
              const memberYear = new Date(request.patient.memberSince).getFullYear();
              const language = request.patient.preferredLanguage.toUpperCase();
              return (
                <li key={request.assignmentId} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <PatientAvatar name={request.patient.nickname} size="md" />
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-x-2 truncate text-sm font-semibold text-slate-900">
                        {request.patient.nickname}
                        <span className="text-xs font-normal text-slate-500">{request.patient.patientCode}</span>
                        {request.isPrimary && <span className="rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-800">{t("inbox.requests.row.primary")}</span>}
                        {request.requestedByPatientAt && <span className="rounded-md bg-violet-50 px-1.5 py-0.5 text-[11px] font-medium text-violet-800">{t("inbox.requests.row.byPatient")}</span>}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {request.patient.age !== null
                          ? t("inbox.requests.row.meta", { age: request.patient.age, language, year: memberYear })
                          : t("inbox.requests.row.metaNoAge", { language, year: memberYear })}
                      </p>
                      <p className={cn("mt-0.5 text-xs", late ? "font-medium text-amber-700" : "text-slate-500")}>
                        {request.stage === "DECLINED"
                          ? request.declineReason
                            ? t("inbox.requests.row.declinedReason", { when: ago(request.respondedAt), reason: request.declineReason })
                            : t("inbox.requests.row.declined", { when: ago(request.respondedAt) })
                          : request.stage === "AWAITING_PATIENT"
                            ? t("inbox.requests.row.accepted", { when: ago(request.respondedAt) })
                            : t(late ? "inbox.requests.row.askedOverdue" : "inbox.requests.row.asked", { when: ago(request.requestedAt) })}
                      </p>
                    </div>
                  </div>
                  {request.stage === "AWAITING_ME" && (
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" variant="secondary" disabled={busy || pending} onClick={() => { setReason(""); setDeclining(request); }}>
                        <X size={14} aria-hidden /> {t("inbox.requests.actions.decline")}
                      </Button>
                      {canAccept && <Button size="sm" loading={busy} disabled={pending} onClick={() => void accept(request)}>
                        <Check size={14} aria-hidden /> {t("inbox.requests.actions.accept")}
                      </Button>}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel title={t("inbox.requests.howItWorks.title")} description={t("inbox.requests.howItWorks.description")}>
        <ol className="grid gap-4 md:grid-cols-3">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                <step.icon size={16} aria-hidden />
              </span>
              <div>
                <p className="text-[13px] font-semibold text-slate-900">{index + 1}. {t(step.title)}</p>
                <p className="mt-0.5 text-xs text-slate-500">{t(step.text)}</p>
              </div>
            </li>
          ))}
        </ol>
      </Panel>

      <Dialog open={!!declining} onOpenChange={(open) => !open && !busyId && setDeclining(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("inbox.requests.decline.title", { code: declining?.patient.patientCode ?? "" })}</DialogTitle>
            <DialogDescription>{t("inbox.requests.decline.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <label htmlFor="decline-reason" className="text-[13px] font-medium text-slate-800">{t("inbox.requests.decline.reason")}</label>
            <Textarea id="decline-reason" rows={3} autoFocus value={reason} maxLength={REASON_MAX} onChange={(event) => setReason(event.target.value)} placeholder={t("inbox.requests.decline.placeholder")} />
            <p className="text-end text-xs text-slate-500">{reason.length}/{REASON_MAX}</p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setDeclining(null)} disabled={!!busyId}>{t("inbox.requests.decline.cancel")}</Button>
            <Button loading={!!busyId} disabled={!reason.trim()} onClick={() => void decline()}>{t("inbox.requests.decline.submit")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
