import type { CaseloadItem } from "@/lib/api/psychologist";
import { RISK_META } from "@/features/risks/lib/risk";
import { cn } from "@/lib/utils";

export function PatientAvatar({ name, size = "sm" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const initials = name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const hue = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 5;
  const palette = ["bg-teal-50 text-teal-800 ring-teal-200", "bg-indigo-50 text-indigo-800 ring-indigo-200", "bg-sky-50 text-sky-800 ring-sky-200", "bg-violet-50 text-violet-800 ring-violet-200", "bg-slate-100 text-slate-700 ring-slate-200"];
  return (
    <span aria-hidden className={cn("flex shrink-0 items-center justify-center rounded-full font-semibold ring-1", { sm: "h-8 w-8 text-[11px]", md: "h-11 w-11 text-sm", lg: "h-16 w-16 text-xl shadow-sm" }[size], palette[hue])}>
      {initials}
    </span>
  );
}

export function DriftCell({ score, level }: { score: number | null; level: CaseloadItem["riskLevel"] }) {
  if (score === null || level === null) return <span className="text-xs text-slate-400">—</span>;
  return (
    <span className="flex items-center gap-2">
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, score * 100)}%`, background: RISK_META[level].color }} />
      </span>
      <span className="tabular text-xs font-medium text-slate-700">{score.toFixed(2)}</span>
    </span>
  );
}
