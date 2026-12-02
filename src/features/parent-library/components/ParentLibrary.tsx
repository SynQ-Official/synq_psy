"use client";

import { useState, useTransition, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { BookOpenCheck, ExternalLink, Pencil, Plus, Search } from "lucide-react";
import { setLibraryItemStatus } from "@/features/parent-library/actions";
import { ParentLibraryItemDialog } from "@/features/parent-library/components/ParentLibraryItemDialog";
import { approvalBlockedByUrl, isHttpsUrl } from "@/features/parent-library/rules";
import type { ParentLibraryItem, ParentLibraryKind, ParentLibraryList, ParentLibraryStatus } from "@/lib/api/services/parent-library";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DashboardPageHeader } from "@/components/layout/DashboardUI";
import { Panel, Segmented } from "@/components/layout/Kpi";
import { ChartEmpty } from "@/features/dashboard/components/overview/cards";
import { useI18n } from "@/i18n/I18nProvider";
import type { TKey } from "@/i18n/messages";

const STATUSES: ParentLibraryStatus[] = ["DRAFT", "APPROVED", "ARCHIVED"];
const KINDS: ParentLibraryKind[] = ["ACTION", "VIDEO", "ACTIVITY", "ROOM", "DOCUMENT", "LINK", "SCRIPT"];
const STATUS_VARIANT: Record<ParentLibraryStatus, BadgeVariant> = { DRAFT: "warning", APPROVED: "success", ARCHIVED: "default" };
const CONFIRM_KEY: Record<ParentLibraryStatus, { title: TKey; body: TKey; action: TKey }> = {
  APPROVED: { title: "parentLibrary.confirm.approveTitle", body: "parentLibrary.confirm.approveBody", action: "parentLibrary.confirm.approveAction" },
  ARCHIVED: { title: "parentLibrary.confirm.archiveTitle", body: "parentLibrary.confirm.archiveBody", action: "parentLibrary.confirm.archiveAction" },
  DRAFT: { title: "parentLibrary.confirm.draftTitle", body: "parentLibrary.confirm.draftBody", action: "parentLibrary.confirm.draftAction" },
};

export type LibraryFilters = { status: ParentLibraryStatus; kind?: ParentLibraryKind; q?: string };
type PendingStatus = { item: ParentLibraryItem; status: ParentLibraryStatus };

export function ParentLibrary({ items, meta, filters }: { items: ParentLibraryItem[]; meta: ParentLibraryList["meta"] | null; filters: LibraryFilters }) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useI18n();
  const [refreshing, startTransition] = useTransition();
  const [editor, setEditor] = useState<{ item: ParentLibraryItem | null } | null>(null);
  const [pending, setPending] = useState<PendingStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState(filters.q ?? "");
  const canApprove = meta?.canApprove ?? false;
  const refresh = () => startTransition(() => router.refresh());

  const go = (next: Partial<LibraryFilters>) => {
    const merged = { ...filters, ...next };
    const params = new URLSearchParams();
    if (merged.status !== "DRAFT") params.set("status", merged.status);
    if (merged.kind) params.set("kind", merged.kind);
    if (merged.q) params.set("q", merged.q);
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    go({ q: search.trim() || undefined });
  };

  const changeStatus = async ({ item, status }: PendingStatus) => {
    setBusy(true);
    const result = await setLibraryItemStatus(item.id, status, item.updatedAt);
    setBusy(false);
    setPending(null);
    if (!result.ok) {
      toast.error(result.message || t("parentLibrary.toast.failed"));
      if (result.status === 409) refresh();
      return;
    }
    toast.success(t(status === "APPROVED" ? "parentLibrary.toast.approved" : status === "ARCHIVED" ? "parentLibrary.toast.archived" : "parentLibrary.toast.returnedToDraft"));
    refresh();
  };

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow={t("parentLibrary.eyebrow")}
        title={t("parentLibrary.title")}
        description={t("parentLibrary.description")}
        action={meta ? <Button onClick={() => setEditor({ item: null })}><Plus size={14} aria-hidden /> {t("parentLibrary.add")}</Button> : undefined}
      />

      {meta && !canApprove && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{t("parentLibrary.notice.cannotApprove")}</p>
      )}

      <Panel
        title={t("parentLibrary.title")}
        description={t(`parentLibrary.status.${filters.status}`)}
        action={
          <Segmented<ParentLibraryStatus>
            label={t("parentLibrary.filters.statusLabel")}
            value={filters.status}
            onChange={(next) => go({ status: next })}
            options={STATUSES.map((s) => ({ value: s, label: t(`parentLibrary.status.${s}`) }))}
          />
        }
        flush
      >
        {meta ? (
          <>
            <div className="flex flex-col gap-3 px-5 pb-4 sm:flex-row sm:items-center">
              <form role="search" onSubmit={onSearch} className="flex flex-1 gap-2">
                <label htmlFor="parent-library-search" className="sr-only">{t("parentLibrary.filters.searchLabel")}</label>
                <Input id="parent-library-search" type="search" maxLength={100} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("parentLibrary.filters.search")} />
                <Button type="submit" variant="secondary" aria-label={t("parentLibrary.filters.searchSubmit")}><Search size={14} aria-hidden /></Button>
              </form>
              <Select value={filters.kind ?? "ALL"} onValueChange={(v) => go({ kind: v === "ALL" ? undefined : (v as ParentLibraryKind) })}>
                <SelectTrigger className="sm:w-48" aria-label={t("parentLibrary.filters.kind")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">{t("parentLibrary.filters.allKinds")}</SelectItem>
                  {KINDS.map((k) => <SelectItem key={k} value={k}>{t(`parentLibrary.kind.${k}` as TKey)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {items.length === 0 ? (
              <div className="px-5 pb-5">
                <ChartEmpty title={t("parentLibrary.empty.title")} hint={t("parentLibrary.empty.hint")} />
              </div>
            ) : (
              <ul className="divide-y divide-slate-100" aria-busy={refreshing || busy}>
                {items.map((item) => (
                  <LibraryRow
                    key={item.id}
                    item={item}
                    canApprove={canApprove}
                    disabled={busy || refreshing}
                    onEdit={() => setEditor({ item })}
                    onStatus={(status) => setPending({ item, status })}
                  />
                ))}
              </ul>
            )}
          </>
        ) : (
          <div className="px-5 pb-5">
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{t("parentLibrary.error.load")}</p>
          </div>
        )}
      </Panel>

      {editor && (
        <ParentLibraryItemDialog
          key={editor.item?.id ?? "new"}
          item={editor.item}
          tagOptions={meta?.tags ?? []}
          onClose={() => setEditor(null)}
          onSaved={() => {
            setEditor(null);
            refresh();
          }}
        />
      )}

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && !busy && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t(CONFIRM_KEY[pending?.status ?? "APPROVED"].title)}</AlertDialogTitle>
            {pending && <p className="text-sm font-medium text-slate-900">{pending.item.titleEn || pending.item.titleAr}</p>}
            <AlertDialogDescription>{t(CONFIRM_KEY[pending?.status ?? "APPROVED"].body)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>{t("parentLibrary.confirm.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                if (pending) void changeStatus(pending);
              }}
            >
              {t(CONFIRM_KEY[pending?.status ?? "APPROVED"].action)}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LibraryRow({ item, canApprove, disabled, onEdit, onStatus }: {
  item: ParentLibraryItem;
  canApprove: boolean;
  disabled: boolean;
  onEdit: () => void;
  onStatus: (status: ParentLibraryStatus) => void;
}) {
  const { t } = useI18n();
  const archived = item.status === "ARCHIVED";
  const blocked = approvalBlockedByUrl(item);
  const hint = blocked ? t("parentLibrary.notice.blockedByUrl") : null;

  return (
    <li className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-start lg:justify-between">
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">{t(`parentLibrary.kind.${item.kind}` as TKey)}</Badge>
          <Badge variant="brand">{t(item.condition ? (`parentLibrary.condition.${item.condition}` as TKey) : "parentLibrary.condition.all")}</Badge>
          <Badge variant={STATUS_VARIANT[item.status]} dot>{t(`parentLibrary.status.${item.status}`)}</Badge>
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-900" lang="en">{item.titleEn}</p>
          <p className="text-sm font-semibold text-slate-900" dir="rtl" lang="ar">{item.titleAr}</p>
        </div>
        <p className="text-xs text-slate-600" lang="en">{item.summaryEn}</p>
        <p className="text-xs text-slate-600" dir="rtl" lang="ar">{item.summaryAr}</p>
        {item.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label={t("parentLibrary.form.tags")}>
            {item.tags.map((tag) => <li key={tag} className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">{tag}</li>)}
          </ul>
        )}
        {item.url && isHttpsUrl(item.url) ? (
          <a href={item.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 break-all text-xs font-medium text-teal-700 underline-offset-2 hover:underline">
            <ExternalLink size={12} aria-hidden /> {t("parentLibrary.card.openLink")}<span className="sr-only"> ({t("parentLibrary.card.newTab")})</span>
          </a>
        ) : item.url ? (
          <p className="break-all text-xs text-slate-600">{item.url}</p>
        ) : (
          <p className="text-xs text-slate-500">{blocked ? t("parentLibrary.card.needsLink") : t("parentLibrary.card.noLink")}</p>
        )}
      </div>

      <div className="flex shrink-0 flex-col items-stretch gap-2 sm:flex-row lg:flex-col lg:items-end">
        <Button size="sm" variant="secondary" onClick={onEdit} disabled={archived || disabled} aria-describedby={archived ? `library-${item.id}-note` : undefined}>
          <Pencil size={14} aria-hidden /> {t("parentLibrary.actions.edit")}
        </Button>
        {archived && <span id={`library-${item.id}-note`} className="max-w-56 text-xs text-slate-500">{t("parentLibrary.notice.archived")}</span>}
        {canApprove && item.status === "DRAFT" && (
          <>
            <Button size="sm" onClick={() => onStatus("APPROVED")} disabled={disabled || blocked} aria-describedby={hint ? `library-${item.id}-hint` : undefined}>
              <BookOpenCheck size={14} aria-hidden /> {t("parentLibrary.actions.approve")}
            </Button>
            {hint && <span id={`library-${item.id}-hint`} className="max-w-56 text-xs text-slate-500">{hint}</span>}
          </>
        )}
        {canApprove && item.status === "APPROVED" && (
          <Button size="sm" variant="secondary" onClick={() => onStatus("DRAFT")} disabled={disabled}>{t("parentLibrary.actions.backToDraft")}</Button>
        )}
        {canApprove && archived && (
          <Button size="sm" variant="secondary" onClick={() => onStatus("DRAFT")} disabled={disabled}>{t("parentLibrary.actions.restore")}</Button>
        )}
        {canApprove && !archived && (
          <Button size="sm" variant="ghost" onClick={() => onStatus("ARCHIVED")} disabled={disabled}>{t("parentLibrary.actions.archive")}</Button>
        )}
      </div>
    </li>
  );
}
