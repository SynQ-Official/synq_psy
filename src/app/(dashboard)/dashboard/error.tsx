"use client";

import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/I18nProvider";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useI18n();
  return (
    <div className="dashboard-card mx-auto max-w-xl p-8 text-center">
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#dc2626]">{t("shell.dashboardError.label")}</p>
      <h2 className="mt-2 text-xl font-bold text-[#0f172a]">{t("shell.dashboardError.title")}</h2>
      <p className="mt-2 text-sm text-[#64748b]">{t("shell.dashboardError.body")}</p>
      <Button onClick={() => reset()} className="mt-5">
        {t("shell.dashboardError.tryAgain")}
      </Button>
    </div>
  );
}
