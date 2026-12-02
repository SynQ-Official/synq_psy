"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import type { PsychologistNote } from "@/lib/api/psychologist";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META } from "@/i18n/config";

type Translate = ReturnType<typeof useI18n>["t"];

function buildNoteSchema(t: Translate) {
  return z.object({
    title: z.string().trim().min(2, t("patientProfile.note.titleRequired")),
    content: z.string().trim().min(5, t("patientProfile.note.contentMin")).max(20000, t("patientProfile.note.contentMax")),
  });
}

type NoteFormValues = z.infer<ReturnType<typeof buildNoteSchema>>;

/** Templates only scaffold `content`; the stored shape stays `{ title, content }`. */
const TEMPLATES = {
  free: { label: "patientProfile.note.template.free.label" },
  soap: { label: "patientProfile.note.template.soap.label", title: "patientProfile.note.template.soap.title", body: "patientProfile.note.template.soap.body" },
  dap: { label: "patientProfile.note.template.dap.label", title: "patientProfile.note.template.dap.title", body: "patientProfile.note.template.dap.body" },
  risk: { label: "patientProfile.note.template.risk.label", title: "patientProfile.note.template.risk.title", body: "patientProfile.note.template.risk.body" },
} as const;
type TemplateId = keyof typeof TEMPLATES;

interface NoteDialogProps {
  patientId: string;
  note?: PsychologistNote;
  onSave: (data: NoteFormValues) => Promise<void>;
}

export function NoteDialog({ patientId, note, onSave }: NoteDialogProps) {
  const { t, locale } = useI18n();
  const bcp47 = LOCALE_META[locale].bcp47;
  const schema = useMemo(() => buildNoteSchema(t), [t]);
  const [open, setOpen] = useState(false);
  const [template, setTemplate] = useState<TemplateId>("free");
  const defaults = { title: note?.title ?? "", content: note?.content ?? "" };
  const form = useForm<NoteFormValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const content = useWatch({ control: form.control, name: "content" }) ?? "";
  const saving = form.formState.isSubmitting;

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      form.reset(defaults);
      setTemplate("free");
    }
    setOpen(nextOpen);
  };

  const applyTemplate = (id: TemplateId) => {
    setTemplate(id);
    if (id === "free") return; // free text scaffolds nothing
    const next = TEMPLATES[id];
    if (!form.getValues("title")) form.setValue("title", t(next.title));
    // Never overwrite text the clinician already typed.
    if (!form.getValues("content").trim()) form.setValue("content", t(next.body));
  };

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSave(values);
      setOpen(false);
    } catch {
      /* parent surfaces the error; keep the dialog and draft open */
    }
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {note ? (
          <Button size="icon-sm" variant="ghost" aria-label={t("patientProfile.note.editAria", { title: note.title ?? "" }).trim()}>
            <Pencil size={14} aria-hidden />
          </Button>
        ) : (
          <Button size="sm">
            <Plus size={15} aria-hidden /> {t("patientProfile.note.newButton")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent data-patient-id={patientId} className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{note ? t("patientProfile.note.editTitle") : t("patientProfile.note.newTitle")}</DialogTitle>
          <DialogDescription>{t("patientProfile.note.privacy")}</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            className="space-y-4"
            onSubmit={submit}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") void submit();
            }}
          >
            {!note && (
              <div role="radiogroup" aria-label={t("patientProfile.note.templates")} className="flex flex-wrap gap-1.5">
                {(Object.keys(TEMPLATES) as TemplateId[]).map((id) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={template === id}
                    onClick={() => applyTemplate(id)}
                    className={cn(
                      "cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                      template === id ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900",
                    )}
                  >
                    {t(TEMPLATES[id].label)}
                  </button>
                ))}
              </div>
            )}
            <FormField
              control={form.control}
              name="title"
              render={({ field, fieldState }) => (
                <FormItem>
                  <FormLabel>{t("patientProfile.note.titleLabel")}</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder={t("patientProfile.note.titlePlaceholder")} aria-invalid={Boolean(fieldState.error)} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="content"
              render={({ field, fieldState }) => (
                <FormItem>
                  <div className="flex items-baseline justify-between">
                    <FormLabel>{t("patientProfile.note.noteLabel")}</FormLabel>
                    <span className="tabular text-[11px] text-slate-500">{t("patientProfile.note.counter", { count: content.length.toLocaleString(bcp47) })}</span>
                  </div>
                  <FormControl>
                    <Textarea
                      {...field}
                      rows={12}
                      placeholder={t("patientProfile.note.contentPlaceholder")}
                      aria-invalid={Boolean(fieldState.error)}
                      className="min-h-64 resize-y rounded-xl font-[inherit] leading-6"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className="items-center sm:justify-between">
              <p className="hidden text-xs text-slate-500 sm:block">
                <kbd className="rounded border border-slate-200 px-1 font-sans">{t("patientProfile.note.keyCtrl")}</kbd> + <kbd className="rounded border border-slate-200 px-1 font-sans">{t("patientProfile.note.keyEnter")}</kbd> {t("patientProfile.note.saveHint")}
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                  {t("patientProfile.note.cancel")}
                </Button>
                <Button type="submit" loading={saving}>
                  {saving ? t("patientProfile.clinical.saving") : t("patientProfile.note.save")}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
