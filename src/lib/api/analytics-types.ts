import type { ClinicianRole, RiskLevel, TherapySessionStatus, TherapySessionType } from "@/lib/api/psychologist-types";

/**
 * Contract of the server-side analytics behind /dashboard/overview (synq_backend PsychologistAnalyticsService).
 * Everything is computed on the server over the full caseload — no capped lists — and respects sharing consent.
 */

/** A patient/family count that may be hidden: 1–4 becomes `{ value: null, suppressed: true }` (small-cell rule). 0 stays 0. */
export type Suppressible = { value: number | null; suppressed: boolean };

export const MIN_CELL_SIZE = 5;

export type CrisisItem = {
  alertId: string;
  patientId: string;
  patientCode: string;
  firstName: string;
  severity: RiskLevel;
  status: "OPEN" | "ACKNOWLEDGED" | "ESCALATED";
  triggeredAt: string;
  /** null when no SLA applies; the UI then shows elapsed time instead of a countdown. */
  slaDeadline: string | null;
};

/**
 * SUMMARY_READY: ≥ 7 check-ins in the last 14 days. NO_RECENT_CHECKIN: none in the last 7 days (or never).
 * PARTIAL: anything in between. NOT_SHARED: the patient does not share check-in data with me; no readiness can be shown.
 */
export type SessionReadiness = "SUMMARY_READY" | "PARTIAL" | "NO_RECENT_CHECKIN" | "NOT_SHARED";

export type TodaySession = {
  id: string;
  patientId: string;
  patientCode: string;
  firstName: string;
  scheduledAt: string;
  durationMinutes: number;
  type: TherapySessionType;
  status: TherapySessionStatus;
  readiness: SessionReadiness;
  checkIns14d: number;
  lastCheckInAt: string | null;
};

export type TrendDay = {
  /** YYYY-MM-DD in the analytics timezone. */
  date: string;
  /** Caseload averages of self-reported check-ins (1–10 scales; sleep in hours). null when no shared value that day. */
  mood: number | null;
  energy: number | null;
  focus: number | null;
  sleepHours: number | null;
  responses: number;
};

export type TrackKey = "ADHD" | "BIPOLAR" | "SCHIZOPHRENIA" | "ORIENTATION_PENDING";

export interface AnalyticsSummary {
  generatedAt: string;
  /** IANA zone used for "today" and trend days: the clinic's timezone, else UTC. */
  timezone: string;
  today: {
    /** Crisis-level alerts (type CRISIS or severity CRITICAL) still open, on patients I follow or cover. Soonest SLA first. */
    crises: CrisisItem[];
    /** Today's sessions (not cancelled), in time order. */
    sessions: TodaySession[];
    queue: {
      /** Patient assignments proposed to me and awaiting my answer. */
      patientRequests: number;
      /** Family access requests addressed to me, PENDING_REVIEW. */
      familyRequests: number;
      /** Completed Mira orientations shared with me that I have not reviewed. */
      orientationsToReview: number;
      /** My sessions completed in the last 30 days with no note and no summary. */
      notesToComplete: number;
    };
  };
  caseload: {
    activePatients: number;
    activeFamilies: number;
    /** Share of active patients with ≥ 1 check-in in the last 7 days; previousRate covers days 8–14. 0–1, null when no patient.
     * Computed only over patients sharing mood or sleep data (eligible = those patients). */
    weeklyEngagement: { rate: number | null; previousRate: number | null; engaged: number; eligible: number };
    /** Active patients without a check-in for more than 7 days (or never), computed only over patients sharing mood or sleep data.
     * `patients`: the 5 longest silent. */
    silent: { count: number; thresholdDays: number; patients: Array<{ id: string; patientCode: string; firstName: string; lastCheckInAt: string | null }> };
    /** Median minutes from alert trigger to acknowledgement, alerts on my patients acknowledged in the last 30 days. */
    alertResponse: { medianMinutes: number | null; sample: number; windowDays: number };
    /** Care path per active patient: clinician-assigned track, else Mira orientation, else ORIENTATION_PENDING. */
    tracks: Record<TrackKey, number>;
    /** Daily caseload averages over 14 days. Mood/energy/focus only from patients sharing mood data; sleep only from those sharing sleep data. */
    trends: { windowDays: number; contributors: number; days: TrendDay[] };
  };
}

export interface ClinicAnalytics {
  generatedAt: string;
  clinic: { id: string; name: string; timezone: string };
  minCellSize: number;
  team: Array<{
    clinicianId: string;
    name: string;
    role: ClinicianRole;
    activePatients: Suppressible;
    activeFamilies: Suppressible;
    sessionsNext7d: number;
    openCrises: Suppressible;
    /** ABSENT when an UNAVAILABLE/LEAVE/TRAVEL period covers now. */
    availability: "AVAILABLE" | "ABSENT";
  }>;
  /** Absences starting or running in the next 14 days. covered: an on-call/cover shift for that clinician overlaps it. */
  absences: Array<{ clinicianId: string; name: string; kind: "UNAVAILABLE" | "LEAVE" | "TRAVEL"; startsAt: string; endsAt: string; covered: boolean }>;
  /** Crisis-level alerts triggered in the last 30 days on the clinic's patients. rate/median are null when total < minCellSize. */
  crisisSla: { windowDays: number; total: Suppressible; withinSla: Suppressible; rate: number | null; medianAckMinutes: number | null };
  engagement: { activePatients: Suppressible; weeklyEngagementRate: number | null };
  families: { active: Suppressible; pendingReview: Suppressible; suspended: Suppressible };
}
