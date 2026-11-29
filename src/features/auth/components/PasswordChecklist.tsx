"use client";

import { Check, Circle } from "lucide-react";
import { evaluateClinicianPassword } from "@/features/auth/password";
import { useI18n } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";

/** Live checklist of the clinician password policy. Text is always shown; colour and icon only reinforce it. */
export function PasswordChecklist({ value, id }: { value: string; id?: string }) {
  const { t } = useI18n();
  const rules = evaluateClinicianPassword(value);
  return (
    <ul id={id} aria-label={t("auth.checklist.label")} className="grid gap-1 sm:grid-cols-2">
      {rules.map((rule) => (
        <li key={rule.id} className={cn("flex items-start gap-1.5 text-xs", rule.passed ? "text-emerald-700" : "text-slate-500")}>
          {rule.passed ? <Check size={13} aria-hidden className="mt-px shrink-0" /> : <Circle size={13} aria-hidden className="mt-px shrink-0" />}
          <span>
            {t(rule.labelKey)}
            <span className="sr-only">{` (${t(rule.passed ? "auth.checklist.met" : "auth.checklist.notMet")})`}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
