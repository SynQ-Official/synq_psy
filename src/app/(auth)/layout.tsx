import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Lock } from "lucide-react";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { getT } from "@/i18n/server";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  return (
    <div className="relative flex min-h-dvh flex-col bg-slate-50">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(61,113,124,0.14),transparent_70%)]"
        aria-hidden
      />
      <div className="absolute end-4 top-4 z-10">
        <LanguageSwitcher />
      </div>
      <main className="relative flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12">
        <Link href="/signin" className="flex flex-col items-center gap-3 rounded-lg text-center" aria-label={t("auth.layout.home")}>
          <Image src="/logo.svg" alt="" width={44} height={44} className="h-11 w-11 object-contain" priority />
          <span className="text-sm font-semibold tracking-tight text-slate-900">{t("auth.layout.workspace")}</span>
        </Link>
        {children}
        <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <Lock size={12} aria-hidden /> {t("auth.layout.secure")}
        </p>
      </main>
    </div>
  );
}
