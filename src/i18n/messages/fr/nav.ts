import type { Shape } from "@/i18n/translate";
import type { nav as en } from "@/i18n/messages/en/nav";

export const nav: Shape<typeof en> = {
  groups: { today: "Aujourd'hui", patients: "Patients", schedule: "Agenda", documentation: "Documentation", account: "Compte" },
  items: {
    overview: "Vue d'ensemble",
    alerts: "Alertes",
    notifications: "Notifications",
    patients: "Patients",
    requests: "Demandes",
    family: "Accès familles",
    parentLibrary: "Bibliothèque parents",
    sessions: "Séances",
    availability: "Mes disponibilités",
    coverage: "Remplacements",
    assessments: "Évaluations",
    reports: "Rapports hebdomadaires",
    monthly: "Évolution mensuelle",
    notes: "Notes",
    settings: "Paramètres",
  },
  sidebar: {
    primary: "Navigation principale",
    drawer: "Navigation",
    home: "Vue d'ensemble",
    collapse: "Réduire le menu",
    expand: "Déplier le menu",
    triageWaiting: { one: "{count} alerte à trier", other: "{count} alertes à trier" },
    openTriage: "Ouvrir la file de tri",
    accountMenu: "Menu du compte",
    profileSettings: "Profil et paramètres",
    coverageSupport: "Remplacements et assistance",
    signOut: "Se déconnecter",
    signingOut: "Déconnexion…",
    clock: "Date et heure actuelles",
    emergencyNotice: "La messagerie n'est pas surveillée en dehors des séances. En cas d'urgence :",
  },
};
