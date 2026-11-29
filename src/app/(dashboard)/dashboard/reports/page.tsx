import { psychologistApi } from "@/lib/api/psychologist";
import { WeeklyReports } from "@/features/reports/components/WeeklyReports";
import { requireRouteAccess } from "@/features/auth/lib/route-access";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ report?: string }> }) {
  await requireRouteAccess("/dashboard/reports");
  const [{ report }, reports] = await Promise.all([searchParams, psychologistApi.listWeeklyReports()]);
  return <WeeklyReports initialReports={reports} initialReportId={report} />;
}
