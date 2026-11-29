import { psychologistApi } from "@/lib/api/psychologist";
import { AssessmentsIndex } from "@/features/assessments/components/AssessmentsIndex";
import { requireRouteAccess } from "@/features/auth/lib/route-access";

export default async function AssessmentsPage() {
  await requireRouteAccess("/dashboard/assessments");
  // One request for the whole review queue (patients who share their diagnostics only).
  const queue = await psychologistApi.getAssessmentQueue(100);
  return <AssessmentsIndex queue={queue} />;
}
