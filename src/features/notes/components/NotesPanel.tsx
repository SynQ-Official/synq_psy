"use client";

import { useMemo, useState } from "react";
import { format, formatDistanceToNowStrict } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import { FileText, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createPatientNote, deletePatientNote, updatePatientNote } from "@/features/notes/actions";
import type { PsychologistNote } from "@/lib/api/psychologist";
import { NoteDialog } from "@/features/patients/components/NoteDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import type { Locale } from "@/i18n/config";
import { DATE_LOCALES } from "@/i18n/format";
import { useI18n } from "@/i18n/I18nProvider";

type NoteInput = { title: string; content: string };
const errorMessage = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);
const STAMP_PATTERN: Record<Locale, string> = { en: "MMM d, yyyy · HH:mm", fr: "d MMM yyyy · HH:mm" };

export function NotesPanel({ patientId, initialNotes }: { patientId: string; initialNotes: PsychologistNote[] }) {
  const { t, locale } = useI18n();
  const dateLocale = DATE_LOCALES[locale];
  const [notes, setNotes] = useState(initialNotes);
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const sorted = [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return needle ? sorted.filter((note) => `${note.title ?? ""} ${note.content}`.toLowerCase().includes(needle)) : sorted;
  }, [notes, query]);

  const create = async (data: NoteInput) => {
    try {
      const note = await createPatientNote(patientId, data);
      setNotes((current) => [note, ...current]);
      toast.success(t("progress.record.toast.saved"));
    } catch (error) {
      toast.error(errorMessage(error, t("progress.record.toast.createError")));
      throw error;
    }
  };

  const update = (note: PsychologistNote) => async (data: NoteInput) => {
    try {
      const updated = await updatePatientNote(patientId, note.id, data);
      setNotes((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      toast.success(t("progress.record.toast.updated"));
    } catch (error) {
      toast.error(errorMessage(error, t("progress.record.toast.updateError")));
      throw error;
    }
  };

  const remove = async (note: PsychologistNote) => {
    try {
      await deletePatientNote(patientId, note.id);
      setNotes((current) => current.filter((item) => item.id !== note.id));
      toast.success(t("progress.record.toast.deleted"));
    } catch (error) {
      toast.error(errorMessage(error, t("progress.record.toast.deleteError")));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <Input icon={<Search size={15} />} value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("progress.record.search")} aria-label={t("progress.record.search")} className="h-9" />
        </div>
        <NoteDialog patientId={patientId} onSave={create} />
      </div>

      {notes.length === 0 ? (
        <ChartEmpty title={t("progress.record.empty")} hint={t("progress.record.emptyHint")} action={<NoteDialog patientId={patientId} onSave={create} />} />
      ) : visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-500">{t("progress.record.noMatch", { query })}</p>
      ) : (
        <ul className="space-y-3">
          <AnimatePresence initial={false}>
            {visible.map((note) => (
              <motion.li key={note.id} layout="position" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="dashboard-card p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 gap-3">
                    <span aria-hidden className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <FileText size={15} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-slate-900">{note.title ?? t("progress.shared.untitled")}</h3>
                      <p className="text-xs text-slate-500">
                        <time dateTime={note.createdAt}>{format(new Date(note.createdAt), STAMP_PATTERN[locale], { locale: dateLocale })}</time>
                        {note.updatedAt && note.updatedAt !== note.createdAt && (
                          ` · ${t("progress.record.edited", { when: formatDistanceToNowStrict(new Date(note.updatedAt), { addSuffix: true, locale: dateLocale }) })}`
                        )}
                        {note.readOnly && <span className="ms-1 font-medium text-slate-600"> · {t("progress.record.readOnly")}</span>}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    {/* A colleague's note, seen while covering: the clinician reads it, never edits or deletes it. */}
                    {!note.readOnly && <NoteDialog patientId={patientId} note={note} onSave={update(note)} />}
                    {!note.readOnly && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon-sm" aria-label={t("progress.record.delete")} className="hover:bg-red-50 hover:text-red-700">
                          <Trash2 size={14} aria-hidden />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{t("progress.record.deleteTitle")}</AlertDialogTitle>
                          <AlertDialogDescription>
                            {t("progress.record.deleteDescription", { title: note.title ?? t("progress.shared.untitled") })}
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>{t("progress.shared.cancel")}</AlertDialogCancel>
                          <AlertDialogAction onClick={() => void remove(note)} className="bg-red-600 text-white hover:bg-red-700">
                            {t("progress.record.delete")}
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    )}
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-700">{note.content}</p>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
