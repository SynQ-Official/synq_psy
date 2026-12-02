import { psychologistApi } from "@/lib/api/psychologist";
import { AvailabilityView } from "@/features/clinical/components/AvailabilityView";

export default async function AvailabilityPage() {
  const { data } = await psychologistApi.getAvailability();
  return <AvailabilityView initial={data} />;
}
