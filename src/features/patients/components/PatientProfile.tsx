"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { differenceInCalendarDays, differenceInYears, format, formatDistanceToNowStrict } from "date-fns";
import { Area, CartesianGrid, ComposedChart, Line, LineChart, Tooltip, XAxis, YAxis } from "recharts";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  CircleAlert,
  ClipboardCheck,
  Dumbbell,
  FileText,
  Globe,
  Headphones,
  MessageSquareText,
  NotebookPen,
  Phone,
  Pill,
  ShieldCheck,
  Stethoscope,
  Sparkles,
  Target,
  type LucideIcon,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type {
  AmbienceStatus,
  AmbienceSummary,
  SafetyPlanInstructions,
  LuminaInsights,
  AssessmentDetailResponse,
  AssessmentListItem,
  ClinicalAlert,
  ClinicianRole,
  ConfirmedDiagnosis,
  ConsentResponse,
  ExerciseAssignment,
  ExerciseCatalogItem,
  FocusGoal,
  JournalEntry,
  LifeChartResponse,
  Medication,
  PaginatedResponse,
  PatientDetailResponse,
  PsychologistNote,
  RelapseSignature,
  RiskLevel,
  SecureMessagesResponse,
  SessionListItem,
  ThresholdItem,
  TimelineEvent,
} from "@/lib/api/psychologist";
import { Panel, Segmented, Sparkline } from "@/components/layout/Kpi";
import { ChartEmpty, ChartTooltipShell, ListEmpty } from "@/features/dashboard/components/overview/cards";
import { PatientAvatar } from "@/features/dashboard/components/overview/PatientAvatar";
import { AssessmentPanel } from "@/features/assessments/components/AssessmentPanel";
import { NotesPanel } from "@/features/notes/components/NotesPanel";
import { SessionPanel } from "@/features/sessions/components/SessionPanel";
import { JournalPanel } from "@/features/journal/components/JournalPanel";
import { AmbiencesPanel } from "@/features/patients/components/AmbiencesPanel";
import { LuminaInsightsPanel } from "@/features/patients/components/LuminaInsightsPanel";
import { MonthlyReportPanel } from "@/features/patients/components/MonthlyReportPanel";
import { ConsentPanel, LifeChartPanel } from "@/features/patients/components/LifeChartPanel";
import { ThresholdsPanel, RelapseSignaturesPanel, MedicationsPanel, TimelinePanel, MessagesPanel, CarePlanPanel, DiagnosisPanel, SafetyPlanPanel } from "@/features/patients/components/ClinicalPatientPanels";
import { RiskBadge } from "@/features/risks/components/RiskBadge";
import { RISK_META, isUrgent, toRiskLevel } from "@/features/risks/lib/risk";
import { parsePatientTab, type PatientTab } from "@/features/patients/lib/patient-tabs";
import { useNow } from "@/hooks/use-now";
import { cn } from "@/lib/utils";
import { ResponsiveChart } from "@/components/ui/responsive-chart";
import { useI18n } from "@/i18n/I18nProvider";
import { serverText } from "@/i18n/server-text";
import type { TKey } from "@/i18n/messages";
import { DATE_LOCALES, SHORT_DAY } from "@/i18n/format";

interface PatientProfileProps {
  patient: PatientDetailResponse;
  journal: PaginatedResponse<JournalEntry>;
  assessments: PaginatedResponse<AssessmentListItem>;
  initialDetail?: AssessmentDetailResponse | null;
  notes: PsychologistNote[];
  sessions: SessionListItem[];
  lifeChart: LifeChartResponse;
  consent: ConsentResponse;
  thresholds: ThresholdItem[];
  relapseSignatures: RelapseSignature[];
  medications: Medication[];
  timeline: TimelineEvent[];
  messages: SecureMessagesResponse;
  exercises: ExerciseAssignment[];
  goals: FocusGoal[];
  diagnoses: ConfirmedDiagnosis[];
  exerciseCatalog: ExerciseCatalogItem[];
  profileRole: ClinicianRole;
  openAlerts: ClinicalAlert[];
  emergencyNumber: string | null;
  /** Comfort sounds: the clinician's switch and the last 30 days. Null when not loaded (another tab) or unavailable. */
  ambience: AmbienceStatus | null;
  ambienceSummary: AmbienceSummary | null;
  /** The clinician's safety-plan instructions. Null when not loaded (another tab) or the read failed. */
  safetyPlan: SafetyPlanInstructions | null;
  luminaInsights: LuminaInsights | null;
  initialTab?: string;
  initialAssessmentId?: string;
}

type TabDef = { value: PatientTab; label: TKey; icon: LucideIcon; roles?: ClinicianRole[]; hiddenFor?: ClinicianRole[] };

const TAB_GROUPS: TabDef[][] = [
  [
    { value: "overview", label: "patientProfile.tabs.overview", icon: FileText },
    { value: "life-chart", label: "patientProfile.tabs.lifeChart", icon: Activity },
    { value: "monthly", label: "patientProfile.tabs.monthly", icon: CalendarDays, hiddenFor: ["CARE_COORDINATOR"] },
    { value: "assessments", label: "patientProfile.tabs.assessments", icon: ClipboardCheck, hiddenFor: ["NURSE", "CARE_COORDINATOR"] },
    { value: "diagnosis", label: "patientProfile.tabs.diagnosis", icon: Stethoscope, roles: ["PSYCHIATRIST"] },
  ],
  [
    { value: "care-plan", label: "patientProfile.tabs.carePlan", icon: Target },
    { value: "medications", label: "patientProfile.tabs.medications", icon: Pill, roles: ["PSYCHIATRIST"] },
    { value: "thresholds", label: "patientProfile.tabs.thresholds", icon: CircleAlert, roles: ["PSYCHIATRIST"] },
    { value: "relapse", label: "patientProfile.tabs.relapse", icon: ShieldCheck },
    { value: "ambiences", label: "patientProfile.tabs.ambiences", icon: Headphones },
    { value: "lumina", label: "patientProfile.tabs.lumina", icon: Sparkles },
  ],
  [
    { value: "sessions", label: "patientProfile.tabs.sessions", icon: CalendarDays },
    { value: "notes", label: "patientProfile.tabs.notes", icon: NotebookPen, hiddenFor: ["NURSE", "CARE_COORDINATOR"] },
    { value: "messages", label: "patientProfile.tabs.messages", icon: MessageSquareText },
    { value: "timeline", label: "patientProfile.tabs.timeline", icon: Activity },
    { value: "consent", label: "patientProfile.tabs.consent", icon: ShieldCheck },
  ],
];

// Mood, energy and focus are the patient's own 1-5 check-in scales; sleep is in hours.
type WellbeingMetric = "mood" | "energy" | "focus" | "sleep";
const WELLBEING: Record<WellbeingMetric, { label: TKey; empty: TKey; unit: string; color: string; domain: [number, number] }> = {
  mood: { label: "patientProfile.metrics.mood", empty: "patientProfile.wellbeing.noData.mood", unit: "/5", color: "#0d9488", domain: [0, 5] },
  energy: { label: "patientProfile.metrics.energy", empty: "patientProfile.wellbeing.noData.energy", unit: "/5", color: "#0ea5e9", domain: [0, 5] },
  focus: { label: "patientProfile.metrics.focus", empty: "patientProfile.wellbeing.noData.focus", unit: "/5", color: "#8b5cf6", domain: [0, 5] },
  sleep: { label: "patientProfile.metrics.sleep", empty: "patientProfile.wellbeing.noData.sleep", unit: "h", color: "#6366f1", domain: [0, 12] },
};

const RISK_KEYS: Record<RiskLevel, TKey> = {
  CRITICAL: "common.risk.CRITICAL",
  HIGH: "common.risk.HIGH",
  MODERATE: "common.risk.MODERATE",
  LOW: "common.risk.LOW",
};
const PATIENT_STATUS_KEYS: Record<string, TKey | undefined> = {
  ACTIVE: "shell.patientStatus.ACTIVE",
  INACTIVE: "shell.patientStatus.INACTIVE",
  SUSPENDED: "shell.patientStatus.SUSPENDED",
  BLOCKED: "shell.patientStatus.BLOCKED",
};

const tabAllowed = (tab: TabDef, role: ClinicianRole) => (!tab.roles || tab.roles.includes(role)) && !tab.hiddenFor?.includes(role);
const isActivePlanItem = (status: string) => !["COMPLETED", "ARCHIVED", "CANCELLED", "ENDED", "INACTIVE"].includes(status.toUpperCase());
const average = (values: number[]) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);

export function PatientProfile(props: PatientProfileProps) {
  const {
    patient,
    journal,
    assessments,
    initialDetail,
    notes,
    sessions,
    lifeChart,
    consent,
    thresholds,
    relapseSignatures,
    medications,
    timeline,
    messages,
    exercises,
    goals,
    diagnoses,
    exerciseCatalog,
    profileRole,
    openAlerts,
    emergencyNumber,
    initialTab,
  } = props;
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const now = useNow();
  const requested = parsePatientTab(searchParams.get("tab") ?? initialTab);
  const allowedTabs = useMemo(() => TAB_GROUPS.flat().filter((tab) => tabAllowed(tab, profileRole)), [profileRole]);
  const tab = allowedTabs.some((item) => item.value === requested) ? requested : "overview";
  const assessmentId = searchParams.get("assessmentId") ?? undefined;
  const { patient: info, careContext } = patient;
  const id = info.id;
  const name = `${info.firstName}${info.lastName ? ` ${info.lastName}` : ""}`;
  const canWriteNotes = !["NURSE", "CARE_COORDINATOR"].includes(profileRole);
  const riskLabel = (level: RiskLevel) => t(RISK_KEYS[level]);

  const changeTab = (value: string) => {
    const params = new URLSearchParams(searchParams.toString());
    const nextTab = parsePatientTab(value);
    params.set("tab", nextTab);
    if (nextTab !== "assessments") params.delete("assessmentId");
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  };

  const status = useMemo(() => {
    const checkins = [...lifeChart.checkins].sort((a, b) => a.date.localeCompare(b.date));
    const lastCheckin = checkins.at(-1) ?? null;
    const latestDrift = lifeChart.driftScores.at(-1) ?? null;
    const topAlert = [...openAlerts].sort((a, b) => RISK_META[a.severity].rank - RISK_META[b.severity].rank)[0] ?? null;
    return {
      checkins,
      lastCheckin,
      latestDrift,
      topAlert,
      daysSinceCheckin: lastCheckin ? differenceInCalendarDays(now, new Date(lastCheckin.date)) : null,
      riskLevel: latestDrift?.level ?? toRiskLevel(patient.recentActivity.find((item) => item.riskLevel)?.riskLevel),
      moodSpark: checkins.slice(-14).flatMap((entry) => (entry.mood === null ? [] : [entry.mood])),
      driftSpark: lifeChart.driftScores.slice(-14).map((entry) => entry.score),
    };
  }, [lifeChart, openAlerts, patient.recentActivity, now]);

  // What the patient does not share: those sections stay empty, with a clear reason instead of an error.
  const sharing = patient.careContext.sharing;
  const notShared = sharing
    ? [
        !sharing.diagnostics && t("patientProfile.layout.sharedItems.diagnostics"),
        !sharing.mood && t("patientProfile.layout.sharedItems.mood"),
        !sharing.sleep && t("patientProfile.layout.sharedItems.sleep"),
        !sharing.medication && t("patientProfile.layout.sharedItems.medication"),
        !sharing.exercises && t("patientProfile.layout.sharedItems.exercises"),
        sharing.journal === "NONE" && t("patientProfile.layout.sharedItems.journal"),
      ].filter((item): item is string => Boolean(item))
    : [];

  const age = info.dateOfBirth ? differenceInYears(now, new Date(info.dateOfBirth)) : null;
  const patientStatusKey = PATIENT_STATUS_KEYS[info.status];

  return (
    <div className="space-y-5">
      <Link href="/dashboard/patients" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-slate-500 transition-colors hover:text-slate-900">
        <ArrowLeft size={14} aria-hidden /> {t("patientProfile.layout.back")}
      </Link>

      {careContext.sharingReconfirmRequired && (
        <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] font-medium leading-5 text-amber-900">
          {t("patientProfile.layout.reconfirmRequired")}
        </div>
      )}

      {notShared.length > 0 && (
        <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] leading-5 text-amber-900">
          <strong className="font-semibold">{t("patientProfile.layout.notShared")}</strong> {notShared.join(", ")}. {t("patientProfile.layout.notSharedHelp")}
        </div>
      )}

      <div className="space-y-6">
        {/* ---------- Clinical summary ---------- */}
        <aside className="space-y-4" aria-label={t("patientProfile.layout.summaryAria")}>
          <section className="synq-hero space-y-5">
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="min-w-0">
            <div className="flex items-center gap-4">
              <PatientAvatar name={name} size="lg" />
              <div className="min-w-0">
                <h1 className="truncate">{name}</h1>
                <p className="text-[13px] text-slate-500">{info.patientCode}</p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <Badge variant={info.status === "ACTIVE" ? "success" : info.status === "INACTIVE" ? "default" : "danger"} dot>
                {patientStatusKey ? t(patientStatusKey) : info.status}
              </Badge>
              {status.riskLevel && <RiskBadge level={status.riskLevel} />}
            </div>
            </div>
            <div className="grid shrink-0 grid-cols-2 gap-2 sm:w-64">
              <Button size="sm" className="col-span-2" onClick={() => router.push(`/dashboard/sessions?patientId=${id}`)}>
                <CalendarPlus size={14} aria-hidden /> {t("patientProfile.summary.schedule")}
              </Button>
              <Button size="sm" variant="secondary" onClick={() => changeTab("messages")}>
                <MessageSquareText size={14} aria-hidden /> {t("patientProfile.summary.message")}
              </Button>
              {canWriteNotes ? (
                <Button size="sm" variant="secondary" onClick={() => changeTab("notes")}>
                  <NotebookPen size={14} aria-hidden /> {t("patientProfile.summary.note")}
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => changeTab("life-chart")}>
                  <Activity size={14} aria-hidden /> {t("patientProfile.tabs.lifeChart")}
                </Button>
              )}
            </div>
            </div>
            <dl className="grid w-full grid-cols-2 gap-3 text-[13px] lg:grid-cols-4">
              <Fact label={t("patientProfile.summary.ageLabel")} value={age !== null ? t("patientProfile.summary.age", { count: age }) : "—"} />
              <Fact label={t("patientProfile.summary.language")} value={<span className="inline-flex items-center gap-1"><Globe size={12} aria-hidden className="text-slate-400" />{info.preferredLanguage.toUpperCase()}</span>} />
              <Fact label={t("patientProfile.summary.inCareSince")} value={format(new Date(careContext.assignedAt), "PP", { locale: dateLocale })} />
              <Fact label={t("patientProfile.summary.lastSession")} value={careContext.lastSessionAt ? format(new Date(careContext.lastSessionAt), SHORT_DAY[locale], { locale: dateLocale }) : "—"} />
            </dl>
          </section>

          <section className="space-y-3" aria-label={t("patientProfile.layout.statusAria")}>
            <h2 className="text-[15px] font-semibold tracking-tight text-slate-900">{t("patientProfile.summary.clinicalStatus")}</h2>
            <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatusRow
                icon={Activity}
                label={t("patientProfile.summary.drift")}
                tone={status.latestDrift && isUrgent(status.latestDrift.level) ? "danger" : undefined}
                value={status.latestDrift ? status.latestDrift.score.toFixed(2) : "—"}
                detail={status.latestDrift ? `${riskLabel(status.latestDrift.level)} · ${formatDistanceToNowStrict(new Date(status.latestDrift.computedAt), { addSuffix: true, locale: dateLocale })}` : t("patientProfile.summary.notComputed")}
                spark={status.driftSpark}
                sparkColor="#f97316"
              />
              <StatusRow
                icon={AlertTriangle}
                label={t("patientProfile.alerts.title")}
                tone={openAlerts.length > 0 ? "danger" : undefined}
                value={String(openAlerts.length)}
                detail={status.topAlert ? t("patientProfile.alerts.highest", { level: riskLabel(status.topAlert.severity) }) : t("patientProfile.alerts.nothing")}
              />
              <StatusRow
                icon={ClipboardCheck}
                label={t("patientProfile.summary.lastCheckin")}
                tone={status.daysSinceCheckin !== null && status.daysSinceCheckin > 3 ? "warning" : undefined}
                value={status.daysSinceCheckin === null ? "—" : status.daysSinceCheckin === 0 ? t("patientProfile.summary.today") : t("patientProfile.summary.daysAgo", { days: status.daysSinceCheckin })}
                detail={status.lastCheckin
                  ? [
                      status.lastCheckin.mood !== null && t("patientProfile.summary.mood", { mood: status.lastCheckin.mood }),
                      status.lastCheckin.sleepHours !== null && t("patientProfile.summary.sleep", { hours: status.lastCheckin.sleepHours }),
                    ].filter(Boolean).join(" · ")
                  : t("patientProfile.summary.noCheckins")}
                spark={status.moodSpark}
              />
              <StatusRow
                icon={CalendarDays}
                label={t("patientProfile.summary.nextSession")}
                tone={careContext.nextSessionAt ? undefined : "warning"}
                value={careContext.nextSessionAt ? format(new Date(careContext.nextSessionAt), SHORT_DAY[locale], { locale: dateLocale }) : t("patientProfile.summary.none")}
                detail={careContext.nextSessionAt ? format(new Date(careContext.nextSessionAt), "EEEE · HH:mm", { locale: dateLocale }) : t("patientProfile.summary.scheduleFollowUp")}
              />
            </dl>
            {emergencyNumber && (
              <a href={`tel:${emergencyNumber}`} className="inline-flex items-center gap-2 rounded-full bg-red-50 px-4 py-2 ring-1 ring-red-200 text-xs font-medium text-red-800 transition-colors hover:bg-red-50">
                <Phone size={13} aria-hidden /> {t("patientProfile.summary.emergencyLine", { number: emergencyNumber })}
              </a>
            )}
          </section>

          {openAlerts.length > 0 && (
            <section className="rounded-2xl border border-red-200 bg-white shadow-sm" aria-label={t("patientProfile.layout.alertsAria")}>
              <div className="flex items-center justify-between px-5 pb-2 pt-4">
                <h2 className="flex items-center gap-1.5 text-xs font-semibold text-red-800">
                  <AlertTriangle size={13} aria-hidden /> {t("patientProfile.alerts.title")}
                </h2>
                <Link href="/dashboard/alerts?status=OPEN" className="inline-flex items-center gap-0.5 text-xs font-medium text-red-700 hover:underline">
                  {t("patientProfile.alerts.triage")} <ChevronRight size={12} aria-hidden />
                </Link>
              </div>
              <ul className="grid gap-3 px-5 pb-4 md:grid-cols-3">
                {openAlerts.slice(0, 3).map((alert) => (
                  <li key={alert.id} className="flex items-start gap-2.5">
                    <span aria-hidden className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: RISK_META[alert.severity].color }} />
                    <span className="min-w-0">
                      <span className="block truncate text-[13px] font-medium text-slate-900">{serverText(alert.title, locale)}</span>
                      <span className="block text-[11px] text-slate-500">
                        {riskLabel(alert.severity)} · {formatDistanceToNowStrict(new Date(alert.triggeredAt), { addSuffix: true, locale: dateLocale })}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>

        {/* ---------- Record ---------- */}
        <div className="min-w-0">
          <Tabs value={tab} onValueChange={changeTab} className="w-full">
            <TabsList
              aria-label={t("patientProfile.layout.recordAria")}
              className="synq-panel flex h-auto w-full flex-wrap justify-start gap-1 overflow-visible rounded-2xl p-1.5 shadow-sm"
            >
              {TAB_GROUPS.map((group, index) => {
                const tabs = group.filter((item) => tabAllowed(item, profileRole));
                if (tabs.length === 0) return null;
                return (
                  <Fragment key={index}>
                    {index > 0 && <span aria-hidden className="mx-2 h-4 w-px shrink-0 bg-slate-200" />}
                    {tabs.map(({ value, label, icon: Icon }) => (
                      <TabsTrigger
                        key={value}
                        value={value}
                        className="gap-1.5 px-3 text-[13px] data-[state=active]:bg-primary data-[state=active]:text-white data-[state=active]:ring-0"
                      >
                        <Icon size={14} aria-hidden /> {t(label)}
                      </TabsTrigger>
                    ))}
                  </Fragment>
                );
              })}
            </TabsList>

            <TabsContent value="overview" className="mt-5 space-y-6">
              <WellbeingChart checkins={status.checkins} />
              <div className="grid items-start gap-6 lg:grid-cols-2">
                <DriftChart scores={lifeChart.driftScores} onOpen={() => changeTab("life-chart")} />
                <ActivePlan goals={goals} exercises={exercises} onOpen={() => changeTab("care-plan")} />
              </div>
              <div className="grid items-start gap-6 lg:grid-cols-2">
                <Panel title={t("patientProfile.activity.title")} description={t("patientProfile.activity.description")}>
                  {patient.recentActivity.length === 0 ? (
                    <ListEmpty title={t("patientProfile.activity.empty")} hint={t("patientProfile.activity.emptyHint")} />
                  ) : (
                    <ol className="relative space-y-4 border-s border-slate-200 ps-5">
                      {patient.recentActivity.map((activity) => {
                        const risk = toRiskLevel(activity.riskLevel);
                        return (
                          <li key={`${activity.assessmentId}-${activity.createdAt}`} className="relative">
                            <span aria-hidden className="absolute -start-[25px] top-1.5 h-2 w-2 rounded-full bg-teal-600 ring-4 ring-white" />
                            <div className="flex flex-wrap items-center gap-2">
                              <Link href={`${pathname}?tab=assessments&assessmentId=${activity.assessmentId}`} scroll={false} className="text-[13px] font-medium text-slate-900 hover:text-teal-700 hover:underline">
                                {t("patientProfile.activity.assessmentDone")}
                              </Link>
                              {risk && <RiskBadge level={risk} />}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {activity.createdAt ? format(new Date(activity.createdAt), "PP · HH:mm", { locale: dateLocale }) : t("patientProfile.activity.noDate")}
                              {activity.orientation ? ` · ${activity.orientation}` : ""}
                            </p>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </Panel>
                {canWriteNotes && (
                  <Panel title={t("patientProfile.journal.title")} description={t("patientProfile.journal.description")}>
                    {sharing?.journal === "NONE" ? (
                      <ListEmpty title={t("patientProfile.journal.notShared")} hint={t("patientProfile.journal.notSharedHint")} />
                    ) : (
                      <JournalPanel patientId={id} initialData={journal} />
                    )}
                  </Panel>
                )}
              </div>
            </TabsContent>
            <TabsContent value="life-chart" className="mt-5"><LifeChartPanel key={id} patientId={id} data={lifeChart} /></TabsContent>
            <TabsContent value="monthly" className="mt-5"><MonthlyReportPanel key={id} patientId={id} /></TabsContent>
            <TabsContent value="assessments" className="mt-5">
              {sharing?.diagnostics === false ? (
                <ListEmpty title={t("patientProfile.assessments.notShared")} hint={t("patientProfile.assessments.notSharedHint")} />
              ) : (
                <AssessmentPanel patientId={id} assessments={assessments} initialAssessmentId={assessmentId ?? initialDetail?.id} initialDetail={initialDetail ?? undefined} />
              )}
            </TabsContent>
            <TabsContent value="medications" className="mt-5"><MedicationsPanel patientId={id} initialMedications={medications} canEdit={profileRole === "PSYCHIATRIST"} /></TabsContent>
            <TabsContent value="thresholds" className="mt-5"><ThresholdsPanel patientId={id} initialThresholds={thresholds} canEdit={profileRole === "PSYCHIATRIST"} /></TabsContent>
            <TabsContent value="relapse" className="mt-5"><RelapseSignaturesPanel patientId={id} initialSignatures={relapseSignatures} /></TabsContent>
            <TabsContent value="consent" className="mt-5"><ConsentPanel consent={consent} /></TabsContent>
            <TabsContent value="messages" className="mt-5"><MessagesPanel patientId={id} initialMessages={messages} /></TabsContent>
            <TabsContent value="timeline" className="mt-5"><TimelinePanel patientId={id} events={timeline} /></TabsContent>
            <TabsContent value="care-plan" className="mt-5 space-y-5"><CarePlanPanel patientId={id} initialExercises={exercises} initialGoals={goals} exerciseCatalog={exerciseCatalog} /><SafetyPlanPanel key={id} patientId={id} initial={props.safetyPlan} role={profileRole} /></TabsContent>
            <TabsContent value="diagnosis" className="mt-5"><DiagnosisPanel patientId={id} initialDiagnoses={diagnoses} canEdit={profileRole === "PSYCHIATRIST"} /></TabsContent>
            <TabsContent value="ambiences" className="mt-5"><AmbiencesPanel patientId={id} status={props.ambience} summary={props.ambienceSummary} canEdit={profileRole !== "CARE_COORDINATOR"} /></TabsContent>
            <TabsContent value="lumina" className="mt-5"><LuminaInsightsPanel patientId={id} insights={props.luminaInsights} /></TabsContent>
            <TabsContent value="notes" className="mt-5"><NotesPanel patientId={id} initialNotes={notes} /></TabsContent>
            <TabsContent value="sessions" className="mt-5"><SessionPanel sessions={sessions} /></TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

/* ---------- Summary pieces ---------- */

function Fact({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl bg-white/80 px-4 py-3 ring-1 ring-slate-200/70 backdrop-blur">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 truncate text-[15px] font-semibold text-slate-900">{value}</dd>
    </div>
  );
}

function StatusRow({ icon: Icon, label, value, detail, tone, spark, sparkColor }: { icon: LucideIcon; label: string; value: string; detail: string; tone?: "danger" | "warning"; spark?: number[]; sparkColor?: string }) {
  return (
    <div className="synq-panel flex min-w-0 flex-col rounded-2xl p-4 shadow-sm">
      <dt className="flex items-center gap-2.5 text-[13px] font-medium text-slate-600">
        <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-xl", tone === "danger" ? "bg-red-50 text-red-700" : tone === "warning" ? "bg-amber-50 text-amber-700" : "bg-teal-50 text-teal-700")}>
          <Icon size={17} />
        </span>
        {label}
      </dt>
      <dd className="mt-3 flex flex-1 items-end justify-between gap-3">
        <span className="min-w-0">
          <span className={cn("tabular block text-2xl font-semibold tracking-tight", tone === "danger" ? "text-red-700" : tone === "warning" ? "text-amber-800" : "text-slate-900")}>{value}</span>
          <span suppressHydrationWarning className="mt-0.5 block truncate text-xs text-slate-500">{detail}</span>{/* detail may hold a relative time that ticks between SSR and hydration */}
        </span>
        {spark && spark.length > 1 && <Sparkline values={spark} color={sparkColor} className="h-9 w-20 shrink-0" />}
      </dd>
    </div>
  );
}

/* ---------- Overview charts ---------- */

function WellbeingChart({ checkins }: { checkins: LifeChartResponse["checkins"] }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const [metric, setMetric] = useState<WellbeingMetric>("mood");
  const meta = WELLBEING[metric];
  const metricLabel = t(meta.label);

  const { rows, stats } = useMemo(() => {
    const pick = (entry: LifeChartResponse["checkins"][number]) =>
      metric === "mood" ? entry.mood : metric === "sleep" ? entry.sleepHours : metric === "focus" ? entry.focus : entry.energy;
    const rows = checkins.map((entry) => ({ date: format(new Date(entry.date), SHORT_DAY[locale], { locale: dateLocale }), value: pick(entry) }));
    const values = rows.flatMap((row) => (row.value === null ? [] : [row.value]));
    const half = Math.floor(values.length / 2);
    const recent = average(values.slice(half));
    const earlier = average(values.slice(0, half));
    return {
      rows,
      stats: {
        avg: average(values),
        min: values.length ? Math.min(...values) : null,
        max: values.length ? Math.max(...values) : null,
        change: recent !== null && earlier !== null ? recent - earlier : null,
      },
    };
  }, [checkins, metric, dateLocale, locale]);

  const hasData = stats.avg !== null;
  // For every metric a drop is the clinically worse direction.
  const worse = stats.change !== null && stats.change < -0.3;

  return (
    <Panel
      title={t("patientProfile.wellbeing.title")}
      description={t("patientProfile.wellbeing.description")}
      action={
        <Segmented
          label={t("patientProfile.wellbeing.metricAria")}
          value={metric}
          onChange={setMetric}
          options={(Object.keys(WELLBEING) as WellbeingMetric[]).map((key) => ({ value: key, label: t(WELLBEING[key].label) }))}
        />
      }
    >
      {!hasData ? (
        <ChartEmpty title={t(meta.empty)} hint={t("patientProfile.wellbeing.emptyHint")} />
      ) : (
        <>
          <dl className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <ChartStat label={t("patientProfile.wellbeing.average")} value={`${stats.avg!.toFixed(1)}${meta.unit}`} />
            <ChartStat label={t("patientProfile.wellbeing.lowest")} value={`${stats.min}${meta.unit}`} />
            <ChartStat label={t("patientProfile.wellbeing.highest")} value={`${stats.max}${meta.unit}`} />
            <ChartStat
              label={t("patientProfile.wellbeing.recentVsEarlier")}
              value={stats.change === null ? "—" : `${stats.change > 0 ? "+" : ""}${stats.change.toFixed(1)}`}
              tone={stats.change === null || Math.abs(stats.change) <= 0.3 ? undefined : worse ? "bad" : "good"}
            />
          </dl>
          <div className="h-60 w-full min-w-0">
            <ResponsiveChart width="100%" height="100%" debounce={50}>
              <ComposedChart data={rows} margin={{ top: 6, right: 6, bottom: 0, left: -20 }}>
                <defs>
                  <linearGradient id={`wb-${metric}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={meta.color} stopOpacity={0.22} />
                    <stop offset="95%" stopColor={meta.color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
                <YAxis domain={meta.domain} tickLine={false} axisLine={false} width={36} allowDecimals={false} />
                <Tooltip content={<ChartTooltipShell unit={meta.unit === "h" ? " h" : ""} />} cursor={{ stroke: "var(--border-strong)", strokeDasharray: "3 3" }} />
                <Area type="monotone" dataKey="value" name={metricLabel} stroke={meta.color} strokeWidth={2.25} fill={`url(#wb-${metric})`} dot={{ r: 2.5, fill: "#fff", stroke: meta.color, strokeWidth: 1.5 }} activeDot={{ r: 4.5, stroke: "#fff", strokeWidth: 2 }} connectNulls />
              </ComposedChart>
            </ResponsiveChart>
          </div>
        </>
      )}
    </Panel>
  );
}

function ChartStat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={cn("tabular mt-0.5 text-lg font-semibold tracking-tight", tone === "bad" ? "text-red-700" : tone === "good" ? "text-emerald-700" : "text-slate-900")}>{value}</dd>
    </div>
  );
}

function DriftChart({ scores, onOpen }: { scores: LifeChartResponse["driftScores"]; onOpen: () => void }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const rows = scores.map((item) => ({ date: format(new Date(item.computedAt), SHORT_DAY[locale], { locale: dateLocale }), score: Number(item.score.toFixed(3)), level: item.level }));
  const latest = scores.at(-1);
  return (
    <Panel
      title={t("patientProfile.drift.title")}
      description={latest ? t("patientProfile.drift.latest", { score: latest.score.toFixed(2), level: t(RISK_KEYS[latest.level]) }) : t("patientProfile.drift.baseline")}
      action={
        <button type="button" onClick={onOpen} className="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900">
          {t("patientProfile.tabs.lifeChart")}
        </button>
      }
    >
      {rows.length < 2 ? (
        <ChartEmpty title={t("patientProfile.drift.empty")} hint={t("patientProfile.drift.emptyHint")} />
      ) : (
        <div className="h-48 w-full min-w-0">
          <ResponsiveChart width="100%" height="100%" debounce={50}>
            <LineChart data={rows} margin={{ top: 6, right: 6, bottom: 0, left: -20 }}>
              <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} />
              <YAxis domain={[0, 1]} ticks={[0, 0.25, 0.5, 0.75, 1]} tickLine={false} axisLine={false} width={36} />
              <Tooltip content={<ChartTooltipShell />} cursor={{ stroke: "var(--border-strong)", strokeDasharray: "3 3" }} />
              <Line
                type="monotone"
                dataKey="score"
                name={t("patientProfile.drift.series")}
                stroke="#94a3b8"
                strokeWidth={1.75}
                dot={(dot: { cx?: number; cy?: number; index?: number }) => (
                  <circle key={dot.index} cx={dot.cx} cy={dot.cy} r={3.5} fill={RISK_META[rows[dot.index ?? 0].level].color} stroke="#fff" strokeWidth={1.5} />
                )}
                activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveChart>
        </div>
      )}
    </Panel>
  );
}

function ActivePlan({ goals, exercises, onOpen }: { goals: FocusGoal[]; exercises: ExerciseAssignment[]; onOpen: () => void }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const activeGoals = goals.filter((goal) => isActivePlanItem(goal.status));
  const activeExercises = exercises.filter((item) => isActivePlanItem(item.status));
  const empty = activeGoals.length === 0 && activeExercises.length === 0;

  return (
    <Panel
      title={t("patientProfile.plan.title")}
      description={empty
        ? t("patientProfile.plan.none")
        : t("patientProfile.plan.summary", { goals: t("patientProfile.plan.goalCount", { count: activeGoals.length }), exercises: t("patientProfile.plan.exerciseCount", { count: activeExercises.length }) })}
      action={
        <button type="button" onClick={onOpen} className="cursor-pointer rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900">
          {empty ? t("patientProfile.plan.create") : t("patientProfile.plan.manage")}
        </button>
      }
    >
      {empty ? (
        <ListEmpty title={t("patientProfile.plan.emptyTitle")} hint={t("patientProfile.plan.emptyHint")} action={<Button size="sm" variant="secondary" onClick={onOpen}>{t("patientProfile.plan.open")}</Button>} />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200/80">
          {activeGoals.slice(0, 3).map((goal) => (
            <PlanItem
              key={goal.id}
              icon={<Target size={14} />}
              title={goal.title}
              meta={goal.weekStart ? t("patientProfile.plan.weekOf", { date: format(new Date(goal.weekStart), SHORT_DAY[locale], { locale: dateLocale }) }) : t("patientProfile.plan.focusGoal")}
            />
          ))}
          {activeExercises.slice(0, 3).map((item) => {
            const lastDone = item.completions.at(-1);
            return (
              <PlanItem
                key={item.id}
                icon={<Dumbbell size={14} />}
                title={item.exercise.title}
                meta={[
                  item.frequency,
                  t("patientProfile.plan.done", { count: item.completions.length }),
                  lastDone ? t("patientProfile.plan.lastDone", { time: formatDistanceToNowStrict(new Date(lastDone.completedAt), { addSuffix: true, locale: dateLocale }) }) : null,
                ].filter(Boolean).join(" · ")}
              />
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function PlanItem({ icon, title, meta }: { icon: ReactNode; title: string; meta: string }) {
  return (
    <li className="flex items-center gap-3 px-3 py-2.5">
      <span aria-hidden className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">{icon}</span>
      <span className="min-w-0">
        <span className="block truncate text-[13px] font-medium text-slate-900">{title}</span>
        <span className="block truncate text-xs text-slate-500">{meta}</span>
      </span>
    </li>
  );
}
