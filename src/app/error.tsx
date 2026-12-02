"use client";

import { useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useI18n } from "@/i18n/I18nProvider";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  useEffect(() => {
    console.error(error);
  }, [error]);

  // Determine if it's a 403 error based on the error message
  const isForbidden = error.message?.toLowerCase().includes("403") ||
    error.message?.toLowerCase().includes("forbidden") ||
    error.message?.toLowerCase().includes("unauthorized");

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[--background] px-4 py-12">
      <div className="max-w-md w-full space-y-8 text-center">
        {/* Logo */}
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-xl bg-slate-900 shadow-sm">
          <Image
            src="/logo.svg"
            alt=""
            width={48}
            height={48}
            className="h-20 w-20 object-contain"
            priority
          />
        </div>

        {/* Error Code */}
        <h1 className="text-6xl font-bold tracking-tight text-[--danger]">
          {isForbidden ? "403" : t("shell.error.code")}
        </h1>

        {/* Message */}
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-[--foreground]">
            {isForbidden ? t("shell.error.forbiddenTitle") : t("shell.error.title")}
          </h2>
          <p className="text-sm text-[--foreground-muted]">
            {isForbidden ? t("shell.error.forbiddenBody") : t("shell.error.body")}
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <button
            onClick={() => reset()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[--brand] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[--brand-strong]"
          >
            {t("shell.error.tryAgain")}
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-[--border] bg-[--surface] px-5 py-3 text-sm font-semibold text-[--foreground] transition hover:bg-[--surface-secondary]"
          >
            {t("shell.error.toHome")}
          </Link>
        </div>
      </div>
    </div>
  );
}
