"use client";

import { Fragment, useCallback, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { formatDistanceToNowStrict } from "date-fns";
import { AlertTriangle, BarChart3, Bell, CalendarPlus, ChevronRight, Menu, Plus, Search, UsersRound } from "lucide-react";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { DATE_LOCALES } from "@/i18n/format";
import { serverText } from "@/i18n/server-text";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSidebar } from "@/providers/SidebarProvider";
import { CommandPalette, useCommandPaletteShortcut } from "@/features/dashboard/components/command-palette";
import type { PsychologistNotification, PsychologistProfile } from "@/lib/api/psychologist";
import { markNotificationReadServer } from "@/features/notifications/actions/notifications";
import { notificationHref } from "@/features/notifications/lib/notification-links";
import { cn } from "@/lib/utils";
import { SECTION_KEYS } from "@/components/layout/nav";
import { useI18n } from "@/i18n/I18nProvider";
import type { TKey } from "@/i18n/messages";
import { unwrapped } from "@/lib/api/action-result";

const DETAIL_LABEL: Record<string, TKey> = {
  patients: "shell.breadcrumb.patientRecord",
  assessments: "shell.breadcrumb.assessment",
  reports: "shell.breadcrumb.report",
  sessions: "shell.breadcrumb.sessionDetail",
};

function breadcrumbs(pathname: string, t: (key: TKey) => string) {
  const [, , section, detail] = pathname.split("/");
  const crumbs: Array<{ label: string; href?: string }> = [];
  if (section && Object.hasOwn(SECTION_KEYS, section)) crumbs.push({ label: t(`nav.items.${SECTION_KEYS[section]}`), href: detail ? `/dashboard/${section}` : undefined });
  if (detail) crumbs.push({ label: t(section === "patients" && detail === "new" ? "shell.breadcrumb.addPatient" : section === "patients" && detail === "invitations" ? "shell.breadcrumb.invitations" : (DETAIL_LABEL[section] ?? "shell.breadcrumb.details")) });
  return crumbs.length ? crumbs : [{ label: t("nav.items.overview") }];
}

interface HeaderProps {
  profile: PsychologistProfile;
  notifications: PsychologistNotification[];
  unreadCount: number;
  openAlertCount: number;
}

export function Header({ profile, notifications, unreadCount, openAlertCount }: HeaderProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { toggle } = useSidebar();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const openPalette = useCallback(() => setPaletteOpen(true), []);
  useCommandPaletteShortcut(openPalette);
  const isCoordinator = profile.role === "CARE_COORDINATOR";
  const recent = notifications.slice(0, 6);
  // Open the record the notification is about (or the inbox when it has none) and mark it read.
  const openNotification = (item: PsychologistNotification) => {
    if (!item.read) void unwrapped(markNotificationReadServer)(item.id).then(() => router.refresh()).catch(() => undefined);
    router.push(notificationHref(item) ?? "/dashboard/notifications");
  };
  const { t, locale } = useI18n();
  const crumbs = breadcrumbs(pathname, t);

  return (
    <header className="synq-ribbon-top sticky top-0 z-30 border-b border-slate-200/70 bg-white/85 backdrop-blur-md md:rounded-t-2xl">
      <div className="flex h-14 items-center gap-3 px-4 md:px-6">
        <Button variant="ghost" size="icon-sm" onClick={toggle} aria-label={t("shell.header.openNavigation")} className="-ms-1 md:hidden">
          <Menu size={18} aria-hidden />
        </Button>

        <nav aria-label={t("shell.header.breadcrumb")} className="min-w-0 shrink-0 max-w-[30%] sm:max-w-none">
          <ol className="flex items-center gap-1.5 text-sm">
            <li className="hidden text-slate-500 sm:block">
              <Link href="/dashboard/overview" className="transition-colors hover:text-slate-900">{t("shell.header.workspace")}</Link>
            </li>
            {crumbs.map((crumb, index) => (
              <Fragment key={crumb.label}>
                <li aria-hidden className={cn("text-slate-300", index === 0 && "hidden sm:block")}>
                  <ChevronRight size={14} />
                </li>
                <li className="truncate">
                  {crumb.href ? (
                    <Link href={crumb.href} className="text-slate-500 transition-colors hover:text-slate-900">{crumb.label}</Link>
                  ) : (
                    <span aria-current="page" className="font-medium text-slate-900">{crumb.label}</span>
                  )}
                </li>
              </Fragment>
            ))}
          </ol>
        </nav>

        <div className="flex min-w-0 flex-1 justify-center">
          <button
            type="button"
            onClick={openPalette}
            aria-label={t("shell.header.searchLabel")}
            className="hidden h-9 w-full max-w-md cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-500 transition-colors hover:border-slate-300 hover:bg-white sm:flex"
          >
            <Search size={15} aria-hidden className="shrink-0 text-slate-400" />
            <span className="flex-1 truncate text-start">{t("shell.header.searchPlaceholder")}</span>
            <kbd className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-sans text-[10px] font-medium text-slate-500">
              Ctrl K
            </kbd>
          </button>
        </div>

        <div className="ms-auto flex shrink-0 items-center gap-1.5 sm:ms-0">
          <button
            type="button"
            onClick={openPalette}
            aria-label={t("shell.header.searchShort")}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 sm:hidden"
          >
            <Search size={16} aria-hidden />
          </button>

          {openAlertCount > 0 && !isCoordinator && (
            <Link
              href="/dashboard/alerts?status=OPEN"
              className="hidden h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 sm:inline-flex"
            >
              <span className="relative flex h-1.5 w-1.5" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-70 motion-reduce:hidden" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-red-500" />
              </span>
              <span className="tabular">{t("shell.header.openAlerts", { count: openAlertCount })}</span>
            </Link>
          )}

          <span aria-hidden className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />

          <LanguageSwitcher />

          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={unreadCount > 0 ? t("shell.header.notificationsUnread", { count: unreadCount }) : t("nav.items.notifications")}
              className="relative inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 data-[state=open]:bg-slate-100"
            >
              <Bell size={16} aria-hidden />
              {unreadCount > 0 && <span aria-hidden className="absolute end-1.5 top-1.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white" />}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 p-0">
              <div className="flex items-center justify-between border-b border-slate-100 px-3.5 py-2.5">
                <p className="text-sm font-semibold text-slate-900">{t("nav.items.notifications")}</p>
                {unreadCount > 0 && <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{t("shell.header.unread", { count: unreadCount })}</span>}
              </div>
              {recent.length === 0 ? (
                <p className="px-3.5 py-10 text-center text-sm text-slate-500">{t("shell.header.caughtUp")}</p>
              ) : (
                <div className="max-h-80 overflow-y-auto py-1">
                  {recent.map((item) => (
                    <DropdownMenuItem key={item.id} className="cursor-pointer items-start gap-2.5 rounded-none px-3.5 py-2.5" onSelect={() => openNotification(item)}>
                      <span aria-hidden className={cn("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", item.read ? "bg-transparent" : "bg-teal-600")} />
                      <span className="min-w-0 flex-1">
                        <span className={cn("block truncate text-[13px]", item.read ? "text-slate-600" : "font-medium text-slate-900")}>{serverText(item.title, locale)}</span>
                        <span className="block text-[11px] text-slate-500">{formatDistanceToNowStrict(new Date(item.createdAt), { addSuffix: true, locale: DATE_LOCALES[locale] })}</span>
                      </span>
                    </DropdownMenuItem>
                  ))}
                </div>
              )}
              <DropdownMenuSeparator className="my-0" />
              <DropdownMenuItem className="cursor-pointer justify-center rounded-none py-2.5 text-xs font-semibold text-teal-700" onSelect={() => router.push("/dashboard/notifications")}>
                {t("shell.header.viewAll")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" className="ms-1 hidden sm:inline-flex">
                <Plus size={14} aria-hidden /> {t("shell.header.new")}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="text-xs font-medium text-slate-500">{t("shell.header.create")}</DropdownMenuLabel>
              <DropdownMenuItem className="cursor-pointer" onSelect={() => router.push("/dashboard/sessions")}>
                <CalendarPlus size={15} aria-hidden /> {t("shell.header.session")}
              </DropdownMenuItem>
              {!isCoordinator && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-xs font-medium text-slate-500">{t("shell.header.goTo")}</DropdownMenuLabel>
                  <DropdownMenuItem className="cursor-pointer" onSelect={() => router.push("/dashboard/alerts")}>
                    <AlertTriangle size={15} aria-hidden /> {t("shell.header.triageAlerts")}
                    {openAlertCount > 0 && <DropdownMenuShortcut className="tabular text-red-600">{openAlertCount}</DropdownMenuShortcut>}
                  </DropdownMenuItem>
                  <DropdownMenuItem className="cursor-pointer" onSelect={() => router.push("/dashboard/patients?view=triage")}>
                    <UsersRound size={15} aria-hidden /> {t("shell.header.riskTriage")}
                  </DropdownMenuItem>
                  <DropdownMenuItem className="cursor-pointer" onSelect={() => router.push("/dashboard/reports")}>
                    <BarChart3 size={15} aria-hidden /> {t("nav.items.reports")}
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} role={profile.role} />
    </header>
  );
}
