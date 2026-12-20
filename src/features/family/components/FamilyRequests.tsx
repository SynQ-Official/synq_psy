"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";
import { Activity, Ban, BookOpenCheck, Check, Eye, KeyRound, Pause, Play, ShieldCheck, Users, X } from "lucide-react";
import {
  approveFamily, enableChildSignIn, loadChildStrainAlerts, loadFamilyObservations, rejectFamily, reinstateFamily, revokeFamily, setChildTrack, suspendFamily, updateFamilyPermissions,
} from "@/features/family/actions";
import { strainBadge } from "@/features/family/caregiver-strain";
import { FamilyClinicalSection } from "@/features/family/components/FamilyClinicalSection";
import { acknowledgeAlertAction, resolveAlertAction } from "@/features/dashboard/actions/clinical";
import { errorMessage, unwrap, unwrapped } from "@/lib/api/action-result";
import type { ClinicalAlert } from "@/lib/api/psychologist-types";
import {
  FAMILY_PERMISSION_KEYS, FAMILY_VIEWS, type FamilyPermission, type FamilyPermissions, type FamilyRelationship, type FamilyStatus, type FamilyTrack, type FamilyView,
} from "@/lib/api/family-types";
import type { FamilyObservations, FamilyRequest } from "@/lib/api/services/family";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { KpiCell, KpiGrid, Panel, Segmented } from "@/components/layout/Kpi";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { useI18n } from "@/i18n/I18nProvider";
import type { Locale } from "@/i18n/config";
import { DATE_LOCALES } from "@/i18n/format";
import type { TKey } from "@/i18n/messages";
import { cn } from "@/lib/utils";

const STATUS_KEY: Record<FamilyStatus, TKey> = {
  DRAFT: "inbox.family.status.DRAFT",
  PENDING_REVIEW: "inbox.family.status.PENDING_REVIEW",
  APPROVED: "inbox.family.status.APPROVED",
  ACTIVE: "inbox.family.status.ACTIVE",
  REJECTED: "inbox.family.status.REJECTED",
  SUSPENDED: "inbox.family.status.SUSPENDED",
  REVOKED: "inbox.family.status.REVOKED",
  AUTONOMOUS: "inbox.family.status.AUTONOMOUS",
};
const STATUS_TONE: Record<FamilyStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700", PENDING_REVIEW: "bg-amber-50 text-amber-800", APPROVED: "bg-teal-50 text-teal-800", ACTIVE: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-slate-100 text-slate-700", SUSPENDED: "bg-orange-50 text-orange-800", REVOKED: "bg-slate-100 text-slate-500", AUTONOMOUS: "bg-sky-50 text-sky-800",
};
const RELATIONSHIP_KEY: Record<FamilyRelationship, TKey> = {
  MOTHER: "inbox.family.relationship.MOTHER",
  FATHER: "inbox.family.relationship.FATHER",
  LEGAL_GUARDIAN: "inbox.family.relationship.LEGAL_GUARDIAN",
  OTHER_CAREGIVER: "inbox.family.relationship.OTHER_CAREGIVER",
};
const VIEW_KEY: Record<FamilyView, TKey> = {
  PENDING: "inbox.family.views.PENDING",
  OPEN: "inbox.family.views.OPEN",
  PAUSED: "inbox.family.views.PAUSED",
  CLOSED: "inbox.family.views.CLOSED",
};
const PERMISSION_KEY: Record<FamilyPermission, { label: TKey; hint: TKey }> = {
  canCheckin: { label: "inbox.family.permissions.canCheckin.label", hint: "inbox.family.permissions.canCheckin.hint" },
  canJournal: { label: "inbox.family.permissions.canJournal.label", hint: "inbox.family.permissions.canJournal.hint" },
  canViewReports: { label: "inbox.family.permissions.canViewReports.label", hint: "inbox.family.permissions.canViewReports.hint" },
  canUseGuidance: { label: "inbox.family.permissions.canUseGuidance.label", hint: "inbox.family.permissions.canUseGuidance.hint" },
  canViewResources: { label: "inbox.family.permissions.canViewResources.label", hint: "inbox.family.permissions.canViewResources.hint" },
  canUseSafetyPlan: { label: "inbox.family.permissions.canUseSafetyPlan.label", hint: "inbox.family.permissions.canUseSafetyPlan.hint" },
  childSelfReport: { label: "inbox.family.permissions.childSelfReport.label", hint: "inbox.family.permissions.childSelfReport.hint" },
  viewChildSelfReport: { label: "inbox.family.permissions.viewChildSelfReport.label", hint: "inbox.family.permissions.viewChildSelfReport.hint" },
  showClinician: { label: "inbox.family.permissions.showClinician.label", hint: "inbox.family.permissions.showClinician.hint" },
};
const CONSENT_KEY: Record<string, TKey> = {
  FAMILY_DATA_PROCESSING: "inbox.family.consentPurpose.FAMILY_DATA_PROCESSING",
  FAMILY_LEGAL_REPRESENTATIVE: "inbox.family.consentPurpose.FAMILY_LEGAL_REPRESENTATIVE",
  FAMILY_CLINICIAN_SHARING: "inbox.family.consentPurpose.FAMILY_CLINICIAN_SHARING",
};
const TRACKS: FamilyTrack[] = ["ADHD", "BIPOLAR", "SCHIZOPHRENIA"];
const STRAIN_BAND_KEY: Record<string, TKey> = { FATIGUED: "inbox.family.dialog.strainBand.FATIGUED", EXHAUSTED: "inbox.family.dialog.strainBand.EXHAUSTED" };

/** Relative time in the active language ("3 hours ago" / "il y a 3 heures"). */
const ago = (iso: string | null, locale: Locale) => (iso ? formatDistanceToNowStrict(new Date(iso), { addSuffix: true, locale: DATE_LOCALES[locale] }) : "");

export function FamilyRequests({ requests, pending, view }: { requests: FamilyRequest[]; pending: number; view: FamilyView }) {
  const router = useRouter();
  const pathname = usePathname();
  const { t, locale } = useI18n();
  const [refreshing, startTransition] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);
  const current = FAMILY_VIEWS.find((v) => v.value === view)!;
  const shown = requests.filter((r) => current.statuses.includes(r.status));
  const open = requests.find((r) => r.id === openId) ?? null;
  const refresh = () => startTransition(() => router.refresh());

  return (
    <div className="space-y-6">
      <DashboardPageHeader eyebrow={t("inbox.practice")} title={t("inbox.family.title")} description={t("inbox.family.description")} />
      <KpiGrid className="xl:grid-cols-3">
        <KpiCell
          label={t("inbox.family.kpi.waiting")}
          value={pending}
          tone={pending ? "warning" : undefined}
          hint={t(pending ? "inbox.family.kpi.waitingHint" : "inbox.family.kpi.nothingToReview")}
          icon={<Users size={15} aria-hidden />}
        />
        <KpiCell label={t("inbox.family.kpi.active")} value={requests.filter((r) => r.status === "ACTIVE").length} hint={t("inbox.family.kpi.activeHint")} />
        <KpiCell label={t("inbox.family.kpi.suspended")} value={requests.filter((r) => r.status === "SUSPENDED").length} hint={t("inbox.family.kpi.suspendedHint")} />
      </KpiGrid>

      <Panel
        title={t("inbox.family.panel.title")}
        description={t(VIEW_KEY[view])}
        action={
          <Segmented
            label={t("inbox.family.viewLabel")}
            value={view}
            onChange={(next) => router.push(next === "PENDING" ? pathname : `${pathname}?view=${next}`)}
            options={FAMILY_VIEWS.map((v) => ({ value: v.value, label: t(VIEW_KEY[v.value]), count: v.value === "PENDING" ? pending : undefined }))}
          />
        }
        flush
      >
        {shown.length === 0 ? (
          <div className="px-5 pb-5">
            <ChartEmpty title={t(view === "PENDING" ? "inbox.family.empty.pending" : "inbox.family.empty.other")} hint={t("inbox.family.empty.hint")} />
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-slate-900">
                    {r.child.firstName ?? t("inbox.family.dialog.child")}
                    <span className="text-xs font-normal text-slate-500">
                      {r.child.patientCode}{r.child.age !== null ? ` · ${t("inbox.family.row.ageYo", { age: r.child.age })}` : ""}
                    </span>
                    <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-medium", STATUS_TONE[r.status])}>{t(STATUS_KEY[r.status])}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {t("inbox.family.row.parent", { relationship: t(RELATIONSHIP_KEY[r.relationship]), name: r.parent.name, email: r.parent.email })}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {r.reviewedAt
                      ? t("inbox.family.sentDecided", { when: ago(r.submittedAt, locale), decided: ago(r.reviewedAt, locale) })
                      : t("inbox.family.sent", { when: ago(r.submittedAt, locale) })}
                  </p>
                </div>
                <Button size="sm" variant={r.status === "PENDING_REVIEW" ? "primary" : "secondary"} disabled={refreshing} onClick={() => setOpenId(r.id)}>
                  {r.status === "PENDING_REVIEW"
                    ? <><ShieldCheck size={14} aria-hidden /> {t("inbox.family.review")}</>
                    : <><Eye size={14} aria-hidden /> {t("inbox.family.open")}</>}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title={t("inbox.family.howTitle")} description={t("inbox.family.howDescription")}>
        <ol className="grid gap-3 text-xs text-slate-600 md:grid-cols-4">
          <li><b className="text-slate-900">{t("inbox.family.how.step1Title")}</b> {t("inbox.family.how.step1Text")}</li>
          <li><b className="text-slate-900">{t("inbox.family.how.step2Title")}</b> {t("inbox.family.how.step2Text")}</li>
          <li><b className="text-slate-900">{t("inbox.family.how.step3Title")}</b> {t("inbox.family.how.step3Text")}</li>
          <li><b className="text-slate-900">{t("inbox.family.how.step4Title")}</b> {t("inbox.family.how.step4Text")}</li>
        </ol>
      </Panel>

      {open && <FamilyRequestDialog key={`${open.id}-${open.version}`} request={open} onClose={() => setOpenId(null)} onChanged={refresh} />}
    </div>
  );
}

type Mode = "view" | "reject" | "suspend" | "revoke";

function FamilyRequestDialog({ request: r, onClose, onChanged }: { request: FamilyRequest; onClose: () => void; onChanged: () => void }) {
  const { t, locale } = useI18n();
  const when = (iso: string | null) => ago(iso, locale);
  const reviewing = r.status === "PENDING_REVIEW";
  const granted = r.status === "APPROVED" || r.status === "ACTIVE" || r.status === "SUSPENDED";
  const [permissions, setPermissions] = useState<FamilyPermissions>(reviewing ? { ...r.permissions, canCheckin: true, canJournal: true, canViewReports: true, canUseSafetyPlan: true } : r.permissions);
  const [verified, setVerified] = useState(false);
  const [informed, setInformed] = useState(false);
  const [track, setTrack] = useState<FamilyTrack | "">((TRACKS as string[]).includes(r.child.track ?? "") ? (r.child.track as FamilyTrack) : "");
  const [note, setNote] = useState("");
  // Access approved before a care path was mandatory: the clinician picks one (never assigned for them).
  const [fixTrack, setFixTrack] = useState<FamilyTrack | "">("");
  const [fixReason, setFixReason] = useState("");
  const [mode, setMode] = useState<Mode>("view");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [childEmail, setChildEmail] = useState("");
  const [credentials, setCredentials] = useState<{ email: string; temporaryPassword: string; expiresInHours: number } | null>(null);
  const [observations, setObservations] = useState<FamilyObservations | null>(null);
  const tooYoung = r.child.age !== null && r.child.age < 8;
  const changed = FAMILY_PERMISSION_KEYS.some((k) => permissions[k] !== r.permissions[k]);

  const set = (key: FamilyPermission, on: boolean) => setPermissions((p) => {
    const next = { ...p, [key]: on };
    if (key === "childSelfReport" && !on) next.viewChildSelfReport = false; // nothing of the child's to share
    return next;
  });

  const run = async (label: string, action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      toast.success(label);
      onChanged();
      onClose();
    } catch (error) {
      toast.error(errorMessage(error, t("inbox.family.toast.actionFailed")));
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  // the backend also refuses an approval without a track (ApproveFamilyDto); this only avoids the round-trip
  const approve = () => track && run(t("inbox.family.toast.approved"), async () => unwrap(await approveFamily(r.id, {
    version: r.version, relationshipVerified: true, ...(r.requiresChildInformed ? { childInformed: informed } : {}),
    permissions, track, ...(note.trim() ? { note: note.trim() } : {}),
  })));
  const applyTrack = () => fixTrack && run(t("inbox.family.toast.carePathSet"), async () => unwrap(await setChildTrack(r.child.id, fixTrack, fixReason.trim())));
  const decide = () => {
    const text = reason.trim();
    if (mode === "reject") return run(t("inbox.family.toast.rejected"), async () => unwrap(await rejectFamily(r.id, r.version, text)));
    if (mode === "suspend") return run(t("inbox.family.toast.suspended"), async () => unwrap(await suspendFamily(r.id, r.version, text)));
    if (mode === "revoke") return run(t("inbox.family.toast.revoked"), async () => unwrap(await revokeFamily(r.id, r.version, text)));
  };
  const issueSignIn = async () => {
    setBusy(true);
    try {
      setCredentials(unwrap(await enableChildSignIn(r.id, childEmail.trim())).data);
    } catch (error) {
      toast.error(errorMessage(error, t("inbox.family.toast.signInFailed")));
    } finally {
      setBusy(false);
    }
  };
  const showObservations = async () => {
    setBusy(true);
    try {
      setObservations(unwrap(await loadFamilyObservations(r.id)).data);
    } catch (error) {
      toast.error(errorMessage(error, t("inbox.family.toast.observationsFailed")));
    } finally {
      setBusy(false);
    }
  };

  const ageText = r.child.age !== null ? t("inbox.family.dialog.ageYears", { years: r.child.age }) : t("inbox.family.dialog.ageUnknown");

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{r.child.firstName ?? t("inbox.family.dialog.child")} · {r.child.patientCode}</DialogTitle>
          <DialogDescription>{t(STATUS_KEY[r.status])}{r.decisionReason ? ` · “${r.decisionReason}”` : ""}</DialogDescription>
        </DialogHeader>

        <section className="grid gap-3 rounded-xl bg-slate-50 p-4 text-[13px] sm:grid-cols-2">
          <Field label={t("inbox.family.dialog.child")}>
            {r.child.birthDate ? t("inbox.family.dialog.bornOn", { age: ageText, date: r.child.birthDate.slice(0, 10) }) : ageText}
          </Field>
          <Field label={t("inbox.family.dialog.carePath")}>{r.child.track ?? t("inbox.family.dialog.carePathNotSet")}</Field>
          <Field label={t(RELATIONSHIP_KEY[r.relationship])}>{r.parent.name} · {r.parent.email}{r.parent.phone ? ` · ${r.parent.phone}` : ""}</Field>
          <Field label={t("inbox.family.dialog.legalRepresentative")}>{t(r.isLegalRepresentative ? "inbox.family.dialog.declared" : "inbox.family.dialog.notDeclared")}</Field>
          <Field label={t("inbox.family.dialog.verification")} wide>{r.verificationNote || t("inbox.family.dialog.verificationNone")}</Field>
          <Field label={t("inbox.family.dialog.consents")} wide>
            <ul className="space-y-0.5">
              {r.consents.map((c) => (
                <li key={`${c.purpose}-${c.grantedAt}`}>
                  {t("inbox.family.dialog.consentVersion", { purpose: CONSENT_KEY[c.purpose] ? t(CONSENT_KEY[c.purpose]) : c.purpose, version: c.version })} · {c.withdrawnAt
                    ? <span className="text-red-700">{t("inbox.family.dialog.withdrawn", { when: when(c.withdrawnAt) })}</span>
                    : t("inbox.family.dialog.given", { when: when(c.grantedAt) })}
                </li>
              ))}
            </ul>
          </Field>
        </section>

        {granted && !r.child.track && mode === "view" && (
          <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <h3 className="text-[13px] font-semibold text-amber-900">{t("inbox.family.dialog.noCarePathTitle")}</h3>
            <p className="text-xs text-amber-900">{t("inbox.family.dialog.noCarePathText")}</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select aria-label={t("inbox.family.dialog.carePathAria")} className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" value={fixTrack} onChange={(e) => setFixTrack(e.target.value as FamilyTrack | "")}>
                <option value="" disabled>{t("inbox.family.dialog.chooseCarePath")}</option>
                {TRACKS.map((tr) => <option key={tr} value={tr}>{t(`patientCreate.track.options.${tr}`)}</option>)}
              </select>
              <Input aria-label={t("inbox.family.dialog.reasonAria")} placeholder={t("inbox.family.dialog.reasonPlaceholder")} maxLength={500} value={fixReason} onChange={(e) => setFixReason(e.target.value)} />
              <Button size="sm" variant="secondary" loading={busy} disabled={!fixTrack || fixReason.trim().length < 3} onClick={() => void applyTrack()}>{t("inbox.family.dialog.setCarePath")}</Button>
            </div>
          </section>
        )}

        {(reviewing || granted) && mode === "view" && (
          <section className="space-y-2">
            <h3 className="text-[13px] font-semibold text-slate-900">{t("inbox.family.dialog.permissionsHeading")}</h3>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {FAMILY_PERMISSION_KEYS.map((key) => {
                const disabled = (key === "childSelfReport" && tooYoung) || (key === "viewChildSelfReport" && !permissions.childSelfReport);
                return (
                  <li key={key} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <label htmlFor={`perm-${key}`} className={cn("text-[13px]", disabled && "opacity-50")}>
                      <span className="font-medium text-slate-900">{t(PERMISSION_KEY[key].label)}</span>
                      <span className="block text-xs text-slate-500">{key === "childSelfReport" && tooYoung ? t("inbox.family.permissions.under8") : t(PERMISSION_KEY[key].hint)}</span>
                    </label>
                    <Switch id={`perm-${key}`} checked={permissions[key]} disabled={disabled || busy} onCheckedChange={(on) => set(key, on)} />
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {reviewing && mode === "view" && (
          <section className="space-y-3">
            <label className="block text-[13px] font-medium text-slate-800">
              {t("inbox.family.dialog.carePathRequired")}
              <select required className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" value={track} onChange={(e) => setTrack(e.target.value as FamilyTrack | "")}>
                <option value="" disabled>{t("inbox.family.dialog.chooseCarePath")}</option>
                {TRACKS.map((tr) => <option key={tr} value={tr}>{t(`patientCreate.track.options.${tr}`)}</option>)}
              </select>
            </label>
            <label className="block text-[13px] font-medium text-slate-800">
              {t("inbox.family.dialog.note")}
              <Textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="mt-1" />
            </label>
            <Confirm id="verified" checked={verified} onChange={setVerified}>{t("inbox.family.dialog.verifiedConfirm")}</Confirm>
            {r.requiresChildInformed && <Confirm id="informed" checked={informed} onChange={setInformed}>{t("inbox.family.dialog.informedConfirm")}</Confirm>}
          </section>
        )}

        {mode !== "view" && (
          <section className="space-y-1.5">
            <label htmlFor="family-reason" className="text-[13px] font-medium text-slate-800">
              {t(mode === "reject" ? "inbox.family.dialog.rejectReason" : mode === "suspend" ? "inbox.family.dialog.suspendReason" : "inbox.family.dialog.revokeReason")}
            </label>
            <Textarea id="family-reason" rows={3} autoFocus maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </section>
        )}

        {r.status === "ACTIVE" && r.permissions.childSelfReport && mode === "view" && (
          <section className="space-y-2 rounded-xl border border-slate-200 p-3">
            <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900"><KeyRound size={14} aria-hidden /> {t("inbox.family.dialog.childSignInHeading")}</h3>
            {credentials ? (
              <p className="text-[13px]">{t("inbox.family.dialog.handover", { hours: credentials.expiresInHours })}<br />
                <span className="font-mono">{credentials.email}</span> · <span className="font-mono">{credentials.temporaryPassword}</span></p>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input type="email" placeholder={t("inbox.family.dialog.childEmailPlaceholder")} value={childEmail} onChange={(e) => setChildEmail(e.target.value)} />
                <Button size="sm" variant="secondary" disabled={!childEmail.includes("@") || busy} onClick={() => void issueSignIn()}>{t("inbox.family.dialog.createSignIn")}</Button>
              </div>
            )}
          </section>
        )}

        {(r.status === "ACTIVE" || r.status === "SUSPENDED") && mode === "view" && (
          <section className="space-y-2">
            {!observations ? (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void showObservations()}><Eye size={14} aria-hidden /> {t("inbox.family.dialog.observationsButton")}</Button>
            ) : <ObservationList data={observations} />}
          </section>
        )}

        {(r.status === "ACTIVE" || r.status === "SUSPENDED") && mode === "view" && <FamilyClinicalSection request={r} />}

        {r.status === "ACTIVE" && mode === "view" && <CaregiverStrainSection request={r} />}

        <DialogFooter className="flex-wrap gap-2">
          {mode !== "view" ? (
            <>
              <Button variant="ghost" disabled={busy} onClick={() => { setMode("view"); setReason(""); }}>{t("inbox.family.dialog.back")}</Button>
              <Button loading={busy} disabled={reason.trim().length < 3} onClick={() => void decide()}>
                {t(mode === "reject" ? "inbox.family.dialog.rejectSubmit" : mode === "suspend" ? "inbox.family.dialog.suspendSubmit" : "inbox.family.dialog.revokeSubmit")}
              </Button>
            </>
          ) : (
            <>
              {r.status !== "REVOKED" && r.status !== "REJECTED" && <Button variant="ghost" disabled={busy} onClick={() => setMode("revoke")}><Ban size={14} aria-hidden /> {t("inbox.family.dialog.revoke")}</Button>}
              {reviewing && <Button variant="secondary" disabled={busy} onClick={() => setMode("reject")}><X size={14} aria-hidden /> {t("inbox.family.dialog.reject")}</Button>}
              {(r.status === "APPROVED" || r.status === "ACTIVE") && <Button variant="secondary" disabled={busy} onClick={() => setMode("suspend")}><Pause size={14} aria-hidden /> {t("inbox.family.dialog.suspend")}</Button>}
              {r.status === "SUSPENDED" && <Button variant="secondary" loading={busy} onClick={() => void run(t("inbox.family.toast.reinstated"), async () => unwrap(await reinstateFamily(r.id, r.version)))}><Play size={14} aria-hidden /> {t("inbox.family.dialog.reinstate")}</Button>}
              {granted && <Button loading={busy} disabled={!changed} onClick={() => void run(t("inbox.family.toast.permissionsUpdated"), async () => unwrap(await updateFamilyPermissions(r.id, r.version, permissions)))}>{t("inbox.family.dialog.savePermissions")}</Button>}
              {reviewing && <Button loading={busy} disabled={!verified || !track || (r.requiresChildInformed && !informed)} onClick={() => void approve()}><Check size={14} aria-hidden /> {t("inbox.family.dialog.approve")}</Button>}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Only the band and date the parent agreed to share; the reasons and any journal text never reach the clinician here. */
function CaregiverStrainSection({ request: r }: { request: FamilyRequest }) {
  const { t, locale } = useI18n();
  const badge = strainBadge(r);
  const [alerts, setAlerts] = useState<ClinicalAlert[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const reload = useCallback(
    () =>
      loadChildStrainAlerts(r.child.id)
        .then((result) => {
          setAlerts(unwrap(result));
          setLoadError(false);
        })
        .catch(() => setLoadError(true)),
    [r.child.id],
  );
  useEffect(() => { void reload(); }, [reload]);

  const act = async (run: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try {
      await run();
      toast.success(success);
      setResolvingId(null);
      setNote("");
      await reload();
    } catch (error) {
      toast.error(errorMessage(error, t("inbox.family.toast.actionFailed")));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-3">
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900"><Activity size={14} aria-hidden /> {t("inbox.family.dialog.alertsHeading")}</h3>
      {badge && (badge.band && badge.date ? (
        <p className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="rounded-md bg-amber-50 px-1.5 py-0.5 text-xs font-medium text-amber-900">
            {t("inbox.family.dialog.strainHeading")}: {STRAIN_BAND_KEY[badge.band] ? t(STRAIN_BAND_KEY[badge.band]) : badge.band}
          </span>
          <span className="text-xs text-slate-500">{t("inbox.family.dialog.strainDate", { date: badge.date.slice(0, 10) })}</span>
        </p>
      ) : <p className="text-xs text-slate-500">{t("inbox.family.dialog.strainNone")}</p>)}

      {loadError && <p role="alert" className="text-xs text-red-800">{t("inbox.family.dialog.alertsLoadFailed")}</p>}
      {alerts?.length === 0 && <p className="text-xs text-slate-500">{t("inbox.family.dialog.alertsEmpty")}</p>}
      {alerts && alerts.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {alerts.map((alert) => (
            <li key={alert.id} className="space-y-2 py-2 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-slate-900">{t(`inbox.family.dialog.alertStatus.${alert.status}` as TKey)}</span>
                <span className="text-xs text-slate-500">{t("inbox.family.dialog.alertTriggered", { when: ago(alert.triggeredAt, locale) })}</span>
              </div>
              {alert.status === "OPEN" && (
                <Button size="sm" variant="secondary" disabled={busy} onClick={() => void act(() => unwrapped(acknowledgeAlertAction)(alert.id), t("inbox.family.dialog.takenInCharge"))}>
                  {t("inbox.family.dialog.takeCharge")}
                </Button>
              )}
              {(alert.status === "ACKNOWLEDGED" || alert.status === "ESCALATED") && (resolvingId === alert.id ? (
                <div className="space-y-2">
                  <Textarea rows={2} maxLength={1000} aria-label={t("inbox.family.dialog.interventionNote")} value={note} onChange={(e) => setNote(e.target.value)} />
                  <Button size="sm" loading={busy} disabled={busy || note.trim().length < 3} onClick={() => void act(() => unwrapped(resolveAlertAction)(alert.id, "CONTACT_MADE", note.trim()), t("inbox.family.dialog.interventionRecorded"))}>
                    {t("inbox.family.dialog.recordIntervention")}
                  </Button>
                </div>
              ) : (
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => { setResolvingId(alert.id); setNote(""); }}>{t("inbox.family.dialog.recordIntervention")}</Button>
              ))}
            </li>
          ))}
        </ul>
      )}

      <Link href="/dashboard/parent-library" className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 underline-offset-2 hover:underline">
        <BookOpenCheck size={12} aria-hidden /> {t("inbox.family.dialog.protocolLink")}
      </Link>
    </section>
  );
}

function Field({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return <div className={cn(wide && "sm:col-span-2")}><p className="text-[11px] font-medium uppercase tracking-wide text-slate-500">{label}</p><div className="mt-0.5 text-slate-900">{children}</div></div>;
}

function Confirm({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label htmlFor={id} className="flex items-start gap-2 text-[13px] text-slate-800">
      <input id={id} type="checkbox" className="mt-0.5 size-4 accent-teal-700" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

/** Labelled as what it is: the parent's account of the child, never the child's own answers. */
function ObservationList({ data }: { data: FamilyObservations }) {
  const { t } = useI18n();
  const v = (n: number | null) => (n === null ? t("inbox.family.dialog.unknown") : n);
  return (
    <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3 text-[13px]">
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">{t("inbox.family.dialog.observationsLabel")}</p>
      {data.checkins.length === 0 && data.journal.length === 0 && <p className="text-slate-500">{t("inbox.family.dialog.observationsEmpty")}</p>}
      {data.checkins.length > 0 && (
        <ul className="space-y-1">
          {data.checkins.slice(-14).reverse().map((c) => (
            <li key={c.id}>
              {t("inbox.family.dialog.observationLine", { date: c.date.slice(0, 10), mood: v(c.mood), energy: v(c.energy), focus: v(c.focus), sleep: v(c.sleepHours) })}
              {c.difficulties.length ? ` · ${c.difficulties.join(", ")}` : ""}
            </li>
          ))}
        </ul>
      )}
      {data.journal.length > 0 && (
        <ul className="space-y-2">
          {data.journal.slice(0, 10).map((j) => (
            <li key={j.id} className="rounded-lg bg-white p-2">
              <p className="text-xs text-slate-500">{j.createdAt.slice(0, 10)}{j.title ? ` · ${j.title}` : ""}</p>
              <p className="whitespace-pre-wrap">{j.content}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
