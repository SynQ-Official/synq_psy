"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { format, isValid } from "date-fns";
import { Ban, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { resendInvitationServer, revokeInvitationServer } from "@/features/patients/actions/patients";
import { canResendInvitation, canRevokeInvitation, describeInvitationFailure, INVITATION_FILTERS, INVITATION_STATUS_META } from "@/features/patients/lib/invitations";
import type { ActionResult } from "@/lib/api/action-result";
import type { PatientInvitation, PatientInvitationFilter } from "@/lib/api/psychologist-types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Segmented } from "@/components/layout/Kpi";

export const INVITATIONS_PATH = "/dashboard/patients/invitations";

const formatDate = (value: string) => {
  const date = new Date(value);
  return isValid(date) ? format(date, "d MMM yyyy") : "-";
};

const EMPTY_MESSAGE: Record<PatientInvitationFilter, string> = {
  pending: "No pending invitations. Patients you invite appear here until they accept.",
  expired: "No expired invitations.",
  accepted: "No invitations have been accepted yet.",
  revoked: "No revoked invitations.",
  all: "No invitations yet. Invite a patient from Add patient.",
};

interface InvitationsPanelProps {
  status: PatientInvitationFilter;
  result: ActionResult<{ data: PatientInvitation[] }>;
  canManage: boolean;
}

export function InvitationsPanel({ status, result, canManage }: InvitationsPanelProps) {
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
      toast.error(describeInvitationFailure(outcome.status, outcome.code, outcome.message));
    } else if (outcome.data.delivered) {
      toast.success(`Invitation re-sent to ${outcome.data.email}.`);
    } else {
      toast.warning(`The invitation was renewed, but the email to ${outcome.data.email} could not be delivered.`);
    }
    router.refresh();
  };

  const revoke = async (item: PatientInvitation) => {
    setToRevoke(null);
    setBusyId(item.id);
    const outcome = await revokeInvitationServer(item.id);
    setBusyId(null);
    if (!outcome.ok) {
      toast.error(describeInvitationFailure(outcome.status, outcome.code, outcome.message));
    } else {
      toast.success(`Invitation for ${item.email} revoked. The link no longer works.`);
    }
    router.refresh();
  };

  const busy = pending || busyId !== null;

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5" aria-busy={busy}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented<PatientInvitationFilter> value={status} onChange={changeFilter} options={INVITATION_FILTERS} label="Filter invitations by status" />
        {!result.ok && (
          <Button size="sm" variant="outline" onClick={() => router.refresh()}>
            Try again
          </Button>
        )}
      </div>

      {!result.ok ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Couldn&apos;t load invitations. {result.message}
        </div>
      ) : result.data.data.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">{EMPTY_MESSAGE[status]}</p>
      ) : (
        <div className="overflow-x-auto">
          <Table aria-label="Patient invitations">
            <TableHeader>
              <TableRow>
                <TableHead scope="col">Email</TableHead>
                <TableHead scope="col">Status</TableHead>
                <TableHead scope="col">Sent</TableHead>
                <TableHead scope="col">Expires</TableHead>
                {canManage && (
                  <TableHead scope="col">
                    <span className="sr-only">Actions</span>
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
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                    </TableCell>
                    <TableCell className="tabular whitespace-nowrap text-slate-600">{formatDate(item.createdAt)}</TableCell>
                    <TableCell className="tabular whitespace-nowrap text-slate-600">{formatDate(item.expiresAt)}</TableCell>
                    {canManage && (
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          {canResendInvitation(item.status) && (
                            <Button size="sm" variant="outline" disabled={busy} aria-label={`Resend invitation to ${item.email}`} onClick={() => resend(item)}>
                              <RotateCw size={14} aria-hidden /> {rowBusy ? "Sending..." : "Resend"}
                            </Button>
                          )}
                          {canRevokeInvitation(item.status) && (
                            <Button size="sm" variant="ghost" disabled={busy} aria-label={`Revoke invitation to ${item.email}`} onClick={() => setToRevoke(item)}>
                              <Ban size={14} aria-hidden /> Revoke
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
            <AlertDialogTitle>Revoke this invitation?</AlertDialogTitle>
            <AlertDialogDescription>
              The link sent to {toRevoke?.email} will stop working. You can invite this patient again later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep invitation</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 text-white hover:bg-red-700"
              onClick={() => toRevoke && revoke(toRevoke)}
            >
              Revoke
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
