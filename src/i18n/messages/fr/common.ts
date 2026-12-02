import type { Shape } from "@/i18n/translate";
import type { common as en } from "@/i18n/messages/en/common";

export const common: Shape<typeof en> = {
  language: "Langue",
  changeLanguage: "Changer de langue",
  devDirection: "Sens de lecture (dev)",
  forceRtl: "Forcer de droite à gauche",
  forceLtr: "Forcer de gauche à droite",
  resetDir: "Sens de la langue",
  loading: "Chargement…",
  retry: "Réessayer",
  close: "Fermer",
  back: "Retour",
  delta: { new: "Nouveau", newWith: "Nouveau · {caption}" },
  chart: { emptyTitle: "Pas encore de données", emptyHint: "La nouvelle activité apparaîtra ici dès qu'elle sera enregistrée." },
  risk: { CRITICAL: "Critique", HIGH: "Élevée", MODERATE: "Modérée", LOW: "Faible", srSuffix: "niveau de vigilance" },
  traffic: { RED: "Prioritaire", AMBER: "À surveiller", GREEN: "Stable" },
  roles: { PSYCHIATRIST: "Psychiatre", PSYCHOLOGIST: "Psychologue", THERAPIST: "Thérapeute", NURSE: "Infirmier·ère", CARE_COORDINATOR: "Coordinateur·rice de soins" },
};
