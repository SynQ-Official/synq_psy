import { describe, expect, it } from "vitest";
import { approvalBlockedByUrl, diffPayload, draftFromItem, kindNeedsUrl, toPayload, validateDraft, type LibraryDraft } from "@/features/parent-library/rules";
import type { ParentLibraryItem } from "@/lib/api/services/parent-library";

const draft = (patch: Partial<LibraryDraft> = {}): LibraryDraft => ({
  kind: "ACTION", condition: null, tags: [], titleEn: "Sleep routine", titleAr: "روتين النوم", summaryEn: "Short summary", summaryAr: "ملخص", url: "", ...patch,
});

describe("parent library rules", () => {
  it("requires a link for VIDEO, DOCUMENT and LINK only", () => {
    expect(["VIDEO", "DOCUMENT", "LINK"].map((k) => kindNeedsUrl(k as LibraryDraft["kind"]))).toEqual([true, true, true]);
    expect(kindNeedsUrl("ACTION")).toBe(false);
    expect(approvalBlockedByUrl({ kind: "LINK", url: null })).toBe(true);
    expect(approvalBlockedByUrl({ kind: "LINK", url: "https://example.org" })).toBe(false);
    expect(approvalBlockedByUrl({ kind: "ROOM", url: null })).toBe(false);
  });

  it("accepts a valid draft and flags required texts, limits and non-https links", () => {
    expect(validateDraft(draft())).toEqual({});
    expect(validateDraft(draft({ titleEn: "  ", summaryAr: "" }))).toEqual({ titleEn: "required", summaryAr: "required" });
    expect(validateDraft(draft({ titleAr: "x".repeat(201) })).titleAr).toBe("titleMax");
    expect(validateDraft(draft({ summaryEn: "x".repeat(2001) })).summaryEn).toBe("summaryMax");
    expect(validateDraft(draft({ url: "http://example.org" })).url).toBe("url");
    expect(validateDraft(draft({ url: "https://" })).url).toBe("url");
    expect(validateDraft(draft({ tags: Array.from({ length: 13 }, (_, i) => `t${i}`) })).tags).toBe("tagsMax");
  });

  it("diffs only the changed fields, after normalising like toPayload", () => {
    const original: ParentLibraryItem = {
      id: "1", kind: "LINK", condition: null, tags: ["sleep"], titleEn: "Sleep", titleAr: "نوم", summaryEn: "S", summaryAr: "ملخص",
      url: "https://example.org/a", status: "DRAFT", createdById: null, reviewedById: null, reviewedAt: null, createdAt: "", updatedAt: "",
    };
    const base = draftFromItem(original);
    expect(diffPayload(original, base)).toEqual({});
    expect(diffPayload(original, { ...base, titleEn: "  Sleep  ", tags: ["sleep"] })).toEqual({});
    expect(diffPayload(original, { ...base, titleEn: "Rest" })).toEqual({ titleEn: "Rest" });
    expect(diffPayload(original, { ...base, url: "" })).toEqual({ url: null });
    expect(diffPayload(original, { ...base, tags: ["sleep", "calm"], condition: "ADHD" })).toEqual({ tags: ["sleep", "calm"], condition: "ADHD" });
  });

  it("sends an empty link as null and trims texts", () => {
    expect(toPayload(draft({ titleEn: "  Sleep  ", url: "  " }))).toMatchObject({ titleEn: "Sleep", url: null });
    expect(toPayload(draft({ url: " https://example.org/a " })).url).toBe("https://example.org/a");
  });
});
