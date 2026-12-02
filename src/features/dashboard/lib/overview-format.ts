import type { TKey } from "@/i18n/messages";
import type { Vars } from "@/i18n/translate";
import type { CrisisItem, Suppressible } from "@/lib/api/analytics-types";

export type Translate = (key: TKey, vars?: Vars) => string;

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;

/** Minutes as "18 min", or "2 h 05" from one hour on. "—" when there is no sample. */
export function formatMinutes(minutes: number | null, t: Translate): string {
  if (minutes === null || !Number.isFinite(minutes)) return "—";
  const total = Math.max(0, Math.round(minutes));
  if (total < 60) return t("overview.units.minutes", { count: total });
  return t("overview.units.hoursMinutes", { hours: Math.floor(total / 60), minutes: String(total % 60).padStart(2, "0") });
}

export type SlaState = { kind: "due" | "overdue" | "elapsed"; minutes: number };

/** Countdown to the SLA deadline; without a deadline, the time elapsed since the alert was triggered. */
export function slaState(crisis: Pick<CrisisItem, "slaDeadline" | "triggeredAt">, nowMs: number): SlaState {
  if (crisis.slaDeadline === null) {
    return { kind: "elapsed", minutes: Math.max(0, Math.floor((nowMs - Date.parse(crisis.triggeredAt)) / MS_PER_MINUTE)) };
  }
  const remaining = Date.parse(crisis.slaDeadline) - nowMs;
  if (remaining >= 0) return { kind: "due", minutes: Math.ceil(remaining / MS_PER_MINUTE) };
  return { kind: "overdue", minutes: Math.max(1, Math.ceil(-remaining / MS_PER_MINUTE)) };
}

export function slaText(state: SlaState, t: Translate): string {
  const time = formatMinutes(state.minutes, t);
  if (state.kind === "due") return t("overview.crisis.due", { time });
  if (state.kind === "overdue") return t("overview.crisis.overdue", { time });
  return t("overview.crisis.elapsed", { time });
}

/** Small-cell rule: a suppressed count is shown as the label, never as a number. */
export function formatCount(value: Suppressible, suppressedLabel: string): string {
  if (value.suppressed) return suppressedLabel;
  return value.value === null ? "—" : String(value.value);
}

/** 0–1 rate as a percentage in the viewer's locale; "—" when there is no basis. */
export function formatPercent(rate: number | null, bcp47: string): string {
  if (rate === null) return "—";
  return new Intl.NumberFormat(bcp47, { style: "percent", maximumFractionDigits: 0 }).format(rate);
}

/** Relative change in percent between two rates; null when there is no basis to compare. */
export function relativeChange(rate: number | null, previous: number | null): number | null {
  if (rate === null || previous === null || previous === 0) return null;
  return ((rate - previous) / previous) * 100;
}

export type DayPart = "morning" | "afternoon" | "evening";

export function dayPart(hour: number): DayPart {
  if (hour < 5) return "evening"; // late night reads as evening, not "Good morning" at 2am
  if (hour < 12) return "morning";
  return hour < 18 ? "afternoon" : "evening";
}

/** Hour of the day in a given IANA zone (the clinic's, so "today" and the greeting agree). */
export function hourInZone(date: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-US", { hour: "numeric", hour12: false, timeZone }).formatToParts(date).find((part) => part.type === "hour");
  return Number(hour?.value ?? 0) % 24;
}

/** Trend day ("YYYY-MM-DD") as a short axis label, without shifting the calendar day by timezone. */
export function trendLabel(isoDay: string, bcp47: string): string {
  return new Intl.DateTimeFormat(bcp47, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${isoDay}T00:00:00Z`));
}

/** Whole days between an ISO timestamp and a reference instant; null when never recorded. */
export function daysSince(iso: string | null, referenceIso: string): number | null {
  if (iso === null) return null;
  return Math.max(0, Math.floor((Date.parse(referenceIso) - Date.parse(iso)) / MS_PER_DAY));
}
