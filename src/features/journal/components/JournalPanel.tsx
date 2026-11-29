"use client";

import { useState } from "react";
import { BookOpen, Tag } from "lucide-react";
import { getPatientJournalServer } from "@/features/journal/actions";
import type { JournalEntry, PaginatedResponse } from "@/lib/api/psychologist";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/I18nProvider";
import { LOCALE_META } from "@/i18n/config";

export function JournalPanel({ patientId, initialData }: { patientId: string; initialData: PaginatedResponse<JournalEntry> }) {
  const { t, locale } = useI18n();
  const bcp47 = LOCALE_META[locale].bcp47;
  const [data, setData] = useState(initialData);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try { setData(await getPatientJournalServer(patientId, { from, to, page: 1, limit: 50 })); } catch (requestError) { setError(requestError instanceof Error ? requestError.message : t("patientProfile.journal.unavailable")); } finally { setLoading(false); }
  };

  return <div className="space-y-4"><div className="flex flex-col gap-2 sm:flex-row sm:items-end"><div><label className="text-xs text-[var(--foreground-muted)]">{t("patientProfile.journal.from")}</label><Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="mt-1" /></div><div><label className="text-xs text-[var(--foreground-muted)]">{t("patientProfile.journal.to")}</label><Input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="mt-1" /></div><Button size="sm" onClick={() => void load()} disabled={loading}>{loading ? t("common.loading") : t("patientProfile.journal.filter")}</Button></div>{error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}{data.data.length === 0 ? <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-[var(--foreground-muted)]">{t("patientProfile.journal.empty")}</div> : <div className="space-y-3">{data.data.map((entry) => <article key={entry.id} className="rounded-2xl border border-[#e2e8f0] bg-white p-4"><div className="flex items-center gap-2 text-xs text-[var(--foreground-muted)]"><BookOpen size={15} className="text-[#6366f1]" />{new Intl.DateTimeFormat(bcp47, { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.createdAt))}{entry.mood !== null && <span className="ms-auto rounded-full bg-[#f0fdfa] px-2 py-1">{t("patientProfile.journal.mood", { mood: entry.mood })}</span>}</div><p className="mt-3 whitespace-pre-line text-sm leading-6">{entry.content}</p>{entry.tags.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{entry.tags.map((tag) => <span key={tag} className="inline-flex items-center gap-1 rounded-full bg-[#f8fafc] px-2 py-1 text-xs"><Tag size={11} />{tag}</span>)}</div>}</article>)}</div>}</div>;
}
