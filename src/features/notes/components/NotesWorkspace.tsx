"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { format, formatDistanceToNowStrict } from "date-fns";
import { AlertTriangle, ChevronRight, FilePlus2, Search } from "lucide-react";
import type { NotesOverview, PatientRef } from "@/lib/api/psychologist";
import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { KpiCell, KpiGrid, Panel, Segmented } from "@/components/layout/Kpi";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { PatientAvatar } from "@/features/dashboard/components/overview/PatientAvatar";
import { bucketByDay, windowDelta } from "@/features/dashboard/lib/metrics";
import type { Locale } from "@/i18n/config";
import { DATE_LOCALES } from "@/i18n/format";
import { useI18n } from "@/i18n/I18nProvider";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";

type Coverage = "gaps" | "all";

const fullName = (patient: PatientRef) => `${patient.firstName}${patient.lastName ? ` ${patient.lastName}` : ""}`;
const notesHref = (patientId: string) => `/dashboard/patients/${patientId}?tab=notes`;
const STALE_DAYS = 30;
const FEED_LIMIT = 30;
const STAMP_PATTERN: Record<Locale, string> = { en: "MMM d, yyyy · HH:mm", fr: "d MMM yyyy · HH:mm" };

export function NotesWorkspace({ overview }: { overview: NotesOverview }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const now = useNow();
  const [query, setQuery] = useState("");
  const [coverage, setCoverage] = useState<Coverage>("gaps");

  const feed = useMemo(() => overview.notes.map((note) => ({ note, patient: note.patient })), [overview.notes]);
  const totalNotes = useMemo(() => overview.patients.reduce((sum, patient) => sum + patient.noteCount, 0), [overview.patients]);
  const truncated = totalNotes > overview.notes.length;

  const patients = useMemo(
    () =>
      overview.patients.map((patient) => {
        const ageDays = patient.lastNoteAt ? (now - new Date(patient.lastNoteAt).getTime()) / 86_400_000 : null;
        return { patient, count: patient.noteCount, last: patient.lastNoteAt, gap: patient.status === "ACTIVE" && (ageDays === null || ageDays > STALE_DAYS) };
      }),
    [overview.patients, now],
  );

  const stats = useMemo(() => {
    const all = feed.map((item) => item.note);
    return {
      total: totalNotes,
      week: windowDelta(all, (note) => note.createdAt, 7, now),
      spark: bucketByDay(all, (note) => note.createdAt, 30, now).map((row) => row.value),
      documented: patients.filter((item) => item.count > 0).length,
      gaps: patients.filter((item) => item.gap).length,
    };
  }, [feed, patients, totalNotes, now]);

  const visibleFeed = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const items = needle
      ? feed.filter(({ note, patient }) => `${note.title ?? ""} ${note.content} ${fullName(patient)} ${patient.patientCode}`.toLowerCase().includes(needle))
      : feed;
    return items.slice(0, FEED_LIMIT);
  }, [feed, query]);

  const coverageRows = useMemo(
    () =>
      patients
        .filter((item) => (coverage === "gaps" ? item.gap : true))
        .sort((a, b) => (a.last ?? "").localeCompare(b.last ?? "")),
    [patients, coverage],
  );

  return (
    <div className="space-y-6">
      <DashboardPageHeader eyebrow={t("progress.shared.eyebrow")} title={t("progress.notes.title")} description={t("progress.notes.description")} />

      {truncated && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          <AlertTriangle size={14} aria-hidden className="shrink-0" />
          {t("progress.notes.truncated", { shown: overview.notes.length, total: totalNotes })}
        </p>
      )}

      <KpiGrid>
        <KpiCell label={t("progress.notes.kpi.onFile")} value={stats.total} hint={t("progress.notes.kpi.acrossPatients", { count: overview.patients.length })} spark={stats.spark} />
        <KpiCell
          label={t("progress.notes.kpi.week")}
          value={stats.week.current}
          delta={{ pct: stats.week.pct, goodWhen: "up", caption: t("progress.notes.kpi.vsLastWeek") }}
        />
        <KpiCell label={t("progress.notes.kpi.documented")} value={stats.documented} unit={`/ ${overview.patients.length}`} hint={t("progress.notes.kpi.documentedHint")} />
        <KpiCell
          label={t("progress.notes.kpi.gaps")}
          value={stats.gaps}
          tone={stats.gaps > 0 ? "warning" : undefined}
          hint={t("progress.notes.kpi.gapsHint", { days: STALE_DAYS })}
        />
      </KpiGrid>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Panel
          title={t("progress.notes.feed.title")}
          description={query ? t("progress.notes.feed.matching", { count: visibleFeed.length }) : t("progress.notes.feed.latest", { count: FEED_LIMIT })}
          flush
          action={
            <div className="relative w-56">
              <Search size={14} aria-hidden className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("progress.notes.feed.search")} aria-label={t("progress.notes.feed.search")} className="input-ui h-8 rounded-lg ps-8 text-[13px]" />
            </div>
          }
        >
          {visibleFeed.length === 0 ? (
            <div className="px-5 pb-5">
              <ChartEmpty
                title={query ? t("progress.notes.feed.noMatch") : t("progress.notes.feed.empty")}
                hint={query ? t("progress.notes.feed.noMatchHint") : t("progress.notes.feed.emptyHint")}
              />
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {visibleFeed.map(({ note, patient }) => (
                <li key={note.id}>
                  <Link href={notesHref(patient.id)} className="group flex gap-3.5 px-5 py-4 transition-colors hover:bg-slate-50/70">
                    <PatientAvatar name={fullName(patient)} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <p className="truncate text-[13px] font-semibold text-slate-900 group-hover:text-teal-700">{note.title ?? t("progress.shared.untitled")}</p>
                        <time
                          suppressHydrationWarning
                          dateTime={note.createdAt}
                          title={format(new Date(note.createdAt), STAMP_PATTERN[locale], { locale: dateLocale })}
                          className="shrink-0 text-[11px] text-slate-500"
                        >
                          {formatDistanceToNowStrict(new Date(note.createdAt), { addSuffix: true, locale: dateLocale })}
                        </time>
                      </div>
                      <p className="text-xs text-slate-500">
                        {fullName(patient)} · {patient.patientCode}
                      </p>
                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-5 text-slate-600">{note.content}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title={t("progress.notes.coverage.title")}
          description={t("progress.notes.coverage.description")}
          flush
          action={
            <Segmented
              label={t("progress.notes.coverage.filterLabel")}
              value={coverage}
              onChange={setCoverage}
              options={[
                { value: "gaps", label: t("progress.notes.coverage.gaps"), count: stats.gaps },
                { value: "all", label: t("progress.shared.all") },
              ]}
            />
          }
        >
          {coverageRows.length === 0 ? (
            <div className="px-5 pb-5">
              <ChartEmpty title={t("progress.notes.coverage.empty")} hint={t("progress.notes.coverage.emptyHint", { days: STALE_DAYS })} />
            </div>
          ) : (
            <ul className="max-h-[640px] divide-y divide-slate-100 overflow-y-auto border-t border-slate-100">
              {coverageRows.map(({ patient, count, last, gap }) => (
                <li key={patient.id}>
                  <Link href={notesHref(patient.id)} className="group flex items-center gap-3 px-5 py-3 transition-colors hover:bg-slate-50/70">
                    <PatientAvatar name={fullName(patient)} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-slate-900 group-hover:text-teal-700">{fullName(patient)}</span>
                      <span className={cn("block text-xs", gap ? "text-amber-700" : "text-slate-500")}>
                        {last
                          ? t("progress.notes.coverage.lastNote", { when: formatDistanceToNowStrict(new Date(last), { addSuffix: true, locale: dateLocale }) })
                          : t("progress.notes.coverage.noNotesYet")}
                        <span className="text-slate-400"> · {t("progress.notes.coverage.total", { count })}</span>
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors group-hover:bg-white group-hover:text-slate-900 group-hover:shadow-sm group-hover:ring-1 group-hover:ring-slate-200">
                      <FilePlus2 size={13} aria-hidden /> {t("progress.notes.coverage.write")}
                    </span>
                    <ChevronRight size={14} aria-hidden className="shrink-0 text-slate-300" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
