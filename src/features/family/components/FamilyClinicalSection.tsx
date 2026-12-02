"use client";

import { useState } from "react";
import { toast } from "sonner";
import { FileText, Send, Trash2 } from "lucide-react";
import { loadFamilyReport, loadFamilyResources, loadSendableResources, removeFamilyResource, sendFamilyResource } from "@/features/family/actions";
import { errorMessage, unwrap } from "@/lib/api/action-result";
import type { FamilyClinicalReport, FamilyRequest, SentResource } from "@/lib/api/services/family";
import type { ParentLibraryItem } from "@/lib/api/services/parent-library";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nProvider";
import type { TKey } from "@/i18n/messages";

const dayString = (offset = 0) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);

/** The four-block report of the parent's observations, and the library items sent to this family. */
export function FamilyClinicalSection({ request: r }: { request: FamilyRequest }) {
  const { t, locale } = useI18n();
  const [report, setReport] = useState<FamilyClinicalReport | null>(null);
  const [sent, setSent] = useState<SentResource[] | null>(null);
  const [library, setLibrary] = useState<ParentLibraryItem[]>([]);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast.error(errorMessage(error, t("inbox.family.toast.actionFailed")));
    } finally {
      setBusy(false);
    }
  };
  const showReport = (days: 14 | 30) => run(async () => setReport(unwrap(await loadFamilyReport(r.id, dayString(days - 1), dayString())).data));
  const showResources = () => run(async () => {
    const condition = r.child.track === "SCHIZOPHRENIA" ? "PSYCHOSIS" : r.child.track;
    const [mine, all] = await Promise.all([loadFamilyResources(r.id), loadSendableResources()]);
    setSent(unwrap(mine).data);
    setLibrary(unwrap(all).data.filter((i) => i.condition === null || i.condition === condition));
  });
  const send = () => run(async () => {
    setSent(unwrap(await sendFamilyResource(r.id, choice)).data);
    setChoice("");
    toast.success(t("inbox.family.report.sentToast"));
  });
  const remove = (itemId: string) => run(async () => setSent(unwrap(await removeFamilyResource(r.id, itemId)).data));

  return (
    <section className="space-y-3 rounded-xl border border-slate-200 p-3">
      <h3 className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-900"><FileText size={14} aria-hidden /> {t("inbox.family.report.heading")}</h3>
      <div className="flex flex-wrap gap-2">
        {([14, 30] as const).map((days) => <Button key={days} size="sm" variant="secondary" disabled={busy} onClick={() => void showReport(days)}>{t("inbox.family.report.days", { days })}</Button>)}
        {!sent && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void showResources()}><Send size={14} aria-hidden /> {t("inbox.family.report.resources")}</Button>}
      </div>

      {report && <Report data={report} locale={locale} />}

      {sent && (
        <div className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row">
            <select aria-label={t("inbox.family.report.choose")} className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" value={choice} onChange={(e) => setChoice(e.target.value)}>
              <option value="" disabled>{t("inbox.family.report.choose")}</option>
              {library.filter((i) => !sent.some((s) => s.id === i.id)).map((i) => <option key={i.id} value={i.id}>{t(`parentLibrary.kind.${i.kind}` as TKey)} · {i.titleEn}</option>)}
            </select>
            <Button size="sm" disabled={!choice || busy} onClick={() => void send()}>{t("inbox.family.report.send")}</Button>
          </div>
          {sent.length === 0 ? <p className="text-xs text-slate-500">{t("inbox.family.report.noneSent")}</p> : (
            <ul className="divide-y divide-slate-100 text-[13px]">
              {sent.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span>{s.title.en}</span>
                  <Button size="sm" variant="ghost" disabled={busy} aria-label={`${t("inbox.family.report.remove")}: ${s.title.en}`} onClick={() => void remove(s.id)}><Trash2 size={14} aria-hidden /></Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

const W = 600;
const H = 150;

function Report({ data, locale }: { data: FamilyClinicalReport; locale: string }) {
  const { t } = useI18n();
  const { summary, series, criticalEvents, caregiver } = data;
  const or = (v: number | null, unit = "") => (v === null ? "—" : `${v}${unit}`);
  const stats: { label: TKey; value: string; days: number | null }[] = [
    { label: "inbox.family.report.adherence", value: or(summary.adherence.percent, "%"), days: summary.adherence.daysReported },
    { label: "inbox.family.report.crisisDays", value: String(summary.crisis.days), days: summary.crisis.daysReported },
    { label: "inbox.family.report.sos", value: String(summary.sosCount), days: null },
    { label: "inbox.family.report.sleep", value: or(summary.sleep.averageHours, " h"), days: summary.sleep.hoursDays },
    { label: "inbox.family.report.quality", value: or(summary.sleep.averageQuality, " / 5"), days: summary.sleep.qualityDays },
  ];
  const step = (W - 40) / series.length;
  const x = (i: number) => 20 + step * i + step / 2;
  const hoursY = (h: number) => H - 18 - (Math.min(h, 14) / 14) * (H - 34);
  // A missing day is a gap in the line, never a zero.
  const path = series.map((d, i) => (d.sleepHours === null ? "" : `${i > 0 && series[i - 1].sleepHours !== null ? "L" : "M"}${x(i)} ${hoursY(d.sleepHours)}`)).join(" ");

  return (
    <div className="space-y-3 text-[13px]">
      <p className="text-xs text-slate-500">{data.from} – {data.to} · {t("inbox.family.report.source")}</p>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {stats.map((s) => (
          <div key={s.label} className="rounded-lg bg-slate-50 p-2">
            <dt className="text-[11px] text-slate-500">{t(s.label)}</dt>
            <dd className="text-base font-semibold tabular-nums text-slate-900">{s.value}</dd>
            {s.days !== null && <dd className="text-[11px] text-slate-500">{t("inbox.family.report.reported", { days: s.days })}</dd>}
          </div>
        ))}
      </dl>
      <figure>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t("inbox.family.report.chart")}>
          <line x1={20} y1={H - 18} x2={W - 20} y2={H - 18} stroke="#cbd5e1" />
          {series.map((d, i) => d.crisisIntensity ? <rect key={d.date} x={x(i) - step * 0.3} width={step * 0.6} y={H - 18 - (d.crisisIntensity / 5) * (H - 34)} height={(d.crisisIntensity / 5) * (H - 34)} fill="#fda4af" /> : null)}
          <path d={path} fill="none" stroke="#0f766e" strokeWidth={2.5} />
          {series.map((d, i) => d.sleepHours !== null ? <circle key={d.date} cx={x(i)} cy={hoursY(d.sleepHours)} r={3} fill="#0f766e" /> : null)}
          {series.map((d, i) => d.sosCount ? <text key={d.date} x={x(i)} y={12} textAnchor="middle" fontSize={10} fill="#9f1239">SOS</text> : null)}
          <text x={2} y={22} fontSize={10} fill="#0f766e">14h</text>
          <text x={W - 14} y={22} fontSize={10} fill="#9f1239">5</text>
          <text x={20} y={H - 4} fontSize={10} fill="#64748b">{series[0]?.date}</text>
          <text x={W - 20} y={H - 4} textAnchor="end" fontSize={10} fill="#64748b">{series[series.length - 1]?.date}</text>
        </svg>
        <figcaption className="text-xs text-slate-500">{t("inbox.family.report.chart")}</figcaption>
        <table className="sr-only">
          <tbody>{series.map((d) => <tr key={d.date}><th>{d.date}</th><td>{or(d.sleepHours, " h")}</td><td>{or(d.crisisIntensity, " / 5")}</td></tr>)}</tbody>
        </table>
      </figure>
      <div>
        <h4 className="font-semibold text-slate-900">{t("inbox.family.report.events")}</h4>
        {criticalEvents.length === 0 ? <p className="text-xs text-slate-500">{t("inbox.family.report.noEvents")}</p> : (
          <ol className="mt-1 space-y-1.5">
            {criticalEvents.map((e) => (
              <li key={e.date} className="rounded-lg border border-rose-100 p-2">
                <p className="font-medium">{e.date} · {t("inbox.family.report.intensity")}: {or(e.crisisIntensity, " / 5")}</p>
                {e.sos.map((s) => (
                  <p key={s.openedAt}>
                    SOS {new Date(s.openedAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}
                    {s.durationSec !== null ? ` · ${t("inbox.family.report.minutes", { minutes: Math.max(1, Math.round(s.durationSec / 60)) })}` : ""}
                    {s.alerted ? ` · ${t("inbox.family.report.alerted")}` : ""}
                  </p>
                ))}
                {e.notes.map((n, i) => <p key={i} dir="auto" className="whitespace-pre-wrap text-slate-600">{n}</p>)}
              </li>
            ))}
          </ol>
        )}
      </div>
      <p>
        <span className="font-semibold text-slate-900">{t("inbox.family.report.caregiver")}: </span>
        {!caregiver.shared ? t("inbox.family.report.notShared")
          : caregiver.latest ? `${t(`inbox.family.report.band.${caregiver.latest.band}` as TKey)} (${caregiver.latest.date})` : t("inbox.family.report.noBand")}
      </p>
    </div>
  );
}
