import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Activity, FileText, Lock, ShieldCheck } from "lucide-react";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { getT } from "@/i18n/server";

function Brand({ large = false }: { large?: boolean }) {
  return (
    <span className="flex items-center gap-2.5">
      <Image src="/logo.svg" alt="" width={large ? 64 : 48} height={large ? 48 : 36} className={large ? "h-12 w-16" : "h-9 w-12"} priority />
      <span className={`font-semibold tracking-tight text-[#174766] ${large ? "text-2xl" : "text-xl"}`}>
        Syn<span className="text-[#9a6c14]">Q</span>
      </span>
    </span>
  );
}

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  const points = [
    { icon: Activity, text: t("auth.layout.points.followUp") },
    { icon: FileText, text: t("auth.layout.points.reports") },
    { icon: ShieldCheck, text: t("auth.layout.points.security") },
  ];

  return (
    <div className="synq-ribbon-top grid min-h-dvh before:z-10 bg-[var(--canvas)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* Brand panel: desktop only, mobile gets the compact header above the form. */}
      <aside className="relative hidden overflow-hidden border-e border-slate-200/70 bg-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_0%_0%,rgba(31,92,133,0.10),transparent_70%),radial-gradient(50%_40%_at_100%_100%,rgba(217,164,65,0.12),transparent_70%)]"
          aria-hidden
        />
        <Link href="/signin" aria-label={t("auth.layout.home")} className="relative w-fit rounded-lg">
          <Brand large />
        </Link>

        <div className="relative max-w-md space-y-8">
          <div className="space-y-3">
            <div className="text-sm font-medium text-teal-700">{t("auth.layout.workspace")}</div>
            <h2 className="text-3xl font-semibold leading-tight tracking-tight text-slate-900 xl:text-4xl">{t("auth.layout.promise")}</h2>
          </div>
          <ul className="space-y-4">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-[15px] text-slate-700">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-teal-50 text-teal-700 ring-1 ring-inset ring-teal-600/15">
                  <Icon size={18} aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-1.5 text-xs text-slate-500">
          <Lock size={12} aria-hidden /> {t("auth.layout.secure")}
        </p>
      </aside>

      <div className="relative flex min-w-0 flex-col">
        <header className="flex items-center justify-between gap-4 px-4 pt-5 sm:px-8 sm:pt-6">
          {/* invisible (not hidden) on desktop keeps the switcher pinned to the end. */}
          <Link href="/signin" aria-label={t("auth.layout.home")} className="rounded-lg lg:invisible">
            <Brand />
          </Link>
          <LanguageSwitcher />
        </header>

        <main className="flex flex-1 flex-col items-center justify-center gap-6 px-4 py-8 sm:px-8 sm:py-12">
          <p className="max-w-sm text-center text-sm text-slate-600 lg:hidden">{t("auth.layout.promise")}</p>
          {children}
          <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500 lg:hidden">
            <Lock size={12} aria-hidden /> {t("auth.layout.secure")}
          </p>
        </main>
      </div>
    </div>
  );
}
