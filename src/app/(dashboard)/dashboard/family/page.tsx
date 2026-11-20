import { familyApi } from "@/lib/api/services/family";
import { FAMILY_VIEWS, type FamilyView } from "@/lib/api/family-types";
import { FamilyRequests } from "@/features/family/components/FamilyRequests";

export default async function FamilyAccessPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const view = FAMILY_VIEWS.find((v) => v.value === params.view)?.value ?? ("PENDING" satisfies FamilyView);
  const { data, meta } = await familyApi.listFamilyRequests();
  return <FamilyRequests requests={data} pending={meta.pending} view={view} />;
}
