import type { ReactNode } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { Logo3D } from "@/components/shared/Logo3D";
import { getT } from "@/i18n/server";

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getT();
  return (
    <div className="relative synq-ribbon-top flex min-h-dvh flex-col bg-[var(--canvas)]">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-96 bg-[radial-gradient(50%_80%_at_25%_0%,rgba(31,92,133,0.16),transparent_70%),radial-gradient(45%_70%_at_75%_0%,rgba(217,164,65,0.16),transparent_70%)]"
        aria-hidden
      />
      <div className="absolute end-4 top-4 z-10">
        <LanguageSwitcher />
      </div>
      <main className="relative flex flex-1 flex-col items-center justify-center gap-6 px-4 py-10">
        <Link href="/signin" className="flex flex-col items-center gap-2 rounded-lg text-center" aria-label={t("auth.layout.home")}>
          <Logo3D size={132} />
          <span className="text-base font-semibold tracking-tight text-[#174766]">{t("auth.layout.workspace")}</span>
          <span className="max-w-sm text-sm text-slate-600">{t("auth.layout.promise")}</span>
        </Link>
        {children}
        <p className="flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <Lock size={12} aria-hidden /> {t("auth.layout.secure")}
        </p>
      </main>
    </div>
  );
}
