"use client";

import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/api/action-result";
import { createLibraryItem, updateLibraryItem } from "@/features/parent-library/actions";
import { MAX_TAGS, SUMMARY_MAX, TITLE_MAX, diffPayload, draftFromItem, validateDraft, toPayload, type DraftError, type DraftField, type LibraryDraft } from "@/features/parent-library/rules";
import type { ParentLibraryCondition, ParentLibraryItem, ParentLibraryKind } from "@/lib/api/services/parent-library";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n/I18nProvider";
import type { TKey } from "@/i18n/messages";
import { cn } from "@/lib/utils";

const KINDS: ParentLibraryKind[] = ["ACTION", "VIDEO", "ACTIVITY", "ROOM", "DOCUMENT", "LINK", "SCRIPT"];
const CONDITIONS: ParentLibraryCondition[] = ["ADHD", "BIPOLAR", "PSYCHOSIS"];
const LIMITS: Partial<Record<DraftError, number>> = { titleMax: TITLE_MAX, summaryMax: SUMMARY_MAX, tagsMax: MAX_TAGS };

const EMPTY_DRAFT: LibraryDraft = { kind: "ACTION", condition: null, tags: [], titleEn: "", titleAr: "", summaryEn: "", summaryAr: "", url: "" };

export function ParentLibraryItemDialog({ item, tagOptions, onClose, onSaved }: {
  item: ParentLibraryItem | null;
  tagOptions: string[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const uid = useId();
  const [draft, setDraft] = useState<LibraryDraft>(() => (item ? draftFromItem(item) : EMPTY_DRAFT));
  const [errors, setErrors] = useState<Partial<Record<DraftField, DraftError>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const tags = [...new Set([...tagOptions, ...draft.tags])];

  const set = <K extends keyof LibraryDraft>(field: K, value: LibraryDraft[K]) => setDraft((current) => ({ ...current, [field]: value }));
  const toggleTag = (tag: string) => set("tags", draft.tags.includes(tag) ? draft.tags.filter((x) => x !== tag) : [...draft.tags, tag]);

  const errorText = (field: DraftField) => {
    const code = errors[field];
    return code ? t(`parentLibrary.form.errors.${code}` as TKey, LIMITS[code] ? { max: LIMITS[code] } : undefined) : null;
  };
  const describedBy = (field: DraftField) => (errors[field] ? `${uid}-${field}-error` : undefined);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validateDraft(draft);
    setErrors(found);
    setFormError(null);
    if (Object.keys(found).length > 0) return;
    let result: ActionResult<{ data: ParentLibraryItem }>;
    if (item) {
      const changes = diffPayload(item, draft);
      if (Object.keys(changes).length === 0) {
        onClose();
        return;
      }
      setSaving(true);
      result = await updateLibraryItem(item.id, changes);
    } else {
      setSaving(true);
      result = await createLibraryItem(toPayload(draft));
    }
    setSaving(false);
    if (!result.ok) {
      setFormError(result.message || t("parentLibrary.toast.failed"));
      return;
    }
    toast.success(t(item ? "parentLibrary.toast.updated" : "parentLibrary.toast.created"));
    onSaved();
  };

  const error = (field: DraftField) => errorText(field) && <p id={`${uid}-${field}-error`} className="text-xs text-red-700">{errorText(field)}</p>;

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t(item ? "parentLibrary.form.editTitle" : "parentLibrary.form.createTitle")}</DialogTitle>
          <DialogDescription>{t(item ? "parentLibrary.form.editDescription" : "parentLibrary.form.createDescription")}</DialogDescription>
        </DialogHeader>

        {item?.status === "APPROVED" && (
          <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t("parentLibrary.notice.approvedEdit")}</p>
        )}

        <form noValidate onSubmit={submit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-kind`}>{t("parentLibrary.form.kind")}</Label>
              <Select value={draft.kind} onValueChange={(v) => set("kind", v as ParentLibraryKind)}>
                <SelectTrigger id={`${uid}-kind`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  {KINDS.map((k) => <SelectItem key={k} value={k}>{t(`parentLibrary.kind.${k}` as TKey)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-condition`}>{t("parentLibrary.form.condition")}</Label>
              <Select value={draft.condition ?? "ALL"} onValueChange={(v) => set("condition", v === "ALL" ? null : (v as ParentLibraryCondition))}>
                <SelectTrigger id={`${uid}-condition`}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t("parentLibrary.condition.all")}</SelectItem>
                  {CONDITIONS.map((c) => <SelectItem key={c} value={c}>{t(`parentLibrary.condition.${c}` as TKey)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-900">{t("parentLibrary.form.tags")}</legend>
            <p className="text-xs text-slate-500" aria-live="polite">{t("parentLibrary.form.tagsCount", { count: draft.tags.length, max: MAX_TAGS })}</p>
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => {
                const selected = draft.tags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={selected}
                    disabled={!selected && draft.tags.length >= MAX_TAGS}
                    onClick={() => toggleTag(tag)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-50",
                      selected ? "border-teal-600 bg-teal-50 text-teal-800" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            {error("tags")}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-titleEn`}>{t("parentLibrary.form.titleEn")}</Label>
              <Input id={`${uid}-titleEn`} lang="en" value={draft.titleEn} aria-invalid={!!errors.titleEn} aria-describedby={describedBy("titleEn")} onChange={(e) => set("titleEn", e.target.value)} />
              {error("titleEn")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-titleAr`}>{t("parentLibrary.form.titleAr")}</Label>
              <Input id={`${uid}-titleAr`} dir="rtl" lang="ar" value={draft.titleAr} aria-invalid={!!errors.titleAr} aria-describedby={describedBy("titleAr")} onChange={(e) => set("titleAr", e.target.value)} />
              {error("titleAr")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-summaryEn`}>{t("parentLibrary.form.summaryEn")}</Label>
              <Textarea id={`${uid}-summaryEn`} lang="en" rows={4} value={draft.summaryEn} aria-invalid={!!errors.summaryEn} aria-describedby={describedBy("summaryEn")} onChange={(e) => set("summaryEn", e.target.value)} />
              {error("summaryEn")}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-summaryAr`}>{t("parentLibrary.form.summaryAr")}</Label>
              <Textarea id={`${uid}-summaryAr`} dir="rtl" lang="ar" rows={4} value={draft.summaryAr} aria-invalid={!!errors.summaryAr} aria-describedby={describedBy("summaryAr")} onChange={(e) => set("summaryAr", e.target.value)} />
              {error("summaryAr")}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-url`}>{t("parentLibrary.form.url")}</Label>
            <Input id={`${uid}-url`} type="url" inputMode="url" placeholder="https://" value={draft.url} aria-invalid={!!errors.url} aria-describedby={`${uid}-urlHint ${describedBy("url") ?? ""}`.trim()} onChange={(e) => set("url", e.target.value)} />
            <p id={`${uid}-urlHint`} className="text-xs text-slate-500">{t("parentLibrary.form.urlHint")}</p>
            {error("url")}
          </div>

          {formError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{formError}</p>}

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>{t("parentLibrary.form.cancel")}</Button>
            <Button type="submit" disabled={saving} loading={saving}>{saving ? t("parentLibrary.form.saving") : t("parentLibrary.form.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
