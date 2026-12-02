import { ActionError } from "@/lib/api/action-result";
import type { AvailabilityPeriod, AvailabilityPeriodInput, AvailabilityPeriodKind, AvailabilityRule } from "@/lib/api/psychologist-types";

/** The absences a clinician can declare. While one is active, SOS and alerts are routed to a colleague or cover instead. */
export const ABSENCE_KINDS = [
  { value: "LEAVE", label: "Leave", hint: "Holiday or planned time off." },
  { value: "TRAVEL", label: "Travel", hint: "Away from work, e.g. a conference." },
  { value: "UNAVAILABLE", label: "Unavailable", hint: "Any other time you cannot respond." },
] as const satisfies ReadonlyArray<{ value: AvailabilityPeriodKind; label: string; hint: string }>;

export type AbsenceKind = (typeof ABSENCE_KINDS)[number]["value"];

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

/** ISO weekday (1 = Monday … 7 = Sunday) to its name. */
export const weekdayName = (weekday: number) => WEEKDAYS[weekday - 1] ?? String(weekday);

export const kindLabel = (kind: AvailabilityPeriodKind) => ABSENCE_KINDS.find((item) => item.value === kind)?.label ?? "Extra slot";

export const isAbsence = (period: Pick<AvailabilityPeriod, "kind">) => period.kind !== "AVAILABLE";

export type PeriodForm = { kind: AbsenceKind; startsAt: string; endsAt: string; note: string };

/**
 * The API payload for an absence typed in `datetime-local` fields (local time of the browser, whose zone is sent along).
 * Refuses what the API would refuse, so the clinician sees why before sending: a missing date, an end that is not after the
 * start, or an absence already over.
 */
export function buildPeriodInput(
  form: PeriodForm,
  timezone: string,
  now: number = Date.now(),
): { ok: true; input: AvailabilityPeriodInput } | { ok: false; error: string } {
  if (!form.startsAt || !form.endsAt) return { ok: false, error: "Choose when the absence starts and ends." };
  const start = new Date(form.startsAt);
  const end = new Date(form.endsAt);
  if (Number.isNaN(+start) || Number.isNaN(+end)) return { ok: false, error: "Choose a valid start and end." };
  if (+end <= +start) return { ok: false, error: "The end must be after the start." };
  if (+end <= now) return { ok: false, error: "This period is already over." };
  const note = form.note.trim();
  return { ok: true, input: { kind: form.kind, startsAt: start.toISOString(), endsAt: end.toISOString(), timezone, ...(note ? { note } : {}) } };
}

/** The API refuses an absence over booked sessions until the clinician confirms (409 `AFFECTS_SESSIONS`). */
export const affectsSessions = (error: unknown): error is ActionError => error instanceof ActionError && error.status === 409 && error.code === "AFFECTS_SESSIONS";

/** Weekly windows grouped by weekday, earliest first; days without a window are left out. */
export function rulesByWeekday(rules: AvailabilityRule[]): Array<{ weekday: number; rules: AvailabilityRule[] }> {
  const days = new Map<number, AvailabilityRule[]>();
  for (const rule of rules) days.set(rule.weekday, [...(days.get(rule.weekday) ?? []), rule]);
  return [...days.entries()]
    .sort(([a], [b]) => a - b)
    .map(([weekday, list]) => ({ weekday, rules: list.sort((a, b) => a.startTime.localeCompare(b.startTime)) }));
}

/** The zone of this browser: what the clinician means by "9:00". */
export const browserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
