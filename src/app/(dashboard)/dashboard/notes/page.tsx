import { psychologistApi } from "@/lib/api/psychologist";
import { NotesWorkspace } from "@/features/notes/components/NotesWorkspace";
import { requireRouteAccess } from "@/features/auth/lib/route-access";

export default async function NotesPage() {
  await requireRouteAccess("/dashboard/notes");
  // One request: the latest notes plus per-patient documentation coverage.
  const overview = await psychologistApi.getNotesOverview(100);
  return <NotesWorkspace overview={overview} />;
}
