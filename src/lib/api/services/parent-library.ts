import { apiClient } from "@/lib/api/api-client";
import { queryString } from "@/lib/api/query";

export type ParentLibraryKind = "ACTION" | "VIDEO" | "ACTIVITY" | "ROOM" | "DOCUMENT" | "LINK" | "SCRIPT";
export type ParentLibraryCondition = "ADHD" | "BIPOLAR" | "PSYCHOSIS";
export type ParentLibraryStatus = "DRAFT" | "APPROVED" | "ARCHIVED";

export interface ParentLibraryItem {
  id: string;
  kind: ParentLibraryKind;
  condition: ParentLibraryCondition | null;
  tags: string[];
  titleEn: string;
  titleAr: string;
  summaryEn: string;
  summaryAr: string;
  url: string | null;
  status: ParentLibraryStatus;
  createdById: string | null;
  reviewedById: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ParentLibraryListFilters {
  status?: ParentLibraryStatus;
  kind?: ParentLibraryKind;
  q?: string;
}

export interface ParentLibraryList {
  data: ParentLibraryItem[];
  meta: { total: number; canApprove: boolean; tags: string[] };
}

export interface ParentLibraryItemInput {
  kind: ParentLibraryKind;
  condition: ParentLibraryCondition | null;
  tags: string[];
  titleEn: string;
  titleAr: string;
  summaryEn: string;
  summaryAr: string;
  url?: string | null;
}

const base = "/v1/psychologist/parent-library";
const send = <T>(path: string, method: "POST" | "PATCH", body: unknown) => apiClient<T>(path, { method, body: JSON.stringify(body) });

export const parentLibraryApi = {
  list: (filters: ParentLibraryListFilters) => apiClient<ParentLibraryList>(`${base}${queryString(filters)}`),
  get: (id: string) => apiClient<{ data: ParentLibraryItem }>(`${base}/${id}`),
  create: (input: ParentLibraryItemInput) => send<{ data: ParentLibraryItem }>(`${base}`, "POST", input),
  update: (id: string, input: Partial<ParentLibraryItemInput>) => send<{ data: ParentLibraryItem }>(`${base}/${id}`, "PATCH", input),
  setStatus: (id: string, status: ParentLibraryStatus, expectedUpdatedAt: string) =>
    send<{ data: ParentLibraryItem }>(`${base}/${id}/status`, "PATCH", { status, expectedUpdatedAt }),
};
