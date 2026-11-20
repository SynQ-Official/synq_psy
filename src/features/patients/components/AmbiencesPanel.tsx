"use client";

import { useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Panel } from "@/components/layout/Kpi";
import { Switch } from "@/components/ui/switch";
import { setAmbienceActivationAction } from "@/features/clinical/actions";
import type { AmbienceStatus, AmbienceSummary } from "@/lib/api/psychologist";
import { errorMessage, unwrapped } from "@/lib/api/action-result";

/** "12 min", "1 h 05", or a dash when there was no session. */
function lengthOf(seconds: number | null) {
  if (seconds === null) return "-";
  const minutes = Math.max(1, Math.round(seconds / 60));
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Comfort sounds on a patient's record: the clinician's switch for every track (on by default for ADHD and bipolar, off by
 * default for psychosis, where the patient sees nothing until it is on) and the last 30 days. Health data for the patient's own clinician only; every change and every
 * view is recorded in the audit log by the API.
 */
export function AmbiencesPanel({ patientId, status: initial, summary, canEdit }: { patientId: string; status: AmbienceStatus | null; summary: AmbienceSummary | null; canEdit: boolean }) {
  const [status, setStatus] = useState(initial);
  const [saving, setSaving] = useState(false);

  const change = async (active: boolean) => {
    setSaving(true);
    try {
      const result = await unwrapped(setAmbienceActivationAction)(patientId, active);
      setStatus(result.data);
      toast.success(active ? "Comfort sounds switched on for this patient" : "Comfort sounds switched off for this patient");
    } catch (error) {
      toast.error(errorMessage(error, "Could not change this setting"));
    } finally {
      setSaving(false);
    }
  };

  // The question the patient was asked depends on the track: concentration for ADHD, how they feel for the others.
  const words = status?.track === "ADHD" ? ["Concentration better", "Concentration the same", "Concentration worse"] : ["Calmer", "The same", "Worse"];

  return (
    <div className="space-y-5">
      <Panel title="Comfort sounds" description="Background sounds the patient can play on their own.">
        {!status ? (
          <p className="text-sm text-slate-500">Not available right now.</p>
        ) : !status.available ? (
          <p className="text-sm text-slate-700">This patient&apos;s track has no comfort sounds.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="ambience-activation" className="text-sm font-medium text-slate-900">Allow comfort sounds for this patient</label>
              <Switch id="ambience-activation" checked={status.active} disabled={saving || !canEdit} onCheckedChange={(checked) => void change(checked)} />
            </div>
            <p className="text-[13px] leading-5 text-slate-600">
              {status.defaultActive
                ? "On by default for this track. Switch off to hide them from this patient: they will not see them at all."
                : "On this track the patient sees nothing until you switch it on. They can always switch it off themselves."}
              {status.updatedAt && ` Last changed ${format(new Date(status.updatedAt), "MMM d, yyyy")}.`}
            </p>
            {!canEdit && <p className="text-[13px] text-slate-500">Your clinical role cannot change this setting.</p>}
          </div>
        )}
      </Panel>

      <Panel title={`Last ${summary?.shared ? summary.days : 30} days`} description="Sessions the patient listened to, and what they answered when asked (optional, after 5 minutes or more).">
        {!summary ? (
          <p className="text-sm text-slate-500">Not available right now.</p>
        ) : !summary.shared ? (
          <p className="text-sm text-slate-700">Not shared by the patient. They can choose to share their comfort-sound sessions and answers in their privacy settings; the switch above works either way.</p>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-[12px] text-slate-500">Sessions</dt>
              <dd className="text-lg font-semibold text-slate-900">{summary.sessions}</dd>
            </div>
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5">
              <dt className="text-[12px] text-slate-500">Average length</dt>
              <dd className="text-lg font-semibold text-slate-900">{lengthOf(summary.averageDurationSec)}</dd>
            </div>
            {([summary.answers.better, summary.answers.same, summary.answers.worse] as const).map((count, index) => (
              <div key={words[index]} className="rounded-xl border border-slate-200/80 bg-slate-50/60 px-3 py-2.5">
                <dt className="text-[12px] text-slate-500">{words[index]}</dt>
                <dd className="text-lg font-semibold text-slate-900">{count}</dd>
              </div>
            ))}
          </dl>
        )}
      </Panel>

      <p className="text-xs text-slate-500">Each change on this page, and each time you open it, is recorded in the audit log.</p>
    </div>
  );
}
