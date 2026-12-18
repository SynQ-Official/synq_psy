"use client";

import { useMemo, useState, useTransition, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { differenceInYears, formatDistanceToNowStrict } from "date-fns";
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpDown,
  ArrowUpRight,
  CalendarPlus,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  LayoutList,
  Mail,
  MoreHorizontal,
  Search,
  ShieldAlert,
  UserPlus,
  X,
} from "lucide-react";
import type { CaseloadItem, CaseloadQuery, PaginatedResponse, PatientListItem, PatientListQueryDto, PatientStatus } from "@/lib/api/psychologist";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { KpiCell, KpiGrid, Segmented } from "@/components/layout/Kpi";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { DriftCell, PatientAvatar } from "@/features/dashboard/components/overview/PatientAvatar";
import { RiskBadge, TrafficLightBadge } from "@/features/risks/components/RiskBadge";
import { TRAFFIC_META } from "@/features/risks/lib/risk";
import { useNow } from "@/hooks/use-now";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META } from "@/i18n/config";
import { DATE_LOCALES } from "@/i18n/format";
import type { TKey } from "@/i18n/messages";
import { cn } from "@/lib/utils";

export type PatientsView = "directory" | "triage";

interface PatientsWorkspaceProps {
  view: PatientsView;
  canAddPatient: boolean;
  canSeeAssessments: boolean;
  summary: PaginatedResponse<CaseloadItem>;
  directory: PaginatedResponse<PatientListItem> | null;
  triage: PaginatedResponse<CaseloadItem> | null;
  directoryQuery: PatientListQueryDto;
  triageQuery: CaseloadQuery;
}

const STATUS_META: Record<PatientStatus, { labelKey: TKey; variant: "success" | "default" | "warning" | "danger" }> = {
  ACTIVE: { labelKey: "shell.patientStatus.ACTIVE", variant: "success" },
  INACTIVE: { labelKey: "shell.patientStatus.INACTIVE", variant: "default" },
  SUSPENDED: { labelKey: "shell.patientStatus.SUSPENDED", variant: "warning" },
  BLOCKED: { labelKey: "shell.patientStatus.BLOCKED", variant: "danger" },
};

const TRAFFIC_KEYS: Record<NonNullable<CaseloadItem["trafficLight"]>, TKey> = {
  RED: "common.traffic.RED",
  AMBER: "common.traffic.AMBER",
  GREEN: "common.traffic.GREEN",
};

const fullName = (item: { firstName: string; lastName: string | null }) => `${item.firstName}${item.lastName ? ` ${item.lastName}` : ""}`;
const worsened = (item: CaseloadItem) => item.trafficLight !== null && item.previousTrafficLight !== null && TRAFFIC_META[item.trafficLight].rank < TRAFFIC_META[item.previousTrafficLight].rank;
const improved = (item: CaseloadItem) => item.trafficLight !== null && item.previousTrafficLight !== null && TRAFFIC_META[item.trafficLight].rank > TRAFFIC_META[item.previousTrafficLight].rank;
const stamp = (date: Date, bcp47: string) =>
  new Intl.DateTimeFormat(bcp47, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(date);

export function PatientsWorkspace({ view, canAddPatient, canSeeAssessments, summary, directory, triage, directoryQuery, triageQuery }: PatientsWorkspaceProps) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(searchParams.get("search") ?? "");

  const navigate = (updates: Record<string, string | null>, resetPage = true) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => (value === null || value === "" ? params.delete(key) : params.set(key, value)));
    if (resetPage && !("page" in updates)) params.delete("page");
    startTransition(() => router.push(`${pathname}?${params.toString()}`, { scroll: false }));
  };

  const switchView = (next: PatientsView) => {
    const params = new URLSearchParams();
    if (next === "triage") params.set("view", "triage");
    const search = searchParams.get("search");
    if (search) params.set("search", search);
    startTransition(() => router.push(`${pathname}?${params.toString()}`, { scroll: false }));
  };

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    navigate({ search: query.trim() || null });
  };

  const kpi = useMemo(() => {
    const items = summary.data;
    const count = (light: CaseloadItem["trafficLight"]) => items.filter((item) => item.trafficLight === light).length;
    return {
      total: summary.meta.total,
      red: count("RED"),
      amber: count("AMBER"),
      green: count("GREEN"),
      worsened: items.filter(worsened).length,
      alerts: items.reduce((sum, item) => sum + item.openAlertCount, 0),
    };
  }, [summary]);

  const meta = view === "directory" ? directory?.meta : triage?.meta;
  const filtered = Boolean(searchParams.get("search") || searchParams.get("status") || searchParams.get("trafficLight"));
  const nf = new Intl.NumberFormat(LOCALE_META[locale].bcp47);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-teal-700">{t("patients.workspace.eyebrow")}</p>
          <h1 className="mt-1 text-[1.625rem] font-semibold leading-tight tracking-tight text-slate-900">{t("patients.workspace.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("patients.workspace.subtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/dashboard/sessions">
              <CalendarPlus size={14} aria-hidden /> {t("patients.workspace.schedule")}
            </Link>
          </Button>
          {canAddPatient && (
            <Button size="sm" variant="outline" asChild>
              <Link href="/dashboard/patients/invitations">
                <Mail size={14} aria-hidden /> {t("patients.workspace.invitations")}
              </Link>
            </Button>
          )}
          {canAddPatient && (
            <Button size="sm" asChild>
              <Link href="/dashboard/patients/new">
                <UserPlus size={14} aria-hidden /> {t("patients.workspace.addPatient")}
              </Link>
            </Button>
          )}
        </div>
      </div>

      <KpiGrid>
        <KpiCell label={t("patients.workspace.kpi.inCaseload")} value={kpi.total} hint={t("patients.workspace.kpi.alertsAcross", { count: kpi.alerts })} />
        <KpiCell label={t("patients.workspace.kpi.priority")} value={kpi.red} tone={kpi.red > 0 ? "danger" : undefined} hint={t("patients.workspace.kpi.redLight")} href="/dashboard/patients?view=triage&trafficLight=RED" />
        <KpiCell label={t("patients.workspace.kpi.watch")} value={kpi.amber} tone={kpi.amber > 0 ? "warning" : undefined} hint={t("patients.workspace.kpi.amberLight")} href="/dashboard/patients?view=triage&trafficLight=AMBER" />
        <KpiCell label={t("patients.workspace.kpi.worsened")} value={kpi.worsened} hint={t("patients.workspace.kpi.stable", { count: kpi.green })} href="/dashboard/patients?view=triage&sort=risk" />
      </KpiGrid>

      <section className="rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        {/* View tabs */}
        <div className="flex items-center gap-1 border-b border-slate-100 px-3 pt-2" role="tablist" aria-label={t("patients.workspace.views.label")}>
          <ViewTab active={view === "directory"} onClick={() => switchView("directory")} icon={<LayoutList size={15} aria-hidden />} label={t("patients.workspace.views.directory")} />
          <ViewTab
            active={view === "triage"}
            onClick={() => switchView("triage")}
            icon={<ShieldAlert size={15} aria-hidden />}
            label={t("patients.workspace.views.triage")}
            badge={kpi.red > 0 ? <span className="tabular rounded-md bg-red-500 px-1.5 text-[11px] font-semibold leading-5 text-white">{kpi.red}</span> : undefined}
          />
        </div>

        {/* Toolbar */}
        <div className="flex flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
          <form onSubmit={onSearch} role="search" className="relative w-full lg:max-w-xs">
            <Search size={15} aria-hidden className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("patients.workspace.search.placeholder")}
              aria-label={t("patients.workspace.search.label")}
              className="input-ui h-9 rounded-lg ps-9 pe-8 text-[13px]"
            />
            {query && (
              <button type="button" aria-label={t("patients.workspace.search.clear")} onClick={() => { setQuery(""); navigate({ search: null }); }} className="absolute end-2 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700">
                <X size={13} aria-hidden />
              </button>
            )}
          </form>

          <div className="flex flex-wrap items-center gap-2">
            {view === "directory" ? (
              <Segmented
                label={t("patients.workspace.filters.status")}
                value={(directoryQuery.status ?? "ALL") as PatientStatus | "ALL"}
                onChange={(value) => navigate({ status: value === "ALL" ? null : value })}
                options={[
                  { value: "ALL", label: t("patients.workspace.filters.all") },
                  { value: "ACTIVE", label: t(STATUS_META.ACTIVE.labelKey) },
                  { value: "INACTIVE", label: t(STATUS_META.INACTIVE.labelKey) },
                  { value: "SUSPENDED", label: t(STATUS_META.SUSPENDED.labelKey) },
                ]}
              />
            ) : (
              <>
                <Segmented
                  label={t("patients.workspace.filters.trafficLight")}
                  value={triageQuery.trafficLight ?? "ALL"}
                  onChange={(value) => navigate({ trafficLight: value === "ALL" ? null : value })}
                  options={[
                    { value: "ALL", label: t("patients.workspace.filters.all") },
                    { value: "RED", label: t(TRAFFIC_KEYS.RED), count: kpi.red },
                    { value: "AMBER", label: t(TRAFFIC_KEYS.AMBER), count: kpi.amber },
                    { value: "GREEN", label: t(TRAFFIC_KEYS.GREEN), count: kpi.green },
                  ]}
                />
                <Segmented
                  label={t("patients.workspace.filters.sortTriage")}
                  value={triageQuery.sort ?? "risk"}
                  onChange={(value) => navigate({ sort: value === "risk" ? null : value })}
                  options={[
                    { value: "risk", label: t("patients.workspace.filters.byRisk") },
                    { value: "drift", label: t("patients.workspace.filters.byDrift") },
                  ]}
                />
              </>
            )}
          </div>
        </div>

        {/* Table */}
        <div className={cn("overflow-x-auto border-t border-slate-100 transition-opacity", pending && "pointer-events-none opacity-60")} aria-busy={pending}>
          {view === "directory" && directory ? (
            <DirectoryTable canSeeAssessments={canSeeAssessments} rows={directory.data} query={directoryQuery} onSort={(sortBy, sortOrder) => navigate({ sortBy, sortOrder })} />
          ) : triage ? (
            <TriageTable rows={triage.data} />
          ) : null}

          {meta && meta.total === 0 && (
            <div className="p-6">
              <ChartEmpty
                title={filtered ? t("patients.workspace.empty.noMatch") : t("patients.workspace.empty.none")}
                hint={filtered ? t("patients.workspace.empty.hintFiltered") : t("patients.workspace.empty.hintNone")}
                action={filtered ? <Button size="sm" variant="secondary" onClick={() => { setQuery(""); switchView(view); }}>{t("patients.workspace.empty.clear")}</Button> : undefined}
              />
            </div>
          )}
        </div>

        {/* Pagination */}
        {meta && meta.total > 0 && (
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span className="tabular">
              {t("patients.workspace.pagination.showing", {
                from: nf.format((meta.page - 1) * meta.limit + 1),
                to: nf.format(Math.min(meta.page * meta.limit, meta.total)),
                total: nf.format(meta.total),
              })}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="secondary" size="icon-sm" aria-label={t("patients.workspace.pagination.previous")} disabled={meta.page <= 1 || pending} onClick={() => navigate({ page: String(meta.page - 1) }, false)}>
                <ChevronLeft size={15} aria-hidden />
              </Button>
              <span className="tabular px-2">
                {meta.page} / {nf.format(Math.max(meta.totalPages, 1))}
              </span>
              <Button variant="secondary" size="icon-sm" aria-label={t("patients.workspace.pagination.next")} disabled={meta.page >= meta.totalPages || pending} onClick={() => navigate({ page: String(meta.page + 1) }, false)}>
                <ChevronRight size={15} aria-hidden />
              </Button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function ViewTab({ active, onClick, icon, label, badge }: { active: boolean; onClick: () => void; icon: ReactNode; label: string; badge?: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "relative -mb-px inline-flex cursor-pointer items-center gap-2 border-b-2 px-3 pb-2.5 pt-2 text-[13px] font-medium transition-colors",
        active ? "border-slate-900 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900",
      )}
    >
      {icon}
      {label}
      {badge}
    </button>
  );
}

const TH = "px-3 py-2.5 text-start text-xs font-medium text-slate-500";

function SortHeader({
  label,
  field,
  query,
  onSort,
  className,
}: {
  label: string;
  field: NonNullable<PatientListQueryDto["sortBy"]>;
  query: PatientListQueryDto;
  onSort: (sortBy: string, sortOrder: string) => void;
  className?: string;
}) {
  const active = query.sortBy === field;
  const Icon = !active ? ArrowUpDown : query.sortOrder === "asc" ? ChevronUp : ChevronDown;
  return (
    <th scope="col" aria-sort={active ? (query.sortOrder === "asc" ? "ascending" : "descending") : "none"} className={cn(TH, className)}>
      <button
        type="button"
        onClick={() => onSort(field, active && query.sortOrder === "desc" ? "asc" : "desc")}
        className={cn("inline-flex cursor-pointer items-center gap-1 rounded transition-colors hover:text-slate-900", active && "text-slate-900")}
      >
        {label}
        <Icon size={12} aria-hidden className={active ? "" : "text-slate-300"} />
      </button>
    </th>
  );
}

function DirectoryTable({ rows, query, onSort, canSeeAssessments }: { canSeeAssessments: boolean; rows: PatientListItem[]; query: PatientListQueryDto; onSort: (sortBy: string, sortOrder: string) => void }) {
  const { t } = useI18n();
  const router = useRouter();
  const now = useNow();
  if (rows.length === 0) return null;
  return (
    <table className="w-full min-w-[760px] text-sm">
      <thead className="bg-slate-50/60">
        <tr className="border-b border-slate-100">
          <SortHeader label={t("patients.table.patient")} field="nickname" query={query} onSort={onSort} className="ps-5" />
          <th scope="col" className={TH}>{t("patients.table.status")}</th>
          <th scope="col" className={TH}>{t("patients.table.triage")}</th>
          <th scope="col" className={TH}>{t("patients.table.age")}</th>
          <th scope="col" className={cn(TH, "hidden lg:table-cell")}>{t("patients.table.lastCheckin")}</th>
          <SortHeader label={t("patients.table.lastActivity")} field="lastActivityAt" query={query} onSort={onSort} />
          <SortHeader label={t("patients.table.lastAssessment")} field="lastAssessmentAt" query={query} onSort={onSort} />
          <th scope="col" className={cn(TH, "hidden xl:table-cell")}>{t("patients.table.sharedWithYou")}</th>
          <th scope="col" className="w-12 pe-4"><span className="sr-only">{t("patients.table.actions")}</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((patient) => (
          <tr key={patient.id} className="group transition-colors hover:bg-slate-50/70">
            <td className="py-3 ps-5 pe-3">
              <Link href={`/dashboard/patients/${patient.id}`} className="flex items-center gap-3">
                <PatientAvatar name={fullName(patient)} />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-slate-900 group-hover:text-teal-700">{fullName(patient)}</span>
                  <span className="block text-xs text-slate-500">{patient.patientCode}</span>
                </span>
              </Link>
            </td>
            <td className="px-3 py-3">
              <Badge variant={STATUS_META[patient.status].variant} dot>{t(STATUS_META[patient.status].labelKey)}</Badge>
            </td>
            <td className="px-3 py-3">
              <span className="flex items-center gap-2">
                {patient.trafficLight ? <TrafficLightBadge light={patient.trafficLight} /> : <span className="text-xs text-slate-400" title={t("patients.table.notSharedHint")}>{t("patients.table.notShared")}</span>}
                {(patient.openAlerts ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700" title={t("patients.table.openAlerts", { count: patient.openAlerts ?? 0 })}>
                    <AlertTriangle size={11} aria-hidden /> {patient.openAlerts}
                  </span>
                )}
              </span>
            </td>
            <td className="tabular px-3 py-3 text-slate-600">{patient.dateOfBirth ? differenceInYears(now, new Date(patient.dateOfBirth)) : "—"}</td>
            <td className="hidden px-3 py-3 lg:table-cell">{patient.sharing?.mood ? <RelativeDate value={patient.lastCheckinAt ?? null} /> : <span className="text-xs text-slate-400">—</span>}</td>
            <td className="px-3 py-3"><RelativeDate value={patient.lastActivityAt} /></td>
            <td className="px-3 py-3"><RelativeDate value={patient.lastAssessmentAt} /></td>
            <td className="hidden px-3 py-3 xl:table-cell">
              {patient.sharing ? (
                <span className="flex flex-wrap gap-1">
                  {([["mood", patient.sharing.mood, t("patients.table.sharing.mood")], ["sleep", patient.sharing.sleep, t("patients.table.sharing.sleep")], ["diagnostics", patient.sharing.diagnostics, t("patients.table.sharing.diagnostics")], ["medication", patient.sharing.medication, t("patients.table.sharing.medication")], ["journal", patient.sharing.journal !== "NONE", patient.sharing.journal === "FULL" ? t("patients.table.sharing.journal") : t("patients.table.sharing.journalExcerpts")]] as const)
                    .filter(([, on]) => on)
                    .map(([key, , label]) => (
                      <span key={key} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{label}</span>
                    ))}
                </span>
              ) : (
                <span className="text-xs text-slate-400">—</span>
              )}
            </td>
            <td className="py-3 pe-4 text-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label={t("patients.table.actionsFor", { name: fullName(patient) })} className="opacity-60 group-hover:opacity-100">
                    <MoreHorizontal size={15} aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem className="cursor-pointer" onSelect={() => router.push(`/dashboard/patients/${patient.id}`)}><ArrowUpRight size={14} aria-hidden /> {t("patients.table.rowAction.record")}</DropdownMenuItem>
                  <DropdownMenuItem className="cursor-pointer" onSelect={() => router.push(`/dashboard/patients/${patient.id}?tab=life-chart`)}><Activity size={14} aria-hidden /> {t("patients.table.rowAction.lifeChart")}</DropdownMenuItem>
                  {canSeeAssessments && <DropdownMenuItem className="cursor-pointer" onSelect={() => router.push(`/dashboard/patients/${patient.id}?tab=assessments`)}><ClipboardCheck size={14} aria-hidden /> {t("patients.table.rowAction.assessments")}</DropdownMenuItem>}
                </DropdownMenuContent>
              </DropdownMenu>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function TriageTable({ rows }: { rows: CaseloadItem[] }) {
  const { t, locale } = useI18n();
  const bcp47 = LOCALE_META[locale].bcp47;
  if (rows.length === 0) return null;
  return (
    <table className="w-full min-w-[960px] text-sm">
      <thead className="bg-slate-50/60">
        <tr className="border-b border-slate-100">
          <th scope="col" className={cn(TH, "ps-5")}>{t("patients.table.patient")}</th>
          <th scope="col" className={TH}>{t("patients.table.trafficLight")}</th>
          <th scope="col" className={TH}>{t("patients.table.risk")}</th>
          <th scope="col" className={TH}>{t("patients.table.drift")}</th>
          <th scope="col" className={TH}>{t("patients.table.latestAlert")}</th>
          <th scope="col" className={cn(TH, "text-end")}>{t("patients.table.open")}</th>
          <th scope="col" className={cn(TH, "pe-5 text-end")}>{t("patients.table.lastActivity")}</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((item) => {
          const latest = [...item.alerts].sort((a, b) => b.triggeredAt.localeCompare(a.triggeredAt))[0];
          return (
            <tr key={item.id} className={cn("group transition-colors hover:bg-slate-50/70", item.trafficLight === "RED" && "bg-red-50/30")}>
              <td className="relative py-3 ps-5 pe-3">
                <span aria-hidden className="absolute inset-y-2 start-0 w-[3px] rounded-e-full" style={{ background: item.trafficLight ? TRAFFIC_META[item.trafficLight].color : "transparent" }} />
                <Link href={`/dashboard/patients/${item.id}`} className="flex items-center gap-3">
                  <PatientAvatar name={fullName(item)} />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-slate-900 group-hover:text-teal-700">{fullName(item)}</span>
                    <span className="block text-xs text-slate-500">{item.patientCode}</span>
                  </span>
                </Link>
              </td>
              <td className="px-3 py-3">
                <span className="flex items-center gap-1.5">
                  {item.trafficLight ? <TrafficLightBadge light={item.trafficLight} /> : <span className="text-xs text-slate-400" title={t("patients.table.notSharedHint")}>{t("patients.table.notShared")}</span>}
                  {worsened(item) && <ArrowDownRight size={14} aria-label={t("patients.table.worsenedFrom", { level: t(TRAFFIC_KEYS[item.previousTrafficLight!]) })} className="text-red-500" />}
                  {improved(item) && <ArrowUpRight size={14} aria-label={t("patients.table.improvedFrom", { level: t(TRAFFIC_KEYS[item.previousTrafficLight!]) })} className="text-emerald-600" />}
                </span>
              </td>
              <td className="px-3 py-3">{item.riskLevel ? <RiskBadge level={item.riskLevel} /> : <span className="text-xs text-slate-400">—</span>}</td>
              <td className="px-3 py-3"><DriftCell score={item.driftScore} level={item.driftLevel ?? item.riskLevel} /></td>
              <td className="max-w-56 px-3 py-3">
                {latest ? (
                  <span className="block min-w-0">
                    <span className="block truncate text-[13px] text-slate-800">{latest.title}</span>
                    <span className="block text-[11px] text-slate-500">{formatDistanceToNowStrict(new Date(latest.triggeredAt), { addSuffix: true, locale: DATE_LOCALES[locale] })}</span>
                  </span>
                ) : (
                  <span className="text-xs text-slate-400">{t("patients.table.noAlerts")}</span>
                )}
              </td>
              <td className="tabular px-3 py-3 text-end">
                {item.openAlertCount > 0 ? (
                  <Link href="/dashboard/alerts?status=OPEN" className="inline-flex min-w-6 justify-center rounded-md bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-200 hover:bg-red-100">
                    {item.openAlertCount}
                  </Link>
                ) : (
                  <span className="text-slate-400">0</span>
                )}
              </td>
              <td className="py-3 ps-3 pe-5 text-end"><RelativeDate value={item.lastActivityAt} /></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function RelativeDate({ value }: { value: string | null }) {
  const { locale } = useI18n();
  if (!value) return <span className="text-xs text-slate-400">—</span>;
  const date = new Date(value);
  return (
    <time suppressHydrationWarning dateTime={value} title={stamp(date, LOCALE_META[locale].bcp47)} className="text-xs text-slate-600">
      {formatDistanceToNowStrict(date, { addSuffix: true, locale: DATE_LOCALES[locale] })}
    </time>
  );
}
