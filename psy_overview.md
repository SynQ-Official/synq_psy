# SynQ Psy — Vue d'ensemble des pages

Espace de travail clinique (« SynQ Clinician workspace ») destiné aux psychiatres, psychologues, thérapeutes, infirmiers et coordinateurs de soins. Interface en anglais, Next.js (App Router).

Ce document décrit chaque page, son rôle et ses fonctionnalités, d'après le code du front-end. Les règles d'autorisation et de consentement sont appliquées au final par l'API.

## Sommaire

1. [Plan des routes](#1-plan-des-routes)
2. [Rôles et accès](#2-rôles-et-accès)
3. [Éléments communs](#3-éléments-communs)
4. [Authentification](#4-authentification)
5. [Espace de travail](#5-espace-de-travail)
6. [Dossier patient](#6-dossier-patient)
7. [Dossiers cliniques](#7-dossiers-cliniques)
8. [Pratique et compte](#8-pratique-et-compte)
9. [Pages système](#9-pages-système)
10. [Points d'attention relevés](#10-points-dattention-relevés)

## 1. Plan des routes

| Route | Page | Rôle en une ligne |
|---|---|---|
| `/` | Racine | Redirige vers `/signin` |
| `/signin` | Connexion | Authentification avec 2FA |
| `/signup` | Demande d'accès | Inscription d'un clinicien |
| `/forgot-password` | Mot de passe oublié | Envoi d'un lien de réinitialisation |
| `/reset-password` | Nouveau mot de passe | Choix d'un mot de passe via le lien |
| `/license-review` | Révision de licence | Corriger une licence rejetée |
| `/dashboard` | Aiguillage | Redirige selon le rôle |
| `/dashboard/overview` | Overview | Synthèse quotidienne de l'activité |
| `/dashboard/requests` | Patient requests | Accepter ou refuser les patients proposés |
| `/dashboard/family` | Family access | Valider et gérer l'accès des parents |
| `/dashboard/alerts` | Alert center | Triage des alertes cliniques |
| `/dashboard/patients` | Patients | Annuaire et triage par risque |
| `/dashboard/patients/new` | Create patient | Créer ou inviter un patient |
| `/dashboard/patients/invitations` | Invitations | Suivre, renvoyer, révoquer les invitations |
| `/dashboard/patients/[id]` | Dossier patient | Fiche clinique complète à onglets |
| `/dashboard/sessions` | Sessions | Agenda et suivi des séances |
| `/dashboard/sessions/[id]` | Détail de séance | Consultation d'une séance |
| `/dashboard/assessments` | Assessments | File de revue des évaluations MIRA |
| `/dashboard/assessments/[id]` | Lien profond | Redirige vers le dossier patient |
| `/dashboard/reports` | Weekly reports | Revue et publication des rapports hebdomadaires |
| `/dashboard/reports/[id]` | Lien profond | Ouvre le rapport dans la file |
| `/dashboard/monthly` | Monthly progress | Évolution mensuelle de la patientèle |
| `/dashboard/notes` | Clinical notes | Notes récentes et lacunes de documentation |
| `/dashboard/availability` | My availability | Absences et horaires |
| `/dashboard/coverage` | Coverage & on-call | Remplacements et astreintes |
| `/dashboard/notifications` | Notifications | Boîte de réception système |
| `/dashboard/settings` | Settings | Profil, préférences, sécurité, clinique |
| `/access-denied` | Accès refusé | Compte sans permission |

## 2. Rôles et accès

Rôles : `PSYCHIATRIST`, `PSYCHOLOGIST`, `THERAPIST`, `NURSE`, `CARE_COORDINATOR`. Tout autre rôle est redirigé vers `/access-denied`.

| Élément | Restriction dans l'interface |
|---|---|
| Menu du coordinateur de soins | Masque Overview, Alerts, Patients, Assessments, Weekly reports, Monthly progress, Notes |
| Menu de l'infirmier | Masque Assessments, Weekly reports, Notes |
| `/dashboard` pour le coordinateur | Redirige vers Sessions |
| Création et gestion des invitations | Tous sauf coordinateur |
| Onglets Diagnosis, Medications, Thresholds | Psychiatre uniquement |
| Onglet Notes et journal du patient | Masqués pour infirmier et coordinateur |
| Activation des sons de confort | Tous sauf coordinateur |
| Couverture pour un collègue, astreinte | Psychiatre ou administrateur de clinique, rattaché à une clinique |
| Déclarer sa propre absence | Tous |

## 3. Éléments communs

**Barre latérale** (repliable, tiroir sur mobile)
- Trois groupes : *Workspace*, *Clinical records*, *Practice*.
- Badges : demandes en attente, alertes ouvertes, notifications non lues.
- Horloge, encart des alertes à trier, lien Settings.
- Menu de compte : profil, couverture, déconnexion.

**En-tête**
- Fil d'Ariane.
- Palette de commandes (`Ctrl/⌘ + K`) : navigation, recherche de patients par nom ou code (2 caractères minimum, sauf coordinateur), réglages, déconnexion.
- Compteur d'alertes ouvertes (sauf coordinateur).
- Menu des 6 dernières notifications.
- Bouton « New » : séances ; hors coordinateur, triage des alertes et des risques, rapports.

**Bandeau d'urgence** : affiche le numéro d'urgence de la clinique s'il est configuré et rappelle que la messagerie n'est pas surveillée en dehors des séances.

**Session** : le jeton d'accès expiré est rafraîchi automatiquement sur les routes `/dashboard/*` (`src/proxy.ts`) ; en cas d'échec, retour à la connexion.

## 4. Authentification

### `/signin` — Connexion
**Rôle :** point d'entrée du clinicien.
- E-mail et mot de passe, avec validation.
- Vérification 2FA par code à 6 chiffres ou code de récupération à usage unique.
- Enrôlement 2FA pendant la connexion si exigé (QR code ou clé, vérification, codes de récupération à copier ou télécharger).
- Redirection vers `/license-review` si la licence a été rejetée.
- Refus des comptes non cliniciens ; liens vers l'inscription et le mot de passe oublié.

### `/signup` — Request clinician access
**Rôle :** demander un compte clinicien (en attente jusqu'à vérification de la licence).
- Étape 1 : identité, e-mail, téléphone facultatif, mot de passe avec jauge de robustesse et liste des règles.
- Étape 2 : autorité de licence (DoH Abu Dhabi, DHA, MOHAP, autre), numéro de licence, rôle clinique.
- Trois consentements obligatoires : conditions cliniques, alertes de sécurité, avis de surveillance.
- Écran de confirmation « Request received ».

### `/forgot-password` — Mot de passe oublié
**Rôle :** demander un lien de réinitialisation.
- Réponse identique que l'adresse existe ou non.
- Renvoi possible après 60 secondes.

### `/reset-password` — Nouveau mot de passe
**Rôle :** définir un nouveau mot de passe.
- Jeton vérifié côté serveur avant affichage, puis retiré de la barre d'adresse.
- Saisie et confirmation ; déconnexion de tous les appareils.
- Écran dédié si le lien est invalide, expiré ou déjà utilisé.

### `/license-review` — Révision de licence
**Rôle :** corriger et soumettre à nouveau une licence rejetée.
- Accessible après une connexion refusée pour licence (jeton temporaire en cookie `httpOnly`).
- Affiche le motif et la date du rejet.
- Correction du numéro et note facultative au réviseur.
- Gère l'expiration de session, la limitation de débit et la clôture du dossier.

## 5. Espace de travail

### `/dashboard` — Aiguillage
**Rôle :** page d'arrivée après connexion. Coordinateur → Sessions ; anciens liens filtrés (`trafficLight`, `sort`, `role`, `search`) → triage des patients ; sinon → Overview.

### `/dashboard/overview` — Overview
**Rôle :** tableau de bord quotidien.
- Bandeau signalant les demandes de patients en attente.
- Salutation et résumé du jour ; période 7, 30 ou 90 jours ; raccourcis *Triage* et *Schedule*.
- Indicateurs : alertes ouvertes, patients actifs, séances terminées, revues en attente (évaluations et rapports).
- Graphique d'activité : séances, alertes ou activité des patients.
- Répartition du risque et nombre de patients en dégradation.
- « Needs your attention » : alertes, rapports rouges, évaluations à revoir (6 éléments).
- Agenda des prochaines séances et tableau des patients prioritaires (feu tricolore, dérive, alertes, dernière activité).
- Les tendances portent sur des listes plafonnées (séances, alertes, patientèle).

### `/dashboard/requests` — Patient requests
**Rôle :** répondre aux patients proposés par l'équipe SynQ.
- Vues : en attente de vous, en attente du patient, refusées.
- Informations limitées (surnom, code, âge, langue), demande venant du patient, proposition comme référent.
- Accepter, ou refuser avec un motif obligatoire (300 caractères, non communiqué au patient).
- Signalement des demandes de plus de 48 h ; explication du processus (proposition → acceptation → consentement).

### `/dashboard/family` — Family access
**Rôle :** contrôler l'accès des parents à SynQ Family.
- Vues : à examiner, approuvés, suspendus, clos ; indicateurs correspondants.
- Fiche de demande : enfant, parent, représentant légal, mode de vérification, consentements.
- Approbation : vérification de la relation, parcours de soins obligatoire (ADHD, BIPOLAR, SCHIZOPHRENIA), confirmation que le jeune de 13 ans ou plus est informé, note au parent.
- Permissions réglables : check-in d'observation, journal familial, rapports, guidance, ressources, plan de sécurité, réponses de l'enfant lui-même (8 ans et plus), visibilité de ses check-ins, affichage du nom du clinicien.
- Rejeter, suspendre, réactiver ou révoquer (motif exigé sauf réactivation).
- Créer l'identifiant de l'enfant (mot de passe temporaire affiché une seule fois).
- Consulter les observations rapportées par le parent ; attribuer un parcours manquant avec motif audité.

### `/dashboard/alerts` — Alert center
**Rôle :** triage prioritaire des signaux urgents.
- Actualisation toutes les 30 s et notification des nouvelles alertes hautes ou critiques.
- Indicateurs : ouvertes, hautes ou critiques, délai médian de prise en charge, résolues cette semaine.
- Filtres par statut, sévérité et recherche ; alertes closes en bas, puis tri par gravité.
- Détail : contexte du signal, chronologie, niveau d'escalade, lien vers le dossier.
- Actions : accuser réception, résoudre (grounding effectué, contact établi, fausse alerte), escalader comme non résolue, proposer une séance anticipée.
- Graphiques : volume sur 14 jours et sévérité des alertes actives.
- Liens profonds : `?status=`, `?alert=`. Liste limitée à 50 alertes.

### `/dashboard/patients` — Patients
**Rôle :** annuaire de la patientèle et triage par risque.
- Indicateurs : total, prioritaires (rouge), à surveiller (orange), dégradés cette semaine.
- Vue *Directory* : recherche, filtre par statut, tri, pagination, données partagées, actions rapides (dossier, life chart, évaluations).
- Vue *Risk triage* (`?view=triage`) : filtre par feu tricolore, tri par risque ou dérive, tendance, dernière alerte.
- Boutons : planifier une séance, invitations, ajouter un patient.

### `/dashboard/patients/new` — Create patient
**Rôle :** faire entrer un nouveau patient.
- Deux méthodes : invitation par e-mail (recommandée) ou création immédiate avec mot de passe temporaire.
- E-mail, langue (anglais ou arabe), parcours clinique facultatif ; détails facultatifs en création directe (surnom, téléphone, naissance, genre, pays).
- Étape de relecture, protection contre le double envoi, gestion des échecs d'e-mail et des résultats incertains.
- Message de refus pour les rôles non autorisés.

### `/dashboard/patients/invitations` — Invitations
**Rôle :** suivre les liens d'invitation.
- Filtres : en attente, expirées, acceptées, révoquées, toutes.
- E-mail, statut, dates d'envoi et d'expiration.
- Renvoyer ou révoquer (avec confirmation) les invitations en attente ou expirées.

### `/dashboard/sessions` — Sessions
**Rôle :** agenda, présence et suivis.
- Planifier : patient, date future, durée (25 à 90 min), type (initiale, suivi, revue, urgence), note de préparation.
- Formulaire pré-rempli depuis un dossier (`?patientId=`).
- Agenda à venir ou passé, groupé par jour ; séances à clôturer signalées.
- Clôturer avec résumé et date de suivi éventuelle ; marquer absent ou annuler.
- Indicateurs : à venir, à clôturer, terminées, taux de présence ; graphique des 7 prochains jours.
- Limité aux 100 séances les plus récentes.

### `/dashboard/sessions/[id]` — Détail de séance
**Rôle :** consultation en lecture seule.
- Patient et lien vers son dossier, type, statut, date, durée, date de clôture.
- Notes de préparation, résumé, suivi requis.

## 6. Dossier patient

**Route :** `/dashboard/patients/[id]`
**Rôle :** vue clinique centrale d'un patient. L'onglet actif est porté par `?tab=`.

**Bandeau et résumé latéral**
- Avertissement listant les données non partagées par le patient.
- Identité, statut, risque, âge, langue, début de prise en charge, dernière séance.
- Raccourcis : planifier, message, note (ou life chart).
- État clinique : score de dérive, alertes ouvertes, dernier check-in, prochaine séance, ligne d'urgence.

| Onglet (`tab`) | Fonctionnalités |
|---|---|
| Overview (`overview`) | Bien-être sur 30 jours (humeur, énergie, concentration, sommeil), courbe de dérive, plan thérapeutique actif, activité récente, journal partagé filtrable par dates |
| Life chart (`life-chart`) | Période au choix, moyennes, graphique des check-ins et du sommeil, score de dérive, données non partagées |
| Assessments (`assessments`) | Évaluations MIRA, analyse IA (non diagnostique), résumé structuré sans verbatim, revue professionnelle (synthèse, observations, suivi ; brouillon, revue ou suivi requis) |
| Diagnosis (`diagnosis`) | Historique des diagnostics confirmés, révision (ADHD, bipolaire, psychose/schizophrénie) avec notes — psychiatre |
| Care plan (`care-plan`) | Assigner des exercices du catalogue (1 fois par semaine), suivre les réalisations, ajouter des objectifs |
| Medications (`medications`) | Ajouter, arrêter, reprendre un traitement — psychiatre |
| Thresholds (`thresholds`) | Seuils d'alerte : dérive, baisse de sommeil, check-ins manqués, humeur basse, anxiété haute, doses manquées — psychiatre |
| Relapse signature (`relapse`) | Signes précurseurs de rechute, activation ou désactivation, nombre de détections |
| Ambiences (`ambiences`) | Autoriser les sons de confort ; séances, durée moyenne et ressenti sur 30 jours si partagés |
| Lumina insights (`lumina`) | Tendances longitudinales avec incertitude et source ; évaluation de l'utilité (explication obligatoire si « incorrect ») |
| Sessions (`sessions`) | Historique des séances du patient |
| Notes (`notes`) | Créer, modifier, supprimer et rechercher des notes ; modèles libre, SOAP, DAP, revue du risque |
| Messages (`messages`) | Messagerie sécurisée non clinique, option urgent |
| Timeline (`timeline`) | Événements cliniques et de vie, ajout manuel |
| Consent (`consent`) | Consentements et catégories partagées (lecture seule) |

L'ancien onglet `progress` renvoie vers `life-chart`.

## 7. Dossiers cliniques

### `/dashboard/assessments` — Assessments
**Rôle :** file de revue des évaluations MIRA, tous patients confondus.
- Indicateurs : à revoir, suivi requis, terminées cette semaine, en cours.
- Filtres : file de revue, suivi, revues, toutes ; recherche par patient.
- Graphiques : statuts de revue et évaluations terminées sur 30 jours.
- Un clic sur le patient ouvre l'évaluation dans son dossier. Limité aux 100 plus récentes.
- `/dashboard/assessments/[id]?patientId=…` redirige vers le dossier ; sans `patientId`, vers la liste.

### `/dashboard/reports` — Weekly reports
**Rôle :** valider les semaines de suivi et publier la version patient.
- Indicateurs : à revoir, semaines prioritaires, à surveiller, publiés.
- File triée par priorité, avec évolution du feu tricolore et rappel à 72 h.
- Détail : signaux mesurés, alertes de la semaine, points de discussion, note du patient.
- Note privée, note destinée au patient, export PDF (journalisé, via la fenêtre d'impression), « Acknowledge & release ».
- Graphiques : répartition et volume par semaine.
- `/dashboard/reports/[id]` vérifie l'accès puis ouvre le rapport déplié (404 sinon).

### `/dashboard/monthly` — Monthly progress
**Rôle :** comparer le mois de chaque patient au mois précédent.
- Navigation mois par mois (`?year=&month=`).
- Indicateurs : patients suivis, humeur moyenne, taux de check-in, patients à surveiller.
- Tendances : amélioration, stable, déclin, sans check-in.
- Tableau : statut, assiduité, humeur et écart, énergie, concentration, sommeil, objectifs ; filtres attention, déclin, silencieux.
- Seules les données consenties sont incluses ; jamais le contenu du journal.

### `/dashboard/notes` — Clinical notes
**Rôle :** vue transversale de la documentation (l'écriture se fait dans le dossier).
- Indicateurs : notes totales, écrites cette semaine, patients documentés, lacunes.
- 30 notes récentes avec recherche.
- Couverture : patients actifs sans note depuis plus de 30 jours.

## 8. Pratique et compte

### `/dashboard/availability` — My availability
**Rôle :** déclarer ses absences pour réacheminer alertes et SOS.
- Statut actuel (disponible ou absent) et absences prévues.
- Ajouter une absence (type, début, fin, note privée) ; confirmation si des séances sont réservées (elles ne sont pas déplacées).
- Annuler une absence.
- Horaires hebdomadaires (informatifs) : ajout et suppression.

### `/dashboard/coverage` — Coverage & on-call
**Rôle :** définir qui reçoit les alertes urgentes, et quand.
- Indicateurs : astreinte actuelle, couverture sur 7 jours, prochain trou, créneaux à venir.
- Planning visuel sur 7 jours avec zones non couvertes.
- Trois modes : « je serai absent », remplacer un collègue, astreinte de la clinique ; pré-remplissage sur le prochain trou.
- Créneaux à venir ou passés, annulation selon les droits.

### `/dashboard/notifications` — Notifications
**Rôle :** boîte de réception des événements système.
- Indicateurs : non lues, du jour, de la semaine, total.
- Catégories (demandes, alertes, messages, rapports, séances, évaluations, couverture, général), recherche, filtre non lues.
- Groupement par jour ; marquer une ou toutes comme lues ; ouverture de l'élément concerné.
- Liste limitée aux 50 dernières.

### `/dashboard/settings` — Settings
**Rôle :** gérer son compte.

| Onglet | Contenu |
|---|---|
| Profile | Nom, téléphone, spécialités, URL d'avatar ; e-mail en lecture seule ; jauge de complétude |
| Preferences | Règles de notification en lecture seule (alertes critiques non désactivables, rappels de rapports, aucune donnée clinique par e-mail) |
| Security & compliance | Licence et alerte d'expiration à 60 jours, conditions acceptées, activation 2FA, déconnexion |
| Clinic | Clinique, rôle, statut d'administrateur, numéro d'urgence |

## 9. Pages système

| Page | Rôle |
|---|---|
| `/access-denied` | Permissions insuffisantes, retour à la connexion |
| 404 globale | Page inconnue, retour au tableau de bord ou à l'accueil |
| Erreur globale | Erreur ou 403, bouton « Try Again » |
| `dashboard/error` | Échec de chargement d'une page, réessai |
| `dashboard/not-found` | « Patient not found » |
| `dashboard/loading` | Squelette de chargement |

## 10. Points d'attention relevés

Constats faits à la lecture du code, **non corrigés** et non vérifiés dans l'application lancée :

1. **Palette de commandes incomplète** : Requests, Family access, Monthly progress et My availability sont dans la barre latérale mais absents de la palette (`src/features/dashboard/components/command-palette.tsx`).
2. **Fil d'Ariane** : ces quatre pages ne sont pas déclarées dans `SECTIONS` (`src/features/dashboard/components/Header.tsx`) et affichent « Overview ».
3. **Message 404** : `dashboard/not-found` affiche « Patient not found », alors que les séances et rapports introuvables passent aussi par `notFound()`.
4. **Overview** : le texte annonce des tendances sur « 50 alertes », alors que la page en demande 100.
5. **Commentaire obsolète** : `src/lib/api/services/availability.ts` indique que la disponibilité n'a pas d'écran, alors que `/dashboard/availability` existe.
6. **Masquage par rôle** : le menu masque des pages, mais leur accès direct par URL repose sur l'API.
