"use server";

import { toResult } from "@/lib/api/action-result";
import { parentLibraryApi, type ParentLibraryItemInput, type ParentLibraryStatus } from "@/lib/api/services/parent-library";

// Results (not throws) so the backend's 400/403/409 reason reaches the clinician.
export const createLibraryItem = async (input: ParentLibraryItemInput) => toResult(() => parentLibraryApi.create(input));
export const updateLibraryItem = async (id: string, input: Partial<ParentLibraryItemInput>) => toResult(() => parentLibraryApi.update(id, input));
export const setLibraryItemStatus = async (id: string, status: ParentLibraryStatus, expectedUpdatedAt: string) =>
  toResult(() => parentLibraryApi.setStatus(id, status, expectedUpdatedAt));
