"use client";

import type { RiskLevel, TrafficLight } from "@/lib/api/psychologist";
import { Badge } from "@/components/ui/badge";
import { RISK_META, TRAFFIC_META } from "@/features/risks/lib/risk";
import { useI18n } from "@/i18n/I18nProvider";

export function RiskBadge({ level, className }: { level: RiskLevel; className?: string }) {
  const { t } = useI18n();
  const meta = RISK_META[level];
  return (
    <Badge variant={meta.variant} dot className={className}>
      {t(`common.risk.${level}`)}
      <span className="sr-only"> {t("common.risk.srSuffix")}</span>
    </Badge>
  );
}

export function TrafficLightBadge({ light, className }: { light: TrafficLight; className?: string }) {
  const { t } = useI18n();
  const meta = TRAFFIC_META[light];
  return (
    <Badge variant={meta.variant} dot className={className}>
      {t(`common.traffic.${light}`)}
    </Badge>
  );
}
