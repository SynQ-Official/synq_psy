import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarDays,
  CalendarOff,
  ClipboardCheck,
  HeartHandshake,
  LibraryBig,
  Inbox,
  LayoutDashboard,
  NotebookPen,
  Settings,
  ShieldPlus,
  TrendingUp,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { ClinicianRole } from "@/lib/api/psychologist-types";
import type { Dictionary } from "@/i18n/messages";

export type NavKey = keyof Dictionary["nav"]["items"];
export type NavGroupKey = keyof Dictionary["nav"]["groups"];

/**
 * Single source for the workspace navigation: sidebar, command palette, breadcrumbs and route guard all read it.
 * Grouped by the clinician's day: what needs me now, who I follow, when I work, what I document.
 * Labels are i18n keys (`nav.items.<key>`, `nav.groups.<key>`).
 */
export type NavItem = { key: NavKey; icon: LucideIcon; path: string; badgeKey?: "alerts" | "notifications" | "requests" };

export const NAV_GROUPS: Array<{ key: NavGroupKey; items: NavItem[] }> = [
  {
    key: "today",
    items: [
      { key: "overview", icon: LayoutDashboard, path: "/dashboard/overview" },
      { key: "alerts", icon: AlertTriangle, path: "/dashboard/alerts", badgeKey: "alerts" },
      { key: "notifications", icon: Bell, path: "/dashboard/notifications", badgeKey: "notifications" },
    ],
  },
  {
    key: "patients",
    items: [
      { key: "patients", icon: UsersRound, path: "/dashboard/patients" },
      { key: "requests", icon: Inbox, path: "/dashboard/requests", badgeKey: "requests" },
      { key: "family", icon: HeartHandshake, path: "/dashboard/family" },
      { key: "parentLibrary", icon: LibraryBig, path: "/dashboard/parent-library" },
    ],
  },
  {
    key: "schedule",
    items: [
      { key: "sessions", icon: CalendarDays, path: "/dashboard/sessions" },
      { key: "availability", icon: CalendarOff, path: "/dashboard/availability" },
      { key: "coverage", icon: ShieldPlus, path: "/dashboard/coverage" },
    ],
  },
  {
    key: "documentation",
    items: [
      { key: "assessments", icon: ClipboardCheck, path: "/dashboard/assessments" },
      { key: "reports", icon: BarChart3, path: "/dashboard/reports" },
      { key: "monthly", icon: TrendingUp, path: "/dashboard/monthly" },
      { key: "notes", icon: NotebookPen, path: "/dashboard/notes" },
    ],
  },
];

/** Settings sits in the sidebar footer, not in a group. */
export const SETTINGS_ITEM: NavItem = { key: "settings", icon: Settings, path: "/dashboard/settings" };

export const HIDDEN_BY_ROLE: Partial<Record<ClinicianRole, string[]>> = {
  CARE_COORDINATOR: ["/dashboard/overview", "/dashboard/alerts", "/dashboard/patients", "/dashboard/assessments", "/dashboard/reports", "/dashboard/monthly", "/dashboard/notes"],
  NURSE: ["/dashboard/assessments", "/dashboard/reports", "/dashboard/notes"],
};

export const isHiddenFor = (role: ClinicianRole, path: string) => (HIDDEN_BY_ROLE[role] ?? []).includes(path);

/** Nav key of a `/dashboard/<section>` path segment, for the breadcrumb. */
export const SECTION_KEYS: Record<string, NavKey> = Object.fromEntries(
  [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM].map((item) => [item.path.split("/")[2], item.key]),
);
