import type { Locale } from "@/i18n/config";

/**
 * The API writes alert and notification texts in English. In French, the known ones are shown translated;
 * anything unknown is left as sent.
 * shortcut: exact-string table, upgrade to message keys sent by the API when it localizes its own texts.
 */
const FR: Record<string, string> = {
  // Alerts (patient-safety.service.ts, clinical-automation.service.ts, seeds)
  "SOS from the patient": "SOS du patient",
  "The patient used the SOS button. They were shown emergency resources and told SOS does not replace local emergency services.":
    "Le patient a utilisé le bouton SOS. Les ressources d'urgence lui ont été affichées et il a été informé que le SOS ne remplace pas les services d'urgence locaux.",
  "SOS raised by the SynQ team": "SOS déclenché par l'équipe SynQ",
  "An administrator raised an SOS for this patient during an emergency takeover. Contact the patient now.":
    "Un administrateur a déclenché un SOS pour ce patient lors d'une prise en charge d'urgence. Contactez le patient maintenant.",
  "SOS alert from a parent about the child": "Alerte SOS d'un parent au sujet de l'enfant",
  "A parent asked for the clinician to be alerted from SOS mode. The child did not send it. The parent was told this is not read immediately and is not an emergency service.":
    "Un parent a demandé, depuis le mode SOS, que le clinicien soit alerté. L'enfant n'en est pas l'auteur. Le parent a été informé que ce message n'est pas lu immédiatement et ne remplace pas un service d'urgence.",
  "SOS pressed again": "SOS appuyé à nouveau",
  "Safety answer from a parent about the child": "Réponse de sécurité d'un parent au sujet de l'enfant",
  "Crisis signal from the orientation chat": "Signal de crise dans le chat d'orientation",
  "Crisis signal in a patient message": "Signal de crise dans un message du patient",
  "Crisis signal in a patient note": "Signal de crise dans une note du patient",
  "Safety alert": "Alerte de sécurité",
  "A safety check flagged this patient. No private content is shared. Contact the patient.":
    "Un contrôle de sécurité a signalé ce patient. Aucun contenu privé n'est partagé. Contactez le patient.",
  "Crisis signal from the daily check-in": "Signal de crise dans le check-in quotidien",
  "Crisis signal in a parent check-in about the child": "Signal de crise dans un check-in parent au sujet de l'enfant",
  "Crisis signal from a task list": "Signal de crise dans une liste de tâches",
  "A parent reports high strain": "Un parent signale une forte charge",
  "Clinical trend to review": "Tendance clinique à examiner",
  "Drift was detected in the daily computation.": "Une dérive a été détectée lors du calcul quotidien.",
  "Crisis signal in journal": "Signal de crise dans le journal",
  "A journal entry was flagged for review.": "Une entrée du journal a été signalée pour examen.",
  "Mood and sleep have dropped over the last days.": "L'humeur et le sommeil ont baissé ces derniers jours.",
  "Sleep is shorter and energy higher than usual.": "Le sommeil est plus court et l'énergie plus élevée que d'habitude.",
  "Missed doses": "Doses manquées",
  "Several doses were not taken this week.": "Plusieurs doses n'ont pas été prises cette semaine.",
  // Notifications
  "Crisis alert": "Alerte de crise",
  "A patient in your care triggered a crisis alert. Review it now.": "Un patient que vous suivez a déclenché une alerte de crise. Examinez-la maintenant.",
  "Weekly report ready": "Rapport hebdomadaire prêt",
  "A new report is available in your clinical queue.": "Un nouveau rapport est disponible dans votre file clinique.",
  "Report awaiting acknowledgement": "Rapport en attente de validation",
  "This report has been waiting for review for more than 72 hours.": "Ce rapport attend une revue depuis plus de 72 heures.",
  "New patient request": "Nouvelle demande de patient",
  "New patient in your care": "Nouveau patient pris en charge",
  "Clinical alert reassigned": "Alerte clinique réattribuée",
  "Emergency transfer": "Transfert d'urgence",
  "Patient transferred": "Patient transféré",
  "Patient ended care": "Le patient a mis fin au suivi",
  "Patient sharing paused": "Partage du patient suspendu",
  "Patient turned 18": "Le patient a eu 18 ans",
  "Guardian review needed": "Revue du tuteur nécessaire",
};

const FR_PATTERNS: [RegExp, string][] = [
  [/^A weekly report is ready for (.+)\.$/, "Un rapport hebdomadaire est prêt pour $1."],
  [/^(.+): trend flagged for review\.$/, "$1 : tendance signalée pour examen."],
];

const FR_ALERT_TYPES: Record<string, string> = {
  HIGH_RISK_JOURNAL: "journal à risque",
  DRIFT_THRESHOLD: "seuil de dérive",
  RELAPSE_SIGNATURE: "signature de rechute",
  MISSED_MEDICATION: "traitement manqué",
  CHECKIN_GAP: "absence de check-in",
  CRISIS: "crise",
  MANUAL: "manuelle",
  CAREGIVER_STRAIN: "charge de l'aidant",
};

const FR_CONTEXT_KEYS: Record<string, string> = { flags: "signaux", source: "origine", requestId: "référence", band: "niveau", reasons: "motifs" };

const FR_CONTEXT_VALUES: Record<string, string> = {
  patient_sos: "SOS patient",
  parent_sos: "SOS parent",
  admin_sos: "SOS équipe SynQ",
  "[]": "aucun",
};

export function serverText<T extends string | null | undefined>(text: T, locale: Locale): T {
  if (locale !== "fr" || !text) return text;
  const exact = FR[text];
  if (exact) return exact as T;
  for (const [pattern, replacement] of FR_PATTERNS) if (pattern.test(text)) return text.replace(pattern, replacement) as T;
  return text;
}

export const alertTypeLabel = (type: string, locale: Locale) => (locale === "fr" ? FR_ALERT_TYPES[type] : undefined);
export const contextKeyLabel = (key: string, locale: Locale) => (locale === "fr" ? FR_CONTEXT_KEYS[key] : undefined);
export const contextValueLabel = (value: string, locale: Locale) => (locale === "fr" ? FR_CONTEXT_VALUES[value] ?? value : value);
