"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { Bot, ClipboardCheck, ListChecks, PenLine, Sparkles } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { getAssessmentServer, reviewAssessment } from "@/features/assessments/actions/assessments";
import type { AssessmentDetailResponse, AssessmentListItem, AssessmentReviewStatus, PaginatedResponse } from "@/lib/api/psychologist";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Panel } from "@/components/layout/Kpi";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { ASSESSMENT_STATUS_LABEL, REVIEW_META } from "@/features/assessments/components/AssessmentsIndex";
import { RiskBadge } from "@/features/risks/components/RiskBadge";
import { toRiskLevel } from "@/features/risks/lib/risk";
import { cn } from "@/lib/utils";
import { unwrapped } from "@/lib/api/action-result";
import { useI18n } from "@/i18n/I18nProvider";
import { DATE_LOCALES } from "@/i18n/format";
import type { TKey } from "@/i18n/messages";
import type { Vars } from "@/i18n/translate";

type Translate = (key: TKey, vars?: Vars) => string;

function buildReviewSchema(t: Translate) {
  return z.object({
    summary: z.string().trim().min(3, t("documentation.assessments.validation.summaryMin")),
    observations: z.string().trim().min(1, t("documentation.assessments.validation.observationsMin")),
    followUp: z.string().trim().max(500, t("documentation.assessments.validation.followUpMax")).optional(),
    status: z.enum(["DRAFT", "REVIEWED", "FOLLOW_UP_REQUIRED"]),
  });
}

type ReviewFormValues = z.infer<ReturnType<typeof buildReviewSchema>>;

const REVIEW_OPTIONS: Array<{ value: AssessmentReviewStatus; labelKey: TKey; hintKey: TKey }> = [
  { value: "REVIEWED", labelKey: "documentation.assessments.dialog.options.REVIEWED.label", hintKey: "documentation.assessments.dialog.options.REVIEWED.hint" },
  { value: "FOLLOW_UP_REQUIRED", labelKey: "documentation.assessments.dialog.options.FOLLOW_UP_REQUIRED.label", hintKey: "documentation.assessments.dialog.options.FOLLOW_UP_REQUIRED.hint" },
  { value: "DRAFT", labelKey: "documentation.assessments.dialog.options.DRAFT.label", hintKey: "documentation.assessments.dialog.options.DRAFT.hint" },
];

function reviewFormValues(detail: AssessmentDetailResponse | null): ReviewFormValues {
  return {
    summary: detail?.professionalReview?.summary ?? "",
    observations: (detail?.professionalReview?.observations ?? []).join("\n"),
    followUp: detail?.professionalReview?.followUp ?? "",
    status: detail?.professionalReview?.status ?? "REVIEWED",
  };
}

export function AssessmentPanel({
  patientId,
  assessments,
  initialAssessmentId,
  initialDetail,
}: {
  patientId: string;
  assessments: PaginatedResponse<AssessmentListItem>;
  initialAssessmentId?: string;
  initialDetail?: AssessmentDetailResponse | null;
}) {
  const { t, locale } = useI18n();
  const dateFns = { locale: DATE_LOCALES[locale] };
  const reviewSchema = useMemo(() => buildReviewSchema(t), [t]);
  const [items, setItems] = useState(assessments.data);
  const [selectedId, setSelectedId] = useState(initialDetail?.id ?? initialAssessmentId ?? assessments.data[0]?.id);
  const [detail, setDetail] = useState<AssessmentDetailResponse | null>(initialDetail ?? null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const form = useForm<ReviewFormValues>({ resolver: zodResolver(reviewSchema), defaultValues: reviewFormValues(initialDetail ?? null) });

  const load = useCallback(
    async (assessmentId: string) => {
      setLoading(true);
      setError(null);
      try {
        setDetail(await unwrapped(getAssessmentServer)(patientId, assessmentId));
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : t("documentation.assessments.panel.loadFailed"));
      } finally {
        setLoading(false);
      }
    },
    [patientId, t],
  );

  useEffect(() => {
    if (!selectedId || detail) return;
    const timer = window.setTimeout(() => void load(selectedId), 0);
    return () => window.clearTimeout(timer);
  }, [detail, load, selectedId]);

  const selectAssessment = (assessmentId: string) => {
    if (assessmentId === selectedId) return;
    setSelectedId(assessmentId);
    setDetail(null);
    setError(null);
  };

  const openReview = () => {
    form.reset(reviewFormValues(detail));
    setReviewOpen(true);
  };

  const handleReview = form.handleSubmit(async (values) => {
    if (!selectedId) return;
    try {
      await unwrapped(reviewAssessment)(patientId, selectedId, {
        summary: values.summary,
        observations: values.observations.split("\n").map((value) => value.trim()).filter(Boolean),
        followUp: values.followUp || undefined,
        status: values.status,
      });
      setItems((current) => current.map((item) => (item.id === selectedId ? { ...item, reviewStatus: values.status } : item)));
      setReviewOpen(false);
      toast.success(values.status === "DRAFT" ? t("documentation.assessments.toast.draftSaved") : t("documentation.assessments.toast.saved"));
      await load(selectedId);
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : t("documentation.assessments.toast.saveFailed"));
    }
  });

  if (items.length === 0) {
    return <ChartEmpty title={t("documentation.assessments.panel.emptyTitle")} hint={t("documentation.assessments.panel.emptyHint")} />;
  }

  const risk = toRiskLevel(detail?.riskLevel);
  const summaryRisk = toRiskLevel(detail?.clinicalSummary.riskLevel);
  const review = detail?.professionalReview ?? null;

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      {/* List */}
      <nav aria-label={t("documentation.assessments.panel.list")} className="min-w-0">
        <ul className="max-h-[720px] space-y-1.5 overflow-y-auto">
          {items.map((assessment) => {
            const active = assessment.id === selectedId;
            return (
              <li key={assessment.id}>
                <button
                  type="button"
                  onClick={() => selectAssessment(assessment.id)}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "w-full cursor-pointer rounded-xl border px-3.5 py-3 text-start transition-colors",
                    active ? "border-slate-900 bg-white shadow-sm ring-1 ring-slate-900" : "border-slate-200/80 bg-white hover:border-slate-300",
                  )}
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-medium text-slate-900">{format(new Date(assessment.completedAt ?? assessment.startedAt), t("documentation.dates.monthDayYear"), dateFns)}</span>
                    <Badge variant={REVIEW_META[assessment.reviewStatus].variant}>{t(REVIEW_META[assessment.reviewStatus].labelKey)}</Badge>
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">MIRA · {t(ASSESSMENT_STATUS_LABEL[assessment.status])}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Detail */}
      <div className="min-w-0 space-y-5">
        {error && (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}{" "}
            {selectedId && (
              <button type="button" onClick={() => void load(selectedId)} className="cursor-pointer font-semibold underline">
                {t("documentation.assessments.panel.retry")}
              </button>
            )}
          </p>
        )}

        {(loading || (!detail && !error)) && (
          <div className="space-y-4" aria-busy="true" aria-label={t("documentation.assessments.panel.loading")}>
            <Skeleton className="h-28 rounded-2xl" />
            <Skeleton className="h-48 rounded-2xl" />
            <Skeleton className="h-64 rounded-2xl" />
          </div>
        )}

        {detail && !loading && (
          <>
            {/* Header */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900">{t("documentation.assessments.panel.title")}</h3>
                    <Badge variant={REVIEW_META[review?.status ?? "PENDING"].variant} dot>{t(REVIEW_META[review?.status ?? "PENDING"].labelKey)}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {detail.completedAt
                      ? t("documentation.assessments.panel.startedAndCompleted", {
                          started: format(new Date(detail.startedAt), t("documentation.dates.monthDayYearTime"), dateFns),
                          completed: format(new Date(detail.completedAt), t("documentation.dates.monthDayTime"), dateFns),
                        })
                      : t("documentation.assessments.panel.startedOnly", { started: format(new Date(detail.startedAt), t("documentation.dates.monthDayYearTime"), dateFns) })}
                  </p>
                </div>
                <Button size="sm" variant={review ? "secondary" : "primary"} onClick={openReview}>
                  {review ? <PenLine size={14} aria-hidden /> : <ClipboardCheck size={14} aria-hidden />}
                  {review ? t("documentation.assessments.panel.editReview") : t("documentation.assessments.panel.writeReview")}
                </Button>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100 sm:grid-cols-4">
                <Meta label={t("documentation.assessments.panel.meta.orientation")} value={detail.orientation ?? "—"} />
                <Meta label={t("documentation.assessments.panel.meta.riskLevel")} value={risk ? <RiskBadge level={risk} /> : detail.riskLevel ?? "—"} />
                <Meta label={t("documentation.assessments.panel.meta.confidence")} value={detail.confidence === null ? "—" : `${Math.round(detail.confidence <= 1 ? detail.confidence * 100 : detail.confidence)}%`} />
                <Meta label={t("documentation.assessments.panel.meta.status")} value={`${t(ASSESSMENT_STATUS_LABEL[detail.status])} · ${detail.language.toUpperCase()}`} />
              </dl>
            </section>

            {/* Professional review */}
            {review && (
              <Panel
                title={t("documentation.assessments.panel.professionalReview")}
                description={review.reviewedAt
                  ? t("documentation.assessments.panel.signed", { date: format(new Date(review.reviewedAt), t("documentation.dates.monthDayYear"), dateFns) })
                  : t("documentation.assessments.panel.lastEdited", { date: format(new Date(review.updatedAt), t("documentation.dates.monthDayYear"), dateFns) })}
              >
                <p className="text-sm leading-6 text-slate-800">{review.summary}</p>
                {review.observations.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {review.observations.map((item, index) => (
                      <li key={index} className="flex gap-2 text-sm text-slate-700">
                        <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                        {item}
                      </li>
                    ))}
                  </ul>
                )}
                {review.followUp && (
                  <p className="mt-4 rounded-lg border border-orange-200 bg-orange-50/60 px-3 py-2 text-sm text-orange-900">
                    <span className="font-semibold">{t("documentation.assessments.panel.followUpLabel")}</span> {review.followUp}
                  </p>
                )}
              </Panel>
            )}

            {/* AI analysis */}
            <Panel
              title={
                <span className="flex items-center gap-2">
                  <Bot size={16} aria-hidden className="text-teal-700" /> {detail.aiAnalysis?.label || t("documentation.assessments.panel.aiFallback")}
                </span>
              }
              description={t("documentation.assessments.panel.aiHint")}
              action={<Badge variant="brand"><Sparkles size={11} aria-hidden /> AI</Badge>}
            >
              <p className="text-sm leading-6 text-slate-700">{detail.aiAnalysis?.summary || t("documentation.assessments.panel.noAnalysis")}</p>
              {(detail.aiAnalysis?.observedPatterns?.length ?? 0) > 0 && (
                <dl className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                  {detail.aiAnalysis.observedPatterns.map((pattern, index) => (
                    <div key={index} className="grid gap-1 px-4 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
                      <dt className="text-xs font-medium text-slate-500">{pattern.label ?? t("documentation.assessments.panel.patternFallback", { number: index + 1 })}</dt>
                      <dd className="text-sm text-slate-800">
                        {pattern.value !== undefined && pattern.value !== null && <span className="font-semibold">{String(pattern.value)}</span>}
                        {pattern.description && <span className={cn("block text-slate-600", pattern.value !== undefined && pattern.value !== null && "mt-0.5 text-xs")}>{pattern.description}</span>}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </Panel>

            {/* Structured summary (verbatim answers are withheld for patient privacy) */}
            <Panel
              title={
                <span className="flex items-center gap-2">
                  <ListChecks size={16} aria-hidden className="text-slate-500" /> {t("documentation.assessments.panel.structured")}
                </span>
              }
              description={t("documentation.assessments.panel.answersGiven", { count: detail.clinicalSummary.responseCount })}
            >
              <p className="text-sm font-medium text-slate-800">{detail.clinicalSummary.label}</p>
              <p className="mt-0.5 text-xs text-slate-500">{t("documentation.assessments.panel.nonDiagnostic")}</p>
              <dl className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                <div className="grid gap-1 px-4 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
                  <dt className="text-xs font-medium text-slate-500">{t("documentation.assessments.panel.meta.orientation")}</dt>
                  <dd className="text-sm text-slate-800">{detail.clinicalSummary.orientation ?? "—"}</dd>
                </div>
                <div className="grid gap-1 px-4 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
                  <dt className="text-xs font-medium text-slate-500">{t("documentation.assessments.panel.meta.riskLevel")}</dt>
                  <dd className="text-sm text-slate-800">
                    {summaryRisk ? <RiskBadge level={summaryRisk} /> : detail.clinicalSummary.riskLevel ?? "—"}
                  </dd>
                </div>
                <div className="grid gap-1 px-4 py-3 sm:grid-cols-[180px_minmax(0,1fr)] sm:gap-4">
                  <dt className="text-xs font-medium text-slate-500">{t("documentation.assessments.panel.aiSummary")}</dt>
                  <dd className="text-sm leading-6 text-slate-800">{detail.clinicalSummary.aiSummary ?? "—"}</dd>
                </div>
              </dl>
              {(() => {
                const patterns = detail.clinicalSummary.observedPatterns.map(patternText).filter((text): text is string => text !== null);
                return patterns.length > 0 && (
                  <ul className="mt-4 flex flex-wrap gap-2">
                    {patterns.map((text, index) => (
                      <li key={index}><Badge>{text}</Badge></li>
                    ))}
                  </ul>
                );
              })()}
            </Panel>
          </>
        )}
      </div>

      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{review ? t("documentation.assessments.dialog.editTitle") : t("documentation.assessments.dialog.newTitle")}</DialogTitle>
            <DialogDescription>{t("documentation.assessments.dialog.description")}</DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={handleReview} className="space-y-4">
              <FormField control={form.control} name="summary" render={({ field }) => (
                <FormItem><FormLabel>{t("documentation.assessments.dialog.summary")}</FormLabel><FormControl><Input {...field} placeholder={t("documentation.assessments.dialog.summaryPlaceholder")} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="observations" render={({ field }) => (
                <FormItem><FormLabel>{t("documentation.assessments.dialog.observations")}</FormLabel><FormControl><Textarea {...field} rows={5} placeholder={t("documentation.assessments.dialog.observationsPlaceholder")} className="rounded-xl" /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="followUp" render={({ field }) => (
                <FormItem><FormLabel>{t("documentation.assessments.dialog.followUp")} <span className="font-normal text-slate-500">{t("documentation.assessments.dialog.optional")}</span></FormLabel><FormControl><Input {...field} placeholder={t("documentation.assessments.dialog.followUpPlaceholder")} /></FormControl><FormMessage /></FormItem>
              )} />
              <FormField control={form.control} name="status" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("documentation.assessments.dialog.outcome")}</FormLabel>
                  <div role="radiogroup" className="grid gap-2 sm:grid-cols-3">
                    {REVIEW_OPTIONS.map((option) => (
                      <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={field.value === option.value}
                        onClick={() => field.onChange(option.value)}
                        className={cn(
                          "cursor-pointer rounded-xl border p-3 text-start transition-colors",
                          field.value === option.value ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200 hover:border-slate-300",
                        )}
                      >
                        <span className="block text-[13px] font-semibold text-slate-900">{t(option.labelKey)}</span>
                        <span className="block text-[11px] text-slate-500">{t(option.hintKey)}</span>
                      </button>
                    ))}
                  </div>
                </FormItem>
              )} />
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setReviewOpen(false)}>{t("documentation.assessments.dialog.cancel")}</Button>
                <Button type="submit" loading={form.formState.isSubmitting}>{t("documentation.assessments.dialog.save")}</Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// Observed patterns are untyped on the wire: keep plain strings and objects with a readable field, skip the rest.
function patternText(item: unknown): string | null {
  if (typeof item === "string") return item.trim() || null;
  if (item && typeof item === "object") {
    const record = item as Record<string, unknown>;
    const text = [record.label, record.name, record.pattern].find((value): value is string => typeof value === "string" && value.trim() !== "");
    return text ?? null;
  }
  return null;
}

function Meta({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 bg-white px-3.5 py-2.5">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className="mt-0.5 truncate text-[13px] font-semibold capitalize text-slate-900">{value}</dd>
    </div>
  );
}
