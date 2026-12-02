"use client";

import { useTransition } from "react";
import { Languages } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DIR_OVERRIDE_ENABLED, LOCALE_META, LOCALES, isLocale } from "@/i18n/config";
import { setDirOverrideAction, setLocaleAction } from "@/i18n/actions";
import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";

/** Language menu (sign-in and header). In development it also forces the layout direction to review RTL. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, dir, t } = useI18n();
  const [pending, startTransition] = useTransition();

  // Cookie writes in a Server Action re-render the route, so no manual refresh is needed.
  const pickLocale = (value: string) => { if (isLocale(value) && value !== locale) startTransition(async () => { await setLocaleAction(value); }); };
  const pickDir = (value: string) => startTransition(async () => { await setDirOverrideAction(value === "rtl" || value === "ltr" ? value : null); });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t("common.changeLanguage")}
        disabled={pending}
        className={cn("inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-slate-600 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-teal-600 disabled:opacity-60", className)}
      >
        <Languages size={15} aria-hidden /> {LOCALE_META[locale].short}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuLabel>{t("common.language")}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={locale} onValueChange={pickLocale}>
          {LOCALES.map((code) => (
            <DropdownMenuRadioItem key={code} value={code} lang={LOCALE_META[code].bcp47}>{LOCALE_META[code].label}</DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {DIR_OVERRIDE_ENABLED && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel>{t("common.devDirection")}</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={dir} onValueChange={pickDir}>
              <DropdownMenuRadioItem value="rtl">{t("common.forceRtl")}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="ltr">{t("common.forceLtr")}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="auto">{t("common.resetDir")}</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
