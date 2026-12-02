import { parentLibraryApi, type ParentLibraryKind, type ParentLibraryList, type ParentLibraryStatus } from "@/lib/api/services/parent-library";
import { ParentLibrary } from "@/features/parent-library/components/ParentLibrary";

const STATUSES: ParentLibraryStatus[] = ["DRAFT", "APPROVED", "ARCHIVED"];
const KINDS: ParentLibraryKind[] = ["ACTION", "VIDEO", "ACTIVITY", "ROOM", "DOCUMENT", "LINK", "SCRIPT"];

export default async function ParentLibraryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const status = STATUSES.find((s) => s === one(params.status)) ?? "DRAFT";
  const kind = KINDS.find((k) => k === one(params.kind));
  const q = one(params.q)?.trim().slice(0, 100) || undefined;
  let list: ParentLibraryList | null = null;
  try {
    list = await parentLibraryApi.list({ status, kind, q });
  } catch {
    list = null;
  }
  return <ParentLibrary items={list?.data ?? []} meta={list?.meta ?? null} filters={{ status, kind, q }} />;
}
