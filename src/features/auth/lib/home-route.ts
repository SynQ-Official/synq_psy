/** The screen a clinician lands on after sign-in. Coordinators have no clinical overview. */
export const homeRoute = (role?: string | null) => (role === "CARE_COORDINATOR" ? "/dashboard/sessions" : "/dashboard/overview");
