"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format, isValid } from "date-fns";
import { Ban, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { resendInvitationServer, revokeInvitationServer } from "@/features/patients/actions/patients";
import { canResendInvitation, canRevokeInvitation, describeInvitationFailure, INVITATION_FILTERS, INVITATION_STATUS_META } from "@/features/patients/lib/invitations";
import type { ActionResult } from "@/lib/api/action-result";
import type { PatientInvitation, PatientInvitationFilter, PatientInvitationStatus } from "@/lib/api/psychologist-types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Segmented } from "@/components/layout/Kpi";
import { useI18n } from "@/i18n/I18nProvider";
import type { Locale } from "@/i18n/config";
import { DATE_LOCALES } from "@/i18n/format";
import type { TKey } from "@/i18n/messages";

export const INVITATIONS_PATH = "/dashboard/patients/invitations";

const FILTER_KEYS: Record<PatientInvitationFilter, TKey> = {
  pending: "patients.invitations.status.pending",
  expired: "patients.invitations.status.expired",
  accepted: "patients.invitations.status.accepted",
  revoked: "patients.invitations.status.revoked",
  all: "patients.invitations.all",
};

const STATUS_KEYS: Record<PatientInvitationStatus, TKey> = {
  pending: "patients.invitations.status.pending",
  expired: "patients.invitations.status.expired",
  accepted: "patients.invitations.status.accepted",
  revoked: "patients.invitations.status.revoked",
};

const EMPTY_KEYS: Record<PatientInvitationFilter, TKey> = {
  pending: "patients.invitations.empty.pending",
  expired: "patients.invitations.empty.expired",
  accepted: "patients.invitations.empty.accepted",
  revoked: "patients.invitations.empty.revoked",
  all: "patients.invitations.empty.all",
};

const formatDate = (value: string, locale: Locale) => {
  const date = new Date(value);
  return isValid(date) ? format(date, "d MMM yyyy", { locale: DATE_LOCALES[locale] }) : "-";
};

interface InvitationsPanelProps {
  status: PatientInvitationFilter;
  result: ActionResult<{ data: PatientInvitation[] }>;
  canManage: boolean;
}

export function InvitationsPanel({ status, result, canManage }: InvitationsPanelProps) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toRevoke, setToRevoke] = useState<PatientInvitation | null>(null);

  const changeFilter = (next: PatientInvitationFilter) => {
    startTransition(() => router.push(`${INVITATIONS_PATH}?status=${next}`, { scroll: false }));
  };

  const resend = async (item: PatientInvitation) => {
    setBusyId(item.id);
    const outcome = await resendInvitationServer(item.id);
    setBusyId(null);
    if (!outcome.ok) {
      toast.error(describeInvitationFailure(outcome.status, outcome.code, outcome.message, t));
    } else if (outcome.data.delivered) {
      toast.success(t("patients.invitations.toast.resent", { email: outcome.data.email }));
    } else {
      toast.warning(t("patients.invitations.toast.renewedUndelivered", { email: outcome.data.email }));
    }
    router.refresh();
  };

  const revoke = async (item: PatientInvitation) => {
    setToRevoke(null);
    setBusyId(item.id);
    const outcome = await revokeInvitationServer(item.id);
    setBusyId(null);
    if (!outcome.ok) {
      toast.error(describeInvitationFailure(outcome.status, outcome.code, outcome.message, t));
    } else {
      toast.success(t("patients.invitations.toast.revoked", { email: item.email }));
    }
    router.refresh();
  };

  const busy = pending || busyId !== null;

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5" aria-busy={busy}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented<PatientInvitationFilter>
          value={status}
          onChange={changeFilter}
          options={INVITATION_FILTERS.map((filter) => ({ value: filter.value, label: t(FILTER_KEYS[filter.value]) }))}
          label={t("patients.invitations.filterLabel")}
        />
        {!result.ok && (
          <Button size="sm" variant="outline" onClick={() => router.refresh()}>
            {t("patients.invitations.retry")}
          </Button>
        )}
      </div>

      {!result.ok ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {t("patients.invitations.loadFailed")} {result.message}
        </div>
      ) : result.data.data.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">{t(EMPTY_KEYS[status])}</p>
      ) : (
        <div className="overflow-x-auto">
          <Table aria-label={t("patients.invitations.tableLabel")}>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t("patients.invitations.columns.email")}</TableHead>
                <TableHead scope="col">{t("patients.invitations.columns.status")}</TableHead>
                <TableHead scope="col">{t("patients.invitations.columns.sent")}</TableHead>
                <TableHead scope="col">{t("patients.invitations.columns.expires")}</TableHead>
                {canManage && (
                  <TableHead scope="col">
                    <span className="sr-only">{t("patients.invitations.columns.actions")}</span>
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {result.data.data.map((item) => {
                const meta = INVITATION_STATUS_META[item.status];
                const rowBusy = busyId === item.id;
                return (
                  <TableRow key={item.id}>
                    <TableCell className="max-w-[16rem] truncate font-medium text-slate-900">{item.email}</TableCell>
                    <TableCell>
                      <Badge variant={meta.variant}>{t(STATUS_KEYS[item.status])}</Badge>
                    </TableCell>
                    <TableCell className="tabular whitespace-nowrap text-slate-600">{formatDate(item.createdAt, locale)}</TableCell>
                    <TableCell className="tabular whitespace-nowrap text-slate-600">{formatDate(item.expiresAt, locale)}</TableCell>
                    {canManage && (
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          {canResendInvitation(item.status) && (
                            <Button size="sm" variant="outline" disabled={busy} aria-label={t("patients.invitations.resendLabel", { email: item.email })} onClick={() => resend(item)}>
                              <RotateCw size={14} aria-hidden /> {rowBusy ? t("patients.invitations.resending") : t("patients.invitations.resend")}
                            </Button>
                          )}
                          {canRevokeInvitation(item.status) && (
                            <Button size="sm" variant="ghost" disabled={busy} aria-label={t("patients.invitations.revokeLabel", { email: item.email })} onClick={() => setToRevoke(item)}>
                              <Ban size={14} aria-hidden /> {t("patients.invitations.revoke")}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <AlertDialog open={toRevoke !== null} onOpenChange={(open) => !open && setToRevoke(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("patients.invitations.revokeDialog.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("patients.invitations.revokeDialog.description", { email: toRevoke?.email ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("patients.invitations.revokeDialog.keep")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => toRevoke && revoke(toRevoke)}
            >
              {t("patients.invitations.revokeDialog.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
