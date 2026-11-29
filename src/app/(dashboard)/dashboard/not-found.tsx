import Link from "next/link";
import { SearchX } from "lucide-react";
import { getT } from "@/i18n/server";

export default async function DashboardNotFound() {
  const t = await getT();
  return <main className="flex min-h-[60vh] items-center justify-center p-6"><section className="max-w-md rounded-3xl border border-[#e2e8f0] bg-white p-8 text-center"><SearchX size={36} className="mx-auto text-[#6366f1]" /><h1 className="mt-4 text-2xl text-[#0f172a]">{t("shell.dashboardNotFound.title")}</h1><p className="mt-2 text-sm text-[var(--foreground-muted)]">{t("shell.dashboardNotFound.body")}</p><Link href="/dashboard/overview" className="mt-6 inline-flex rounded-xl bg-[#0d9488] px-5 py-3 text-sm font-semibold text-white">{t("shell.dashboardNotFound.back")}</Link></section></main>;
}
