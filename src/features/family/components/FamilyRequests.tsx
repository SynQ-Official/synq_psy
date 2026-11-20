"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { formatDistanceToNowStrict } from "date-fns";
import { toast } from "sonner";
import { Ban, Check, Eye, KeyRound, Pause, Play, ShieldCheck, Users, X } from "lucide-react";
import {
  approveFamily, enableChildSignIn, loadFamilyObservations, rejectFamily, reinstateFamily, revokeFamily, setChildTrack, suspendFamily, updateFamilyPermissions,
} from "@/features/family/actions";
import { errorMessage, unwrap } from "@/lib/api/action-result";
import {
  FAMILY_PERMISSION_KEYS, FAMILY_VIEWS, type FamilyPermission, type FamilyPermissions, type FamilyStatus, type FamilyTrack, type FamilyView,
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
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<FamilyStatus, string> = {
  DRAFT: "Draft", PENDING_REVIEW: "Waiting for you", APPROVED: "Approved · parent not confirmed yet", ACTIVE: "Active",
  REJECTED: "Rejected", SUSPENDED: "Suspended", REVOKED: "Revoked",
};
const STATUS_TONE: Record<FamilyStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700", PENDING_REVIEW: "bg-amber-50 text-amber-800", APPROVED: "bg-teal-50 text-teal-800", ACTIVE: "bg-emerald-50 text-emerald-800",
  REJECTED: "bg-slate-100 text-slate-700", SUSPENDED: "bg-orange-50 text-orange-800", REVOKED: "bg-slate-100 text-slate-500",
};
const RELATIONSHIP: Record<string, string> = { MOTHER: "Mother", FATHER: "Father", LEGAL_GUARDIAN: "Legal guardian", OTHER_CAREGIVER: "Other caregiver" };
const PERMISSION_LABEL: Record<FamilyPermission, { label: string; hint: string }> = {
  canCheckin: { label: "Daily observation check-in", hint: "The parent records what they observe (unknown answers allowed)." },
  canJournal: { label: "Family journal", hint: "Third-person notes, read by Smart Journal with the caregiver crisis rules." },
  canViewReports: { label: "Progress and reports", hint: "Descriptive summaries of what the parent recorded. No interpretation." },
  canUseGuidance: { label: "Family guidance", hint: "Provenance-labelled context and clinically reviewed articles only." },
  canViewResources: { label: "Resources", hint: "Approved Smart Library items for the care path you set." },
  canUseSafetyPlan: { label: "Safety plan", hint: "Contacts and steps the family types. SynQ never calls anyone." },
  childSelfReport: { label: "Child answers for themself", hint: "The child gets their own patient sign-in (8 and over)." },
  viewChildSelfReport: { label: "Parent sees the child's own check-ins", hint: "Check-in answers only, never the child's journal." },
  showClinician: { label: "Show my name to the parent", hint: "Otherwise the parent sees 'your care team'." },
};
const CONSENT_LABEL: Record<string, string> = {
  FAMILY_DATA_PROCESSING: "Data processing", FAMILY_LEGAL_REPRESENTATIVE: "Legal representative declaration", FAMILY_CLINICIAN_SHARING: "Sharing with you",
};
const TRACKS: FamilyTrack[] = ["ADHD", "BIPOLAR", "SCHIZOPHRENIA"];
const ago = (iso: string | null) => (iso ? formatDistanceToNowStrict(new Date(iso), { addSuffix: true }) : "");

export function FamilyRequests({ requests, pending, view }: { requests: FamilyRequest[]; pending: number; view: FamilyView }) {
  const router = useRouter();
  const pathname = usePathname();
  const [refreshing, startTransition] = useTransition();
  const [openId, setOpenId] = useState<string | null>(null);
  const current = FAMILY_VIEWS.find((v) => v.value === view)!;
  const shown = requests.filter((r) => current.statuses.includes(r.status));
  const open = requests.find((r) => r.id === openId) ?? null;
  const refresh = () => startTransition(() => router.refresh());

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Practice"
        title="Family access"
        description="Parents ask to follow their child in SynQ Family. Nothing opens until you verify the relationship and decide exactly what the family may use."
      />
      <KpiGrid className="xl:grid-cols-3">
        <KpiCell label="Waiting for you" value={pending} tone={pending ? "warning" : undefined} hint={pending ? "Oldest first in the first tab" : "Nothing to review"} icon={<Users size={15} aria-hidden />} />
        <KpiCell label="Active families" value={requests.filter((r) => r.status === "ACTIVE").length} hint="Parent confirmed the access" />
        <KpiCell label="Suspended" value={requests.filter((r) => r.status === "SUSPENDED").length} hint="Reversible by you" />
      </KpiGrid>

      <Panel
        title="Requests"
        description={current.label}
        action={<Segmented label="Family view" value={view} onChange={(next) => router.push(next === "PENDING" ? pathname : `${pathname}?view=${next}`)} options={FAMILY_VIEWS.map((v) => ({ value: v.value, label: v.label, count: v.value === "PENDING" ? pending : undefined }))} />}
        flush
      >
        {shown.length === 0 ? (
          <div className="px-5 pb-5"><ChartEmpty title={view === "PENDING" ? "No family request is waiting for you" : "Nothing in this view"} hint="A parent sends a request with the email you use on SynQ." /></div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-slate-900">
                    {r.child.firstName ?? "Child"}
                    <span className="text-xs font-normal text-slate-500">{r.child.patientCode}{r.child.age !== null ? ` · ${r.child.age} y/o` : ""}</span>
                    <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-medium", STATUS_TONE[r.status])}>{STATUS_LABEL[r.status]}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">{RELATIONSHIP[r.relationship]}: {r.parent.name} · {r.parent.email}</p>
                  <p className="mt-0.5 text-xs text-slate-500">Sent {ago(r.submittedAt)}{r.reviewedAt ? ` · decided ${ago(r.reviewedAt)}` : ""}</p>
                </div>
                <Button size="sm" variant={r.status === "PENDING_REVIEW" ? "primary" : "secondary"} disabled={refreshing} onClick={() => setOpenId(r.id)}>
                  {r.status === "PENDING_REVIEW" ? <><ShieldCheck size={14} aria-hidden /> Review</> : <><Eye size={14} aria-hidden /> Open</>}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="How family access works" description="Three identities that never mix: the parent, the child and you.">
        <ol className="grid gap-3 text-xs text-slate-600 md:grid-cols-4">
          <li><b className="text-slate-900">1. Parent asks.</b> Own account, child profile (no care path), three consents.</li>
          <li><b className="text-slate-900">2. You verify and decide.</b> Relationship, permissions, optional care path. This also opens your clinical relationship with the child.</li>
          <li><b className="text-slate-900">3. Parent confirms.</b> They see exactly what you allowed, then the space opens.</li>
          <li><b className="text-slate-900">4. You stay in control.</b> Change permissions, suspend or revoke at any time; it applies on their next request.</li>
        </ol>
      </Panel>

      {open && <FamilyRequestDialog key={`${open.id}-${open.version}`} request={open} onClose={() => setOpenId(null)} onChanged={refresh} />}
    </div>
  );
}

type Mode = "view" | "reject" | "suspend" | "revoke";

function FamilyRequestDialog({ request: r, onClose, onChanged }: { request: FamilyRequest; onClose: () => void; onChanged: () => void }) {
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
      toast.error(errorMessage(error, "This action failed. Reload and try again."));
      onChanged();
    } finally {
      setBusy(false);
    }
  };

  // the backend also refuses an approval without a track (ApproveFamilyDto); this only avoids the round-trip
  const approve = () => track && run("Family access approved. The parent is asked to confirm.", async () => unwrap(await approveFamily(r.id, {
    version: r.version, relationshipVerified: true, ...(r.requiresChildInformed ? { childInformed: informed } : {}),
    permissions, track, ...(note.trim() ? { note: note.trim() } : {}),
  })));
  const applyTrack = () => fixTrack && run("Care path set. It is recorded in the audit history.", async () => unwrap(await setChildTrack(r.child.id, fixTrack, fixReason.trim())));
  const decide = () => {
    const text = reason.trim();
    if (mode === "reject") return run("Request rejected. The parent can correct and resend it.", async () => unwrap(await rejectFamily(r.id, r.version, text)));
    if (mode === "suspend") return run("Family access suspended. It applies to the parent's next request.", async () => unwrap(await suspendFamily(r.id, r.version, text)));
    if (mode === "revoke") return run("Family access revoked. This is final.", async () => unwrap(await revokeFamily(r.id, r.version, text)));
  };
  const issueSignIn = async () => {
    setBusy(true);
    try {
      setCredentials(unwrap(await enableChildSignIn(r.id, childEmail.trim())).data);
    } catch (error) {
      toast.error(errorMessage(error, "Unable to create the child's sign-in."));
    } finally {
      setBusy(false);
    }
  };
  const showObservations = async () => {
    setBusy(true);
    try {
      setObservations(unwrap(await loadFamilyObservations(r.id)).data);
    } catch (error) {
      toast.error(errorMessage(error, "Unable to load the observations."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{r.child.firstName ?? "Child"} · {r.child.patientCode}</DialogTitle>
          <DialogDescription>{STATUS_LABEL[r.status]}{r.decisionReason ? ` · “${r.decisionReason}”` : ""}</DialogDescription>
        </DialogHeader>

        <section className="grid gap-3 rounded-xl bg-slate-50 p-4 text-[13px] sm:grid-cols-2">
          <Field label="Child">{r.child.age !== null ? `${r.child.age} years old` : "Age unknown"}{r.child.birthDate ? ` · born ${r.child.birthDate.slice(0, 10)}` : ""}</Field>
          <Field label="Care path">{r.child.track ?? "Not set (the parent cannot set it)"}</Field>
          <Field label={RELATIONSHIP[r.relationship]}>{r.parent.name} · {r.parent.email}{r.parent.phone ? ` · ${r.parent.phone}` : ""}</Field>
          <Field label="Legal representative">{r.isLegalRepresentative ? "Declared by the parent" : "Not declared"}</Field>
          <Field label="How to verify the relationship" wide>{r.verificationNote || "Nothing given: verify by your practice procedure."}</Field>
          <Field label="Consents" wide>
            <ul className="space-y-0.5">
              {r.consents.map((c) => <li key={`${c.purpose}-${c.grantedAt}`}>{CONSENT_LABEL[c.purpose] ?? c.purpose} (v{c.version}) · {c.withdrawnAt ? <span className="text-red-700">withdrawn {ago(c.withdrawnAt)}</span> : `given ${ago(c.grantedAt)}`}</li>)}
            </ul>
          </Field>
        </section>

        {granted && !r.child.track && mode === "view" && (
          <section className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/60 p-3">
            <h3 className="text-[13px] font-semibold text-amber-900">No care path set for this child</h3>
            <p className="text-xs text-amber-900">This access was approved before a care path was required. Nothing is assigned automatically: choose one yourself. It is recorded in the audit history with your reason, and the parent cannot set or change it.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select aria-label="Care path" className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" value={fixTrack} onChange={(e) => setFixTrack(e.target.value as FamilyTrack | "")}>
                <option value="" disabled>Choose a care path</option>
                {TRACKS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <Input aria-label="Reason" placeholder="Reason (audit history)" maxLength={500} value={fixReason} onChange={(e) => setFixReason(e.target.value)} />
              <Button size="sm" variant="secondary" loading={busy} disabled={!fixTrack || fixReason.trim().length < 3} onClick={() => void applyTrack()}>Set care path</Button>
            </div>
          </section>
        )}

        {(reviewing || granted) && mode === "view" && (
          <section className="space-y-2">
            <h3 className="text-[13px] font-semibold text-slate-900">What the family may use</h3>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {FAMILY_PERMISSION_KEYS.map((key) => {
                const disabled = (key === "childSelfReport" && tooYoung) || (key === "viewChildSelfReport" && !permissions.childSelfReport);
                return (
                  <li key={key} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <label htmlFor={`perm-${key}`} className={cn("text-[13px]", disabled && "opacity-50")}>
                      <span className="font-medium text-slate-900">{PERMISSION_LABEL[key].label}</span>
                      <span className="block text-xs text-slate-500">{key === "childSelfReport" && tooYoung ? "Not available under 8." : PERMISSION_LABEL[key].hint}</span>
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
              Care path (required to approve, not a diagnosis)
              <select required className="mt-1 block w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" value={track} onChange={(e) => setTrack(e.target.value as FamilyTrack | "")}>
                <option value="" disabled>Choose a care path</option>
                {TRACKS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label className="block text-[13px] font-medium text-slate-800">
              Note to the parent (optional)
              <Textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className="mt-1" />
            </label>
            <Confirm id="verified" checked={verified} onChange={setVerified}>I verified the parent–child relationship by our practice procedure.</Confirm>
            {r.requiresChildInformed && <Confirm id="informed" checked={informed} onChange={setInformed}>The young person (13 or older) was told about this family access.</Confirm>}
          </section>
        )}

        {mode !== "view" && (
          <section className="space-y-1.5">
            <label htmlFor="family-reason" className="text-[13px] font-medium text-slate-800">
              {mode === "reject" ? "Why the request is not approved (the parent sees it)" : mode === "suspend" ? "Why access is paused (the parent sees it)" : "Why access ends (final)"}
            </label>
            <Textarea id="family-reason" rows={3} autoFocus maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </section>
        )}

        {r.status === "ACTIVE" && r.permissions.childSelfReport && mode === "view" && (
          <section className="space-y-2 rounded-xl border border-slate-200 p-3">
            <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900"><KeyRound size={14} aria-hidden /> Child&apos;s own sign-in</h3>
            {credentials ? (
              <p className="text-[13px]">Hand this over in person. It is shown once and expires in {credentials.expiresInHours} h; the child must change it at first sign-in.<br />
                <span className="font-mono">{credentials.email}</span> · <span className="font-mono">{credentials.temporaryPassword}</span></p>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input type="email" placeholder="Email the child will sign in with" value={childEmail} onChange={(e) => setChildEmail(e.target.value)} />
                <Button size="sm" variant="secondary" disabled={!childEmail.includes("@") || busy} onClick={() => void issueSignIn()}>Create sign-in</Button>
              </div>
            )}
          </section>
        )}

        {(r.status === "ACTIVE" || r.status === "SUSPENDED") && mode === "view" && (
          <section className="space-y-2">
            {!observations ? (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void showObservations()}><Eye size={14} aria-hidden /> Parent-reported observations</Button>
            ) : <ObservationList data={observations} />}
          </section>
        )}

        <DialogFooter className="flex-wrap gap-2">
          {mode !== "view" ? (
            <>
              <Button variant="ghost" disabled={busy} onClick={() => { setMode("view"); setReason(""); }}>Back</Button>
              <Button loading={busy} disabled={reason.trim().length < 3} onClick={() => void decide()}>
                {mode === "reject" ? "Reject request" : mode === "suspend" ? "Suspend access" : "Revoke access"}
              </Button>
            </>
          ) : (
            <>
              {r.status !== "REVOKED" && r.status !== "REJECTED" && <Button variant="ghost" disabled={busy} onClick={() => setMode("revoke")}><Ban size={14} aria-hidden /> Revoke</Button>}
              {reviewing && <Button variant="secondary" disabled={busy} onClick={() => setMode("reject")}><X size={14} aria-hidden /> Reject</Button>}
              {(r.status === "APPROVED" || r.status === "ACTIVE") && <Button variant="secondary" disabled={busy} onClick={() => setMode("suspend")}><Pause size={14} aria-hidden /> Suspend</Button>}
              {r.status === "SUSPENDED" && <Button variant="secondary" loading={busy} onClick={() => void run("Family access reinstated.", async () => unwrap(await reinstateFamily(r.id, r.version)))}><Play size={14} aria-hidden /> Reinstate</Button>}
              {granted && <Button loading={busy} disabled={!changed} onClick={() => void run("Permissions updated. They apply to the family's next request.", async () => unwrap(await updateFamilyPermissions(r.id, r.version, permissions)))}>Save permissions</Button>}
              {reviewing && <Button loading={busy} disabled={!verified || !track || (r.requiresChildInformed && !informed)} onClick={() => void approve()}><Check size={14} aria-hidden /> Approve</Button>}
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
  const v = (n: number | null) => (n === null ? "unknown" : n);
  return (
    <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3 text-[13px]">
      <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">Parent-reported observation · not the child&apos;s own answers</p>
      {data.checkins.length === 0 && data.journal.length === 0 && <p className="text-slate-500">Nothing recorded in the last 120 days.</p>}
      {data.checkins.length > 0 && (
        <ul className="space-y-1">
          {data.checkins.slice(-14).reverse().map((c) => (
            <li key={c.id}>
              <span className="font-medium">{c.date.slice(0, 10)}</span> · mood {v(c.mood)} · energy {v(c.energy)} · focus {v(c.focus)} · sleep {v(c.sleepHours)}h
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
