import { psychologistApi } from "@/lib/api/psychologist";
import { AlertsCenter } from "@/features/dashboard/components/AlertsCenter";
import { requireRouteAccess } from "@/features/auth/lib/route-access";

const STATUSES = ["OPEN", "ACKNOWLEDGED", "ESCALATED", "RESOLVED"] as const;

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ status?: string; alert?: string; page?: string }> }) {
  await requireRouteAccess("/dashboard/alerts");
  const params = await searchParams;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const alerts = await psychologistApi.listAlerts({ limit: 50, page });
  const initialStatus = STATUSES.find((value) => value === params.status) ?? "ALL";
  return <AlertsCenter initialData={alerts} initialStatus={initialStatus} initialAlertId={params.alert} />;
}
