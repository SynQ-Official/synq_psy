"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DirectionProvider } from "@radix-ui/react-direction";
import { DIR_OVERRIDE_ENABLED, type Dir, type Locale } from "@/i18n/config";
import { setDirOverrideAction } from "@/i18n/actions";
import type { TKey } from "@/i18n/messages";
import { translate, type Messages, type Vars } from "@/i18n/translate";

type I18nValue = { locale: Locale; dir: Dir; messages: Messages };
const I18nContext = createContext<I18nValue | null>(null);

/** Receives the active dictionary from the root layout, so only one language ships to the browser. */
export function I18nProvider({ locale, dir, messages, children }: I18nValue & { children: ReactNode }) {
  const value = useMemo(() => ({ locale, dir, messages }), [locale, dir, messages]);
  return (
    <I18nContext.Provider value={value}>
      <DirectionProvider dir={dir}>{children}</DirectionProvider>
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  const { locale, dir, messages } = ctx;
  const t = useCallback((key: TKey, vars?: Vars) => translate(messages, locale, key, vars), [messages, locale]);
  return { locale, dir, t };
}

/** Dev: `?dir=rtl|ltr|auto` on any page stores the override, then drops the parameter. */
export function DirQueryOverride() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const requested = DIR_OVERRIDE_ENABLED ? params.get("dir") : null;
  const applied = useRef<string | null>(null); // each requested value is applied once

  useEffect(() => {
    if (!requested || requested === applied.current) return;
    if (requested !== "rtl" && requested !== "ltr" && requested !== "auto") return;
    applied.current = requested;
    void setDirOverrideAction(requested === "auto" ? null : requested).then(() => {
      const rest = new URLSearchParams(params);
      rest.delete("dir");
      // Setting a cookie in a Server Action already re-renders the route with the new direction.
      router.replace(rest.size ? `${pathname}?${rest}` : pathname);
    });
  }, [requested, params, pathname, router]);

  return null;
}
