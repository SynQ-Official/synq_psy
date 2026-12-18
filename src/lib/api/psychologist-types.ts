/** Request and response types of the clinician API, mirrored from the backend DTOs. Types only: no runtime code. */

export type ClinicianRole = 'PSYCHIATRIST' | 'PSYCHOLOGIST' | 'THERAPIST' | 'NURSE' | 'CARE_COORDINATOR';
export type PsychologistStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED' | 'DEACTIVATED';
export type PatientStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'BLOCKED';
export type TrafficLight = 'GREEN' | 'AMBER' | 'RED';
export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
export type AlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' | 'ESCALATED' | 'DISMISSED';
export type AlertResolution = 'GROUNDING_COMPLETED' | 'CONTACT_MADE' | 'UNRESOLVED' | 'FALSE_ALERT';
export type AssessmentStatus = 'ACTIVE' | 'COMPLETED' | 'ABANDONED' | 'EXPIRED' | 'BLOCKED';
export type AssessmentReviewStatus = 'DRAFT' | 'REVIEWED' | 'FOLLOW_UP_REQUIRED';
export type TherapySessionStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW' | 'PROPOSED';
export type TherapySessionType = 'INITIAL' | 'FOLLOW_UP' | 'REVIEW' | 'EMERGENCY';

export interface PsychologistRegisterDto {
    email: string;
    password: string;
    firstName: string;
    lastName: string;
    phone?: string;
    licenseNumber: string;
    authority: 'DOH_ABU_DHABI' | 'DHA' | 'MOHAP' | 'OTHER';
    authorityName?: string;
    clinicalRole?: ClinicianRole;
    termsAccepted: boolean;
    safetyAlertsAccepted: boolean;
    monitoringNoticeAccepted: boolean;
}

export interface PsychologistRegistrationResponse {
    message: string;
    psychologistId: string;
    status: PsychologistStatus;
    licenseStatus: string;
}

export interface PsychologistLoginDto {
    email: string;
    password: string;
}

export interface UpdatePsychologistDto {
    firstName?: string;
    lastName?: string;
    phone?: string;
    specialties?: string[];
    avatarUrl?: string;
}

export interface PatientListQueryDto {
    page?: number;
    limit?: number;
    search?: string;
    status?: PatientStatus;
    sortBy?: 'lastActivityAt' | 'lastAssessmentAt' | 'nickname' | 'createdAt';
    sortOrder?: 'asc' | 'desc';
}

export interface AssessmentListQueryDto {
    page?: number;
    limit?: number;
    status?: AssessmentStatus;
}

export interface PatientDateRangeQueryDto {
    from?: string;
    to?: string;
}

export interface JournalListQueryDto extends PatientDateRangeQueryDto {
    page?: number;
    limit?: number;
}

export interface SessionListQueryDto extends PatientDateRangeQueryDto {
    status?: TherapySessionStatus;
    /** Restrict to one patient (the patient record). */
    patientId?: string;
    /** `desc` returns the most recent and upcoming sessions first, so a cap never hides them. */
    order?: 'asc' | 'desc';
    page?: number;
    limit?: number;
}

export interface AssessmentReviewDto {
    summary: string;
    observations?: string[];
    followUp?: string;
    status?: AssessmentReviewStatus;
}

export interface CreateNoteDto {
    title?: string;
    content: string;
    weeklyReportId?: string;
}

export interface UpdateNoteDto {
    title?: string;
    content?: string;
}

export interface CreateSessionDto {
    patientId: string;
    scheduledAt: string;
    durationMinutes?: number;
    type?: TherapySessionType;
    notes?: string;
}

export interface UpdateSessionDto {
    scheduledAt?: string;
    durationMinutes?: number;
    status?: TherapySessionStatus;
    notes?: string;
}

export interface CompleteSessionDto {
    summary: string;
    followUpRequired?: boolean;
    followUpDate?: string;
}

export interface PsychologistAuthUser {
    id: string;
    email: string;
    firstName: string | null;
    lastName: string | null;
    role: ClinicianRole;
    clinicalRole: ClinicianRole;
}

export interface PsychologistAuthResponse {
    access_token: string;
    refresh_token?: string;
    user: PsychologistAuthUser;
}

export interface TwoFactorEnrollment {
    secret: string;
    otpauth_url: string;
    qr_code: string;
}

export interface PsychologistConfirmResponse {
    is2FAEnabled: boolean;
    backup_codes: string[];
    access_token: string;
    user: PsychologistAuthUser;
}

/** Password login either opens a session or yields a short-lived 2FA token. */
export type PsychologistLoginResponse =
    | PsychologistAuthResponse
    | { requires_2fa: true; temp_token: string }
    | { requires_2fa_setup: true; setup_token: string };

export interface PsychologistProfile {
    id: string;
    firstName: string | null;
    lastName: string | null;
    email: string;
    phone: string | null;
    specialties: string[];
    status: PsychologistStatus;
    role: ClinicianRole;
    clinicalRole: ClinicianRole;
    avatarUrl: string | null;
    clinic: { id: string; name: string; country: string; emergencyNumber: string | null } | null;
    license: { status: string; authority: string; authorityName: string | null; expiresAt: string | null } | null;
    termsAcceptedAt: string | null;
    termsVersion: string | null;
    isClinicAdmin: boolean;
    is2FAEnabled: boolean;
    createdAt: string;
}

export interface CaseloadQuery {
    sort?: 'risk' | 'drift';
    trafficLight?: TrafficLight;
    role?: ClinicianRole | 'ALL';
    search?: string;
    page?: number;
    limit?: number;
}

export interface CaseloadItem {
    id: string;
    patientCode: string;
    firstName: string;
    lastName: string | null;
    lastActivityAt: string | null;
    /** null when the patient does not share mood and sleep with you. */
    trafficLight: TrafficLight | null;
    previousTrafficLight: TrafficLight | null;
    /** null when the patient does not share mood and sleep with you. */
    riskLevel: RiskLevel | null;
    driftScore: number | null;
    driftLevel: RiskLevel | null;
    openAlertCount: number;
    trend: string;
    alerts: Array<{
        id: string;
        severity: RiskLevel;
        status: AlertStatus;
        type: string;
        title: string;
        triggeredAt: string;
    }>;
}

export interface ClinicalAlert {
    id: string;
    userId: string;
    type: string;
    severity: RiskLevel;
    status: AlertStatus;
    title: string;
    description: string | null;
    context: Record<string, unknown> | null;
    triggeredAt: string;
    acknowledgedAt: string | null;
    resolvedAt: string | null;
    resolution: AlertResolution | null;
    resolutionNote: string | null;
    escalationLevel: number;
    patientCode?: string;
    patientName?: string;
}

export interface AlertQuery {
    status?: AlertStatus;
    severity?: RiskLevel;
    patientId?: string;
    page?: number;
    limit?: number;
}

export interface WeeklyReport {
    id: string;
    userId: string;
    user?: { id: string; patientNumber: number; nickname: string };
    weekStart: string;
    weekEnd: string;
    status: string;
    /** null when the patient does not share mood and sleep with you. */
    trafficLight: TrafficLight | null;
    previousTrafficLight: TrafficLight | null;
    headline: string | null;
    metrics: Record<string, unknown>;
    clinicianContent: Record<string, unknown>;
    patientContent: Record<string, unknown>;
    discussionPoints: string[];
    patientNote: string | null;
    clinicianNote: string | null;
    acknowledgedAt: string | null;
    releasedToPatientAt: string | null;
    reminderSentAt: string | null;
    escalatedAt: string | null;
    acknowledgedBy?: { id: string; firstName: string; lastName: string; clinicalRole: ClinicianRole } | null;
    notes?: { id: string; title: string | null; content: string; createdAt: string }[];
    /** Clinician-note versions, oldest first. Only the single-report endpoint sends it. */
    noteHistory?: { note: string; createdAt: string | null; author: { firstName: string; lastName: string } | null }[];
}

/** Comfort sounds for one patient. `required` is true on the psychosis track: the patient sees nothing until `active`. */
export interface AmbienceStatus {
    track: 'ADHD' | 'BIPOLAR' | 'SCHIZOPHRENIA' | 'UNSPECIFIED';
    /** False when the patient's track has no comfort sounds at all: there is nothing to switch. */
    available: boolean;
    /** Whether the sounds are on before the clinician touches the switch (ADHD and bipolar), off for psychosis. */
    defaultActive: boolean;
    required: boolean;
    active: boolean;
    updatedAt: string | null;
}

/**
 * The last 30 days of the patient's comfort sounds. Health data: shown to the patient's own clinician only, and only while
 * the patient shares it; otherwise the API sends `shared: false` and nothing else.
 */
export type AmbienceSummary =
    | { shared: false }
    | { shared: true; days: number; sessions: number; averageDurationSec: number | null; answers: { better: number; same: number; worse: number } };

export interface ConsentResponse {
    assignmentId: string;
    status: string;
    consentedAt: string | null;
    categories: {
        diagnostics: boolean;
        mood: boolean;
        sleep: boolean;
        medication: boolean;
        exercises: boolean;
        ambiences: boolean;
        journal: string;
    };
    safetyAlertsConsentAt: string | null;
    monitoringNoticeAckAt: string | null;
}

export interface ThresholdItem {
    id?: string;
    metric: 'DRIFT_SCORE' | 'SLEEP_HOURS_DROP' | 'CHECKIN_MISSED_DAYS' | 'MOOD_LOW' | 'ANXIETY_HIGH' | 'MEDICATION_MISSED_DOSES';
    value: number;
    windowDays: number;
    severity: RiskLevel;
    isActive: boolean;
}

export interface RelapseSignature {
    id: string;
    userId: string;
    label: string;
    description: string | null;
    metric: string | null;
    keywords: string[];
    source: 'PATIENT' | 'CLINICIAN' | 'MIRA';
    isActive: boolean;
    hits?: Array<{ id: string; detectedAt: string; evidence: Record<string, unknown> | null }>;
}

/** What the API accepts when creating or changing a relapse signature (never the server-managed id, user or hits). */
export type RelapseSignatureInput = Partial<Pick<RelapseSignature, 'label' | 'description' | 'metric' | 'keywords' | 'source' | 'isActive'>>;

export interface Medication {
    id: string;
    userId: string;
    name: string;
    dosage: string | null;
    frequency: string | null;
    instructions: string | null;
    startDate: string;
    endDate: string | null;
    isActive: boolean;
}

/** What the API accepts when changing a medication (never the server-managed id or user). */
export type MedicationInput = Partial<Pick<Medication, 'name' | 'dosage' | 'frequency' | 'instructions' | 'startDate' | 'endDate' | 'isActive'>>;

/** The clinician's written instructions in the patient's safety plan (shown on the patient's crisis screen). */
export interface SafetyPlanInstructions {
    instructions: string | null;
    instructionsUpdatedAt: string | null;
}

export interface TimelineEvent {
    id: string;
    userId: string;
    type: string;
    title: string;
    details: Record<string, unknown> | null;
    occurredAt: string;
    medicationId: string | null;
    createdById: string | null;
}

export interface SecureMessage {
    id: string;
    senderRole: 'PATIENT' | 'CLINICIAN' | 'SYSTEM';
    content: string;
    isUrgent: boolean;
    readAt: string | null;
    createdAt: string;
}

export interface SecureMessagesResponse {
    emergencyNotice: { clinicName: string | null; emergencyNumber: string | null; message: string };
    data: SecureMessage[];
}

export interface CoverageShift {
    id: string;
    type: 'ON_CALL' | 'LEAVE_COVER';
    startsAt: string;
    endsAt: string;
    covering: { id: string; firstName: string; lastName: string };
    absent: { id: string; firstName: string; lastName: string } | null;
    /** Server view of "now": the shift is in effect. */
    active?: boolean;
    /** Why this shift is on my screen: I cover, I am covered, or it is my clinic's rota. */
    role?: 'COVERING' | 'COVERED' | 'CLINIC';
}

export interface Colleague {
    id: string;
    firstName: string;
    lastName: string;
    clinicalRole: ClinicianRole;
}

export type AssignmentRequestView = 'AWAITING_ME' | 'AWAITING_PATIENT' | 'DECLINED';
export type AssignmentRequestStage = 'AWAITING_ME' | 'AWAITING_PATIENT' | 'ACTIVE' | 'DECLINED';

/** Before the care relationship exists a clinician sees who the patient is, never anything clinical. */
export interface AssignmentRequest {
    assignmentId: string;
    stage: AssignmentRequestStage;
    isPrimary: boolean;
    requestedAt: string;
    respondedAt: string | null;
    declineReason: string | null;
    requestedByPatientAt: string | null;
    patient: {
        id: string;
        patientCode: string;
        nickname: string;
        preferredLanguage: string;
        age: number | null;
        memberSince: string;
    };
}

export interface AssignmentRequestList {
    data: AssignmentRequest[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
    /** Requests waiting for my answer, whatever view is open. */
    awaitingMe: number;
}

export type Trend = 'IMPROVING' | 'STABLE' | 'DECLINING' | 'NO_DATA';

export interface MonthlyPatientRow {
    patientId: string;
    patientCode: string;
    nickname: string;
    isPrimary: boolean;
    /** True when I see this patient because I cover their clinician. */
    covered: boolean;
    trafficLight: TrafficLight | null;
    riskLevel: RiskLevel | null;
    openAlerts: number;
    daysCheckedIn: number;
    completionPct: number;
    lastCheckinAt: string | null;
    averages: { mood: number | null; energy: number | null; focus: number | null; sleepHours: number | null };
    previousMood: number | null;
    moodDelta: number | null;
    trend: Trend;
    goals: { done: number; partial: number; missed: number; total: number; achievedPct: number | null };
    journalShared: boolean;
    needsAttention: boolean;
}

export interface MonthlyOverview {
    period: { year: number; month: number; from: string; to: string; elapsedDays: number };
    summary: {
        patients: number;
        sharingMood: number;
        notSharing: number;
        withCheckins: number;
        silent: number;
        improving: number;
        declining: number;
        needingAttention: number;
        averageMood: number | null;
        averageCompletionPct: number | null;
    };
    patients: MonthlyPatientRow[];
}

export interface ExerciseCatalogItem {
    id: string;
    title: string;
    type: string;
    durationMinutes: number | null;
}

export interface ExerciseAssignment {
    id: string;
    exerciseId: string;
    status: string;
    frequency: string | null;
    note: string | null;
    startsAt: string;
    endsAt: string | null;
    exercise: { id: string; title: string; type: string; durationMinutes: number | null };
    completions: Array<{ id: string; completedAt: string; durationSeconds: number | null; hrvBeforeMs: number | null; hrvAfterMs: number | null }>;
}

export interface FocusGoal {
    id: string;
    title: string;
    description: string | null;
    status: string;
    weekStart: string | null;
}

export interface ConfirmedDiagnosis {
    id: string;
    diagnosis: string | null;
    diagnosisLabel: string | null;
    status: string;
    isCurrent: boolean;
    notes: string | null;
    confirmedAt: string;
}

/** One mood / energy / focus / sleep block of the monthly check-in report (the longitudinal engine's DailyReport). */
export interface MonthlyMetricBlock {
    n: number;
    mean: number | null;
    min: number | null;
    max: number | null;
    delta_vs_baseline: number | null;
    trend: { status: string; against: 'previous_week' | 'rest_of_month' };
    lower_days: number;
    higher_days?: number;
    sustained: { start: string; end: string; length: number } | null;
    sustained_high?: { start: string; end: string; length: number } | null;
}

/** The monthly check-in report the patient sees, read by the clinician (only the fields the portal shows). */
export interface MonthlyCheckinReport {
    period: { start: string; end: string; days: number };
    availability: { checkins: number; days: number; rate: number };
    status: 'ok' | 'insufficient_data';
    goals: { created: number; completed: number; partial: number; missed: number; completion_rate: number | null };
    /** Sleep is null when the patient does not share it. */
    metrics: Record<'mood' | 'energy' | 'focus', MonthlyMetricBlock> & { sleep: MonthlyMetricBlock | null };
    elevated_short_sleep?: { start: string; end: string; length: number } | null;
    data_limitations: string[];
}

export interface LifeChartResponse {
    period: { from: string; to: string };
    /** Daily check-ins on the patient's own 1-5 scale; sleep is null when the patient does not share it. */
    /** Focus is null on a check-in made without it (the patient's repair path): shown as not answered, never 0. */
    /** A field the patient does not share comes back null. */
    checkins: Array<{ date: string; mood: number | null; energy: number | null; focus: number | null; sleepHours: number | null }>;
    driftScores: Array<{ score: number; level: RiskLevel; components: Record<string, unknown> | null; computedAt: string }>;
    sessions: Array<{ id: string; scheduledAt: string; status: string; type: string }>;
    notShared: string[];
}

export interface DashboardResponse {
    stats: {
        totalPatients: number;
        activePatients: number;
        pendingAssessments: number;
        /** Patient requests from the admin team that wait for this clinician's answer. */
        pendingRequests?: number;
        upcomingSessions: number;
    };
    recentPatients: Array<{
        id: string;
        firstName: string;
        lastName: string | null;
        lastActivityAt: string | null;
        status: PatientStatus;
    }>;
    pendingItems: Array<{
        type: 'ASSESSMENT_REVIEW';
        patientId: string;
        assessmentId: string;
        createdAt: string;
    }>;
    upcomingSessions: Array<{
        id: string;
        patientId: string;
        scheduledAt: string;
        status: TherapySessionStatus;
    }>;
}

export interface PaginatedResponse<T> {
    data: T[];
    meta: { page: number; limit: number; total: number; totalPages: number };
}

export interface PatientSharing {
    diagnostics: boolean;
    mood: boolean;
    sleep: boolean;
    medication: boolean;
    exercises: boolean;
    ambiences: boolean;
    journal: 'NONE' | 'FLAGGED_EXCERPTS' | 'FULL' | string;
}

export interface PatientListItem {
    id: string;
    patientCode: string;
    firstName: string;
    lastName: string | null;
    dateOfBirth: string | null;
    status: PatientStatus;
    lastActivityAt: string | null;
    lastAssessmentAt: string | null;
    assignedAt?: string;
    isPrimary?: boolean;
    /** Null when the patient does not share mood data. */
    trafficLight?: TrafficLight | null;
    riskLevel?: RiskLevel | null;
    openAlerts?: number;
    lastCheckinAt?: string | null;
    checkinCompletion7d?: number | null;
    sharing?: PatientSharing;
}

export interface PatientDetailResponse {
    patient: {
        id: string;
        patientCode: string;
        firstName: string;
        lastName: string | null;
        dateOfBirth: string | null;
        preferredLanguage: string;
        status: PatientStatus;
        createdAt: string;
    };
    careContext: {
        assignedAt: string;
        consentedAt: string | null;
        isPrimary: boolean;
        /** Care pathway set by a clinician (not a diagnosis); null until one is assigned. */
        assignedTrack: 'ADHD' | 'BIPOLAR' | 'SCHIZOPHRENIA' | null;
        assignedTrackAt: string | null;
        /** The 30-day confirmation lapsed: shared data is withheld until the patient confirms again. */
        sharingReconfirmRequired?: boolean;
        /** What the patient agreed to share with this clinician. Absent on older responses. */
        sharing?: PatientSharing;
        lastSessionAt: string | null;
        nextSessionAt: string | null;
    };
    recentActivity: Array<{
        type: 'ASSESSMENT_COMPLETED';
        assessmentId: string;
        createdAt: string | null;
        orientation: string | null;
        riskLevel: string | null;
    }>;
}

export interface JournalEntry {
    id: string;
    createdAt: string;
    /** Clinicians only receive the feeling: never the patient's written text or tags. */
    mood: number | null;
    emotions?: string[];
    /** Present on FLAGGED_EXCERPTS sharing only. */
    excerptId?: string;
    source?: string;
}

export interface AssessmentListItem {
    id: string;
    type: 'MIRA_DIAGNOSTIC';
    status: AssessmentStatus;
    language: string;
    startedAt: string;
    completedAt: string | null;
    reviewStatus: AssessmentReviewStatus | 'PENDING';
}

export interface MiraObservedPattern {
    label?: string;
    value?: string | number | boolean | null;
    description?: string;
}

export interface AssessmentDetailResponse {
    id: string;
    type: 'MIRA_DIAGNOSTIC';
    status: AssessmentStatus;
    language: string;
    stage: string;
    startedAt: string;
    completedAt: string | null;
    orientation: string | null;
    riskLevel: string | null;
    confidence: number | null;
    clinicalSummary: {
        label: string;
        orientation: string | null;
        riskLevel: string | null;
        confidence: number | null;
        observedPatterns: unknown[];
        aiSummary: string | null;
        responseCount: number;
    };
    aiAnalysis: {
        agent: 'MIRA';
        label: string;
        summary: string | null;
        observedPatterns: MiraObservedPattern[];
    };
    professionalReview: ProfessionalReview | null;
}

export interface ProfessionalReview {
    id: string;
    summary: string;
    observations: string[];
    followUp: string | null;
    status: AssessmentReviewStatus;
    reviewedAt: string | null;
    createdAt: string;
    updatedAt: string;
}

export interface PsychologistNote {
    id: string;
    title: string | null;
    content: string;
    createdAt: string;
    updatedAt?: string;
    /** True when a colleague wrote it while this clinician covers them: read only here (MP-05). */
    readOnly?: boolean;
}

export interface SessionListItem {
    id: string;
    patientId: string;
    patientName: string;
    scheduledAt: string;
    durationMinutes: number;
    status: TherapySessionStatus;
    type: TherapySessionType;
}

export interface SessionDetailResponse {
    id: string;
    patient: { id: string; patientCode: string; name: string };
    scheduledAt: string;
    durationMinutes: number;
    type: TherapySessionType;
    status: TherapySessionStatus;
    notes: string | null;
    summary: string | null;
    followUpRequired: boolean;
    followUpDate: string | null;
    completedAt: string | null;
}

export type NotificationReferenceKind = 'CLINICAL_ALERT' | 'WEEKLY_REPORT' | 'PATIENT_MESSAGE' | 'ASSIGNMENT_REQUEST' | 'PATIENT' | 'SESSION' | 'COVERAGE' | 'LICENSE';

/** The record a notification is about; the app decides which page shows it (see notification-links). */
export interface NotificationReference {
    kind: NotificationReferenceKind;
    id: string;
    patientId?: string;
}

export interface PsychologistNotification {
    id: string;
    type: string;
    title: string;
    message?: string;
    priority?: 'NORMAL' | 'HIGH' | 'URGENT';
    data?: Record<string, unknown> | null;
    reference?: NotificationReference | null;
    read: boolean;
    createdAt: string;
}

export interface PatientRef {
    id: string;
    patientCode: string;
    firstName: string;
    lastName: string | null;
    status: PatientStatus;
}

export interface NotesOverview {
    patients: Array<PatientRef & { noteCount: number; lastNoteAt: string | null }>;
    notes: Array<PsychologistNote & { patient: PatientRef }>;
}

export interface AssessmentQueue {
    data: Array<AssessmentListItem & { patient: PatientRef }>;
    meta: { total: number; limit: number };
}

export type AvailabilityPeriodKind = 'AVAILABLE' | 'UNAVAILABLE' | 'LEAVE' | 'TRAVEL';

/** Weekly window; `weekday` is ISO (1 = Monday … 7 = Sunday), times are "HH:MM" local to `timezone`. */
export interface AvailabilityRule {
    id: string;
    weekday: number;
    startTime: string;
    endTime: string;
    timezone: string;
    validFrom: string | null;
    validUntil: string | null;
}

export type AvailabilityRuleInput = Omit<AvailabilityRule, 'id' | 'validFrom' | 'validUntil'> & { validFrom?: string; validUntil?: string };

export interface AvailabilityPeriod {
    id: string;
    kind: AvailabilityPeriodKind;
    startsAt: string;
    endsAt: string;
    timezone: string;
    note: string | null;
    cancelledAt: string | null;
}

export interface AvailabilityPeriodInput {
    kind: AvailabilityPeriodKind;
    startsAt: string;
    endsAt: string;
    timezone: string;
    note?: string;
    /** Required to create an absence over scheduled sessions; otherwise the API answers 409 `AFFECTS_SESSIONS`. */
    acknowledgeAffectedSessions?: boolean;
}

export type AvailabilityPeriodUpdate = Partial<Omit<AvailabilityPeriodInput, 'kind'>>;

export interface AvailabilityView {
    data: {
        rules: AvailabilityRule[];
        periods: AvailabilityPeriod[];
        current: { available: boolean; absence: AvailabilityPeriod | null };
    };
}

/** Created or moved period, plus the sessions it overlaps (only possible once acknowledged). */
export type AvailabilityPeriodResult = AvailabilityPeriod & { affectedSessions: string[] };

/** The three tracks a clinician can set (SCHIZOPHRENIA is the stored id of the psychosis track). */
export type ClinicalTrack = 'ADHD' | 'BIPOLAR' | 'SCHIZOPHRENIA';
export type PatientLanguage = 'EN' | 'AR';
export type PatientGender = 'MALE' | 'FEMALE' | 'NON_BINARY' | 'OTHER';

/** `POST /psychologist/patients` (Flow A): the account is created now; the clinician is always the authenticated one. */
export interface CreatePatientDto {
    email: string;
    nickname?: string;
    language?: PatientLanguage;
    phoneNumber?: string;
    birthDate: string;
    gender?: PatientGender;
    country?: string;
    track?: ClinicalTrack;
}

export interface CreatePatientResponse {
    patient: { id: string; patientNumber: number; nickname: string; email: string };
    assignmentId: string;
    stage: 'AWAITING_PATIENT';
    track: ClinicalTrack | null;
    activation: { method: 'TEMPORARY_PASSWORD_EMAIL'; delivered: boolean; expiresAt: string };
}

/** `POST /psychologist/invitations` (Flow B): only an invitation exists until the patient accepts it. */
export interface CreateInvitationDto {
    email: string;
    language?: PatientLanguage;
    track?: ClinicalTrack;
}

export interface CreateInvitationResponse {
    invitationId: string;
    email: string;
    expiresAt: string;
    delivered: boolean;
}

/** Licence review of a clinician whose licence was rejected (`POST /auth/psychologist/license/status`). */
export interface LicenseStatus {
    firstName: string;
    licenseNumber: string;
    rejectionReason: string | null;
    rejectedAt: string | null;
}

export interface LicenseResubmitDto {
    license_token: string;
    licenseNumber: string;
    note?: string;
}

export interface LicenseResubmitResponse {
    status: 'PENDING';
}

export type PatientInvitationStatus = 'pending' | 'expired' | 'accepted' | 'revoked';
export type PatientInvitationFilter = PatientInvitationStatus | 'all';

/** One row of `GET /psychologist/invitations`. */
export interface PatientInvitation {
    id: string;
    email: string;
    track: ClinicalTrack | null;
    status: PatientInvitationStatus;
    expiresAt: string;
    createdAt: string;
    acceptedAt: string | null;
    revokedAt: string | null;
}

export interface ResendInvitationResponse {
    invitationId: string;
    email: string;
    expiresAt: string;
    delivered: boolean;
}

export interface RevokeInvitationResponse {
    invitationId: string;
    revokedAt: string;
}

/**
 * Lumina insights (P2.09): longitudinal figures from the patient's own data, each with its observation count, window and
 * uncertainty. Sections appear only while the patient shares that data. Never text (no journal content, nothing from Mira).
 */
export type InsightRating = "USEFUL" | "NOT_USEFUL" | "INCORRECT";
export type InsightUncertainty = "low" | "moderate" | "high";
export type InsightSource = { module: string; provenance: "PATIENT" };

export type LuminaInsight =
    | { key: string; kind: "trend"; metric: "mood" | "energy" | "focus" | "sleepHours"; mean7d: number | null; mean30d: number | null; delta: number | null;
        direction: "up" | "down" | "stable" | "insufficient"; observations7d: number; observations30d: number; uncertainty: InsightUncertainty; sources: InsightSource[] }
    | { key: string; kind: "signals"; signals: { signal: string; days: number }[]; analyses30d: number; uncertainty: InsightUncertainty; sources: InsightSource[] }
    | { key: string; kind: "engagement"; completions7d: number; completions30d: number; usefulnessAvg: number | null; ratings30d: number; uncertainty: InsightUncertainty; sources: InsightSource[] };

export interface LuminaInsights {
    label: string;
    ruleSetVersion: string;
    generatedAt: string;
    track: "ADHD" | "BIPOLAR" | "SCHIZOPHRENIA" | "UNSPECIFIED";
    provenance: "PATIENT";
    sufficiency: "insufficient" | "partial" | "ok";
    safetySignal: boolean;
    sharing: { sleep: boolean; journal: boolean; activities: boolean };
    insights: LuminaInsight[];
    myRatings: Record<string, { rating: InsightRating; at: string }>;
}
