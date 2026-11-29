import { analyticsApi } from '@/lib/api/services/analytics';
import { authApi } from '@/lib/api/services/auth';
import { availabilityApi } from '@/lib/api/services/availability';
import { clinicalApi } from '@/lib/api/services/clinical';
import { invitationsApi } from '@/lib/api/services/invitations';
import { monitoringApi } from '@/lib/api/services/monitoring';
import { notesApi } from '@/lib/api/services/notes';
import { patientsApi } from '@/lib/api/services/patients';
import { profileApi } from '@/lib/api/services/profile';
import { sessionsApi } from '@/lib/api/services/sessions';

/**
 * Entry point of the clinician API. Request/response types live in `psychologist-types.ts`, the calls in
 * `services/<domain>.ts`; this file only composes them so existing `psychologistApi.*` and type imports keep working.
 * Server-only: every call reads the session cookies.
 */
export * from '@/lib/api/psychologist-types';
export * from '@/lib/api/analytics-types';

export const psychologistApi = {
    ...authApi,
    ...profileApi,
    ...patientsApi,
    ...clinicalApi,
    ...notesApi,
    ...monitoringApi,
    ...sessionsApi,
    ...availabilityApi,
    ...invitationsApi,
    ...analyticsApi,
};
