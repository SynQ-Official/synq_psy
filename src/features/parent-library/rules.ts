import type { ParentLibraryCondition, ParentLibraryItem, ParentLibraryItemInput, ParentLibraryKind } from "@/lib/api/services/parent-library";

export const MAX_TAGS = 12;
export const TITLE_MAX = 200;
export const SUMMARY_MAX = 2000;
const URL_KINDS: ReadonlyArray<ParentLibraryKind> = ["VIDEO", "DOCUMENT", "LINK"];

export type LibraryDraft = Omit<ParentLibraryItemInput, "condition" | "url"> & { condition: ParentLibraryCondition | null; url: string };
export type DraftField = keyof LibraryDraft;
export type DraftError = "required" | "titleMax" | "summaryMax" | "tagsMax" | "url";

/** VIDEO, DOCUMENT and LINK cannot be approved without a link. */
export const kindNeedsUrl = (kind: ParentLibraryKind) => URL_KINDS.includes(kind);

/** Approval is blocked when the kind needs a link and none is set. */
export const approvalBlockedByUrl = (item: { kind: ParentLibraryKind; url: string | null }) => kindNeedsUrl(item.kind) && !item.url;

export function isHttpsUrl(value: string): boolean {
  if (!value.startsWith("https://")) return false;
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

/** Client-side checks mirroring the backend contract. Returns only the fields that fail. */
export function validateDraft(draft: LibraryDraft): Partial<Record<DraftField, DraftError>> {
  const errors: Partial<Record<DraftField, DraftError>> = {};
  const texts = ["titleEn", "titleAr", "summaryEn", "summaryAr"] as const;
  for (const field of texts) {
    const length = draft[field].trim().length;
    if (!length) errors[field] = "required";
    else if (field.startsWith("title") && length > TITLE_MAX) errors[field] = "titleMax";
    else if (field.startsWith("summary") && length > SUMMARY_MAX) errors[field] = "summaryMax";
  }
  if (!draft.kind) errors.kind = "required";
  if (draft.tags.length > MAX_TAGS) errors.tags = "tagsMax";
  if (draft.url.trim() && !isHttpsUrl(draft.url.trim())) errors.url = "url";
  return errors;
}

/** Trimmed payload for the API: an empty link becomes null (cleared) and is never sent as an empty string. */
export function toPayload(draft: LibraryDraft): ParentLibraryItemInput {
  return {
    kind: draft.kind,
    condition: draft.condition,
    tags: draft.tags,
    titleEn: draft.titleEn.trim(),
    titleAr: draft.titleAr.trim(),
    summaryEn: draft.summaryEn.trim(),
    summaryAr: draft.summaryAr.trim(),
    url: draft.url.trim() || null,
  };
}

export const draftFromItem = (item: ParentLibraryItem): LibraryDraft => ({
  kind: item.kind,
  condition: item.condition,
  tags: item.tags,
  titleEn: item.titleEn,
  titleAr: item.titleAr,
  summaryEn: item.summaryEn,
  summaryAr: item.summaryAr,
  url: item.url ?? "",
});

/** Only the fields that differ from the original item, normalised like toPayload. Empty object when nothing changed. */
export function diffPayload(original: ParentLibraryItem, draft: LibraryDraft): Partial<ParentLibraryItemInput> {
  const before = toPayload(draftFromItem(original));
  const after = toPayload(draft);
  const changed: Partial<ParentLibraryItemInput> = {};
  for (const key of Object.keys(after) as Array<keyof ParentLibraryItemInput>) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) Object.assign(changed, { [key]: after[key] });
  }
  return changed;
}
