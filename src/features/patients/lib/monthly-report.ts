import { ActionError } from "@/lib/api/action-result";

export type MonthCursor = { year: number; month: number };
export type MonthlyReportFailure = "notShared" | "notFound" | "failed";

export const monthOf = (date: Date): MonthCursor => ({ year: date.getFullYear(), month: date.getMonth() + 1 });

/** Moves the cursor by whole months, across year boundaries. */
export function shiftMonth({ year, month }: MonthCursor, by: number): MonthCursor {
  const index = year * 12 + (month - 1) + by;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** Months compare by year, then by month. */
export function isAfterMonth(a: MonthCursor, b: MonthCursor): boolean {
  return a.year !== b.year ? a.year > b.year : a.month > b.month;
}

export const isValidMonth = ({ year, month }: MonthCursor): boolean => Number.isInteger(year) && Number.isInteger(month) && month >= 1 && month <= 12;

/** Data not shared (403 PATIENT_DATA_NOT_SHARED or PATIENT_DATA_SHARING_DENIED) and an unknown patient (404) have their own message; the rest is generic. */
export function monthlyFailure(error: unknown): MonthlyReportFailure {
  if (error instanceof ActionError) {
    if (error.status === 403 && (error.code === "PATIENT_DATA_NOT_SHARED" || error.code === "PATIENT_DATA_SHARING_DENIED")) return "notShared";
    if (error.status === 404) return "notFound";
  }
  return "failed";
}
